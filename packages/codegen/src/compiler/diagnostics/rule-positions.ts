export interface RulePosition<T> {
	readonly ownerKind: string;
	readonly path: string;
	readonly found: T;
}

export interface RuleNode {
	readonly type?: unknown;
	readonly members?: unknown;
	readonly content?: unknown;
	readonly [key: string]: unknown;
}

export const isRuleNode = (value: unknown): value is RuleNode => typeof value === 'object' && value !== null && !Array.isArray(value);

const within = (path: string, step: string): string => (path === '' ? step : `${path}/${step}`);

export function childPositionsOf(node: RuleNode, path = ''): { readonly path: string; readonly child: unknown }[] {
	const members: readonly unknown[] = Array.isArray(node.members) ? node.members : [];
	return [
		...members.map((child, index) => ({ path: within(path, `members.${index}`), child })),
		...(node.content === undefined ? [] : [{ path: within(path, 'content'), child: node.content }])
	];
}

export function positionsWithin<T>(rule: unknown, read: (node: RuleNode) => T | undefined, path = ''): { readonly path: string; readonly found: T }[] {
	if (!isRuleNode(rule)) return [];
	const value = read(rule);
	return [
		...(value === undefined ? [] : [{ path, found: value }]),
		...childPositionsOf(rule, path).flatMap(({ path: at, child }) => positionsWithin(child, read, at))
	];
}

export function rulePositionsOf<T>(rules: Readonly<Record<string, unknown>>, read: (node: RuleNode) => T | undefined): RulePosition<T>[] {
	return Object.entries(rules).flatMap(([ownerKind, rule]) => positionsWithin(rule, read).map((position) => ({ ownerKind, ...position })));
}
