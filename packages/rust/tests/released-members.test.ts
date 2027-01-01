import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { cellFormatOf } from '@semmetree/common/engine';
import { recordOf } from '@semmetree/common/utils';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';

type Node = { [member: string]: any } & Disposable;
type Call = { readonly member: string; readonly run: (node: Node) => unknown };

const SOURCE = 'fn a() { x; }\nfn b() { y; }\nfn c() { z; }\n';
const RELEASED = /released|freed/;
const COMMENT = '// c';

const ANSWERS_BY_DESIGN: Readonly<Record<string, (stale: Node, other: Node) => void>> = {
	$engine: (stale, other) => expect(stale.$engine()).toBe(other.$engine()),
	$equals: (stale, other) => expect(stale.$equals(other)).toBe(false),
	toJSON: (stale) => expect(() => stale.toJSON()).toThrow(/no JSON form/)
};

function functionKeys(value: object): string[] {
	const keys = new Set<string>();
	for (let level: object | null = value; level !== null && level !== Object.prototype; level = Object.getPrototypeOf(level)) {
		for (const key of Object.getOwnPropertyNames(level)) if (key !== 'constructor' && typeof (value as Record<string, unknown>)[key] === 'function') keys.add(key);
	}
	return [...keys].sort();
}

function slotNames(node: Node): string[] {
	return functionKeys(node).filter((key) => !key.startsWith('$') && key !== 'toString' && key !== 'toJSON');
}

function callsOf(node: Node): Call[] {
	const calls: Call[] = [];
	const slot = slotNames(node)[0];
	for (const member of functionKeys(node)) calls.push({ member, run: (stale) => (member === '$has' ? stale.$has(slot ?? 'name') : stale[member]()) });
	for (const facet of ['$trivia', '$with'] as const) {
		const members = node[facet];
		if (members === undefined || members === null) continue;
		for (const key of functionKeys(members)) {
			if (key === 'with' && facet === '$trivia') {
				calls.push({ member: '$trivia.with(sides)', run: (stale) => stale.$trivia.with({ leading: [COMMENT] }) });
			} else if (facet === '$trivia') {
				calls.push({ member: `$trivia.${key}()`, run: (stale) => stale.$trivia[key]() });
				calls.push({ member: `$update(${key})`, run: (stale) => stale.$update((draft: Node) => void (draft.$trivia[key] = [COMMENT])) });
			} else {
				const value: unknown = node[key]?.();
				const args = Array.isArray(value) ? value : [value];
				calls.push({ member: `$with.${key}`, run: (stale) => stale.$with[key](...args) });
			}
		}
	}
	return calls;
}

function ownsToString(value: object): boolean {
	for (let level: object | null = value; level !== null && level !== Object.prototype; level = Object.getPrototypeOf(level)) {
		if (Object.getOwnPropertyDescriptor(level, 'toString') !== undefined) return true;
	}
	return false;
}

function materialized(result: unknown, depth = 0): unknown {
	if (result === null || typeof result !== 'object' || depth > 1) return result;
	if ('$render' in result && typeof result.$render === 'function') return String(result.$render());
	if (Symbol.iterator in result) return [...(result as Iterable<unknown>)];
	if (ownsToString(result)) return String(result);
	return Object.keys(result).map((key) => materialized((result as Record<string, unknown>)[key], depth + 1));
}

function unrefused(stale: Node, calls: readonly Call[], other: Node): string[] {
	const answered: string[] = [];
	for (const { member, run } of calls) {
		const designed = ANSWERS_BY_DESIGN[member];
		if (designed !== undefined) {
			designed(stale, other);
			continue;
		}
		try {
			materialized(run(stale));
			answered.push(`${member} answered`);
		} catch (error) {
			if (!RELEASED.test(String(error))) answered.push(`${member} refused otherwise: ${String(error).slice(0, 120)}`);
		}
	}
	return answered;
}

const BUILT_MINTED = 'built record view a slot read mints (Arena.node), with an inner site';
const PARSED_MINTED = 'coordinate view a slot read mints (Arena.node), with an inner site';

interface Shapes {
	readonly 'built record view': Node;
	readonly [BUILT_MINTED]: Node;
	readonly 'built leaf': Node;
	readonly 'coordinate view': Node;
	readonly [PARSED_MINTED]: Node;
	readonly 'parsed leaf': Node;
}

const built = (rs: Node, name: string): Node => rs.build.functionItem({ name: rs.build.identifier(name), parameters: rs.build.parameters(), body: rs.build.block() });

type BuiltShapes = Pick<Shapes, 'built record view' | typeof BUILT_MINTED | 'built leaf'>;
type ParsedShapes = Pick<Shapes, 'coordinate view' | typeof PARSED_MINTED | 'parsed leaf'>;

function builtShapes(rs: Node): { readonly holder: Node; readonly shapes: BuiltShapes } {
	const block = rs.build.block();
	const holder = rs.build.functionItem({ name: rs.build.identifier('f'), parameters: rs.build.parameters(), body: block });
	const minted = holder.body();
	expect([minted === block, minted.$equals(block)]).toEqual([false, true]);
	return { holder, shapes: { 'built record view': holder, [BUILT_MINTED]: minted, 'built leaf': holder.name() } };
}

function parsedShapes(root: Node): ParsedShapes {
	const item = root.statements()[0]!;
	return { 'coordinate view': item, [PARSED_MINTED]: item.body(), 'parsed leaf': item.name() };
}

async function reused(at: number, again: () => Node): Promise<Node> {
	for (let n = 0; n < 1 << 20; n++) {
		const fresh = again();
		if (recordOf(fresh) === at) return fresh;
		fresh[Symbol.dispose]();
		if (n % 4096 === 0) await nextTurn();
	}
	throw new Error(`nothing came back to address ${at}`);
}

function chunkShift(): number {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
	const format = cellFormatOf(status.native);
	if (format === undefined) throw new Error('the native backend gives no record format');
	return format.chunkShift;
}

async function chunkComesBack(rs: Node, chunk: number, shift: number): Promise<Node> {
	for (let n = 0; n < 1 << 18; n++) {
		const fresh = rs.parse(SOURCE);
		if (recordOf(fresh)! >>> shift === chunk) return fresh;
		fresh[Symbol.dispose]();
		if (n % 4096 === 0) await nextTurn();
	}
	throw new Error(`chunk ${chunk} never came back`);
}

function sealChunkOf(rs: Node, holder: Node, shift: number): number {
	const chunk = recordOf(holder)! >>> shift;
	for (let n = 0; n < 1 << 16; n++) {
		const filler = built(rs, 'p');
		const past = recordOf(filler)! >>> shift !== chunk;
		filler[Symbol.dispose]();
		if (past) return chunk;
	}
	throw new Error(`chunk ${chunk} never filled`);
}

function census(shapes: Partial<Shapes>, other: Node): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const [shape, stale] of Object.entries(shapes) as [string, Node][]) {
		const calls = CALLS.get(stale)!;
		const surveyed = calls.map(({ member }) => member);
		expect(surveyed).toEqual(expect.arrayContaining(['$render', '$trivia.leading()', '$update(leading)']));
		if (shape.endsWith('with an inner site')) expect(surveyed).toEqual(expect.arrayContaining(['$trivia.inner()', '$trivia.with(sides)', '$update(inner)']));
		out[shape] = unrefused(stale, calls, other);
	}
	return out;
}

const CALLS = new WeakMap<Node, Call[]>();
function surveyed<S extends Partial<Shapes>>(shapes: S): S {
	for (const stale of Object.values(shapes) as Node[]) CALLS.set(stale, callsOf(stale));
	return shapes;
}

const NONE = (shapes: Partial<Shapes>): Record<string, string[]> => Object.fromEntries(Object.keys(shapes).map((shape) => [shape, []]));

describe('every public member of a view, arena storage, once its record is released', () => {
	it('refuses on every view shape while the chunk is held live by another node', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const root = rs.parse(SOURCE);
		const kept = rs.build.sourceFile({ statements: [root.statements()[1]] });
		const keptBuilt = built(rs, 'k');
		const { holder, shapes: builtViews } = builtShapes(rs);
		const shapes = surveyed({ ...builtViews, ...parsedShapes(root) });
		const other = rs.parse(SOURCE).statements()[0];
		root[Symbol.dispose]();
		holder[Symbol.dispose]();
		await nextTurn();
		expect(census(shapes, other)).toEqual(NONE(shapes));
		expect([String(kept.$render()), String(keptBuilt.$render())]).toEqual(['fn b() { y; }\n', 'fn k() {}']);
	});

	it('refuses the text of a parsed leaf read before its release', async () => {
		using rs = await rust.createEngine({ nodeStorage: 'arena' });
		const root = rs.parse(SOURCE);
		const [statement] = root.statements();
		if (typeof statement !== 'object' || statement.$type !== TSKindId.FunctionItem) throw new Error('the source reads as a function item');
		const leaf = statement.name();
		if (leaf.$type !== TSKindId.Identifier) throw new Error('the function is named by an identifier');
		expect([leaf.$text(), leaf.$text()]).toEqual(['a', 'a']);
		rs.release(root);
		await nextTurn();
		expect(() => leaf.$text()).toThrow(RELEASED);
	});

	it('refuses on every parsed view shape once its address holds another record', async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const root = rs.parse(SOURCE);
		const at = recordOf(root)!;
		const shapes = surveyed(parsedShapes(root));
		root[Symbol.dispose]();
		await nextTurn();
		const fresh = await reused(at, () => rs.parse(SOURCE));
		const other = fresh.statements()[0];
		expect(census(shapes, other)).toEqual(NONE(shapes));
	}, 120_000);

	it("refuses on every built view shape once its chunk's number holds another chunk", async () => {
		using rs = (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
		const shift = chunkShift();
		const { holder, shapes: builtViews } = builtShapes(rs);
		const shapes = surveyed(builtViews);
		const chunk = sealChunkOf(rs, holder, shift);
		holder[Symbol.dispose]();
		await nextTurn();
		const fresh = await chunkComesBack(rs, chunk, shift);
		expect(census(shapes, fresh.statements()[0])).toEqual(NONE(shapes));
	}, 120_000);
});
