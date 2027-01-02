import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Arena, cellFormatOf, chunkOf } from '@semmetree/common/engine';
import { grantBuilderBytes } from '../src/built-arena.ts';
import { PLAIN_KINDS } from '../src/node-data.ts';
import { languageSlotsOf } from './support/language-slots.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';

const fixture = JSON.parse(
	readFileSync(new URL('../../../rust/crates/semmetree-core/src/arena/text-resolution.json', import.meta.url), 'utf8')
) as {
	readonly sources: readonly string[];
	readonly refs: readonly {
		readonly source: number;
		readonly entry: number;
		readonly at: number;
		readonly text: string | null;
	}[];
	readonly words: readonly number[];
};

const backend = getActiveBackend();
const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;
type Records = ConstructorParameters<typeof Arena>[0];
const never = (): never => {
	throw new Error('the fixture holds no tree');
};

function chunks(): Records['read'] {
	const refsChunk = chunkOf(fixture.refs[0]!.at, format!);
	const refs = new Uint32Array(2 ** format!.chunkShift);
	refs.set(fixture.words);
	const meta = new Uint8Array(8);
	new Uint32Array(meta.buffer, 0, 2).set([1, fixture.words.length]);
	const sources = new Set(fixture.refs.map(({ entry }) => chunkOf(entry, format!)));
	return (chunk) => {
		if (chunk === refsChunk) return { refs, meta, allocation: 1 };
		return sources.has(chunk) ? { meta: new Uint8Array(8), allocation: 1 } : undefined;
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
				copy: never,
				copiedChanged: never,
				standing: never,
				release: () => [],
				reserve: () => undefined,
				cross: () => undefined,
				crossKeepingFailure: () => undefined,
				onFreed: () => undefined,
				drainLater: () => {},
				read: chunks(),
				entryText,
				parse: never,
				query: { descendants: never, planHolds: never },
				snapshotLayouts: never,
				slotLayouts: never,
				slotSeparator: never,
				sideOwners: never
			},
			never
		),
		(data) => data,
		{ current: {}, settle: <T>(node: T): T => node, hydrate: () => undefined, slots: languageSlotsOf({}), structure: {} } as never,
		{ words: {}, places: {}, leaves: {} }
	);

describe('one resolver gives a TextRef its text', () => {
	it.each(fixture.refs.filter((ref) => ref.text !== null).map((ref) => [JSON.stringify(ref.text), ref] as const))(
		'%s: as the Rust resolver gives it',
		(_name, ref) => {
			expect(arenaOf().textOf(ref.at)).toBe(ref.text);
		}
	);

	it('refuses a slice past its entry', () => {
		const past = fixture.refs.find((ref) => ref.text === null)!;
		expect(() => arenaOf().textOf(past.at)).toThrow(/is not a span/);
	});
});
