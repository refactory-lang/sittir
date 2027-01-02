import { asciiJson } from '../util/generated-source.ts';
import { LIST_VIEW_MEMBERS } from '@semmetree/common/utils';
import { configTupleKindAt } from '../compiler/model/sub-factories.ts';
import { emptyForms, type InnerSideCtx } from '../compiler/model/trivia.ts';
import type { NodeMap } from '../compiler/types.ts';
import { isRequired, type AssembledAlias, type AssembledList, type AssembledNonterminal, type AuthoredCompound } from '../compiler/model/node-map.ts';
import { placedIn, placedItems } from './place.ts';
import { aloneInArray, hoistedListKind } from '../compiler/model/held-lists.ts';
import { chainWrapExpr, hoistedCardinality, wholeHops, wrapperChainFor, type WrapperChain } from '../compiler/model/wrapper-chain.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { kindDiscriminantExpr } from './kind-discriminant.ts';
import { nestsIn } from './membership.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { splicedDisplayOf } from '../compiler/model/spliced-envelopes.ts';
import { oneOfTest, spelledReadExpr } from './shared.ts';
import type { ViewedKinds } from './viewed-kinds.ts';
import type { GroupSeatHint, ListViewPlan, SeatPlan } from './factories.ts';

export interface SetterEntry {
	readonly name: string;
	readonly params: string;
	readonly body: string;
	readonly reads?: readonly string[];
	readonly hoist?: HoistSet;
	readonly forwards?: { readonly kind: string; readonly field: string };
}

export interface HoistSet {
	readonly storage: string;
	readonly slot: string;
	readonly optional: boolean;
	readonly multiple: boolean;
	readonly list?: string;
	readonly wrap: string;
	readonly inner?: string;
	readonly whole: readonly string[];
	readonly alone: readonly string[];
	readonly nests: boolean;
	readonly placed?: { readonly params: string; readonly body: string };
	readonly listPlaced?: { readonly params: string; readonly body: string };
}

export interface HeldRead {
	readonly local: string;
	readonly line: string;
}

export interface TriviaPositions {
	readonly inner: boolean;
}

export interface StoredHoist {
	readonly hops: readonly string[];
	readonly list: boolean;
}

export interface StoredAccessor {
	readonly name: string;
	readonly read: string;
	readonly required: boolean;
	readonly hydrates?: 'one' | 'many';
	readonly slot?: AssembledNonterminal;
	readonly hoist?: StoredHoist;
}

export function hoistedArgsWrap(chain: WrapperChain, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], slot: AssembledNonterminal, from = 0): string {
	const last = chain.slots.at(-1)!;
	const arrow = chainWrapExpr(chain, nodeMap, !isRequired(slot), from, (value, items) => (items ? placedItems : placedIn)(last, value, nodeMap));
	const rest = arrow.startsWith('(v: readonly never[])');
	const whole = wholeHops(chain, nodeMap, from).map((hop) => kindDiscriminantExpr(chain.storage[hop]!, nodeMap, kindEntries));
	return rest ? `(args: readonly never[]) => [(${arrow})(${whole.length === 0 ? 'args' : `wholeOr(args, ${oneOfTest('kind', whole)})`})]` : `(args: readonly never[]) => args.map((v) => wrapHoisted(v, ${arrow}, ${kindDiscriminantExpr(chain.storage[from]!, nodeMap, kindEntries)}))`;
}

export function withHoists(setters: readonly SetterEntry[], node: { readonly kind: string; readonly slots: readonly AssembledNonterminal[] } | AssembledAlias<AuthoredCompound | AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): SetterEntry[] {
	const slots = 'slots' in node ? node.slots : node.storageNode.slots;
	return setters.map((entry) => {
		const slot = slots.find((candidate) => candidate.propertyName === entry.name);
		const chain = slot === undefined ? undefined : wrapperChainFor(nodeMap, node.kind, slot.name);
		if (slot === undefined || chain === undefined) return entry;
		const holder = nodeMap.nodes.get(node.kind)!;
		const listed = hoistedListKind(holder, slot, nodeMap);
		const argumentsOf = listed?.wrappers.find((wrapper) => wrapper === configTupleKindAt(holder, slot, nodeMap));
		const alone = listed === undefined ? aloneInArray(nodeMap.nodes.get(chain.storage[0]!)!, nodeMap) : aloneInArray(argumentsOf ?? listed.kind, nodeMap, true);
		const wholeKinds = [chain.storage[0]!, ...[splicedDisplayOf(slot, nodeMap)].flatMap((envelope) => envelope?.kind ?? [])];
		const exprsOf = (kinds: readonly string[]): readonly string[] => kinds.map((kind) => kindDiscriminantExpr(kind, nodeMap, kindEntries));
		return { ...entry, hoist: { storage: slot.storageKey, slot: chain.slots[0]!.propertyName, optional: !isRequired(slot), multiple: hoistedCardinality(chain, slot, nodeMap).multiple, wrap: hoistedArgsWrap(chain, nodeMap, kindEntries, slot), ...(chain.storage.length > 1 && wrapperChainFor(nodeMap, chain.storage[0]!, chain.slots[0]!.name) === undefined ? { inner: hoistedArgsWrap(chain, nodeMap, kindEntries, slot, 1) } : {}), whole: exprsOf(wholeKinds), alone: exprsOf(alone), nests: nestsIn([chain.storage[0]!], slotKindNames(chain.slots.at(-1)!), nodeMap) } };
	});
}

export const ROOT_ERRORS_LINE = '    $errors: (data as { readonly $errors?: unknown }).$errors,';
export const ROOT_SAVE_LINE = '    $save: handleSave,';

export function triviaPositionsOf(kind: string, ctx: InnerSideCtx): TriviaPositions | undefined {
	return ctx.nodeMap.nodes.get(kind)?.triviaInterior ? undefined : { inner: emptyForms(ctx).has(kind) };
}

export function triviaInnerImports(ctx: InnerSideCtx): readonly string[] {
	if (emptyForms(ctx).size === 0) return [];
	return [SIDE_READERS.inner];
}

export function hoistReader(hops: readonly string[], receiver: string): string {
	const [first, ...rest] = hops;
	return `function (this: ${receiver}): unknown { return ${rest.length === 0 ? first : `hoistThrough(${first}, ${hoistReader(rest, receiver)})`}; }`;
}

function accessorRead(accessor: StoredAccessor, list: string | undefined): string {
	if (accessor.hydrates === undefined) return accessor.read;
	const reader = accessor.hydrates === 'many' ? 'objectSlots' : accessor.read === list ? 'objectList' : 'objectSlot';
	const read = `${reader}(this, ${asciiJson(accessor.read)}, viewNode)`;
	const spelled = accessor.slot === undefined ? read : spelledReadExpr(accessor.slot, read);
	return accessor.hoist === undefined ? spelled : `hoistRead(${spelled}, ${hoistReader(accessor.hoist.hops, 'Held')}, ${accessor.hoist.list})`;
}

export function interiorReadExpr(isInterior: boolean, { name, required }: Pick<StoredAccessor, 'name' | 'required'>, read: string): string {
	return isInterior && required ? `readInterior(this, ${asciiJson(name)}, ${read})` : read;
}

function accessorMemberLines(prefix: string, accessors: readonly StoredAccessor[], list: string | undefined, isInterior: boolean): string[] {
	return accessors.flatMap((accessor) => {
		const name = `${prefix}$${accessor.name}`;
		return [
			`function ${name}(this: Held): unknown {`,
			`  return ${interiorReadExpr(isInterior, accessor, accessorRead(accessor, list))};`,
			'}'
		];
	});
}

export type TriviaSide = 'leading' | 'trailing' | 'inner';

export function triviaSides(trivia: TriviaPositions): readonly TriviaSide[] {
	return trivia.inner ? ['leading', 'trailing', 'inner'] : ['leading', 'trailing'];
}

export function receivedMembers(member: '$with' | '$trivia', entries: readonly string[]): string {
	return `  node.${member} = { ${[...entries, '[RECEIVER]: node'].join(', ')} };`;
}

const SIDE_READERS: Readonly<Record<TriviaSide, string>> = { leading: 'triviaLeading', trailing: 'triviaTrailing', inner: 'triviaInner' };

export function triviaMembers(trivia: TriviaPositions | undefined, copies = true): string {
	if (trivia === undefined) return '  (node as { [SELF]?: object })[SELF] = node;';
	return receivedMembers('$trivia', [...triviaSides(trivia).map((side) => `${side}: ${SIDE_READERS[side]}`), ...(copies ? ['with: triviaWith'] : [])]);
}

export function setterMember(name: string): string {
	return `$with$${name}`;
}

export const UPDATE_MEMBER_LINE = '    $update: handleUpdate,';

export const WITH_EDITS_MEMBER_LINE = '    $withEdits: handleWithEdits,';

const rebuiltNode = (body: string): string => `rebuilt(node, handle, () => ${body})`;

export function appliedSetter(entry: SetterEntry, settled: (body: string) => string = rebuiltNode): string {
	const applied = (list: string) => `applySetter(${list}, (${entry.params}) => ${settled(entry.body)})`;
	if (entry.hoist === undefined) return applied('args');
	const { placed } = entry.hoist;
	const inner = entry.hoist.list === undefined ? entry.hoist.inner : undefined;
	const placedApplied = (list: string) => `applySetter(${list}, (${placed!.params}) => ${settled(placed!.body)})`;
	const place = placed === undefined ? '' : `, (value) => ${placedApplied('[value]')}`;
	return `hoistedWith(node, ${asciiJson(entry.name)}, ${asciiJson(entry.hoist.storage)}, ${asciiJson(entry.hoist.slot)}, ${entry.hoist.optional}, ${entry.hoist.multiple}, ${entry.hoist.list === undefined ? 'undefined' : `{ ${entry.hoist.list} }`}, handle, args, (args) => ${placed === undefined ? applied('args') : `args.length === 0 ? ${placedApplied('args')} : ${entry.hoist.listPlaced === undefined ? applied('args') : `applySetter(args, (${entry.hoist.listPlaced.params}) => ${settled(entry.hoist.listPlaced.body)})`}`}${place === '' ? ', undefined' : place}, ${entry.hoist.list === undefined ? entry.hoist.wrap : 'undefined'}, ${oneOfTest('kind', entry.hoist.whole)}${entry.hoist.alone.length > 0 ? `, ${oneOfTest('kind', entry.hoist.alone)}` : inner !== undefined || entry.hoist.nests ? ', undefined' : ''}${inner !== undefined ? `, ${inner}` : entry.hoist.nests ? ', undefined' : ''}${entry.hoist.nests ? ', true' : ''})`;
}

export function oneValueSetters(setters: readonly SetterEntry[]): string[] {
	return setters.filter(({ params, hoist }) => (hoist === undefined ? !params.startsWith('...') : !hoist.multiple && hoist.list === undefined)).map(({ name }) => name);
}

export function withLines(name: string, kind: string, inputs: readonly HeldRead[], readers: readonly string[], setters: readonly SetterEntry[]): string[] {
	const unread = setters.length === 0 ? '_' : '';
	const caseLines = (entry: SetterEntry): string[] => {
		const read = inputs.filter(({ local }) => entry.reads === undefined || entry.reads.includes(local));
		const applied = `      return ${appliedSetter(entry)};`;
		return read.length === 0
			? [`    case ${asciiJson(entry.name)}:`, applied]
			: [`    case ${asciiJson(entry.name)}: {`, '      const inputs = builtInputs(node);', ...read.map(({ line }) => `    ${line}`), applied, '    }'];
	};
	return [
		`function ${name}(${unread}node: object, setter: string, ${unread}args: readonly unknown[]): unknown {`,
		...(setters.length === 0 ? [] : ['  const handle = handleOf(node as RecordHandle);', ...readers, '  switch (setter) {', ...setters.flatMap(caseLines), '  }']),
		`  throw new Error(\`${kind} has no $with.\${setter}\`);`,
		'}'
	];
}

export interface ObjectView {
	readonly members: string;
	readonly type: string;
	readonly accessors: readonly StoredAccessor[];
	readonly setters: readonly string[];
	readonly plan: SeatPlan;
	readonly list: ListViewParts | undefined;
	readonly trivia: TriviaPositions | undefined;
	readonly shapes: boolean;
	readonly root: boolean;
	readonly verbatim: boolean;
}

export const VIEW_PARAMETERS = ['data: NodeData', 'handle: EngineHandle | undefined', 'route: ObjectLink | null'];
const VIEW_ARGUMENTS = ['data', 'handle', 'route'];

const givenParameters = (given: readonly string[]): string[] => given.map((name) => `${name}?: unknown`);

const viewName = (members: string): string => `${members}$view`;

export function objectViewLines({ members, type, accessors, setters, plan, list, trivia, shapes, root, verbatim }: ObjectView, exported = false): string[] {
	return [
		...accessorMemberLines(members, accessors, list?.owns, verbatim),
		...groupSeatMemberLines(plan, members),
		...(list?.hoisted ?? []),
		`${exported ? 'export ' : ''}function ${viewName(members)}(${[...VIEW_PARAMETERS, ...givenParameters(list?.given ?? [])].join(', ')}): object {`,
		...(list?.prelude ?? []),
		'  const node = {',
		`    $type: ${type},`,
		'    $link: route,',
		...(verbatim ? ['    $verbatim: data.$verbatim,'] : []),
		'    $with: undefined as unknown as object,',
		...accessors.map(({ name }) => `    ${name}: ${members}$${name},`),
		...(list?.members ?? []),
		...groupSeatMembers(plan, members),
		...(shapes ? ['    $has: hasSlot,'] : []),
		'    $render: objectRender,',
		'    toString: handleToString,',
		'    toJSON: refuseJSON,',
		'    $equals: nodeEquals,',
		...(trivia === undefined ? [] : ['    $trivia: undefined as unknown as object,']),
		'    $engine: handle && objectEngine,',
		'    $query: handle && objectQuery,',
		UPDATE_MEMBER_LINE,
		WITH_EDITS_MEMBER_LINE,
		...(root ? [ROOT_SAVE_LINE, ROOT_ERRORS_LINE] : []),
		...(list === undefined ? [] : LIST_SYMBOL_LINES),
		'    [HANDLE]: handle,',
		'    [INPUT]: data,',
		'    [Symbol.dispose]: objectDispose',
		'  };',
		receivedMembers('$with', setters.map((name) => `${name}: ${setterMember(name)}`)),
		triviaMembers(trivia),
		'  if (data.$_layout?.at !== undefined) showPosition(node);',
		...(list?.postlude ?? []),
		'  return node;',
		'}'
	];
}

export class ObjectViewTable {
	readonly #views = new Map<string, ObjectView>();
	readonly #built = new Set<string>();

	add(kind: string, view: ObjectView): void {
		if (this.#views.has(kind)) throw new Error(`object views: ${kind} has two builders that each write its view`);
		this.#views.set(kind, view);
	}

	viewOfBuilt(members: string): string {
		this.#built.add(members);
		return viewName(members);
	}

	builtViewNames(): readonly string[] {
		return [...this.#built].map(viewName).sort();
	}

	has(kind: string): boolean {
		return this.#views.has(kind);
	}

	settersOf(kind: string): readonly string[] {
		const view = this.#views.get(kind);
		if (view === undefined) throw new Error(`object views: no builder writes ${kind}, so nothing names its setters`);
		return view.setters;
	}

	setterFunctionNames(): readonly string[] {
		return this.#setterNames().map(setterMember);
	}

	setterFunctionLines(): string[] {
		return this.#setterNames().flatMap((name) => [
			`export function ${setterMember(name)}(this: WithMembers, ...args: unknown[]): unknown {`,
			`  return callSetter(this, ${asciiJson(name)}, args);`,
			'}'
		]);
	}

	#setterNames(): readonly string[] {
		return [...new Set([...this.#views.values()].flatMap(({ setters }) => setters))].sort();
	}

	lines({ nodes, leaves }: ViewedKinds): string[] {
		const calls = nodes.map(({ entry, node }): ViewCall => {
			const { members, list } = this.#views.get(node.kind)!;
			return { call: `${viewName(members)}(${[...VIEW_ARGUMENTS, ...(list?.given ?? [])].join(', ')})`, entry, name: node.typeName };
		});
		const views = [...this.#views.values()];
		const given = [...new Set(views.flatMap((view) => view.list?.given ?? []))];
		return [
			...views.flatMap((view) => objectViewLines(view, this.#built.has(view.members))),
			...viewSwitchLines('viewNode', [...VIEW_PARAMETERS, ...givenParameters(given)], [...calls, ...leafViewCalls(leaves)])
		];
	}
}

export interface ViewCall {
	readonly call: string;
	readonly entry: KindEnumEntry;
	readonly name: string;
}

export function leafViewCalls(leaves: ViewedKinds['leaves']): ViewCall[] {
	return leaves.map(({ entry, interior }) => ({ call: `${interior ? 'interiorLeafView' : 'leafView'}(${VIEW_ARGUMENTS.join(', ')})`, entry, name: entry.member }));
}

export function viewSwitchLines(name: string, parameters: readonly string[], calls: readonly ViewCall[], refusal = 'no view shows a node of kind ${data.$type}'): string[] {
	const labels = new Map<string, string[]>();
	for (const { call, entry, name: kind } of calls) labels.set(call, [...(labels.get(call) ?? []), `    case ${entry.id} /* ${kind} */:`]);
	return [
		`export function ${name}(${parameters.join(', ')}): object {`,
		'  switch (data.$type) {',
		...[...labels].flatMap(([call, cases]) => [...cases, `      return ${call};`]),
		'  }',
		`  if (data.$type === ERROR_KIND_ID) return errorView(${VIEW_ARGUMENTS.join(', ')});`,
		`  throw new Error(\`${refusal}\`);`,
		'}'
	];
}

const readGroupName = (slot: string): string => `readGroup_${slot}`;

export function seatedSetters(setters: readonly SetterEntry[], plan: SeatPlan): SetterEntry[] {
	const seated = setters.map((entry) => {
		const base = `(${entry.params}) => ${entry.body}`;
		const [element, ...more] = plan.elements.filter((candidate) => candidate.slot === entry.name);
		const elementCall = (spec: string, set: string): string => `elementsWith(node, args, { slot: ${asciiJson(entry.name)}, ${spec} }, ${set})`;
		const throughElements = (specs: readonly { readonly spec: string }[], set: string): string =>
			specs.reduceRight((inner, { spec }) => `(...args: never[]) => ${elementCall(spec, inner)}`, set);
		const slot = plan.slots.find((candidate) => candidate.slot === entry.name);
		const wrapped = slot?.wrap === undefined ? base : `(list: never) => ((${entry.params}) => ${entry.body})((list === undefined ? undefined : ${slot.wrap}) as never)`;
		const elementSet = throughElements(element === undefined ? [] : [element, ...more], wrapped);
		if (slot !== undefined) {
			return { name: entry.name, params: '...args: unknown[]', body: `listSlotWith(node, args, { slot: ${asciiJson(slot.slot)}, ${slot.spec} }, ${elementSet})`, reads: entry.reads, hoist: entry.hoist === undefined || slot.wrap === undefined ? entry.hoist : { ...entry.hoist, list: slot.spec, placed: { params: entry.params, body: entry.body }, listPlaced: { params: 'list: never', body: `((${entry.params}) => ${entry.body})((list === undefined ? undefined : ${slot.wrap}) as never)` } } };
		}
		if (element !== undefined) {
			return { name: entry.name, params: '...args: unknown[]', body: elementCall(element.spec, throughElements(more, base)), reads: entry.reads, hoist: entry.hoist };
		}
		return entry;
	});
	const keyed: SetterEntry[] = [];
	for (const { hint, specs, given } of plan.groups) {
		const seat = seated.find((entry) => entry.name === hint.slot);
		if (seat === undefined) continue;
		const base = `(${seat.params}) => ${seat.body}`;
		for (const [index, key] of hint.keys.entries()) {
			const value = given[index];
			keyed.push({
				name: key.name,
				params: '...args: unknown[]',
				body: `seatWith(${specs[index]!}, args, ${base}, () => ${readGroupName(hint.slot)}.call(node)${value === undefined ? '' : `, ${value}`})`,
				reads: seat.reads,
				forwards: { kind: hint.kind, field: key.field }
			});
		}
	}
	return [...seated, ...keyed];
}

export function groupSeatReaders(plan: SeatPlan, readOf: (hint: GroupSeatHint) => string): string[] {
	return plan.groups.filter(({ hint }) => hint.keys.length > 0).map(({ hint }) => `  const ${readGroupName(hint.slot)} = () => ${readOf(hint)};`);
}

function groupSeatMembers(plan: SeatPlan, members: string): string[] {
	return plan.groups.flatMap(({ hint }) => hint.keys.map((key) => `    ${key.name}: data.${hint.stored} === undefined ? undefined : ${members}$${key.name},`));
}

function groupSeatMemberLines(plan: SeatPlan, members: string): string[] {
	return plan.groups.flatMap(({ hint }) =>
		hint.keys.flatMap((key) => [
			`function ${members}$${key.name}(this: Held): unknown {`,
			`  return groupField(objectSlot(this, ${asciiJson(hint.stored)}, viewNode) as object | undefined, ${asciiJson(key.field ?? key.name)});`,
			'}'
		])
	);
}

export const LIST_SURFACE_LINES: readonly string[] = LIST_VIEW_MEMBERS.filter((name) => name !== 'length' && name !== 'toString').map((name) => `    ${name}: LIST_METHODS.${name},`);

export const LIST_SYMBOL_LINES: readonly string[] = ['    [Symbol.iterator]: listIterator,', '    [Symbol.isConcatSpreadable]: true,'];

export interface ListViewParts {
	readonly owns?: string;
	readonly given: readonly string[];
	readonly hoisted: readonly string[];
	readonly prelude: readonly string[];
	readonly members: readonly string[];
	readonly postlude: readonly string[];
}

function hoistedWrapper(plan: ListViewPlan, prefix: string): { readonly ref: string; readonly hoisted: readonly string[] } {
	return plan.wrapper === undefined ? { ref: 'undefined', hoisted: [] } : { ref: `${prefix}$wrapper`, hoisted: [`const ${prefix}$wrapper: ListViewWrapper = ${plan.wrapper};`] };
}

export function listReadLines(prefix: string, owner: string | undefined, elements: string, wrapper: string): readonly string[] {
	const receiver = owner === undefined ? 'object' : `{ readonly ${owner}: () => unknown }`;
	const list = owner === undefined ? 'this' : `this.${owner}()`;
	return [`function ${prefix}$listRead(this: ${receiver}): readonly unknown[] {`, `  return listItems(ownerElements(${list}, ${asciiJson(elements)}), ${wrapper});`, '}'];
}

export function listReadPostlude(prefix: string): string {
	return `  holdReadItems(node, ${prefix}$listRead);`;
}

function optionMembers(plan: ListViewPlan, members: string, valueOf: (key: string, fallback: string) => string): string[] {
	return plan.options.map(({ key, default: fallback }) => `    ${key}: ${key === 'separator' ? `${members}$separator` : valueOf(key, fallback)},`);
}

export function separatorLines(plan: ListViewPlan, members: string, readOf: (fallback: string) => string, self = 'Held'): string[] {
	const option = plan.options.find(({ key }) => key === 'separator');
	return option === undefined ? [] : [`function ${members}$separator(this: ${self}): unknown {`, `  return ${readOf(option.default)};`, '}'];
}

export function ownerViewParts(plan: ListViewPlan, owner: NonNullable<ListViewPlan['owner']>, members: string): ListViewParts {
	const { storage, accessor } = owner;
	const wrapper = hoistedWrapper(plan, members);
	const read = plan.hoisted ? `${members}$listRead` : wrapper.ref;
	return {
		owns: storage,
		given: ['given'],
		hoisted: [
			...wrapper.hoisted,
			...(plan.hoisted ? listReadLines(members, accessor, plan.elements, wrapper.ref) : []),
			...separatorLines(plan, members, () => `(objectList(this, ${asciiJson(storage)}, viewNode) as { readonly separator?: () => unknown } | undefined)?.separator?.()`)
		],
		prelude: [`  const list = ownedList(data.${storage});`],
		members: [`    length: listLength(list, ${asciiJson(plan.count)}),`, ...LIST_SURFACE_LINES, ...optionMembers(plan, members, (key, fallback) => `listOption(list, ${asciiJson(key)}, ${fallback})`)],
		postlude: [`  holdOwnedItems(node, ${asciiJson(storage)}, ${asciiJson(plan.count)}, list, viewNode, given${read === 'undefined' ? '' : `, ${read}`});`]
	};
}

export function listSelfViewParts(plan: ListViewPlan, storage: string, elementsReader: string, members: string): ListViewParts {
	const wrapper = hoistedWrapper(plan, members);
	const given = plan.wrapper === undefined ? ['given'] : ['given', 'contents'];
	return {
		given,
		hoisted: [
			...wrapper.hoisted,
			...listReadLines(members, undefined, elementsReader, wrapper.ref),
			...separatorLines(plan, members, (fallback) => `listSeparatorOf(this, ${fallback})`)
		],
		prelude: [],
		members: [`    length: storedElements(data.${storage}).length,`, ...LIST_SURFACE_LINES, ...optionMembers(plan, members, (key, fallback) => `data._${key} ?? ${fallback}`)],
		postlude: [
			`  if (given === undefined) holdReadItems(node, ${members}$listRead);`,
			`  else holdBuiltItems(node, ${[asciiJson(storage), 'viewNode', ...given, ...(plan.wrapper === undefined ? [] : [wrapper.ref])].join(', ')});`
		]
	};
}
