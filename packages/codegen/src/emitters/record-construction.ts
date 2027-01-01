import { recordViewName } from './viewed-kinds.ts';
import { asciiJson } from '../util/generated-source.ts';
import { storageNodeOf } from '../compiler/model/node-map.ts';
import type { AssembledAlias, AssembledList, AssembledNode, AssembledNonterminal, AuthoredCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { oneValueSetters, triviaMembers, UPDATE_MEMBER_LINE, withLines, type HeldRead, type SetterEntry, type TriviaPositions } from './node-members.ts';

import type { RecordLayout, RecordPlace } from './record-layout.ts';
import { nodeRecordLayout } from './render-module.ts';
import { rustFieldIdent } from '../util/rust-identifier.ts';

export const SETTER_IMPORTS = ['builtInputs', 'handleOf', 'listSettingsOf', 'patchesByCopy', 'setListOptions', 'setSlot', 'setSlots'] as const;

export const RECORD_CONSTRUCTION_IMPORTS = [
	'engineArenaOf',
	'storeCell',
	'storeCount',
	'storeFlag',
	'storeList',
	'storeListOptions',
	'leafText',
	'RELEASE_COUNT',
	'triviaLeading',
	'triviaTrailing',
	'triviaInner',
	'handleRender',
	'handleToString',
	'handleEngine',
	'handleUpdate',
	'handleDispose',
	'SELF'
] as const;

export const RECORD_VIEW_TYPES = ['BuiltText', 'BuiltViews', 'LeafSite', 'Link', 'RecordHandle', 'TreeHandle'] as const;

export function recordPlacesOf(node: AssembledNode, nodeMap: NodeMap): ReadonlyMap<string, RecordPlace> | undefined {
	const layout = nodeRecordLayout(node, nodeMap);
	if (layout === undefined) return undefined;
	const fields = new Map(layout.places.map((place) => [place.field, place]));
	const places = new Map<string, RecordPlace>();
	for (const slot of storageNodeOf(node).slots) {
		const place = fields.get(rustFieldIdent(slot.storageName));
		if (place === undefined) return undefined;
		places.set(slot.storageKey, place);
	}
	return places;
}

export interface RecordConstruction {
	readonly node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>;
	readonly kind: string;
	readonly slots: readonly AssembledNonterminal[];
	readonly listOptions?: { readonly delimiter: boolean; readonly separator: boolean };
	readonly setters: readonly SetterEntry[] | undefined;
	readonly inputs: readonly HeldRead[] | 'kind';
	readonly readers?: readonly string[];
	readonly check?: string;
	readonly result: string;
	readonly ownerStorage?: string;
}

export interface RecordParts {
	readonly tail: readonly string[];
	readonly patchTail: readonly string[] | undefined;
	readonly slotTail: (storageKey: string) => readonly string[];
	readonly optionsTail: readonly string[] | undefined;
	readonly after: readonly string[];
}

interface PlacedSlot {
	readonly place: RecordPlace;
	readonly local: string;
	readonly accessor: string;
}

function slotStore({ place, local }: PlacedSlot): string[] {
	if ('count' in place) return [`  storeCount(record.data, record.base + ${place.word}, ${local});`];
	if ('bit' in place) return [`  if (${local}) storeFlag(record.data, record.base + ${place.word}, ${2 ** place.bit});`];
	if (place.run) return [`  storeList(arena, record, ${place.word}, ${local});`];
	return [`  storeCell(arena, record, ${place.word}, ${local});`];
}

function ownedListSlot(node: { readonly kind: string }, placed: readonly PlacedSlot[], storage: string | undefined): PlacedSlot | undefined {
	if (storage === undefined) return undefined;
	const slot = placed.find(({ local }) => local === storage);
	if (slot === undefined || 'count' in slot.place || 'bit' in slot.place || slot.place.run) throw new Error(`recordParts: ${node.kind} keeps the list it owns in ${storage}, which is no cell it stores`);
	return slot;
}

export function recordParts(spec: RecordConstruction, nodeMap: NodeMap, views: BuiltViewTable): RecordParts {
	const places = recordPlacesOf(spec.node, nodeMap);
	const layout = nodeRecordLayout(spec.node, nodeMap);
	if (places === undefined || layout === undefined) {
		return { tail: recordRefusalLines(spec.node), patchTail: recordRefusalLines(spec.node), slotTail: () => recordRefusalLines(spec.node), optionsTail: undefined, after: [] };
	}
	views.width(spec.node, layout);
	const placed = spec.slots.map((slot): PlacedSlot => {
		const place = places.get(slot.storageKey);
		if (place === undefined) throw new Error(`recordTailLines: ${spec.node.kind}.${slot.name} has no record place`);
		return { place, local: slot.storageKey, accessor: slot.propertyName };
	});
	const options = spec.listOptions;
	const listOptions = options === undefined ? undefined : `${options.delimiter ? '_delimiter' : 'undefined'}, ${options.separator ? '_separator' : 'undefined'}`;
	const owned = ownedListSlot(spec.node, placed, spec.ownerStorage);
	const verified = `  handle?.verifyStored?.(${spec.kind}, { ${spec.slots.map((slot) => slot.storageKey).join(', ')} });`;
	const checked = spec.check === undefined ? [] : [`  ${spec.check};`];
	const tail = [
		'  const arena = engineArenaOf(handle);',
		verified,
		'  return arena.scope(() => {',
		`    const record = arena.record(${spec.kind});`,
		...placed.flatMap((slot) => slotStore(slot).map((line) => `  ${line}`)),
		...(listOptions === undefined ? [] : [`    storeListOptions(arena, record, ${listOptions});`]),
		`    const node = arena.viewAs(record, ${views.viewOfBuilt(spec.node)}${owned === undefined ? '' : `, ${owned.place.word}, ${owned.local}`});`,
		...checked.map((line) => `  ${line}`),
		`    return node as unknown as ${spec.result};`,
		'  });'
	];
	const changeOf = (slot: PlacedSlot): string => `{ at: ${placed.indexOf(slot)}, key: ${asciiJson(slot.local)}, value: ${slot.local} }`;
	const settings = [...(listOptions === undefined ? (owned === undefined ? [] : ['undefined']) : [`[${listOptions}]`]), ...(owned === undefined ? [] : [changeOf(owned)])];
	const patchTail = [
		verified,
		`  const node = setSlots(${['source', spec.kind, `[${placed.map(changeOf).join(', ')}]`, ...settings].join(', ')});`,
		...checked,
		`  return node as unknown as ${spec.result};`
	];
	const slotTail = (storageKey: string): string[] => {
		if (spec.check !== undefined) throw new Error(`recordParts: ${spec.node.kind} checks its slots together, so no one slot is written alone`);
		const at = placed.findIndex((candidate) => candidate.local === storageKey);
		if (at < 0) throw new Error(`recordParts: ${spec.node.kind} stores no slot ${storageKey}`);
		return [`  return setSlot(source, ${spec.kind}, ${asciiJson(spec.node.kind)}, ${at}, ${asciiJson(placed[at]!.accessor)}, ${asciiJson(storageKey)}, ${storageKey}) as unknown as ${spec.result};`];
	};
	const sided = options !== undefined && (options.delimiter || options.separator);
	const optionsTail = sided ? [`  return setListOptions(source, ${spec.kind}, ${listOptions}) as unknown as ${spec.result};`] : undefined;
	if (spec.inputs === 'kind') {
		views.requireWith(spec.node);
		return { tail, patchTail, slotTail, optionsTail, after: [] };
	}
	const setters = spec.setters ?? [];
	const rows = [
		...placed.map(({ place, local }) => placeRow(place, local)),
		...(sided ? [`['side', ${options.delimiter}, ${options.separator}]`] : [])
	];
	return {
		tail,
		patchTail: setters.length === 0 ? undefined : patchTail,
		slotTail,
		optionsTail,
		after: views.with(spec.node, spec.inputs, spec.readers ?? [], setters, rows)
	};
}

export function patchTwinLines(head: readonly string[], impl: string, twin: string, patchTail: readonly string[]): string[] {
	const opening = new RegExp(`^(?:export )?function ${impl}\\(`);
	const at = head.findIndex((line) => line.endsWith('{') && opening.test(line));
	if (at < 0) throw new Error(`record views: ${impl} has no implementation signature to patch`);
	const signature = head[at]!.replace(opening, () => `function ${twin}$patch(source: object, `).replace('(source: object, )', () => '(source: object)');
	return [signature, ...head.slice(at + 1), ...patchTail, '}'];
}

export function recordRefusalLines(node: { readonly kind: string }): string[] {
	return [`  throw new Error(${asciiJson(`${node.kind} has no record view, so a record engine cannot build it yet`)});`];
}

function leafMakerLines(name: string, typeExpr: string, trivia: TriviaPositions | undefined): string[] {
	return [
		`function ${name}(tree: TreeHandle, textRef: BuiltText, site: LeafSite | undefined, allocation: number | undefined, releaseCount: number, link: Link | null): object {`,
		'  const node = {',
		`    $type: ${typeExpr},`,
		'    $tree: tree,',
		'    $textRef: textRef,',
		'    $site: site,',
		'    $allocation: allocation,',
		'    $link: link,',
		'    [RELEASE_COUNT]: releaseCount,',
		'    $_layout: undefined,',
		'    $text: leafText,',
		'    $render: handleRender,',
		'    toString: handleToString,',
		'    toJSON: refuseJSON,',
		'    $equals: nodeEquals,',
		...(trivia === undefined ? [] : ['    $trivia: undefined as unknown as object,']),
		'    $engine: handleEngine,',
		UPDATE_MEMBER_LINE,
		'    [Symbol.dispose]: handleDispose',
		'  };',
		triviaMembers(trivia, false),
		'  return node;',
		'}'
	];
}

interface ViewKind {
	readonly kind: string;
	readonly kindId?: number;
	readonly typeName: string;
}

export class BuiltViewTable {
	readonly #withs = new Map<number, { readonly name: string; readonly kind: string; readonly grammarKind: string; readonly takesOne: readonly string[]; readonly forwarding: readonly SetterEntry[] }>();
	readonly #leaves = new Map<number, { readonly name: string; readonly body: string }>();
	readonly #required = new Map<number, string>();
	readonly #widths = new Map<number, number>();
	readonly #shown = new Map<number, string>();
	readonly #places = new Map<number, string>();

	viewOfBuilt(node: ViewKind): string {
		const name = recordViewName(node.typeName);
		this.#shown.set(viewKindId(node), name);
		return name;
	}

	builtViews(): ReadonlyMap<number, string> {
		return this.#shown;
	}

	with(node: ViewKind, inputs: readonly HeldRead[], readers: readonly string[], setters: readonly SetterEntry[], places: readonly string[]): string[] {
		const kindId = viewKindId(node);
		if (this.#withs.has(kindId)) throw new Error(`record views: ${node.kind} has two record builders that each write its setters`);
		const name = `with${node.typeName}`;
		this.#withs.set(kindId, { name, kind: node.typeName, grammarKind: node.kind, takesOne: oneValueSetters(setters), forwarding: setters.filter((setter) => setter.forwards !== undefined) });
		this.#places.set(kindId, `[${places.join(', ')}]`);
		return withLines(name, node.kind, inputs, readers, setters);
	}

	#takingOne(): ReadonlyMap<number, readonly string[]> {
		const own = new Map([...this.#withs.values()].map(({ grammarKind, takesOne }) => [grammarKind, takesOne]));
		return new Map(
			[...this.#withs].map(([kindId, { grammarKind, takesOne, forwarding }]) => {
				const forwarded = forwarding.filter(({ name, forwards }) => {
					const group = own.get(forwards!.kind);
					if (group === undefined) throw new Error(`record views: ${grammarKind}.$with.${name} writes through ${forwards!.kind}, which has no record builder`);
					return group.includes(forwards!.field);
				});
				return [kindId, [...takesOne, ...forwarded.map(({ name }) => name)]];
			})
		);
	}

	withNodeLines(): string[] {
		const takingOne = this.#takingOne();
		return [
			'export function withNode(node: object, setter: string, args: readonly unknown[]): unknown {',
			'  const kind = (node as { readonly $type: number }).$type;',
			'  switch (kind) {',
			...[...this.#withs].sort(([a], [b]) => a - b).flatMap(([kindId, { name, kind }]) => [`    case ${kindId} /* ${kind} */:`, `      return ${name}(node, setter, args);`]),
			'  }',
			'  throw new Error(`no builder writes kind ${kind}, so a node of that kind has no $with`);',
			'}',
			'',
			'export function setterTakes(kind: number, setter: string): number | undefined {',
			'  switch (kind) {',
			...[...this.#withs]
				.filter(([kindId]) => takingOne.get(kindId)!.length > 0)
				.sort(([a], [b]) => a - b)
				.flatMap(([kindId, { kind }]) => [`    case ${kindId} /* ${kind} */:`, `      return ${takingOne.get(kindId)!.map((setter) => `setter === ${asciiJson(setter)}`).join(' || ')} ? 1 : undefined;`]),
			'  }',
			'  return undefined;',
			'}'
		];
	}

	width(node: ViewKind, layout: RecordLayout): void {
		const kindId = viewKindId(node);
		const known = this.#widths.get(kindId);
		if (known !== undefined && known !== layout.words) throw new Error(`record views: ${node.kind} has record builders of ${known} and ${layout.words} words`);
		this.#widths.set(kindId, layout.words);
	}

	requireWith(node: ViewKind): void {
		this.#required.set(viewKindId(node), node.kind);
	}

	leaf(node: ViewKind, typeExpr: string, trivia: TriviaPositions | undefined): { readonly name: string; readonly lines: readonly string[] } {
		const kindId = viewKindId(node);
		const lines = leafMakerLines(`leaf${node.typeName}`, typeExpr, trivia);
		const body = lines.join('\n');
		const known = this.#leaves.get(kindId);
		if (known !== undefined) {
			if (known.body !== body) throw new Error(`record views: ${node.kind} has two leaf builders whose nodes differ`);
			return { name: known.name, lines: [] };
		}
		const name = `leaf${node.typeName}`;
		this.#leaves.set(kindId, { name, body });
		return { name, lines };
	}

	tableLines(): string[] {
		for (const [kindId, kind] of this.#required) {
			if (!this.#withs.has(kindId)) throw new Error(`record views: a form builder writes ${kind} records, and ${kind} has no setters`);
		}
		const entries = (table: ReadonlyMap<number, string | number>) => [...table].sort(([a], [b]) => a - b).map(([kindId, value]) => ` ${kindId}: ${value}`).join(',');
		return [
			'export const builtViews: BuiltViews = Object.freeze({',
			`  words: Object.freeze({${entries(this.#widths)} }),`,
			`  places: Object.freeze({${entries(this.#places)} } as const),`,
			`  leaves: Object.freeze({${entries(new Map([...this.#leaves].map(([kindId, { name }]) => [kindId, name])))} })`,
			'});'
		];
	}
}

function placeRow(place: RecordPlace, storageKey: string): string {
	if ('count' in place) return `[${place.word}]`;
	return 'bit' in place ? `[${place.word}, ${place.bit}, ${asciiJson(storageKey)}]` : `[${place.word}, ${place.run}, ${asciiJson(storageKey)}]`;
}

function viewKindId(node: ViewKind): number {
	if (node.kindId === undefined) throw new Error(`record views: ${node.kind} has no kind id, so its records have no view`);
	return node.kindId;
}
