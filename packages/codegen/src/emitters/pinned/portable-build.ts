import { GENERATED_HEADER_TEXT, asciiJson } from '../../util/generated-source.ts';
import { containerLists, fillsWithout, foldedKindsOf, holeTakerOf, leafChoicesOf, leftOutWhenEmpty, refusedWordsOf, takingLoneNames, writtenModifiers } from '@semmetree/model/portable-table';
import type { PortableBuildArm, PortableBuildPath, PortableBuildTable, PortableContainer, PortableNameParts, PortablePickTest, PortablePreset, PortableReadTexts, PortableSeat, PortableSlotRoute, PortableSlotStep, PortableSlotText, PortableSpelledFact, PortableTemplate, PortableValueBuild } from '@semmetree/model/portable-table';
import { Frame, buildText, containerSteps, descend, leavesOut, place, writeFlat, writeFrame, type FrameCode, type Given, type Part } from './portable-frames.ts';
import { InternedUnions } from '../interned-unions.ts';
import { PinnedGap, Unfit, codeKit, pinnedGapsOf, regexOf, type B, type Built, type Expression, type Primary, type Argument, type Operand, type Statement, type Consequence, type TypeNode } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import { modifierFormOf } from '@semmetree/model/portable-forms';
import { buildsOnlyItem, holdsList, containersKey, kindsWithWrappers, modifierSeatsOf, mountHolderOf, readsWhole, seatsOfBuilt, setsOn } from '@semmetree/model/portable-seats';
import type { PortableEmitDiagnostic, PortableEmitInput, PortableEmitSlot, PortableOwnTextClaim } from '../inputs/portable-build.ts';
import { leadsOf, type KindModifiers, type PathCase, type PathValue } from '@semmetree/model/kind-modifiers';
import type { EmitBuilt } from './index.ts';

type Presence = Extract<PortablePickTest, { readonly absent: readonly string[] }>;

const identifierOf = (path: string): string => path.replace(/\./g, '_');

const sorted = <T>(items: Iterable<T>, key: (item: T) => string): T[] => [...items].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));

interface Fitting {
	readonly arm: PortableBuildArm;
	readonly seats: readonly PortableSeat[];
}

interface Placing {
	readonly within: readonly PortableContainer[];
	readonly sets: readonly string[];
}

interface RootReturn {
	readonly type: TypeNode;
	readonly input?: TypeNode;
}

interface Held {
	readonly owner: string;
	readonly arm: PortableBuildArm;
	readonly value: Primary;
}

interface ItemType {
	readonly shared: readonly TypeNode[];
	readonly own: readonly TypeNode[];
}

interface Trie {
	path?: string;
	readonly children: Map<string, Trie>;
}

type NarrowedSlots = ReadonlyMap<string, ReadonlySet<string>>;

interface AskedSlot {
	readonly keys: ReadonlySet<string>;
	readonly name: string;
	readonly narrows: () => boolean;
}

type SwitchCases = readonly ReturnType<B['switchCase']>[];

type Functions = Map<string, readonly Statement[]>;

interface Unwritten {
	readonly functions: Functions;
	readonly name: string;
	readonly write: () => void;
}

class NamesUnwritten extends Error {
	constructor(readonly named: Unwritten) {
		super(`${named.name} is not written`);
	}
}

const pathsOf = ({ path, children }: Trie): readonly string[] => [...(path === undefined ? [] : [path]), ...[...children.values()].flatMap(pathsOf)];

const sameSlots = (a: NarrowedSlots, b: NarrowedSlots): boolean =>
	a.size === b.size && [...a].every(([key, slots]) => b.get(key)?.size === slots.size && [...slots].every((slot) => b.get(key)!.has(slot)));

const COMMENT_FORMS: Readonly<Record<string, readonly string[]>> = {
	'comment.line': ['comment.line'],
	'comment.block': ['comment.block', 'comment.line'],
	'comment.line.doc': ['comment.line.doc', 'comment.block.doc', 'comment.line'],
	'comment.block.doc': ['comment.block.doc', 'comment.line'],
	'comment.line.doc.inner': ['comment.line.doc.inner', 'comment.line.doc', 'comment.block.doc', 'comment.line'],
	'comment.block.doc.inner': ['comment.block.doc.inner', 'comment.block.doc', 'comment.line'],
	'comment.html': ['comment.html', 'comment.line']
};

const VALUE_HELPERS = ['admittedStructure', 'admittedWord', 'atLeast', 'blockLines', 'commentLines', 'commentedAround', 'commentedBuild', 'counted', 'decimalSpelling', 'docBlock', 'firstWritten', 'holdsNone', 'joiningRuns', 'listing', 'literalValueIs', 'marked', 'nameOfParts', 'noFormBuildsError', 'partIs', 'placingAbove', 'placingBuilds', 'refuseOtherPath', 'refuseOtherValue', 'refuseUnheld', 'respelled', 'spacedWhere', 'spelledFrom', 'spelledValueIs', 'standsBeside', 'statedTextOf', 'statesOnly', 'steps', 'textIsOneOf', 'textMatches', 'unbuilt', 'unmarkedHtml', 'unrouted', 'unset', 'unstepped'];

const docStartsOf = (table: PortableBuildTable, path: string) => Object.values(table.commentTexts?.[path] ?? {}).flatMap((text) => text.docStarts ?? []);

const readsAsDocName = (path: string): string => `readsAsDoc_${identifierOf(path)}`;

export function emitPortableModule(builders: B, input: PortableEmitInput<PortableBuildTable>, pin: string, kinds: PinnedKinds): { readonly program: Built<B['program']>; readonly diagnostics: readonly PortableEmitDiagnostic[] } {
	const t = pinnedGapsOf(builders, pin);
	const { lambda: untyped, id, dot, call, builderRef, str, num, obj, binary, and, paren, typeIs, ternary, ret, block, when, constant, key, typeRef, builtType, union, arrow, kindSwitch, switched, listOf, flagged, shaped, raise, kindOf, objectOf } = codeKit(t, kinds);
	const stringType = kinds.StringKeyword;
	const numberType = kinds.NumberKeyword;
	const booleanType = kinds.BooleanKeyword;
	const unknownType = kinds.UnknownKeyword;
	const anyType = kinds.AnyKeyword;
	const neverType = kinds.NeverKeyword;
	const undefinedType = t.literalType(t.undefined);
	const kinded = union([numberType, shaped('$type', numberType)]);
	const nameParts = Object.values(input.valueBuilds ?? {}).find(({ names }) => names !== undefined)?.names;
	const { table, taking: takingNames } = nameParts === undefined ? { table: input.table, taking: new Set<PortableBuildArm>() } : takingLoneNames(input.table, nameParts);
	const carriesComments = Object.keys(COMMENT_FORMS).some((path) => table.paths[path]?.root === true);
	const found: (readonly [diagnostic: PortableEmitDiagnostic, scope: string | undefined])[] = [];
	const fail = (message: string): never => {
		throw new Unfit(message);
	};
	const wordSiteAt = (seat: PortableSeat) => (seat.wordSite === undefined ? undefined : table.wordSites![seat.wordSite]!);
	const takenWords = (seat: PortableSeat): readonly (readonly [string, number])[] => {
		const at = wordSiteAt(seat);
		return at === undefined ? [] : Object.entries(table.slotWords![at.words]!).flatMap(([text, taken]) => (typeof taken === 'number' ? [[text, taken] as const] : []));
	};
	const refusedWords = refusedWordsOf(table);
	const wordArguments = (seat: PortableSeat): readonly [Argument, Argument] | undefined => {
		const at = wordSiteAt(seat);
		const refused = at === undefined ? undefined : refusedWords[at.words];
		return refused === undefined ? undefined : [id(uses(refused.name)), str(at!.site)];
	};
	const admitted = (seat: PortableSeat, text: Primary): Primary => {
		const given = wordArguments(seat);
		return given === undefined ? text : call(id(uses('admittedWord')), text, ...given);
	};
	const partIs = (value: Primary, part: string) => call(id(uses('partIs')), value, str(part));
	const partOf = (route: PortableSlotRoute): string | undefined => route.seats.find((seat) => seat.part !== undefined)?.part;
	const partedOf = (owner: string, name: string): readonly string[] =>
		[...new Set((rowOf(owner)?.arms ?? []).flatMap((arm) => arm.slots.flatMap((route) => (route.name === name ? (partOf(route) ?? []) : []))))].sort();
	const armTypes = (arms: readonly string[]): readonly TypeNode[] => (arms.length === 0 ? [] : [union(arms.map((arm) => t.literalType(str(arm))))]);
	const pathType = (path: string, arms: readonly string[] = [], structured = false) => typeRef(uses(structured ? 'StructureInput' : 'BuildInput'), input.map, t.literalType(str(path)), ...armTypes(arms));
	const pathInputType = (path: string, tails: readonly string[] = [], arms: readonly string[] = []) =>
		tails.length === 0 && arms.length === 0
			? typeRef(uses('PathInput'), input.map, t.literalType(str(path)))
			: typeRef(uses('PathInput'), input.map, t.literalType(str(path)), tails.length === 0 ? neverType : union(tails.map((tail) => t.literalType(str(tail)))), ...armTypes(arms));
	const tailInputType = (path: string, tails: readonly string[], arms: readonly string[] = []) => typeRef(uses('TailInput'), input.map, t.literalType(str(path)), union(tails.map((tail) => t.literalType(str(tail)))), ...armTypes(arms));
	const tailsOfPath = new Map<string, Set<string>>();
	for (const slots of Object.values(input.tails ?? {}))
		for (const tails of Object.values(slots)) for (const [path, spellings] of Object.entries(tails)) for (const spelling of spellings) (tailsOfPath.get(path) ?? tailsOfPath.set(path, new Set()).get(path)!).add(spelling);
	const armInputType = (path: string) => pathInputType(path, [...(tailsOfPath.get(path) ?? [])].sort());
	let settled: NarrowedSlots = new Map();
	let asked: AskedSlot[] = [];
	let slotItems = new Map<string, Map<string, Set<string>>>();
	let groupMembers = new Map<string, Map<string, ReadonlySet<string>>>();
	let unheld = new Map<string, Map<string, string | undefined>>();
	const slotsOf = (key: string): string => uses(`${key}$Slots`);
	const routeNames = (holder: PortableBuildArm): ReadonlySet<string> => new Set([...builtSlotsOf(holder).map((route) => route.name), ...(owning.get(holder.kind)?.keys() ?? [])]);
	const seatsNamed = (holder: PortableBuildArm, name: string): readonly PortableSeat[] => [...builtSlotsOf(holder).filter((route) => route.name === name), ...ownedBy(holder.kind, name)].flatMap((route) => route.seats);
	const armsByKind = new Map<number, (readonly [string, PortableBuildArm])[]>();
	for (const [path, row] of Object.entries(table.paths)) for (const arm of row.arms) (armsByKind.get(arm.kind) ?? armsByKind.set(arm.kind, []).get(arm.kind)!).push([path, arm]);
	const mountedIn = new Map<number, { readonly path: string; readonly arm: PortableBuildArm }[]>();
	for (const [path, row] of Object.entries(table.paths))
		for (const arm of row.arms)
			if (arm.mounted !== undefined && arm.mounted.call !== 'child' && arm.mounted.outer === undefined) (mountedIn.get(arm.mounted.holder) ?? mountedIn.set(arm.mounted.holder, []).get(arm.mounted.holder)!).push({ path, arm });
	const placedBy = (seats: readonly PortableSeat[]): readonly (readonly PortableBuildArm[])[] => {
		const placed = new Map<string, Set<PortableBuildArm>>();
		for (const seat of seats) for (const kind of seat.kinds) for (const [path, arm] of armsByKind.get(kind) ?? []) if (seatsFor(arm, [seat]).length > 0) (placed.get(path) ?? placed.set(path, new Set()).get(path)!).add(arm);
		return [...placed.values()].map((arms) => [...arms]);
	};
	let pickGroups: ReadonlyMap<PortableBuildArm, ReadonlySet<PortableBuildArm>> | undefined;
	const pickGroupsOf = (): ReadonlyMap<PortableBuildArm, ReadonlySet<PortableBuildArm>> => {
		if (pickGroups !== undefined) return pickGroups;
		const groups = new Map<PortableBuildArm, ReadonlySet<PortableBuildArm>>();
		for (const row of Object.values(table.paths)) {
			const roots = new Set(row.arms.filter((arm) => arm.holders === undefined));
			for (const arm of row.arms) groups.set(arm, arm.holders === undefined ? roots : new Set([arm]));
		}
		let joining = true;
		while (joining) {
			joining = false;
			for (const row of Object.values(table.paths))
				for (const group of new Set(row.arms.map((arm) => groups.get(arm)!)))
					for (const name of new Set([...group].flatMap((arm) => [...routeNames(arm)])))
						for (const arms of placedBy([...group].flatMap((arm) => seatsNamed(arm, name)))) {
							const joined = new Set(arms.flatMap((arm) => [...groups.get(arm)!]));
							if (joined.size === groups.get(arms[0]!)!.size) continue;
							for (const arm of joined) groups.set(arm, joined);
							joining = true;
						}
		}
		return (pickGroups = groups);
	};
	const sources = new WeakMap<PortableBuildArm, PortableBuildArm>();
	const sourceOf = (arm: PortableBuildArm): PortableBuildArm => sources.get(arm) ?? arm;
	const derivedArm = (arm: PortableBuildArm, changes: Partial<PortableBuildArm>): PortableBuildArm => {
		const made = { ...arm, ...changes };
		sources.set(made, sourceOf(arm));
		return made;
	};
	const ownKeyOf = (path: string, arm: PortableBuildArm): string => (arm.holders === undefined ? identifierOf(path) : armFunctionName(path, arm));
	let statedTexts: ReadonlyMap<string, ReadonlySet<string>> | undefined;
	const statedTextsOf = (): ReadonlyMap<string, ReadonlySet<string>> => {
		if (statedTexts !== undefined) return statedTexts;
		const stated = new Map<string, Set<string>>();
		for (const [path, row] of Object.entries(table.paths))
			for (const arm of row.arms)
				for (const test of arm.when)
					if ('spelled' in test) {
						const key = `${ownKeyOf(path, arm)} ${test.spelled}`;
						(stated.get(key) ?? stated.set(key, new Set()).get(key)!).add(test.value);
					}
		return (statedTexts = stated);
	};
	const statedType = (key: string, slot: string): TypeNode => {
		const texts = [...(statedTextsOf().get(`${key} ${slot}`) ?? [])].sort();
		return texts.length === 0 ? neverType : union(texts.map((text) => t.literalType(str(text))));
	};
	const groupKeyOf = (path: string, given: PortableBuildArm): string => {
		const arm = sourceOf(given);
		const members = (rowOf(path)?.arms ?? []).filter((other) => pickGroupsOf().get(arm)?.has(other) ?? other === arm);
		return new Set(members.map((member) => ownKeyOf(path, member))).size === 1 ? ownKeyOf(path, arm) : `${identifierOf(path)}$${members.map((member) => armFunctionName(path, member).slice(identifierOf(path).length + 1)).join('_')}`;
	};
	const narrowedInput = (base: TypeNode, keys: readonly string[], path?: string): TypeNode => {
		const narrowed = keys.filter((key) => settled.has(key));
		const wide = keys.filter((key) => !settled.has(key));
		const needed = path === undefined || narrowed.length === 0 ? [] : neededByAll(path, wide);
		const given = needed.length === 0 ? base : typeRef('Exclude', base, union(needed.map((slot) => shaped(slot, undefinedType, true))));
		return union([...(wide.length > 0 ? [given] : []), ...narrowed.map((key) => typeRef(uses('ArmInput'), base, slotsOf(key)))]);
	};
	const neededByAll = (path: string, keys: readonly string[]): readonly string[] => {
		const [first, ...rest] = (rowOf(path)?.arms ?? []).filter((arm) => keys.includes(ownKeyOf(path, arm))).map((arm) => arm.when.flatMap((test) => ('absent' in test ? test.required : [])));
		return (first ?? []).filter((slot) => rest.every((others) => others.includes(slot))).sort();
	};
	const armParamType = (path: string, arm: PortableBuildArm): TypeNode => narrowedInput(armInputType(path), [groupKeyOf(path, arm)]);
	const heldOf = (owner: string, arm: PortableBuildArm, slotName: string, paths: readonly string[]) => {
		const own = seatsNamed(arm, slotName);
		const ownKey = ownKeyOf(owner, arm);
		const siblings = (rowOf(owner)?.arms ?? []).filter((other) => ownKeyOf(owner, other) === ownKey);
		const placedOnly = arm.holders !== undefined || settled.get(groupKeyOf(owner, arm))?.has(slotName) === true;
		const drops = placedOnly ? paths.filter((path) => fittingOf(path, own).length === 0) : [];
		const holds = new Map(
			paths
				.filter((path) => !drops.includes(path))
				.map((path) => {
					const keys = [...new Set(siblings.flatMap((other) => fittingOf(path, seatsNamed(other, slotName)).map((fit) => ownKeyOf(path, fit.arm))))].sort();
					return [path, keys.length === 0 ? [identifierOf(path)] : keys] as const;
				})
		);
		return { drops, holds, narrowed: drops.length > 0 || [...holds.values()].some((keys) => keys.some((key) => settled.has(key))) };
	};
	const slotItemType = (owner: string, arm: PortableBuildArm, at: Pick<AskedSlot, 'name' | 'narrows'>, recorded: string): TypeNode => {
		const group = groupKeyOf(owner, arm);
		const own = ownKeyOf(owner, arm);
		const members = groupMembers.get(group) ?? groupMembers.set(group, new Map()).get(group)!;
		if (!members.has(own)) members.set(own, new Set((rowOf(owner)?.arms ?? []).filter((other) => ownKeyOf(owner, other) === own).flatMap((other) => [...routeNames(other)])));
		const keys = new Set([own, group]);
		asked.push({ keys, name: at.name, narrows: at.narrows });
		for (const key of keys) {
			const slots = slotItems.get(key) ?? slotItems.set(key, new Map()).get(key)!;
			(slots.get(at.name) ?? slots.set(at.name, new Set()).get(at.name)!).add(recorded);
		}
		return settled.get(group)?.has(at.name) === true ? t.lookupType({ objectType: slotsOf(group), indexType: t.literalType(str(at.name)) }) : `${recorded}$Item`;
	};
	const slotsDeclaration = (key: string, slots: ReadonlySet<string>): Statement =>
		t.typeAliasDeclaration({
			name: `${key}$Slots`,
			value: objectTypeOf(
				[...slots].sort().map((slot) => {
					const held = [...(slotItems.get(key)?.get(slot) ?? [])].sort().map((recorded) => `${recorded}$Item`);
					const group = unheld.get(key)?.get(slot);
					return [slot, held.length > 0 ? union(held) : group === undefined ? statedType(key, slot) : t.lookupType({ objectType: `${group}$Slots`, indexType: t.literalType(str(slot)) })] as const;
				})
			)
		});
	const nodesType = (path: string) => typeRef(uses('NodeInput'), input.map, t.literalType(str(path)));
	let refs = new Set<string>();
	let deps = new Map<string, ReadonlySet<string>>();
	let scope: string | undefined;
	const uses = (name: string): string => {
		refs.add(name);
		return name;
	};
	const tracked = <T>(owner: string, build: () => T): T => {
		const [outer, outerScope] = [refs, scope];
		refs = new Set();
		scope = owner;
		try {
			return build();
		} finally {
			deps.set(owner, refs);
			refs = outer;
			scope = outerScope;
		}
	};
	const unbuilt = (owner: string, value: Expression) => ret(call(id(uses('unbuilt')), str(owner), value));
	const untexted = (owner: string, value: Expression) => ret(call(id(uses('untexted')), str(owner), value));
	const seatKind = t.lookupType({ objectType: 'T', indexType: numberType });
	const seatedHelper = constant(
		'seated',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(
				t.typeParametersElements(
					t.typeParameter({ name: 'V', constraint: t.constraint(kinded) }),
					t.typeParameter({ const: true, name: 'T', constraint: t.constraint(t.readonlyType(t.arrayType(numberType))) })
				)
			),
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'value', type: t.typeAnnotation('V') }), t.requiredParameter({ name: 'kinds', type: t.typeAnnotation('T') }))),
			returnType: t.typePredicateAnnotation(t.typePredicate({ parameter: 'value', type: typeRef('Extract', 'V', union([seatKind, shaped('$type', seatKind)])) })),
			body: call(dot(id('kinds'), 'includes'), kindOf(id('value')))
		})
	);
	const lists = () => typeRef('Exclude', typeRef('Extract', 'V', t.readonlyType(t.arrayType(unknownType))), kinded);
	const listedHelper = constant(
		'listed',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ name: 'V' }))),
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'value', type: t.typeAnnotation('V') }))),
			returnType: t.typePredicateAnnotation(
				t.typePredicate({
					parameter: 'value',
					type: t.conditionalType({
						checkType: t.tupleType(lists()),
						extendsType: t.tupleType(neverType),
						consequence: t.andTypeExpression('V', t.readonlyType(t.arrayType(neverType))),
						alternative: lists()
					})
				})
			),
			body: call(dot(id('Array'), 'isArray'), id('value'))
		})
	);
	const unspelledHelper = constant('unspelled', arrow('owner', stringType, block(raise(binary(binary(id('owner'), '+', str(' cannot spell ')), '+', id('value')))), neverType, [['value', union([numberType, 'bigint'])]]));
	const missingHelper = constant('missing', arrow('owner', stringType, block(raise(binary(id('owner'), '+', str(' is required')))), neverType));
	const unlistedHelper = constant('unlisted', arrow('owner', stringType, block(raise(binary(id('owner'), '+', str(' holds one value, not a list')))), neverType));
	const NOT_ONE = ' holds one value, not ';
	const onlyOfHelper = constant(
		'onlyOf',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ name: 'T' }))),
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'owner', type: t.typeAnnotation(stringType) }), t.requiredParameter({ name: 'items', type: t.typeAnnotation(typeRef('ReadonlyArray', 'T')) }))),
			returnType: t.typeAnnotation('T'),
			body: block(
				constant('item', t.subscriptExpression({ object: id('items'), index: num(0) })),
				when(binary(binary(id('item'), '===', id('undefined')), '||', binary(dot(id('items'), 'length'), '>', num(1))), raise(binary(binary(id('owner'), '+', str(NOT_ONE)), '+', dot(id('items'), 'length')))),
				ret(id('item'))
			)
		})
	);
	const count = binary(id('count'), '??', dot(id('items'), 'length'));
	const dividedAtHelper = constant(
		'dividedAt',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ name: 'T' }))),
			parameters: t.formalParameters(
				t.formalParametersElements(
					t.requiredParameter({ name: 'owner', type: t.typeAnnotation(stringType) }),
					t.requiredParameter({ name: 'items', type: t.typeAnnotation(typeRef('ReadonlyArray', 'T')) }),
					t.requiredParameter({ name: 'count', type: t.typeAnnotation(union([numberType, undefinedType])) })
				)
			),
			body: block(
				constant('at', count),
				when(
					binary(binary(t.unaryExpression({ operator: '!', argument: call(dot(id('Number'), 'isInteger'), id('at')) }), '||', binary(id('at'), '<', num(0))), '||', binary(id('at'), '>', dot(id('items'), 'length'))),
					raise(binary(binary(binary(id('owner'), '+', str(' ')), '+', id('at')), '+', str(' counts no place in its list')))
				),
				ret(obj([['leading', call(dot(id('items'), 'slice'), num(0), id('at'))], ['trailing', call(dot(id('items'), 'slice'), id('at'))]]))
			)
		})
	);
	const unbranchedHelper = constant(
		'unbranched',
		arrow('owner', stringType, block(raise(binary(binary(binary(binary(id('owner'), '+', str(': ')), '+', id('slot')), '+', str(' needs ')), '+', id('needed')))), neverType, [
			['slot', stringType],
			['needed', stringType]
		])
	);
	const isNodeHelper = constant(
		'isNode',
		t.arrowFunction.callSignature({
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'value', type: t.typeAnnotation(unknownType) }))),
			returnType: t.typePredicateAnnotation(t.typePredicate({ parameter: 'value', type: input.node })),
			body: call(id('isAnyNode'), id('value'))
		})
	);
	const untextedHelper = constant('untexted', arrow('owner', stringType, block(raise(binary(binary(binary(id('owner'), '+', str(' has no route that seats the text "')), '+', id('value')), '+', str('"')))), neverType, [['value', stringType]]));
	const unnumberedHelper = constant('unnumbered', arrow('owner', stringType, block(raise(binary(binary(binary(id('owner'), '+', str(' builds no ')), '+', id('scalar')), '+', str(' number')))), neverType, [['scalar', stringType]]));
	const unseatedHelper = constant('unseated', arrow('owner', stringType, block(raise(binary(binary(id('owner'), '+', str(' has no seat for kind ')), '+', paren(kindOf(id('value')))))), neverType, [['value', kinded]]));
	const objectTypeOf = (members: readonly (readonly [name: string, type: TypeNode, optional?: true])[]) =>
		t.objectType({ opening: '{', members: members.map(([name, type, optional]) => t.propertySignature({ readonly: true, name, ...(optional === undefined ? {} : { optional }), type: t.typeAnnotation(type) })), closing: '}' });
	const sitsInHelper = constant(
		'sitsIn',
		t.arrowFunction.callSignature({
			parameters: t.formalParameters(
				t.formalParametersElements(
					t.requiredParameter({ name: 'value', type: t.typeAnnotation(unknownType) }),
					t.requiredParameter({ name: 'paths', type: t.typeAnnotation(typeRef('ReadonlyArray', unknownType)) }),
					t.requiredParameter({ name: 'kinds', type: t.typeAnnotation(typeRef('ReadonlyArray', unknownType)) })
				)
			),
			returnType: t.typeAnnotation(booleanType),
			body: block(
				when(binary(binary(t.unaryExpression({ operator: 'typeof', argument: id('value') }), '!==', str('object')), '||', binary(id('value'), '===', t.null)), ret(binary(binary(t.unaryExpression({ operator: 'typeof', argument: id('value') }), '===', str('string')), '&&', call(dot(id('kinds'), 'includes'), id('value'))))),
				t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'held', type: t.typeAnnotation(objectTypeOf([['$path', unknownType, true], ['$type', unknownType, true]])), value: id('value') })] }),
				ret(ternary(binary(dot(id('held'), '$type'), '===', id('undefined')), call(dot(id('paths'), 'includes'), dot(id('held'), '$path')), call(dot(id('kinds'), 'includes'), dot(id('held'), '$type'))))
			)
		})
	);
	type Named = string | readonly [string, TypeNode];
	const parameterOf = (name: Named) => (typeof name === 'string' ? t.requiredParameter({ name }) : t.requiredParameter({ name: name[0], type: t.typeAnnotation(name[1]) }));
	const lambda = (body: Expression, first: Named, ...rest: readonly Named[]) =>
		t.arrowFunction.callSignature({ parameters: t.formalParameters(t.formalParametersElements(parameterOf(first), ...rest.map(parameterOf))), body });
	const withoutFlagsHelper = constant(
		'withoutFlags',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ name: 'T', constraint: t.constraint(shaped('$modifiers', t.readonlyType(t.arrayType(stringType)), true)) }))),
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'value', type: t.typeAnnotation('T') }), t.requiredParameter({ name: 'flags', type: t.typeAnnotation(typeRef('ReadonlyArray', stringType)) }))),
			returnType: t.typeAnnotation('T'),
			body: paren(
				t.object(
					t.spreadElement(id('value')),
					t.pair({
						key: '$modifiers',
						value: call(dot(listOf(dot(id('value'), '$modifiers')), 'filter'), lambda(t.unaryExpression({ operator: '!', argument: call(dot(id('flags'), 'includes'), id('flag')) }), 'flag'))
					})
				)
			)
		})
	);
	const [index, item] = [dot(id('at'), 'index'), dot(id('at'), 'item')];
	const unindexed = binary(index, '===', id('undefined'));
	const spelledItems = typeRef('ReadonlyArray', 'T');
	const withSpelledHelper = constant(
		'withSpelled',
		t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ name: 'T' }))),
			parameters: t.formalParameters(
				t.formalParametersElements(
					t.requiredParameter({ name: 'held', type: t.typeAnnotation(spelledItems) }),
					t.requiredParameter({ name: 'spelled', type: t.typeAnnotation(typeRef('ReadonlyArray', objectTypeOf([['index', union([numberType, undefinedType])], ['item', 'T']]))) })
				)
			),
			body: t.array(
				t.spreadElement(call(dot(id('spelled'), 'flatMap'), lambda(ternary(unindexed, t.array(item), t.array()), 'at'))),
				t.spreadElement(
					t.callExpressionCall({
						callee: dot(
							call(dot(call(dot(id('spelled'), 'flatMap'), lambda(ternary(unindexed, t.array(), t.array(obj([['index', index], ['item', item]]))), 'at')), 'sort'), lambda(binary(dot(id('a'), 'index'), '-', dot(id('b'), 'index')), 'a', 'b')),
							'reduce'
						),
						typeArguments: t.typeArguments(spelledItems),
						arguments: t.arguments(
							lambda(t.array(t.spreadElement(call(dot(id('items'), 'slice'), num(0), index)), item, t.spreadElement(call(dot(id('items'), 'slice'), index))), ['items', spelledItems], 'at'),
							id('held')
						)
					})
				)
			)
		})
	);

	const noSpellingHelper = constant(
		'noSpelling',
		arrow('owner', stringType, block(raise(binary(binary(id('owner'), '+', str(' has no spelling ')), '+', call(dot(id('JSON'), 'stringify'), id('spelling'))))), neverType, [['spelling', union([stringType, undefinedType])]])
	);
	const takesHoles = holeTakerOf(input.holes);
	const literalOf = (value: boolean | number | string): Expression => (typeof value === 'string' ? str(value) : typeof value === 'number' ? num(value) : value ? t.true : t.false);
	const isNoStructure = (value: Expression) => or([binary(value, '===', t.null), binary(t.unaryExpression({ operator: 'typeof', argument: value }), '!==', str('object'))])!;

	const { membersOf } = foldedKindsOf(table.folds);
	const shapeOf = (builder: string) => table.builders[builder];
	const rowOf = (path: string): PortableBuildPath | undefined => (Object.hasOwn(table.paths, path) ? table.paths[path] : undefined);
	const seatsFor = (arm: PortableBuildArm, seats: readonly PortableSeat[]): readonly PortableSeat[] =>
		seats.filter((seat) => (arm.holders === undefined || arm.holders.some(([holder, slot]) => holder === seat.at[0] && slot === seat.at[1])) && seat.kinds.includes(arm.kind));
	const argumentOf = (given: Given<Expression>): Argument => (typeof given === 'object' && 'spread' in given ? t.spreadElement(given.spread) : given);
	const keptSeat =
		(reads: readonly number[]) =>
		(seat: PortableSeat): PortableSeat => {
			if (readsWhole(seat, reads)) return seat;
			const { leaf, texts, pattern, text: _text, tokens, ...rest } = seat;
			const leafKept = leaf !== undefined && texts !== undefined && texts.length > 0 && texts.every((kind) => reads.includes(kind));
			const keptTokens = Object.entries(tokens ?? {}).filter(([, kind]) => reads.includes(kind));
			return {
				...rest,
				kinds: seat.kinds.filter((kind) => reads.includes(kind)),
				...(leafKept ? { leaf, texts, ...(pattern === undefined ? {} : { pattern }) } : {}),
				...(keptTokens.length === 0 ? {} : { tokens: Object.fromEntries(keptTokens) })
			};
		};
	const origins = new WeakMap<PortableSlotRoute, PortableSlotRoute>();
	const originOf = (route: PortableSlotRoute): PortableSlotRoute => origins.get(route) ?? route;
	const routeKey = (route: PortableSlotRoute): string => JSON.stringify(originOf(route));
	const derived = (route: PortableSlotRoute, changes: Partial<PortableSlotRoute>): PortableSlotRoute => {
		const made = { ...route, ...changes };
		origins.set(made, originOf(route));
		const given = givens.get(route);
		if (given !== undefined) givens.set(made, given);
		const arity = arities.get(route);
		if (arity !== undefined) arities.set(made, arity);
		return made;
	};
	const arities = new WeakMap<PortableSlotRoute, 'list' | 'one'>();
	const byArity = (arm: PortableBuildArm): PortableBuildArm => {
		const at = arm.slots.findIndex((route) => {
			if (arities.has(route) || route.multiple || !eitherArity(route)) return false;
			const [before, seat] = [route.steps.slice(0, -1), listSeatOf(route)];
			return (before.length > 0 && leavesOut(before)) || seat?.within?.[0]?.mounted !== undefined;
		});
		if (at < 0) return arm;
		const route = arm.slots[at]!;
		const lists = extending(route.seats, listSeatOf(route)!);
		const made = (arity: 'list' | 'one', changes: Partial<PortableSlotRoute>): PortableSlotRoute => {
			const variant = derived(route, changes);
			arities.set(variant, arity);
			return variant;
		};
		const one = made('one', { list: false, seats: route.seats.filter((seat) => !lists.includes(seat)) });
		const listed = arm.slots.map((held, i) => (i === at ? made('list', { list: true, seats: lists }) : held));
		if (liveSeats(one).length === 0) return byArity(derivedArm(arm, { slots: listed }));
		const slots = [...listed, one];
		const owners = arm.owners ?? [arm.slots.map((_, i) => i)];
		return byArity(derivedArm(arm, { slots, owners: owners.flatMap((owner) => (owner.includes(at) ? [owner, owner.map((i) => (i === at ? slots.length - 1 : i))] : [owner])) }));
	};
	const givens = new WeakMap<PortableSlotRoute, { readonly name: string; readonly value: Primary }>();
	const givenNameOf = (route: PortableSlotRoute): string => givens.get(route)?.name ?? route.name;
	const chosenByItem = (route: PortableSlotRoute): boolean => buildsOnlyItem(route) && !givens.has(route);
	const partedRoutes = (arm: PortableBuildArm, leading: PortableSlotRoute, trailing: PortableSlotRoute, divided: Expression): PortableBuildArm => {
		const name = `${trailing.name}$divided`;
		prelude.push(constant(name, divided));
		const part = (route: PortableSlotRoute, at: 'leading' | 'trailing'): PortableSlotRoute => {
			const made = derived(route, { emptyContainer: undefined, ...(takesList(route) ? {} : { list: false }) });
			givens.set(made, { name: `${route.name}$${at}`, value: dot(id(name), at) });
			return made;
		};
		return derivedArm(arm, { slots: arm.slots.map((route) => (route === leading ? part(route, 'leading') : route === trailing ? part(route, 'trailing') : route)) });
	};
	const fillsOnlyFirst = (leading: PortableSlotRoute, trailing: PortableSlotRoute): boolean =>
		trailing.multiple && !leading.multiple && leading.seats.every((seat) => seat.many !== true) && leading.steps.length > 0 && leading.steps.at(-1)!.optional !== true;
	const dividedRoutes = (path: string, arm: PortableBuildArm, input: () => Primary): PortableBuildArm => {
		const together = (i: number, j: number): boolean => arm.owners === undefined || (arm.owners.some((owner) => owner.includes(i)) && arm.owners.every((owner) => owner.includes(i) === owner.includes(j)));
		const pair = arm.slots.flatMap((route, i) => arm.slots.flatMap((other, j) => (j > i && other.name === route.name && !givens.has(route) && together(i, j) ? [[route, other] as const] : [])))[0];
		if (pair === undefined) return arm;
		const [leading, trailing] = pair;
		const items = listOf(dot(input(), trailing.name));
		if (trailing.split !== undefined) return partedRoutes(arm, leading, trailing, call(id(uses('dividedAt')), str(`${path}.${trailing.split}`), items, dot(input(), trailing.split)));
		if (fillsOnlyFirst(leading, trailing)) {
			const given = dot(input(), trailing.name);
			const all = isListed(leading) ? items : paren(ternary(call(id(uses('listed')), given), given, ternary(binary(given, '===', id('undefined')), t.array(), t.array(given))));
			if (all !== items) prelude.push(constant(`${trailing.name}$all`, all));
			const held = all === items ? items : id(`${trailing.name}$all`);
			const head = t.subscriptExpression({ object: held, index: num(0) });
			const first = isListed(leading) ? call(dot(held, 'slice'), num(0), num(1)) : ternary(call(id(uses('holdsNone')), str(`${path}.${trailing.name}`), head, held), id('undefined'), head);
			return partedRoutes(arm, leading, trailing, obj([['leading', first], ['trailing', call(dot(held, 'slice'), num(1))]]));
		}
		const [first, second] = [liveSeats(leading), liveSeats(trailing)];
		const named = ([['trailing', trailing, second], ['leading', leading, first]] as const).filter(([, route, seats]) => namesItems(route, seats));
		const tested = (named.find(([, , seats]) => tokensOf(seats).length === 0) ?? named[0])?.[0];
		if (tested === undefined || !takesList(leading) || !takesList(trailing) || !(holdsList(leading) || holdsList(trailing)) || !seatedApart(first, second, () => false)) return arm;
		const inTested = sitsIn(path, trailing.name, tested === 'trailing' ? second : first, id('item'));
		const kept = (at: 'leading' | 'trailing'): readonly [string, Expression] => [at, call(dot(items, 'filter'), lambda(at === tested ? inTested : not(inTested), 'item'))];
		return partedRoutes(arm, leading, trailing, obj([kept('leading'), kept('trailing')]));
	};
	const liveSeats = (route: PortableSlotRoute): readonly PortableSeat[] => readSeated(route).seats.filter(takesValue);
	const readSeated = (slot: PortableSlotRoute): PortableSlotRoute => (slot.reads === undefined ? slot : derived(slot, { seats: slot.seats.map(keptSeat(slot.reads.flatMap(membersOf))) }));
	const takesValue = (seat: PortableSeat): boolean => seat.kinds.length > 0 || seat.leaf !== undefined || seat.text === true || seat.tokens !== undefined || seat.count === true || seat.contents !== undefined;
	const headKey = ({ key, builder, mounted, flatten }: PortableContainer): string => JSON.stringify([key, builder, mounted, flatten]);
	const entered = (route: PortableSlotRoute): { readonly route: PortableSlotRoute; readonly flat?: true } => {
		const seats = route.seats.filter(takesValue);
		const heads = seats.map((seat) => seat.within?.[0]);
		const [head] = heads;
		if (head === undefined || (head.flatten !== true && head.mounted === undefined) || !heads.every((held) => held !== undefined && headKey(held) === headKey(head))) return { route };
		const [before, last] = [route.steps.slice(0, -1), route.steps.at(-1)!];
		const at = (key: string): PortableSlotStep => ({ key, ...(last.optional === true || head.optional === true ? { optional: true as const } : {}) });
		const owns = heads.some((held) => (held!.slots ?? []).length > 0);
		if (head.flatten === true && owns) return { route: derived(route, { steps: [...before, at(head.key)], seats, reads: undefined }), flat: true };
		if (owns) return fail(`the mounted container ${head.builder} holds slots of its own`);
		const inner = seats.map((seat): PortableSeat => ({ ...seat, within: seat.within!.slice(1) }));
		return entered(derived(route, { steps: [...before, ...(head.mounted === undefined ? [at(head.key)] : [{ ...at(head.key), builder: head.builder!, mounted: head.mounted }, { key: head.key }])], seats: inner, reads: undefined }));
	};
	const fittingOf = (path: string, seats: readonly PortableSeat[]): readonly Fitting[] =>
		(rowOf(path)?.arms ?? []).flatMap((arm) => {
			const fitting = seatsFor(arm, seats);
			return fitting.length === 0 ? [] : [{ arm, seats: fitting }];
		});

	const checkSeat = (seat: PortableSeat): void => {
		for (const [i, container] of (seat.within ?? []).entries()) {
			if (container.mounted !== undefined) fail(`a mounted container at ${container.key}`);
			if (container.flatten === true && i > 0) fail(`a flattened container at ${container.key}`);
		}
	};
	const frameCode: FrameCode<Expression, Operand> = {
		shapeOf: (builder) => shapeOf(builder),
		optionsOf: (builder) => new Set(table.options?.[builder] ?? []),
		build: (builder, ...args) => call(builderRef(builder), ...args.map(argumentOf)),
		config: (entries) => objectOf(entries.map((entry) => ('spread' in entry ? t.spreadElement(entry.spread) : t.pair({ key: key(entry[0]), value: entry[1] })))),
		list: (...items) => t.array(...items.map(argumentOf)),
		fixed: (value) => t.asExpression({ expression: value, type: 'const' }),
		filled: (key, items) => call(id(uses('atLeast')), str(key), num(1), items),
		choose: ternary,
		every: (conditions) => and(conditions)!,
		not: (condition) => not(condition),
		bits: (flags, plain, delimited) => {
			const options = (bits: Expression) => delimited(obj([['delimiter', bits]]));
			const values = [...new Set(flags.map(({ bits }) => bits))];
			if (values.length === 1) return ternary(or(flags.map(({ stated }) => stated))!, options(num(values[0]!)), plain);
			const parts: Expression[] = flags.map(({ stated, bits }) => ternary(stated, num(bits), num(0)));
			const bits = parts.reduce((left, right) => binary(paren(left), '|', paren(right)));
			return ternary(binary(paren(bits), '===', num(0)), plain, options(paren(bits)));
		},
		absent: id('undefined')
	};
	type Tree = Frame<Expression, Operand>;
	interface Routed {
		readonly steps: readonly PortableSlotStep[];
		readonly part: Part<Expression, Operand>;
	}
	const treeOf = (builder?: string): Tree => new Frame(builder);
	const fill = (frame: Tree, { steps, part }: Routed): Tree => {
		const holder = descend(frame, steps.slice(0, -1));
		place(holder, steps.at(-1)!.key, part);
		return holder;
	};
	const sameSteps = (left: readonly PortableSlotStep[], right: readonly PortableSlotStep[]): boolean => left.length === right.length && left.every((at, i) => at.key === right[i]!.key && at.builder === right[i]!.builder);
	const orderOf = (steps: readonly PortableSlotStep[]): Pick<PortableSlotStep, 'order'> => {
		const order = steps.at(-1)?.order;
		return order === undefined ? {} : { order };
	};
	const alone = (routed: Routed, present = false): Expression => {
		const tree = treeOf();
		fill(tree, routed);
		return writeFrame(frameCode, tree, present ? { held: routed.part } : {});
	};
	const wrapOne = (within: readonly PortableContainer[] | undefined, value: Expression, held?: Held): Expression => {
		const root = treeOf(within?.[0]?.builder);
		let at = root;
		for (const [i, container] of (within ?? []).entries()) {
			if ((container.slots ?? []).length > 0 && container.builder !== undefined && shapeOf(container.builder) !== 'config') return fail(`a container builder ${container.builder} that holds slots of its own taking a ${shapeOf(container.builder)} input`);
			const inner = within![i + 1];
			const next = inner === undefined ? undefined : descend(at, [{ key: container.key, ...(inner.builder === undefined ? {} : { builder: inner.builder }) }]);
			if (next === undefined) place(at, container.key, { value });
			if (held !== undefined) for (const owned of ownedRoutes(container, held)) fill(at, owned);
			if (next !== undefined) at = next;
		}
		if (within === undefined || within.length === 0) return value;
		return within[0]!.flatten === true ? writeFlat(frameCode, root) : writeFrame(frameCode, root);
	};
	const extending = (seats: readonly PortableSeat[], base: PortableSeat): readonly PortableSeat[] => {
		const prefix = base.within ?? [];
		return seats.filter((seat) => (seat.within ?? []).length >= prefix.length && prefix.every((container, i) => container.builder === seat.within![i]!.builder && container.key === seat.within![i]!.key));
	};
	let prelude: Statement[] = [];
	let preludeNames = new Set<string>();
	const preluded = (build: () => Statement[]): Statement[] => {
		const [outer, outerNames] = [prelude, preludeNames];
		prelude = [];
		preludeNames = new Set();
		try {
			const body = build();
			return [...prelude, ...body];
		} finally {
			prelude = outer;
			preludeNames = outerNames;
		}
	};
	const split = (where: Expression, name: string, list: Primary, item: string, last: string | undefined): { readonly empty: Operand; readonly items: readonly Given<Expression>[] } => {
		const [one, others] = last === undefined ? [`${name}$first`, `${name}$rest`] : [`${name}$last`, `${name}$before`];
		if (!preludeNames.has(one)) {
			const end = t.unaryExpression({ operator: '-', argument: num(1) });
			const [at, kept] = last === undefined ? [t.subscriptExpression({ object: list, index: num(0) }), [num(1)]] : [call(dot(list, 'at'), end), [num(0), end]];
			prelude.push(constant(one, at), constant(others, call(dot(list, 'slice'), ...kept)));
		}
		preludeNames.add(one);
		const mapped = item === '' ? id(others) : call(dot(id(others), 'map'), id(item));
		return { empty: call(id(uses('holdsNone')), where, id(one), list), items: item === '' ? [id(one), { spread: mapped }] : last === undefined ? [call(id(item), id(one)), { spread: mapped }] : [{ spread: mapped }, call(id(last), id(one))] };
	};

	const builtSlotsOf = (arm: PortableBuildArm): readonly PortableSlotRoute[] => [...arm.slots, ...(arm.content === undefined ? [] : [arm.content])];
	const spelledFit = (arm: PortableBuildArm, route: PortableSlotRoute, text: Primary): Operand | boolean => {
		const tokens = route === arm.content ? [] : [...new Set(route.seats.flatMap((seat) => Object.keys(seat.tokens ?? {})))].sort();
		const spelling = route === arm.content ? route.seats : route.seats.filter((seat) => seat.leaf !== undefined || seat.text === true);
		if (spelling.some((seat) => seat.pattern === undefined)) return true;
		return or([...(tokens.length === 0 ? [] : [call(dot(t.array(...tokens.map(str)), 'includes'), text)]), ...spelling.flatMap((seat) => (seat.pattern === undefined ? [] : [call(dot(regexOf(t, seat.pattern), 'test'), text)]))]) ?? false;
	};
	const notText = (value: Operand) => binary(t.unaryExpression({ operator: 'typeof', argument: value }), '!==', str('string'));
	const givenText = (path: string, value: Primary): Expression => (textInputs.has(path) ? ternary(typeIs(value, 'string'), value, dot(value, '$value')) : dot(value, '$value'));
	const statedValue = (path: string, value: Primary, name: string, structure: boolean): Primary => {
		if (name !== '$value' || structure) return dot(value, name);
		if (textKinds.has(path) || (textPaths.has(path) && !statesName(path, name))) return value;
		if (textInputs.has(path)) return paren(givenText(path, value));
		return dot(value, name);
	};
	const statesText = (path: string, structure: boolean): boolean => statesName(path, '$value') || (!structure && (textKinds.has(path) || textPaths.has(path)));
	const spelledBy = (path: string, arm: PortableBuildArm, value: Primary, structure: boolean): Operand | undefined => {
		const routes = builtSlotsOf(arm).filter((route, i, all) => all.findIndex((other) => other.name === route.name && JSON.stringify(other.steps) === JSON.stringify(route.steps)) === i);
		const names = [...new Set(routes.map((route) => route.name))].filter((name) => statesName(path, name));
		const parts = names.map((name): Operand | true => {
			const fits = routes
				.filter((route) => route.name === name)
				.map((route): Operand | true => {
					const given = statedValue(path, value, name, structure);
					const part = partOf(route);
					const parted = partedOf(path, name);
					const spelled = (text: Primary): Operand | true => {
						if (part !== undefined) {
							const fit = spelledFit(arm, route, dot(text, '$value'));
							return paren(and([partIs(text, part), ...(fit === true ? [] : fit === false ? [t.false] : [fit])])!);
						}
						const fit = spelledFit(arm, route, text);
						const other = parted.length === 0 ? true : and(parted.map((held) => t.unaryExpression({ operator: '!', argument: partIs(text, held) })))!;
						if (other === true) return fit === true ? true : fit === false ? notText(text) : paren(binary(notText(text), '||', fit));
						return paren(ternary(notText(text), other, fit === true ? t.true : fit === false ? t.false : fit));
					};
					if (isListed(route)) {
						const fit = spelledFit(arm, route, id('item'));
						return fit === true ? true : call(dot(listOf(given), 'every'), lambda(fit === false ? notText(id('item')) : binary(notText(id('item')), '||', fit), 'item'));
					}
					if (eitherArity(route)) {
						const [one, each] = [spelled(given), spelled(id('item'))];
						return one === true || each === true ? true : paren(ternary(call(id(uses('listed')), given), call(dot(given, 'every'), lambda(each, 'item')), one));
					}
					if (route.seats.some((seat) => seat.many === true)) return fail(`a pick by the texts ${name} spells, which takes one value or a list`);
					return spelled(given);
				});
			const either = fits.filter((fit): fit is Operand => fit !== true);
			return fits.includes(true) ? true : either.length === 1 ? either[0]! : paren(either.reduce((left, right) => binary(left, '||', right)));
		});
		return and(parts.filter((part): part is Operand => part !== true));
	};
	const statesName = (path: string, name: string): boolean => (name === '$value' ? textValues.has(path) || rowOf(path)?.builds !== undefined || rowOf(path)?.arms.some((arm) => arm.content !== undefined) === true : input.slots[path]?.[name] !== undefined);
	const neededOf = (path: string, test: Presence): readonly string[] => test.required.filter((name) => input.readsEmptyWhenAbsent?.[path]?.includes(name) !== true);
	const testOf = (test: PortablePickTest, path: string, arm: PortableBuildArm, value: Primary, structure: boolean): Operand | undefined => {
		const stated = (names: readonly string[]) => names.filter((name) => statesName(path, name));
		if ('absent' in test)
			return and([...stated(neededOf(path, test)).map((name) => binary(statedValue(path, value, name, structure), '!==', id('undefined'))), ...stated(test.absent).map((name) => {
					const held = statedValue(path, value, name, structure);
					return heldLists(path).includes(name) ? holdsItems(held, '===') : binary(held, '===', id('undefined'));
				})]);
		if ('empty' in test) return and(stated(test.empty).map((name) => binary(dot(listOf(dot(value, name)), 'length'), '===', num(0))));
		if ('modifier' in test) return test.set ? flagged(value, test.modifier) : t.unaryExpression({ operator: '!', argument: flagged(value, test.modifier) });
		if ('text' in test) return statesText(path, structure) ? binary(statedValue(path, value, '$value', structure), '===', str(test.text)) : fail(`${path} picks its arms by a text its input does not state`);
		if ('literal' in test) return call(id(uses('literalValueIs')), dot(value, '$value'), literalOf(test.literal));
		if ('spelled' in test) return call(id(uses('spelledValueIs')), statedValue(path, value, test.spelled, structure), str(test.value), test.list === true ? t.true : t.false);
		if ('variant' in test) return spelledBy(path, arm, value, structure);
		if ('texts' in test) return call(id(uses('textIsOneOf')), statedValue(path, value, test.slot, structure), t.array(...test.texts.map(str)));
		if (!statesName(path, test.slot)) return undefined;
		const given = dot(value, test.slot);
		const routes = arm.slots.filter((candidate) => candidate.name === test.slot);
		if (routes.length === 0) return binary(given, '===', id('undefined'));
		const seatsByFunction = new Map(routes.map((route) => [kindFunction(path, arm, route), route.seats]));
		const fits = (item: Primary) =>
			[...seatsByFunction].map(([kind, seats]) => call(dot(t.array(...kindsWithWrappers(seats, test.kinds).map(num)), 'includes'), binary(call(id(kind), item), '??', t.unaryExpression({ operator: '-', argument: num(1) }))));
		const emptyElsewhere = !takesEmpty(arm, test.slot) && (rowOf(path)?.arms ?? []).some((other) => takesEmpty(other, test.slot));
		const all = (items: Primary) => {
			const every = call(dot(items, 'every'), lambda(or(fits(id('item')))!, 'item'));
			return emptyElsewhere ? paren(and([binary(length(items), '>', num(0)), every])!) : every;
		};
		if (routes.every(isListed)) return all(listOf(given));
		const single = paren(or([binary(given, '===', id('undefined')), ...fits(given)])!);
		return routes.some(takesList) ? paren(ternary(call(id(uses('listed')), given), all(given), single)) : single;
	};
	const pickOf = (path: string, arm: PortableBuildArm, value: Primary, structure: boolean): Operand | undefined => and(arm.when.map((test) => testOf(test, path, arm, value, structure)).filter((part): part is Operand => part !== undefined));
	const leftOptional = (path: string, arm: PortableBuildArm, test: Presence): boolean =>
		neededOf(path, test).some((name) => builtSlotsOf(arm).some((route) => route.name === name && (route.steps[0]?.optional === true || (isListed(route) && input.slots[path]?.[name]?.optional === true))));
	const lastPickOf = (path: string, arm: PortableBuildArm, value: Primary, structure: boolean): Operand | undefined =>
		arm.when.some((test) => 'literal' in test || 'text' in test || 'empty' in test || 'spelled' in test || ('absent' in test && leftOptional(path, arm, test))) ? pickOf(path, arm, value, structure) : undefined;
	const pickByKinds: typeof lastPickOf = (path, arm, value, structure) => (arm.when.some((test) => 'kinds' in test) ? pickOf(path, arm, value, structure) : lastPickOf(path, arm, value, structure));
	const refusesForm = (path: string, value: Primary, presences: Parameters<typeof t.array> = []): Consequence =>
		t.throwStatement(call(id(uses('noFormBuildsError')), str(input.grammar), str(path), value, t.array(...presences)));
	const noFormBuilds = (path: string, arms: readonly PortableBuildArm[], value: Primary): Consequence => {
		const presences = arms.flatMap((arm) => {
			const presence = arm.when.find((test): test is Presence => 'absent' in test);
			if (presence === undefined) return [];
			const entry = obj([
				['absent', t.array(...presence.absent.map(str))],
				['required', t.array(...neededOf(path, presence).map(str))]
			]);
			const others = and(arm.when.flatMap((test) => (test === presence ? [] : [testOf(test, path, arm, value, false)].filter((part): part is Operand => part !== undefined))));
			return [others === undefined ? entry : t.spreadElement(paren(ternary(others, t.array(entry), t.array())))];
		});
		return refusesForm(path, value, presences);
	};

	const tableSeats = Object.values(table.paths).flatMap((row) => row.arms.flatMap((arm) => builtSlotsOf(arm).flatMap((slot) => slot.seats)));
	const owning = new Map<number, Map<string, Map<string, PortableSlotRoute>>>();
	for (const seat of tableSeats)
		for (const container of seat.within ?? [])
			for (const route of container.slots ?? []) {
				const at = routeKey(route);
				for (const kind of seat.kinds) {
					const routes = owning.get(kind) ?? owning.set(kind, new Map()).get(kind)!;
					(routes.get(route.name) ?? routes.set(route.name, new Map()).get(route.name)!).set(at, route);
				}
			}
	const ownedBy = (kind: number, name: string): readonly PortableSlotRoute[] => [...(owning.get(kind)?.get(name)?.values() ?? [])];
	const factsIn = (arm: PortableBuildArm, name: string): readonly PortableSpelledFact[] => (arm.facts ?? []).filter((fact) => fact.slot === name);
	const ownedNames = (path: string, arm: PortableBuildArm): readonly string[] =>
		[...(owning.get(arm.kind)?.keys() ?? [])].filter((name) => input.slots[path]?.[name] !== undefined || factsIn(arm, name).length > 0).sort();
	const exactOf = (owner: string, arm: PortableBuildArm, name: string): PortableEmitSlot | undefined => {
		const held = input.slots[owner]?.[name];
		const exact = held === undefined || name !== nameParts?.qualifier || !takingNames.has(arm) ? held : { ...held, paths: [...held.paths, nameParts.plain].sort(), textPath: nameParts.plain };
		const spelled = factsIn(arm, name).flatMap((fact) => fact.spellings.map((spelling) => spelling.item.$path));
		if (spelled.length === 0 || arm.slots.some((route) => route.name === name)) return exact;
		return { paths: [...new Set([...(exact?.paths ?? []), ...spelled])].sort(), texts: exact?.texts ?? [], unmapped: exact?.unmapped ?? [], string: exact?.string ?? false, scalars: exact?.scalars ?? [], optional: true, narrowed: exact?.narrowed ?? [], ...(exact?.wrapped === true ? { wrapped: true as const } : {}) };
	};
	const factSeatOf = (arm: PortableBuildArm): readonly PortableSeat[] => {
		const slots = [...new Set((arm.facts ?? []).map((fact) => fact.slot))].filter((name) => !arm.slots.some((route) => route.name === name));
		if (slots.length === 0) return [];
		const chains = new Map<string, PortableSeat>();
		for (const seat of tableSeats) {
			if (!seat.kinds.includes(arm.kind)) continue;
			const within = seat.within ?? [];
			const at = within.findIndex((container) => slots.every((name) => (container.slots ?? []).some((route) => route.name === name)));
			if (at >= 0) chains.set(containersKey(within.slice(at)), { ...seat, within: within.slice(at) });
		}
		if (chains.size !== 1) return fail(`arm ${arm.kind} spells its facts in ${chains.size} containers`);
		return [...chains.values()];
	};
	const placingOf = (arm: PortableBuildArm, seat: PortableSeat, skip = 0): Placing => {
		const within = (seat.within ?? []).slice(skip);
		return { within: mountHolderOf(arm, seat) === 'built' ? within.slice(0, -1) : within, sets: setFlagsOf(within, arm.kind) };
	};
	const distinctPlacings = (placings: readonly Placing[]): readonly Placing[] => [...new Map(placings.map((placing) => [`${containersKey(placing.within)}${placing.sets.join(' ')}`, placing] as const)).values()];
	const slotSeatsOf = (path: string, arm: PortableBuildArm): readonly PortableSeat[] => {
		const names = new Set(ownedNames(path, arm));
		return tableSeats.flatMap((seat) => {
			if (!seat.kinds.includes(arm.kind)) return [];
			const within = seat.within ?? [];
			const at = within.findLastIndex((container) => (container.slots ?? []).some((route) => names.has(route.name)));
			return at < 0 || within.slice(at).some((container) => container.builder === undefined) ? [] : [{ ...seat, within: within.slice(at) }];
		});
	};
	const rootPlacingsOf = (path: string, arm: PortableBuildArm): readonly Placing[] => {
		const seats = [...modifierSeatsOf(tableSeats, arm.kind), ...slotSeatsOf(path, arm)];
		const own: readonly Placing[] = seats.some((seat) => mountHolderOf(arm, seat) === 'built') ? [] : [{ within: [], sets: [] }];
		return distinctPlacings([...own, ...[...factSeatOf(arm), ...seats].map((seat) => placingOf(arm, seat))]);
	};

	const spelledLiteral = (value: unknown, holes: ReadonlyMap<string, Expression>, keys: readonly string[]): Expression => {
		const hole = holes.get(keys.join('.'));
		if (hole !== undefined) return hole;
		if (typeof value === 'string') return str(value);
		if (typeof value === 'number') return num(value);
		if (typeof value === 'boolean') return value ? t.true : t.false;
		if (Array.isArray(value) || (value !== undefined && (value === null || typeof value !== 'object'))) return fail(`a spelling item holding ${asciiJson(value)}`);
		const entries = value === undefined ? [] : Object.entries(value);
		const named = new Set(entries.map(([key]) => key));
		const added = [...holes.keys()].map((at) => at.split('.')).filter((at) => at.length > keys.length && keys.every((key, i) => at[i] === key) && !named.has(at[keys.length]!)).map((at) => at[keys.length]!);
		return obj([...entries, ...[...new Set(added)].map((key) => [key, undefined] as const)].map(([key, held]) => [key, spelledLiteral(held, holes, [...keys, key])] as const));
	};
	const atOf = (value: Primary, fact: string) => t.memberExpression({ object: dot(value, '$at'), operator: '?.', property: fact });
	const placeOf = (value: Primary, fact: string, property: 'index' | 'spelling') => t.memberExpression({ object: atOf(value, fact), operator: '?.', property });
	const length = (operand: Primary) => dot(operand, 'length');
	const spelledAs = (spelling: Primary, text: readonly string[]): Operand => {
		if (text.length === 1) return binary(spelling, '===', str(text[0]!));
		if (text.length !== 2) return fail(`a spelling with ${text.length - 1} holes`);
		const [first, last] = text as readonly [string, string];
		return and([
			...(first === '' ? [] : [call(dot(spelling, 'startsWith'), str(first))]),
			...(last === '' ? [] : [call(dot(spelling, 'endsWith'), str(last))]),
			...(first === '' || last === '' ? [] : [binary(length(spelling), '>=', num(first.length + last.length))])
		]) ?? t.true;
	};
	const spelledItemOf = (owner: string, fact: PortableSpelledFact, value: Primary): Expression => {
		const items = fact.spellings.map((spelling) =>
			spelledLiteral(
				spelling.item,
				new Map(Object.entries(spelling.holes ?? {}).map(([hole, keys]) => [keys.join('.'), ternary(typeIs(dot(value, hole), 'string'), dot(value, hole), call(id(uses('missing')), str(`${owner}.${hole}`)))] as const)),
				[]
			)
		);
		const spelling = placeOf(value, fact.name, 'spelling');
		const named = fact.spellings.reduceRight<Expression>(
			(otherwise, { text }, i) => ternary(spelledAs(spelling, text), items[i]!, otherwise),
			call(id(uses('noSpelling')), str(`${owner}.${fact.name}`), spelling)
		);
		return ternary(binary(spelling, '===', id('undefined')), items[0]!, named);
	};
	const factEntriesOf = (owner: string, facts: readonly PortableSpelledFact[], value: Primary, built: string): Expression => {
		const entries = facts.map((fact) => ({
			fact,
			entry: obj([
				['index', placeOf(value, fact.name, 'index')],
				['item', call(id(built), spelledItemOf(owner, fact, value))]
			])
		}));
		const listed = ({ fact, entry }: (typeof entries)[number]): Expression => (fact.modifier === undefined ? t.array(entry) : ternary(flagged(value, fact.modifier), t.array(entry), t.array()));
		return entries.length === 1 ? listed(entries[0]!) : t.array(...entries.map((held) => (held.fact.modifier === undefined ? held.entry : t.spreadElement(paren(listed(held))))));
	};
	const withFacts = (owner: string, arm: PortableBuildArm, route: PortableSlotRoute, value: Primary, items: Expression): Expression => {
		const facts = factsIn(arm, route.name);
		return facts.length === 0 ? items : call(id(uses('withSpelled')), items, factEntriesOf(owner, facts, value, slotFunction(owner, arm, route, 0)));
	};
	const filledOf = (owner: string, route: PortableSlotRoute, items: Expression): Expression => (route.minimum === undefined ? items : call(id(uses('atLeast')), str(`${owner}.${route.name}`), num(route.minimum), items));
	const ownedRoutes = (container: PortableContainer, { owner, arm, value }: Held): readonly Routed[] =>
		(container.slots ?? []).flatMap((route) => {
			const facts = factsIn(arm, route.name);
			const stated = input.slots[owner]?.[route.name] !== undefined;
			if (!stated && facts.length === 0) return [];
			if (route.steps.length !== 1) return fail(`${route.name} sits ${route.steps.length} steps into ${container.builder}`);
			if (route.requires !== undefined) return fail(`${route.name}, a slot of its container ${container.builder}, requires other slots`);
			if (arm.slots.some((slot) => slot.name === route.name)) return fail(`arm ${arm.kind} routes ${route.name} itself and through its container ${container.builder}`);
			if ((facts.length > 0 || route.minimum !== undefined) && !route.multiple) return fail(`${route.name} is spelled with facts or never empty, but holds one item`);
			const item = id(slotFunction(owner, arm, readSeated(route), 0));
			const empty = binary(dot(listOf(dot(value, route.name)), 'length'), '===', num(0));
			if (buildsOnlyItem(route)) return [{ steps: route.steps, part: { value: call(item, call(id(uses('onlyOf')), str(`${owner}.${route.name}`), listOf(dot(value, route.name)))), presence: { absent: empty } } }];
			if (!route.multiple) return [routed(owner, arm, route, value)];
			const held = stated ? call(dot(listOf(dot(value, route.name)), 'map'), item) : t.array();
			return [{ steps: route.steps, part: { items: [{ spread: filledOf(owner, route, withFacts(owner, arm, route, value, held)) }], ...(container.builder === undefined && facts.length === 0 ? { presence: { absent: empty } } : {}) } }];
		});
	const or = (parts: readonly Operand[]): Operand | undefined => (parts.length === 0 ? undefined : parts.reduce((left, right) => binary(left, '||', right)));
	const not = (operand: Operand): Operand => t.unaryExpression({ operator: '!', argument: operand });
	const flagsOf = (facts: readonly PortableSpelledFact[]): readonly string[] => facts.flatMap((fact) => (fact.modifier === undefined ? [] : [fact.modifier]));
	const holdsItems = (held: Primary, none: '===' | '!=='): Operand =>
		paren(ternary(call(dot(id('Array'), 'isArray'), held), binary(dot(held, 'length'), none, num(0)), binary(held, none, id('undefined'))));
	const listsByKind = containerLists(table);
	const heldLists = (path: string): readonly string[] => {
		const row = rowOf(path);
		return (row?.heldSlots ?? []).filter((name) => row!.arms.some((arm) => listsByKind.get(arm.kind)?.has(name) === true));
	};
	const holdsIn = (arm: PortableBuildArm, name: string, value: Primary, none: '===' | '!=='): Operand =>
		listsByKind.get(arm.kind)?.has(name) === true ? holdsItems(dot(value, name), none) : binary(dot(value, name), none, id('undefined'));
	const unstatedOf = (path: string, arm: PortableBuildArm, name: string, value: Primary): Operand | false | undefined => {
		const facts = factsIn(arm, name);
		if (facts.some((fact) => fact.modifier === undefined)) return false;
		return and([...(input.slots[path]?.[name] === undefined ? [] : [holdsIn(arm, name, value, '===')]), ...flagsOf(facts).map((flag) => not(flagged(value, flag)))]);
	};
	const statedOf = (path: string, arm: PortableBuildArm, name: string, value: Primary): Operand | true | undefined => {
		const facts = factsIn(arm, name);
		if (facts.some((fact) => fact.modifier === undefined)) return true;
		return or([...(input.slots[path]?.[name] === undefined ? [] : [holdsIn(arm, name, value, '!==')]), ...flagsOf(facts).map((flag) => flagged(value, flag))]);
	};
	const setFlagsOf = (within: readonly PortableContainer[], kind: number): readonly string[] =>
		[...new Set(within.flatMap((container) => setsOn(container, kind)))].sort();
	const placement = (path: string, arm: PortableBuildArm, placings: readonly Placing[], value: Primary, build: (given: Primary, within: readonly PortableContainer[]) => Expression, where: string): Consequence[] => {
		const names = ownedNames(path, arm);
		const [groups, sets] = [placings.map(({ within }) => within), placings.map((placing) => placing.sets)];
		const everySet = [...new Set(sets.flat())].sort();
		const needed = everySet.filter((flag) => sets.every((set) => set.includes(flag)));
		const setting = everySet.filter((flag) => !needed.includes(flag));
		const statements: Consequence[] = needed.length === 0 ? [] : [when(or(needed.map((flag) => not(flagged(value, flag))))!, raise(str(`portable build: ${path} needs ${needed.join(' and ')} in its $modifiers`)))];
		const flagsFit = (i: number): readonly Operand[] => setting.map((flag) => (sets[i]!.includes(flag) ? flagged(value, flag) : not(flagged(value, flag))));
		const built = (i: number): Expression => build(sets[i]!.length === 0 ? value : call(id(uses('withoutFlags')), value, t.array(...sets[i]!.map(str))), groups[i]!);
		if (names.length === 0) {
			if (setting.length === 0) return [...statements, ret(wrapOne(groups[0], built(0)))];
			return [...statements, ...groups.map((within, i) => when(and(flagsFit(i))!, ret(wrapOne(within, built(i))))), raise(str(`${path}: no seat of ${where} sets the modifiers it states`))];
		}
		const owns = groups.map((within) => new Set(within.flatMap((container) => (container.slots ?? []).map((route) => route.name))));
		const held: Held = { owner: path, arm, value };
		for (const name of names) {
			if (owns.some((owned) => owned.has(name))) continue;
			const stated = statedOf(path, arm, name, value);
			if (stated === true) return fail(`arm ${arm.kind} spells ${name} in its container, which no seat of ${where} has`);
			if (stated !== undefined) statements.push(when(stated, ret(call(id(uses('unrouted')), str(path), str(name)))));
		}
		for (const [i, within] of groups.entries()) {
			const parts = names.filter((name) => !owns[i]!.has(name) && owns.some((owned) => owned.has(name))).map((name) => unstatedOf(path, arm, name, value));
			if (parts.includes(false)) continue;
			const wrapped = ret(wrapOne(within, built(i), held));
			const condition = and([...flagsFit(i), ...parts.filter((part): part is Operand => part !== undefined && part !== false)]);
			if (condition === undefined) return [...statements, wrapped];
			statements.push(when(condition, wrapped));
		}
		return [...statements, raise(str(`${path}: no seat of ${where} holds the slots it states together`))];
	};

	const viewed = new Set(input.viewed);
	const textPaths = new Set(input.textPaths);
	const textInputs = new Set(input.textInputs);
	const textValues = new Set(input.textValues);
	const ownTextClaims = input.ownTextClaims ?? {};
	const textKinds = new Set(input.textKinds);
	const textTyped = (path: string): boolean => textPaths.has(path) || textInputs.has(path) || textKinds.has(path);
	const failed = new Map<string, Unfit>();
	let slotFunctions: Functions = new Map();
	let itemTypes = new Map<string, ItemType>();
	let armFunctions: Functions = new Map();
	let lackedFunctions: Functions = new Map();
	let writtenCases = new Map<string, SwitchCases>();
	let grew = false;

	const textSeatsOf = (slot: PortableSlotRoute, skip: number): readonly PortableSeat[] => slot.seats.filter((seat) => fillsWithout(seat, skip));
	const tokensOf = (seats: readonly PortableSeat[]): readonly (readonly [string, number])[] => [...new Map(seats.flatMap((seat) => Object.entries(seat.tokens ?? {}))).entries()];
	const placesText = (seats: readonly PortableSeat[], texted: boolean): boolean => texted || tokensOf(seats).length > 0 || seats.some((seat) => seat.leaf !== undefined || seat.text === true);
	const leafChoices = (seats: readonly PortableSeat[], value: Primary): readonly { readonly seat: PortableSeat; readonly condition?: Operand }[] =>
		leafChoicesOf(seats).map(({ seat, pattern }) => (pattern === undefined ? { seat } : { seat, condition: call(dot(regexOf(t, pattern), 'test'), value) }));

	const stringBranch = (owner: string, holder: PortableBuildArm, exact: PortableEmitSlot, slot: PortableSlotRoute, skip: number, value: Primary, texted: boolean): Statement[] | undefined => {
		const seats = textSeatsOf(slot, skip);
		if (!placesText(seats, texted)) return undefined;
		const tokens = tokensOf(seats);
		const textSeat = seats.find((seat) => seat.text === true);
		const place = (seat: PortableSeat, built: Expression = seat.leaf === undefined ? value : call(builderRef(seat.leaf), admitted(seat, value))) => wrapOne((seat.within ?? []).slice(skip), built);
		const tokenSeat = (kind: number): PortableSeat => seats.find((seat) => seat.kinds.includes(kind)) ?? seats[0]!;
		const taken = (seat: PortableSeat): Statement[] => takenWords(seat).map(([text, kind]) => when(binary(value, '===', str(text)), ret(place(seat, num(kind)))));
		const placed: Statement[] = leafChoices(seats, value).flatMap(({ seat, condition }) => {
			const words = taken(seat);
			if (condition === undefined) return [...words, ret(place(seat))];
			return [when(condition, words.length === 0 ? ret(place(seat)) : block(...words, ret(place(seat))))];
		});
		const spelledTexts = textSeat !== undefined && holder.builder !== undefined && shapeOf(holder.builder) === 'direct' ? (input.textChoices?.[`${textSeat.at[0]} ${textSeat.at[1]}`] ?? []) : [];
		if (placed.length === 0 && textSeat !== undefined)
			placed.push(
				spelledTexts.length === 0
					? ret(place(textSeat))
					: t.switchStatement({
							value: paren(value),
							body: t.switchBody(
								...spelledTexts.map((text, i) => t.switchCase({ labels: str(text), statements: i === spelledTexts.length - 1 ? [ret(place(textSeat))] : [] })),
								t.switchDefault({ statements: [untexted(`${owner}.${slot.name}`, value)] })
							)
						})
			);
		if (placed.length === 0 && exact.textPath !== undefined) {
			const { kind, builder } = table.paths[exact.textPath]!.arms[0]!;
			placed.push(ret(place(tokenSeat(kind), call(builderRef(builder!), value))));
		}
		if (placed.length === 0 && (texted || tokens.length > 0)) placed.push(untexted(`${owner}.${slot.name}`, value));
		if (tokens.length === 0) return placed;
		return [
			t.switchStatement({
				value: paren(value),
				body: t.switchBody(...tokens.map(([text, kind]) => t.switchCase({ labels: str(text), statements: [ret(place(tokenSeat(kind), num(kind)))] })), t.switchDefault({ statements: placed }))
			})
		];
	};


	const placedArm = (path: string, slot: PortableSlotRoute, { arm, seats }: Fitting, skip: number, value: Primary): Consequence | undefined => {
		const name = armName(path, arm);
		if (name === undefined) return undefined;
		const placings = seats.flatMap((seat): Placing[] => {
			const holder = mountHolderOf(arm, seat);
			return holder === 'host' || (holder === 'built' && seat.within!.length <= skip) ? [] : [placingOf(arm, seat, skip)];
		});
		if (placings.length === 0) return undefined;
		const worded = new Map(seats.filter((seat) => seat.wordSite !== undefined && seat.leaf === arm.builder).map((seat) => [containersKey(placingOf(arm, seat, skip).within), seat] as const));
		const builtIn = (given: Primary, within: readonly PortableContainer[]): Expression => {
			const seat = worded.get(containersKey(within));
			if (seat === undefined) return call(id(name), given);
			const words = wordArguments(seat);
			const built = call(id(name), words === undefined ? given : call(id(uses('admittedStructure')), given, ...words));
			return takenWords(seat).reduceRight<Expression>((rest, [word, kind]) => paren(ternary(call(id(uses('statesOnly')), given, str(word)), num(kind), rest)), built);
		};
		const statements = placement(path, arm, distinctPlacings(placings), value, builtIn, `${slot.name}'s seats`);
		return statements.length === 1 ? statements[0] : block(...statements);
	};

	const neededBeside = (arm: PortableBuildArm): readonly string[] => (arm.scalar === undefined ? [] : arm.when.flatMap((test) => ('required' in test ? test.required.filter((name) => name !== '$value') : [])));
	const flagsBeside = (arm: PortableBuildArm): readonly string[] => (arm.scalar === undefined ? [] : arm.when.flatMap((test) => ('modifier' in test && test.set ? [test.modifier] : [])));
	const scalarChoice = (path: string, arms: readonly PortableBuildArm[], value: Primary, built: (arm: PortableBuildArm) => Consequence, otherwise: Consequence): Statement[] | undefined => {
		const builds = rowOf(path)?.builds;
		const scalars = builds === undefined ? [] : arms.filter((arm) => arm.scalar !== undefined && builds[arm.scalar] === arm.kind);
		if (scalars.length === 0) return undefined;
		const armFor = (...wanted: readonly Scalar[]): PortableBuildArm => wanted.map((scalar) => scalars.find((arm) => arm.scalar === scalar)).find((arm) => arm !== undefined) ?? scalars[0]!;
		const given = dot(value, '$value');
		const safe = call(dot(id('Number'), 'isSafeInteger'), given);
		const needing = arms.flatMap((arm) => {
			const needed = neededBeside(arm);
			const flags = flagsBeside(arm);
			if (needed.length === 0 && flags.length === 0) return [];
			const taken = arm.scalar === 'integer' ? safe : typeIs(given, arm.scalar === 'float' ? 'number' : 'bigint');
			const byFlags = flags.length > 0 && arms.every((other) => other === arm || !flags.every((flag) => flagsBeside(other).includes(flag)));
			return [when(and([...flags.map((flag) => flagged(value, flag)), ...(byFlags ? [] : [taken]), ...needed.map((name) => binary(dot(value, name), '!==', id('undefined')))])!, built(arm))];
		});
		const [big, integer, float] = [armFor('bigint', 'integer'), armFor('integer'), armFor('float')];
		if (big === integer && integer === float) return [...needing, built(integer)];
		return [
			...needing,
			when(typeIs(given, 'bigint'), built(big)),
			when(typeIs(given, 'number'), integer === float ? built(integer) : block(when(safe, built(integer)), built(float))),
			otherwise
		];
	};

	const holderSlotsOf = (claimed: readonly PortableBuildArm[]): string =>
		[...new Set(Object.values(table.paths).flatMap((row) => row.arms.flatMap((holder) => holder.slots.filter((slot) => claimed.some((arm) => seatsFor(arm, slot.seats).length > 0)).map((slot) => slot.name))))]
			.sort()
			.join(' or ');
	const spelledTests = (arm: PortableBuildArm) => arm.when.filter((test): test is Extract<PortablePickTest, { readonly spelled: string }> => 'spelled' in test);
	const claimGuards = (path: string, taking: readonly PortableBuildArm[], value: Primary, structure: boolean, guarded: (message: string) => Consequence = (message) => raise(str(message))): Statement[] => {
		const textsOf = (arm: PortableBuildArm): string => JSON.stringify(spelledTests(arm));
		const taken = new Set(taking.map(textsOf));
		const elsewhere = Map.groupBy((rowOf(path)?.arms ?? []).filter((arm) => spelledTests(arm).length > 0 && !taken.has(textsOf(arm))), textsOf);
		return [...elsewhere.values()].map((arms) => {
			const spelled = spelledTests(arms[0]!);
			const named = spelled.map((test) => `${test.spelled} ${JSON.stringify(test.value)}`).join(' and ');
			return when(and(spelled.map((test) => testOf(test, path, arms[0]!, value, structure)!))!, guarded(`portable build: ${path}'s ${named} builds only in its holder's ${holderSlotsOf(arms)} slot`));
		});
	};
	const armChoice = (path: string, slot: PortableSlotRoute, value: Primary, built: (fit: Fitting) => Consequence | undefined, refused: () => Consequence, guarded?: () => Consequence, lastPick = lastPickOf): Statement[] => {
		const fitting = fittingOf(path, slot.seats);
		const guards = claimGuards(path, fitting.map(({ arm }) => arm), value, true, guarded);
		const scalar = scalarChoice(path, fitting.map(({ arm }) => arm), value, (arm) => built(fitting.find((fit) => fit.arm === arm)!) ?? refused(), refused());
		if (scalar !== undefined) return [...guards, ...scalar];
		const statements: Statement[] = [...guards];
		for (const [i, fit] of fitting.entries()) {
			const placed = built(fit);
			if (placed === undefined) return [...statements, refused()];
			const condition =
				i === fitting.length - 1
					? lastPick(path, fit.arm, value, true)
					: (pickOf(path, fit.arm, value, true) ?? fail(`${fitting.length} arms of ${path} fit ${slot.name}'s seats, and nothing picks arm ${fit.arm.kind} among them`));
			if (condition === undefined) return [...statements, placed];
			statements.push(when(condition, placed));
		}
		return [...statements, refused()];
	};

	const presenceOf = (arm: PortableBuildArm): readonly Presence[] => arm.when.filter((test): test is Presence => 'absent' in test);
	const excludes = (path: string, arm: PortableBuildArm, other: PortableBuildArm): boolean =>
		presenceOf(arm).some(({ absent }) => presenceOf(other).some((test) => neededOf(path, test).some((name) => absent.includes(name))));

	const caseOf = (owner: string, holder: PortableBuildArm, path: string, slot: PortableSlotRoute, skip: number, value: Primary, every: readonly PortableSeat[], shown: Expression = value): Statement[] => {
		if (fittingOf(path, slot.seats).length === 0) {
			if (fittingOf(path, every).length === 0) {
				const placing = (rowOf(owner)?.arms ?? []).filter((arm) => fittingOf(path, seatsNamed(arm, slot.name)).length > 0);
				const kinds = (rowOf(path)?.arms ?? []).map((arm) => arm.kind);
				const picked = holder.when.some((test) => 'kinds' in test && test.slot === slot.name && !kinds.some((kind) => test.kinds.includes(kind)));
				if (placing.length === 0) found.push([{ code: 'portable-emit-unplaced-path', path: owner, slot: slot.name, message: `${path} has no arm that fits ${slot.name}'s seats` }, scope]);
				else if (!picked && placing.some((arm) => !excludes(owner, holder, arm) && !excludes(owner, arm, holder)))
					found.push([
						{ code: 'portable-emit-unplaced-arm', path: owner, slot: slot.name, message: `${path} is a path the slot's type admits that arm ${holder.kind}'s seats don't place, though another arm of ${owner} does` },
						scope
					]);
			}
			return [unbuilt(`${owner}.${slot.name}`, shown)];
		}
		return armChoice(path, slot, value, (fit) => (fit.arm === mergingOf(holder)?.arm ? undefined : placedArm(path, slot, fit, skip, value)), () => unbuilt(`${owner}.${slot.name}`, shown));
	};

	const unfitting = (): Consequence => ret(id('undefined'));
	const choiceKinds = (path: string, slot: PortableSlotRoute, value: Primary): Statement[] => armChoice(path, slot, value, ({ arm }) => ret(num(arm.kind)), unfitting, unfitting, fittingOf(path, slot.seats).length < (rowOf(path)?.arms.length ?? 0) ? pickByKinds : lastPickOf);

	const routeOf = (arm: PortableBuildArm, part: string): PortableSlotRoute => arm.slots.find((route) => route.name === part)!;
	const namePartReader = (part: string): string => `${part}Of`;
	const namePartReaders = (): (readonly [string, Statement])[] => {
		if (nameParts === undefined) return [];
		const own = rowOf(nameParts.path)!.arms.find((arm) => arm.holders === undefined)!;
		return [nameParts.qualifier, nameParts.name].map((part) => {
			const held = dot(id('value'), routeOf(own, part).steps[0]!.key);
			return [namePartReader(part), constant(namePartReader(part), arrow('value', anyType, block(ret(ternary(typeIs(held, 'function'), call(held), held))), anyType))];
		});
	};
	const renamedName = (slot: PortableSlotRoute, skip: number, value: Expression, seated: ReadonlySet<number>, wrapped: (within: readonly PortableContainer[], held: Expression) => Expression): Statement[] => {
		if (nameParts === undefined) return [];
		const { path, qualifier, name, kinds: plain } = nameParts;
		const own = rowOf(path)!.arms.find((arm) => arm.holders === undefined)!;
		if (seated.has(own.kind)) return [];
		const takesPlain = (arm: PortableBuildArm): boolean => arm.slots.some((route) => route.name === qualifier && route.seats.some((seat) => seat.kinds.some((kind) => plain.includes(kind))));
		const [taking, ...others] = fittingOf(path, slot.seats).filter(({ arm }) => takesPlain(arm));
		const seat = taking?.seats.find((held) => fillsWithout(held, skip));
		const builder = taking === undefined || seat === undefined || others.length > 0 ? undefined : armName(path, taking.arm);
		if (builder === undefined) return [];
		const read = (part: string): Expression => call(id(uses(namePartReader(part))), value);
		const placed = (held: Expression, refusals: readonly Statement[] = []): Statement[] => {
			const placing = ret(wrapped((seat!.within ?? []).slice(skip), held));
			return [when(call(id(uses('seated')), value, t.array(num(own.kind))), refusals.length === 0 ? placing : block(...refusals, placing))];
		};
		if (taking!.arm.builder !== own.builder) {
			const built = call(id(builder), obj([qualifier, name].map((part) => [part, read(part)] as const)));
			return placed(call(id(uses('withSidesOf')), built, value));
		}
		const builderOf = (kind: number): string | undefined => rowOf(path)!.arms.find((arm) => arm.kind === kind)?.builder;
		const kindsOf = (arm: PortableBuildArm, part: string): readonly number[] => routeOf(arm, part).seats.flatMap(({ kinds }) => kinds);
		const unplaced = (part: string): readonly number[] => {
			const taken = kindsOf(taking!.arm, part);
			const builders = new Set(taken.flatMap((kind) => builderOf(kind) ?? []));
			return kindsOf(own, part).filter((kind) => !taken.includes(kind) && !builders.has(builderOf(kind) ?? ''));
		};
		return placed(
			value,
			[qualifier, name].flatMap((part) => {
				const kinds = unplaced(part);
				return kinds.length === 0 ? [] : [when(call(id(uses('seated')), read(part), t.array(...kinds.map(num))), ret(call(id(uses('unseated')), str(`${path}.${part}`), read(part))))];
			})
		);
	};

	const placedByKind = (owner: string, slot: PortableSlotRoute, skip: number, value: Expression, refused = (): Statement => ret(call(id(uses('unseated')), str(`${owner}.${slot.name}`), value))): Statement[] => {
		const groups = new Map<string, { readonly within: readonly PortableContainer[]; readonly kinds: Set<number> }>();
		const seated = new Set<number>();
		for (const seat of seatsOfBuilt(slot.seats)) {
			if (!fillsWithout(seat, skip)) continue;
			const within = (seat.within ?? []).slice(skip);
			const key = JSON.stringify(within);
			const group = groups.get(key) ?? groups.set(key, { within, kinds: new Set() }).get(key)!;
			for (const kind of seat.kinds)
				if (!seated.has(kind)) {
					seated.add(kind);
					group.kinds.add(kind);
				}
		}
		const placed = [...groups.values()].filter(({ kinds }) => kinds.size > 0);
		const flat = slot.seats.some((seat) => seat.within?.[0]?.flatten === true);
		const wrapped = (within: readonly PortableContainer[], held: Expression = value): Expression => (flat && within.length === 0 ? obj([[originOf(slot).steps.at(-1)!.key, held]]) : wrapOne(within, held));
		return [
			...placed.map(({ within, kinds }) => when(call(id(uses('seated')), value, t.array(...[...kinds].sort((a, b) => a - b).map(num))), ret(wrapped(within)))),
			...renamedName(slot, skip, value, seated, wrapped),
			refused()
		];
	};

	type Scalar = keyof NonNullable<PortableSlotRoute['takers']>;
	const BOOLEANS = ['true', 'false'] as const;
	const takesNumbers = (slot: PortableSlotRoute): boolean => (['integer', 'float', 'bigint'] as const).some((scalar) => slot.takers?.[scalar] !== undefined);
	const takerFit = (slot: PortableSlotRoute, scalar: Scalar): { readonly path: string; readonly fit: Fitting } | undefined => {
		const path = slot.takers?.[scalar];
		if (path === undefined) return undefined;
		const takes =
			scalar === 'true' || scalar === 'false'
				? (arm: PortableBuildArm) => arm.literal?.value === (scalar === 'true')
				: (arm: PortableBuildArm) => arm.kind === rowOf(path)?.builds?.[scalar] && arm.scalar === scalar;
		const fit = fittingOf(path, slot.seats).find(({ arm }) => takes(arm));
		return fit === undefined ? undefined : { path, fit };
	};

	const numberCases = (slot: PortableSlotRoute, value: Expression, admitted: readonly string[], taken: (scalar: Scalar) => Consequence, plain: { readonly bigint: () => Statement; readonly number: () => readonly Statement[] }, at?: string): Statement[] => {
		const takers = slot.takers ?? {};
		if (!takesNumbers(slot)) return at !== undefined ? [] : [...(admitted.includes('bigint') ? [when(typeIs(value, 'bigint'), block(plain.bigint()))] : []), when(typeIs(value, 'number'), block(...plain.number()))];
		const [integer, float] = [takerFit(slot, 'integer'), takerFit(slot, 'float')];
		const numbers = integer !== undefined && integer.fit.arm === float?.fit.arm ? [taken('integer')] : [when(call(dot(id('Number'), 'isSafeInteger'), value), block(taken('integer'))), taken('float')];
		const bigints = at === undefined ? takers.bigint !== undefined || admitted.includes('bigint') : takers.bigint === at;
		const numbered = at === undefined ? takers.integer !== undefined || takers.float !== undefined || admitted.includes('number') : takers.integer === at || takers.float === at;
		return [...(bigints ? [when(typeIs(value, 'bigint'), block(taken('bigint')))] : []), ...(numbered ? [when(typeIs(value, 'number'), block(...numbers))] : [])];
	};

	const booleanCases = (slot: PortableSlotRoute, value: Expression, admitted: readonly string[], taken: (scalar: Scalar) => Consequence, refused: () => Consequence, at?: string): Statement[] => {
		const values = BOOLEANS.filter((scalar) => slot.takers?.[scalar] !== undefined && (at === undefined || slot.takers?.[scalar] === at));
		const untaken = at === undefined && BOOLEANS.some((scalar) => admitted.includes(scalar) && slot.takers?.[scalar] === undefined);
		if (values.length === 0 && !untaken) return [];
		return [when(typeIs(value, 'boolean'), block(...values.map((scalar) => when(binary(value, '===', scalar === 'true' ? t.true : t.false), taken(scalar))), ...(untaken ? [refused()] : [])))];
	};

	const scalarCases = (slot: PortableSlotRoute, value: Expression, admitted: readonly string[], taken: (scalar: Scalar) => Consequence, plain: Parameters<typeof numberCases>[4], refused: () => Consequence, at?: string): Statement[] => [
		...numberCases(slot, value, admitted, taken, plain, at),
		...booleanCases(slot, value, admitted, taken, refused, at)
	];

	const scalarBranches = (owner: string, slot: PortableSlotRoute, skip: number, value: Expression, admitted: readonly string[], at?: string): Statement[] => {
		const refused = (scalar: string | Expression): Consequence => ret(call(id(uses('unnumbered')), str(`${owner}.${slot.name}`), typeof scalar === 'string' ? str(scalar) : scalar));
		const taken = (scalar: Scalar): Consequence => {
			const path = slot.takers?.[scalar];
			if (path === undefined) return refused(scalar);
			const by = takerFit(slot, scalar);
			return (by === undefined ? undefined : placedArm(path, slot, by.fit, skip, obj([['$path', str(path)], ['$value', value]]))) ?? unbuilt(`${owner}.${slot.name}`, obj([['$path', str(path)]]));
		};
		return scalarCases(slot, value, admitted, taken, { bigint: () => refused('bigint'), number: () => [refused(ternary(call(dot(id('Number'), 'isSafeInteger'), value), str('integer'), str('float')))] }, () => raise(str(`portable build: ${owner}.${slot.name} builds no boolean`)), at);
	};

	const slotFunctionStem = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute): string => {
		const at = [...new Set([...arm.slots.filter((route) => route.name === slot.name), ...ownedBy(arm.kind, slot.name)].map(routeKey))].indexOf(routeKey(slot));
		if (at < 0) return fail(`${slot.name} is no route of arm ${arm.kind}`);
		const arity = arities.get(slot);
		return `${armFunctionName(owner, arm)}_${slot.name}${at > 0 ? `$${at}` : ''}${arity === undefined ? '' : `$${arity}`}`;
	};

	const slotFunction = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute, skip: number, seats = slot.seats): string => {
		if (seats.some((seat) => seat.final === true) && seats.some((seat) => seat.many === true && seat.final !== true)) return fail(`${slot.name}, a list whose last position is its own, built by one function for every item`);
		const name = `${slotFunctionStem(owner, arm, slot)}${seats.some((seat) => seat.final === true) ? '$last' : skip === 0 ? '' : '$item'}`;
		const own = builtSlotsOf(arm).filter((route) => route.name === slot.name);
		const every = (own.length === 0 ? [originOf(slot)] : own).flatMap((route) => route.seats);
		return uses(slotFunctions.has(name) ? name : tracked(name, () => slotFunctionOf(name, owner, arm, readSeated(derived(slot, { seats })), skip, every)));
	};

	const textFunction = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute, builder: string): Primary => {
		const seats = slot.seats.filter((seat) => seat.within?.[0]?.builder === builder);
		if (shapeOf(builder) === 'text' || seats.length === 0) return builderRef(builder);
		const name = `${slotFunctionStem(owner, arm, slot)}$${identifierOf(builder)}`;
		if (!slotFunctions.has(name))
			tracked(name, () => {
				const held = derived(slot, { seats });
				const at = exactSlotOf(owner, arm, held);
				const placed = stringBranch(owner, arm, at.exact, held, 0, id('value'), at.texted) ?? fail(`${slot.name} seats no text in ${builder}`);
				slotFunctions.set(name, [constant(name, arrow('value', stringType, block(...placed)))]);
			});
		return id(uses(name));
	};

	const exactSlotOf = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute) => {
		const parted = partedOf(owner, slot.name);
		const exact = exactOf(owner, arm, slot.name) ?? fail(`${slot.name} has no exact set`);
		const held = () =>
			heldOf(
				owner,
				arm,
				slot.name,
				exact.paths.filter((path) => viewed.has(path) && !textKinds.has(path) && !parted.includes(path))
			);
		const { drops, holds } = held();
		const structures = [...holds.keys()];
		const pathsOf = (takers: readonly (readonly [string, string | undefined])[]): string[] => [...new Set(takers.flatMap(([, path]) => path ?? []))].filter((path) => !structures.includes(path)).sort();
		const valued = [slot, ...(rowOf(owner)?.arms ?? []).flatMap((other) => other.slots.filter((route) => route.name === slot.name))].flatMap((route) => Object.entries(route.takers ?? {}));
		const free = exact.string || exact.paths.some(textTyped);
		return {
			owner,
			name: slot.name,
			exact,
			parted,
			structures,
			decided: input.decided[owner]?.[slot.name],
			tails: input.tails?.[owner]?.[slot.name] ?? {},
			takerPaths: pathsOf(Object.entries(slot.takers ?? {})),
			valued,
			valuedPaths: pathsOf(valued),
			free,
			texted: free || exact.texts.length > 0,
			drops,
			holds,
			narrows: () => parted.length > 0 || held().narrowed
		};
	};
	type ExactSlot = ReturnType<typeof exactSlotOf>;

	const writtenFirst = (functions: Functions, name: string, write: () => void): string => {
		if (functions.has(name)) return uses(name);
		throw failed.get(name) ?? new NamesUnwritten({ functions, name, write });
	};

	const keptCases = (name: string, build: () => SwitchCases): SwitchCases => {
		const written = writtenCases.get(name) ?? tracked(name, build);
		writtenCases.set(name, written);
		uses(name);
		return written;
	};

	const structureCases = (name: string, { structures, decided, tails, takerPaths }: ExactSlot, value: Primary, placed: (path: string) => Statement[], taken: (path: string) => Statement[], otherwise: () => Consequence, nothing: () => Statement): Statement[] => {
		if (structures.length === 0 && takerPaths.length === 0) return [nothing()];
		const tailCase = (path: string) => (tails[path] ?? []).map((tail) => t.switchCase({ labels: str(tail), statements: [] }));
		const cases = [
			...structures.flatMap((path) => keptCases(`${name} ${path}`, () => [...(path === decided ? [t.switchCase({ labels: id('undefined'), statements: [when(call(dot(id('Array'), 'isArray'), value), otherwise())] })] : []), ...tailCase(path), t.switchCase({ labels: str(path), statements: placed(path) })])),
			...takerPaths.flatMap((path) => [...tailCase(path), t.switchCase({ labels: str(path), statements: taken(path) })])
		];
		return [t.switchStatement({ value: paren(dot(value, '$path')), body: t.switchBody(...cases, t.switchDefault({ statements: [otherwise()] })) })];
	};

	const recordItemType = (name: string, { owner, name: slotName, exact, parted, drops, holds, decided, tails, valued, valuedPaths, free }: ExactSlot, texts: boolean): void => {
		const placed = exact.paths.filter((path) => viewed.has(path) && !drops.includes(path));
		const takesNoText = (path: string): boolean => exact.structured === true && path !== exact.textPath && textInputs.has(path);
		const mapSlotType = (member: 'narrowings' | 'wrappers'): TypeNode =>
			t.lookupType({ objectType: t.lookupType({ objectType: t.lookupType({ objectType: input.map, indexType: t.literalType(str(member)) }), indexType: t.literalType(str(owner)) }), indexType: t.literalType(str(slotName)) });
		const ownNodes = (path: string): TypeNode => t.lookupType({ objectType: mapSlotType('narrowings'), indexType: t.literalType(str(path)) });
		const scalarType = (scalar: string): TypeNode => (scalar === 'true' ? t.literalType(t.true) : scalar === 'false' ? t.literalType(t.false) : scalar === 'integer' || scalar === 'float' || scalar === 'number' ? numberType : scalar);
		const valueOf = (path: string): TypeNode => union([...new Set(valued.flatMap(([scalar, taker]) => (taker === path ? [scalar === 'integer' || scalar === 'float' ? 'number' : scalar] : [])))].map(scalarType));
		const shared: TypeNode[] = [
			...(exact.string || (texts && !free && exact.texts.length === 0) ? ([stringType] satisfies TypeNode[]) : []),
			...(exact.holes === true ? [t.literalType(t.null)] : []),
			...parted.map((held) => objectTypeOf([['$path', t.literalType(str(held))], ['$value', stringType]])),
			...exact.texts.map((literal) => t.literalType(str(literal))),
			...exact.paths.filter((path) => textTyped(path) && !takesNoText(path)).map((path) => typeRef(uses('Text'), input.map, t.literalType(str(path)))),
			...exact.scalars.map(scalarType),
			...placed.flatMap((path) => {
				const keys = holds.get(path);
				const tail = keys === undefined ? undefined : tails[path];
				const arms = exact.arms?.[path];
				return [
					...(keys === undefined ? [] : [narrowedInput(path === decided ? pathInputType(path, [], arms) : pathType(path, arms, takesNoText(path)), keys, path)]),
					...(keys === undefined || tail === undefined ? [] : [narrowedInput(tailInputType(path, tail, arms), keys, path)]),
					...(exact.narrowed.includes(path) || parted.includes(path) ? [] : [nodesType(path)])
				];
			}),
			...valuedPaths.flatMap((path) =>
				[path, ...(tails[path] ?? [])].map((spelling) =>
					objectTypeOf([
						['$path', t.literalType(str(spelling))],
						['$value', valueOf(path)],
						...[...new Set((rowOf(path)?.arms ?? []).flatMap((arm) => [...neededBeside(arm), ...(flagsBeside(arm).length === 0 ? [] : ['$modifiers'])]))].map((name) => [name, undefinedType, true] as const)
					])
				)
			),
			...exact.unmapped.map((unmapped) => typeRef(uses('Unmapped'), t.literalType(str(unmapped))))
		];
		itemTypes.set(name, { shared, own: [...placed.filter((path) => exact.narrowed.includes(path)).map(ownNodes), ...(exact.wrapped === true ? [mapSlotType('wrappers')] : [])] });
	};

	const slotFunctionOf = (name: string, owner: string, arm: PortableBuildArm, slot: PortableSlotRoute, skip: number, every: readonly PortableSeat[]): string => {
		for (const seat of slot.seats) checkSeat(seat);
		const value = id('value');
		const counted = slot.seats.find((seat) => seat.count === true);
		if (counted !== undefined) {
			itemTypes.set(name, { shared: [numberType], own: [] });
			slotFunctions.set(name, [constant(name, arrow('value', slotItemType(owner, arm, { name: slot.name, narrows: () => false }, name), block(when(typeIs(value, 'number'), ret(wrapOne(counted.within, value))), unbuilt(`${owner}.${slot.name}`, value))))]);
			return name;
		}
		const at = exactSlotOf(owner, arm, slot);
		const statements: Statement[] = [];
		if (takesHoles(slot) && (slot.multiple || skip > 0 || (slot.list === true && slot.seats.length === 1))) statements.push(when(binary(value, '===', t.null), ret(t.null)));
		const part = partOf(slot);
		const text = stringBranch(owner, arm, at.exact, slot, skip, part === undefined ? value : dot(value, '$value'), at.texted);
		if (part === undefined) statements.push(when(typeIs(value, 'string'), block(...(text ?? [untexted(`${owner}.${slot.name}`, value)]))));
		else {
			const uncommented = carriesComments ? [t.expressionStatement(call(id(uses('commentedBuild')), dot(value, '$value'), value, id(uses('commentNodes')), id('isStructure'), str(part)))] : [];
			statements.push(when(typeIs(value, 'string'), untexted(`${owner}.${slot.name}`, value)), when(partIs(value, part), block(...uncommented, ...(text ?? [untexted(`${owner}.${slot.name}`, dot(value, '$value'))]))));
		}
		for (const held of at.parted) if (held !== part) statements.push(when(partIs(value, held), unbuilt(`${owner}.${slot.name}`, value)));
		statements.push(...scalarBranches(owner, slot, skip, value, at.exact.scalars));
		const refused = () => unbuilt(`${owner}.${slot.name}`, value);
		const again = `${name}$again`;
		statements.push(when(call(id(uses('isNode')), value), block(...placedByKind(owner, slot, skip, value))), when(isNoStructure(value), refused()));
		const reseats = carriesComments && !owner.startsWith('comment.') && at.structures.length + at.takerPaths.length > 0 && slot.seats.some((seat) => seat.within?.[skip]?.terminated === true);
		if (reseats) {
			statements.push(when(call(id(uses('standsBeside')), value), ret(call(id(uses('commentedAround')), value, id(again), id(uses('commentNodes')), id('isStructure')))));
		}
		statements.push(
			...structureCases(
				name,
				at,
				value,
				(path) => caseOf(owner, arm, path, slot, skip, value, every),
				(path) => [...scalarBranches(owner, slot, skip, dot(value, '$value'), at.exact.scalars, path), refused()],
				refused,
				() => t.throwStatement(t.newExpression({ callee: 'Error', arguments: t.arguments(str(`${owner}.${slot.name} takes no structure`)) }))
			)
		);
		recordItemType(name, at, text !== undefined);
		const forwarded = reseats
			? [t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: again, type: t.typeAnnotation(uses('SeatAgain')), value: untyped(['value'], call(id(name), id('value'))) })] })]
			: [];
		slotFunctions.set(name, [constant(name, arrow('value', slotItemType(owner, arm, at, name), block(...statements))), ...forwarded]);
		return name;
	};

	const onlyItemName = (route: PortableSlotRoute): string => `${route.name}$only`;

	const onlyItemFunction = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute): string => {
		const name = `${slotFunctionStem(owner, arm, slot)}$only`;
		return uses(slotFunctions.has(name) ? name : tracked(name, () => onlyItemFunctionOf(name, owner, arm, slot)));
	};

	const onlyItemFunctionOf = (name: string, owner: string, arm: PortableBuildArm, route: PortableSlotRoute): string => {
		const slot = readSeated(route);
		for (const seat of slot.seats) checkSeat(seat);
		const [value, item] = [id('value'), id('item')];
		const first = t.subscriptExpression({ object: value, index: num(0) });
		const single = when(or([not(call(id(uses('listed')), value)), binary(dot(value, 'length'), '!==', num(1))])!, unfitting());
		const given = t.lookupType({ objectType: armParamType(owner, arm), indexType: t.literalType(str(route.name)) });
		if (arm.owners === undefined) {
			slotFunctions.set(name, [constant(name, arrow('value', given, block(single, constant('item', first), when(binary(item, '===', id('undefined')), unfitting()), ret(call(id(slotFunction(owner, arm, slot, 0)), item)))))]);
			return name;
		}
		const at = exactSlotOf(owner, arm, slot);
		const fitting = { ...at, structures: at.structures.filter((path) => fittingOf(path, slot.seats).length > 0), takerPaths: [] };
		const shared = listItemOf(owner, arm, route.name);
		const statements: Statement[] = [
			single,
			t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'item', type: t.typeAnnotation(union([slotItemType(owner, arm, at, shared ?? name), undefinedType])), value: first })] }),
			...tokensOf(textSeatsOf(slot, 0)).map(([text, kind]) => when(binary(item, '===', str(text)), ret(wrapOne(slot.seats.find((seat) => seat.kinds.includes(kind))?.within ?? [], num(kind))))),
			when(isNoStructure(item), unfitting()),
			when(call(id(uses('isNode')), item), block(...placedByKind(owner, slot, 0, item, unfitting))),
			...structureCases(
				name,
				fitting,
				item,
				(path) => armChoice(path, slot, item, (fit) => placedArm(path, slot, fit, 0, item) ?? unbuilt(`${owner}.${slot.name}`, item), unfitting, unfitting),
				() => [unfitting()],
				unfitting,
				unfitting
			)
		];
		if (shared === undefined) recordItemType(name, at, placesText(textSeatsOf(slot, 0), at.texted));
		slotFunctions.set(name, [constant(name, arrow('value', given, block(...statements)))]);
		return name;
	};

	const kindFunction = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute): string => {
		const name = `${slotFunctionStem(owner, arm, slot)}$kind`;
		return writtenFirst(slotFunctions, name, () => tracked(name, () => kindFunctionOf(name, owner, arm, readSeated(slot))));
	};

	const kindFunctionOf = (name: string, owner: string, arm: PortableBuildArm, slot: PortableSlotRoute): string => {
		const at = exactSlotOf(owner, arm, slot);
		const value = id('value');
		const statements: Statement[] = [];
		const seats = textSeatsOf(slot, 0);
		const texts = placesText(seats, at.texted);
		if (texts) {
			const leaves = leafChoices(seats, value).map(({ seat, condition }) => {
				const kind = ret(dot(call(builderRef(seat.leaf!), value), '$type'));
				return condition === undefined ? kind : when(condition, kind);
			});
			const text = leaves.length === 0 ? [unfitting()] : leaves;
			const tokens = tokensOf(seats);
			statements.push(
				when(
					typeIs(value, 'string'),
					block(
						...(tokens.length === 0
							? text
							: [t.switchStatement({ value: paren(value), body: t.switchBody(...tokens.map(([token, kind]) => t.switchCase({ labels: str(token), statements: [ret(num(kind))] })), t.switchDefault({ statements: text })) })])
					)
				)
			);
		}
		const scalarKinds = (given: Expression, path?: string): Statement[] => {
			const taken = (scalar: Scalar): Consequence => {
				const kind = takerFit(slot, scalar)?.fit.arm.kind;
				return kind === undefined ? unfitting() : ret(num(kind));
			};
			return scalarCases(slot, given, at.exact.scalars, taken, { bigint: unfitting, number: () => [unfitting()] }, unfitting, path);
		};
		statements.push(...scalarKinds(value));
		if (at.exact.paths.length === 0 && at.exact.wrapped !== true && at.exact.unmapped.length === 0) statements.push(unfitting());
		else {
			statements.push(when(call(id(uses('isNode')), value), ret(dot(value, '$type'))), when(isNoStructure(value), unfitting()));
			const fitting = { ...at, structures: at.structures.filter((path) => fittingOf(path, slot.seats).length > 0) };
			statements.push(...structureCases(name, fitting, value, (path) => choiceKinds(path, slot, value), (path) => [...scalarKinds(dot(value, '$value'), path), unfitting()], unfitting, unfitting));
		}
		recordItemType(name, at, texts);
		slotFunctions.set(name, [constant(name, arrow('value', slotItemType(owner, arm, at, name), block(...statements), union([numberType, undefinedType])))]);
		return name;
	};

	const isListed = (slot: PortableSlotRoute): boolean => slot.multiple || slot.list === true;
	const eitherArity = (slot: PortableSlotRoute): boolean => slot.list !== true && slot.seats.some((seat) => seat.many === true && !(slot.list === false && (seat.within ?? []).length === 0));
	const takesList = (slot: PortableSlotRoute): boolean => isListed(slot) || eitherArity(slot);
	const neverEmpty = (slot: PortableSlotRoute): boolean => slot.minimum !== undefined;
	const takesEmpty = (arm: PortableBuildArm, name: string): boolean =>
		(arm.owners ?? [arm.slots.map((_, i) => i)]).some((owner) => {
			const routes = owner.map((i) => arm.slots[i]!).filter((route) => route.name === name);
			return routes.length > 0 && routes.every((route) => takesList(route) && !neverEmpty(route));
		});
	const mixedArity = (arm: PortableBuildArm, slot: PortableSlotRoute): boolean => isListed(slot) && (arities.get(slot) === 'list' || (!givens.has(slot) && arm.slots.some((other) => other.name === slot.name && !isListed(other))));
	const itemsOf = (arm: PortableBuildArm, slot: PortableSlotRoute, given: Primary): Primary => (mixedArity(arm, slot) ? paren(ternary(call(id(uses('listed')), given), given, t.array())) : listOf(given));
	const pathOfArm = new Map(Object.entries(table.paths).flatMap(([path, row]) => row.arms.map((arm) => [arm, path] as const)));
	const takesListOfOne = (arm: PortableBuildArm, slot: PortableSlotRoute): boolean =>
		input.slots[pathOfArm.get(sourceOf(arm)) ?? '']?.[slot.name]?.lists === true && arm.slots.every((other) => other.name !== slot.name || !takesList(other));
	const absent = (arm: PortableBuildArm, slot: PortableSlotRoute, value: Primary): Operand => {
		const given = dot(value, slot.name);
		const unstated = binary(given, '===', id('undefined'));
		if (takesListOfOne(arm, slot)) return paren(binary(unstated, '||', paren(and([call(id(uses('listed')), given), binary(dot(given, 'length'), '<', num(1))])!)));
		if (!isListed(slot) || slot.emptyContainer === true) return unstated;
		return mixedArity(arm, slot) ? paren(binary(unstated, '||', paren(and([call(id(uses('listed')), given), binary(dot(given, 'length'), '===', num(0))])!))) : binary(dot(listOf(given), 'length'), '===', num(0));
	};

	const listSeatOf = (slot: PortableSlotRoute): PortableSeat | undefined => slot.seats.find((candidate) => candidate.many === true);

	const listItemFunctions = (owner: string, arm: PortableBuildArm, slot: PortableSlotRoute, seat: PortableSeat): { readonly item: string; readonly last?: string } => {
		const seats = extending(slot.seats, seat);
		const at = (held: readonly PortableSeat[]): string => slotFunction(owner, arm, slot, (seat.within ?? []).length, held);
		const final = seats.filter((held) => held.final === true);
		return final.length === 0 ? { item: at(seats) } : { item: at(seats.filter((held) => held.final !== true)), last: at(final) };
	};

	const listItemOf = (owner: string, arm: PortableBuildArm, name: string): string | undefined => {
		for (const route of arm.slots) {
			if (route.name !== name) continue;
			const slot = readSeated(route);
			const seat = listSeatOf(slot);
			if (slot.multiple) return slotFunction(owner, arm, slot, 0);
			if (seat !== undefined) return listItemFunctions(owner, arm, slot, seat).item;
		}
		return undefined;
	};

	const holdsRest = (route: PortableSlotRoute): boolean => route.steps.at(-1)?.anchor === 'rest';

	const listedPart = (steps: readonly PortableSlotStep[], where: Expression, name: string, items: Primary, taken: Primary, filled: (items: Expression) => Expression, item: string, last?: string): Part<Expression, Operand> => {
		const leaves = steps.length > 1 && leavesOut(steps);
		if (!leaves && last === undefined) return { items: [{ spread: filled(call(dot(taken, 'map'), id(item))) }] };
		const { empty, items: apart } = split(where, name, items, item, last);
		return { items: apart, presence: { absent: empty }, ...(leaves ? {} : { missing: call(id(uses('missing')), where) }) };
	};

	const soleItem = (owner: string, slot: PortableSlotRoute, inner: readonly PortableSeat[], items: Primary, name: string): { readonly stated: Operand; readonly item: Expression; readonly empty: Operand; readonly outside: readonly PortableSeat[] } | undefined => {
		const lists = inner.filter(takesValue);
		const outside = slot.seats.filter((seat) => seat.many !== true && !inner.includes(seat) && takesValue(seat));
		const inLists = new Set(seatsOfBuilt(lists).flatMap((seat) => seat.kinds));
		const kinds = [...new Set(seatsOfBuilt(outside).flatMap((seat) => seat.kinds))].filter((kind) => !inLists.has(kind)).sort((a, b) => a - b);
		const listPaths = new Set(seatedPaths(lists));
		const paths = seatedPaths(outside).filter((at) => !listPaths.has(at));
		const listTokens = new Set(tokensOf(lists).map(([text]) => text));
		const tokens = lists.some((seat) => seat.leaf !== undefined || seat.text === true) ? [] : tokensOf(outside).map(([text]) => text).filter((text) => !listTokens.has(text));
		if (outside.some((seat) => (seat.leaf !== undefined || seat.text === true)) && !lists.some((seat) => seat.leaf !== undefined || seat.text === true)) return fail(`${slot.name} seats a text outside its list container`);
		if (kinds.length === 0 && paths.length === 0 && tokens.length === 0) return undefined;
		const { empty } = split(str(`${owner}.${slot.name}`), name, items, '', undefined);
		const first = id(`${name}$first`);
		const tails = input.tails?.[owner]?.[slot.name] ?? {};
		const decided = input.decided[owner]?.[slot.name];
		const spellings = [...paths, ...paths.flatMap((at) => tails[at] ?? [])];
		const sits = call(id(uses('sitsIn')), first, t.array(...spellings.map(str), ...(decided !== undefined && paths.includes(decided) ? [id('undefined')] : [])), t.array(...tokens.map(str), ...kinds.map(num)));
		return { stated: and([not(paren(empty)), binary(dot(id(`${name}$rest`), 'length'), '===', num(0)), sits])!, item: first, empty, outside };
	};

	const routed = (owner: string, arm: PortableBuildArm, route: PortableSlotRoute, value: Primary, stated = false, taker?: PortableSlotRoute, lead?: Expression): Routed => {
		const { route: held, flat } = entered(readSeated(route));
		const { steps, part } = routedIn(owner, arm, held, value, stated, taker, lead);
		if (flat === true && !('value' in part)) return fail(`${route.name} is a list whose items lie flat in their holder`);
		return { steps, part: { ...part, ...(flat === true ? { flat } : {}), slot: route.name, ...(route.requires === undefined ? {} : { needs: route.requires }), ...orderOf(route.steps) } };
	};

	const routedIn = (owner: string, arm: PortableBuildArm, route: PortableSlotRoute, value: Primary, stated: boolean, taker: PortableSlotRoute | undefined, lead: Expression | undefined): Routed => {
		if (route.steps.at(-1)!.many === true) return fail(`${route.name}'s step at ${route.steps.at(-1)!.key} is not a plain slot`);
		const slot = route;
		const { steps } = slot;
		const [before, last] = [steps.slice(0, -1), steps.at(-1)!];
		const given = givens.get(route)?.value ?? dot(value, slot.name);
		const listName = givenNameOf(route);
		const where = str(`${owner}.${slot.name}`);
		const unstated = takesListOfOne(arm, route) ? absent(arm, route, value) : binary(given, '===', id('undefined'));
		const isList = () => call(id(uses('listed')), given);
		const missing = () => call(id(uses('missing')), where);
		const fromList = (item: string) => (input.slots[owner]?.[slot.name]?.lists === true ? call(id(item), call(id(uses('onlyOf')), where, given)) : call(id(uses('unlisted')), where));
		if (factsIn(arm, slot.name).length > 0 && (!slot.multiple || steps.length > 1 || lead !== undefined || taker !== undefined || route.emptyContainer === true)) return fail(`${slot.name} is spelled with facts, but is no plain list of arm ${arm.kind}`);
		const filled = (items: Expression): Expression => filledOf(owner, route, withFacts(owner, arm, slot, value, items));
		const placed = (leaves: boolean): Part<Expression, Operand> => {
			const built = call(id(slotFunction(owner, arm, slot, 0)), given);
			const value = slot.list === false || eitherArity(slot) || slot.list === true ? built : ternary(isList(), fromList(slotFunction(owner, arm, slot, 0)), built);
			const text = placesText(textSeatsOf(slot, 0), exactSlotOf(owner, arm, slot).texted) && { given: typeIs(given, 'string'), through: (builder: string) => call(textFunction(owner, arm, slot, builder), given) };
			if (stated) return { value, text };
			if (leaves) return { value, text, presence: { absent: unstated } };
			return input.slots[owner]?.[slot.name]?.optional === true ? { value, text, presence: { absent: unstated }, missing: missing() } : { value, text };
		};
		if (lead !== undefined) {
			const item = slotFunction(owner, arm, slot, 0);
			if (slot.seats.some((seat) => seat.final === true)) return fail(`${slot.name}, a list whose last position is its own, after a first item the arm states`);
			if (slot.list ?? slot.multiple) return { steps, part: { items: [lead, { spread: filled(call(dot(listOf(given), 'map'), id(item))) }] } };
			return { steps, part: { items: [lead, ternary(unstated, missing(), ternary(isList(), fromList(item), call(id(item), given)))] } };
		}
		if (holdsRest(route)) return fail(`${route.name} holds the items after a first one that the arm does not state`);
		if (buildsOnlyItem(route)) {
			const only = givens.has(route) ? call(id(uses('onlyOf')), where, given) : id(onlyItemName(route));
			const flagged = route.seats.some((seat) => seat.presence === true);
			const leftOut = leavesOut(steps) && (steps.length > 1 || (givens.has(route) && !flagged));
			const absent = givens.has(route) ? binary(length(given), '===', num(0)) : binary(only, '===', id('undefined'));
			const built = flagged ? binary(only, '!==', id('undefined')) : givens.has(route) ? call(id(slotFunction(owner, arm, slot, 0)), only) : only;
			return { steps, part: { value: built, ...(leftOut ? { presence: { absent } } : {}) } };
		}
		if (slot.multiple && taker === undefined && route.emptyContainer !== true) return { steps, part: listedPart(steps, where, listName, itemsOf(arm, route, given), itemsOf(arm, route, given), filled, slotFunction(owner, arm, slot, 0)) };
		const either = eitherArity(slot);
		if (slot.list !== true && !either) {
			const part = placed(leavesOut(steps));
			if (last.order === undefined || !('value' in part)) return { steps, part };
			const { value: item, text: _text, missing: otherwise, ...rest } = part;
			return { steps, part: otherwise === undefined ? { ...rest, items: [item] } : { items: [paren(ternary(unstated, otherwise, item))] } };
		}
		const seat = slot.multiple ? undefined : listSeatOf(slot);
		if (!slot.multiple && seat === undefined) return fail(`${slot.name} is a list with no list container seat`);
		const inner = new Set(seat === undefined ? slot.seats : extending(slot.seats, seat));
		const sole = slot.multiple ? undefined : soleItem(owner, slot, [...inner], either ? paren(ternary(isList(), given, t.array())) : itemsOf(arm, route, given), listName);
		const { item, last: final } = seat === undefined ? { item: slotFunction(owner, arm, slot, 0), last: undefined } : listItemFunctions(owner, arm, slot, seat);
		const emptied = leftOutWhenEmpty(route);
		if (final !== undefined && ((route.emptyContainer === true && emptied === undefined) || taker !== undefined)) return fail(`${slot.name}, a list whose last position is its own, ${taker === undefined ? 'with an empty container' : 'opened by another slot'}`);
		const listSteps = (from: readonly PortableSlotStep[]): readonly PortableSlotStep[] => [
			...from,
			...containerSteps((seat?.within ?? []).map((container) => (route.emptyContainer === true ? { ...container, optional: undefined } : container)), last)
		];
		const list = (from: readonly PortableSlotStep[]): Routed => {
			const all = listSteps(from);
			if (route.emptyContainer !== true) return { steps: all, part: listedPart(all, where, listName, either ? paren(ternary(isList(), given, t.array())) : itemsOf(arm, route, given), either ? given : itemsOf(arm, route, given), filled, item, final) };
			if (emptied !== undefined) {
				const [kept, left] = [all.slice(0, emptied + 1), all.slice(emptied)];
				const { empty, items } = split(where, listName, itemsOf(arm, route, given), item, final);
				const { optional: _optional, ...entered } = left[0]!;
				return { steps: kept, part: { value: ternary(empty, id('undefined'), alone({ steps: [entered, ...left.slice(1)], part: { items } })), presence: { absent: unstated }, ...(leavesOut(kept) ? {} : { missing: missing() }) } };
			}
			return { steps: all, part: { items: [{ spread: call(dot(either ? given : itemsOf(arm, route, given), 'map'), id(item)) }], presence: { absent: unstated }, ...(leavesOut(all) ? {} : { missing: missing() }) } };
		};
		if (taker !== undefined) {
			const first = call(id(slotFunction(owner, arm, readSeated(taker), 0)), dot(value, taker.name));
			const [{ many: _many, optional: _optional, ...entered }, ...deeper] = taker.steps.slice(steps.length - 1) as [PortableSlotStep, ...PortableSlotStep[]];
			const opening = alone({ steps: [entered, ...deeper], part: { value: first } });
			const opened = alone({ steps: listSteps(before), part: { items: [opening, { spread: call(dot(listOf(given), 'map'), id(item)) }] } });
			const { steps: all, part } = list(before);
			const written = ternary(binary(dot(value, taker.name), '===', id('undefined')), alone({ steps: all, part }), opened);
			return { steps: [steps[0]!], part: { value: either ? ternary(isList(), written, alone({ steps, part: placed(leavesOut(steps)) })) : written } };
		}
		if (sole !== undefined) {
			const held = list([]);
			const leaves = leavesOut(steps);
			if (route.emptyContainer === true && !either) return fail(`${slot.name} takes one item alone beside a list whose empty container is kept`);
			const single = call(id(slotFunction(owner, arm, either ? slot : derived(slot, { seats: sole.outside }), 0)), sole.item);
			if (!either) return { steps, part: { value: ternary(sole.stated, single, alone(held, leaves)), ...(leaves ? { presence: { absent: sole.empty } } : {}) } };
			if (before.length > 0 && leavesOut(before)) return fail(`${slot.name} takes one value or a list below a holder that may be left out`);
			return { steps, part: { value: ternary(isList(), ternary(sole.stated, single, alone(held)), alone({ steps: [last], part: placed(leavesOut([last])) })) } };
		}
		if (!either) return list(before);
		if (before.length > 0 && leavesOut(before)) return fail(`${slot.name} takes one value or a list below a holder that may be left out`);
		return { steps, part: { value: ternary(isList(), alone(list([])), alone({ steps: [last], part: placed(leavesOut([last])) })) } };
	};

	const numberBody = (path: string, arm: PortableBuildArm, input: () => Built<B['identifier']>): Statement[] => {
		const callee = builderRef(arm.builder!);
		const numeric = arm.numeric;
		const parts = numeric === undefined || Array.isArray(numeric) ? undefined : numeric;
		const slots: readonly string[] = numeric === undefined ? [] : Array.isArray(numeric) ? numeric : Object.values(numeric);
		if (numeric !== undefined && slots.length === 0) return fail(`${path}'s number arm ${arm.kind} has no slots that spell its value`);
		const spelled = (slot: PortableSlotRoute): boolean => numeric === undefined || (slot.steps.length === 1 && slots.includes(slot.steps[0]!.key));
		const others = arm.slots.filter((slot) => !spelled(slot));
		const flags = Object.entries(arm.modifiers);
		const unwritten = flags.find(([, step]) => step.delimiter !== undefined || step.template !== undefined);
		if (unwritten !== undefined) return fail(`${path}'s number arm writes its flag ${unwritten[0]} in no slot`);
		const scalar = dot(input(), '$value');
		const bigint = arm.scalar === 'float' ? [when(typeIs(scalar, 'bigint'), ret(call(id(uses('unnumbered')), str(path), str('bigint'))))] : [];
		if (numeric === undefined || shapeOf(arm.builder!) !== 'config') {
			if (others.length > 0 || flags.length > 0 || arm.presets.length > 0) return fail(`${path}'s number arm takes slots, flags or presets beside its value`);
			if (arm.scalar !== 'integer') return [...bigint, ret(call(callee, scalar))];
			return [constant('value', scalar), ret(ternary(typeIs(id('value'), 'bigint'), call(callee, id('value')), call(callee, id('value'))))];
		}
		const spelling = (written: readonly (readonly [string, Expression])[]): Consequence => {
			const frame = treeOf(arm.builder);
			placeSlots(frame, path, arm, others, input);
			for (const [key, value] of written) place(frame, key, { value });
			for (const preset of arm.presets) applyPreset(frame, preset);
			for (const [flag, step] of flags) applyFlag(frame, step, flagged(input(), flag));
			return ret(writeFrame(frameCode, frame));
		};
		if (parts === undefined) return [...bigint, spelling([...slots.slice(0, -1).map((slot): [string, Expression] => [slot, str(arm.digits!.affix)]), [slots.at(-1)!, scalar]])];
		const options = new Set(table.options?.[arm.builder!] ?? []);
		if (others.some((slot) => options.has(slot.steps[0]?.key ?? slot.name))) return fail(`${path}'s number arm takes a slot through its builder's options`);
		const builtFrom = (absent: ReadonlySet<string>): Consequence => spelling(slots.map((slot) => [slot, absent.has(slot) ? id('undefined') : dot(id('parts'), slot)]));
		const branch = arm.scientific === true ? undefined : table.branches?.[arm.builder!];
		const needed = branch === undefined ? [] : branch.needed.filter((key) => slots.includes(key));
		return [
			...bigint,
			constant('parts', call(id(uses('decimalSpelling')), scalar, obj(Object.entries(parts).map(([part, slot]) => [part, str(slot)])), arm.scientific === true ? t.true : t.false)),
			when(binary(id('parts'), '===', id('undefined')), ret(call(id(uses('unspelled')), str(path), scalar))),
			...(needed.length === 0 ? [] : [when(or(needed.map((key) => binary(dot(id('parts'), key), '===', id('undefined'))))!, builtFrom(new Set([...branch!.keys, ...branch!.options])))]),
			builtFrom(new Set())
		];
	};

	interface Merging {
		readonly whole: PortableSlotRoute;
		readonly through: readonly PortableSlotRoute[];
		readonly step: PortableSlotStep;
		readonly path: string;
		readonly arm: PortableBuildArm;
	}

	const partlyFilledOf = (holder: PortableBuildArm): Merging | undefined => {
		if (holder.owners !== undefined) return undefined;
		for (const whole of holder.slots) {
			const [last, ...beyond] = whole.steps;
			if (last === undefined || beyond.length > 0 || last.builder !== undefined || isListed(whole)) continue;
			const through = holder.slots.filter((route) => route.steps.length > 1 && route.steps[0]!.key === last.key);
			const builder = through[0]?.steps[0]!.builder;
			if (builder === undefined || through.some(({ steps: [first] }) => first!.builder !== builder || first!.mounted !== undefined)) continue;
			const built = [...new Set(whole.seats.flatMap((seat) => seat.kinds))].flatMap((kind) => (armsByKind.get(kind) ?? []).filter(([, arm]) => arm.builder === builder && seatsFor(arm, whole.seats).length > 0));
			const [only] = built;
			if (only === undefined || built.length > 1) return fail(`${whole.name} gives ${builder} whole, which ${built.length} arms build, and ${through.map(({ name }) => name).join(' and ')} fills a part of it`);
			return { whole, through, step: { key: last.key, builder }, path: only[0], arm: only[1] };
		}
		return undefined;
	};

	const mergingOf = (holder: PortableBuildArm): Merging | undefined => {
		const mounted = mountedIn.get(holder.kind) ?? [];
		const [only] = mounted;
		if (only === undefined) return partlyFilledOf(holder);
		if (mounted.length > 1) return undefined;
		const { holder: _holder, ...mount } = only.arm.mounted!;
		const { key } = mount;
		const through = holder.slots.filter((route) => route.steps.length > 1 && route.steps[0]!.key === key);
		if (through.some((route) => route.steps[0]!.mounted === undefined || route.steps[0]!.builder !== only.arm.builder)) return undefined;
		const [whole, ...others] = holder.slots.filter((route) => route.steps.length === 1 && route.steps[0]!.key === key && !route.multiple && seatsFor(only.arm, route.seats).length > 0);
		if (whole === undefined || others.length > 0) return undefined;
		return { whole, through, step: { key, builder: only.arm.builder!, mounted: mount }, ...only };
	};

	const mergedBody = (path: string, arm: PortableBuildArm, { whole, through, step, path: inner, arm: mounted }: Merging, input: () => Built<B['identifier']>): Statement[] => {
		if (arm.owners !== undefined || arm.presets.length > 0 || Object.keys(arm.modifiers).length > 0) return fail(`arm ${arm.kind} merges into ${mounted.builder} beside other forms, presets or modifiers`);
		if (mounted.presets.length > 0 || Object.keys(mounted.modifiers).length > 0 || mounted.content !== undefined || mounted.scalar !== undefined || mounted.template !== undefined)
			return fail(`${inner}'s arm ${mounted.kind} takes more than its slots`);
		const own = arm.slots.filter((route) => route !== whole && !through.includes(route));
		const needing = own.find((route) => route.requires !== undefined);
		if (needing !== undefined) return fail(`${needing.name} requires other slots beside the form merged into ${mounted.builder}`);
		const name = `${whole.name}$given`;
		const given = (): Built<B['identifier']> => id(name);
		const merged = (): Statement[] => {
			const frame = treeOf(arm.builder);
			placeSlots(frame, path, arm, own, input);
			placeSlots(
				frame,
				inner,
				mounted,
				mounted.slots.map((route) => derived(route, { steps: [step, ...route.steps] })),
				given
			);
			placeSlots(frame, path, arm, through, input);
			const written = writeFrame(frameCode, frame);
			const commented = carriesComments && !path.startsWith('comment.') ? call(id(uses('commentedBuild')), written, given(), id(uses('commentNodes')), id('isStructure'), str(inner)) : written;
			return [...unheldGuards(inner, mounted, given()), ret(commented)];
		};
		const alone = and(through.map((route) => absent(arm, route, input())));
		const at = exactSlotOf(path, arm, whole);
		const spelled = [inner, ...(at.tails[inner] ?? [])].map((name) => binary(dot(given(), '$path'), '===', str(name)));
		const named = at.structures.length === 1 && at.decided === inner ? [] : [paren(or([...spelled, ...(at.decided === inner ? [binary(dot(given(), '$path'), '===', id('undefined'))] : [])])!)];
		return [
			constant(name, dot(input(), whole.name)),
			when(and([binary(t.unaryExpression({ operator: 'typeof', argument: given() }), '===', str('object')), not(call(id(uses('isNode')), given())), ...named])!, block(...merged())),
			...(alone === undefined ? [] : [when(not(paren(alone)), refusesForm(path, input()))]),
			ret(formBuilt(path, arm, arm.builder!, [whole, ...own], input))
		];
	};

	const presentOf = (path: string, arm: PortableBuildArm, name: string, value: Primary): Operand => {
		const routes = arm.slots.filter((route) => route.name === name);
		const flag = (rowOf(path)?.modifiers ?? []).includes(name) ? [flagged(value, name)] : [];
		const given = dot(value, name);
		const stated = binary(given, '!==', id('undefined'));
		const filled = routes.every((route) => route.minimum !== undefined) ? and([stated, not(paren(and([call(dot(id('Array'), 'isArray'), given), binary(dot(given, 'length'), '<', num(1))])!))])! : stated;
		return or([...(routes.length === 0 ? [] : [paren(filled)]), ...flag]) ?? t.false;
	};
	const besidesOf = (route: PortableSlotRoute): readonly (readonly string[])[] => (route.requires ?? []).filter((group) => !group.includes(route.name));
	const requiresMet = (path: string, arm: PortableBuildArm, route: PortableSlotRoute, value: Primary): Operand =>
		and(besidesOf(route).map((group) => paren(or(group.map((name) => presentOf(path, arm, name, value)))!)))!;
	const besideGuards = (path: string, arm: PortableBuildArm, value: Primary): Statement[] =>
		arm.slots.flatMap((route) =>
			besidesOf(route).length === 0
				? []
				: [when(and([not(paren(absent(arm, derived(route, { emptyContainer: undefined }), value))), not(paren(requiresMet(path, arm, route, value)))])!, raise(str(`portable build: ${path}: ${route.name} builds only beside ${besidesOf(route).map((group) => group.join(' or ')).join(' and ')}`)))]
		);
	const seatedPaths = (seats: readonly PortableSeat[]): readonly string[] => Object.keys(table.paths).filter((at) => fittingOf(at, seats).length > 0).sort();
	const seatsNameItems = (seats: readonly PortableSeat[]): boolean =>
		seats.every((seat) => seat.leaf === undefined && seat.text !== true && seat.texts === undefined && seat.pattern === undefined && seat.count !== true && seat.contents === undefined);
	const pickedTexts = (at: string, seats: readonly PortableSeat[]): readonly string[] | undefined => {
		const tests = fittingOf(at, seats).map(({ arm }) => arm.when.flatMap((test) => ('text' in test ? [test.text] : [])));
		return tests.length > 0 && tests.every((texts) => texts.length > 0) ? tests.flat() : undefined;
	};
	const seatedApart = (left: readonly PortableSeat[], right: readonly PortableSeat[], picked: (at: string) => boolean): boolean => {
		const kinds = new Set(left.flatMap((seat) => seat.kinds));
		const paths = new Set(seatedPaths(left));
		return !right.some((seat) => seat.kinds.some((kind) => kinds.has(kind))) && !seatedPaths(right).some((at) => paths.has(at) && !picked(at));
	};
	const sitsIn = (path: string, name: string, seats: readonly PortableSeat[], value: Primary, against: readonly PortableSeat[] = []): Operand => {
		const shared = new Set(seatedPaths(against));
		const all = seatedPaths(seats);
		const byText = all.filter((at) => shared.has(at) && pickedTexts(at, seats) !== undefined);
		const paths = all.filter((at) => !byText.includes(at));
		const tails = input.tails?.[path]?.[name] ?? {};
		const decided = input.decided[path]?.[name];
		const spelled = (among: readonly string[]): Argument[] => [
			...[...among, ...among.flatMap((at) => tails[at] ?? [])].map(str),
			...(decided !== undefined && among.includes(decided) ? [id('undefined')] : [])
		];
		const kinds = [...new Set(seatsOfBuilt(seats).flatMap((seat) => seat.kinds))].sort((a, b) => a - b);
		const placed = call(id(uses('sitsIn')), value, t.array(...spelled(paths)), t.array(...kinds.map(num)));
		const texts = [...new Set(byText.flatMap((at) => pickedTexts(at, seats)!))];
		const tests = [
			...tokensOf(seats).map(([text]) => binary(value, '===', str(text))),
			...(byText.length === 0 ? [] : [paren(and([call(id(uses('sitsIn')), value, t.array(...spelled(byText)), t.array()), call(id(uses('textIsOneOf')), value, t.array(...texts.map(str)))])!)])
		];
		return tests.length === 0 ? placed : paren(or([...tests, placed])!);
	};
	const singleSeats = (route: PortableSlotRoute): readonly PortableSeat[] => (isListed(route) ? [] : liveSeats(route).filter((seat) => seat.many !== true));
	const namesItems = (route: PortableSlotRoute, seats: readonly PortableSeat[]): boolean => seatsNameItems(seats) && !Object.values(route.takers ?? {}).some((at) => fittingOf(at, seats).length > 0);
	const itemsApart = (left: PortableSlotRoute, right: PortableSlotRoute, seatsOf: (route: PortableSlotRoute) => readonly PortableSeat[]): boolean => {
		const [one, other] = [seatsOf(left), seatsOf(right)];
		const [named, alsoNamed] = [namesItems(left, one), namesItems(right, other)];
		const picked = (at: string): boolean => named !== alsoNamed && pickedTexts(at, named ? one : other) !== undefined;
		return seatedApart(one, other, picked) && (named || alsoNamed);
	};
	const routesApart = (left: PortableSlotRoute, right: PortableSlotRoute): boolean =>
		itemsApart(left, right, singleSeats) && (!takesList(left) || !takesList(right) || ((neverEmpty(left) || neverEmpty(right)) && itemsApart(left, right, liveSeats)));
	const seatedTest = (path: string, route: PortableSlotRoute, value: Primary, others: readonly PortableSlotRoute[]): Operand => {
		const singles = singleSeats(route);
		const lists = others.filter((other) => takesList(route) && takesList(other));
		const listItem = (item: Primary): Operand => {
			const seats = liveSeats(route);
			return namesItems(route, seats) ? sitsIn(path, route.name, seats, item, lists.flatMap(liveSeats)) : and(lists.map((other) => not(sitsIn(path, route.name, liveSeats(other), item, seats))))!;
		};
		const list = (): Operand => call(id(uses('listed')), value);
		const heldList = (): Operand =>
			lists.length === 0 ? list() : and([list(), ...(neverEmpty(route) ? [binary(length(value), '>', num(0))] : []), call(dot(value, 'every'), lambda(listItem(id('item')), 'item'))])!;
		const elsewhere = others.flatMap((other) => {
			const seats = singleSeats(other);
			return seats.length > 0 && namesItems(other, seats) ? [not(sitsIn(path, route.name, seats, value, singles))] : [];
		});
		const single = singles.length === 0 ? [] : namesItems(route, singles) ? [sitsIn(path, route.name, singles, value, others.flatMap(singleSeats))] : [paren(and([not(list()), ...elsewhere])!)];
		return or([...(takesList(route) ? [single.length === 0 || lists.length === 0 ? heldList() : paren(heldList())] : []), ...single])!;
	};
	const formChoiceOf = (path: string, arm: PortableBuildArm): { readonly undecided?: string; readonly tested: ReadonlyMap<PortableSlotRoute, ReadonlySet<PortableSlotRoute>> } => {
		const flags = new Set(rowOf(path)?.modifiers ?? []);
		const tested = new Map<PortableSlotRoute, Set<PortableSlotRoute>>();
		const apart = (route: PortableSlotRoute, other: PortableSlotRoute): void => void (tested.get(route) ?? tested.set(route, new Set()).get(route)!).add(other);
		const routeIn = (owner: readonly number[], name: string): PortableSlotRoute | undefined => owner.map((i) => arm.slots[i]!).find((route) => route.name === name && !buildsOnlyItem(route));
		const owners = arm.owners ?? [];
		for (const [at, a] of owners.entries())
			for (const b of owners.slice(at + 1)) {
				const names = new Set(a.map((i) => arm.slots[i]!.name).filter((name) => b.some((j) => arm.slots[j]!.name === name)));
				for (const name of names) {
					const [left, right] = [routeIn(a, name), routeIn(b, name)];
					if (left === undefined || right === undefined || left === right) continue;
					const [l, r] = [modifierFormOf(left.steps, arm.modifiers), modifierFormOf(right.steps, arm.modifiers)];
					if (l !== undefined && r !== undefined && l.modifier === r.modifier && l.set !== r.set) names.delete(name);
					else if (routesApart(left, right)) {
						names.delete(name);
						apart(left, right);
						apart(right, left);
					}
				}
				for (let shrunk = true; shrunk; ) {
					shrunk = false;
					for (const name of names)
						if ([routeIn(a, name), routeIn(b, name)].some((route) => (route?.requires ?? []).some((group) => !group.some((other) => names.has(other) || flags.has(other))))) {
							names.delete(name);
							shrunk = true;
						}
				}
				const undecided = [...names].find((name) => {
					const [left, right] = [routeIn(a, name), routeIn(b, name)];
					return left !== undefined && right !== undefined && left !== right;
				});
				if (undecided !== undefined) return { undecided, tested };
			}
		return { tested };
	};
	const seatsText = (seats: readonly PortableSeat[]): boolean => seats.some((seat) => seat.leaf !== undefined || seat.text === true);
	const loneItem = (arm: PortableBuildArm, routes: readonly PortableSlotRoute[], route: PortableSlotRoute, value: Primary): Operand | undefined => {
		if (takesList(route)) return undefined;
		const given = dot(value, route.name);
		const item = t.subscriptExpression({ object: given, index: num(0) });
		const lists = (arm.owners ?? []).map((owner) => owner.map((i) => arm.slots[i]!)).filter((form) => form.some((other) => other.name === route.name && takesList(other)));
		const textAlone = seatsText(route.seats) && !lists.some((form) => form.some((other) => other.name === route.name && seatsText(other.seats)));
		const unfit = textAlone ? [typeIs(item, 'string')] : lists.map((form) => or(routes.filter(({ name }) => !form.some((other) => other.name === name)).map((own) => binary(dot(value, own.name), '!==', id('undefined')))));
		if (lists.length === 0 || unfit.includes(undefined)) return undefined;
		return and([call(id(uses('listed')), given), binary(dot(given, 'length'), '===', num(1)), ...unfit.map((test) => (unfit.length === 1 ? test! : paren(test!)))]);
	};
	const withoutSlot = (arm: PortableBuildArm, routes: readonly PortableSlotRoute[], slot: PortableSlotRoute, value: Primary): Operand => {
		const forms = (arm.owners ?? []).map((owner) => new Set(owner.map((i) => arm.slots[i]!.name))).filter((names) => names.has(slot.name));
		const apart = routes.find((route) => !isListed(route) && !leavesOut(route.steps) && forms.every((names) => !names.has(route.name)));
		if (!isListed(slot) || slot.emptyContainer !== true || apart === undefined) return absent(arm, slot, value);
		return paren(binary(absent(arm, slot, value), '||', paren(binary(binary(dot(value, apart.name), '!==', id('undefined')), '&&', absent(arm, derived(slot, { emptyContainer: undefined }), value)))));
	};
	const neededBy = (path: string, given: PortableBuildArm, routes?: readonly PortableSlotRoute[]): readonly string[] => {
		const arm = sourceOf(given);
		const forms = input.neededLists?.[path]?.[(rowOf(path)?.arms ?? []).indexOf(arm)] ?? [];
		const names = new Set(routes?.map(({ name }) => name));
		const lists = routes === undefined ? forms : forms.filter((_, i) => arm.owners?.[i]!.every((slot) => names.has(arm.slots[slot]!.name)) === true && new Set(arm.owners[i]!.map((slot) => arm.slots[slot]!.name)).size === names.size);
		return (lists[0] ?? []).filter((name) => lists.every((other) => other.includes(name)));
	};
	const neededGuards = (path: string, names: readonly string[], value: Primary): Statement[] =>
		names.map((name) => when(binary(dot(value, name), '===', id('undefined')), ret(call(id(uses('missing')), str(`${path}.${name}`)))));
	const formTests = (path: string, arm: PortableBuildArm, routes: readonly PortableSlotRoute[], route: PortableSlotRoute, value: Primary, tested: ReadonlyMap<PortableSlotRoute, ReadonlySet<PortableSlotRoute>>): Operand[] => {
		const flag = modifierFormOf(route.steps, arm.modifiers);
		const lone = loneItem(arm, routes, route, value);
		const tests = [
			...(besidesOf(route).length === 0 ? [] : [paren(requiresMet(path, arm, route, value))]),
			...(flag === undefined ? [] : [flag.set ? flagged(value, flag.modifier) : not(flagged(value, flag.modifier))]),
			...(tested.has(route) ? [paren(or([seatedTest(path, route, dot(value, route.name), [...tested.get(route)!]), ...(lone === undefined ? [] : [lone])])!)] : [])
		];
		if (tests.length === 0) return [];
		const emptyElsewhere = neverEmpty(route) && takesList(route) && [...(tested.get(route) ?? [])].some(takesList);
		return [emptyElsewhere ? paren(and(tests)!) : paren(or([paren(absent(arm, route, value)), paren(and(tests)!)])!)];
	};

	const mountsSet = (arm: PortableBuildArm, routes: readonly PortableSlotRoute[]): readonly { readonly flag: string; readonly mounts: readonly string[]; readonly set: boolean }[] =>
		Object.entries(arm.modifiers).flatMap(([flag, step]) => {
			const mounts = step.presets.flatMap(({ steps }) => (steps.at(-1)!.mounted === undefined ? [] : [steps.at(-1)!.builder!]));
			return mounts.length === 0 ? [] : [{ flag, mounts, set: routes.some((route) => route.steps.some((at) => at.mounted !== undefined && mounts.includes(at.builder!))) }];
		});
	const mountTests = (arm: PortableBuildArm, routes: readonly PortableSlotRoute[], value: Primary): Operand[] => mountsSet(arm, routes).map(({ flag, set }) => (set ? flagged(value, flag) : not(flagged(value, flag))));
	const listGuards = (path: string, arm: PortableBuildArm, value: Primary): Statement[] =>
		Object.entries(arm.modifiers).flatMap(([flag, step]) => {
			if (step.list === undefined) return [];
			const route = arm.slots.find((held) => sameSteps(held.steps, step.list!)) ?? fail(`modifier ${flag} delimits a list no slot of arm ${arm.kind} fills`);
			return [when(and([flagged(value, flag), binary(dot(listOf(dot(value, route.name)), 'length'), '===', num(0))])!, raise(str(`portable build: ${path}: ${flag} is the trailing separator of ${route.name}, which holds nothing`)))];
		});

	const readTextGuards = (path: string, arm: PortableBuildArm, { own, others }: PortableReadTexts, value: Primary): Statement[] => {
		const givenOf = ({ slot, first }: PortableSlotText): Primary => (first === true ? t.subscriptExpression({ object: listOf(dot(value, slot)), index: num(0) }) : dot(value, slot));
		const listed = ({ slot, first }: PortableSlotText): boolean => first !== true && arm.slots.some((route) => route.name === slot && (route.list === true || route.multiple));
		const isOneOf = (test: PortableSlotText, texts: readonly string[]): Operand =>
			listed(test) ? fail(`${path} compares any item of ${test.slot} with a text`) : call(id(uses('textIsOneOf')), givenOf(test), t.array(...texts.map(str)));
		const holdsText = (test: PortableSlotText): Operand => ('text' in test ? isOneOf(test, [test.text]) : call(id(uses('textMatches')), givenOf(test), regexOf(t, { source: test.pattern, flags: 'u' })));
		const refusal = (tests: readonly PortableSlotText[]): Consequence => raise(str(`portable build: ${path} with the stated ${[...new Set(tests.map(({ slot }) => slot))].join(' and ')} does not read as ${path}`));
		const fixed = new Map<string, { readonly test: PortableSlotText; readonly texts: string[] }>();
		const grouped = others.filter(([only, ...more]) => {
			if (only === undefined || more.length > 0 || !('text' in only)) return true;
			const at = `${only.slot} ${only.first === true}`;
			(fixed.get(at) ?? fixed.set(at, { test: only, texts: [] }).get(at)!).texts.push(only.text);
			return false;
		});
		return [
			...own.flatMap((test) => [when(binary(dot(value, test.slot), '===', id('undefined')), ret(call(id(uses('missing')), str(`${path}.${test.slot}`)))), when(not(holdsText(test)), refusal([test]))]),
			...[...fixed.values()].map(({ test, texts }) => when(isOneOf(test, texts.sort()), refusal([test]))),
			...grouped.map((tests) => when(and(tests.map(holdsText))!, refusal(tests)))
		];
	};

	const armBody = (path: string, given: PortableBuildArm, input: () => Built<B['identifier']>): Statement[] => {
		const arm = byArity(dividedRoutes(path, given, input));
		if (arm.builder === undefined && arm.seated === undefined) {
			if (arm.slots.length > 0 || arm.presets.length > 0 || Object.keys(arm.modifiers).length > 0 || arm.content !== undefined) return fail(`fixed-text arm ${arm.kind} takes slots`);
			return [ret(num(arm.kind))];
		}
		const ownText = ownTextClaims[path]?.[arm.kind];
		if (ownText !== undefined && (arm.content === undefined || ownText.fixed === undefined || ownText.pattern === undefined)) return fail(`${path} tests the text of ${ownText.kind} in a form the generated build cannot check`);
		if (arm.mounted !== undefined && (arm.mounted.call !== 'child' || arm.mounted.outer !== undefined)) return fail(`arm ${arm.kind} mounts into its holder`);
		if (arm.template !== undefined && !arm.template.holes.includes(arm.template.slot)) {
			const { slot, match } = arm.template;
			return armBody(path, derivedArm(arm, { template: undefined, readTexts: { own: [{ slot, pattern: match }, ...(arm.readTexts?.own ?? [])], others: arm.readTexts?.others ?? [] } }), input);
		}
		const templates = Object.entries(arm.modifiers).flatMap(([flag, step]) => (step.template === undefined ? [] : [[flag, step.template] as const]));
		if (templates.length > 0 || arm.template !== undefined) {
			const literal = (template: PortableTemplate) =>
				obj([['slot', str(template.slot)], ['pattern', str(template.pattern)], ['holes', t.array(...template.holes.map(str))], ['match', str(template.match)]]);
			if (preludeNames.has('spelled') || (templates.length > 0 && arm.template !== undefined)) return fail(`arm ${arm.kind} spells slots in a function that spells them already`);
			const spelling = arm.template === undefined ? call(id(uses('respelled')), str(path), input(), obj(templates.map(([flag, template]) => [flag, literal(template)]))) : call(id(uses('spelledFrom')), str(path), input(), literal(arm.template));
			prelude.push(constant('spelled', spelling));
			preludeNames.add('spelled');
			const modifiers = Object.fromEntries(Object.entries(arm.modifiers).map(([flag, { template: _, ...step }]) => [flag, step]));
			return armBody(path, derivedArm(arm, { modifiers, template: undefined }), () => id('spelled') as Built<B['identifier']>);
		}
		if (arm.readTexts !== undefined) return [...readTextGuards(path, arm, arm.readTexts, input()), ...armBody(path, derivedArm(arm, { readTexts: undefined }), input)];
		if (arm.scalar !== undefined) return numberBody(path, arm, input);
		if (arm.content !== undefined) {
			const { route: content, flat } = entered(arm.content);
			const texted = content.seats.filter((candidate) => candidate.leaf !== undefined || candidate.text === true);
			const seats = texted.length > 0 ? texted : content.seats.slice(0, 1);
			const [seat] = seats;
			if (flat === true) return fail(`arm ${arm.kind}'s content slot lies flat in its holder beside other slots`);
			if (seat === undefined) return fail(`arm ${arm.kind}'s content slot has no text seat`);
			if (seats.length > 1) return fail(`arm ${arm.kind}'s content slot has more than one text seat`);
			checkSeat(seat);
			const text = id('text');
			const leaf = seat.leaf === undefined ? text : takenWords(seat).reduceRight<Expression>((built, [word, kind]) => paren(ternary(binary(text, '===', str(word)), num(kind), built)), call(builderRef(seat.leaf), admitted(seat, text)));
			const token = tokensOf([seat]).reduceRight<Expression>((built, [word, kind]) => paren(ternary(binary(text, '===', str(word)), num(kind), built)), leaf);
			const placed = wrapOne(seat.within, token);
			const item: Part<Expression, Operand> = content.multiple || seat.many === true ? { items: [placed] } : { value: placed };
			const steps = content.steps.map((step): PortableSlotStep => (step.mounted === undefined ? step : { ...step, optional: undefined }));
			const entry: Routed = { steps, part: { ...item, ...(arm.content.steps.some((step) => step.optional === true) ? { presence: { absent: binary(text, '===', str('')) } } : {}) } };
			const readsOwnText = (claim: PortableOwnTextClaim): Statement => {
				const [before = '', after = ''] = claim.fixed!.split('\0');
				const whole = binary(binary(str(before), '+', text), '+', str(after));
				const pattern = paren(t.newExpression({ callee: 'RegExp', arguments: t.arguments(str(claim.pattern!), str('u')) }));
				return when(not(call(dot(pattern, 'test'), whole)), raise(str(`portable build: the ${claim.kind} built for ${path} does not read as ${path}`)));
			};
			const refusesNumber = when(binary(t.unaryExpression({ operator: 'typeof', argument: text }), '!==', str('string')), unbuilt(`${path}.$value`, text));
			const mark = table.commentTexts?.[path]?.[arm.kind]?.mark;
			const given = givenText(path, input());
			const spaced = docStartsOf(table, path).length > 0;
			if (spaced) uses('commentNodes');
			const written = mark !== undefined ? call(id(uses('marked')), given, str(mark)) : spaced ? call(id(uses('spacedWhere')), given, id(readsAsDocName(path))) : given;
			return [constant('text', written), ...(arm.numberTaken === true ? [refusesNumber] : []), ...(ownText === undefined ? [] : [readsOwnText(ownText)]), ret(formBuilt(path, arm, arm.builder, arm.slots, input, [entry]))];
		}
		const unfilled = arm.presets.find(({ steps }) => steps.at(-1)!.mounted !== undefined && shapeOf(steps.at(-1)!.builder!) === 'text');
		if (unfilled !== undefined && arm.slots.length === 0) return [ret(call(id(uses('missing')), str(`${path}.$value`)))];
		const shape = arm.builder === undefined ? undefined : shapeOf(arm.builder);
		if (shape === 'text' && textValues.has(path) && arm.slots.length === 0 && arm.presets.length === 0 && Object.keys(arm.modifiers).length === 0) return [ret(call(builderRef(arm.builder!), givenText(path, input())))];
		if (shape === 'text' && arm.slots.length === 0 && arm.presets.length === 0 && Object.keys(arm.modifiers).length === 0 && arm.when.some((test) => 'absent' in test && test.required.includes('$value'))) {
			const text = id('text');
			return [constant('text', call(id(uses('statedTextOf')), input())), when(binary(t.unaryExpression({ operator: 'typeof', argument: text }), '!==', str('string')), ret(call(id(uses('missing')), str(`${path}.$value`)))), ret(call(builderRef(arm.builder!), text))];
		}
		if (shape === 'text') return fail(`arm ${arm.kind}'s builder takes its text`);
		const merging = mergingOf(arm);
		if (merging !== undefined) return mergedBody(path, arm, merging, input);
		const onlyItems = (routes: readonly PortableSlotRoute[]): Statement[] => routes.map((route) => constant(onlyItemName(route), call(id(onlyItemFunction(path, arm, route)), dot(input(), route.name))));
		const refused = (): Statement[] => {
			const single = new Set(arm.slots.filter((route) => buildsOnlyItem(route) && arm.slots.every((other) => other.name !== route.name || buildsOnlyItem(other))).map(({ name }) => name));
			const count = (name: string): Primary => dot(listOf(dot(input(), name)), 'length');
			return [...[...single].map((name) => when(binary(count(name), '>', num(1)), raise(binary(str(`${path}.${name}${NOT_ONE}`), '+', count(name))))), refusesForm(path, input())];
		};
		if (arm.owners === undefined) {
			const built = ret(formBuilt(path, arm, arm.builder, arm.slots, input));
			const mounted = and(mountTests(arm, arm.slots, input()));
			const guards = [...besideGuards(path, arm, input()), ...listGuards(path, arm, input()), ...(mounted === undefined ? [] : [when(not(paren(mounted)), refusesForm(path, input()))])];
			const items = arm.slots.filter(chosenByItem);
			if (items.length === 0) return [...guards, built];
			const taken = (route: PortableSlotRoute): Operand => {
				const only = binary(id(onlyItemName(route)), '!==', id('undefined'));
				return leavesOut(route.steps) ? or([only, absent(arm, route, input())])! : only;
			};
			return [...guards, ...onlyItems(items), when(and(items.map(taken))!, built), ...refused()];
		}
		const onlyItem = (i: number): boolean => chosenByItem(arm.slots[i]!);
		const { undecided, tested } = formChoiceOf(path, arm);
		if (undecided !== undefined) return fail(`arm ${arm.kind} builds ${undecided} through more than one form`);
		const forms = arm.owners;
		for (const route of arm.slots) if (exactOf(path, arm, route.name) === undefined) return fail(`${route.name} has no exact set`);
		const statements: Statement[] = listGuards(path, arm, input());
		for (const owner of [...forms.filter((owner) => owner.some(onlyItem)), ...forms.filter((owner) => !owner.some(onlyItem))]) {
			const routes = owner.map((i) => arm.slots[i]!);
			const held = new Set(routes.map((route) => route.name));
			const built = ret(formBuilt(path, arm, arm.builder, routes, input));
			const condition = and([
				...arm.slots.filter((slot, i, slots) => !held.has(slot.name) && slots.findIndex((other) => other.name === slot.name) === i).map((slot) => withoutSlot(arm, routes, slot, input())),
				...mountTests(arm, routes, input()),
				...routes.flatMap((route) => formTests(path, arm, routes, route, input(), tested))
			]);
			const items = owner.filter(onlyItem).map((i) => arm.slots[i]!);
			const everywhere = neededBy(path, arm);
			const needed = neededGuards(path, neededBy(path, arm, routes).filter((name) => !everywhere.includes(name)), input());
			const taken =
				items.length === 0
					? needed.length === 0
						? built
						: block(...needed, built)
					: block(...needed, ...onlyItems(items), when(and(items.map((route) => binary(id(onlyItemName(route)), '!==', id('undefined'))))!, built));
			if (condition === undefined && items.length === 0) return [...statements, ...needed, built];
			statements.push(condition === undefined ? taken : when(condition, taken));
		}
		return [...statements, ...refused()];
	};

	const placeSlots = (
		frame: Tree,
		path: string,
		arm: PortableBuildArm,
		slots: readonly PortableSlotRoute[],
		input: () => Built<B['identifier']>,
		stated: ReadonlySet<string> = new Set(),
		takers: ReadonlyMap<PortableSlotRoute, PortableSlotRoute> = new Map(),
		leads: ReadonlyMap<PortableSlotRoute, Expression> = new Map()
	): ReadonlyMap<PortableSlotRoute, Tree> => new Map(slots.map((slot) => [slot, fill(frame, routed(path, arm, slot, input(), stated.has(slot.name), takers.get(slot), leads.get(slot)))] as const));

	const presetValue = ({ builder, kind, text, presence }: PortablePreset): Expression =>
		builder !== undefined ? (text === undefined ? writeFrame(frameCode, treeOf(builder)) : call(builderRef(builder), str(text))) : presence === true ? t.true : kind === undefined ? str(text!) : num(kind);

	const applyPreset = (frame: Tree, preset: PortablePreset, stated?: Operand, otherwise?: PortablePreset): void => {
		const last = preset.steps.at(-1)!;
		if (last.mounted !== undefined) return void descend(frame, preset.steps, true);
		const always = stated === undefined || otherwise !== undefined;
		const at = descend(frame, preset.steps.slice(0, -1), always);
		if (preset.kind === undefined && preset.text === undefined) return buildText(at, last.key, { builder: preset.builder!, ...(stated === undefined ? {} : { stated }) });
		const given = (value: Expression) => ({ ...(last.many === true ? { items: [value] } : { value }), ...orderOf(preset.steps) });
		if (otherwise !== undefined) return place(at, last.key, { ...given(ternary(stated!, presetValue(preset), presetValue(otherwise))), from: 'preset' });
		if (stated === undefined) return place(at, last.key, { ...given(presetValue(preset)), from: 'preset' });
		if (preset.presence === true && at === frame) return place(at, last.key, { value: stated, from: 'modifier' });
		place(at, last.key, { ...given(presetValue(preset)), from: 'modifier', presence: { stated } });
	};

	const applyFlag = (frame: Tree, { presets, unset = [] }: PortableBuildArm['modifiers'][string], stated: Operand, writes: (preset: PortablePreset) => boolean = () => true): void => {
		for (const preset of presets.filter(writes)) applyPreset(frame, preset, stated, unset.find((other) => sameSteps(other.steps, preset.steps)));
		for (const preset of unset) if (!presets.some((other) => sameSteps(other.steps, preset.steps))) applyPreset(frame, preset, not(stated));
	};

	const holderRoute = (arm: PortableBuildArm, builder: string, routes: readonly PortableSlotRoute[]): PortableSlotRoute | undefined => {
		const [route, ...others] = routes;
		const [step, ...deeper] = route?.steps ?? [];
		if (route === undefined || step === undefined || others.length > 0 || deeper.length > 0) return undefined;
		if (arm.owners !== undefined || arm.presets.length > 0 || Object.keys(arm.modifiers).length > 0 || (arm.facts ?? []).length > 0) return undefined;
		if (step.optional === true || route.multiple || route.list !== false || route.seats.some((seat) => seat.many === true)) return undefined;
		const mounts = route.seats.flatMap((seat) => (seat.within?.[0]?.mounted === undefined ? [] : [seat.within[0]]));
		if (mounts.length === 0 || mounts.some(({ mounted, ...container }) => mounted!.call !== 'child' || mounted!.key !== step.key || mounted!.outer !== undefined || (container.through ?? container.slots ?? container.sets) !== undefined)) return undefined;
		const seats = route.seats.map((seat): PortableSeat => {
			const [first, ...rest] = seat.within ?? [];
			if (first?.mounted === undefined) return { ...seat, within: [{ builder, key: step.key }, ...(seat.within ?? [])] };
			const { mounted: _mounted, ...child } = first;
			return { ...seat, within: [child, ...rest] };
		});
		return derived(route, { seats });
	};

	const buildsFormOf = (route: PortableSlotRoute, flag: string, preset: PortablePreset): boolean =>
		modifierFormOf(route.steps, { [flag]: { presets: [preset] } }) !== undefined && route.steps.slice(0, preset.steps.length).every((step) => step.optional !== true);

	const formBuilt = (path: string, arm: PortableBuildArm, builder: string | undefined, slots: readonly PortableSlotRoute[], input: () => Built<B['identifier']>, lead: readonly Routed[] = []): Expression => {
		const seen = new Set<string>();
		const emptied = new Set(arm.when.flatMap((test) => ('empty' in test ? test.empty : [])));
		const filled = slots.filter((slot) => !emptied.has(slot.name));
		for (const slot of filled) {
			if (seen.has(givenNameOf(slot))) return fail(`${slot.name} has more than one route`);
			seen.add(givenNameOf(slot));
		}
		const whole = lead.length > 0 || builder === undefined ? undefined : holderRoute(arm, builder, filled);
		if (whole !== undefined) return alone(routed(path, arm, whole, input()));
		const branch = builder === undefined ? undefined : branchRoutes(builder, arm, filled);
		const takers = new Map(
			filled.flatMap((route) => {
				const taker = route.anchored === undefined ? undefined : filled.find((other) => other.name === route.anchored);
				return taker === undefined ? [] : [[route, taker] as const];
			})
		);
		const taking = new Set(takers.values());
		const ledBy = new Map(
			arm.presets.flatMap((preset) => {
				const keys = preset.steps.filter((step) => step.flatten !== true).map((step) => step.key);
				const route = filled.find((held) => holdsRest(held) && held.steps.length === keys.length && held.steps.every((step, i) => step.key === keys[i]));
				return route === undefined ? [] : [[preset, route] as const];
			})
		);
		const leads = new Map([...ledBy].map(([preset, route]) => [route, presetValue(preset)] as const));
		const frame = treeOf(builder);
		for (const stated of lead) fill(frame, stated);
		const mounts = mountsSet(arm, filled);
		const entering = new Set(mounts.flatMap((mount) => (mount.set ? mount.mounts : [])));
		const certain = (route: PortableSlotRoute): PortableSlotRoute =>
			route.steps.some((at) => at.mounted !== undefined && entering.has(at.builder!)) ? derived(route, { steps: route.steps.map((at) => (at.mounted !== undefined && entering.has(at.builder!) ? { ...at, optional: undefined } : at)) }) : route;
		const holders = placeSlots(frame, path, arm, filled.filter((route) => !taking.has(route)).map(certain), input, new Set(branch === undefined ? [] : [branch.needed.name]), takers, leads);
		const filledWithoutText = (preset: PortablePreset): boolean =>
			preset.kind === undefined && preset.text === undefined && filled.some((route) => sameSteps(route.steps, preset.steps) && route.seats.every((seat) => !placesText([seat], false)));
		for (const preset of arm.presets) {
			if (ledBy.has(preset) || filledWithoutText(preset)) continue;
			applyPreset(frame, preset);
		}
		for (const [flag, step] of Object.entries(arm.modifiers)) {
			const stated = flagged(input(), flag);
			if (step.delimiter !== undefined) {
				const list = step.list === undefined ? frame : ([...holders].find(([route]) => sameSteps(originOf(route).steps, step.list!))?.[1] ?? fail(`modifier ${flag} delimits a list the form does not fill`));
				list.delimiters.push({ stated, bits: step.delimiter });
			}
			applyFlag(frame, step, stated, (preset) => {
				const last = preset.steps.at(-1)!;
				if (last.mounted !== undefined && !entering.has(last.builder!)) return false;
				return arm.owners === undefined || preset.builder === undefined || !filled.some((route) => buildsFormOf(route, flag, preset));
			});
		}
		if (arm.sole !== undefined) frame.delimiters.push({ stated: binary(dot(listOf(dot(input(), arm.sole.slot)), 'length'), '===', num(1)), bits: arm.sole.delimiter });
		if (branch === undefined) return builder === undefined && arm.seated === 'config' ? writeFlat(frameCode, frame) : writeFrame(frameCode, frame);
		const without = treeOf(builder);
		for (const [key, entry] of frame.entries)
			if (branch.keys.has(key)) place(without, key, { value: id('undefined') });
			else without.entries.set(key, entry);
		without.delimiters.push(...frame.delimiters);
		const refused = branch.others.reduceRight<Expression>(
			(rest, route) => ternary(binary(dot(input(), route.name), '!==', id('undefined')), call(id(uses('unbranched')), str(path), str(route.name), str(branch.needed.name)), rest),
			writeFrame(frameCode, without)
		);
		return ternary(binary(dot(input(), branch.needed.name), '===', id('undefined')), refused, writeFrame(frameCode, frame));
	};

	const branchRoutes = (
		builder: string,
		arm: PortableBuildArm,
		routes: readonly PortableSlotRoute[]
	): { readonly keys: ReadonlySet<string>; readonly needed: PortableSlotRoute; readonly others: readonly PortableSlotRoute[] } | undefined => {
		const branch = table.branches?.[builder];
		if (branch === undefined) return undefined;
		const keys = new Set([...branch.keys, ...branch.options]);
		const held = routes.filter((route) => keys.has(route.steps[0]?.key ?? route.name));
		if (held.length === 0) return undefined;
		if (branch.needed.length !== 1) return fail(`${builder}'s optional branch needs ${branch.needed.length} keys`);
		const needed = held.find((route) => route.steps[0]?.key === branch.needed[0]);
		if (needed === undefined) return fail(`arm ${arm.kind} routes ${held.map((route) => route.name).join(' and ')} of ${builder}'s optional branch, but not ${branch.needed[0]}`);
		const deep = held.find((route) => route.steps.length !== 1 || route.multiple || route.list === true);
		if (deep !== undefined) return fail(`${deep.name}, of ${builder}'s optional branch, is not one value in its own slot`);
		return { keys, needed, others: held.filter((route) => route !== needed) };
	};

	const otherPathGuard = (path: string, value: Primary): Statement => {
		const texts = textInputs.has(path) || input.valueBuilds?.[path]?.text !== undefined ? [t.true] : input.fixedTexts?.[path] === undefined ? [] : [t.array(...input.fixedTexts[path].map(str))];
		return t.expressionStatement(call(id(uses('refuseOtherPath')), str(path), value, ...texts));
	};
	const lackedOf = (path: string): string | undefined => {
		const reasons = new Map<string, string | null>([...heldLists(path).map((name) => [name, null] as const), ...Object.entries(input.lackedLists?.[path] ?? {})]);
		if (reasons.size === 0) return undefined;
		const name = `${identifierOf(path)}$lacked`;
		if (!lackedFunctions.has(name)) {
			const slotsBy = new Map<string | null, string[]>();
			for (const [slot, why] of sorted([...reasons], ([slot]) => slot)) (slotsBy.get(why) ?? slotsBy.set(why, []).get(why)!).push(slot);
			const cases = [...slotsBy].flatMap(([why, slots]) => slots.map((slot, i) => t.switchCase({ labels: str(slot), statements: i === slots.length - 1 ? [ret(why === null ? t.null : str(why))] : [] })));
			const choice = t.switchStatement({ value: paren(id('slot')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) });
			lackedFunctions.set(name, [constant(name, arrow('slot', stringType, block(choice)))]);
		}
		return uses(name);
	};
	const unheldGuard = (path: string, value: Primary, slots: readonly string[], modifiers: readonly string[] = [], facts: readonly string[] = []): Statement => {
		const lists = [slots, modifiers, facts].map((names) => [...names].sort());
		const lacked = lackedOf(path);
		if (lacked === undefined) while (lists.at(-1)?.length === 0) lists.pop();
		return t.expressionStatement(call(id(uses('refuseUnheld')), str(path), value, ...lists.map((names) => t.array(...names.map(str))), ...(lacked === undefined ? [] : [id(lacked)])));
	};
	const unheldGuards = (path: string, arm: PortableBuildArm, value: Primary = id(uses('input'))): Statement[] => {
		const slots = new Set([...arm.slots.flatMap((slot) => [slot.name, ...(slot.split === undefined ? [] : [slot.split])]), ...(arm.template?.holes ?? []), ...Object.values(arm.modifiers).flatMap((step) => step.template?.holes ?? []), ...arm.when.flatMap((test) => ('empty' in test ? test.empty : 'spelled' in test ? [test.spelled] : [])), ...ownedNames(path, arm), ...(arm.valueless === true ? [] : ['$value'])]);
		const modifiers = writtenModifiers(arm);
		const facts = sorted(arm.facts ?? [], (fact) => fact.name);
		const own = arm.when.some((test) => 'literal' in test) ? undefined : (arm.literal?.value ?? arm.fixedText);
		return [
			unheldGuard(path, value, [...slots], modifiers, facts.map((fact) => fact.name)),
			...neededGuards(path, neededBy(path, arm), value),
			...(own === undefined ? [] : [t.expressionStatement(call(id(uses('refuseOtherValue')), str(path), value, literalOf(own)))]),
			...facts.flatMap(({ name, modifier }) => (modifier === undefined ? [] : [when(and([binary(atOf(value, name), '!==', id('undefined')), not(flagged(value, modifier))])!, ret(call(id(uses('unset')), str(path), str(name))))]))
		];
	};

	const foldAlias = (fold: string): string => `Built$${fold}`;

	const armReturnType = (arm: PortableBuildArm): TypeNode | undefined => {
		if (arm.builder === undefined) return undefined;
		const narrowed = input.narrowings[arm.kind];
		if (narrowed !== undefined) return typeRef(uses('SupertypeSurface'), uses(narrowed), uses('BoundByKindId'));
		const fold = input.folds?.[arm.kind];
		return fold === undefined ? builtType(arm.builder) : t.qualifiedIdentifier({ qualifier: uses(foldAlias(fold)), name: 'Bound' });
	};

	const armFunctionName = (path: string, arm: PortableBuildArm): string => {
		const twin = (rowOf(path)?.arms ?? []).filter((other) => other.kind === arm.kind && other.mounted?.holder === arm.mounted?.holder).indexOf(sourceOf(arm));
		return `${identifierOf(path)}$${arm.kind}${arm.mounted === undefined ? '' : `$${arm.mounted.holder}`}${twin > 0 ? `$${twin}` : ''}`;
	};

	const unfitRow = (path: string, reason: Unfit | undefined): PortableEmitDiagnostic => ({ code: reason instanceof PinnedGap ? 'emit-pinned-gap' : 'portable-emit-unfit-slot', path, message: reason?.message ?? 'no arm builds it at the root' });

	function armName(path: string, arm: PortableBuildArm): string | undefined {
		const name = armFunctionName(path, arm);
		const reason = failed.get(name);
		if (reason === undefined) return writtenFirst(armFunctions, name, () => writeArm(name, path, arm));
		found.push([unfitRow(path, reason), scope]);
		return undefined;
	}

	const writeArm = (name: string, path: string, arm: PortableBuildArm): void => {
		const comments = carriesComments && !path.startsWith('comment.');
		const [statements, type, returns] = tracked(name, () => {
			if (comments) for (const helper of ['commentedBuild', 'commentNodes']) uses(helper);
			return [[...unheldGuards(path, arm), ...preluded(() => armBody(path, arm, () => id(uses('input'))))], armParamType(path, arm), armReturnType(arm)] as const;
		});
		const parameter = deps.get(name)!.has('input') ? 'input' : '_input';
		if (!comments) {
			armFunctions.set(name, [constant(name, arrow(parameter, type, block(...statements), returns))]);
			return;
		}
		const body = `${name}$body`;
		armFunctions.set(name, [
			constant(body, arrow(parameter, type, block(...statements), returns)),
			constant(name, arrow('input', type, block(ret(call(id('commentedBuild'), call(id(body), id('input')), id('input'), id('commentNodes'), id('isStructure'), ...(arm.builder === undefined ? [str(path)] : [])))), returns))
		]);
	};

	const writeFirst = (first: Unwritten): void => {
		const started = [first];
		while (started.length > 0) {
			const { functions, name, write } = started[started.length - 1]!;
			functions.set(name, []);
			try {
				write();
			} catch (error) {
				if (error instanceof NamesUnwritten) {
					started.push(error.named);
					continue;
				}
				if (!(error instanceof Unfit)) throw error;
				functions.delete(name);
				failed.set(name, error);
				grew = true;
			}
			started.pop();
		}
	};

	const withNamesWritten = <T>(build: () => T): T => {
		for (;;) {
			try {
				return build();
			} catch (error) {
				if (!(error instanceof NamesUnwritten)) throw error;
				writeFirst(error.named);
			}
		}
	};

	let pathFunctions: (Statement | Built<B['functionSignature']> | Built<B['functionDeclaration']>)[];
	let roots: string[];
	let root: Trie;
	const wraps = new Map<string, readonly (readonly [modifier: string, wrapper: TypeNode])[]>();
	const narrowedSlots = (): NarrowedSlots => {
		const narrowing = new Map<string, Set<string>>();
		const narrow = (key: string, slot: string): Set<string> => (narrowing.get(key) ?? narrowing.set(key, new Set()).get(key)!).add(slot);
		for (const { keys, name, narrows } of asked) if (narrows()) for (const key of keys) narrow(key, name);
		unheld = new Map();
		for (const [group, members] of groupMembers)
			for (const slot of narrowing.get(group) ?? [])
				for (const [own, routed] of members) {
					if (own === group || slotItems.get(own)?.has(slot) === true) continue;
					narrow(own, slot);
					(unheld.get(own) ?? unheld.set(own, new Map()).get(own)!).set(slot, routed.has(slot) ? group : undefined);
				}
		return narrowing;
	};
	const settle = (): boolean => {
		const written = settled;
		settled = new Map();
		for (let next = narrowedSlots(); !sameSlots(next, settled); next = narrowedSlots()) settled = next;
		return !sameSlots(settled, written);
	};
	const slotsWithin = ({ within }: Placing): ReadonlySet<string> => new Set(within.flatMap((container) => (container.slots ?? []).map((route) => route.name)));
	const rootReturnType = (path: string, arm: PortableBuildArm): { readonly type: TypeNode; readonly stated: boolean; readonly wraps: readonly (readonly [modifier: string, wrapper: TypeNode])[] } | undefined => {
		const names = ownedNames(path, arm);
		const always = names.filter((name) => factsIn(arm, name).some((fact) => fact.modifier === undefined));
		const every = rootPlacingsOf(path, arm);
		const placings = every.filter((placing) => always.every((name) => slotsWithin(placing).has(name) || !every.some((other) => slotsWithin(other).has(name))));
		const bare = armReturnType(arm);
		if (bare === undefined || placings.some(({ within }) => within.length > 0 && (within[0]!.builder === undefined || within[0]!.flatten === true))) return undefined;
		const typeOf = ({ within }: Placing): TypeNode => (within.length === 0 ? bare : builtType(within[0]!.builder!));
		const owned = placings.map(slotsWithin);
		const literals = (names: readonly string[]): TypeNode => (names.length === 0 ? neverType : union([...new Set(names)].sort().map((name) => t.literalType(str(name)))));
		const last = Math.max(placings.findIndex(({ within }) => within.length === 0), 0);
		const stating = placings.map((placing, i) => {
			const own = names.filter((name) => owned[i]!.has(name) && !owned[last]!.has(name));
			return {
				slots: own.filter((name) => input.slots[path]?.[name] !== undefined),
				flags: [...placing.sets.filter((flag) => !placings[last]!.sets.includes(flag)), ...own.flatMap((name) => flagsOf(factsIn(arm, name)))].sort()
			};
		});
		const wrappers = new Map<string, (typeof stating)[number] & { readonly wrapper: TypeNode }>();
		for (const [i, placing] of placings.entries()) {
			const key = JSON.stringify(stating[i]);
			if (key !== JSON.stringify(stating[last]) && !wrappers.has(key)) wrappers.set(key, { ...stating[i]!, wrapper: typeOf(placing) });
		}
		const type = [...wrappers.values()].reduceRight<TypeNode>((inner, { slots, flags, wrapper }) => typeRef(uses('WrappedBuild'), 'I', literals(slots), literals(flags), inner, wrapper), typeOf(placings[last]!));
		return { type, stated: wrappers.size > 0, wraps: [...wrappers.values()].flatMap(({ flags, wrapper }) => flags.map((flag) => [flag, wrapper] as const)) };
	};
	const placeRoot = (path: string): void => {
		roots.push(identifierOf(path));
		let node = root;
		for (const segment of path.split('.')) {
			let next = node.children.get(segment);
			if (next === undefined) node.children.set(segment, (next = { children: new Map() }));
			node = next;
		}
		node.path = path;
	};
	const namesBuilt = ({ fold }: PortableNameParts, names: TypeNode, whole: TypeNode): TypeNode =>
		fold === undefined
			? whole
			: typeRef(uses('NamesBuilt'), names, whole, ...[fold.qualifier, fold.name].map((slot) => t.literalType(str(slot))), t.lookupType({ objectType: whole, indexType: t.literalType(str('$type')) }), uses('FoldFacts'), ...(fold.alone === true ? [t.literalType(t.true)] : []));
	const namesRooted = (path: string, { path: qualified, plain, qualifier, name, kinds: plainKinds, most }: PortableNameParts, statements: readonly Statement[]): void => {
		const own = identifierOf(path);
		const nameType = `${own}$Name`;
		const [one, several] = [plain, qualified].map((built) => typeRef('ReturnType', t.typeQuery(uses(identifierOf(built)))));
		const taking = (type: string): TypeNode => typeRef(uses(type), nameType, ...(most === undefined ? [] : [t.literalType(num(most))]));
		const parameter = (label: string | ReturnType<typeof t.restPattern>, type: TypeNode) => t.requiredParameter({ name: label, type: t.typeAnnotation(type) });
		const names = (type: TypeNode) => t.formalParameters(t.formalParametersElements(parameter(t.restPattern('names'), type)));
		const words = (at: string, slot: string): TypeNode => typeRef(uses('PathWords'), input.map, t.literalType(str(at)), t.literalType(str(slot)));
		const refusing = (...alone: readonly TypeNode[]) => typeRef(uses('RefuseNames'), 'A', words(qualified, qualifier), words(qualified, name), ...alone);
		const joinedType = namesBuilt(nameParts!, 'A', several!);
		const overload = (parameter: ReturnType<typeof t.typeParameter>, parameters: ReturnType<typeof names>, returned: TypeNode) =>
			t.functionSignature({ name: own, typeParameters: t.typeParameters(t.typeParametersElements(parameter)), parameters, returnType: t.typeAnnotation(returned), terminator: ';' });
		const namesTaking = (type: string) => t.typeParameter({ name: 'A', constraint: t.constraint(taking(type)) });
		const joined = lambda(call(id(uses(identifierOf(qualified))), obj([[qualifier, id(qualifier)], [name, id(name)]])), qualifier, name);
		const built = call(id(uses('nameOfParts')), str(path), t.array(id('input'), t.spreadElement(id('more'))), t.array(...plainKinds.map(num)), joined, ...(most === undefined ? [] : [num(most)]));
		pathFunctions.push(
			t.typeAliasDeclaration({ name: nameType, value: union([stringType, nodesType(plain)]) }),
			overload(namesTaking('SeveralNames'), names(t.andTypeExpression('A', refusing())), joinedType),
			overload(namesTaking('NamesFromText'), names(t.andTypeExpression('A', typeRef(uses('SpreadNames'), 'A'), refusing(words(plain, '$value')))), union([one!, several!])),
			overload(t.typeParameter({ const: true, name: 'I' }), t.formalParameters(t.formalParametersElements(parameter('input', statedInput(pathInputType(path), path)), parameter(t.restPattern('none'), t.arrayType(neverType)))), typeRef(uses('StatedLeaf'), 'I', one!)),
			t.functionDeclaration({ name: own, parameters: t.formalParameters(t.formalParametersElements(parameter('input', union([pathInputType(path), nameType])), parameter(t.restPattern('more'), t.arrayType(anyType)))), body: block(when(binary(dot(id('more'), 'length'), '>', num(0)), ret(built)), constant('one', t.asExpression({ expression: id('input'), type: pathInputType(path) })), ...statements) })
		);
		placeRoot(path);
	};
	const statedRoots = new Set<string>();
	const statedInput = (type: TypeNode, path: string): TypeNode => {
		statedRoots.add(path);
		return typeRef(uses('StatedInput'), 'I', type, input.map, t.literalType(str(path)));
	};
	const nameBuilders = new Set(tableSeats.flatMap((seat) => (seat.leaf === undefined || seat.wordSite === undefined ? [] : [seat.leaf])));
	const takesNames = (path: string): boolean => (rowOf(path)?.arms ?? []).some((arm) => arm.slots.length > 0 || (arm.builder !== undefined && nameBuilders.has(arm.builder)));
	const rooted = (path: string, type: TypeNode, statements: readonly Statement[], returns?: RootReturn): void => {
		if (returns?.input === undefined) pathFunctions.push(constant(identifierOf(path), arrow('input', type, block(...statements), returns?.type)));
		else {
			const taking = (given: TypeNode) => t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'input', type: t.typeAnnotation(given) })));
			pathFunctions.push(
				t.functionSignature({
					name: identifierOf(path),
					typeParameters: t.typeParameters(t.typeParametersElements(t.typeParameter({ const: true, name: 'I' }))),
					parameters: taking(returns.input),
					returnType: t.typeAnnotation(returns.type),
					terminator: ';'
				}),
				t.functionDeclaration({ name: identifierOf(path), parameters: taking(type), body: block(...statements) })
			);
		}
		pathFunctions.push(t.expressionStatement(call(id('counted'), id(identifierOf(path)), num(1))));
		placeRoot(path);
	};
	const valueChoice = (path: string, build: PortableValueBuild, value: Primary): Statement[] => {
		const given = dot(value, '$value');
		const built = (target: string): Consequence => ret(call(id(uses(identifierOf(target))), obj([['$path', str(target)], ['$value', given], ...(carriesComments ? [['$trivia', dot(value, '$trivia')] as const] : [])])));
		const whole = binary(typeIs(given, 'bigint'), '||', call(dot(id('Number'), 'isSafeInteger'), given));
		return [
			otherPathGuard(path, value),
			unheldGuard(path, value, ['$value']),
			...(build.text === undefined ? [] : [when(typeIs(value, 'string'), ret(call(id(uses(identifierOf(build.text))), value))), when(typeIs(given, 'string'), built(build.text))]),
			...(build.integer === undefined ? [] : [when(whole, built(build.integer))]),
			...(build.float === undefined ? [] : [when(typeIs(given, 'number'), built(build.float))]),
			...BOOLEANS.flatMap((scalar) => (build[scalar] === undefined ? [] : [when(binary(given, '===', scalar === 'true' ? t.true : t.false), built(build[scalar]))])),
			noFormBuilds(path, [], value)
		];
	};

	do {
		grew = false;
		found.length = 0;
		slotFunctions = new Map();
		itemTypes = new Map();
		asked = [];
		slotItems = new Map();
		groupMembers = new Map();
		armFunctions = new Map();
		lackedFunctions = new Map();
		writtenCases = new Map();
		deps = new Map();
		pathFunctions = [];
		roots = [];
		root = { children: new Map() };
		for (const [path, row] of sorted(Object.entries(table.paths), ([path]) => path)) {
			if (!row.root) continue;
			const arms = row.arms.filter((arm) => arm.holders === undefined);
			const held = arms.filter((arm) => arm.builder === undefined && arm.seated !== undefined);
			if (held.length > 0 && held.length === arms.length) continue;
			const statements: Statement[] = [];
			const value = id('input');
			let generated = arms.length > 0;
			let type: TypeNode = neverType;
			let returns: RootReturn | undefined;
			try {
				if (held.length > 0) fail(`arm ${held[0]!.kind} builds only in its holder`);
				withNamesWritten(() => tracked(identifierOf(path), () => {
					statements.splice(0, statements.length, otherPathGuard(path, value));
					type = narrowedInput(pathInputType(path), [identifierOf(path)]);
					const results = arms.map((arm) => rootReturnType(path, arm));
					returns = undefined;
					if (results.every((result) => result !== undefined)) {
						const stated = results.some((result) => result.stated);
						wraps.set(path, results.flatMap((result) => result.wraps));
						const whole = union(results.map((result) => result.type));
						const names = nameParts?.path === path && nameParts.fold !== undefined ? nameParts : undefined;
						const plain = nameParts?.plain === path;
						returns = {
							type: plain ? typeRef(uses('StatedLeaf'), 'I', whole) : names === undefined ? whole : namesBuilt(names, typeRef(uses('NamesStated'), 'I', ...[names.qualifier, names.name].map((slot) => t.literalType(str(slot)))), whole),
							...(stated || plain || names !== undefined ? { input: statedInput(type, path) } : {})
						};
					}
					statements.push(...claimGuards(path, arms, value, false));
					if (row.builds !== undefined) {
						const built = (arm: PortableBuildArm): Consequence => {
							const name = armName(path, arm);
							return name === undefined ? noFormBuilds(path, [arm], value) : ret(call(id(name), value));
						};
						statements.push(...(scalarChoice(path, arms, value, built, noFormBuilds(path, arms, value)) ?? fail('a path that picks its arm by its value builds no scalar')));
						return;
					}
					for (const [i, arm] of arms.entries()) {
						const name = armName(path, arm);
						if (name === undefined) {
							generated = false;
							break;
						}
						const placed = placement(path, arm, rootPlacingsOf(path, arm), value, (given) => call(id(name), given), 'the root');
						const condition = i === arms.length - 1 ? lastPickOf(path, arm, value, false) : pickOf(path, arm, value, false);
						if (condition === undefined) {
							statements.push(...placed);
							break;
						}
						statements.push(when(condition, placed.length === 1 ? placed[0]! : block(...placed)));
						if (i === arms.length - 1) statements.push(noFormBuilds(path, arms, value));
					}
				}));
			} catch (error) {
				if (!(error instanceof Unfit)) throw error;
				failed.set(path, error);
				generated = false;
			}
			if (!generated) {
				const reason = failed.get(path) ?? arms.map((arm) => failed.get(armFunctionName(path, arm))).find((error) => error !== undefined);
				found.push([unfitRow(path, reason), undefined]);
				continue;
			}
			rooted(path, type, statements, returns);
		}
		for (const [path, build] of sorted(Object.entries(input.valueBuilds ?? {}), ([path]) => path)) {
			const { names, ...targets } = build;
			const untargeted = [...Object.values(targets), ...(names === undefined ? [] : [names.path])].find((target) => !roots.includes(identifierOf(target)));
			if (untargeted !== undefined) {
				found.push([{ code: 'portable-emit-unfit-slot', path, message: `its value builds as ${untargeted}, which has no build at the root` }, undefined]);
				continue;
			}
			tracked(identifierOf(path), () => (names === undefined ? rooted(path, pathInputType(path), valueChoice(path, targets, id('input'))) : namesRooted(path, names, valueChoice(path, targets, id('one')))));
		}
	} while (settle() || grew);
	const commentNodes: Statement[] = [];
	if (carriesComments)
		tracked('commentNodes', () => {
			const comment = id('comment');
			const unnamed = Object.entries(COMMENT_FORMS).flatMap(([form, chain]) => [form, ...chain]).find((path) => !input.vocabularyPaths.includes(path));
			if (unnamed !== undefined) throw new Error(`portable build: the comment forms name ${unnamed}, which is no path of the vocabulary`);
			for (const path of ['comment.line', 'comment.block']) {
				const read = Object.values(table.commentTexts?.[path] ?? {}).filter((text) => text.docStarts !== undefined);
				const starts = new Map(docStartsOf(table, path).map((start) => [JSON.stringify(start), start]));
				if (starts.size === 0) continue;
				const [close = '', ...others] = [...new Set(read.map((text) => text.close ?? ''))];
				if (others.length > 0) throw new Error(`portable build: the kinds of ${path} close with different marks, so no one test reads them`);
				const whole = id(close === '' ? 'text' : 'whole');
				const startsWith = (prefix: string): Expression => call(dot(whole, 'startsWith'), str(prefix));
				const tests = [...starts.values()].map(({ opens, unless }) => unless.reduce<Expression>((test, prefix) => binary(test, '&&', not(startsWith(prefix))), startsWith(opens)));
				const answer = ret(tests.reduce((either, test) => binary(either, '||', test)));
				commentNodes.push(constant(readsAsDocName(path), arrow('text', stringType, close === '' ? block(answer) : block(constant('whole', binary(id('text'), '+', str(close))), answer))));
			}
			const joined: string[] = [];
			const builtAt = (target: string, value: Expression) => call(id(uses(identifierOf(target))), obj([['$path', str(target)], ['$value', value]]));
			const cases = Object.entries(COMMENT_FORMS).flatMap(([form, chain]) => {
				const targets = chain.filter((path) => roots.includes(identifierOf(path)));
				if (form.startsWith('comment.line.doc') && targets[0] === 'comment.block.doc') joined.push(form);
				const nodesAs = (target: string): Expression => {
					if (target === form) return t.array(call(id(uses(identifierOf(target))), comment));
					const built = (value: Expression) => builtAt(target, value);
					const value = dot(comment, '$value');
					if (target === 'comment.block.doc' && form.startsWith('comment.line')) return t.array(built(call(id(uses('docBlock')), value)));
					if (target !== 'comment.line') return t.array(built(value));
					if (form === 'comment.html') {
						return t.array(built(call(id(uses('unmarkedHtml')), value)));
					}
					const lines = call(id(uses(form.startsWith('comment.block') ? 'blockLines' : 'commentLines')), value);
					return call(dot(lines, 'map'), arrow('line', stringType, block(ret(built(id('line'))))));
				};
				if (targets.length === 0) return [];
				const nodes = targets.length === 1 ? nodesAs(targets[0]!) : call(id(uses('firstWritten')), ...targets.map((target) => untyped([], nodesAs(target))));
				return [t.switchCase({ labels: str(form), statements: [ret(nodes)] })];
			});
			const choice = t.switchStatement({ value: paren(dot(comment, '$path')), body: t.switchBody(...cases, t.switchDefault({ statements: [unbuilt('$trivia', comment)] })) });
			const built = [...new Set([...armsByKind].flatMap(([kind, arms]) => arms.flatMap(([path, arm]) => (path.startsWith('comment') ? [] : [kind, ...(arm.mounted === undefined ? [] : [arm.mounted.holder])]))))];
			commentNodes.push(constant('isStructure', arrow('kind', numberType, block(kindSwitch(id('kind'), built.sort((a, b) => a - b))))));
			const nodesOf = arrow('comment', kinds.AnyKeyword as never, block(when(binary(dot(comment, '$path'), '===', id('undefined')), ret(t.array(comment))), choice));
			const joinsOf = (forms: readonly string[]) => arrow('path', stringType, block(ret(forms.map((form) => binary(id('path'), '===', str(form)) as Expression).reduce((either, test) => binary(either, '||', test) as Expression))));
			const blockOf = () => arrow('value', stringType, block(ret(builtAt('comment.block.doc', call(id(uses('docBlock')), id('value'))))));
			const joining = joined.length === 0 ? nodesOf : call(id(uses('joiningRuns')), joinsOf(joined), blockOf(), nodesOf);
			const layouts = table.slotLayouts;
			if (layouts !== undefined) {
				const labelled = (held: { readonly lines: readonly string[]; readonly bracket: readonly string[]; readonly ownBrackets: readonly string[] }) =>
					(['lines', 'bracket', 'ownBrackets'] as const).flatMap((layout) => (held[layout].length === 0 ? [] : [[held[layout], ret(str(layout))] as const]));
				const byPath = Object.entries(layouts.byPath).map(([slot, held]) => [[slot], switched('path', labelled(held), str, id('undefined'))] as const);
				commentNodes.push(constant('layoutOf', arrow('slot', stringType, block(switched('slot', [...labelled(layouts), ...byPath], str, id('undefined'))), undefined, [['path', stringType]])));
			}
			const lineEndKinds = [...new Set(Object.values(table.commentTexts ?? {}).flatMap((texts) => Object.entries(texts).flatMap(([kind, text]) => (text.lineEnd === true ? [Number(kind)] : []))))].sort((a, b) => a - b);
			if (layouts !== undefined) {
				commentNodes.push(constant('endsLine', arrow('kind', numberType, block(kindSwitch(id('kind'), lineEndKinds)))));
				commentNodes.push(constant('startsLine', arrow('kind', numberType, block(kindSwitch(id('kind'), layouts.lineKinds)))));
			}
			commentNodes.push(constant('commentNodes', layouts === undefined ? joining : call(id(uses('placingAbove')), joining, id('layoutOf'), id('endsLine'), obj([['frontOnly', layouts.frontOnly ? t.true : t.false], ['bracketsJoinLines', layouts.bracketsJoinLines ? t.true : t.false], ['startsLine', id('startsLine')]]))));
		});
	for (const [key, slots] of settled) deps.set(`${key}$Slots`, new Set([...slots].flatMap((slot) => [...(slotItems.get(key)?.get(slot) ?? []), ...[unheld.get(key)?.get(slot) ?? []].flat().map((group) => `${group}$Slots`)])));
	const placing = table.slotLayouts !== undefined;
	const live = new Set(pathFunctions.length === 0 ? roots : [...roots, 'counted', ...(placing ? ['placingBuilds'] : [])]);
	for (const name of live) for (const next of deps.get(name) ?? []) live.add(next);
	const isBuilt = ({ path }: PathCase): boolean => roots.includes(identifierOf(path));
	const steppedKinds = Object.entries(input.modifierSteps ?? {}).filter(([, { cases }]) => cases.some(isBuilt));
	if (steppedKinds.length > 0) for (const name of ['listing', 'steps', 'unstepped', 'ModifierSteps', 'PathBuild']) live.add(name);
	if (pathsOf(root).some((path) => !statedRoots.has(path) && takesNames(path))) live.add('StatedBuild');
	const slotsDeclarations = sorted([...settled].filter(([key]) => live.has(`${key}$Slots`)), ([key]) => key).map(([key, slots]) => slotsDeclaration(key, slots));
	const unions = new InternedUnions<TypeNode>('_I', String);
	const declared = (name: string, types: readonly TypeNode[]): Statement => t.typeAliasDeclaration({ name, value: union(types.length === 0 ? [neverType] : types) });
	const items = new Map(
		sorted([...itemTypes].filter(([name]) => live.has(name)), ([name]) => name).map(([name, { shared, own }]) => [name, declared(`${name}$Item`, [...(shared.length < 2 ? shared : [unions.nameOf(union(shared))]), ...own])] as const)
	);
	const kept = (functions: Functions): Statement[] => sorted([...functions].filter(([name]) => live.has(name)), ([name]) => name).flatMap(([name, statements]) => [items.get(name) ?? [], statements].flat());
	const helpers: readonly (readonly [string, Statement])[] = [
		['isNode', isNodeHelper],
		['missing', missingHelper],
		['unlisted', unlistedHelper],
		['onlyOf', onlyOfHelper],
		['dividedAt', dividedAtHelper],
		['unbranched', unbranchedHelper],
		['sitsIn', sitsInHelper],
		['withoutFlags', withoutFlagsHelper],
		['seated', seatedHelper],
		...namePartReaders(),
		['listed', listedHelper],
		['unseated', unseatedHelper],
		['untexted', untextedHelper],
		['unnumbered', unnumberedHelper],
		['unspelled', unspelledHelper],
		['withSpelled', withSpelledHelper],
		['noSpelling', noSpellingHelper]
	];

	const stepsOf = (kind: string, { values, cases, unbuilt, listed }: KindModifiers): readonly Statement[] => {
		const own = identifierOf(kind);
		const facts = [...Map.groupBy(values, ({ fact }) => fact).values()];
		const bitOf = (value: PathValue): number => 2 ** values.indexOf(value);
		const bitsOf = (held: readonly number[]): number => held.reduce((bits, at) => bits + 2 ** at, 0);
		const [state, names, build] = ['values', 'names', 'build'].map(id) as [Built<B['identifier']>, Built<B['identifier']>, Built<B['identifier']>];
		const parameters = { values: numberType, names: t.readonlyType(t.arrayType(stringType)), build: 'PathBuild' } as const;
		const taking = (body: Built<B['statementBlock']>, ...taken: (keyof typeof parameters)[]) => {
			const [first, ...more] = taken;
			return arrow(first!, parameters[first!], body, 'PathBuild', more.map((name) => [name, parameters[name]] as const));
		};
		const step = (next: Expression, listing: Expression): Expression => t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: call(id(`${own}$step`), next, listing) });
		const withValue = (value: PathValue): Expression => binary(state, '|', num(bitOf(value)));
		const widerOf = (value: PathValue): PathValue => values.find((wider) => wider.fact === value.fact && wider.beneath === undefined && wider.segment === value.beneath)!;
		const valueStep = ([value, ...others]: readonly PathValue[]): Expression =>
			others.length === 0 ? withValue(value!) : ternary(binary(paren(binary(state, '&', num(bitOf(widerOf(value!))))), '!==', num(0)), withValue(value!), valueStep(others));
		const built = cases.filter(isBuilt);
		const leadsOn = (wanted: readonly number[]): boolean => built.some(({ held }) => wanted.every((value) => held.includes(value)));
		const between = [...cases.filter((at) => !isBuilt(at)), ...unbuilt].filter(({ held }) => leadsOn(held));
		const reached = values.filter((_, place) => leadsOn([place])).sort((a, b) => Number(a.beneath === undefined) - Number(b.beneath === undefined));
		const bySegment = Map.groupBy(reached, ({ segment }) => segment);
		const offered = [...built, ...between];
		const refusing = built.filter(({ unlisted }) => unlisted !== undefined);
		if (refusing.length > 0) live.add('Unlisted');
		for (const { path, held } of offered) stepped.set(path, { kind, bits: bitsOf(held) });
		return [
			...between.filter(({ path }) => standsInTree(path)).map(({ path }) => constant(identifierOf(path), t.object())),
			constant(
				`${own}$path`,
				taking(
					block(
						t.switchStatement({
							value: paren(state),
							body: t.switchBody(
								...offered.map(({ path, held }) => t.switchCase({ labels: num(bitsOf(held)), statements: [ret(id(identifierOf(path)))] })),
								t.switchDefault({ statements: [ret(call(id('unstepped'), str(kind), state, t.array(...facts.map((fact) => t.array(...fact.map((value) => str(value.beneath === undefined ? value.segment : `${value.beneath}.${value.segment}`)))))))] })
							)
						})
					),
					'values'
				)
			),
			constant(
				`${own}$steps`,
				taking(
					block(ret(call(id('steps'), build, obj([...[...bySegment].map(([segment, held]) => [segment, step(valueStep(held), names)] as const), ...listed.map((name) => [name, step(state, t.array(t.spreadElement(names), str(name)))] as const)])))),
					'build',
					'values',
					'names'
				)
			),
			...(refusing.length === 0
				? []
				: [
						constant(
							`${own}$unlisted`,
							arrow(
								'values',
								numberType,
								block(
									t.switchStatement({
										value: paren(state),
										body: t.switchBody(
											...refusing.map(({ path, held, unlisted }) => t.switchCase({ labels: num(bitsOf(held)), statements: [ret(t.array(str(path), t.array(...unlisted!.map((name) => str(name)))))] })),
											t.switchDefault({ statements: [ret(id('undefined'))] })
										)
									})
								),
								union(['Unlisted', undefinedType])
							)
						)
					]),
			constant(
				`${own}$step`,
				taking(
					block(
						constant('build', call(id(`${own}$path`), state)),
						ret(ternary(binary(dot(names, 'length'), '===', num(0)), build, call(id(`${own}$steps`), call(id('listing'), build, names, ...(refusing.length === 0 ? [] : [call(id(`${own}$unlisted`), state)])), state, names)))
					),
					'values',
					'names'
				)
			),
			...between.filter(({ path }) => !standsInTree(path)).map(({ path, held }) => constant(identifierOf(path), call(id(`${own}$steps`), t.object(), num(bitsOf(held)), t.array())))
		];
	};
	const standsInTree = (path: string): boolean => path.split('.').reduce<Trie | undefined>((node, segment) => node?.children.get(segment), root) !== undefined;
	const stepped = new Map<string, { readonly kind: string; readonly bits: number }>();
	const stepFunctions = steppedKinds.flatMap(([kind, modifiers]) => stepsOf(kind, modifiers));
	const byPath = (name: string, rows: readonly (readonly [path: string, type: TypeNode])[]) =>
		t.interfaceDeclaration({ name, body: t.interfaceBody.curly({ members: rows.map(([path, type]) => t.propertySignature({ readonly: true, name: str(path), type: t.typeAnnotation(type) })) }) });
	const stepTypes = () => {
		const rows = steppedKinds.flatMap(([, modifiers]) => [...leadsOf(modifiers, (path) => stepped.has(path))]);
		const wrapped = (path: string): readonly (readonly [string, TypeNode])[] => {
			const byModifier = Map.groupBy(wraps.get(path) ?? [], ([modifier]) => modifier);
			return byModifier.size === 0 ? [] : [[path, objectTypeOf(sorted(byModifier, ([modifier]) => modifier).map(([modifier, held]) => [modifier, union([...new Map(held.map(([, wrapper]) => [String(wrapper), wrapper])).values()])]))]];
		};
		const leads = (next: (typeof rows)[number][1]): TypeNode => (next.length === 0 ? t.objectType() : objectTypeOf(sorted(next, ([segment]) => segment).map(([segment, path]) => [segment, t.literalType(str(path))] as const)));
		return [byPath('Builds', rows.filter(([path]) => roots.includes(identifierOf(path))).map(([path]) => [path, builtTypeOf(path) ?? t.typeQuery(id(identifierOf(path)))])), byPath('Leads', rows.map(([path, next]) => [path, leads(next)])), byPath('Wraps', rows.flatMap(([path]) => wrapped(path)))];
	};
	const beneath = (path: string, segment: string): string => (path === '' ? segment : `${path}.${segment}`);
	const members = (path: string, children: Iterable<readonly [string, Trie]>) => obj(sorted(children, ([segment]) => segment).map(([segment, child]) => [segment, surface(child, beneath(path, segment))] as const));
	const builtTypeOf = (path: string): TypeNode | undefined =>
		statedRoots.has(path) || !takesNames(path) ? undefined : typeRef('StatedBuild', t.typeQuery(id(identifierOf(path))), input.map, t.literalType(str(path)));
	const surfaceStepped = (path: string, { children }: Trie, { kind, bits }: { readonly kind: string; readonly bits: number }): Expression => {
		const [values, kinds] = [true, false].map((held) => [...children].filter(([segment]) => (stepped.get(beneath(path, segment))?.kind === kind) === held)) as [[string, Trie][], [string, Trie][]];
		const own = id(identifierOf(path));
		const built = call(id(`${identifierOf(kind)}$steps`), values.length === 0 ? own : call(dot(id('Object'), 'assign'), own, members(path, values)), num(bits), t.array());
		if (path !== kind) return kinds.length === 0 ? built : call(dot(id('Object'), 'assign'), built, members(path, kinds));
		const typed = paren(t.asExpression({ expression: built, type: typeRef('ModifierSteps', 'Builds', 'Leads', 'Wraps', input.map, t.literalType(str(path))) }));
		return kinds.length === 0 ? typed : call(dot(id('Object'), 'assign'), typed, members(path, kinds));
	};
	const surface = (node: Trie, path = ''): Expression => {
		const steps = stepped.get(path);
		if (steps !== undefined) return surfaceStepped(path, node, steps);
		const children = members(path, node.children);
		if (node.path === undefined) return children;
		const own = id(identifierOf(node.path));
		const type = builtTypeOf(node.path);
		const built = type === undefined ? own : paren(t.asExpression({ expression: own, type }));
		return node.children.size === 0 ? built : call(dot(id('Object'), 'assign'), built, children);
	};
	const clauseOf = (names: readonly string[]) => {
		const [first, ...rest] = names.map((name) => t.importSpecifier.name({ name }));
		return t.importClause(first === undefined ? t.namedImports() : t.namedImports(first, ...rest));
	};
	const aliasedClause = (names: readonly string[]) => {
		const [first, ...rest] = names.map((name) => t.importSpecifier.as({ export: name, name: foldAlias(name) }));
		return t.importClause(first === undefined ? t.namedImports() : t.namedImports(first, ...rest));
	};
	const typeImport = (names: readonly string[], source: string) => t.importStatement.clauseFrom({ typeOnly: true, importClause: clauseOf(names), source: str(source) });
	const foldNames = [...new Set(Object.values(input.folds ?? {}))].filter((name) => live.has(foldAlias(name))).sort();
	const narrowedNames = [...new Set(Object.values(input.narrowings))].filter((name) => live.has(name)).sort();
	const copyNames = narrowedNames.filter((name) => input.copies?.includes(name) === true);
	const memberNames = [...(live.has('FoldFacts') ? ['FoldFacts'] : []), ...narrowedNames.filter((name) => !copyNames.includes(name))];
	const surfaceNames = [...(Object.keys(input.narrowings).length === 0 ? [] : ['NarrowingMember']), ...['ModifierSteps', 'NamesBuilt', 'NamesFromText', 'NamesStated', 'RefuseNames', 'SeveralNames', 'SpreadNames', 'SupertypeSurface'].filter((name) => live.has(name))];
	const utilNames = VALUE_HELPERS.filter((name) => live.has(name));
	const wordNames = [...new Set(refusedWords.flatMap((list) => list?.name ?? []))].filter((name) => live.has(name));
	const valueImport = (names: readonly string[], source: string) => t.importStatement.clauseFrom({ importClause: clauseOf(names), source: str(source) });
	const header = t.comment.line(` ${GENERATED_HEADER_TEXT}`);
	const exported = t.exportStatementDefaultDeclaration({ content: constant('portableBuild', placing ? call(id('placingBuilds'), surface(root)) : surface(root)) });
	const program = t.program({
		statements:
			pathFunctions.length === 0
				? [exported.$trivia.leading(header)]
				: [
						t.importStatement.clauseFrom({ importClause: t.importClause(t.namedImports(t.importSpecifier.as({ export: 'ir', name: 'b' }))), source: str(input.imports.builders) }).$trivia.leading(header),
						typeImport(['ArmInput', 'BuildInput', 'NodeInput', 'PathInput', 'PathWords', 'StatedBuild', 'StatedInput', 'StatedLeaf', 'StructureInput', 'TailInput', 'Text', 'Unmapped', 'WrappedBuild'].filter((name) => live.has(name)), input.imports.vocabulary),
						typeImport([input.map, ...copyNames], input.imports.map),
						...(surfaceNames.length === 0 ? [] : [typeImport(surfaceNames, input.imports.surface)]),
						...(live.has('SupertypeSurface') ? [typeImport(['BoundByKindId'], input.imports.types)] : []),
						...(memberNames.length === 0 ? [] : [typeImport(memberNames, input.imports.internal)]),
						...(foldNames.length === 0
							? []
							: [t.importStatement.clauseFrom({ typeOnly: true, importClause: aliasedClause(foldNames), source: str(input.imports.types) })]),
						...(utilNames.length === 0 ? [] : [valueImport(utilNames, input.imports.utils)]),
						...(['Unlisted', 'PathBuild', 'SeatAgain'].some((name) => live.has(name)) ? [typeImport(['Unlisted', 'PathBuild', 'SeatAgain'].filter((name) => live.has(name)), input.imports.utils)] : []),
						...(wordNames.length === 0 ? [] : [valueImport(wordNames, input.imports.words)]),
						...(live.has('isNode')
							? [
									typeImport([input.node], input.imports.types),
									t.importStatement.clauseFrom({ importClause: t.importClause(t.namedImports(t.importSpecifier.as({ export: 'isNode', name: 'isAnyNode' }), ...(live.has('withSidesOf') ? [t.importSpecifier.name({ name: 'withSidesOf' })] : []))), source: str(input.imports.nodes) })
								]
							: []),
						...helpers.filter(([name]) => live.has(name)).map(([, helper]) => helper),
						...unions.aliases().map(([name, held]) => declared(name, [held])),
						...slotsDeclarations,
						...kept(slotFunctions),
						...kept(lackedFunctions),
						...kept(armFunctions),
						...pathFunctions,
						...(live.has('commentNodes') ? commentNodes : []),
						...(stepFunctions.length === 0 ? [] : [...stepTypes(), ...stepFunctions]),
						exported
					]
	});
	return { program, diagnostics: sorted([...new Map(found.filter(([, at]) => at === undefined || live.has(at)).map(([diagnostic]) => [JSON.stringify(diagnostic), diagnostic])).values()], ({ path }) => path) };
}

export function emitPortableBuild(builders: B, input: PortableEmitInput<PortableBuildTable>, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { program, diagnostics } = emitPortableModule(builders, input, pin, kinds);
	return { root: program, diagnostics: diagnostics.map((diagnostic) => ({ ...diagnostic, module: 'src/portable/build.ts' as const })) };
}
