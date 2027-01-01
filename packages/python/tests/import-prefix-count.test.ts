import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

type Engine = (typeof engines)['arena'];
type Accessors = Record<string, (...args: unknown[]) => unknown>;

function prefixIn(engine: Engine, source: string): Accessors {
	const kind = (engine.kinds as unknown as Record<string, number>).ImportPrefix!;
	const node = [...engine.parse(source).$query().$descendants.ofType(kind as never)][0];
	expect(node).toBeDefined();
	return node as unknown as Accessors;
}

function rendered(engine: Engine, node: unknown): string {
	return String(engine.render(node as never));
}

const tokens = (text: string): string => text.replace(/\s+/g, '');

function prefixDataIn(engine: Engine, data: unknown): Record<string, unknown> {
	const kind = (engine.kinds as unknown as Record<string, number>).ImportPrefix!;
	const pending = [data];
	while (pending.length > 0) {
		const next = pending.pop();
		if (next === null || typeof next !== 'object') continue;
		if ((next as { readonly $type?: unknown }).$type === kind) return next as Record<string, unknown>;
		pending.push(...Object.values(next));
	}
	throw new Error('the snapshot holds no import prefix');
}

describe.each(Object.entries(engines))("python's import prefix holds its dots as a count, in %s storage", (_, engine) => {
	it.each([
		['from . import x\n', 1],
		['from .. import x\n', 2],
		['from ...a import x\n', 3]
	])('%j reads %i dots, renders untouched as its source and rebuilds to its tokens', (source, dots) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(prefixIn(engine, source).dots!()).toBe(dots);
		expect(rendered(engine, engine.parse(source))).toBe(source);
		const text = rendered(engine, snapshotOf(engine.parse(source, { depth: Infinity }) as never));
		expect(engine.parse(text).$errors).toHaveLength(0);
		expect(tokens(text)).toBe(tokens(source));
		expect(prefixIn(engine, text).dots!()).toBe(dots);
	});

	it.each([
		['a fraction', 1.5, /_dot` must be a whole number/],
		['zero', 0, /_dot` takes a whole number of at least 1, not 0/],
		['one past the word', 2 ** 32, /_dot` 4294967296 does not fit/],
		['text', '3', /String into rust type `f64` on ImportPrefixNode\._dot/],
		['nothing', undefined, /_dot` takes a whole number of at least 1, not 0/]
	])('refuses to render a snapshot whose count is %s, naming the slot', (_, dot, refusal) => {
		const snapshot = snapshotOf(engine.parse('from ...a import x\n', { depth: Infinity }) as never);
		const prefix = prefixDataIn(engine, snapshot);
		expect(prefix['_dot']).toBe(3);
		if (dot === undefined) delete prefix['_dot'];
		else prefix['_dot'] = dot;
		expect(() => rendered(engine, snapshot)).toThrow(refusal);
	});

	it('builds a count and refuses one below 1, naming the slot', () => {
		const build = engine.build as unknown as Record<string, (config?: unknown) => unknown>;
		expect(rendered(engine, build.importPrefix!({ dots: 3 }))).toBe('...');
		expect(() => build.importPrefix!({ dots: 0 })).toThrow(/dots: takes a whole number of at least 1, not 0/);
		expect(() => build.importPrefix!({})).toThrow(/dots: takes a whole number of at least 1/);
	});
});
