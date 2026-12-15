import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Arena, cellFormatOf, chunkOf } from '@sittir/common/engine';
import { grantBuilderBytes } from '../src/built-arena.ts';
import { PLAIN_KINDS } from '../src/node-data.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/text-resolution.json', import.meta.url), 'utf8')) as {
	readonly sources: readonly string[];
	readonly refs: readonly { readonly source: number; readonly entry: number; readonly at: number; readonly text: string | null }[];
	readonly words: readonly (readonly number[])[];
};

const backend = getActiveBackend();
const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;
type Records = ConstructorParameters<typeof Arena>[0];
const never = (): never => {
	throw new Error('the fixture holds no tree');
};

function chunks(): Records['read'] {
	const chunks = [...new Set(fixture.refs.map(({ at }) => chunkOf(at, format!)))];
	const written = new Map(chunks.map((chunk, index) => {
		const words = fixture.words[index]!;
		const refs = new Uint32Array(2 ** format!.chunkShift);
		refs.set(words);
		const meta = new Uint8Array(8);
		new Uint32Array(meta.buffer, 0, 2).set([1, words.length]);
		return [chunk, { refs, meta }] as const;
	}));
	const sources = new Set(fixture.refs.map(({ entry }) => chunkOf(entry, format!)));
	return (chunk) => {
		if (written.has(chunk)) return written.get(chunk);
		return sources.has(chunk) ? { meta: new Uint8Array(8) } : undefined;
	};
}

const entryText = (entry: number): string => fixture.sources[fixture.refs.find((ref) => ref.entry === entry)!.source]!;

const arenaOf = (): Arena =>
	new Arena(
		grantBuilderBytes(
			{
				format: format!,
				owner: {},
				kinds: PLAIN_KINDS,
				words: never,
				textRefs: never,
				bump: () => undefined,
				release: () => [],
				cross: () => undefined,
				onFreed: () => undefined,
				read: chunks(),
				entryText,
				parse: never,
				query: { descendants: never, planHolds: never },
				snapshotLayouts: never,
				slotLayouts: never,
				slotSeparator: never,
				isEmpty: never
			},
			never
		),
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
});
