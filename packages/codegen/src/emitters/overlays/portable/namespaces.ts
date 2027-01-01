import { portablePathHasFacts, portableRowHasFacts } from '../../../bindings/read-entries.ts';
import { aliasTargets, byCodepoint, type VocabularyAlias } from '../../../bindings/vocabulary.ts';
import type { NamespaceLevel } from '@semmetree/model/node-model-portable';

export interface NamespaceNode {
	readonly path: string;
	readonly kinds: readonly string[];
	readonly structurePaths: StructurePaths;
	readonly targets: readonly string[];
	readonly children: ReadonlyMap<string, NamespaceNode>;
}

interface MutableNode {
	readonly path: string;
	readonly children: Map<string, MutableNode>;
}

const joinPath = (under: string, segment: string): string => (under === '' ? segment : `${under}.${segment}`);

export interface StructurePaths {
	readonly under: readonly string[];
	readonly also: readonly string[];
}

const liesUnder = (path: string, root: string): boolean => path === root || path.startsWith(`${root}.`);

export const structurePathsAt = (path: string, aliases: readonly VocabularyAlias[], vocabularyKinds: readonly string[]): StructurePaths => {
	const targets = aliasTargets(path, aliases);
	const roots = [path, ...targets];
	const under = roots.filter((root) => !roots.some((other) => other !== root && liesUnder(root, other))).sort(byCodepoint);
	return { under, also: vocabularyKinds.filter((kind) => !under.some((root) => liesUnder(kind, root)) && portableRowHasFacts(path, targets, kind)).sort(byCodepoint) };
};

export const readsStating = (path: string, aliases: readonly VocabularyAlias[], readPaths: readonly string[]): readonly string[] => {
	const targets = aliasTargets(path, aliases);
	const stating = readPaths.filter((read) => portableRowHasFacts(path, targets, read));
	const covers = (other: string, read: string): boolean => other !== read && portablePathHasFacts(other, read) && (!portablePathHasFacts(read, other) || other < read);
	return stating.filter((read) => !stating.some((other) => covers(other, read))).sort(byCodepoint);
};

export function namespaceTree(readEntries: ReadonlyMap<string, readonly { readonly vocab: string }[]>, aliases: readonly VocabularyAlias[], vocabularyKinds: readonly string[]): NamespaceNode {
	const root: MutableNode = { path: '', children: new Map() };
	const entries = [...readEntries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	const reads = entries.flatMap(([, held]) => held.map(({ vocab }) => vocab));
	const readTargets = (path: string): readonly string[] => aliasTargets(path, aliases).filter((target) => reads.some((vocab) => portablePathHasFacts(target, vocab)));
	const place = (path: string): void => {
		let at = root;
		for (const segment of path.split('.')) {
			const next = at.children.get(segment) ?? { path: joinPath(at.path, segment), children: new Map() };
			at.children.set(segment, next);
			at = next;
		}
	};
	reads.forEach(place);
	for (const { path } of aliases) if (readTargets(path).length > 0) place(path);
	const freeze = (node: MutableNode): NamespaceNode => {
		const targets = node === root ? [] : readTargets(node.path);
		const holds = (vocab: string): boolean => node === root || portableRowHasFacts(node.path, targets, vocab);
		return {
			path: node.path,
			kinds: entries.filter(([, held]) => held.some(({ vocab }) => holds(vocab))).map(([kind]) => kind),
			structurePaths: node === root ? { under: [], also: [] } : structurePathsAt(node.path, aliases, vocabularyKinds),
			targets,
			children: new Map([...node.children].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([segment, child]) => [segment, freeze(child)]))
		};
	};
	return freeze(root);
}

export function descendants(node: NamespaceNode): NamespaceNode[] {
	return [...node.children.values()].flatMap((child) => [child, ...descendants(child)]);
}

const depthOf = (path: string): number => (path === '' ? 0 : path.split('.').length);

export function namespaceSection(readEntries: ReadonlyMap<string, readonly { readonly vocab: string }[]>): { readonly levels: NamespaceLevel[] } {
	const root = namespaceTree(readEntries, [], []);
	const read = [...readEntries].flatMap(([kind, entries]) => entries.map(({ vocab }) => ({ kind, vocab })));
	const claimed = new Set(read.map((r) => r.vocab));
	const paths = descendants(root).map((n) => n.path);
	const deepest = Math.max(0, ...paths.map(depthOf));
	const levels = Array.from({ length: deepest }, (_, i): NamespaceLevel => {
		const depth = i + 1;
		const here = paths.filter((p) => depthOf(p) === depth);
		return {
			depth,
			paths: here.length,
			kinds: new Set(read.filter((r) => depthOf(r.vocab) === depth).map((r) => r.kind)).size,
			refinements: here.filter((p) => depth > 1 && claimed.has(p.slice(0, p.lastIndexOf('.')))).length
		};
	});
	return { levels };
}
