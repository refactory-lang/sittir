import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			loose: await sharedEngine(() => createEngine(python, { nodeStorage, verifyStructure })),
			strict: await sharedEngine(() => createEngine(python, { nodeStorage, verifyStructure, api: 'strict' }))
		}))
	)
);

describe.each(engines)('a form named after a keyword takes the slot it leaves ($nodeStorage storage, $verifyStructure)', ({ loose, strict }) => {
	const { build } = loose;

	it('keyword_pattern takes the name', () => {
		expect(String(build.keywordPattern.true('a'))).toBe('a=True');
		expect(String(build.keywordPattern.wildcardPattern(build.identifier('a')))).toBe('a=_');
		expect(String(build.keywordPattern.none({ name: 'a' }))).toBe('a=None');
		expect(String(strict.build.keywordPattern.false(strict.build.identifier('a')))).toBe('a=False');
	});

	it('key_value_pattern takes the value, or what builds it', () => {
		const one = build.integer.decimal('1');
		expect(String(build.keyValuePattern.true(build.casePattern(one)))).toBe('True: 1');
		expect(String(build.keyValuePattern.true(one))).toBe('True: 1');
		expect(String(build.keyValuePattern.none({ value: build.casePattern(one) }))).toBe('None: 1');
	});

	it('import_from_statement takes the module', () => {
		const module = build.dottedName({ name: 'a' });
		expect(String(build.importFromStatement.wildcardImport(module))).toBe('from a import *');
		expect(String(build.importFromStatement.wildcardImport({ moduleName: module }))).toBe('from a import *');
		expect(String(strict.build.importFromStatement.wildcardImport(strict.build.dottedName({ name: strict.build.identifier('a') })))).toBe('from a import *');
	});
});
