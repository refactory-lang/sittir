// Usage: node kinds.mjs <grammar> <corpus label> <leaves.tsv> <list of sources>
// What decides each leaf's kind without a stored kind, leaf by leaf:
// - its slot, when the slot admits one leaf kind;
// - its text, when its kind has a whole-text pattern and that pattern is the
//   only one of the slot's admitted leaf kinds' patterns to match it;
// - nothing otherwise, and its kind is stored.
// An affixed kind (a lexed kind whose full form has a fixed open or close
// text) is never picked from its text. A leaf is never one: an affixed kind
// has a content slot, so it has a record, whose header holds its kind. The
// census counts leaves of affixed kinds to confirm it, and leaves them out of
// every slot's patterns. A whole-text pattern that nests one unbounded
// quantifier in another (python's `(?:[0-9]+_?)+[jJ]`) can backtrack without
// end in JavaScript on a long text that fails it, so a leaf longer than
// GUARDED characters whose slot admits one is counted apart and not tested.
// Leaves only; captured text has the blank kind. Times
// the text decision over the leaves it decides, trying a slot's patterns in
// the order of how many of its leaves each decides, to the first match, and
// trying every pattern.
import { readFileSync } from 'node:fs';
import { admitted, modelOf } from './slot-contract.mjs';

const [grammar, corpus, leavesPath, listPath] = process.argv.slice(2);
const { nodes, names } = modelOf(grammar);
const paths = readFileSync(listPath, 'utf8').split('\n').filter(Boolean);
const sources = new Map();
const sourceOf = (index) => {
	if (!sources.has(index)) sources.set(index, readFileSync(paths[index]));
	return sources.get(index);
};

const storageOf = (kind) => {
	const node = nodes.get(kind);
	return node?.modelType === 'alias' ? nodes.get(node.aliasStorage) : node;
};
const affixesOf = (kind) => {
	const node = storageOf(kind);
	if (node?.modelType !== 'lexedPattern' || node.fullForm === undefined) return undefined;
	const open = (node.fullForm.open?.texts ?? []).filter(Boolean);
	const close = (node.fullForm.close?.texts ?? []).filter(Boolean);
	return open.length || close.length ? { open, close } : undefined;
};
const GUARDED = 24;
const nestsQuantifiers = (source) => {
	const open = [];
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		if (c === '\\') {
			i++;
			continue;
		}
		if (c === '[') {
			for (i++; i < source.length && source[i] !== ']'; i++) if (source[i] === '\\') i++;
			continue;
		}
		if (c === '(') open.push(false);
		else if (c === '+' || c === '*' || (c === '{' && /^\{\d+,\}/.test(source.slice(i)))) {
			if (open.length) open[open.length - 1] = true;
		} else if (c === ')') {
			const inner = open.pop();
			const next = source[i + 1];
			const unbounded = next === '+' || next === '*' || (next === '{' && /^\{\d+,\}/.test(source.slice(i + 1)));
			if (inner && unbounded) return true;
			if (inner && open.length) open[open.length - 1] = true;
		}
	}
	return false;
};
const patterns = new Map();
const patternOf = (kind) => {
	if (!patterns.has(kind)) {
		const match = storageOf(kind)?.leafPattern?.match(/^\/(.*)\/([a-z]*)$/s);
		patterns.set(kind, match ? new RegExp(match[1], match[2]) : undefined);
	}
	return patterns.get(kind);
};

const slots = new Map();
for (const line of readFileSync(leavesPath, 'utf8').split('\n')) {
	if (!line.startsWith('leaf\t')) continue;
	const [, source, , holderId, , key, kindId, start, end] = line.split('\t');
	const slot = `${holderId}\t${key}`;
	if (!slots.has(slot)) slots.set(slot, []);
	slots.get(slot).push([Number(source), names.get(kindId) ?? `#${kindId}`, Number(start), Number(end)]);
}

const CLASSES = ['slot', 'text', 'stored: affixed kind', 'stored: patterns undecided', 'stored: no pattern', 'not checked: a pattern backtracks', 'unmodelled'];
const undecided = new Map();
const leavesBy = Object.fromEntries(CLASSES.map((cls) => [cls, 0]));
const slotsStoring = [];
const timed = [];
let slotsWithLeaves = 0, slotsOne = 0, slotsAllDecided = 0;
for (const [slot, leaves] of slots) {
	slotsWithLeaves += 1;
	const [holderId, key] = slot.split('\t');
	const holder = names.get(holderId) ?? `#${holderId}`;
	const admits = admitted(nodes, holder, key);
	if (admits === undefined) {
		leavesBy.unmodelled += leaves.length;
		continue;
	}
	if (admits.size === 1) {
		slotsOne += 1;
		slotsAllDecided += 1;
		leavesBy.slot += leaves.length;
		continue;
	}
	const unaffixed = [...admits].filter((kind) => affixesOf(kind) === undefined && patternOf(kind) !== undefined);
	const backtracks = unaffixed.some((kind) => nestsQuantifiers(patternOf(kind).source));
	const hits = new Map();
	const byClass = new Map();
	const decided = [];
	for (const [source, kind, start, end] of leaves) {
		let cls;
		if (affixesOf(kind) !== undefined) cls = 'stored: affixed kind';
		else if (patternOf(kind) === undefined) cls = 'stored: no pattern';
		else if (backtracks && end - start > GUARDED) cls = 'not checked: a pattern backtracks';
		else {
			const text = sourceOf(source).subarray(start, end).toString('utf8');
			const matched = unaffixed.filter((k) => patternOf(k).test(text));
			if (matched.length !== 1 || matched[0] !== kind) {
				cls = 'stored: patterns undecided';
				const label = `${holder} ${key}: ${kind} as ${matched.join('|') || 'none'} ${JSON.stringify(text.slice(0, 24))}`;
				undecided.set(label, (undecided.get(label) ?? 0) + 1);
			} else {
				cls = 'text';
				decided.push(text);
				hits.set(kind, (hits.get(kind) ?? 0) + 1);
			}
		}
		leavesBy[cls] += 1;
		byClass.set(cls, (byClass.get(cls) ?? 0) + 1);
	}
	const ordered = [...unaffixed].sort((a, b) => (hits.get(b) ?? 0) - (hits.get(a) ?? 0));
	if (decided.length && !backtracks) timed.push([ordered.map(patternOf), decided]);
	const stored = leaves.length - (byClass.get('text') ?? 0) - (byClass.get('not checked: a pattern backtracks') ?? 0);
	if (stored === 0) slotsAllDecided += 1;
	else slotsStoring.push([`${holder} ${key}`, leaves.length, stored, admits.size, Object.fromEntries(byClass)]);
}

const first = (regexes, text) => {
	for (let i = 0; i < regexes.length; i++) if (regexes[i].test(text)) return i;
	return -1;
};
const every = (regexes, text) => {
	let found = -1;
	for (let i = 0; i < regexes.length; i++) if (regexes[i].test(text)) found = found === -1 ? i : -2;
	return found;
};
const decidedCount = timed.reduce((total, [, texts]) => total + texts.length, 0);
const time = (decide) => {
	const rounds = [];
	for (let round = 0; round < 9; round++) {
		let sink = 0;
		const t0 = process.hrtime.bigint();
		for (const [regexes, texts] of timed) for (const text of texts) sink += decide(regexes, text);
		const t1 = process.hrtime.bigint();
		if (round >= 2) rounds.push(Number(t1 - t0) / Math.max(decidedCount, 1));
		if (sink === -Infinity) console.log('');
	}
	rounds.sort((a, b) => a - b);
	return { median: rounds[Math.floor(rounds.length / 2)].toFixed(1), min: rounds[0].toFixed(1), max: rounds.at(-1).toFixed(1) };
};
const timings = decidedCount ? { leaves: decidedCount, first_match: time(first), every_pattern: time(every) } : null;
const total = Object.values(leavesBy).reduce((sum, leaves) => sum + leaves, 0);
const pct = (part) => (total ? `${((100 * part) / total).toFixed(1)}%` : '–');
console.log(JSON.stringify({
	grammar,
	corpus,
	leaves: total,
	slots: { holding_leaves: slotsWithLeaves, admitting_one: slotsOne, every_leaf_decided: slotsAllDecided, storing_some: slotsStoring.length },
	leaves_by: Object.fromEntries(CLASSES.map((cls) => [cls, `${leavesBy[cls]} (${pct(leavesBy[cls])})`])),
	decided_without_a_stored_kind: pct(leavesBy.slot + leavesBy.text),
	text_decision_ns: timings,
	undecided: [...undecided].sort((a, b) => b[1] - a[1]).slice(0, 10),
	slots_storing: slotsStoring.sort((a, b) => b[2] - a[2]).slice(0, 12).map(([slot, leaves, stored, admits, by]) => ({ slot, leaves, stored, share_of_all: pct(stored), admits, by })),
}));
