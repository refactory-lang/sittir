// Usage: node changed-tree-walk.mjs <tree> <grammar> <object|arena> <source file>
// What a search of a built or changed tree would cost: the nodes a walk meets
// after one edit, a walk of a built tree over what each storage holds, and one
// native call against one for each part an edit left untouched. Prints a line
// of JSON. FROM=src reads a tree's sources instead of its build.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const [root, grammar, storage, file] = process.argv.slice(2);
const from = process.env.FROM === 'src' ? ['src', 'ts'] : ['dist', 'js'];
const load = (pkg, name) => import(`${root}/packages/${pkg}/${from[0]}/${name}.${from[1]}`);
const { createEngine } = await load('common', 'index');
const { INPUT } = await load('common', 'handle');
const { slotItems } = await load('common', 'record-view');
const { spanOf } = await load('common', 'utils');
const { decodeCell, decodeListCell, wordOf } = await load('common', 'record-cell');
const { arenaRefOf } = await load('common', 'built-ref');
const { isCellPlace } = await load('common', 'built-arena');
const engine = await createEngine((await load(grammar, 'index')).default, { nodeStorage: storage });
const { build: b, kinds: K } = engine;
const source = readFileSync(file, 'utf8');
const at = (values, part) => [...values].sort((x, y) => x - y)[Math.floor((values.length - 1) * part)];
const ms = (values) => ({ min: +Math.min(...values).toFixed(3), median: +at(values, 0.5).toFixed(3) });

const STATEMENTS = 2000;
const range = (make) => Array.from({ length: STATEMENTS }, (_, i) => make(i));
const cases = {
	python: { fn: K.FunctionDefinition, call: K.Call, where: (c) => c.callee.match(/^self\./), made: (r) => b.module(...range((i) => b.expressionStatement(b.call({ callee: b.identifier(`f${r}_${i}`), arguments: b.argumentList(b.identifier('a'), b.identifier('b')) })))) },
	typescript: { fn: K.FunctionDeclaration, call: K.CallExpressionCall, where: (c) => c.callee.match(/^refuse/), made: (r) => b.program({ statements: range((i) => b.expressionStatement(b.callExpression.call({ callee: b.identifier(`f${r}_${i}`), arguments: b.arguments(b.identifier('a'), b.identifier('b')) }))) }) },
	rust: { fn: K.FunctionItem, call: K.CallExpression, where: (c) => c.function.match(/^self\./), made: (r) => b.sourceFile({ statements: range((i) => b.functionItem({ name: b.identifier(`f${r}_${i}`), parameters: b.parameters(), body: b.block({ statements: [] }) })) }) }
}[grammar];

const slotNames = new Map();
const kids = (node) => {
	if (typeof node.$query !== 'function') return [];
	let names = slotNames.get(node.$type);
	if (names === undefined) slotNames.set(node.$type, (names = Object.keys(node.$query()).filter((name) => !name.startsWith('$'))));
	return names.flatMap((name) => slotItems(node, name)).filter((item) => item !== null && typeof item === 'object');
};

const parsed = engine.parse(source);
const ancestors = [], met = [];
(function visit(node, above, seen) {
	const held = kids(node);
	ancestors.push(above + 1);
	met.push(seen + held.length + 1);
	for (const kid of held) visit(kid, above + 1, seen + held.length);
})(parsed, 0, 0);

const fns = [...parsed.$query().$descendants.ofType(cases.fn)];
const target = spanOf(fns[fns.length >> 1]);
const path = [parsed];
for (;;) {
	const next = kids(path.at(-1)).find((kid) => { const span = spanOf(kid); return span.start <= target.start && span.end >= target.end; });
	if (next === undefined) break;
	path.push(next);
}
const parts = path.flatMap((node, i) => kids(node).filter((kid) => kid !== path[i + 1])).filter((node) => typeof node.$query === 'function');
const under = path.at(-1);
const calls = (node, where) => { const found = node.$query().$descendants.ofType(cases.call); return [...(where ? found.where(cases.where) : found)].length; };
const own = path.filter((node) => node.$type === cases.call).length;
const timings = { oneCall: [], callPerPart: [] };
let whole = 0, inParts = 0;
for (let i = 0; i < 60; i++) {
	let t = performance.now();
	whole = calls(parsed, true);
	const one = performance.now() - t;
	t = performance.now();
	inParts = 0;
	for (const part of parts) inParts += calls(part, true);
	const many = performance.now() - t;
	if (i >= 20) { timings.oneCall.push(one); timings.callPerPart.push(many); }
}

const isStored = (value) => typeof value === 'object' && value !== null;
function overData(node) {
	const data = node[INPUT] ?? node;
	let count = 1;
	for (const key in data) {
		if (key.charCodeAt(0) !== 95) continue;
		const value = data[key];
		if (Array.isArray(value)) { for (const item of value) if (isStored(item)) count += overData(item); }
		else if (isStored(value)) count += overData(value);
	}
	return count;
}
function overRecords(node) {
	const { arena, at: start } = arenaRefOf(node);
	const { format } = arena;
	const cell = (word) => { const held = decodeCell(arena, word); return held.form === 'child' ? record(held.kind, held.at) : held.form === 'leaf' ? 1 : 0; };
	const record = (kind, address) => {
		let count = 1;
		for (const place of arena.placesOf(kind)) {
			if (!isCellPlace(place)) continue;
			const word = arena.words(address, place[0] + 1)[wordOf(address, format) + place[0]];
			if (word === 0) continue;
			if (!place[1]) { count += cell(word); continue; }
			const list = decodeListCell(arena, word);
			const words = arena.words(list.run, list.len), first = wordOf(list.run, format);
			for (let i = 0; i < list.len; i++) count += cell(words[first + i]);
		}
		return count;
	};
	return record(node.$type, start);
}
// As generated code would read a record: the places of a kind as constants, a chunk's words looked up once in a walk, and nothing made for a cell.
const placesByKind = [];
function overWords(node) {
	const { arena, at: start } = arenaRefOf(node);
	const { chunkShift, kindBits } = arena.format;
	const mask = (1 << chunkShift) - 1, kindMask = 2 ** kindBits - 1;
	const chunks = [], texts = [];
	const wordsAt = (address) => (chunks[address >>> chunkShift] ??= arena.words(address, 1));
	const cell = (word) => {
		const address = word >>> 2, chunk = address >>> chunkShift;
		if (chunk === 0) return 0;
		if ((texts[chunk] ??= arena.textRefs(address) !== undefined)) return 1;
		return record(address);
	};
	const record = (address) => {
		const words = wordsAt(address), base = address & mask, kind = words[base] & kindMask;
		const places = (placesByKind[kind] ??= arena.placesOf(kind).filter(isCellPlace).map(([word, run]) => (run ? ~word : word)));
		let count = 1;
		for (let p = 0; p < places.length; p++) {
			const place = places[p], word = words[base + (place < 0 ? ~place : place)];
			if (word === 0) continue;
			if (place >= 0) { count += cell(word); continue; }
			const list = word >>> 2, run = wordsAt(list), from = list & mask, end = from + run[from];
			for (let i = from + 1; i <= end; i++) count += cell(run[i]);
		}
		return count;
	};
	return record(start);
}
const walks = storage === 'object' ? { data: overData } : { records: overRecords, words: overWords };
const built = {};
for (const [name, walk] of Object.entries(walks)) {
	const first = [], again = [];
	let nodes = 0;
	for (let i = 0; i < 60; i++) {
		const made = cases.made(i);
		let t = performance.now();
		nodes = walk(made);
		const cold = performance.now() - t;
		t = performance.now();
		walk(made);
		const warm = performance.now() - t;
		if (i >= 20) { first.push(cold); again.push(warm); }
		made[Symbol.dispose]?.();
	}
	built[name] = { nodes, first: ms(first), again: ms(again) };
}

console.log(JSON.stringify({
	grammar, storage,
	source: { bytes: Buffer.byteLength(source), sha256: createHash('sha256').update(source).digest('hex').slice(0, 12), nodes: met.length },
	oneEdit: { ancestors: [at(ancestors, 0.5), at(ancestors, 1)], met: [at(met, 0.5), at(met, 0.95), at(met, 1)] },
	parts: { path: path.length, parts: parts.length, hits: whole, hitsInParts: inParts, hitsElsewhere: calls(under, true) + own, oneCall: ms(timings.oneCall), callPerPart: ms(timings.callPerPart) },
	built
}));
