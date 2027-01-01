import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import language from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;

const engines = {
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' }))
};

/** What holds a declaration's body and the `;` after it: the declaration, or the kind its members slot holds. */
interface Holder {
	body?(): Iterable<unknown>;
	statements?(): Iterable<unknown>;
	terminator(): unknown;
	$with: { body(...items: unknown[]): unknown; statements(...items: unknown[]): unknown; terminator(value: number | null): Holder };
}

const DECLARATIONS: Record<string, string> = {
	'a class': 'class C { int x; }',
	'a struct': 'struct S { int x; }',
	'an interface': 'interface I { void M(); }',
	'a record': 'record R { int x; }',
	'an enum': 'enum E { A }',
	'a namespace': 'namespace N { class D { } }',
	'an empty class': 'class C { }'
};

const tight = (text: unknown): string => String(text).replace(/\s+/g, '');

describe.each(STORAGES)('the `;` after the body of a declaration, in %s storage', (storage) => {
	const engine = engines[storage];
	const { build, kinds } = engine;

	/** What holds the body of `source`, read as the one member of a namespace. */
	const read = (source: string): Holder => {
		const root = engine.parse(`namespace Outer { ${source} }\n`);
		const [outer] = root.statements();
		if (root.$errors.length > 0 || outer === undefined || !engine.is.namespaceDeclaration(outer)) throw new Error(`${source} does not parse`);
		const [member, ...more] = [...outer.statements()] as unknown as { members?(): Holder }[];
		if (member === undefined || more.length > 0) throw new Error(`${source} is not one declaration`);
		return member.members?.() ?? (member as unknown as Holder);
	};
	const rebuilt = (holder: Holder): string => tight(holder.statements === undefined ? holder.$with.body(...holder.body!()) : holder.$with.statements(...holder.statements()));

	describe.each(Object.entries(DECLARATIONS))('%s', (_, source) => {
		const body = tight(source).slice(tight(source).indexOf('{'));

		it('gets none from an edit', () => {
			const holder = read(source);
			expect(holder.terminator()).toBeNull();
			expect(rebuilt(holder).slice(-body.length)).toBe(body);
		});

		it.each([
			['right after the brace', ';'],
			['after a space', ' ;'],
			['on a line of its own', '\n;'],
			['after a comment', ' /* c */ ;']
		])('keeps the one it has %s', (_where, semicolon) => {
			const holder = read(source + semicolon);
			expect(holder.terminator()).toBe(kinds.Semi);
			expect(rebuilt(holder).replace('/*c*/', '').slice(-body.length - 1)).toBe(`${body};`);
		});

		it('takes one, and gives it up', () => {
			const ended = read(source).$with.terminator(kinds.Semi);
			expect(tight(ended).slice(-2)).toBe('};');
			expect(tight(ended.$with.terminator(null)).slice(-1)).toBe('}');
		});
	});

	it('belongs to the declaration at the top of a file too, where a `;` alone is a statement', () => {
		const root = engine.parse('class C { } ;\nnamespace N { }\n;\n');
		expect(root.$errors.length).toBe(0);
		expect([...root.statements()].map((item) => item.$type)).toEqual([kinds.ClassDeclaration, kinds.NamespaceDeclaration]);
	});

	it('is an option of a built declaration, and none is written by default', () => {
		const member = build.classDeclaration({ name: 'D', members: build.declarationList([]) });
		expect(tight(member)).toBe('classD{}');
		expect(tight(build.namespaceDeclaration({ name: 'N', statements: [member] }))).toBe('namespaceN{classD{}}');
		expect(tight(build.namespaceDeclaration({ name: 'N', statements: [member] }, { terminator: kinds.Semi }))).toBe('namespaceN{classD{}};');
	});
});
