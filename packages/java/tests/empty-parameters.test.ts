import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import java from '../src/index.ts';

const SOURCE = 'class A { A() {} void f() {} record R() {} }';

describe.each(['object', 'arena'] as const)('a parameter list without a parameter (%s storage)', (nodeStorage) => {
	it('reads as an empty list, which the builder takes back', async () => {
		using engine = await createEngine(java, { nodeStorage });
		const { $descendants } = engine.parse(SOURCE).$query();
		const { MethodDeclaration, ConstructorDeclaration, RecordDeclaration, VoidType } = engine.kinds;
		expect([...$descendants.ofType(MethodDeclaration)].map((node) => node.parameters())).toEqual([[]]);
		expect([...$descendants.ofType(ConstructorDeclaration)].map((node) => node.parameters())).toEqual([[]]);
		expect([...$descendants.ofType(RecordDeclaration)].map((node) => node.parameters())).toEqual([[]]);
		expect(String(engine.build.methodDeclaration({ returnType: VoidType, name: 'f', parameters: [], body: [] }))).toBe('void f() {}');
	});
});
