// Usage: node analyze.mjs <census.jsonl>
// Prints the TextRef census tables in Markdown, one row per grammar and corpus
// line run.sh appended.
import { readFileSync } from 'node:fs';

const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const label = (t) => `${t.grammar} ${t.corpus}`;
const n = (value) => value.toLocaleString('en-US');
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '–');
const sum = (values) => values.reduce((total, value) => total + value, 0);
const table = (title, head, rows) => {
	console.log(`### ${title}\n`);
	console.log(`| ${head.join(' | ')} |`);
	console.log(`|${head.map(() => '---').join('|')}|`);
	for (const row of rows) console.log(`| ${row.join(' | ')} |`);
	console.log('');
};
const cells = (t, form) => sum(['', 'item '].map((place) => t.cells[`${place}${form}`]?.n ?? 0));
const rowsBy = (t) => {
	const by = {};
	for (const [key, count] of Object.entries(t.rows)) {
		const role = key.split('\t')[0];
		by[role] ??= { n: 0, words: 0 };
		by[role].n += count.n;
		by[role].words += count.words;
	}
	return by;
};
const BUCKETS = ['0', '1', '2-3', '4-7', '8-15', '16-31', '32-63', '64-255', '256-4095', '4096+'];

table(
	'Corpora',
	['grammar corpus', 'sources', 'source bytes', 'with parse errors'],
	lines.map((t) => [label(t), n(t.sources), n(t.source_bytes), n(t.parse_errors)])
);

table(
	'Word storage, by holder',
	['grammar corpus', 'chunks', 'allocated bytes', 'largest read bytes', 'capacity words', 'used words', 'live words', 'unused', 'records', 'side records', 'list runs', 'link records', 'read sides'],
	lines.map((t) => {
		const capacity = t.textref.chunk_capacity_words;
		return [
			label(t),
			n(t.read_chunks),
			n(t.allocated_bytes),
			n(t.largest_read_bytes),
			n(capacity),
			n(t.used_words),
			n(t.live_words),
			pct(capacity - t.used_words, capacity),
			`${n(t.records.words)} (${pct(t.records.words, t.live_words)})`,
			`${n(t.side_encoded_words)} (${pct(t.side_encoded_words, t.live_words)})`,
			`${n(t.list_runs.words)} (${pct(t.list_runs.words, t.live_words)})`,
			n(t.link_records.words),
			n(t.read_sides.words)
		];
	})
);

const SIDE = ['run', 'at', 'node', 'flags', 'source', 'parent', 'delimiter', 'depth', 'slots'];
table(
	'Side-record words, by field',
	['grammar corpus', 'side records', 'words each', ...SIDE],
	lines.map((t) => [
		label(t),
		n(t.side_records.n),
		(t.side_encoded_words / t.side_records.n).toFixed(2),
		...SIDE.map((field) => (t.side_fields[field] ? pct(t.side_fields[field].words, t.side_encoded_words) : '–'))
	])
);

table(
	'Navigation runs',
	['grammar corpus', 'run words', 'of written', 'record entries', 'slot rows', 'trivia rows', 'unnamed rows', 'row words'],
	lines.map((t) => {
		const by = rowsBy(t);
		const run = t.side_fields.run?.words ?? 0;
		const rowWords = sum(Object.values(by).map((count) => count.words));
		return [
			label(t),
			n(run),
			pct(run, t.live_words),
			`${n(t.run_records.n)} (${n(t.run_records.words)} words)`,
			n(by.slot?.n ?? 0),
			n(by.trivia?.n ?? 0),
			n(by.unnamed?.n ?? 0),
			n(rowWords)
		];
	})
);

const FACTS = ['extra', 'missing', 'holds_error', 'error_kind', 'aliased', 'field', 'named', 'abuts_next', 'inner', 'zero_width'];
for (const role of ['slot', 'trivia', 'unnamed'])
	table(
		`Facts of ${role} rows`,
		['grammar corpus', 'rows', ...FACTS],
		lines.map((t) => {
			const of = (fact) => t.textref.row_facts[`${role}\t${fact}`] ?? 0;
			const rows = of('rows');
			return [label(t), n(rows), ...FACTS.map((fact) => (of(fact) ? `${n(of(fact))} (${pct(of(fact), rows)})` : '0'))];
		})
	);

table(
	'Cells',
	['grammar corpus', 'leaf', 'captured text', 'child (composite)', 'unit', 'unit with no row', 'absent', 'list cells', 'list items'],
	lines.map((t) => [
		label(t),
		n(cells(t, 'leaf')),
		n(cells(t, 'text')),
		n(cells(t, 'child')),
		n(cells(t, 'unit')),
		n(t.units_row_less.n),
		n(cells(t, 'absent')),
		n(t.list_cells.n),
		n(sum(Object.entries(t.cells).filter(([key]) => key.startsWith('item ')).map(([, count]) => count.n)))
	])
);

for (const [title, key] of [
	['Leaf span lengths, in bytes', 'leaf_lengths'],
	['Captured-text lengths, in bytes', 'text_lengths']
])
	table(
		title,
		['grammar corpus', 'cells', ...BUCKETS],
		lines.map((t) => {
			const counts = t.textref[key];
			const total = sum(Object.values(counts));
			return [label(t), n(total), ...BUCKETS.map((bucket) => (counts[bucket] ? pct(counts[bucket], total) : '–'))];
		})
	);

table(
	'Source geometry',
	['grammar corpus', 'largest span end', 'longest captured text', 'largest row', 'largest child address'],
	lines.map((t) => [label(t), n(t.textref.largest_end), n(t.longest_text), n(t.largest_row), n(t.largest_child_address)])
);

table(
	'Leaf kinds by slot (observed)',
	['grammar corpus', 'slots holding leaves', 'one kind', 'several kinds', 'leaf cells in one-kind slots'],
	lines.map((t) => {
		const slots = Object.values(t.textref.slot_leaf_kinds);
		const single = slots.filter((kinds) => Object.keys(kinds).length === 1);
		const leaves = sum(slots.map((kinds) => sum(Object.values(kinds))));
		const singleLeaves = sum(single.map((kinds) => sum(Object.values(kinds))));
		return [label(t), n(slots.length), n(single.length), n(slots.length - single.length), `${n(singleLeaves)} (${pct(singleLeaves, leaves)})`];
	})
);

const LAYOUTS = ['agree', 'placement', 'width', 'two-word text cell', 'no shape'];
const layoutLines = lines.filter((t) => t.textref.kind_layouts !== undefined);
if (layoutLines.length > 0)
	table(
		'Parsed and built record layouts',
		['grammar corpus', ...LAYOUTS.map((layout) => `${layout}: kinds / records`)],
		layoutLines.map((t) => [label(t), ...LAYOUTS.map((layout) => `${n(t.textref.kind_layouts[layout] ?? 0)} / ${n(t.textref.record_layouts[layout] ?? 0)}`)])
	);

const VALUE_BITS = 30;
const fits = (t, form, kindBits, lengthBits) => {
	const offsetBits = VALUE_BITS - kindBits - lengthBits;
	let all = 0;
	let fit = 0;
	for (const [key, count] of Object.entries(t.textref.span_bits ?? {})) {
		const [f, length, offset] = key.split('\t');
		if (f !== form) continue;
		all += count;
		if (Number(length) <= lengthBits && Number(offset) <= offsetBits) fit += count;
	}
	return { all, fit };
};
for (const [form, kindBits, title] of [
	['leaf', 4, 'One-word leaf cells with a 4-bit slot-relative kind index'],
	['leaf', 0, 'One-word leaf cells holding the span alone'],
	['text', 0, 'One-word captured-text cells']
]) {
	const splits = [8, 10, 12, 14].filter((length) => length < VALUE_BITS - kindBits);
	table(
		`${title}: of ${VALUE_BITS} value bits, ${kindBits} for a kind, the rest a length and an offset from the holder's start`,
		['grammar corpus', 'cells', ...splits.map((length) => `length ${length} / offset ${VALUE_BITS - kindBits - length} bits`), 'best split'],
		lines.map((t) => {
			const shares = splits.map((length) => fits(t, form, kindBits, length));
			let best = { length: 0, fit: -1 };
			for (let length = 1; length < VALUE_BITS - kindBits; length++) {
				const { fit } = fits(t, form, kindBits, length);
				if (fit > best.fit) best = { length, fit };
			}
			const all = shares[0].all;
			return [label(t), n(all), ...shares.map(({ fit }) => `${pct(fit, all)} (${n(all - fit)} not)`), `${best.length} / ${VALUE_BITS - kindBits - best.length}: ${n(all - best.fit)} not`];
		})
	);
}
