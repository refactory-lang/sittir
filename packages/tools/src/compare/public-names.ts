import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript6';
import { repoTreeNamed, type RepoTree } from './repo-tree.ts';

export const NAME_GROUPS = ['kinds', 'build', 'strictBuild', 'guards'] as const;

export type NameGroup = (typeof NAME_GROUPS)[number];

export interface Accessor {
	readonly name: string;
	readonly returns: string;
}

type Surface = 'build' | 'strictBuild';

export type PublicNames = Readonly<Record<NameGroup, readonly string[]>> & {
	readonly callable: Readonly<Record<Surface, readonly string[]>>;
	readonly accessors: Readonly<Record<string, readonly Accessor[]>>;
};

interface NameChange {
	readonly removed: readonly string[];
	readonly added: readonly string[];
}

interface AccessorChange extends NameChange {
	readonly kinds: readonly string[];
}

interface CallChange {
	readonly noLongerCallable: readonly string[];
	readonly nowCallable: readonly string[];
}

export interface NamesComparison {
	readonly names: Readonly<Record<NameGroup, NameChange>>;
	readonly calls: Readonly<Record<Surface, CallChange>>;
	readonly goneKinds: readonly string[];
	readonly newKinds: readonly string[];
	readonly accessors: readonly AccessorChange[];
	readonly optionality: readonly string[];
}

export function accessorsOf(source: string): Record<string, Accessor[]> {
	const file = ts.createSourceFile('types.ts', source, ts.ScriptTarget.Latest, true);
	const kinds: Record<string, Accessor[]> = {};
	for (const statement of file.statements) {
		if (!ts.isInterfaceDeclaration(statement) || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
		kinds[statement.name.text] = statement.members.flatMap((member) =>
			ts.isPropertySignature(member) && member.type !== undefined && ts.isFunctionTypeNode(member.type) && member.type.parameters.length === 0
				? [{ name: member.name.getText(file), returns: member.type.type.getText(file).replace(/\s+/g, ' ') }]
				: []
		);
	}
	return kinds;
}

function changeOf(base: readonly string[], head: readonly string[]): NameChange {
	const inBase = new Set(base);
	const inHead = new Set(head);
	return { removed: base.filter((name) => !inHead.has(name)), added: head.filter((name) => !inBase.has(name)) };
}

function callChangeOf(base: PublicNames, head: PublicNames, surface: Surface): CallChange {
	const wasCallable = new Set(base.callable[surface]);
	const isCallable = new Set(head.callable[surface]);
	const inBase = new Set(base[surface]);
	const kept = head[surface].filter((name) => inBase.has(name));
	return { noLongerCallable: kept.filter((name) => wasCallable.has(name) && !isCallable.has(name)), nowCallable: kept.filter((name) => isCallable.has(name) && !wasCallable.has(name)) };
}

const mayBeUndefined = (returns: string): boolean => /\bundefined\b/.test(returns);

export function compareNames(base: PublicNames, head: PublicNames): NamesComparison {
	const kinds = changeOf(Object.keys(base.accessors), Object.keys(head.accessors));
	const grouped = new Map<string, { removed: readonly string[]; added: readonly string[]; kinds: string[] }>();
	const optionality: string[] = [];
	for (const kind of Object.keys(base.accessors).sort()) {
		const after = head.accessors[kind];
		if (after === undefined) continue;
		const before = base.accessors[kind]!;
		const change = changeOf(before.map((a) => a.name), after.map((a) => a.name));
		for (const accessor of before) {
			const now = after.find((a) => a.name === accessor.name);
			if (now !== undefined && mayBeUndefined(accessor.returns) !== mayBeUndefined(now.returns)) optionality.push(`${kind}.${accessor.name}: ${accessor.returns} → ${now.returns}`);
		}
		if (change.removed.length === 0 && change.added.length === 0) continue;
		const key = JSON.stringify(change);
		const group = grouped.get(key) ?? { ...change, kinds: [] };
		group.kinds.push(kind);
		grouped.set(key, group);
	}
	return {
		names: Object.fromEntries(NAME_GROUPS.map((group) => [group, changeOf(base[group], head[group])])) as Record<NameGroup, NameChange>,
		calls: { build: callChangeOf(base, head, 'build'), strictBuild: callChangeOf(base, head, 'strictBuild') },
		goneKinds: kinds.removed,
		newKinds: kinds.added,
		accessors: [...grouped.values()].sort((a, b) => b.kinds.length - a.kinds.length),
		optionality
	};
}

const changed = ({ removed, added }: NameChange): boolean => removed.length > 0 || added.length > 0;

export function namesDiffer(comparison: NamesComparison): boolean {
	const calls = Object.values(comparison.calls).some(({ noLongerCallable, nowCallable }) => noLongerCallable.length > 0 || nowCallable.length > 0);
	return calls || Object.values(comparison.names).some(changed) || comparison.goneKinds.length > 0 || comparison.newKinds.length > 0 || comparison.accessors.length > 0 || comparison.optionality.length > 0;
}

export function formatNamesComparison(grammar: string, comparison: NamesComparison, limit: number): string {
	const cut = (items: readonly string[]): string => `${items.slice(0, limit).join(' ')}${items.length > limit ? ` (+${items.length - limit})` : ''}`;
	if (!namesDiffer(comparison)) return `${grammar}: the same public names`;
	const lines = [`${grammar}:`];
	const list = (label: string, items: readonly string[]): void => {
		if (items.length > 0) lines.push(`  ${label} (${items.length}): ${cut(items)}`);
	};
	for (const group of NAME_GROUPS) {
		list(`${group} removed`, comparison.names[group].removed);
		list(`${group} added`, comparison.names[group].added);
	}
	for (const surface of ['build', 'strictBuild'] as const) {
		list(`${surface} kept but no longer callable, forms only`, comparison.calls[surface].noLongerCallable);
		list(`${surface} kept and now callable`, comparison.calls[surface].nowCallable);
	}
	list('kind types gone', comparison.goneKinds);
	list('kind types new', comparison.newKinds);
	for (const { removed, added, kinds } of comparison.accessors) lines.push(`  accessors ${removed.join(', ') || '-'} → ${added.join(', ') || '-'} on ${kinds.length}: ${cut(kinds)}`);
	if (comparison.optionality.length > 0) lines.push(`  may be undefined on one side only (${comparison.optionality.length}):`, ...comparison.optionality.slice(0, limit).map((line) => `    ${line.slice(0, 160)}`));
	return lines.join('\n');
}

const BUILT_IN = new Set(['length', 'name', 'prototype', 'arguments', 'caller', 'constructor']);

function membersOf(value: unknown, path: string, into: Map<string, boolean>, above: ReadonlySet<unknown>): Map<string, boolean> {
	if (value === null || (typeof value !== 'function' && typeof value !== 'object') || above.has(value) || above.size > 5) return into;
	const seen = new Set(above).add(value);
	for (const key of Object.getOwnPropertyNames(value)) {
		if (BUILT_IN.has(key)) continue;
		const held = (value as Record<string, unknown>)[key];
		if (typeof held !== 'function' && typeof held !== 'object') continue;
		const at = path === '' ? key : `${path}.${key}`;
		into.set(at, typeof held === 'function');
		membersOf(held, at, into, seen);
	}
	return into;
}

function namesIn(value: unknown): { readonly all: string[]; readonly callable: string[] } {
	const members = membersOf(value, '', new Map(), new Set());
	const all = [...members.keys()].sort();
	return { all, callable: all.filter((name) => members.get(name) === true) };
}

function directoryOf(tree: RepoTree): string {
	if (tree.directory === undefined) throw new Error(`${tree.label}: public names are read from a checkout with its packages installed; give the path of one, not a git ref`);
	return tree.directory;
}

export async function publicNamesOf(directory: string, grammar: string): Promise<PublicNames> {
	const source = join(directory, 'packages', grammar, 'src');
	const load = async (file: string): Promise<Record<string, unknown>> => {
		try {
			return (await import(pathToFileURL(join(source, file)).href)) as Record<string, unknown>;
		} catch (error) {
			throw new Error(`${directory}: ${grammar}/src/${file} does not load, so its public names can't be read. Install that checkout and build its TypeScript packages first.`, { cause: error });
		}
	};
	const [build, strict, guards, kinds] = await Promise.all(['ir.ts', 'ir-strict.ts', 'is.ts', 'kinds.ts'].map(load));
	const defaults = namesIn(build!['ir']);
	const exact = namesIn(strict!['ir']);
	return {
		kinds: Object.keys(kinds!['TSKindId'] as object).filter((key) => !/^\d+$/.test(key)).sort(),
		build: defaults.all,
		strictBuild: exact.all,
		guards: namesIn(guards!['is']).all,
		callable: { build: defaults.callable, strictBuild: exact.callable },
		accessors: accessorsOf(readFileSync(join(source, 'types.ts'), 'utf8'))
	};
}

export interface ComparePublicNamesOptions {
	readonly grammars: readonly string[];
	readonly base: string;
	readonly head?: string;
	readonly limit: number;
	readonly json?: string;
}

export async function runComparePublicNames(options: ComparePublicNamesOptions): Promise<number> {
	const base = repoTreeNamed(options.base);
	const head = repoTreeNamed(options.head);
	const directories = { base: directoryOf(base), head: directoryOf(head) };
	console.log(`base ${base.label}, head ${head.label}`);
	const all: Record<string, NamesComparison> = {};
	for (const grammar of options.grammars) {
		const comparison = compareNames(await publicNamesOf(directories.base, grammar), await publicNamesOf(directories.head, grammar));
		all[grammar] = comparison;
		console.log(formatNamesComparison(grammar, comparison, options.limit));
	}
	if (options.json !== undefined) writeFileSync(options.json, JSON.stringify(all, null, '\t'));
	return 0;
}
