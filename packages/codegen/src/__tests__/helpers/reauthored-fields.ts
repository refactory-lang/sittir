import { isContainerType, isWrapperType } from '../../types/runtime-shapes.ts';
import { isPrecWrapperType } from '@semmetree/model/runtime-shapes';
import { copyBaseOf, type CopyBase } from '../../dsl/automatic-variants.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import { sourceChain } from '../../dsl/conflict-resolutions.ts';
import type { RuleCause, WitnessFormItem } from '../../dsl/primitives/rule-cause.ts';

export type FieldContents = Map<string, Set<string>>;

const IGNORED_KEYS = new Set(['id', 'metadata', 'annotations', 'inline']);

const sameName: CopyBase = (name) => name;

const contentKey = (rule: unknown, baseOf: CopyBase): string =>
	JSON.stringify(rule, function (this: Readonly<Record<string, unknown>>, key, value: unknown) {
		if (IGNORED_KEYS.has(key)) return undefined;
		return key === 'name' && this.type === 'SYMBOL' && typeof value === 'string' ? baseOf(value) : value;
	});

export function fieldContentsOf(rule: unknown, out: FieldContents = new Map(), baseOf: CopyBase = sameName): FieldContents {
	if (Array.isArray(rule)) rule.forEach((r) => fieldContentsOf(r, out, baseOf));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (r.type === 'FIELD') {
			const name = r.name as string;
			if (!out.has(name)) out.set(name, new Set());
			out.get(name)!.add(contentKey(r.content, baseOf));
		}
		Object.values(r).forEach((v) => fieldContentsOf(v, out, baseOf));
	}
	return out;
}

export function contentKeysOf(rule: unknown, out: Set<string> = new Set(), baseOf: CopyBase = sameName): Set<string> {
	if (Array.isArray(rule)) rule.forEach((r) => contentKeysOf(r, out, baseOf));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (typeof r.type === 'string') out.add(contentKey(rule, baseOf));
		Object.values(r).forEach((v) => contentKeysOf(v, out, baseOf));
	}
	return out;
}

export interface FieldVerdict {
	readonly renamed: readonly string[];
	readonly dropped: readonly string[];
	readonly unfielded: readonly string[];
	readonly refused: readonly string[];
}

export interface FieldEditSite {
	readonly path: string;
	readonly form: string;
	readonly name?: string;
}

export function fieldPathsOf(rule: unknown, path = '', out: Map<string, Set<string>> = new Map()): Map<string, Set<string>> {
	if (rule === null || typeof rule !== 'object') return out;
	const r = rule as { readonly type?: unknown; readonly name?: unknown; readonly content?: unknown; readonly members?: readonly unknown[] };
	if (typeof r.type !== 'string') return out;
	const at = (step: number): string => (path === '' ? String(step) : `${path}/${step}`);
	if (isPrecWrapperType(r.type)) return fieldPathsOf(r.content, path, out);
	if (isContainerType(r.type)) {
		r.members?.forEach((member, i) => fieldPathsOf(member, at(i), out));
		return out;
	}
	if (r.type === 'FIELD' && typeof r.name === 'string') {
		if (!out.has(r.name)) out.set(r.name, new Set());
		out.get(r.name)!.add(path);
	}
	return isWrapperType(r.type) ? fieldPathsOf(r.content, at(0), out) : out;
}

export function recordedRenames(upstream: unknown, sites: readonly FieldEditSite[]): Map<string, string> {
	const renames = new Map<string, string>();
	for (const [name, paths] of fieldPathsOf(upstream)) {
		const to = sites.find((site) => site.form === 'field' && site.name !== undefined && site.name !== name && paths.has(site.path))?.name;
		if (to !== undefined) renames.set(name, to);
	}
	return renames;
}

const LEAF_TYPES = new Set(['SYMBOL', 'STRING', 'PATTERN']);

function leavesOf(contents: Iterable<string>): Set<string> {
	const keys = contentKeysOf([...contents].map((content): unknown => JSON.parse(content)));
	return new Set([...keys].filter((key) => LEAF_TYPES.has((JSON.parse(key) as { readonly type: string }).type)));
}

const leafOf = (item: WitnessFormItem): string => (typeof item === 'string' ? `STRING ${item}` : `SYMBOL ${item.symbol}`);

function leafTextOf(key: string): string {
	const leaf = JSON.parse(key) as { readonly type: string; readonly value?: string; readonly name?: string };
	return `${leaf.type} ${leaf.type === 'STRING' ? leaf.value : leaf.name}`;
}

function shownBy(forms: readonly (readonly WitnessFormItem[])[], contents: ReadonlySet<string>): boolean {
	if (forms.length === 0) return false;
	const shown = new Set(forms.flatMap((form) => form.map(leafOf)));
	return [...leavesOf(contents)].every((key) => shown.has(leafTextOf(key)));
}

function holds(destination: ReadonlySet<string> | undefined, contents: ReadonlySet<string>, moved: boolean): boolean {
	if (destination === undefined) return false;
	if (!moved) return true;
	const held = leavesOf(destination);
	return [...leavesOf(contents)].every((leaf) => held.has(leaf));
}

export function judgeFields(
	upstream: FieldContents,
	kept: FieldContents,
	unfielded: ReadonlySet<string> = new Set(),
	renames: ReadonlyMap<string, string> = new Map(),
	moved: ReadonlySet<string> = new Set(),
	refusedForms: readonly (readonly WitnessFormItem[])[] = []
): FieldVerdict {
	const renamed: string[] = [];
	const dropped: string[] = [];
	const accounted: string[] = [];
	const refused: string[] = [];
	for (const [name, contents] of upstream) {
		if (kept.has(name)) continue;
		const to = renames.get(name);
		if (to !== undefined) {
			if (holds(kept.get(to), contents, moved.has(name))) renamed.push(`${name} -> ${to}`);
			else dropped.push(name);
			continue;
		}
		if ([...contents].every((c) => unfielded.has(c))) {
			accounted.push(name);
			continue;
		}
		const replacement = [...kept].find(
			([added, addedContents]) => !upstream.has(added) && [...contents].every((c) => addedContents.has(c))
		);
		if (replacement) renamed.push(`${name} -> ${replacement[0]}`);
		else if (shownBy(refusedForms, contents)) refused.push(name);
		else dropped.push(name);
	}
	return { renamed, dropped, unfielded: accounted, refused };
}

const symbolsOf = (rule: unknown, out = new Set<string>()): Set<string> => {
	if (Array.isArray(rule)) rule.forEach((r) => symbolsOf(r, out));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (r.type === 'SYMBOL') out.add(r.name as string);
		Object.values(r).forEach((v) => symbolsOf(v, out));
	}
	return out;
};

export function droppedFieldsOf(raw: Pick<RawGrammar, 'rules' | 'ruleCauses' | 'patchSites' | 'stages' | 'splitFrom' | 'derivationRecords'>): string[] {
	const upstream = raw.stages?.raw.grammar.rules ?? {};
	const baseOf = copyBaseOf(raw.splitFrom);
	return Object.entries(raw.ruleCauses ?? {}).flatMap(([name, declaration]) => {
		if (declaration.kind !== 'reauthored' || !(name in upstream)) return [];
		const kept: FieldContents = new Map();
		const pending = [name];
		const seen = new Set(pending);
		for (let rule = pending.pop(); rule !== undefined; rule = pending.pop()) {
			fieldContentsOf(raw.rules[rule], kept, baseOf);
			for (const ref of symbolsOf(raw.rules[rule])) {
				if (seen.has(ref) || !(ref in raw.rules) || (ref in upstream && raw.ruleCauses?.[ref]?.kind !== 'reauthored')) continue;
				seen.add(ref);
				pending.push(ref);
			}
		}
		const literalPatched = new Set((raw.patchSites ?? []).filter((site) => site.form === 'literal').map((site) => site.ownerKind));
		const unfielded = new Set<string>();
		if ([...seen].some((rule) => literalPatched.has(rule))) for (const rule of seen) contentKeysOf(raw.rules[rule], unfielded, baseOf);
		const ownOrMinted = (rule: string): boolean => {
			const chain = sourceChain(rule, raw.derivationRecords?.sourceEdges ?? {});
			return chain.includes(name) || (chain.length === 1 && seen.has(rule) && !(rule in upstream));
		};
		const declared = recordedRenames(
			upstream[name],
			Object.entries(declaration.fields ?? {}).map(([path, to]) => ({ path, form: 'field' as const, name: to }))
		);
		const renames = new Map([
			...(raw.patchSites ?? []).flatMap((site) => (site.form === 'field' && site.renames !== undefined && site.name !== undefined && ownOrMinted(site.ownerKind) ? site.renames.map((from) => [from, site.name!] as const) : [])),
			...declared
		]);
		const moved = new Set(declared.keys());
		const formsOf = (cause: RuleCause): readonly (readonly WitnessFormItem[])[] =>
			declaration.causes.filter((declared) => declared.cause === cause).flatMap((declared) => declared.witnesses ?? []).filter((witness) => witness.kind === name).map((witness) => witness.form);
		const held = new Set([...leavesOf([...seen].map((rule) => contentKey(raw.rules[rule], baseOf)))].map(leafTextOf));
		const refusedForms = [...formsOf('accepts-invalid-syntax'), ...formsOf('semantic-gap').map((form) => form.filter((item) => !held.has(leafOf(item))))];
		return judgeFields(fieldContentsOf(upstream[name]), kept, unfielded, renames, moved, refusedForms).dropped.map((field) => `${name}.${field}`);
	});
}
