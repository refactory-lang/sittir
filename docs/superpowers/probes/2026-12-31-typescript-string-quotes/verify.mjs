import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import ts from '../../../../packages/typescript/src/index.ts';
import { bindString, create } from './string.ts';

const text = $value => ({ $path: 'literal.string.text', $value });
const escape = $value => ({ $path: 'literal.string.escape', $value });
const values = ['', 'abc', 'π🍎', "it's", 'say "hi"', 'both\'"', '\\', '\\u1234', '\t\r\n', '\0x', '\ud800', 'x\\\'"\\\ny'];

for (const nodeStorage of ['object', 'arena']) {
	using portable = await ts.createEngine({ api: 'portable', nodeStorage });
	using engine = await create(nodeStorage);
	const { build, kinds } = engine;
	const parse = source => engine.parse(source + ';').statements()[0].expression();
	const string = bindString(engine);
	let checked = 0;
	function check(node, expected) {
		assert.equal(node.$type, kinds.String);
		assert.equal(node.$render(), expected);
		const parsed = parse(expected);
		assert.equal(parsed.$type, node.$type);
		assert.equal(parsed.open(), parsed.close());
		assert.equal(parsed.open(), expected.startsWith("'") ? kinds.Squote : kinds.Dquote);
		assert.equal(parsed.$render(), expected);
		checked++;
	}

	for (const q of ["'", '"']) {
		using configured = await create(nodeStorage, q);
		const configuredString = bindString(configured);
		check(configuredString({ elements: ['word'] }), q + 'word' + q);
		check(configured.build.string('word'), q + 'word' + q);
		check(string({ elements: [] }, { explicit: q }), q + q);
		const source = q + 'ab' + q;
		const parsed = parse(source);
		const replacement = string({ elements: ['cd'] }, { previous: parsed });
		check(replacement, q + 'cd' + q);
		check(parsed.$with.elements([...replacement.elements()]), q + 'cd' + q);
		check(parsed, source);
		const parts = [text('a'), escape(q), text('b')];
		const escaped = string({ elements: parts }, { prefer: q });
		check(escaped, q + 'a\\' + q + 'b' + q);
		assert.deepEqual(escaped.elements().map(n => n.$render()), ['a', '\\' + q, 'b']);
		const opposite = q === '"' ? "'" : '"';
		check(string({ elements: [text(q)] }, { previous: parsed }), opposite + q + opposite);
		assert.throws(() => string({ elements: [q] }, { explicit: q }), /pattern/);
		for (const value of values) {
			const node = configuredString({ value });
			const literal = node.$render();
			assert.equal(literal[0], q);
			assert.equal(literal.at(-1), q);
			// Only the fixed values above are evaluated. No input files or caller text.
			assert.equal(runInNewContext(literal), value);
			check(node, literal);
		}
	}
	assert.throws(() => string({ elements: ["'", '"'] }), /pattern/);
	assert.throws(() => string({ elements: ['raw\nnewline'] }), /pattern/);
	check(portable.build.literal.string({ elements: [text('a'), escape('n')] }), '"a\\n"');

	// Characterize the unguarded generated API separately from the candidate.
	function observe(make) {
		try { return make().$render(); }
		catch (error) { return error.message.split(':')[0].slice(0, 90); }
	}
	console.log({
		nodeStorage, checked,
		independentEnds: observe(() => build.string({ open: kinds.Squote, close: kinds.Dquote }, 'ab')),
		incompatibleEdit: observe(() => parse("'ab'").$with.elements([build.unescapedDoubleStringFragment("a'b")])),
		portableShorthand: observe(() => portable.build.literal.string({ elements: ['ab'] })),
		portableDoubleQuote: observe(() => portable.build.literal.string({ elements: [text('a"b')] }))
	});
}
