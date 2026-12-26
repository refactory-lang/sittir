import { asciiJson } from '../util/generated-source.ts';
import { LIST_VIEW_MEMBERS } from '@sittir/common/utils';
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
import type { GroupSeatHint, ListViewPlan, SeatPlan } from './factories.ts';

export interface SetterEntry {
	readonly name: string;
	readonly params: string;
	readonly body: string;
	readonly reads?: readonly string[];
	readonly hoist?: HoistSet;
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
	readonly hydrates?: 'one' | 'many';
	readonly slot?: AssembledNonterminal;
	readonly hoist?: StoredHoist;
}

export type HeldKey = 'INPUT' | 'OPTIONS' | 'READ_TREE';

export interface HeldLocal {
	readonly local: string;
	readonly type: string;
	readonly key: HeldKey;
}

export interface SharedSetters {
	readonly kind: string;
	readonly prefix: string;
	readonly entries: readonly SetterEntry[];
	readonly held: readonly HeldLocal[];
	readonly readers?: readonly string[];
}

export interface NodeMemberSpec {
	readonly members: string;
	readonly memberLines?: readonly string[];
	readonly setters?: SharedSetters;
	readonly accessors: readonly string[];
	readonly trivia: TriviaPositions | undefined;
	readonly extra?: readonly string[];
	readonly tail?: readonly string[];
	readonly parsed?: true;
	readonly shapes?: true;
	readonly root?: boolean;
	readonly text?: true;
	readonly leaf?: true;
}

export function hoistedArgsWrap(chain: WrapperChain, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], factoryScope: string, slot: AssembledNonterminal, from = 0): string {
	const last = chain.slots.at(-1)!;
	const arrow = chainWrapExpr(chain, nodeMap, factoryScope, !isRequired(slot), from, (value, items) => (items ? placedItems : placedIn)(last, value, nodeMap, factoryScope));
	const rest = arrow.startsWith('(v: readonly never[])');
	const whole = wholeHops(chain, nodeMap, from).map((hop) => kindDiscriminantExpr(chain.storage[hop]!, nodeMap, kindEntries));
	return rest ? `(args: readonly never[]) => [(${arrow})(${whole.length === 0 ? 'args' : `wholeOr(args, ${oneOfTest('kind', whole)})`})]` : `(args: readonly never[]) => args.map((v) => wrapHoisted(v, ${arrow}, ${kindDiscriminantExpr(chain.storage[from]!, nodeMap, kindEntries)}))`;
}

export function withHoists(setters: readonly SetterEntry[], node: { readonly kind: string; readonly slots: readonly AssembledNonterminal[] } | AssembledAlias<AuthoredCompound | AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], factoryScope = ''): SetterEntry[] {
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
		return { ...entry, hoist: { storage: slot.storageKey, slot: chain.slots[0]!.propertyName, optional: !isRequired(slot), multiple: hoistedCardinality(chain, slot, nodeMap).multiple, wrap: hoistedArgsWrap(chain, nodeMap, kindEntries, factoryScope, slot), ...(chain.storage.length > 1 && wrapperChainFor(nodeMap, chain.storage[0]!, chain.slots[0]!.name) === undefined ? { inner: hoistedArgsWrap(chain, nodeMap, kindEntries, factoryScope, slot, 1) } : {}), whole: exprsOf(wholeKinds), alone: exprsOf(alone), nests: nestsIn([chain.storage[0]!], slotKindNames(chain.slots.at(-1)!), nodeMap) } };
	});
}

export const ROOT_ERRORS_LINE = '    $errors: (data as { readonly $errors?: unknown }).$errors,';
export const ROOT_SAVE_LINE = '    $save: handleSave,';

export function triviaPositionsOf(kind: string, ctx: InnerSideCtx): TriviaPositions | undefined {
	return ctx.nodeMap.nodes.get(kind)?.triviaInterior ? undefined : { inner: emptyForms(ctx).has(kind) };
}

export function triviaInnerImports(ctx: InnerSideCtx): readonly string[] {
	if (emptyForms(ctx).size === 0) return [];
	return ['objectInner'];
}

export const OBJECT_MEMBER_RECEIVER = 'Held & Readonly<Record<string, unknown>>';

export function hoistReader(hops: readonly string[], receiver: string): string {
	const [first, ...rest] = hops;
	return `function (this: ${receiver}): unknown { return ${rest.length === 0 ? first : `hoistThrough(${first}, ${hoistReader(rest, receiver)})`}; }`;
}

function accessorRead(accessor: StoredAccessor): string {
	if (accessor.hydrates === undefined) return accessor.read;
	const read = `${accessor.hydrates === 'many' ? 'objectSlots' : 'objectSlot'}(this, ${asciiJson(accessor.read)})`;
	const spelled = accessor.slot === undefined ? read : spelledReadExpr(accessor.slot, read);
	return accessor.hoist === undefined ? spelled : `hoistRead(${spelled}, ${hoistReader(accessor.hoist.hops, 'Held')}, ${accessor.hoist.list})`;
}

export function accessorMemberLines(prefix: string, accessors: readonly StoredAccessor[]): string[] {
	return accessors.flatMap((accessor) => {
		const name = `${prefix}$${accessor.name}`;
		return [
			`export function ${name}(this: ${OBJECT_MEMBER_RECEIVER}): unknown {`,
			`  return ${accessorRead(accessor)};`,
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

function sharedSetterName(members: string, entry: SetterEntry): string {
	return `${members}$with$${entry.name}`;
}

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

function withLines(name: string, kind: string, nodeType: string, prelude: readonly string[], setters: readonly SetterEntry[], caseLines: (entry: SetterEntry) => readonly string[] = () => []): string[] {
	const unread = setters.length === 0 ? '_' : '';
	return [
		`function ${name}(${unread}node: ${nodeType}, setter: string, ${unread}args: readonly unknown[]): unknown {`,
		...(setters.length === 0
			? []
			: [
					...prelude,
					'  switch (setter) {',
					...setters.flatMap((entry) => {
						const lines = caseLines(entry);
						const applied = `      return ${appliedSetter(entry)};`;
						return lines.length === 0 ? [`    case ${asciiJson(entry.name)}:`, applied] : [`    case ${asciiJson(entry.name)}: {`, ...lines.map((line) => `    ${line}`), applied, '    }'];
					}),
					'  }'
				]),
		`  throw new Error(\`${kind} has no $with.\${setter}\`);`,
		'}'
	];
}

export function builtWithLines(name: string, kind: string, inputs: readonly HeldRead[], readers: readonly string[], setters: readonly SetterEntry[]): string[] {
	return withLines(name, kind, 'object', ['  const handle = handleOf(node as RecordHandle);', ...readers], setters, (entry) => {
		const read = inputs.filter(({ local }) => entry.reads === undefined || entry.reads.includes(local));
		return read.length === 0 ? [] : ['  const inputs = builtInputs(node);', ...read.map(({ line }) => line)];
	});
}

function sharedSetterLines(setters: SharedSetters): string[] {
	return withLines(`${setters.prefix}$with`, setters.kind, 'Held', ['  const handle = node[HANDLE];', ...setters.held.map((field) => `  const ${field.local} = node[${field.key}] as ${field.type};`), ...(setters.readers ?? [])], setters.entries);
}

function setterMemberLines(members: string, entries: readonly SetterEntry[]): string[] {
	return entries.flatMap((entry) => [
		`export function ${sharedSetterName(members, entry)}(this: WithMembers, ...args: unknown[]): unknown {`,
		`  return callSetter(this, ${asciiJson(entry.name)}, args);`,
		'}'
	]);
}

const OBJECT_TRIVIA: Readonly<Record<TriviaSide, string>> = { leading: 'objectLeading', trailing: 'objectTrailing', inner: 'objectInner' };

export interface NodeMemberParts {
	readonly members: readonly string[];
	readonly after: readonly string[];
	readonly hoisted: readonly string[];
}

export function nodeMemberParts(spec: NodeMemberSpec): NodeMemberParts {
	const setters = spec.setters;
	const sets = setters !== undefined && setters.entries.length > 0;
	const lines: string[] = spec.parsed ? [] : ['    $_layout: undefined,'];
	if (spec.setters !== undefined) lines.push('    $with: undefined as unknown as object,');
	for (const accessor of spec.accessors) lines.push(`    ${accessor}: ${spec.members}$${accessor},`);
	if (spec.text === true) lines.push('    $text: objectText,');
	lines.push(...(spec.extra ?? []));
	if (spec.shapes === true) lines.push('    $has: hasSlot,');
	lines.push(
		'    $render: objectRender,',
		'    toString: handleToString,',
		'    toJSON: refuseJSON,',
		'    $equals: nodeEquals,',
		...(spec.trivia === undefined ? [] : ['    $trivia: undefined as unknown as object,']),
		...(spec.parsed && spec.leaf !== true
			? [
					'    $query: handle && indexOf(data) !== undefined ? objectQuery : undefined,',
					'    $snapshot: handle && indexOf(data) !== undefined ? handleSnapshot : undefined,'
				]
			: []),
		'    $engine: handle && objectEngine,',
		...(spec.root === true ? [ROOT_SAVE_LINE, ...(spec.parsed ? [ROOT_ERRORS_LINE] : [])] : []),
		...(spec.tail ?? []),
		...(spec.parsed ? ['    [TREE]: treeTokenOf(data) ?? null,'] : []),
		`    [SOURCE]: ${spec.parsed ? 'treeTokenOf(data) === undefined ? Source.Factory : Source.Ts' : 'Source.Factory'},`,
		'    [HANDLE]: handle,',
		...(spec.parsed && spec.text === true ? ['    [INPUT]: data,'] : []),
		...(spec.parsed && spec.text !== true ? ['    [READ_TREE]: tree,'] : []),
		...(sets ? setters.held.filter((field) => !(spec.parsed && field.key === 'READ_TREE')).map((field) => `    [${field.key}]: ${field.local},`) : []),
		...(sets ? [`    [WITH]: ${setters.prefix}$with,`] : []),
		'    [Symbol.dispose]: releaseNothing'
	);
	const after = [
		...(setters === undefined ? [] : [receivedMembers('$with', setters.entries.map((entry) => `${entry.name}: ${sharedSetterName(spec.members, entry)}`))]),
		...(spec.trivia === undefined ? [] : [receivedMembers('$trivia', triviaSides(spec.trivia).map((side) => `${side}: ${OBJECT_TRIVIA[side]}`))])
	];
	const kindMembers = spec.memberLines === undefined ? [] : [...spec.memberLines, ...(sets ? setterMemberLines(spec.members, setters.entries) : [])];
	return { members: lines, after, hoisted: [...(sets ? sharedSetterLines(setters) : []), ...kindMembers] };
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
				reads: seat.reads
			});
		}
	}
	return [...seated, ...keyed];
}

export function groupSeatReaders(plan: SeatPlan, readOf: (hint: GroupSeatHint) => string): string[] {
	return plan.groups.filter(({ hint }) => hint.keys.length > 0).map(({ hint }) => `  const ${readGroupName(hint.slot)} = () => ${readOf(hint)};`);
}

export function groupSeatMembers(plan: SeatPlan, members: string, absentOf: (stored: string) => string = (stored) => `${stored} === undefined`): string[] {
	return plan.groups.flatMap(({ hint }) => hint.keys.map((key) => `    ${key.name}: ${absentOf(hint.stored)} ? undefined : ${members}$${key.name},`));
}

export function groupSeatMemberLines(plan: SeatPlan, members: string): string[] {
	return plan.groups.flatMap(({ hint }) =>
		hint.keys.flatMap((key) => [
			`export function ${members}$${key.name}(this: Held): unknown {`,
			`  return groupField(objectSlot(this, ${asciiJson(hint.stored)}) as object | undefined, ${asciiJson(key.field ?? key.name)});`,
			'}'
		])
	);
}

export const LIST_SURFACE_LINES: readonly string[] = LIST_VIEW_MEMBERS.filter((name) => name !== 'length' && name !== 'toString').map((name) => `    ${name}: LIST_METHODS.${name},`);

export const LIST_SYMBOL_LINES: readonly string[] = ['    [Symbol.iterator]: listIterator,', '    [Symbol.isConcatSpreadable]: true,'];

export interface ListViewParts {
	readonly hoisted: readonly string[];
	readonly prelude: string[];
	readonly members: string[];
	readonly tail: readonly string[];
	readonly postlude: string[];
}

function hoistedWrapper(plan: ListViewPlan, prefix: string, used: boolean): { readonly ref: string; readonly hoisted: readonly string[] } {
	return plan.wrapper === undefined || !used ? { ref: 'undefined', hoisted: [] } : { ref: `${prefix}$wrapper`, hoisted: [`const ${prefix}$wrapper = ${plan.wrapper};`] };
}

export function listReadLines(prefix: string, owner: string | undefined, elements: string, wrapper: string): readonly string[] {
	const receiver = owner === undefined ? 'object' : `{ readonly ${owner}: () => unknown }`;
	const list = owner === undefined ? 'this' : `this.${owner}()`;
	return [`function ${prefix}$listRead(this: ${receiver}): readonly unknown[] {`, `  return listItems(ownerElements(${list}, ${asciiJson(elements)}), ${wrapper});`, '}'];
}

export function listReadPostlude(prefix: string): string {
	return `  holdReadItems(node, ${prefix}$listRead);`;
}

function optionMember(key: string, value: string): string {
	return `    ${key}: ${value},`;
}

function separatorMember(members: string): string {
	return `    separator: ${members}$separator,`;
}

export function ownerSeparatorLines(plan: ListViewPlan, members: string, storage: string, accessor: string): string[] {
	const option = plan.options.find(({ key }) => key === 'separator');
	if (option === undefined) return [];
	return [
		`export function ${members}$separator(this: ${OBJECT_MEMBER_RECEIVER}): unknown {`,
		`  if (this[READ_TREE] === undefined) return listOption(ownerView(this[${asciiJson(storage)}], ${asciiJson(plan.count)}).list, 'separator', ${option.default});`,
		`  return ((this[${asciiJson(accessor)}] as () => unknown).call(this) as { readonly separator?: () => unknown } | null | undefined)?.separator?.();`,
		'}'
	];
}

export function selfSeparatorLines(plan: ListViewPlan, members: string): string[] {
	const option = plan.options.find(({ key }) => key === 'separator');
	if (option === undefined) return [];
	return [
		`export function ${members}$separator(this: ${OBJECT_MEMBER_RECEIVER}): unknown {`,
		`  return this[READ_TREE] === undefined ? (this._separator ?? ${option.default}) : listSeparatorOf(this);`,
		'}'
	];
}

export function ownerViewParts(plan: ListViewPlan, storage: string, accessor: string, environment: 'factory' | 'wrap', prefix: string, members: string): ListViewParts {
	const wrapper = hoistedWrapper(plan, prefix, environment === 'wrap');
	const options = plan.options.map((option) =>
		option.key === 'separator' ? separatorMember(members) : optionMember(option.key, `listOption(listView.list, ${asciiJson(option.key)}, ${option.default})`)
	);
	return {
		hoisted: environment === 'factory' ? wrapper.hoisted : [...wrapper.hoisted, ...listReadLines(prefix, accessor, plan.elements, wrapper.ref)],
		prelude:
			environment === 'factory'
				? [
						`  const listView = ownerView(${storage}, ${asciiJson(plan.count)});`,
						`  if (listView.length === undefined) refuseParsedStub(${asciiJson(storage)});`
					]
				: [`  const listView = ownerView(${storage}, ${asciiJson(plan.count)}, (list) => (isCoordinate(list) ? readNode(tree, list) : hydrate(list, tree)));`],
		members: ['    length: listView.length,', ...LIST_SURFACE_LINES, ...options],
		tail: LIST_SYMBOL_LINES,
		postlude: [
			environment === 'factory'
				? '  holdListItems(node, heldItems(listView.list));'
				: `  holdReadItems(node, ownerRead(listView, (value) => hydrate(value, tree), ${wrapper.ref}, ${prefix}$listRead));`
		]
	};
}

export type ListStored = { readonly key: string } | { readonly elements: string } | { readonly length: string };

function selfListOption(key: string, environment: 'factory' | 'wrap'): string {
	return environment === 'factory' ? `_${key}` : `(data as { readonly _${key}?: unknown })._${key}`;
}

export function listSelfViewParts(
	plan: ListViewPlan,
	stored: ListStored,
	elementsReader: string,
	environment: 'factory' | 'wrap',
	prefix: string,
	members: string
): ListViewParts {
	const built = environment === 'factory' && 'key' in stored;
	const wrapper = hoistedWrapper(plan, prefix, true);
	const options = plan.options.map((option) =>
		option.key === 'separator' ? separatorMember(members) : optionMember(option.key, `${selfListOption(option.key, environment)} ?? ${option.default}`)
	);
	return {
		hoisted: built ? wrapper.hoisted : [...wrapper.hoisted, ...listReadLines(prefix, undefined, elementsReader, wrapper.ref)],
		prelude:
			'length' in stored
				? [`  const listedLength = ${stored.length};`]
				: [`  const listedLength = storedElements(${'key' in stored ? stored.key : stored.elements}).length;`],
		members: ['    length: listedLength,', ...LIST_SURFACE_LINES, ...options],
		tail: LIST_SYMBOL_LINES,
		postlude: [built ? `  holdBuiltItems(node, ${asciiJson(stored.key)}${plan.wrapper === undefined ? '' : `, ${wrapper.ref}`});` : listReadPostlude(prefix)]
	};
}
