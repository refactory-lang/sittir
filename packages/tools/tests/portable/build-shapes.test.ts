import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import { languageByName } from '../../src/languages.ts';

const grammars = ['python', 'rust', 'typescript'] as const;
type Grammar = (typeof grammars)[number];

const opened = async (nodeStorage: 'object' | 'arena') =>
	Object.fromEntries(
		await Promise.all(grammars.map(async (name) => [name, await portableOn(await sharedEngine(async () => createEngine(await languageByName(name as string), { api: 'strict', nodeStorage })))] as const))
	) as Record<Grammar, Awaited<ReturnType<typeof portableOn>>>;
const storages = { object: await opened('object'), arena: await opened('arena') };

describe.each(['object', 'arena'] as const)('the generated portable build of each shape a slot, form or container takes, in %s storage', (nodeStorage) => {
	const engines = storages[nodeStorage];
	const rendered = async (grammar: Grammar, structure: object): Promise<string> => {
		const { build, engine } = engines[grammar];
		return String(engine.render(build(structure as never) as never));
	};
	const readOf = async (grammar: Grammar, source: string) => {
		const { read, engine } = engines[grammar];
		return (read(engine.parse(source)) as { statements: Record<string, unknown>[] }).statements;
	};

	it("sets a trailing separator on the list the modifier's slot holds", async () => {
		const tuple = { $path: 'expression.collection.tuple.bare', elements: ['a', 'b'] };
		expect(await rendered('python', { ...tuple, $modifiers: ['trailingComma'] })).toBe('a, b,');
		expect(await rendered('python', tuple)).toBe('a, b');
	});

	it('builds the last element of a list in the form its last seat takes, and every other in the repeated form', async () => {
		const arm = (pattern: string) => ({ $path: 'clause.case.match', pattern, body: 'x' });
		expect(await rendered('rust', { $path: 'statement.match', subject: 'v', arms: [arm('a'), arm('b'), arm('c')] })).toBe('match v {\n    a => x,\n    b => x,\n    c => x\n}');
	});

	it("builds a match arm on its own from every body a match takes, in the form that ends with its comma, and reads it back", async () => {
		const wildcard = '_';
		const { build, read } = engines.rust;
		for (const [body, text] of [
			[{ $path: 'literal.number.integer', $value: 42 }, '_ => 42,'],
			['x', '_ => x,'],
			[{ $path: 'statement.block', statements: [] }, '_ => {}']
		] as const) {
			const arm = { $path: 'clause.case.match', pattern: wildcard, body };
			expect(await rendered('rust', arm)).toBe(text);
			expect(read(build(arm as never) as never)).toMatchObject({ $path: 'clause.case.match', body });
		}
		expect(await rendered('rust', { $path: 'clause.case.match', pattern: wildcard, body: 42 })).toBe('_ => 42,');
	});

	it("builds a plain string's bare text as the string's text, reads it back as that text, and refuses one in a string with interpolations", async () => {
		const { build, read } = engines.python;
		const text = { $path: 'literal.string.text', $value: 'a b' };
		for (const $path of ['literal.string', 'literal.string.unicode', 'literal.string.multiline']) {
			expect(await rendered('python', { $path, elements: ['a b'] })).toBe(await rendered('python', { $path, elements: [text] }));
			expect(read(build({ $path, elements: ['a b'] } as never) as never)).toMatchObject({ $path, elements: [text] });
		}
		expect(await rendered('python', { $path: 'literal.string.interpolated', elements: [text] })).toBe('f"a b"');
		await expect(rendered('python', { $path: 'literal.string.interpolated', elements: ['a b'] })).rejects.toThrow('literal.string.interpolated.elements has no route that seats the text "a b"');
	});

	it('puts an element with a modifier its container sets in that container, in a list and on its own', async () => {
		const inner = { $path: 'attribute', $modifiers: ['inner'], path: 'a' };
		expect(await rendered('rust', { $path: 'file', statements: [inner] })).toBe('#![a]\n');
		expect(await rendered('rust', inner)).toBe('#![a]');
		expect(await rendered('rust', { $path: 'attribute', path: 'a' })).toBe('a');
	});

	it('builds a form that exists only in its container with the modifier the container sets, and refuses it without', async () => {
		const [global] = await readOf('typescript', 'declare global {}\n');
		expect(global).toMatchObject({ $path: 'declaration.module.global', $modifiers: ['ambient'] });
		expect(await rendered('typescript', global!)).toBe('declare global {}');
		expect(await rendered('typescript', { $path: 'file', statements: [global] })).toBe('declare global {}\n');
		const { $modifiers: _, ...plain } = global!;
		for (const structure of [plain, { $path: 'file', statements: [plain] }]) await expect(rendered('typescript', structure)).rejects.toThrow('declaration.module.global needs ambient in its $modifiers');
	});

	it('builds a slot two forms hold through the form a modifier places when it is set, and through the other when it is not', async () => {
		const extension = { $path: 'declaration.extension', type: 'X', members: [] };
		expect(await rendered('rust', { ...extension, implements: 'Send', $modifiers: ['negative'] })).toBe('impl !Send for X {}');
		expect(await rendered('rust', { ...extension, implements: 'Send' })).toBe('impl Send for X {}');
		expect(await rendered('rust', extension)).toBe('impl X {}');
	});

	it("places a split list's items by the count, at the first place without one, and refuses a count past its end", async () => {
		const [alias] = await readOf('rust', 'type A<U> where U: C = B<U> where U: D;\n');
		expect(await rendered('rust', alias!)).toBe('type A<U> where U: C = B<U> where U: D;');
		const { split: _, ...unsplit } = alias!;
		expect(await rendered('rust', unsplit)).toBe('type A<U> where U: C, U: D = B<U>;');
		await expect(rendered('rust', { ...alias, split: 3 })).rejects.toThrow('split 3 counts no place in its list');
	});

	it('places an item stated out of order where its kind sits', async () => {
		const [trait] = await readOf('rust', 'trait T {\n    type Item: Debug where Self: Sized;\n}\n');
		const [member] = trait!.members as Record<string, unknown>[];
		const reversed = { ...member, bounds: [...(member!.bounds as readonly unknown[])].reverse() };
		expect(await rendered('rust', { $path: 'file', statements: [{ ...trait, members: [reversed] }] })).toBe('trait T {\n    type Item: Debug where Self: Sized;\n}\n');
	});

	it('builds the items of two routes that share one list back into it, the earlier route first', async () => {
		const source = 'match p:\n    case Point(1, x=2):\n        pass\n';
		const [match] = await readOf('python', source);
		expect(match).toMatchObject({ arms: [{ pattern: { $path: 'pattern.expression.call.construct', arguments: [{ $value: 1 }], fields: [{ $path: 'pattern.element.struct.field', member: 'x' }] } }] });
		expect(await rendered('python', match!)).toBe(source);
	});
});
