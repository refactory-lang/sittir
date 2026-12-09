// The leaf kinds a slot admits, by the generated slot contract: a slot's
// values (the rule each names), through supertypes and their subtypes, kept
// where the kind is a variable-text leaf (modelType pattern or lexedPattern)
// or an alias stored as one; an alias holder's slots are its storage's. Kind
// ids resolve to rule names through the grammar's generated KIND_NAMES.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const LEAF = new Set(['pattern', 'lexedPattern']);
const models = new Map();
export const modelOf = (grammar) => {
	if (!models.has(grammar)) {
		const model = JSON.parse(readFileSync(join(root, `packages/${grammar}/.sittir/node-model.json5`), 'utf8'));
		const types = readFileSync(join(root, `packages/${grammar}/src/types.ts`), 'utf8');
		const start = types.indexOf('export const KIND_NAMES');
		const names = new Map([...types.slice(start, types.indexOf(']);', start)).matchAll(/\[(\d+), '([^']*)'\]/g)].map(([, id, name]) => [id, name]));
		models.set(grammar, { nodes: new Map(model.nodes.map((node) => [node.kind, node])), names });
	}
	return models.get(grammar);
};
const leavesUnder = (nodes, kind, out = new Set(), seen = new Set()) => {
	if (seen.has(kind)) return out;
	seen.add(kind);
	const node = nodes.get(kind);
	if (node === undefined) return out;
	if (LEAF.has(node.modelType) || (node.modelType === 'alias' && LEAF.has(nodes.get(node.aliasStorage)?.modelType))) out.add(kind);
	for (const sub of node.subtypes ?? []) leavesUnder(nodes, sub, out, seen);
	return out;
};
export const admitted = (nodes, holder, key) => {
	const node = nodes.get(holder);
	const slot = (node?.modelType === 'alias' ? nodes.get(node.aliasStorage) : node)?.slots?.find((s) => `_${s.name}` === key);
	if (slot === undefined) return undefined;
	const out = new Set();
	for (const value of slot.values ?? []) if ((value.name ?? value.parseKind) !== undefined) leavesUnder(nodes, value.name ?? value.parseKind, out);
	return out;
};
