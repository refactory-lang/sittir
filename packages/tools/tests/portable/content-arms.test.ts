import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../../src/languages.ts';

const WRITTEN: readonly (readonly [grammar: string, path: string, value: string, written: string])[] = [
	['rust', 'literal.string.escape', 'n', '\\n'],
	['rust', 'literal.string.escape', 'x41', '\\x41'],
	['rust', 'literal.string.escape', 'u{41}', '\\u{41}'],
	['rust', 'literal.string.escape', 'u0041', '\\u0041'],
	['rust', 'comment.block', 'x', '/*x*/'],
	['rust', 'comment.block', '', '/**/'],
	['rust', 'macro.identifier.metavariable', 'x', '$x'],
	['python', 'literal.string.escape', 'n', '\\n'],
	['python', 'literal.string.escape', 'x41', '\\x41'],
	['python', 'literal.string.escape', '101', '\\101'],
	['python', 'literal.string.escape', 'N{DASH}', '\\N{DASH}'],
	['python', 'comment.line', ' x', '# x'],
	['typescript', 'literal.string.escape', 'n', '\\n'],
	['typescript', 'comment.line', ' x', '// x'],
	['typescript', 'comment.block', 'x', '/*x*/'],
	['typescript', 'comment.block.doc', '* hello', '/** hello*/']
];

const REFUSED: readonly (readonly [grammar: string, path: string, value: string])[] = [
	['rust', 'literal.string.escape', 'x4'],
	['rust', 'literal.string.escape', 'u{}'],
	['python', 'literal.string.escape', 'x4'],
	['typescript', 'comment.block.doc', 'hello']
];

describe.each(['object', 'arena'] as const)('a path that builds its text through a content slot, on %s storage', (nodeStorage) => {
	it.each(WRITTEN)('%s %s from %j writes %j', async (grammar, path, value, written) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableOn(engine);
		const structure = { $path: path, $value: value };
		expect(String(engine.render(runtime.build(structure) as never)).trimEnd()).toBe(written);
	});

	it.each(REFUSED)('%s %s refuses %j', async (grammar, path, value) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableOn(engine);
		const structure = { $path: path, $value: value };
		expect(() => runtime.build(structure)).toThrow();
	});
});
