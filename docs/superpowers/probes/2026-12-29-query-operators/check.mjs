import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { translate } from './translate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const requireTypes = createRequire(new URL('../../../../packages/types/package.json', import.meta.url));
const ts = requireTypes('typescript');
const raw = readFileSync(join(here, 'examples.mts.in'), 'utf8');
const expected = {
	holes: ['[a,,b]'],
	and: ['f(1)'],
	or: ['f(1)', 'f()', 'g(1)', 'obj.f(2)', 'obj.g(3)'],
	precedence: ['f(1)', 'f()', 'g(1)'],
	grouping: ['f(1)', 'g(1)'],
	negation: ['g(1)', 'obj.f(2)', 'obj.g(3)'],
	last: ['f(1)'],
	match: ['obj.f(2)', 'obj.g(3)'],
	some: ['obj.f(2)', 'obj.g(3)'],
	first: ['f(1)', 'f()'],
	second: ['g(1)', 'g()'],
	empty: ['f()', 'g()'],
	none: []
};

function checkSyntax() {
	for (const input of [
		"calls.filter(c => c.callee().$render() === 'f' && c.arguments().length === 1)",
		"calls.where(c => c.callee.eq('f') || c.callee.eq('g'))",
		"other.where(c => c.a === 'b')",
		"const str = '/* @sittir */'"
	])
		assert.equal(translate(input), input);
	for (const input of [
		'c => c.callee == needle',
		'c => c == needle',
		'c => c.callee === obj.name',
		'c => c.callee.eq(read())',
		'c => c.callee === (n++)',
		'c => doWork(c)',
		'c => c.callee > 1',
		'c => c.callee === c',
		'c => c.callee?.eq(needle)',
		'c => c.callee.some(t => t.property === c)',
		'c => c.callee.some(t => c.callee === needle)',
		'c => c.callee ? a : b',
		'c => { return c.callee.eq(needle) }',
		'async c => c.callee.eq(needle)',
		'({callee}) => callee.eq(needle)',
		'helper',
		'c => c.callee.eq(needle) || sideEffect()',
		'c => c.arguments.count() === -1'
	])
		assert.throws(() => translate('calls.where(/* @sittir */ ' + input + ')'), /query.mts:1:/);
	assert.throws(() => translate("calls.filter(/* @sittir */ c => c.slot === 'x')"), /direct .where/);
	assert.equal(
		translate("v.where(/* @sittir */ c => c.x === 'a || b' && c.y.match(/a&&b/))"),
		"v.where(c => c.x.eq('a || b').and(c.y.match(/a&&b/)))"
	);
	assert.equal(
		translate('v.where(/* @sittir */ c => c.x === n || c.y === n)'),
		'v.where(((n) => c => c.x.eq(n).or(c.y.eq(n)))(n))'
	);
	assert.equal(
		translate("v.where(/* @sittir */ c => c.x === 'a').where(/* @sittir */ c => c.y === 'b')"),
		"v.where(c => c.x.eq('a')).where(c => c.y.eq('b'))"
	);
}

function checkWholeText(work) {
	const variants = [
		['$text(): string', 'string', 'string', true],
		['other(): string', 'string', 'string', false],
		['$text(): string', 'number', 'string', false],
		['$text(): string', 'string', 'unknown', false]
	];
	const files = variants.map(([item, overload, type], i) => {
		const file = join(work, 'future' + i + '.mts');
		const source =
			'declare const ids: { where(fn: (p: { ' +
			item +
			' }) => boolean): void; where(value: ' +
			overload +
			'): void };\n' +
			'declare const needle: ' +
			type +
			';\nids.where(/* @sittir */ p => p == needle)';
		writeFileSync(file, source);
		return file;
	});
	const program = ts.createProgram(files, { strict: true, noLib: true, types: [] });
	for (const [i, file] of files.entries()) {
		const run = () => translate(readFileSync(file, 'utf8'), file, program);
		if (variants[i][3]) assert.match(run(), /ids\.where\(needle\)$/);
		else assert.throws(run, /whole-text equality/);
	}
}

function compile(work) {
	const input = raw.replace(
		'../../../../packages/typescript/dist/index.js',
		join(here, '../../../../packages/typescript/dist/index.js').replaceAll('\\', '/')
	);
	const output = translate(input, 'examples.mts');
	assert.equal(translate(output), output);
	assert.ok(!output.includes('/* @sittir */'));
	const file = join(work, 'examples.mts');
	const bad = join(work, 'invalid.mts');
	writeFileSync(file, output);
	writeFileSync(bad, translate(input.replace('c.callee === needle', 'c.misspelled === needle')));
	const program = ts.createProgram([file, bad], {
		target: ts.ScriptTarget.ESNext,
		module: ts.ModuleKind.NodeNext,
		strict: true,
		skipLibCheck: true,
		types: [],
		rewriteRelativeImportExtensions: true
	});
	const diagnostics = ts.getPreEmitDiagnostics(program);
	const negative = diagnostics.filter((d) => d.file?.fileName === bad);
	const errors = diagnostics.filter((d) => !negative.includes(d));
	if (errors.length) throw new Error(ts.formatDiagnostics(errors, ts.createCompilerHost({})));
	assert.equal(negative.length, 1);
	assert.equal(negative[0].code, 2339);
	assert.match(ts.flattenDiagnosticMessageText(negative[0].messageText, ' '), /misspelled/);
	const emit = program.emit(program.getSourceFile(file));
	assert.equal(emit.emitSkipped, false);
	assert.equal(emit.diagnostics.length, 0);
	return pathToFileURL(join(work, 'examples.mjs')).href;
}

async function compare({ open, views }) {
	const { getActiveBackend } = await import('../../../../packages/typescript/dist/backend.js');
	const { native } = getActiveBackend();
	const saved = new Map();
	const trace = [];
	try {
		for (const [method, position] of [
			['descendants', 4],
			['arenaDescendants', 5]
		]) {
			const run = native[method];
			assert.equal(typeof run, 'function');
			saved.set(method, run);
			native[method] = function (...args) {
				trace.push({ method, plan: args[position] });
				return run.apply(this, args);
			};
		}
		const { default: grammar } = await import('../../../../packages/typescript/dist/index.js');
		for (const nodeStorage of ['object', 'arena']) {
			const engine = await open(grammar, nodeStorage);
			try {
				const cases = views(engine);
				assert.deepEqual(Object.keys(cases), Object.keys(expected));
				for (const [name, pair] of Object.entries(cases)) {
					const plans = pair.map((view) => {
						trace.length = 0;
						const hits = Array.from(view, (n) => n.$render());
						assert.deepEqual(hits, expected[name], nodeStorage + ' ' + name + ' ' + JSON.stringify(hits));
						assert.ok(trace.length > 0, 'expected native execution for ' + name);
						for (const event of trace) {
							assert.equal(event.method, nodeStorage === 'object' ? 'descendants' : 'arenaDescendants');
							assert.ok(JSON.parse(event.plan).op);
						}
						return trace.map((event) => event.plan);
					});
					assert.deepEqual(plans[0], plans[1], nodeStorage + ' wire plans for ' + name);
				}
				console.log(
					nodeStorage +
						': ' +
						Object.keys(cases).length +
						' paired queries matched the expected hits and exact native plans.'
				);
			} finally {
				engine.dispose();
			}
		}
	} finally {
		for (const [method, fn] of saved) native[method] = fn;
	}
}

checkSyntax();
const work = mkdtempSync(join(tmpdir(), 'sittir-operators-'));
try {
	checkWholeText(work);
	await compare(await import(compile(work)));
} finally {
	rmSync(work, { recursive: true, force: true });
}
