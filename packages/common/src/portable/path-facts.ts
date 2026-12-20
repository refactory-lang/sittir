import { vocabularyNamespaces } from './vocabulary-paths.ts';

const namespaces: ReadonlySet<string> = /* @__PURE__ */ new Set(vocabularyNamespaces);

const kindLength = (facts: readonly string[]): number => {
	let end = 1;
	while (end < facts.length && namespaces.has(facts.slice(0, end + 1).join('.'))) end++;
	return Math.min(end + 1, facts.length);
};

export function portablePathHasFacts(path: string, read: string | undefined): boolean {
	if (read === undefined) return false;
	const facts = path.split('.');
	const segments = read.split('.');
	const kind = kindLength(facts);
	for (let i = 0; i < kind; i++) if (facts[i] !== segments[i]) return false;
	let at = kind;
	for (let i = kind; i < segments.length && at < facts.length; i++) if (segments[i] === facts[at]) at++;
	return at === facts.length;
}
