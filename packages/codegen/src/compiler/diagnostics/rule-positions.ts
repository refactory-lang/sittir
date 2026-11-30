export interface RulePosition<T> {
	readonly ownerKind: string;
	readonly path: string;
	readonly found: T;
}

export interface RuleNode {
	readonly type?: unknown;
	readonly members?: unknown;
	readonly content?: unknown;
}

const isNode = (value: unknown): value is RuleNode => typeof value === 'object' && value !== null && !Array.isArray(value);
const within = (path: string, step: string): string => (path === '' ? step : `${path}/${step}`);

export function positionsWithin<T>(rule: unknown, read: (node: RuleNode) => T | undefined, path = ''): { readonly path: string; readonly found: T }[] {
	if (!isNode(rule)) return [];
	const value = read(rule);
	const members: readonly unknown[] = Array.isArray(rule.members) ? rule.members : [];
	return [
		...(value === undefined ? [] : [{ path, found: value }]),
		...members.flatMap((member, index) => positionsWithin(member, read, within(path, `members.${index}`))),
		...(rule.content === undefined ? [] : positionsWithin(rule.content, read, within(path, 'content')))
	];
}

export function rulePositionsOf<T>(rules: Readonly<Record<string, unknown>>, read: (node: RuleNode) => T | undefined): RulePosition<T>[] {
	return Object.entries(rules).flatMap(([ownerKind, rule]) => positionsWithin(rule, read).map((position) => ({ ownerKind, ...position })));
}
