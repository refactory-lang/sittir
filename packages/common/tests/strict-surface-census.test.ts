import { describe, it, expect } from 'vitest';
import { createEngine } from '../src/create-engine.ts';
import rust from '@semmetree/rust';
import python from '@semmetree/python';
import typescript from '@semmetree/typescript';

const FUNCTION_OWN = new Set(['length', 'name', 'prototype', 'arguments', 'caller']);

function pathsOf(namespace: object): string[] {
	const rows: string[] = [];
	const walk = (value: unknown, path: string, stack: readonly unknown[]): void => {
		if (typeof value !== 'function' && (typeof value !== 'object' || value === null)) {
			rows.push(`${path}\t${typeof value}`);
			return;
		}
		rows.push(`${path}\t${typeof value === 'function' ? 'call' : 'object'}`);
		if (stack.includes(value)) return;
		for (const key of Object.getOwnPropertyNames(value)) {
			if (typeof value === 'function' && FUNCTION_OWN.has(key)) continue;
			walk((value as Record<string, unknown>)[key], `${path}.${key}`, [...stack, value]);
		}
	};
	for (const key of Object.getOwnPropertyNames(namespace)) walk((namespace as Record<string, unknown>)[key], key, [namespace]);
	return rows.sort();
}

const namespaces: readonly (readonly [string, object, object])[] = [
	['rust', (await createEngine(rust)).build, (await createEngine(rust, { api: 'strict' })).build],
	['python', (await createEngine(python)).build, (await createEngine(python, { api: 'strict' })).build],
	['typescript', (await createEngine(typescript)).build, (await createEngine(typescript, { api: 'strict' })).build]
];

describe("the strict builder namespace has the default namespace's shape", () => {
	it.each(namespaces)('%s: every path, and whether it is callable, is the same in both namespaces', (_grammar, loose, strict) => {
		expect(pathsOf(strict)).toEqual(pathsOf(loose));
	});
});
