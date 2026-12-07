// Usage: node admitted.mjs <census.jsonl>
// Joins the census's observed leaf kinds by slot with the kinds each slot
// admits in packages/<grammar>/.sittir/node-model.json5: a slot's values (the
// rule each names), through supertypes and their subtypes, kept where the
// kind is a variable-text leaf (modelType pattern or lexedPattern) or an alias
// stored as one; an alias holder's slots are its storage's. The census keys
// holders and leaves by kind id, resolved here
// to rule names through the grammar's generated KIND_NAMES. Prints, per
// grammar and corpus, the leaf cells whose slot admits one leaf kind, and
// every observed kind the model does not admit at its slot.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const LEAF = new Set(['pattern', 'lexedPattern']);
const models = new Map();
const modelOf = (grammar) => {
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
const admitted = (nodes, holder, key) => {
	const node = nodes.get(holder);
	const slot = (node?.modelType === 'alias' ? nodes.get(node.aliasStorage) : node)?.slots?.find((s) => `_${s.name}` === key);
	if (slot === undefined) return undefined;
	const out = new Set();
	for (const value of slot.values ?? []) if ((value.name ?? value.parseKind) !== undefined) leavesUnder(nodes, value.name ?? value.parseKind, out);
	return out;
};
const n = (value) => value.toLocaleString('en-US');
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '–');
const sum = (values) => values.reduce((total, value) => total + value, 0);

const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const rows = [];
const strays = [];
const tops = [];
const widths = [];
const WIDTHS = [0, 1, 2, 3, 4, 5];
for (const t of lines) {
	const { nodes, names } = modelOf(t.grammar);
	let leaves = 0, oneAdmitted = 0, oneObserved = 0, unmatched = 0, slots = 0, oneSlots = 0;
	const heaviest = [];
	const bits = new Map();
	for (const [slotKey, ids] of Object.entries(t.textref.slot_leaf_kinds)) {
		const [holderId, key] = slotKey.split('\t');
		const holder = names.get(holderId) ?? `#${holderId}`;
		const kinds = Object.fromEntries(Object.entries(ids).map(([id, count]) => [names.get(id) ?? `#${id}`, count]));
		const count = sum(Object.values(kinds));
		leaves += count;
		slots += 1;
		if (Object.keys(kinds).length === 1) oneObserved += count;
		const admits = admitted(nodes, holder, key);
		if (admits === undefined) {
			unmatched += count;
			strays.push([`${t.grammar} ${t.corpus}`, `${holder} ${key}`, 'no slot in the model', JSON.stringify(kinds)]);
			continue;
		}
		heaviest.push([`${holder} ${key}`, count, Object.keys(kinds).length, admits.size, [...admits].join(', ')]);
		const width = Math.ceil(Math.log2(Math.max(admits.size, 1)));
		bits.set(width, (bits.get(width) ?? 0) + count);
		if (admits.size === 1) {
			oneAdmitted += count;
			oneSlots += 1;
		}
		const outside = Object.keys(kinds).filter((kind) => !admits.has(kind));
		if (outside.length) strays.push([`${t.grammar} ${t.corpus}`, `${holder} ${key}`, `admits ${[...admits].join(', ') || 'no leaf'}`, outside.join(', ')]);
	}
	rows.push([`${t.grammar} ${t.corpus}`, n(slots), n(oneSlots), n(leaves), `${n(oneObserved)} (${pct(oneObserved, leaves)})`, `${n(oneAdmitted)} (${pct(oneAdmitted, leaves)})`, n(unmatched)]);
	tops.push([t, leaves, heaviest.sort((a, b) => b[1] - a[1]).slice(0, 8)]);
	widths.push([`${t.grammar} ${t.corpus}`, ...WIDTHS.map((width) => pct(sum([...bits].filter(([b]) => (width === 5 ? b >= 5 : b === width)).map(([, c]) => c)), leaves))]);
}
console.log('### Leaf kinds by slot, observed and admitted\n');
console.log('| grammar corpus | slots holding leaves | admitting one leaf kind | leaf cells | in one-kind slots, observed | in one-kind slots, admitted | in no model slot |');
console.log('|---|---|---|---|---|---|---|');
for (const row of rows) console.log(`| ${row.join(' | ')} |`);
console.log('\n### Observed kinds outside a slot\'s admitted ones\n');
console.log('| grammar corpus | holder and slot | model | observed outside |');
console.log('|---|---|---|---|');
for (const row of strays) console.log(`| ${row.join(' | ')} |`);
console.log('\n### Leaf cells by the bits that name a leaf kind among its slot\'s admitted ones\n');
console.log(`| grammar corpus | ${WIDTHS.map((width) => (width === 5 ? '5+ bits' : `${width} bits`)).join(' | ')} |`);
console.log(`|---|${WIDTHS.map(() => '---').join('|')}|`);
for (const row of widths) console.log(`| ${row.join(' | ')} |`);
for (const [t, leaves, heaviest] of tops.filter(([t]) => t.corpus !== 'paired')) {
	console.log(`\n### The slots holding the most leaves, ${t.grammar} ${t.corpus}\n`);
	console.log('| holder and slot | leaf cells | kinds observed | leaf kinds admitted | admitted |');
	console.log('|---|---|---|---|---|');
	for (const [slot, count, observed, size, admits] of heaviest) console.log(`| ${slot} | ${n(count)} (${pct(count, leaves)}) | ${observed} | ${size} | ${admits} |`);
}
