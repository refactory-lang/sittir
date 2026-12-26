import type { NodeMap } from '../types.ts';
import { storageNodeOf, AssembledEnvelope, type AssembledNode, type AssembledNonterminal } from './node-map.ts';

export function splicedEnvelopesOf(nodeMap: NodeMap, exported: ReadonlySet<string>): ReadonlyMap<AssembledNonterminal, string> {
	const spliced = new Map<AssembledNonterminal, string>();
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			const envelope = slot.inlinedFrom === undefined ? undefined : nodeMap.nodes.get(slot.inlinedFrom);
			if (envelope !== undefined && isMaterializedHiddenEnvelope(envelope.foldedInto ?? envelope, exported)) spliced.set(slot, envelope.kind);
		}
	}
	return spliced;
}

export function splicedEnvelopeOf(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = nodeMap.irSurface.splicedEnvelopes.get(slot);
	return kind === undefined ? undefined : nodeMap.nodes.get(kind);
}

export function splicedDisplayOf(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const envelope = splicedEnvelopeOf(slot, nodeMap);
	return envelope?.foldedInto ?? envelope;
}

function isMaterializedHiddenEnvelope(node: AssembledNode | undefined, exported: ReadonlySet<string>): node is AssembledEnvelope {
	const nodeStorage = storageNodeOf(node);
	return node !== undefined && nodeStorage instanceof AssembledEnvelope && node.modelType === 'envelope' && node.surfaceHidden && exported.has(node.kind) && node.irKey !== undefined && nodeStorage.slots.length === 1;
}
