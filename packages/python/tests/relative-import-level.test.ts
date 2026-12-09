import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly clause: { readonly import: { readonly relative: (input: never) => unknown } } };
const build = engine.build as unknown as Record<string, (config?: unknown) => unknown>;

const relativeIn = (source: string): unknown => {
	const kind = (engine.kinds as unknown as Record<string, number>).RelativeImport!;
	return [...engine.parse(source).$query().$descendants.ofType(kind as never)][0];
};

describe("a relative import's level is the count of its prefix's dots", () => {
	it.each([
		['from . import x\n', 1],
		['from .. import x\n', 2],
		['from ...a import x\n', 3]
	])('%j reads level %i, as the portable level and through the low-level prefix', (source, level) => {
		const node = relativeIn(source) as { readonly level: () => { readonly dots: () => number } };
		expect(node.level().dots()).toBe(level);
		expect(runtime.read(node as never)).toMatchObject({ $path: 'clause.import.relative', level });
	});

	it('builds a low-level relative import from a prefix holding the count', () => {
		expect(String(engine.render(build.relativeImport!({ level: build.importPrefix!({ dots: 2 }) }) as never))).toBe('..');
	});

	it.each([
		['the interpreter', (structure: unknown) => runtime.build(structure as never)],
		['the generated builder', (structure: unknown) => generated.clause.import.relative(structure as never)]
	])('%s builds a portable level from a number and refuses zero or text', (_, portable) => {
		expect(String(engine.render(portable({ $path: 'clause.import.relative', level: 3 }) as never))).toBe('...');
		expect(() => portable({ $path: 'clause.import.relative', level: 0 })).toThrow();
		expect(() => portable({ $path: 'clause.import.relative', level: '..' })).toThrow();
	});
});
