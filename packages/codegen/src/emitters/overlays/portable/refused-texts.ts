import { fillsWithout, leafChoicesOf, takingLoneNames } from '@semmetree/model/portable-table';
import type { PortableBuildArm, PortableBuildTable, PortableSlotRoute } from '@semmetree/model/portable-table';
import { byCodepoint } from '../../../bindings/vocabulary.ts';
import { wordLeafKinds } from '../../../compiler/model/reserved-wordsets.ts';
import type { NodeMap } from '../../../compiler/types.ts';

export interface RefusedTexts {
	readonly words: readonly string[];
	readonly unless?: string;
}

export type SlotTexts = ReadonlyMap<string, ReadonlyMap<string, RefusedTexts>>;

const VALUE = '$value';

type Outcome = 'taken' | 'refused' | 'untexted';

export function refusedTextsOf(built: PortableBuildTable, nodeMap: NodeMap): { readonly slots: SlotTexts; readonly root: SlotTexts } {
	const names = Object.values(built.values ?? {}).find((value) => value.names !== undefined)?.names;
	const table = names === undefined ? built : takingLoneNames(built, names).table;
	const reserved = new Set(nodeMap.wordLeafReserved ?? []);
	const wordIds = new Set(wordLeafKinds(nodeMap).flatMap((kind) => nodeMap.nodes.get(kind)?.kindId ?? []));
	const wordBuilders = new Set(Object.values(table.paths).flatMap(({ arms }) => arms.flatMap(({ kind, builder }) => (builder !== undefined && wordIds.has(kind) ? [builder] : []))));
	const listAt = (site: number | undefined): Readonly<Record<string, string | number>> => (site === undefined ? {} : table.slotWords![table.wordSites![site]!.words]!);
	const outcomeOf = ({ seats }: PortableSlotRoute, text: string): Outcome => {
		const open = seats.filter((seat) => fillsWithout(seat, 0));
		if (open.some(({ tokens }) => tokens !== undefined && Object.hasOwn(tokens, text))) return 'taken';
		const chosen = leafChoicesOf(open).find(({ pattern }) => pattern === undefined || new RegExp(pattern.source, pattern.flags).test(text))?.seat;
		if (chosen === undefined) return open.some((seat) => seat.text === true) ? 'taken' : 'untexted';
		const refused = chosen.wordSite === undefined ? wordBuilders.has(chosen.leaf!) && reserved.has(text) : typeof listAt(chosen.wordSite)[text] === 'string';
		return refused ? 'refused' : 'taken';
	};
	const wordsOf = ({ seats }: PortableSlotRoute): readonly string[] =>
		seats.flatMap(({ leaf, wordSite }) => [...Object.entries(listAt(wordSite)).flatMap(([text, taken]) => (typeof taken === 'string' ? [text] : [])), ...(leaf !== undefined && wordBuilders.has(leaf) ? reserved : [])]);
	const textsIn = (arms: readonly PortableBuildArm[]): ReadonlyMap<string, RefusedTexts> => {
		const routes = Map.groupBy(arms.flatMap(({ slots }) => slots), ({ name }) => name);
		const respelled = new Set(arms.flatMap(({ template }) => template?.slot ?? []));
		const flags = Map.groupBy(arms.flatMap(({ modifiers }) => Object.entries(modifiers).flatMap(([flag, { template }]) => (template === undefined ? [] : [{ flag, slot: template.slot }]))), ({ slot }) => slot);
		const spelled = new Set(arms.flatMap(({ when }) => when.flatMap((test) => ('spelled' in test ? [`${test.spelled} ${test.value}`] : []))));
		const refusedAt = (name: string, held: readonly PortableSlotRoute[]): readonly string[] =>
			[...new Set(held.flatMap(wordsOf))].filter((text) => {
				const outcomes = held.map((route) => outcomeOf(route, text));
				return !spelled.has(`${name} ${text}`) && !outcomes.includes('taken') && outcomes.includes('refused');
			});
		const texts = [...routes].flatMap(([name, held]): (readonly [string, RefusedTexts])[] => {
			const words = respelled.has(name) ? [] : refusedAt(name, held);
			const unless = [...new Set((flags.get(name) ?? []).map(({ flag }) => flag))];
			return words.length === 0 || unless.length > 1 ? [] : [[name, { words: words.toSorted(byCodepoint), ...(unless[0] === undefined ? {} : { unless: unless[0] }) }]];
		});
		const own = reserved.size > 0 && arms.length > 0 && arms.every(({ builder }) => builder !== undefined && wordBuilders.has(builder));
		return new Map(own ? [...texts, [VALUE, { words: [...reserved].sort(byCodepoint) }]] : texts);
	};
	const same = (one: RefusedTexts | undefined, other: RefusedTexts | undefined): boolean => JSON.stringify(one) === JSON.stringify(other);
	const entries = Object.entries(table.paths).sort(([a], [b]) => byCodepoint(a, b));
	const kept = (texts: readonly (readonly [string, ReadonlyMap<string, RefusedTexts>])[]): SlotTexts => new Map(texts.filter(([, held]) => held.size > 0));
	const slots = kept(entries.map(([path, { arms }]) => [path, textsIn(arms)]));
	const root = kept(
		entries.map(([path, { arms }]) => {
			const own = arms.filter(({ holders }) => holders === undefined);
			return [path, new Map(own.length === arms.length ? [] : [...textsIn(own)].filter(([name, texts]) => !same(texts, slots.get(path)?.get(name))))];
		})
	);
	return { slots, root };
}
