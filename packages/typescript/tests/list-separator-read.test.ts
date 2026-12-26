import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

const membersOf = (source: string) => (ts.parse(source).statements()[0] as any).$query().$descendants.ofType(ts.kinds.ObjectTypeContent).at(0);

describe('a read list answers the separator its source used', () => {
	it.each([
		['type T = { a: string, b: number, c: boolean };', ts.kinds.Comma],
		['type T = { a: string; b: number; c: boolean };', ts.kinds.Semi]
	])('%s', (source, expected) => {
		expect(membersOf(source).separator()).toBe(expected);
	});

	it('answers the majority of a mixed list', () => {
		expect(membersOf('type T = { a: string, b: number, c: boolean; d: string };').separator()).toBe(ts.kinds.Comma);
		expect(membersOf('type T = { a: string; b: number; c: boolean, d: string };').separator()).toBe(ts.kinds.Semi);
	});

	it('answers the separator a gap spells across a comment in it', () => {
		const automatic = membersOf('type T = {\n  a: number\n  b: string\n}\n').separator();
		expect(automatic).not.toBe(ts.kinds.Comma);
		expect(automatic).not.toBe(ts.kinds.Semi);
		expect(membersOf('type T = {\n  a: number, // note\n  b: string\n}\n').separator()).toBe(ts.kinds.Comma);
		expect(membersOf('type T = {\n  a: number // note\n  b: string\n}\n').separator()).toBe(automatic);
	});

	it('answers the separator the engine renders for a list with no gap to measure', () => {
		expect(membersOf('type T = { a: string };').separator()).toBe(ts.kinds.Semi);
	});

	it('rebuilding with the answered separator keeps the separator the source used', () => {
		for (const [source, expected] of [
			['type T = { a: string, b: number, c: boolean };', 'a: string,\nb: number,\nc: boolean,'],
			['type T = { a: string; b: number; c: boolean };', 'a: string;\nb: number;\nc: boolean;']
		] as const) {
			const list = membersOf(source);
			const rebuilt = ts.build.objectTypeContent({ separator: list.separator() } as never, ...list.items()) as { $render(): string };
			expect(rebuilt.$render()).toBe(expected);
		}
	});
});

describe.each(['object', 'arena'] as const)('the separator of an edited list, in %s storage', (nodeStorage) => {
	const edited = async (source: string) => {
		const engine = await createEngine(typescript, { nodeStorage });
		const members = (engine.parse(source).statements()[0] as any).$query().$descendants.ofType(engine.kinds.ObjectTypeContent).at(0);
		return { engine, list: members.$withEdits((draft: any) => void draft.splice(1, 1)) };
	};

	it.each([
		['type T = { a: string, b: number, c: boolean };', 'Comma', 'a: string,\nc: boolean'],
		['type T = {\n  a: string\n  b: number\n  c: boolean\n};', 'AutomaticSemicolon', 'a: string\nc: boolean']
	] as const)('is the one its own slot stores: %s', async (source, separator, printed) => {
		const { engine, list } = await edited(source);
		expect(list.separator()).toBe(engine.kinds[separator]);
		expect(String(list)).toBe(printed);
	});

	it('is the default where the source wrote it, and for a list a builder made without choosing one', async () => {
		const { engine, list } = await edited('type T = { a: string; b: number; c: boolean };');
		expect(list.separator()).toBe(engine.kinds.Semi);
		expect(String(list)).toBe('a: string;\nc: boolean');
		expect(engine.build.objectTypeContent(...list.items()).separator()).toBe(engine.kinds.Semi);
	});
});
