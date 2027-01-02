export const liesUnder = (path: string, root: string): boolean => path === root || (path.startsWith(root) && path[root.length] === '.');

const kindLength = (namespaces: ReadonlySet<string>, facts: readonly string[]): number => {
	let end = 1;
	while (end < facts.length && namespaces.has(facts.slice(0, end + 1).join('.'))) end++;
	return Math.min(end + 1, facts.length);
};

const NONE: ReadonlySet<string> = new Set();

export const kindOfPath = (namespaces: ReadonlySet<string>, path: string): string => {
	const segments = path.split('.');
	return segments.slice(0, kindLength(namespaces, segments)).join('.');
};

export function pathHasFacts(namespaces: ReadonlySet<string>, path: string, read: string | undefined, nestedValues: ReadonlySet<string> = NONE): boolean {
	if (read === undefined) return false;
	const facts = path.split('.');
	const segments = read.split('.');
	const kind = kindLength(namespaces, facts);
	for (let i = 0; i < kind; i++) if (facts[i] !== segments[i]) return false;
	let at = kind;
	let named = kind - 1;
	for (let i = kind; i < segments.length && at < facts.length; i++) {
		if (segments[i] !== facts[at] || (named !== i - 1 && nestedValues.has(`${segments[i - 1]}.${segments[i]}`))) continue;
		at++;
		named = i;
	}
	return at === facts.length;
}
