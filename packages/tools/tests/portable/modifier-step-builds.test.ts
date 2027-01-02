import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { compositionOf, kindModifiersOf, readVocabulary, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { type GrammarName, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import type { KindModifiers } from '@semmetree/model/kind-modifiers';
import { modifiersByPath, type PortableBuildTable } from '@semmetree/model/portable-table';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
import { languageByName } from '../../src/languages.ts';
import { generatedTable } from '../../src/vocabulary/builds.ts';

const LANGUAGES: readonly GrammarName[] = ['csharp', 'go', 'java', 'python', 'rust', 'typescript'];
const STORAGES = ['object', 'arena'] as const;

const engines = new Map<string, any>(
	await Promise.all(
		LANGUAGES.flatMap((grammar) =>
			STORAGES.map(async (nodeStorage) => {
				const engine = await createEngine(await languageByName(grammar as string) as Language<PortableLanguageAPI>, { api: 'portable', nodeStorage });
				return [`${grammar} ${nodeStorage}`, engine] as const;
			})
		)
	)
);
afterAll(() => {
	for (const engine of engines.values()) engine.dispose();
});

const at = (from: any, path: string): any => path.split('.').reduce((held, segment) => held?.[segment], from);

describe.each(STORAGES)('the steps of a typescript method, in %s storage', (storage) => {
	const engine = engines.get(`typescript ${storage}`);
	const { method } = engine.build.declaration.member;
	const given = { name: 'm', parameters: [], statements: [] };
	const read = (node: unknown) => engine.project(node);
	const printed = (node: unknown): string => String(engine.render(node));

	it('give the same node in either order, where the path keeps both', () => {
		const [one, other] = [method.private.static(given), method.static.private(given)];
		expect(printed(one)).toBe('private static m() {}');
		expect(printed(other)).toBe(printed(one));
		expect(read(one)).toEqual(read(other));
		expect(read(one).$path).toBe('declaration.member.method.static.private');
	});

	it('list what the path does not keep, wherever it stands among the steps', () => {
		const expected = printed(method.static.private({ ...given, $modifiers: ['async', 'override'] }));
		for (const build of [method.async.private.override.static, method.private.static.override.async, method.override.async.static.private]) {
			expect(printed(build(given))).toBe(expected);
			expect(read(build(given)).$modifiers.toSorted()).toEqual(['async', 'override']);
		}
	});

	it('add to the modifiers the structure states', () => {
		expect(read(method.async({ ...given, $modifiers: ['override'] })).$modifiers.toSorted()).toEqual(['async', 'override']);
		expect(read(method.async({ ...given, $modifiers: ['async'] })).$modifiers).toEqual(['async']);
	});

	it('place the comments a structure carries as the path does', () => {
		const line = { $path: 'comment.line', $value: ' n' };
		const argument = { $path: 'identifier.simple', $value: 'x', $trivia: { trailing: [line] } };
		const commented = { ...given, statements: [{ $path: 'expression.update.increment', argument }], $trivia: { leading: [line] } };
		const text = printed(method.async.private(commented));
		expect(text).toBe(printed(method.private({ ...commented, $modifiers: ['async'] })));
		expect(text).toMatch(/^\/\/ n\nprivate async m\(\) \{\n\s*\/\/ n\n\s*x\+\+;\n\}$/);
	});

	it('refuse two values of one fact by their names', () => {
		expect(() => method.private.public(given)).toThrow('declaration.member.method takes private or public, not both');
		expect(() => method.private.static.async.public(given)).toThrow('declaration.member.method takes private or public, not both');
	});

	it('leave the build as it was: the same function for a path, whatever led to it', () => {
		expect(method.private.static).toBe(method.static.private);
		expect(Object.keys(method).sort()).toEqual(['private', 'private_name', 'protected', 'public', 'signature', 'static']);
		expect(printed(method(given))).toBe('m() {}');
	});
});

describe.each(STORAGES)('a step under an engine that checks at run time, in %s storage', (nodeStorage) => {
	const given = { name: 'm', parameters: [], statements: [] };

	it('builds in the engine, takes one argument and refuses what the path refuses, under the name it was called by', async () => {
		using engine: any = await createEngine(await languageByName('typescript' as string) as Language<PortableLanguageAPI>, { api: 'portable', nodeStorage, verifyStructure: 'runtime' });
		const { method } = engine.build.declaration.member;
		expect(String(engine.render(method.async.static(given)))).toBe('static async m() {}');
		expect(() => method.async.static(given, 'x')).toThrow('declaration.member.method.async.static: takes 1 argument, not 2');
		expect(() => method.private.async.static(given, 'x')).toThrow('declaration.member.method.private.async.static: takes 1 argument, not 2');
		expect(() => method.async.static({ name: 'm' })).toThrow('declaration.member.method.static');
		expect(() => method.async(method(given))).toThrow();
	});
});

describe('a narrower value', () => {
	const { build, render } = engines.get('rust object');
	const given = { name: 'f', parameters: [], statements: [] };

	it('stands behind its wider one', () => {
		expect(String(render(build.declaration.function.public.restricted({ ...given, path: 'super' })))).toBe('pub(super) fn f() {}');
		expect(String(render(build.declaration.function.async.public.internal(given)))).toBe('pub(crate) async fn f() {}');
	});

	it('is reached through a wider one that no form has on its own', () => {
		const { field } = engines.get('java object').build.declaration.member;
		const int = { attributes: [], type: 'int', declarators: [{ $path: 'declaration.variable', name: 'x', dimensions: [] }] };
		const expected = String(engines.get('java object').render(field.protected.internal({ ...int, $modifiers: ['static'] })));
		expect(String(engines.get('java object').render(field.static.protected.internal(int)))).toBe(expected);
		expect(typeof field.protected).toBe('object');
	});

	it('is refused in any other order, with the one that exists', () => {
		const { field } = engines.get('csharp object').build.declaration.member;
		expect(() => field.protected.private).toThrow('declaration.member.field takes protected only after private');
		expect(() => field.protected.static.private).toThrow('declaration.member.field takes protected only after private');
		expect(() => field.private.internal).toThrow('declaration.member.field takes internal only after protected');
		expect(() => field.protected.internal.private).toThrow('declaration.member.field takes private or protected.internal, not both');
	});

	it('is refused without it', () => {
		expect(() => build.declaration.function.restricted({ ...given, path: 'super' })).toThrow('declaration.function takes restricted only after public');
	});
});

const vocabulary = await readVocabulary(VOCABULARY_DIR);

function* orders<T>(items: readonly T[]): Iterable<readonly T[]> {
	if (items.length < 2) yield items;
	else for (const [i, item] of items.entries()) for (const rest of orders(items.toSpliced(i, 1))) yield [item, ...rest];
}

describe.each(LANGUAGES)('the steps of %s', (grammar) => {
	const lists = modifiersByPath(generatedTable<PortableBuildTable>(grammar, PORTABLE_TABLE_FILE));
	const every = kindModifiersOf(vocabulary.composedAs(compositionOf(grammar)), lists);
	const { build } = engines.get(`${grammar} object`);
	const builds = (path: string): boolean => typeof at(build, path) === 'function';
	const kinds = [...every].filter(([, { values, listed, cases }]) => (values.length > 1 || listed.length > 0) && cases.some(({ path }) => builds(path)));
	const inOrder = (order: KindModifiers['values']): boolean => order.every(({ fact, beneath }, i) => beneath === undefined || order.slice(0, i).some((value) => value.fact === fact && value.segment === beneath));
	const through = (kind: string, names: readonly string[]): any => names.reduce((from: any, name) => from?.[name], at(build, kind));

	it('lead to every path of a kind, in every order of its values', () => {
		for (const [kind, { values, cases }] of kinds)
			for (const { held, path } of cases) {
				const own = at(build, path);
				if (own === undefined) continue;
				for (const order of orders(held.map((place) => values[place]!))) if (inOrder(order)) expect(through(kind, order.map(({ segment }) => segment)), `${kind}: ${order.map(({ segment }) => segment).join('.')}`).toBe(own);
			}
	});

	it('take a name on every path that lists it, in every order of two, and refuse it on the others', () => {
		const wrong: string[] = [];
		for (const [kind, { values, cases, listed }] of kinds)
			for (const { held, path } of cases) {
				if (!builds(path)) continue;
				const own = held.map((place) => values[place]!.segment);
				const chains = [...listed.flatMap((name) => Array.from({ length: own.length + 1 }, (_, place) => [[name], own.toSpliced(place, 0, name)] as const)), ...listed.flatMap((one) => listed.filter((two) => two !== one).map((two) => [[one, two], [one, ...own, two]] as const))];
				for (const [names, chain] of chains) {
					const unlisted = names.filter((name) => !lists.get(path)!.includes(name));
					let found: string;
					try {
						found = typeof through(kind, chain);
					} catch (error) {
						found = String((error as Error).message);
					}
					if (unlisted.length === 0 ? found !== 'function' : !unlisted.some((name) => found.endsWith(` builds no modifier ${name}`))) wrong.push(`${kind}: ${chain.join('.')} gives ${found}`);
				}
			}
		expect(wrong).toEqual([]);
	});

	it('refuse after several steps what the path refuses, in its words, and take what it takes', () => {
		const outcome = (from: (input: unknown) => unknown, input: unknown): string => {
			try {
				from(input);
				return 'builds';
			} catch (err) {
				return String((err as Error).message);
			}
		};
		for (const [kind, { values, cases, listed }] of kinds)
			for (const { held, path } of cases) {
				if (!builds(path) || listed.length === 0) continue;
				const [first, ...more] = listed.filter((name) => lists.get(path)!.includes(name));
				if (first === undefined) continue;
				const names = [first, ...held.map((place) => values[place]!.segment), ...more.slice(0, 2)];
				for (const input of [undefined, null, [], 'x', 1.5, true, { $type: 1 }]) expect(outcome(through(kind, names), input), `${kind}.${names.join('.')} given ${JSON.stringify(input)}`).toBe(outcome(at(build, path), input));
			}
	});
});

describe.each(STORAGES)('the steps of a kind that builds only beneath, in %s storage', (storage) => {
	const { build, render } = engines.get(`java ${storage}`);
	const { signature } = build.declaration.member.method;
	const given = { attributes: [], returnType: 'int', name: 'm', parameters: [] };

	it('stand on the kind itself', () => {
		expect(typeof signature).toBe('object');
		expect(String(render(signature.public.extern(given)))).toBe('public native int m();');
		expect(signature.extern.public).toBe(signature.public.extern);
		expect(signature.abstract.public).toBeUndefined();
	});
});
