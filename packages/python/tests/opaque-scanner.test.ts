import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn } from '@sittir/common/testing';
import { updateDraft, withDraft } from '../../common/src/with-draft.ts';
import python from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

type Edit = (draft: any) => void;

const COMMENTED: Edit = (draft) => void draft.$trivia.with({ leading: ['# c'] });

describe('a string whose prefix the scanner accepts outside the prefix enum', () => {
	it.each(['object', 'arena'] as const)('reads raw, carried as opaque, where a holder of a token the grammar lexes would be a defect, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(python, { api: 'strict', nodeStorage });
		const runtime = await portableOn(engine);
		const carried: string[] = [];
		const read = runtime.read(engine.parse('x = bf"a"\n') as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string:opaque']);
		const value = (read as { readonly statements: readonly { readonly value: object }[] }).statements[0]!.value;
		expect('$path' in value).toBe(false);
		expect(engine.trivia.kindName((value as { readonly $type: number }).$type)).toBe('string');
	});

	it('reads its scanner token raw too, when the token is read on its own', async () => {
		using engine = await createEngine(python, { api: 'strict' });
		const runtime = await portableOn(engine);
		const carried: string[] = [];
		runtime.read({ $type: TSKindId.StringStart, $verbatim: 'bf"' } as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`));
		expect(carried).toEqual(['string_start:opaque']);
	});
});

describe.each([
	['object', 'compileTimeOnly'],
	['object', 'runtime'],
	['arena', 'compileTimeOnly'],
	['arena', 'runtime']
] as const)('a string start whose text no form of the kind spells, in %s storage, its structure verified at %s', (nodeStorage, verifyStructure) => {
	const opened = async (source = 'x = bf"a"\n') => {
		const engine = (await createEngine(python, { nodeStorage, verifyStructure })) as any;
		const root = engine.parse(source);
		const string = [...root.$query().$descendants.ofType(engine.kinds.String)][0] as any;
		return { engine, root, string, start: string.stringStart() };
	};
	const edited = (node: unknown, edit: Edit): any => withDraft(node as never, edit);

	it('refuses to read a required slot, naming its text, and answers undefined for an optional one', async () => {
		const { engine, start } = await opened();
		using _ = engine;
		expect(() => start.quote()).toThrow('string_start.quote: "bf\\"" is not made of this kind\'s slots');
		expect(start.prefix()).toBeUndefined();
		const read: unknown[] = [];
		edited(start, (draft) => void read.push(draft.prefix));
		expect(read).toEqual([undefined]);
		expect(() => edited(start, (draft) => void read.push(draft.quote))).toThrow('string_start.quote: "bf\\"" is not made of this kind\'s slots');
	});

	it.each<readonly [string, (start: any) => unknown]>([
		['$with.quote', (start) => start.$with.quote("'")],
		['$with.prefix', (start) => start.$with.prefix('r')],
		['a draft of its quote', (start) => edited(start, (draft) => void (draft.quote = "'"))],
		['a draft of its prefix', (start) => edited(start, (draft) => void (draft.prefix = 'r'))]
	])('refuses a change of one slot and stays as it was: %s', async (_route, change) => {
		const { engine, root, start } = await opened();
		using _ = engine;
		const before = nodeStorage === 'arena' ? engine.diagnostics.arenaMemory() : undefined;
		expect(() => change(start)).toThrow('"bf\\"" is not made of this kind\'s slots, so a change gives all of them: prefix, quote');
		if (before !== undefined) expect(engine.diagnostics.arenaMemory().live).toBe(before.live);
		expect(String(start)).toBe('bf"');
		expect(String(engine.render(root))).toBe('x = bf"a"\n');
	});

	it('takes all its slots together, and is then read by them', async () => {
		const { engine, root, start } = await opened();
		using _ = engine;
		const made = edited(start, (draft) => {
			draft.prefix = 'r';
			draft.quote = "'";
		});
		expect([String(made), made.prefix(), made.quote()]).toEqual(["r'", 'r', "'"]);
		expect(String(made.$with.quote('"'))).toBe('r"');
		expect(String(start)).toBe('bf"');
		updateDraft(start, (draft: any) => {
			draft.prefix = 'r';
			draft.quote = "'";
		});
		expect(String(engine.render(root))).toBe("x = r'a'\n");
	});

	it('keeps its text when a comment beside it changes', async () => {
		const { engine, root, string, start } = await opened();
		using _ = engine;
		expect(String(edited(start, COMMENTED))).toBe('# c\nbf"');
		expect(String(edited(string, (draft) => COMMENTED(draft.stringStart)))).toBe('# c\nbf"a"');
		expect(String(edited(edited(start, COMMENTED), (draft) => void draft.$trivia.with({ leading: [] })))).toBe('bf"');
		updateDraft(start, COMMENTED as never);
		expect(String(engine.render(root))).toBe('x = # c\nbf"a"\n');
	});

	it('keeps its text through copies, a second placement and the release of its source', async () => {
		const { engine, root, string, start } = await opened();
		using _ = engine;
		const placed = string.$with.stringStart(start);
		const twice = engine.build.list([string, string]);
		const commented = edited(placed, (draft) => COMMENTED(draft.stringStart));
		engine.release(root);
		expect([String(placed), String(twice), String(commented)]).toEqual(['bf"a"', '[bf"a", bf"a"]', '# c\nbf"a"']);
		expect(() => placed.stringStart().$with.quote("'")).toThrow('is not made of this kind\'s slots');
		expect(String(placed)).toBe('bf"a"');
	});

	it('is passed over where slots are listed, counted or tested', async () => {
		const { engine, root, string, start } = await opened();
		using _ = engine;
		expect([...start.$query().$children]).toEqual([]);
		expect(engine.isEmptyNode(start)).toBe(false);
		const starts = root.$query().$descendants.ofType(engine.kinds.StringStart);
		expect([...starts.where((each: any) => each.quote.eq('"'))]).toEqual([]);
		expect([...starts.where((each: any) => each.prefix.eq('bf'))]).toEqual([]);
		expect(String(engine.render(string.$snapshot()))).toBe('bf"a"');
	});
});
