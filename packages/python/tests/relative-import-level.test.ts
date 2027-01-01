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
		const [statement] = (runtime.read(engine.parse(source) as never) as { readonly statements: readonly unknown[] }).statements;
		expect(statement).toMatchObject({ $path: 'statement.import.from', level });
	});

	it('builds a low-level relative import from a prefix holding the count', () => {
		expect(String(engine.render(build.relativeImport!({ level: build.importPrefix!({ dots: 2 }) }) as never))).toBe('..');
	});

	it("builds a portable import's level from a number, with a module and without, and refuses zero or text", () => {
		const from = (rest: object) => String(engine.render(runtime.build({ $path: 'statement.import.from', names: [{ $path: 'identifier.qualified', name: 'x' }], ...rest } as never) as never)).trimEnd();
		expect(from({ level: 3 })).toBe('from ... import x');
		const module = { $path: 'identifier.qualified', name: 'm' };
		expect(from({ level: 2, module })).toBe('from .. m import x');
		expect(from({ module })).toBe('from m import x');
		expect(() => from({ level: 0 })).toThrow();
		expect(() => from({ level: '..' })).toThrow();
		expect(() => from({})).toThrow();
	});
});
