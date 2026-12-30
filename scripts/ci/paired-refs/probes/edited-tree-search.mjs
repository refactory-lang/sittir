// Usage: node edited-tree-search.mjs <tree> <grammar> <source file>
// A search of a file as read against the same search after one edit, with the
// untouched parts searched natively and with every node walked in JavaScript.
// Object storage. Prints a line of JSON for each search. FROM=src reads a
// tree's sources instead of its build.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const [root, grammar, file] = process.argv.slice(2);
const from = process.env.FROM === 'src' ? ['src', 'ts'] : ['dist', 'js'];
const load = (pkg, name) => import(`${root}/packages/${pkg}/${from[0]}/${name}.${from[1]}`);
const { createEngine } = await load('common', 'index');
const { treeOf } = await load('common', 'tree-token');
const engine = await createEngine((await load(grammar, 'index')).default, { nodeStorage: 'object' });
const K = engine.kinds;
const source = readFileSync(file, 'utf8');
const { fn, call, name, where } = {
	python: { fn: K.FunctionDefinition, call: K.Call, name: 'name', where: (c) => c.callee.match(/^self\./) },
	typescript: { fn: K.FunctionDeclaration, call: K.CallExpressionCall, name: 'name', where: (c) => c.callee.match(/^refuse/) },
	rust: { fn: K.FunctionItem, call: K.CallExpression, name: 'name', where: (c) => c.function.match(/^self\./) }
}[grammar];
const searches = {
	'every node': (tree) => [...tree.$query().$descendants].length,
	'every call': (tree) => [...tree.$query().$descendants.ofType(call)].length,
	'calls a condition keeps': (tree) => [...tree.$query().$descendants.ofType(call).where(where)].length,
	'the first call': (tree) => (tree.$query().$descendants.ofType(call).find() === undefined ? 0 : 1)
};
const ROUNDS = 24, WARM = 6;
const ways = ['as read', 'edited', 'edited, JavaScript alone'];
const middle = (values) => +[...values].sort((x, y) => x - y)[values.length >> 1].toFixed(3);
for (const [search, run] of Object.entries(searches)) {
	const times = Object.fromEntries(ways.map((way) => [way, []]));
	const hits = {}, calls = {};
	for (let round = 0; round < ROUNDS; round++) {
		for (let turn = 0; turn < ways.length; turn++) {
			const way = ways[(turn + round) % ways.length];
			const tree = engine.parse(source);
			const fns = [...tree.$query().$descendants.ofType(fn)];
			const query = treeOf(tree).query, native = query.descendantsOfEach;
			let asked = 0;
			Object.assign(query, { descendantsOfEach: way === 'edited, JavaScript alone' ? undefined : (walk) => (asked++, native(walk)) });
			if (way !== 'as read') fns[fns.length >> 1].$update((draft) => { draft[name] = 'renamed'; });
			const start = performance.now();
			hits[way] = run(tree);
			const took = performance.now() - start;
			calls[way] = asked;
			if (round >= WARM) times[way].push(took);
			engine.release(tree);
		}
	}
	if (new Set(Object.values(hits)).size !== 1) throw new Error(`${grammar}, ${search}: the ways differ: ${JSON.stringify(hits)}`);
	console.log(JSON.stringify({ grammar, search, bytes: Buffer.byteLength(source), hits: hits['as read'], calls: calls.edited, ms: Object.fromEntries(ways.map((way) => [way, { min: +Math.min(...times[way]).toFixed(3), median: middle(times[way]) }])) }));
}
engine.dispose();
