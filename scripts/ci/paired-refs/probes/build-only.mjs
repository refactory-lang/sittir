// Usage: node built-tree-query.mjs <tree> <grammar> <object|arena> <source file>
// What a query costs, in ms, on a tree that was built, on one with one edit in
// it, and on the same code as it was read: a walk that finds nothing, a walk
// that makes every node, a condition and the first hit; and what building that
// tree costs, with no query. Prints a line of JSON. A tree that
// can't search built nodes gives the numbers of the read tree alone.
// FROM=src reads a tree's sources instead of its build.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const [root, grammar, storage, file] = process.argv.slice(2);
const from = process.env.FROM === 'src' ? ['src', 'ts'] : ['dist', 'js'];
const load = (pkg, name) => import(`${root}/packages/${pkg}/${from[0]}/${name}.${from[1]}`);
const { createEngine } = await load('common', 'index');
const engine = await createEngine((await load(grammar, 'index')).default, { nodeStorage: storage });
const { build: b, kinds: K } = engine;
const source = readFileSync(file, 'utf8');

const STATEMENTS = 2000;
const range = (make) => Array.from({ length: STATEMENTS }, (_, i) => make(i));
const cases = {
	python: { none: K.ClassDefinition, call: K.Call, where: (c) => c.callee.match(/^self\./), edited: K.FunctionDefinition, made: () => b.module(...range((i) => b.expressionStatement(b.call({ callee: b.identifier(`f${i}`), arguments: b.argumentList(b.identifier('a'), b.identifier('b')) })))) },
	typescript: { none: K.ClassDeclaration, call: K.CallExpressionCall, where: (c) => c.callee.match(/^refuse/), edited: K.FunctionDeclaration, made: () => b.program({ statements: range((i) => b.expressionStatement(b.callExpression.call({ callee: b.identifier(`f${i}`), arguments: b.arguments(b.identifier('a'), b.identifier('b')) }))) }) },
	rust: { none: K.EnumItem, call: K.CallExpression, where: (c) => c.function.match(/^self\./), edited: K.FunctionItem, made: () => b.sourceFile({ statements: range((i) => b.functionItem({ name: b.identifier(`f${i}`), parameters: b.parameters(), body: b.block({ statements: [] }) })) }) }
}[grammar];

const count = (view) => { let n = 0; for (const _ of view) n++; return n; };
const under = (node) => node.$query().$descendants;
const asks = {
	nothing: (node) => count(under(node).ofType(cases.none)),
	every: (node) => count(under(node)),
	first: (node) => (under(node).ofType(cases.call).find() === undefined ? 0 : 1),
	condition: (node) => count(under(node).ofType(cases.call).where(cases.where))
};
if (process.env.FRESH === undefined) {
	const read = engine.parse(source);
	const edited = engine.parse(source);
	const functions = [...under(edited).ofType(cases.edited)];
	functions[functions.length >> 1].$update((draft) => void (draft.name = 'renamed'));
	globalThis.trees = { read, edited, built: cases.made() };
}

const PASSES = 160;
const WARMUP = 40;
const result = { grammar, storage };
const timed = (run) => {
	const times = [];
	let hits = 0;
	for (let i = 0; i < PASSES; i++) {
		const t = performance.now();
		hits = run();
		if (i >= WARMUP) times.push(performance.now() - t);
	}
	times.sort((x, y) => x - y);
	return { hits, min: +times[0].toFixed(3), median: +times[times.length >> 1].toFixed(3) };
};
result.build = { alone: timed(() => (cases.made(), STATEMENTS)) };
for (const [tree, node] of []) {
	if (tree !== 'read') {
		try { under(node); } catch { continue; }
		if (typeof node.$query !== 'function') continue;
	}
	result[tree] = {};
	for (const [ask, run] of Object.entries(asks)) {
		result[tree][ask] = timed(() => run(node));
	}
}
console.log(JSON.stringify(result));
