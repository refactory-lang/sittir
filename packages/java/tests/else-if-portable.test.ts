import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { api: 'portable', nodeStorage })) })));

const inMethod = (body: string): string => `class A { void f() { ${body} } }`;
const spaceless = (text: unknown): string => String(text).replace(/\s+/g, '');

describe.each(engines)('an if after an else ($nodeStorage storage)', ({ engine }) => {
	const rebuilt = (source: string): unknown => engine.render(engine.build.file(engine.parse(source)));

	it.each(['if (a) { b(); } else if (c) { d(); }', 'if (a) { b(); } else if (c) { d(); } else if (e) { f(); } else { g(); }'])('stays an else if: %s', (body) => {
		const source = inMethod(body);
		expect(spaceless(rebuilt(source))).toBe(spaceless(source));
	});

	it('keeps the block of an else that holds more', () => {
		const source = inMethod('if (a) { b(); } else { if (c) { d(); } e(); }');
		expect(spaceless(rebuilt(source))).toBe(spaceless(source));
	});
});
