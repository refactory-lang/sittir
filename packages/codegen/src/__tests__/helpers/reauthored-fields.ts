import { isContainerType, isPrecWrapperType, isWrapperType } from '../../types/runtime-shapes.ts';

export type FieldContents = Map<string, Set<string>>;

const IGNORED_KEYS = new Set(['id', 'metadata', 'annotations', 'inline']);

const contentKey = (rule: unknown): string =>
	JSON.stringify(rule, (key, value) => (IGNORED_KEYS.has(key) ? undefined : value));

export function fieldContentsOf(rule: unknown, out: FieldContents = new Map()): FieldContents {
	if (Array.isArray(rule)) rule.forEach((r) => fieldContentsOf(r, out));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (r.type === 'FIELD') {
			const name = r.name as string;
			if (!out.has(name)) out.set(name, new Set());
			out.get(name)!.add(contentKey(r.content));
		}
		Object.values(r).forEach((v) => fieldContentsOf(v, out));
	}
	return out;
}

export function contentKeysOf(rule: unknown, out: Set<string> = new Set()): Set<string> {
	if (Array.isArray(rule)) rule.forEach((r) => contentKeysOf(r, out));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (typeof r.type === 'string') out.add(contentKey(rule));
		Object.values(r).forEach((v) => contentKeysOf(v, out));
	}
	return out;
}

export interface FieldVerdict {
	readonly renamed: readonly string[];
	readonly dropped: readonly string[];
	readonly unfielded: readonly string[];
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

export function judgeFields(
	upstream: FieldContents,
	kept: FieldContents,
	unfielded: ReadonlySet<string> = new Set(),
	renames: ReadonlyMap<string, string> = new Map()
): FieldVerdict {
	const renamed: string[] = [];
	const dropped: string[] = [];
	const accounted: string[] = [];
	for (const [name, contents] of upstream) {
		if (kept.has(name)) continue;
		const to = renames.get(name);
		if (to !== undefined) {
			if (kept.has(to)) renamed.push(`${name} -> ${to}`);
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
		else dropped.push(name);
	}
	return { renamed, dropped, unfielded: accounted };
}
