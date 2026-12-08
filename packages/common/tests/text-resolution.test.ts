import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Arena, cellFormatOf, chunkOf, wordOf } from '@sittir/common/engine';
import { PLAIN_KINDS } from '../src/node-data.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/text-resolution.json', import.meta.url), 'utf8')) as {
	readonly sources: readonly string[];
	readonly refs: readonly { readonly source: number; readonly entry: number; readonly at: number; readonly text: string | null }[];
	readonly words: readonly number[];
};

const backend = getActiveBackend();
const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;
type Records = ConstructorParameters<typeof Arena>[0];
const never = (): never => {
	throw new Error('the fixture holds no tree');
};

function chunks(): Records['read'] {
	const encoder = new TextEncoder();
	const refsChunk = chunkOf(fixture.refs[0]!.at, format!);
	const refs = new Uint32Array(2 ** format!.chunkShift);
	refs.set(fixture.words);
	const meta = new Uint8Array(format!.textRef.startsByte + refs.length / 8);
	new Uint32Array(meta.buffer, 0, 2).set([1, fixture.words.length]);
	for (const { at } of fixture.refs) meta[format!.textRef.startsByte + (wordOf(at, format!) >> 3)]! |= 1 << (wordOf(at, format!) & 7);
	const sources = new Map<number, Uint8Array>();
	fixture.refs.forEach(({ source, entry }) => {
		const bytes = sources.get(chunkOf(entry, format!)) ?? new Uint8Array(2 ** format!.chunkShift);
		sources.set(chunkOf(entry, format!), bytes);
		const text = encoder.encode(fixture.sources[source]!);
		new DataView(bytes.buffer).setUint32(wordOf(entry, format!), text.length, true);
		bytes.set(text, wordOf(entry, format!) + format!.sourceEntry.headBytes);
	});
	return (chunk) => {
		if (chunk === refsChunk) return { refs, meta };
		const bytes = sources.get(chunk);
		return bytes === undefined ? undefined : { bytes, meta: new Uint8Array(8) };
	};
}

const arenaOf = (): Arena =>
	new Arena(
		{
			format: format!,
			owner: {},
			kinds: PLAIN_KINDS,
			words: never,
			bytes: never,
			bump: () => undefined,
			release: () => [],
			cross: () => undefined,
			onFreed: () => undefined,
			read: chunks(),
			parse: never,
			unitSpan: never,
			query: { descendants: never, planHolds: never },
			snapshotLayouts: never,
			slotLayouts: never,
			slotSeparator: never,
			isEmpty: never
		},
		(data) => data,
		{ current: {}, settle: <T>(node: T): T => node, hydrate: () => undefined, querySlots: {}, structure: {} } as never,
		{ withs: {}, words: {}, cells: {}, places: {}, leaves: {} }
	);

describe('one resolver gives a TextRef its text', () => {
	it.each(fixture.refs.filter((ref) => ref.text !== null).map((ref) => [JSON.stringify(ref.text), ref] as const))('%s: as the Rust resolver gives it', (_name, ref) => {
		expect(arenaOf().textOf(ref.at)).toBe(ref.text);
	});

	it('refuses a slice past its entry', () => {
		const past = fixture.refs.find((ref) => ref.text === null)!;
		expect(() => arenaOf().textOf(past.at)).toThrow(/is not a span/);
	});

	it('refuses an address no TextRef starts at', () => {
		expect(() => arenaOf().textOf(fixture.refs[0]!.at + 1)).toThrow(/no TextRef starts/);
	});
});
