import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	record: await sharedEngine(() => createEngine(language)),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('%s source file', (_, { build, kinds }) => {
	const statements = () => [build.packageClause({ name: 'main' }), build.breakStatement()] as const;

	it('lists its package clause, imports, declarations and statements', () => {
		expect(build.sourceFile({ statements: statements() }).$render()).toBe('package main\nbreak\n');
		expect(build.sourceFile(...statements()).$render()).toBe('package main\nbreak\n');
	});

	it('takes them through its setter', () => {
		expect(build.sourceFile().$with.statements(...statements()).$render()).toBe('package main\nbreak\n');
	});

	it('separates them by a semicolon where told to', () => {
		expect(build.sourceFile({ separator: kinds.Semi }, ...statements()).$render().replace(/\s+/g, '')).toBe('packagemain;break');
	});
});
