import fs from 'node:fs';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const language = process.argv[2];
assert(['rust', 'typescript', 'python'].includes(language));
const repo = resolve(process.env.SMTREE);
const C = await import(pathToFileURL(join(repo, 'packages/common/dist/record-cell.js')));
const D = resolve(process.env.OUT);
assert(!fs.existsSync(join(D, language + '.bin')) && !fs.existsSync(join(D, language + '.csv')));
fs.mkdirSync(D, { recursive: true });
const grammar = pathToFileURL(join(repo, 'packages', language, 'dist/index.js'));
const lang = (await import(grammar)).default;
const corpus = [];
function collect(key, pattern) {
	const cwd = resolve(process.env[key]);
	const paths = fs.globSync(pattern, { cwd }).sort();
	assert(paths.length, 'No input found for ' + key + '/' + pattern);
	for (const path of paths) corpus.push([key, path, fs.statSync(join(cwd, path)).size]);
}
switch (language) {
	case 'rust':
		collect('SMTREE', 'rust/crates/semmetree-core/src/**/*.rs');
		for (const crate of [
			'serde_json-1.0.154',
			'bytes-1.12.1',
			'anyhow-1.0.104',
			'regex-1.13.1',
			'memchr-2.8.3',
			'syn-3.0.9'
		]) {
			collect('CRATES', crate + '/src/**/*.rs');
		}
		break;
	case 'typescript':
		for (const pkg of ['codegen', 'common', 'model']) collect('SMTREE', 'packages/' + pkg + '/src/**/*.ts');
		break;
	case 'python':
		for (const prefix of ['', 'asyncio/', 'email/', 'multiprocessing/']) collect('PYTHON_STDLIB', prefix + '*.py');
		break;
}
fs.writeFileSync(join(D, language + '.json'), JSON.stringify(corpus), { flag: 'wx' });
const plans = new Map();
function shape(a, k) {
	if (plans.has(k)) return plans.get(k);
	let words = 2,
		slots = [];
	for (let i = 0; i < 256; i++) {
		let p = a.placeAt(k, i);
		if (!p) break;
		if (typeof p[0] !== 'number') continue;
		words = Math.max(words, p[0] + 1);
		if (p.length === 3 && typeof p[1] === 'boolean') slots.push(p);
	}
	const result = { words, slots };
	plans.set(k, result);
	return result;
}
const L = 2 ** 30,
	T = 2 ** 31,
	S = L + T;
function census(t) {
	const a = t.$tree.arena,
		fmt = a.format,
		mask = (1 << fmt.chunkShift) - 1;
	let seen = new Set(),
		raw = new Set(),
		n = 0,
		items = 0,
		runs = 0,
		slots = 0,
		words = 0,
		rwords = 0,
		leaves = 0,
		nonzero = 0,
		aliases = 0,
		sides = 0;
	const out = [0, 0],
		refs = new Map();
	const stack = [];
	function reserve(at, root) {
		assert(!raw.has(at));
		raw.add(at);
		const plan = shape(a, a.kindAt(at)),
			addr = out.length;
		out.push(plan.words);
		for (let j = 1; j < plan.words; j++) out.push(0);
		n++;
		words += plan.words;
		if (root) items++;
		stack.push([at, addr, plan]);
		return addr;
	}
	function visit(cell, inList) {
		if (cell.form === 'child') return reserve(cell.at, inList);
		if (cell.form === 'leaf' || cell.form === 'text') {
			leaves++;
			if (refs.has(cell.text)) aliases++;
			else refs.set(cell.text, ++nonzero);
			return T + refs.get(cell.text);
		}
		assert(['absent', 'unit'].includes(cell.form));
		return 0;
	}
	const root = reserve(t.$at, false);
	assert.equal(root, 2);
	while (stack.length) {
		let [at, addr, plan] = stack.pop(),
			w = a.words(at, plan.words),
			pos = at & mask;
		if (w[pos + 1]) {
			out[addr + 1] = S + ++nonzero;
			sides++;
		}
		for (let [word, isList] of plan.slots) {
			let c = w[pos + word];
			if (!c) continue;
			if (!isList) {
				out[addr + word] = visit(C.decodeCell(a, c), false);
				continue;
			}
			const { run, len } = C.decodeListCell(a, c);
			assert(len > 0);
			assert(!seen.has(run));
			seen.add(run);
			const data = a.words(run, len),
				off = run & mask,
				base = out.length;
			runs++;
			slots += len;
			rwords += len + 1;
			out[addr + word] = L + base;
			out.push(1 + len);
			for (let j = 0; j < len; j++) out.push(0);
			for (let j = 0; j < len; j++) out[base + j + 1] = visit(C.decodeCell(a, data[off + j]), true);
		}
	}
	assert.equal(words + rwords, out.length - 2);
	return { stats: { n, items, runs, slots, words, rwords, leaves, nonzero, aliases, sides }, out };
}
const output = fs.openSync(D + '/' + language + '.bin', 'w');
const meta = fs.openSync(D + '/' + language + '.csv', 'w');
fs.writeSync(meta, 'id,diag,arena,counts,n,items,runs,slots,words,rwords,leaves,nonzero,aliases,sides\n');
for (let i = 0; i < corpus.length; i++) {
	let [key, path] = corpus[i];
	const base = resolve(process.env[key]);
	const e = await lang.createEngine({ nodeStorage: 'arena' });
	const t = e.parse(fs.readFileSync(base + '/' + path, 'utf8'));
	const diag = t.$errors?.length ?? 0;
	if (diag) {
		fs.writeSync(meta, i + ',' + diag + '\n');
	} else {
		const { stats, out } = census(t),
			me = e.diagnostics.arenaMemory();
		fs.writeSync(meta, [i, diag, me.chunks, me.counts, ...Object.values(stats)].join(',') + '\n');
		fs.writeSync(
			output,
			new Uint32Array([i, out.length, stats.nonzero, stats.n, stats.items, stats.runs, stats.slots])
		);
		fs.writeSync(output, new Uint32Array(out));
	}
	e.release(t);
	await new Promise(setImmediate);
	assert.equal(e.diagnostics.arenaMemory().live, 0);
	e.dispose();
}
fs.closeSync(output);
fs.closeSync(meta);
