import type { NodeMap } from '../compiler/types.ts';

export function acceptedNodeKinds(
	kind: string,
	nodeMap?: NodeMap,
	parseAliases?: Readonly<Record<string, string>>
): string[] {
	if (!nodeMap) return [kind];
	const node = nodeMap.nodes.get(kind);
	if (!node) return [kind];
	const out = new Set<string>([kind]);
	if (parseAliases) {
		for (const [target, source] of Object.entries(parseAliases)) {
			if (source === kind) out.add(target);
		}
	}
	return [...out];
}
