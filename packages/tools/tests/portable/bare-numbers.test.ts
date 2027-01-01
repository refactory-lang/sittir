import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import { TSKindId as PythonKindId } from '../../../python/src/kinds.ts';
import { TSKindId as RustKindId } from '../../../rust/src/kinds.ts';
import { TSKindId as TypeScriptKindId } from '../../../typescript/src/kinds.ts';
import { languageByName } from '../../src/languages.ts';

describe('a bare number in a slot that builds numbers is a number', () => {
	it.each([
		['python', 1, 'return 1'],
		['python', 1.5, 'return 1.5'],
		['python', PythonKindId.True, `return ${PythonKindId.True}`],
		['python', PythonKindId.None, `return ${PythonKindId.None}`],
		['rust', 1, 'return 1'],
		['rust', 1.5, 'return 1.5'],
		['rust', RustKindId.BooleanLiteral, `return ${RustKindId.BooleanLiteral}`],
		['typescript', 1, 'return 1'],
		['typescript', 1.5, 'return 1.5'],
		['typescript', 10n, 'return 10n'],
		['typescript', TypeScriptKindId.True, `return ${TypeScriptKindId.True}`]
	] as const)('%s expression: %s builds %j', async (grammar, value, rendered) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableOn(engine);
		const structure = { $path: 'statement.return', expression: value };
		expect(engine.render(runtime.build(structure as never) as never).toString().replace(/;$/, '')).toBe(rendered);
	});

	it('refuses a bigint where the slot builds no bigint', async () => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableOn(engine);
		expect(() => runtime.build({ $path: 'statement.return', expression: 10n } as never)).toThrow('statement.return.expression takes no bigint');
	});
});

describe('a bare number in a slot with no number taker', () => {
	it.each([
		['python', 'declaration.function', PythonKindId.Identifier, { parameters: [], statements: [] }],
		['python', 'declaration.function', 1.5, { parameters: [], statements: [] }],
		['rust', 'declaration.module', RustKindId.Identifier, {}],
		['typescript', 'declaration.module', TypeScriptKindId.Identifier, {}]
	] as const)('%s %s refuses %s as its name', async (grammar, path, value, lists) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableOn(engine);
		const structure = { $path: path, name: value, ...lists };
		const scalar = Number.isSafeInteger(value) ? 'integer' : 'float';
		expect(() => runtime.build(structure as never)).toThrow(`${path}.name builds no ${scalar} number`);
	});
});
