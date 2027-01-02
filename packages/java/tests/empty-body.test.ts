import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

describe.each(engines)('a method body given as an array ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;
	const method = { returnType: 'void', name: 'm', parameters: build.formalParameters() } as const;
	const text = (node: unknown): string => String(node).replace(/\s+/g, '');

	it('is an empty block when the array is empty, and no body when it is left out', () => {
		expect(text(build.methodDeclaration({ ...method, body: [] }))).toBe('voidm(){}');
		expect(text(build.methodDeclaration(method))).toBe('voidm();');
	});

	it('is what the setter makes of the same array', () => {
		const bodiless = build.methodDeclaration(method);
		expect(text(bodiless.$with.body([]))).toBe('voidm(){}');
		expect(text(bodiless.$with.body([]).$with.body())).toBe('voidm();');
	});

	it('leaves out what an empty array would change: the brackets of an array type', () => {
		expect(text(build.variableDeclarator({ name: 'x', dimensions: [] }))).toBe('x');
	});
});
