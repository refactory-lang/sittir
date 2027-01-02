// A print says what its places leave open (`arenaPublish`): bytes of a source
// that went out in no one piece, some that stand in two places, and a record
// it wrote that has no place. Over random runs of edits of every grammar's
// corpus, each printed and published: where it leaves nothing open, the tree
// stands in the output, or an item it doesn't stand for starts or ends with a
// blank, which the print may have left out as layout beside a changed place,
// or was written anew, and then has its place. Where it leaves something open
// though the tree stands, it was too careful: no more often than it is known
// to be. An emptied file writes nothing of its own, and its root, which the
// print doesn't name, stands for all of the output.
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { publication, recordWordsOf } from '../../common/src/built-arena.ts';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { decodeSideSpan, sideUnderRows, wordOf } from '../../common/src/record-cell.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries, loadStorageKindNameFromId } from '../src/validate/common.ts';
import { editsOf, numbers, tried, type Edit, type Node } from './corpus-edits.ts';

type Handle = object;
interface Addon {
	arenaPublish(handle: Handle, ...args: unknown[]): [text: string, words: number[], slots: string[]];
	arenaMoveToOutput(handle: Handle, owner: number, to: number, holders: number[], records: number[], leaves: number[], beside: number[], ...rest: unknown[]): number[] | null;
	readEntryText(handle: Handle, entry: number, start: number, end: number): string;
}
interface Print {
	readonly open: number;
	readonly written: ReadonlySet<number>;
	planned: boolean;
	readonly untold: unknown[];
}
type Arena = NonNullable<ReturnType<typeof arenaRefOf>>['arena'];

const OPEN = ['in no one piece', 'in two places', 'without a place'] as const;
type Counts = Readonly<Record<(typeof OPEN)[number], number>>;
const UNPLACED = 1 << OPEN.indexOf('without a place');
const HEADER = 5;
const SEED = 11;
const TREES = 300;
const LONGEST = 1500;
const RUN = 6;

/** How many prints of each grammar's run leave each thing open though the tree stands. */
const TOO_CAREFUL: Readonly<Record<string, Counts>> = {
	csharp: { 'in no one piece': 0, 'in two places': 39, 'without a place': 0 },
	go: { 'in no one piece': 0, 'in two places': 14, 'without a place': 0 },
	java: { 'in no one piece': 15, 'in two places': 11, 'without a place': 0 },
	python: { 'in no one piece': 0, 'in two places': 20, 'without a place': 4 },
	regex: { 'in no one piece': 0, 'in two places': 45, 'without a place': 0 },
	rust: { 'in no one piece': 0, 'in two places': 13, 'without a place': 0 },
	scm: { 'in no one piece': 0, 'in two places': 20, 'without a place': 0 },
	typescript: { 'in no one piece': 2, 'in two places': 13, 'without a place': 0 }
};

const addonOf = (grammar: string): Addon => createRequire(import.meta.url)(`../../${grammar}/native/index.cjs`) as Addon;

/** The bytes the record at `at` names as its own. */
function bytesOf(arena: Arena, at: number): { readonly entry: number; readonly start: number; readonly end: number } | undefined {
	const records = recordWordsOf(arena);
	const { format } = records;
	const side = sideUnderRows(records, records.words(at, 2)[wordOf(at, format) + 1]!);
	const held = side === 0 ? undefined : decodeSideSpan(records.words(side, 1), wordOf(side, format), format);
	return held && { entry: held.entry, ...held.span };
}

const startsOrEndsBlank = (text: string): boolean => text.trim().length < text.length;

beforeAll(() => void (publication.on = true));
afterAll(() => void (publication.on = false));

describe.each(allGrammars())('the %s corpus', (grammar) => {
	it(
		'says with each print what keeps its places from telling where the tree lies',
		async () => {
			const addon = addonOf(grammar);
			const { arenaPublish, arenaMoveToOutput } = addon;
			let arena: Arena;
			let print: Print | undefined;
			const printed = (): Print | undefined => print;
			addon.arenaPublish = (handle, ...args) => {
				const made = arenaPublish(handle, ...args);
				const [, records = 0, , , open = 0] = made[1];
				print = made[1].length === 0 ? undefined : { open, written: new Set(Array.from({ length: records }, (_, n) => made[1][HEADER + 3 * n]!)), planned: false, untold: [] };
				return made;
			};
			addon.arenaMoveToOutput = (handle, owner, to, holders, records, leaves, beside, ...rest) => {
				const refused = arenaMoveToOutput(handle, owner, to, holders, records, leaves, beside, ...rest);
				const { open, written, untold } = Object.assign(print!, { planned: true });
				if (open > 0 || refused === null) return refused;
				const sums = [0, 0, 0];
				for (let n = 0; n < holders.length / 6; n++) {
					const counts = holders.slice(6 * n + 2, 6 * n + 5);
					const [own, texts, sides] = [records, leaves, beside].map((items, part) => items.slice(sums[part], sums[part]! + counts[part]!)) as [number[], number[], number[]];
					counts.forEach((count, part) => void (sums[part]! += count));
					if (!refused.includes(n)) continue;
					const stands = [...own, ...sides].flatMap((at) => bytesOf(arena, at) ?? []);
					for (const text of texts) {
						const { entry, offset, length } = arena.textRefFields(text);
						if (length !== undefined) stands.push({ entry, start: offset!, end: offset! + length });
					}
					const items = stands.map(({ entry, start, end }) => addon.readEntryText(handle, entry, start, end));
					if (!own.some((at) => written.has(at)) && !items.some(startsOrEndsBlank)) untold.push(items);
				}
				return refused;
			};
			try {
				using engine = await createEngine(await languageByName(grammar), { nodeStorage: 'arena' });
				const random = numbers(SEED);
				const { apply, anEditOf } = editsOf(engine.build, await loadStorageKindNameFromId(grammar), random);
				const entries = loadCorpusEntries(grammar).filter(({ source }) => source.length < LONGEST);
				const untold: unknown[] = [];
				const careful = { [OPEN[0]]: 0, [OPEN[1]]: 0, [OPEN[2]]: 0 };
				let told = 0;
				for (let n = 0; n < TREES; n++) {
					const { name, source } = entries[random(entries.length)]!;
					const root = tried(() => engine.parse(source) as unknown as Node);
					const edits: Edit[] = [];
					while (root !== undefined && edits.length < RUN) {
						const edit = anEditOf(root);
						if (edit === undefined) break;
						edits.push(edit);
						({ arena } = arenaRefOf(root)!);
						print = undefined;
						if (tried(() => apply(root, edit)) === undefined) break;
						const made = printed();
						if (made === undefined) continue;
						const { written, planned, untold: items } = made;
						const open = written.has(arenaRefOf(root)!.at!) ? made.open : made.open & ~UNPLACED;
						if (open === 0) {
							told++;
							if (!planned || items.length > 0) untold.push({ name, source, edits: [...edits], planned, items });
						} else if (arena!.standsAsRead(arenaRefOf(root)!.at!)) for (const [bit, what] of OPEN.entries()) careful[what] += (open >> bit) & 1;
					}
					if (root !== undefined) tried(() => engine.release(root as never));
				}
				expect(untold).toEqual([]);
				expect(told).toBeGreaterThan(TREES);
				for (const what of OPEN) expect.soft(careful[what], `too careful: ${what}`).toBeLessThanOrEqual(TOO_CAREFUL[grammar]![what]);
			} finally {
				Object.assign(addon, { arenaPublish, arenaMoveToOutput });
			}
		},
		FULL_PIPELINE_TIMEOUT
	);
});
