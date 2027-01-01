import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));
const runtime = await portableOn(engine);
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

	it('builds a portable level from a number and refuses zero or text', () => {
		expect(String(engine.render(runtime.build({ $path: 'clause.import.relative', level: 3 }) as never))).toBe('...');
		expect(() => runtime.build({ $path: 'clause.import.relative', level: 0 })).toThrow();
		expect(() => runtime.build({ $path: 'clause.import.relative', level: '..' })).toThrow();
	});
});
