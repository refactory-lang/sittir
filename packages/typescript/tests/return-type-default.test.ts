import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const ts = await sharedEngine(() => createEngine(typescript));
const { build, kinds: k } = ts;

type Rendered = { $render(): string };
const makers: Readonly<Record<string, (returnType: never) => Rendered>> = {
	function_declaration: (returnType) => build.functionDeclaration({ name: 'f', parameters: [], returnType, body: [] }),
	function_expression: (returnType) => build.functionExpression({ parameters: [], returnType, body: [] }),
	generator_function: (returnType) => build.generatorFunction({ parameters: [], returnType, body: [] }),
	generator_function_declaration: (returnType) => build.generatorFunctionDeclaration({ name: 'f', parameters: [], returnType, body: [] }),
	function_signature: (returnType) => build.functionSignature({ name: 'f', parameters: [], returnType }),
	call_signature: (returnType) => build.callSignature({ parameters: [], returnType }),
	method_definition: (returnType) => build.methodDefinition.plain({ name: 'm', parameters: [], returnType, body: [] }),
	method_signature: (returnType) => build.methodSignature.plain({ name: 'm', parameters: [], returnType }),
	abstract_method_signature: (returnType) => build.abstractMethodSignature.plain({ name: 'm', parameters: [], returnType })
};

describe.each(Object.entries(makers))('the return type of a %s', (_, make) => {
	it.each([
		['A', 'A'],
		['this', 'this'],
		['undefined', 'undefined'],
		['string', k.StringKeyword],
		['null', k.Null]
	])('takes %s as an ordinary annotation', (text, returnType) => {
		expect(make(returnType as never).$render()).toContain(`): ${text}`);
	});

	it('takes a node of a type, and keeps an assertion it is given', () => {
		expect(make(build.arrayType('A') as never).$render()).toContain('): A[]');
		expect(make(build.assertsAnnotation(build.asserts('x')) as never).$render()).toContain('): asserts x');
	});
});

it('the type of a getter takes a bare type', () => {
	expect(build.methodDefinition.getter({ name: 'm', type: 'A', body: [] }).$render()).toContain('get m(): A');
});
