import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { QuerySlots } from '@semmetree/types';
import csharp from '@semmetree/csharp';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import { sourceTextOf, spanOf } from '../src/node-data.ts';
import { slotItems } from '../src/record-view.ts';
import { hooks as csharpHooks } from '../../csharp/src/api.ts';
import { hooks as pythonHooks } from '../../python/src/api.ts';
import { hooks as rustHooks } from '../../rust/src/api.ts';
import { hooks as typescriptHooks } from '../../typescript/src/api.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const source = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const isNode = (value: unknown): value is object => typeof value === 'object' && value !== null;
const SIDES = ['leading', 'inner', 'trailing'] as const;

const RUST = '//! Ω of the file\n\n/// says é\n/** a block\n * of docs */\nfn f(/* 🦀 a */ a: T, b: T /**/) { // end\n    /* one */ g(1 /* two */); // three\n}\n// last';
const LANGUAGES = [
	['rust', rust, rustHooks.querySlots, RUST],
	['rust, one of its own files', rust, rustHooks.querySlots, source('rust/crates/semmetree-core/src/arena/side.rs')],
	['typescript', typescript, typescriptHooks.querySlots, '/** docs é */\nfunction f(/* a */ a: T /* b */): void { // end\n\treturn; // three\n}\n// last\n'],
	['python', python, pythonHooks.querySlots, '# Ω\ndef f(a, # one\n      b):\n    # two\n    pass  # three\n'],
	['csharp', csharp, csharpHooks.querySlots, '// Ω\nclass C {\n    /* one */ int a; // two\n#region R // three\n    int b;\n#endregion\n}\n']
] as const;

type Row = readonly [kind: number, start: number | undefined, end: number | undefined, text: string | undefined];

function* nodesUnder(node: any, querySlots: QuerySlots): Iterable<any> {
	yield node;
	const slots = (querySlots[node.$type] ?? []).filter(([, , keyword]) => keyword === undefined).flatMap(([accessor]) => slotItems(node, accessor));
	const sides = SIDES.flatMap((side) => node.$trivia?.[side]?.() ?? []);
	for (const part of [...slots, ...sides]) if (isNode(part)) yield* nodesUnder(part, querySlots);
}

const rowOf = (node: any): Row => {
	const span = spanOf(node);
	return [node.$type, span?.start, span?.end, sourceTextOf(node)];
};

/** Every comment under `root` and every node inside one. */
function commentsUnder(root: any, querySlots: QuerySlots): any[] {
	const comments = [...nodesUnder(root, querySlots)].flatMap((node) => SIDES.flatMap((side) => (node.$trivia?.[side]?.() ?? []).filter(isNode)));
	return comments.flatMap((comment) => [...nodesUnder(comment, querySlots)]);
}

describe.each(LANGUAGES)('the comments of a parsed file and what lies in them: %s', (_, language: any, querySlots, text) => {
	it.each([
		['\\n', text],
		['\\r\\n', text.replaceAll('\n', '\r\n')]
	])('hold in both storages the bytes they took in a source with %s and the text there', async (_, given) => {
		const bytes = Buffer.from(given);
		using objects = await language.createEngine({ nodeStorage: 'object' });
		using arena = await language.createEngine({ nodeStorage: 'arena' });
		const [expected, rows] = [objects, arena].map((engine) => commentsUnder(engine.parse(given), querySlots).map(rowOf));
		expect(expected!.length).toBeGreaterThan(3);
		for (const [kind, start, end, held] of expected!) expect([kind, held]).toEqual([kind, bytes.subarray(start, end).toString()]);
		expect(rows).toEqual(expected);
	});
});

describe('the comments an update leaves alone, in arena storage', () => {
	let engine: any;
	beforeEach(async () => void (engine = await rust.createEngine({ nodeStorage: 'arena' })));
	afterEach(() => engine.dispose());

	it.each([
		['\\n', RUST],
		['\\r\\n', RUST.replaceAll('\n', '\r\n')]
	])('keep their text, read from a source with %s', (_, given) => {
		const root = engine.parse(given);
		const before = commentsUnder(root, rustHooks.querySlots).map(String);
		root.$update((draft: any) => void (draft.statements[0].name = 'h'));
		expect(String(root)).toContain('fn h(');
		expect(commentsUnder(root, rustHooks.querySlots).map(String)).toEqual(before);
	});

	it.fails('hold none of the bytes of the input the rest of the tree leaves', () => {
		const taken = (padding: number): unknown => {
			const root = engine.parse(`/// docs\nfn f(a: T) { /* in */ }\nfn g() { "${'x'.repeat(padding)}"; }\n`);
			root.$update((draft: any, build: any) => {
				const [fn] = draft.statements;
				fn.parameters = build.parameters();
				fn.body = build.block();
				fn.name = 'h';
				draft.statements = [fn];
			});
			const { chunks, live } = engine.diagnostics.arenaMemory();
			const printed = String(root);
			engine.release(root);
			return { chunks, live, printed };
		};
		taken(0);
		const small = taken(0);
		expect(small).toMatchObject({ printed: expect.stringContaining('/// docs\nfn h()') });
		expect(taken(4 << 20)).toEqual(small);
	});
});
