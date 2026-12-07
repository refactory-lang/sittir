import type { NodeMap } from '../../compiler/types.ts';
import { storageNodeOf, AssembledEnvelope, type AssembledNode, type AssembledNonterminal } from '../../compiler/model/node-map.ts';
import { irSurfaceOf } from './surface.ts';

export function splicedEnvelopesOf(nodeMap: NodeMap, exported: ReadonlySet<string>): ReadonlyMap<AssembledNonterminal, string> {
	const spliced = new Map<AssembledNonterminal, string>();
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			const envelope = slot.inlinedFrom === undefined ? undefined : nodeMap.nodes.get(slot.inlinedFrom);
			if (isMaterializedHiddenEnvelope(envelope, exported)) spliced.set(slot, envelope.kind);
		}
	}
	return spliced;
}

export function splicedEnvelopeOf(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = irSurfaceOf(nodeMap).splicedEnvelopes.get(slot);
	return kind === undefined ? undefined : nodeMap.nodes.get(kind);
}

function isMaterializedHiddenEnvelope(node: AssembledNode | undefined, exported: ReadonlySet<string>): node is AssembledEnvelope {
	const nodeStorage = storageNodeOf(node);
	return node !== undefined && nodeStorage instanceof AssembledEnvelope && node.modelType === 'envelope' && node.surfaceHidden && exported.has(node.kind) && node.irKey !== undefined && nodeStorage.slots.length === 1;
}
