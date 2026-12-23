import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import csharp from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(csharp, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('takes the pattern a list item holds, alone or in an array', () => {
		const one = build.constantPattern('1');
		const alone = build.recursivePattern({ type: 'A', propertyPatternClause: one });
		expect(String(alone)).toBe(String(build.recursivePattern({ type: 'A', propertyPatternClause: [build.subpattern({ pattern: one })] })));
	});

	it('takes no member in place of the members', () => {
		const method = build.methodDeclaration({ returns: 'T', name: 'M', parameters: build.parameterList(), body: build.block() });
		// @ts-expect-error a declaration list takes its members as arguments, and one alone is not the list
		void (() => build.classDeclaration({ name: 'C', declarationListBody: method }));
		expect(String(build.classDeclaration({ name: 'C', declarationListBody: build.declarationList(method) }))).toContain('T M');
	});
});
