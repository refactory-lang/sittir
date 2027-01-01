import type { MergeEntry } from '../dsl/primitives/merge.ts';
import { foldDifference, heldFoldDifference, heldFoldShape, slotKindsInLayout, withSlotNames, type HeldFoldShape, type MergeShape } from '../compiler/merge-shape.ts';
import {
	childFields,
	fieldHoldsOnly,
	fieldHosts,
	fieldRenameIssue,
	fieldWrapIssue,
	isWrapSite,
	renamedField,
	wrapHosts,
	type FieldRename,
	type FieldRequest,
	type FieldWrap,
	type FieldWrapTarget,
	type LiteralSplit,
	type RelaxSite,
	type Split
} from '../dsl/bind.ts';
import { matchesWordShape } from '../util/word-matcher.ts';
import type { Lead } from '../dsl/verbs/effects.ts';
import { fieldThrough, isEnrichedField, OPAQUE_RULES, optionalContentOf, supertypesOf, symbolNames, unwrapPrec } from '../dsl/rule-patterns.ts';
import { copyBaseOf } from '../dsl/automatic-variants.ts';
import { fieldRules, isRecord, type GrammarRecord } from '@semmetree/model/rule-patterns';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { isPrecWrapper } from '../types/runtime-shapes.ts';
import type { EvaluatedGrammar, RawGrammar } from '../compiler/types.ts';
import { isEnrichGroupLiftSymbol } from '../dsl/transform/transform-path.ts';
import { groupLiftNames, isGroupLiftReference, isVisibleGroupAlias } from '../dsl/annotations.ts';
import { type BindingFacts, type ClaimFact, type LiteralText, type SlotFact, type RefinedClaim, type SlotModel, WILDCARD, isNamedSlot, literalClaimOf } from './facts.ts';
import { type ModelSlot } from '@semmetree/model/node-model-portable';
import { type GrammarRoutes, type SlotRoute, concreteKinds, formsOf, modelNode, namesEvery, slotFor, slotTargets, readsByKind } from './routes.ts';
import { boundKindName, camel } from './names.ts';
import { type BoundNaming, boundNameCollisions } from './vocabulary.ts';
import { deriveLeads } from './leads.ts';
import { symbolFactsOf, type SymbolSource } from '../dsl/rule-patterns.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { predictedEntriesOf, renameAwareSymbolSource } from '../dsl/symbol-table.ts';

export type GrammarBindingsEdit = { readonly field: string };

export interface GrammarBindingsPatch {
	readonly path: string;
	readonly edit: GrammarBindingsEdit;
}

export interface GrammarBindings {
	readonly patches: ReadonlyMap<string, readonly (readonly GrammarBindingsPatch[])[]>;
	readonly renames: Readonly<Record<string, string>>;
	readonly merges: readonly MergeEntry[];
	readonly leads: readonly Lead[];
	readonly splits: readonly Split[];
}

export interface GrammarBindingsResidue {
	readonly cause: string;
	readonly row: string;
}

export interface GrammarBindingsReport {
	readonly claims: number;
	readonly slots: number;
	readonly aliases: Readonly<Record<string, string>>;
	readonly fieldRenames: readonly FieldRename[];
	readonly fieldWraps: readonly FieldWrap[];
	readonly realizedKinds: readonly string[];
	readonly realizedByParent: readonly string[];
	readonly realizedSlots: readonly string[];
	readonly implicitSlots: readonly string[];
	readonly residue: readonly GrammarBindingsResidue[];
}

export interface GrammarBindingsInput {
	readonly file: string;
	readonly facts: BindingFacts;
	readonly base: RawGrammar;
	readonly wordMatcher: RegExp | undefined;
	readonly layerRules: EvaluatedGrammar['rules'];
	readonly vocabSlots: ReadonlyMap<string, ReadonlySet<string>>;
	readonly naming: BoundNaming;
	readonly routes: Pick<GrammarRoutes, 'slots' | 'vocabOf' | 'claims'>;
	readonly model: SlotModel;
}

export const slotFieldName = (slot: string): string => slot.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function relaxedFamilyOf(model: SlotModel, rules: Readonly<Record<string, unknown>>, kind: string, literal: LiteralText): ReadonlySet<string> {
	const through = fieldThrough(rules, rules[kind], literal.field, new Set([kind])) ?? [];
	const slot = [through[through.length - 1] ?? kind, kind].flatMap((holder) => modelNode(model, holder)?.slots ?? []).find((held) => held.name === literal.field);
	return new Set(slot?.contextualKeywords?.[literal.leaf] ?? []);
}

function admitsDisplay(rules: Readonly<Record<string, unknown>>, rule: unknown, display: string, word: string, entered: Set<string>): boolean {
	if (!isRecord(rule)) return false;
	if (isPrecWrapper(rule as { type: string })) return admitsDisplay(rules, rule.content, display, word, entered);
	const optional = optionalContentOf(rule as { readonly type: string });
	if (optional !== undefined) return admitsDisplay(rules, optional, display, word, entered);
	if (rule.type === 'CHOICE') return Array.isArray(rule.members) && rule.members.some((m) => admitsDisplay(rules, m, display, word, entered));
	if (rule.type === 'ALIAS') return rule.named === true && rule.value === display && admitsDisplay(rules, rule.content, word, word, entered);
	if (rule.type !== 'SYMBOL' || typeof rule.name !== 'string') return false;
	if (rule.name === display) return true;
	if (!isParserHiddenName(rule.name) || entered.has(rule.name)) return false;
	return admitsDisplay(rules, rules[rule.name], display, word, entered.add(rule.name));
}

function relaxSitesOf(rules: Readonly<Record<string, unknown>>, word: string, family: ReadonlySet<string>, texts: readonly string[]): RelaxSite[] {
	const sites: RelaxSite[] = [];
	for (const [kind, body] of Object.entries(rules)) {
		const walk = (rule: unknown, path: readonly string[], within?: { readonly path: readonly string[]; readonly rule: unknown }): void => {
			if (!isRecord(rule)) return;
			if (isPrecWrapper(rule as { type: string })) return walk(rule.content, path);
			if (rule.type === 'FIELD' && typeof rule.name === 'string') return walk(rule.content, [...path, `${rule.name}:`]);
			if (SINGLE.has(rule.type as string)) return walk(rule.content, [...path, '0']);
			if (rule.type !== 'SEQ' && rule.type !== 'CHOICE') return;
			const members = Array.isArray(rule.members) ? (rule.members as unknown[]) : [];
			const optional = optionalContentOf(rule as { readonly type: string });
			if (optional !== undefined && members.includes(optional)) return walk(optional, [...path, String(members.indexOf(optional))]);
			if (rule.type === 'CHOICE') {
				const site = (optional === undefined ? within : undefined) ?? { path, rule };
				const byDisplay = new Map<string, Set<string>>();
				for (const m of members) {
					if (isRecord(m) && m.type === 'ALIAS' && m.named === true && typeof m.value === 'string' && isRecord(m.content) && m.content.type === 'STRING' && typeof m.content.value === 'string') {
						byDisplay.set(m.value, (byDisplay.get(m.value) ?? new Set()).add(m.content.value));
					}
				}
				for (const [display, held] of byDisplay) {
					const at = site.path.length === 0 ? '.' : site.path.join('/');
					if ([...family].every((text) => held.has(text)) && texts.some((text) => !held.has(text)) && admitsDisplay(rules, site.rule, display, word, new Set()) && !sites.some((s) => s.kind === kind && s.path === at && s.display === display)) sites.push({ kind, path: at, display });
				}
				members.forEach((m, i) => walk(m, [...path, String(i)], site));
				return;
			}
			members.forEach((m, i) => walk(m, [...path, String(i)]));
		};
		walk(body, []);
	}
	return sites;
}

const SEVERAL_FIELDS = 'placement reaches a kind through several fields';
const SINGLE = new Set(['OPTIONAL', 'REPEAT', 'REPEAT1', 'FIELD', 'TOKEN', 'IMMEDIATE_TOKEN', 'ALIAS']);

interface ReferenceField {
	readonly name: string;
	readonly whole: boolean;
}

interface PlacedStep {
	readonly kind: string;
	readonly field: ReferenceField | undefined;
}

interface PlacedSplit {
	readonly kind: string;
	readonly within: readonly string[];
	readonly as: string;
	readonly steps: readonly PlacedStep[];
	readonly literal?: LiteralSplit;
}

function reachesThroughHidden(rules: Readonly<Record<string, unknown>>, rule: unknown, child: string, entered: Set<string>): boolean {
	if (Array.isArray(rule)) return rule.some((r) => reachesThroughHidden(rules, r, child, entered));
	if (!isRecord(rule) || (OPAQUE_RULES.has(rule.type) && !isEnrichedField(rule))) return false;
	if (rule.type === 'ALIAS' && rule.named === true && rule.value === child) return true;
	if (rule.type !== 'SYMBOL' || typeof rule.name !== 'string') return Object.values(rule).some((v) => reachesThroughHidden(rules, v, child, entered));
	if (rule.name === child) return true;
	if (!isParserHiddenName(rule.name) || isEnrichGroupLiftSymbol(rule) || entered.has(rule.name)) return false;
	entered.add(rule.name);
	return reachesThroughHidden(rules, rules[rule.name], child, entered);
}

function aliasSourceOf(rule: unknown, display: string): string | undefined {
	if (Array.isArray(rule)) {
		for (const member of rule) {
			const found = aliasSourceOf(member, display);
			if (found !== undefined) return found;
		}
		return undefined;
	}
	if (!isRecord(rule)) return undefined;
	if (rule.type === 'ALIAS' && rule.named === true && rule.value === display && isRecord(rule.content) && rule.content.type === 'SYMBOL' && typeof rule.content.name === 'string') return rule.content.name;
	for (const value of Object.values(rule)) {
		const found = aliasSourceOf(value, display);
		if (found !== undefined) return found;
	}
	return undefined;
}

function supertypesBetween(
	rules: Readonly<Record<string, unknown>>,
	supertypes: ReadonlySet<string>,
	owner: string,
	child: string,
	entered: ReadonlySet<string> = new Set()
): readonly string[] | undefined {
	if (reachesThroughHidden(rules, rules[owner], child, new Set())) return [];
	for (const supertype of supertypes) {
		if (supertype === owner || entered.has(supertype) || !reachesThroughHidden(rules, rules[owner], supertype, new Set())) continue;
		const rest = supertypesBetween(rules, supertypes, supertype, child, new Set([...entered, owner]));
		if (rest !== undefined) return [supertype, ...rest];
	}
	return undefined;
}

function fieldOfReference(rules: Readonly<Record<string, unknown>>, owner: string, child: string): ReferenceField | undefined | 'several' {
	const fields = fieldRules(rules[owner]).filter((f) => !isEnrichedField(f) && reachesThroughHidden(rules, f.content, child, new Set()));
	const field = fields.at(-1);
	if (field === undefined) return undefined;
	if (fields.some((f) => f.name !== field.name)) return 'several';
	const content = unwrapPrec(field.content);
	return { name: field.name, whole: isRecord(content) && ((content.type === 'SYMBOL' && content.name === child) || (content.type === 'ALIAS' && content.value === child)) };
}

function placedStepsOf(
	rules: Readonly<Record<string, unknown>>,
	stop: ReadonlySet<string>,
	kind: string,
	within: readonly string[],
	shownRuleOf: (name: string) => string | undefined
): readonly PlacedStep[] | 'several' {
	const owner = within[within.length - 1]!;
	const claimed = [...within.slice(0, -1).toReversed(), kind];
	const reading = (name: string): string => shownRuleOf(name) ?? name;
	const between = claimed.flatMap((k, i) => [...(supertypesBetween(rules, stop, reading(i === 0 ? owner : claimed[i - 1]!), k) ?? []), k]);
	const kinds = between.filter((k, i) => i === between.length - 1 || !liftedIn(rules[reading(i === 0 ? owner : between[i - 1]!)], k));
	const steps = kinds.map((k, i) => ({ kind: k, field: fieldOfReference(rules, reading(i === 0 ? owner : kinds[i - 1]!), k) }));
	return steps.some((step) => step.field === 'several') ? 'several' : (steps as PlacedStep[]);
}

function liftedIn(rule: unknown, kind: string): boolean {
	if (Array.isArray(rule)) return rule.some((r) => liftedIn(r, kind));
	if (!isRecord(rule)) return false;
	return (rule.name === kind && isGroupLiftReference(rule)) || Object.values(rule).some((v) => liftedIn(v, kind));
}

function isUnionSlotMember(model: SlotModel, owner: string, kind: string): boolean {
	return (model.get(owner)?.slots ?? []).some((slot) => slot.kinds.length > 1 && slot.kinds.includes(kind));
}

interface SlotShape {
	readonly list: boolean;
	readonly holds: ReadonlySet<string>;
}

function slotShape(model: SlotModel, slot: ModelSlot): SlotShape {
	const single = !slot.multiple && slot.kinds.length === 1 && slot.terminals.length === 0 ? model.get(slot.kinds[0]!) : undefined;
	if (single?.modelType === 'list') return { list: true, holds: new Set(single.elementKinds) };
	return { list: slot.multiple, holds: new Set([...slot.kinds, ...slot.terminals.map((text) => JSON.stringify(text))]) };
}

function isMintedField(rules: GrammarRecord, form: string, field: string, stop: ReadonlySet<string>): boolean {
	const fields = fieldHosts(rules, form, field, stop).flatMap((host) => fieldRules(rules[host]).filter((rule) => rule.name === field));
	return fields.length > 0 && fields.every(isEnrichedField);
}

function formFieldRenames(
	model: SlotModel,
	owner: string,
	from: string,
	to: string,
	minted: (form: string, field: string) => boolean
): readonly FieldRename[] | string {
	const forms = formsOf(model, owner).filter((form) => model.get(form)?.modelType !== 'supertype');
	const slotsOf = (form: string): readonly ModelSlot[] => model.get(form)?.slots ?? [];
	const claimed = forms.flatMap((form) => slotsOf(form).filter((slot) => slot.name === from).map((slot) => slotShape(model, slot)));
	const [first] = claimed;
	if (first === undefined) return 'field is not on the owner';
	if (claimed.some((other) => other.list !== first.list)) return 'a form holds the slot in another shape';
	const held = new Set(claimed.flatMap((shape) => [...shape.holds]));
	const renames: FieldRename[] = [];
	for (const form of forms) {
		const own = slotsOf(form).find((slot) => slot.name === from);
		const holders = own !== undefined ? [own] : slotsOf(form).filter((slot) => [...slotShape(model, slot).holds].some((kind) => held.has(kind)));
		if (holders.some((slot) => slotShape(model, slot).list !== first.list)) return 'a form holds the slot in another shape';
		if (holders.length > 1) return 'a form holds the slot in several fields';
		const [holder] = holders;
		if (holder !== undefined && own === undefined && !minted(form, holder.name)) return 'a form holds the slot only under a field the grammar names otherwise';
		if (holder !== undefined && holder.name !== to) renames.push({ owner: form, from: holder.name, to });
	}
	return renames;
}

const targetKey = (r: FieldRequest): string =>
	'from' in r ? `${r.owner}\u0000field:${r.from}` : `${r.owner}\u0000${'token' in r.target ? `token:${r.target.token}` : `symbol:${r.target.symbol}`}`;
const fieldKey = (r: FieldRequest): string => `${r.owner}\u0000${'from' in r ? r.to : r.field}`;

function sameShapeAs(
	kinds: readonly string[],
	slots: readonly SlotFact[],
	routed: ReadonlyMap<string, readonly SlotRoute[]>,
	model: SlotModel,
	symbols: SymbolSource,
	boundName?: (slot: ModelSlot) => string | undefined
): readonly string[] {
	const readAsKind = new Set(slots.flatMap((m) => (m.route === 'kind' ? [m.kind] : [])));
	const supplied = (kind: string): string =>
		[
			...new Set([
				...(routed.get(kind) ?? []).map((m) => (m.route === 'kind' && m.spelled === true && m.modifier !== true ? `${m.name}=${m.kind}` : m.name)),
				...(model.get(kind)?.slots ?? []).flatMap((slot) => (slot.registered === true ? [slot.propertyName] : [])),
				...slots.flatMap((m) => {
					const dropped = m.route === 'dropped' && m.owner === kind && m.token === undefined ? slotFor(model, model.get(kind)?.slots ?? [], m) : undefined;
					return dropped === undefined ? [] : [`-${dropped.propertyName}`];
				})
			])
		]
			.sort()
			.join('\0');
	const [first, ...rest] = kinds;
	if (first === undefined) return [];
	const same = (kind: string): boolean => !readAsKind.has(first) && !readAsKind.has(kind) && symbols.isTerminal(kind) === symbols.isTerminal(first) && supplied(kind) === supplied(first);
	const group = [first];
	for (const kind of rest) if (same(kind) && (boundName === undefined || foldsInShape([...group, kind], model, boundName))) group.push(kind);
	return group;
}

function mergeShapeOf(model: SlotModel, kind: string, boundName: (slot: ModelSlot) => string | undefined): MergeShape | undefined {
	const node = model.get(kind);
	if (node?.templateLayout === undefined || node.slots.some((slot) => boundName(slot) === undefined)) return undefined;
	const slotNamed = (name: string): ModelSlot | undefined => node.slots.find((each) => each.name === name);
	const kindsOf = (name: string): readonly string[] => {
		const slot = slotNamed(name);
		return slot === undefined ? [] : [...concreteKinds(model, slot.kinds), ...slot.terminals.map((text) => JSON.stringify(text))];
	};
	return {
		kind,
		slots: node.slots.map((slot) => ({ name: boundName(slot)!, required: slot.required, multiple: slot.multiple || slot.chain?.list === true, ...(slot.minimum === undefined ? {} : { minimum: slot.minimum }) })),
		template: withSlotNames(node.templateLayout, (name) => {
			const slot = slotNamed(name);
			return slot === undefined ? name : boundName(slot)!;
		}),
		slotKinds: slotKindsInLayout(node.templateLayout, kindsOf)
	};
}

function foldsInShape(kinds: readonly string[], model: SlotModel, boundName: (slot: ModelSlot) => string | undefined): boolean {
	const shapes = kinds.flatMap((kind) => mergeShapeOf(model, kind, boundName) ?? []);
	return shapes.length === kinds.length && foldDifference(shapes) === undefined;
}

function withoutHeldFoldDifferences(groups: ReadonlyMap<string, readonly string[]>, model: SlotModel, boundName: (slot: ModelSlot) => string | undefined): ReadonlyMap<string, readonly string[]> {
	const settled = new Map(groups);
	const foldOf = new Map([...groups].flatMap(([path, kinds]) => (kinds.length > 1 ? kinds.map((kind) => [kind, path] as const) : [])));
	const shapeOf = (kind: string): HeldFoldShape =>
		heldFoldShape(
			kind,
			(model.get(kind)?.slots ?? []).flatMap((slot) =>
				slot.kinds.flatMap((held) => (foldOf.has(held) ? [{ slot: boundName(slot) ?? slot.name, fold: foldOf.get(held)!, kind: held }] : []))
			)
		);
	for (const [path, kinds] of groups) {
		const kept = kinds.reduce<readonly string[]>((group, kind) => (heldFoldDifference([...group, kind].map(shapeOf)) === undefined ? [...group, kind] : group), []);
		if (kept.length < kinds.length) return withoutHeldFoldDifferences(settled.set(path, kept), model, boundName);
	}
	return settled;
}

function fieldRequestsOf(
	input: GrammarBindingsInput,
	{ checks, stop, ruleNames }: { readonly checks: GrammarRecord; readonly stop: ReturnType<typeof supertypesOf>; readonly ruleNames: ReadonlySet<string> },
	left: (cause: string, row: string) => void
): { readonly fieldRenames: readonly FieldRename[]; readonly fieldWraps: readonly FieldWrap[]; readonly realizedSlots: readonly string[]; readonly implicitSlots: readonly string[] } {
	const { facts, vocabSlots, routes, model } = input;
	const layer = input.layerRules as unknown as GrammarRecord;
	const realizedSlots: string[] = [];
	const candidates: { row: string; request: FieldRequest; group?: string; flag?: true }[] = [];
	const named = facts.slots.filter(isNamedSlot);
	const targets = slotTargets(model, readsByKind(model, facts.claims, input.naming));
	for (const m of named) {
		const row = `${m.owner}.${m.name}`;
		const paths = targets(m);
		if (paths.length > 0 && paths.every((path) => vocabSlots.get(path)?.has(m.name) === false)) {
			left('slot not in the vocabulary', row);
			continue;
		}
		const to = slotFieldName(m.name);
		if (m.route === 'kind') {
			realizedSlots.push(row);
			continue;
		}
		if (m.route === 'nested') {
			left('nested route', row);
			continue;
		}
		if (m.route === 'presence' && m.anchor !== undefined) {
			realizedSlots.push(row);
			continue;
		}
		if (m.route === 'presence' && m.via.length > 0) {
			left('token reached through a child', row);
			continue;
		}
		if (m.route === 'rename' && (m.anchor !== null || m.adjacent !== undefined)) {
			left('positional child', row);
			continue;
		}
		if (m.route === 'rename' && m.field !== null) {
			if (named.some((other) => other.route === 'nested' && other.owner === m.owner && other.name === m.name && other.via[0]?.field === m.field)) {
				left('the slot reads through a form the field holds', row);
				continue;
			}
			if (m.kind !== null || m.after !== null) {
				left('field shared by several slots', row);
				continue;
			}
			if (model.get(m.owner)?.modelType === 'supertype') {
				const renames = formFieldRenames(model, m.owner, m.field, to, (form, field) => isMintedField(layer, form, field, stop));
				if (typeof renames === 'string') left(renames, row);
				else if (renames.length === 0) realizedSlots.push(row);
				else for (const request of renames) candidates.push({ row, request, group: row });
				continue;
			}
			if (to === m.field || (m.modifier === true && m.token !== undefined && !fieldHoldsOnly(checks, m.owner, m.field, { token: m.token })) || !namesEvery(m, facts.claims.flatMap((claim, index) => (claim.kind === m.owner ? [{ vocab: claim.vocab, index }] : [])), (path, name) => vocabSlots.get(path)?.has(name) === true)) {
				realizedSlots.push(row);
				continue;
			}
			candidates.push({ row, request: { owner: m.owner, from: m.field, to }, ...(m.modifier === true ? { flag: true as const } : {}) });
			continue;
		}
		const target = m.route === 'presence' ? { token: m.token } : m.kind !== null ? { symbol: m.kind } : null;
		if (m.route === 'rename' && m.kind === null && m.after !== null) {
			left('positional child', row);
			continue;
		}
		const where = childFields(checks, m.owner, target);
		const child = target !== null && 'symbol' in target ? target.symbol : undefined;
		if (child !== undefined && where.fields.length === 0 && where.unfielded && isUnionSlotMember(model, m.owner, child)) {
			realizedSlots.push(row);
			continue;
		}
		if (where.arm) {
			left('the child is an arm of the owner, not a slot', row);
			continue;
		}
		if (where.fields.length === 0 && !where.unfielded) {
			left(target !== null && 'token' in target ? 'token is not on the owner outside a token' : 'child is not on the owner', row);
			continue;
		}
		if (where.fields.length > 1 || (where.fields.length === 1 && where.unfielded)) {
			left('child sits in several fields', row);
			continue;
		}
		if (where.fields.length === 1) {
			const field = where.fields[0]!;
			if (field === to || (m.modifier === true && target !== null && !fieldHoldsOnly(checks, m.owner, field, target))) {
				realizedSlots.push(row);
				continue;
			}
			if (where.mixed) {
				left('field shared by several slots', row);
				continue;
			}
			candidates.push({ row, request: { owner: m.owner, from: field, to }, ...(m.modifier === true ? { flag: true as const } : {}) });
			continue;
		}
		if (target === null) {
			left('wildcard child with no field', row);
			continue;
		}
		candidates.push({ row, request: { owner: m.owner, field: to, target }, ...(m.modifier === true ? { flag: true as const } : {}) });
	}
	const implicitSlots: string[] = [];
	const implicitRows = new Set<string>();
	const routed = new Set(named.map((m) => `${m.owner}.${m.name}`));
	for (const [owner, vocab] of routes.vocabOf) {
		for (const slot of vocabSlots.get(vocab) ?? []) {
			const child = slotFieldName(slot);
			const row = `${owner}.${slot}`;
			if (routed.has(row) || !ruleNames.has(child)) continue;
			const where = childFields(checks, owner, { symbol: child });
			if (!where.unfielded || where.fields.length > 0) continue;
			if (where.arm) {
				left('implicit route: the child is an arm of the owner, not a slot', row);
				continue;
			}
			implicitRows.add(row);
			candidates.push({ row, request: { owner, field: child, target: { symbol: child } } });
		}
	}

	const copiesShownAs = shownCopiesByKind(model);
	candidates.push(
		...candidates.flatMap((candidate) =>
			(copiesShownAs.get(candidate.request.owner) ?? []).map((owner) => ({ ...candidate, request: { ...candidate.request, owner }, group: candidate.group ?? candidate.row }))
		)
	);
	const copied = new Set(candidates.flatMap(({ row, group }) => (group === undefined ? [] : [row])));
	for (const candidate of candidates) if (candidate.group === undefined && copied.has(candidate.row)) candidate.group = candidate.row;

	const renamedTo = slotNamesOf(model, candidates.map(({ request }) => request));
	const storagesByAccessor = new Map<string, Set<string>>();
	for (const node of model.values())
		for (const slot of node.slots) {
			const to = renamedTo.get(slot);
			const accessor = to === undefined ? slot.propertyName : camel(to);
			(storagesByAccessor.get(accessor) ?? storagesByAccessor.set(accessor, new Set()).get(accessor)!).add(slot.storage);
		}
	const keepsLayerName = ({ request, flag }: (typeof candidates)[number]): boolean => {
		const storage = flag === true ? slotOfRequest(model, request)?.storage : undefined;
		return storage !== undefined && [...(storagesByAccessor.get(camel(fieldOfRequest(request))) ?? [])].some((held) => held !== storage);
	};
	for (const candidate of candidates) if (keepsLayerName(candidate)) realizedSlots.push(candidate.row);
	const requested = candidates.filter((candidate) => !keepsLayerName(candidate));

	const distinct = (key: (r: FieldRequest) => string, value: (r: FieldRequest) => string): Map<string, Set<string>> => {
		const n = new Map<string, Set<string>>();
		for (const c of requested) (n.get(key(c.request)) ?? n.set(key(c.request), new Set()).get(key(c.request))!).add(value(c.request));
		return n;
	};
	const slotsOfTarget = distinct(targetKey, fieldKey);
	const targetsOfField = distinct(fieldKey, targetKey);
	const refuse = (cause: string, row: string): void => left(implicitRows.has(row) ? `implicit route: ${cause}` : cause, row);
	const refusedGroups = new Set<string>();
	const refuseCandidate = (cause: string, { row, group }: (typeof candidates)[number]): void => {
		if (group !== undefined) {
			if (refusedGroups.has(group)) return;
			refusedGroups.add(group);
		}
		refuse(cause, row);
	};
	const together = (candidate: (typeof candidates)[number]) => (c: (typeof candidates)[number]): boolean =>
		c !== candidate && (candidate.group === undefined || c.group !== candidate.group);
	let accepted = requested.filter((candidate) => {
		const { request } = candidate;
		if (slotsOfTarget.get(targetKey(request))!.size > 1) {
			refuseCandidate('one child or token feeds several slots', candidate);
			return false;
		}
		if (targetsOfField.get(fieldKey(request))!.size > 1) {
			refuseCandidate('two fields route to one slot', candidate);
			return false;
		}
		return true;
	});
	accepted = accepted.filter((c) => c.group === undefined || !refusedGroups.has(c.group));
	const issues = new Map<(typeof candidates)[number], string>();
	for (let changed = true; changed; ) {
		changed = false;
		const batch = accepted.map((c) => c.request);
		for (const candidate of accepted.slice()) {
			if (!accepted.includes(candidate)) continue;
			const { request } = candidate;
			const issue = 'from' in request ? fieldRenameIssue(checks, request, batch) : fieldWrapIssue(checks, request, batch);
			if (issue === undefined) continue;
			issues.set(candidate, issue);
			accepted = accepted.filter(together(candidate));
			changed = true;
		}
	}
	for (const [candidate, issue] of issues) refuseCandidate(issue, candidate);
	const fieldRenames: FieldRename[] = [];
	const fieldWraps: FieldWrap[] = [];
	const applied = new Set<string>();
	const realizedGroups = new Set<string>();
	for (const { row, request, group } of accepted) {
		if (group === undefined || !realizedGroups.has(group)) (implicitRows.has(row) ? implicitSlots : realizedSlots).push(row);
		if (group !== undefined) realizedGroups.add(group);
		if (applied.has(targetKey(request))) continue;
		applied.add(targetKey(request));
		if ('from' in request) fieldRenames.push(request);
		else fieldWraps.push(request);
	}
	return { fieldRenames, fieldWraps, realizedSlots, implicitSlots };
}

const fieldOfRequest = (request: FieldRequest): string => ('from' in request ? request.to : request.field);

function slotsHolding(model: SlotModel, owner: string, target: FieldWrapTarget): readonly ModelSlot[] {
	return (model.get(owner)?.slots ?? []).filter((slot) => ('token' in target ? slot.terminals.includes(target.token) : slot.kinds.includes(target.symbol)));
}

function slotOfRequest(model: SlotModel, request: FieldRequest): ModelSlot | undefined {
	const slots = model.get(request.owner)?.slots ?? [];
	return ('from' in request ? slots.find((slot) => slot.name === request.from) : slotsHolding(model, request.owner, request.target)[0]) ?? slots.find((slot) => slot.name === fieldOfRequest(request));
}

function splitSlotsOf(model: SlotModel, requests: readonly FieldRequest[]): ReadonlySet<ModelSlot> {
	const named = new Map<ModelSlot, number>();
	const split = new Set<ModelSlot>();
	for (const request of requests) {
		const slot = slotOfRequest(model, request);
		if (slot === undefined) continue;
		named.set(slot, (named.get(slot) ?? 0) + 1);
		if ('from' in request) continue;
		const holding = slotsHolding(model, request.owner, request.target);
		if (holding.length > 1 || slot.kinds.length + slot.terminals.length > 1) for (const each of [slot, ...holding]) split.add(each);
	}
	for (const [slot, count] of named) if (count > 1) split.add(slot);
	return split;
}

function slotNamesOf(model: SlotModel, requests: readonly FieldRequest[]): ReadonlyMap<ModelSlot, string> {
	return new Map(
		requests.flatMap((request) => {
			const slot = slotOfRequest(model, request);
			return slot === undefined ? [] : [[slot, fieldOfRequest(request)] as const];
		})
	);
}

export function deriveGrammarBindings(input: GrammarBindingsInput): {
	bindings: GrammarBindings;
	report: GrammarBindingsReport;
	diagnostics: readonly GrammarDiagnostic[];
} {
	const { facts, base, vocabSlots, routes, model } = input;
	const symbols = renameAwareSymbolSource({
		...symbolFactsOf(base),
		kindEntries: predictedEntriesOf(base.predictedKinds)
	});
	const rules = base.rules as Record<string, unknown>;
	const ruleNames = new Set(Object.keys(rules));
	const shownRuleOf = (name: string): string | undefined => (ruleNames.has(name) ? name : aliasSourceOf(rules, name));
	const sited = (within: readonly string[]): boolean => within.every((w, i) => (i === within.length - 1 ? ruleNames.has(w) : shownRuleOf(w) !== undefined));
	const checks = { ...base, rules } as unknown as GrammarRecord;
	const stop = supertypesOf(checks);
	const residue: GrammarBindingsResidue[] = [];
	const left = (cause: string, row: string): void => {
		residue.push({ cause, row });
	};
	const claims = routes.claims;
	const placed = (c: RefinedClaim): boolean => c.within.length > 0;
	const placesByTest = (c: RefinedClaim): boolean =>
		placed(c) && c.refines === null && c.refinement === 'predicate' && !claims.some((other) => other.kind === c.kind && other.refinement === null && other.within.join('/') === c.within.join('/'));
	const naming = new Map<string, RefinedClaim>();
	for (const c of claims)
		if (
			c.refinement === null &&
			c.part === undefined &&
			c.kind !== null &&
			c.kind !== WILDCARD &&
			c.toplevel &&
			!placed(c) &&
			!naming.has(c.kind)
		)
			naming.set(c.kind, c);
	const kindsOfPath = new Map<string, string[]>();
	const unpatchableOfPath = new Map<string, string[]>();
	for (const [kind, c] of naming) {
		const into = ruleNames.has(kind) ? kindsOfPath : unpatchableOfPath;
		(into.get(c.vocab) ?? into.set(c.vocab, []).get(c.vocab)!).push(kind);
	}
	const fieldResidue: GrammarBindingsResidue[] = [];
	const { fieldRenames, fieldWraps, realizedSlots, implicitSlots } = fieldRequestsOf(input, { checks, stop, ruleNames }, (cause, row) => {
		fieldResidue.push({ cause, row });
	});
	const applied = [...fieldRenames, ...fieldWraps];
	const boundNames = slotNamesOf(model, applied);
	const split = splitSlotsOf(model, applied);
	const boundName = (slot: ModelSlot): string | undefined => (split.has(slot) ? undefined : (boundNames.get(slot) ?? slot.name));
	const mergedOfPath = withoutHeldFoldDifferences(
		new Map([...kindsOfPath].map(([path, kinds]) => [path, sameShapeAs(kinds, facts.slots, routes.slots, model, symbols, boundName)])),
		model,
		boundName
	);
	const mergedByNameOfPath = new Map(
		[...kindsOfPath].map(([path, kinds]) => [path, sameShapeAs(kinds, facts.slots, routes.slots, model, symbols)])
	);
	for (const path of new Set([...kindsOfPath.keys(), ...unpatchableOfPath.keys()])) {
		const kinds = kindsOfPath.get(path) ?? [];
		const merged = mergedOfPath.get(path) ?? [];
		const unpatchable = unpatchableOfPath.get(path) ?? [];
		if (kinds.length + unpatchable.length < 2 || (merged.length === kinds.length && unpatchable.length === 0)) continue;
		const groups = [merged.join(' + '), ...kinds.filter((kind) => !merged.includes(kind))].filter((g) => g !== '');
		left(
			'claimed kinds not merged',
			`${path}: ${groups.join(' | ')}${unpatchable.length > 0 ? `; not a base rule: ${unpatchable.join(', ')}` : ''}`
		);
	}

	const renames: Record<string, string> = {};
	const aliases: Record<string, string> = {};
	const realizedKinds: string[] = [];
	const realizedByParent: string[] = [];
	const wanted: { kind: string; to: string; row: string }[] = [];
	const wantedAliases: { kind: string; to: string; row: string }[] = [];
	const placedSplits: PlacedSplit[] = [];
	const wordMatcher = input.wordMatcher;
	const wordLeaves = new Set(base.word === null ? [] : [base.word]);
	const literalDiagnostics: GrammarDiagnostic[] = [];
	const refuseLiteral = (row: string, literal: LiteralText): void => {
		const reason = wordLeaves.has(literal.leaf)
			? `${literal.texts.filter((text) => !matchesWordShape(text, wordMatcher)).join(', ')} is not word-shaped`
			: `${literal.leaf} is not the grammar's word or an alias of it`;
		literalDiagnostics.push({
			scope: 'grammar',
			code: 'literal-split-not-keyword',
			severity: 'fail',
			grammar: base.name,
			message: `${input.file}: the claim ${row} names its kind by the text of ${literal.leaf}, which cannot become a keyword: ${reason}`,
			canProceed: false,
			details: { file: input.file, claim: row, leaf: literal.leaf, texts: literal.texts, reason }
		});
	};
	const literalSplitAt = (c: RefinedClaim, kind: string, within: readonly string[], literal: LiteralText, as: string): PlacedSplit | string => {
		if (!ruleNames.has(kind) || !sited(within)) return 'placed claim';
		const absent = c.absent.flatMap((field) => {
			const through = fieldThrough(rules, rules[kind], field, new Set([kind]), (symbol) => !isEnrichGroupLiftSymbol(symbol));
			return through === undefined ? [] : [{ field, through }];
		});
		if (absent.length !== c.absent.length) return 'negated field is not a field of the split kind';
		const steps = placedStepsOf(rules, stop, kind, within, shownRuleOf);
		if (steps === 'several') return SEVERAL_FIELDS;
		const family = relaxedFamilyOf(input.model, rules, kind, literal);
		const relax = family.size === 0 || base.word === null ? [] : relaxSitesOf(input.layerRules as Readonly<Record<string, unknown>>, base.word, family, literal.texts);
		return { kind, within, as, steps, literal: { ...literal, absent, relax } };
	};
	const mintedLiterals: { c: RefinedClaim; kind: string; literal: LiteralText; row: string }[] = [];
	for (const c of claims) {
		const row = `${c.kind ?? '(group)'} → ${c.vocab}`;
		if (c.part !== undefined) {
			realizedByParent.push(row);
			continue;
		}
		const kind = c.kind;
		const literal = c.refines === null && kind !== null && kind !== WILDCARD ? literalClaimOf(c) : undefined;
		if (literal !== undefined && kind !== null) {
			if (!wordLeaves.has(literal.leaf) || !literal.texts.every((text) => matchesWordShape(text, wordMatcher))) {
				refuseLiteral(row, literal);
				continue;
			}
			if (!placed(c) && !ruleNames.has(kind)) {
				mintedLiterals.push({ c, kind, literal, row });
				continue;
			}
			if (!placed(c)) {
				left('literal split names no site', row);
				continue;
			}
			const split = literalSplitAt(c, kind, c.within, literal, boundKindName(c.vocab, isParserHiddenName(kind), input.naming));
			if (typeof split === 'string') {
				left(split, row);
				continue;
			}
			placedSplits.push(split);
			realizedKinds.push(row);
			continue;
		}
		if (placed(c) && c.kind !== null && c.kind === base.word) {
			literalDiagnostics.push({
				scope: 'grammar',
				code: 'placed-claim-on-word',
				severity: 'fail',
				grammar: base.name,
				message: `${input.file}: the claim ${row} places a claim on the grammar's word '${c.kind}'; a word has no kind of its own to split by position`,
				canProceed: false,
				details: { file: input.file, claim: row, word: c.kind, within: c.within }
			});
			continue;
		}
		if (c.refinement !== null && !placesByTest(c)) {
			left(`${c.refinement} refinement`, row);
			continue;
		}
		if (c.kind === null || c.kind === WILDCARD) {
			left(placed(c) ? 'wildcard placement' : 'wildcard claim', row);
			continue;
		}
		if (!ruleNames.has(c.kind) && !(placed(c) && shownRuleOf(c.kind) !== undefined)) {
			left('not a base rule', row);
			continue;
		}
		const to = boundKindName(c.vocab, isParserHiddenName(c.kind), input.naming);
		if (placed(c)) {
			if (!sited(c.within)) {
				left('placed claim', row);
				continue;
			}
			const steps = placedStepsOf(rules, stop, c.kind, c.within, shownRuleOf);
			if (steps === 'several') {
				left(SEVERAL_FIELDS, row);
				continue;
			}
			if (steps.length > 1 && fieldOfReference(rules, c.within[c.within.length - 1]!, c.within[c.within.length - 2] ?? c.kind) === undefined) {
				left('placement container has no slot name', row);
				continue;
			}
			if (!placedSplits.some((split) => split.kind === c.kind && split.as === to && split.within.join('/') === c.within.join('/'))) placedSplits.push({ kind: c.kind, within: c.within, as: to, steps });
			realizedKinds.push(row);
			continue;
		}
		if (!c.toplevel) {
			left('nested claim', row);
			continue;
		}
		if (naming.get(c.kind) !== c) {
			left('kind named by an earlier claim', row);
			continue;
		}
		const merged = mergedOfPath.get(c.vocab) ?? [];
		if (!merged.includes(c.kind)) {
			left('kind kept apart by its shape', row);
			continue;
		}
		const mergedByName = mergedByNameOfPath.get(c.vocab) ?? [];
		if (merged.length === 1 && mergedByName.length > 1) {
			const shapeless = mergedByName.filter((kind) => mergeShapeOf(model, kind, boundName) === undefined);
			left(
				shapeless.length === 0
					? 'kinds of one path differ in shape, so each keeps its grammar name'
					: shapeless.every((kind) => model.get(kind)?.templateLayout === undefined)
						? 'the model holds no template layout for a kind of one path, so each keeps its grammar name'
						: 'field edits split a slot of a kind of one path, so each keeps its grammar name',
				row
			);
			continue;
		}
		if (merged.length > 1) {
			wantedAliases.push({ kind: c.kind, to, row });
			continue;
		}
		if (to === c.kind) {
			realizedKinds.push(row);
			continue;
		}
		wanted.push({ kind: c.kind, to, row });
	}
	for (const { c, kind, literal, row } of mintedLiterals) {
		const sites = placedSplits.filter((split) => split.literal === undefined && split.as === kind);
		const at = sites.map((site) => literalSplitAt(c, site.kind, site.within, literal, boundKindName(c.vocab, isParserHiddenName(kind), input.naming)));
		const refused = sites.length === 0 ? 'literal split names no site' : at.find((split): split is string => typeof split === 'string');
		if (refused !== undefined) {
			left(refused, row);
			continue;
		}
		placedSplits.push(...at.filter((split): split is PlacedSplit => typeof split !== 'string'));
		realizedKinds.push(row);
	}
	for (let changed = true; changed; ) {
		changed = false;
		const leaving = new Set(wanted.map((w) => w.kind));
		const taken = (to: string): boolean => ruleNames.has(to) && !leaving.has(to);
		for (const w of wanted.slice()) {
			const clash = taken(w.to) || wanted.some((o) => o !== w && o.to === w.to) || wantedAliases.some((a) => a.to === w.to);
			if (!clash) continue;
			wanted.splice(wanted.indexOf(w), 1);
			left('name taken', `${w.row} (${w.to})`);
			changed = true;
		}
		for (const a of wantedAliases.slice()) {
			if (!ruleNames.has(a.to)) continue;
			wantedAliases.splice(wantedAliases.indexOf(a), 1);
			if (!taken(a.to)) left('alias target names a base rule renamed away (a merge)', `${a.row} (${a.to})`);
			else if (a.kind === a.to || symbolNames(rules[a.to]).has(a.kind)) realizedByParent.push(`${a.row} (${a.to})`);
			else left('alias target taken', `${a.row} (${a.to})`);
			changed = true;
		}
	}
	for (const w of wanted) {
		renames[w.kind] = w.to;
		realizedKinds.push(w.row);
	}
	for (const a of wantedAliases) {
		aliases[a.kind] = a.to;
		realizedKinds.push(a.row);
	}

	const splits: Split[] = placedSplits.map((split) => {
		const owner = split.within[split.within.length - 1]!;
		const ownerName = Object.hasOwn(renames, owner) ? renames[owner]! : Object.hasOwn(aliases, owner) ? aliases[owner]! : owner;
		const first = split.steps[0]?.field;
		const cloneName = (kind: string, i: number): string | null => {
			if (i === split.steps.length - 1 || stop.has(kind)) return null;
			return i === 0 && first?.whole === true ? `${ownerName}_${first.name}` : `${kind}_${ownerName}`;
		};
		const source = shownRuleOf(split.kind);
		const copies = source === split.kind ? undefined : source;
		return {
			owner,
			path: split.steps.map(({ kind, field }, i) => ({ field: field?.name ?? null, kind: Object.hasOwn(aliases, kind) ? aliases[kind]! : kind, as: cloneName(kind, i) })),
			as: split.as,
			...(copies === undefined ? {} : { copies }),
			...(split.literal === undefined ? {} : { literal: split.literal })
		};
	});
	residue.push(...fieldResidue);

	const layerField = (owner: string, field: string): string => renamedField(fieldRenames.filter((rename) => rename.owner === owner), field);
	const layerSplits = splits.map((split): Split => {
		if (split.literal === undefined) return split;
		const source = split.path[split.path.length - 1]!.kind;
		const { field, absent } = split.literal;
		return {
			...split,
			literal: {
				...split.literal,
				field: layerField(source, field),
				absent: absent.map((a) => ({ ...a, field: layerField(a.through[a.through.length - 1] ?? source, a.field) }))
			}
		};
	});
	const layerRules = Object.fromEntries(Object.keys(rules).map((name) => [name, input.layerRules[name]]));
	const patches = grammarBindingsPatches({ ...checks, rules: layerRules }, fieldRenames, fieldWraps);
	const placedClaims = facts.claims.filter((c): c is ClaimFact & { readonly kind: string; readonly place: string } => c.kind !== null && c.place !== undefined);
	const places = Object.fromEntries(placedClaims.map(({ kind, place }) => [kind, place]));
	const merges = mergesOf(aliases, places);
	const ambiguousPlaces = Object.keys(places).flatMap((kind): GrammarDiagnostic[] => {
		const claims = placedClaims.filter((claim) => claim.kind === kind);
		const names = [...new Set(claims.map(({ place }) => place))];
		if (names.length < 2) return [];
		return [{
			scope: 'grammar',
			code: 'place-ambiguous',
			severity: 'fail',
			grammar: base.name,
			ownerKind: kind,
			message: `the claims of ${kind} name its narrowing ${names.join(' and ')}; a kind has one`,
			canProceed: false,
			details: { kind, names, lines: claims.map(({ line }) => line) }
		}];
	});
	const placeDiagnostics = placedClaims
		.filter(({ kind }) => !Object.hasOwn(aliases, kind))
		.map(({ kind, place, line }): GrammarDiagnostic => ({
			scope: 'grammar',
			code: 'place-without-merge',
			severity: 'fail',
			grammar: base.name,
			ownerKind: kind,
			message: `the claim of ${kind} names the narrowing ${place}, but no other kind is shown under its path; the name tells apart the kinds of one path`,
			canProceed: false,
			details: { kind, place, line }
		}));
	const { leads, diagnostics: leadDiagnostics } = deriveLeads({ file: input.file, base, facts, naming: input.naming });
	const collisionDiagnostics = boundNameCollisions(vocabSlots.keys(), input.naming).map(
		({ name, kind, other }): GrammarDiagnostic => ({
			scope: 'grammar',
			code: 'bound-name-collision',
			severity: 'fail',
			grammar: base.name,
			ownerKind: kind,
			message: `the vocabulary kind ${kind} binds as ${name}, which ${other} already binds as`,
			canProceed: false,
			details: { name, kind, other }
		})
	);
	const diagnostics = [...collisionDiagnostics, ...placeDiagnostics, ...ambiguousPlaces, ...leadDiagnostics, ...literalDiagnostics];
	return {
		bindings: { patches, renames, merges, leads, splits: layerSplits },
		diagnostics,
		report: {
			claims: facts.claims.length,
			slots: facts.slots.length,
			aliases,
			fieldRenames,
			fieldWraps,
			realizedKinds,
			realizedByParent,
			realizedSlots,
			implicitSlots,
			residue
		}
	};
}

function shownCopiesByKind(model: SlotModel): ReadonlyMap<string, readonly string[]> {
	const copyBase = copyBaseOf(Object.fromEntries([...model.values()].flatMap((node) => (node.splitFrom == null ? [] : [[node.kind, node.splitFrom] as const]))));
	const copies = new Map<string, string[]>();
	for (const { kind, shownAs } of model.values()) {
		const source = copyBase(kind);
		if (source !== kind && shownAs.includes(source)) (copies.get(source) ?? copies.set(source, []).get(source)!).push(kind);
	}
	return copies;
}

function mergesOf(aliases: Readonly<Record<string, string>>, places: Readonly<Record<string, string>>): readonly MergeEntry[] {
	const kindsOf = new Map<string, string[]>();
	for (const [kind, name] of Object.entries(aliases)) kindsOf.set(name, [...(kindsOf.get(name) ?? []), kind]);
	return [...kindsOf].map(([name, kinds]) => {
		const placed = kinds.filter((kind) => Object.hasOwn(places, kind));
		return { name, kinds, ...(placed.length === 0 ? {} : { places: Object.fromEntries(placed.map((kind) => [kind, places[kind]!])) }) };
	});
}

export function grammarBindingsPatches(
	grammar: GrammarRecord,
	renames: readonly FieldRename[],
	wraps: readonly FieldWrap[]
): Map<string, GrammarBindingsPatch[][]> {
	const rules = (isRecord(grammar.rules) ? grammar.rules : {}) as Record<string, unknown>;
	const stop = supertypesOf(grammar);
	const renamesAt = byHost(renames, (rename) => fieldHosts(rules, rename.owner, rename.from, stop));
	const wrapsAt = byHost(wraps, (wrap) => wrapHosts(rules, wrap, stop));
	const fieldNameAt = (host: string, name: string): string => renamedField(renamesAt.get(host) ?? [], name);
	const wrapAt = (host: string, rule: GrammarRecord): FieldWrap | undefined => wrapsAt.get(host)?.find((wrap) => isWrapSite(rule, wrap.target));
	const fieldEditAt = (host: string, rule: GrammarRecord, wrappable: boolean): GrammarBindingsEdit | undefined => {
		const wrap = wrappable ? wrapAt(host, rule) : undefined;
		if (wrap !== undefined) return { field: wrap.field };
		if (rule.type !== 'FIELD' || typeof rule.name !== 'string') return undefined;
		const name = fieldNameAt(host, rule.name);
		return name === rule.name ? undefined : { field: name };
	};

	const liftNames = groupLiftNames(rules);
	const roots = Object.keys(rules).filter((name) => !liftNames.has(name));

	const fieldPatches = new Map<string, GrammarBindingsPatch[]>();
	const reached = new Set<string>();
	for (const root of roots) {
		const fields: GrammarBindingsPatch[] = [];
		const walk = (rule: unknown, site: WalkSite): void => {
			if (!isRecord(rule)) return;
			if (isPrecWrapper(rule as { type: string })) return walk(rule.content, site);
			const edit = fieldEditAt(site.host, rule, site.wrappable);
			if (edit !== undefined) fields.push({ path: pathText(site.fieldPath), edit });
			const wrapped = site.wrappable && wrapAt(site.host, rule) !== undefined;
			if (isGroupLiftReference(rule)) {
				const name = rule.name as string;
				if (reached.has(name)) return;
				reached.add(name);
				return walk(rules[name], { host: name, wrappable: true, fieldPath: site.fieldPath });
			}
			if (isVisibleGroupAlias(rule)) return walk(rule.content, { ...site, wrappable: false });
			const child = (fieldPath: readonly number[], index: number): WalkSite => ({
				host: site.host,
				wrappable: site.wrappable && !wrapped && !OPAQUE_RULES.has(rule.type) && rule.type !== 'ALIAS',
				fieldPath: [...fieldPath, index]
			});
			if (Array.isArray(rule.members)) rule.members.forEach((member, index) => walk(member, child(site.fieldPath, index)));
			else if (SINGLE.has(rule.type as string)) walk(rule.content, child(site.fieldPath, 0));
		};
		walk(rules[root], { host: root, wrappable: true, fieldPath: [] });
		const top = unwrapPrec(rules[root]);
		if (fields.length > 0) fieldPatches.set(root, pathMode(top, fields));
	}
	const unreached = [...liftNames].filter((name) => !reached.has(name) && hasFieldEdit(rules[name], name, true));
	if (unreached.length > 0) throw new Error(`edited group lifts no rule reaches: ${unreached.join(', ')}`);

	function hasFieldEdit(rule: unknown, host: string, wrappable: boolean): boolean {
		if (Array.isArray(rule)) return rule.some((r) => hasFieldEdit(r, host, wrappable));
		if (!isRecord(rule)) return false;
		if (fieldEditAt(host, rule, wrappable) !== undefined) return true;
		const inner = wrappable && wrapAt(host, rule) === undefined && !OPAQUE_RULES.has(rule.type) && rule.type !== 'ALIAS';
		return Object.values(rule).some((value) => hasFieldEdit(value, host, inner));
	}

	return new Map(
		[...fieldPatches.keys()]
			.sort()
			.map((kind) => [kind, [fieldPatches.get(kind)!]])
	);
}

interface WalkSite {
	readonly host: string;
	readonly wrappable: boolean;
	readonly fieldPath: readonly number[];
}

function byHost<T>(requests: readonly T[], hosts: (request: T) => readonly string[]): Map<string, T[]> {
	const out = new Map<string, T[]>();
	for (const request of requests) for (const host of hosts(request)) (out.get(host) ?? out.set(host, []).get(host)!).push(request);
	return out;
}

const pathText = (path: readonly number[]): string => (path.length === 0 ? '.' : path.join('/'));

function pathMode(top: unknown, patches: readonly GrammarBindingsPatch[]): GrammarBindingsPatch[] {
	if (!isRecord(top) || top.type === 'SEQ' || patches.some((p) => p.path.includes('/') || p.path === '.')) return [...patches];
	const length = Array.isArray(top.members) ? top.members.length : 1;
	return patches.map((p) => ({ ...p, path: String(Number(p.path) - length) }));
}
