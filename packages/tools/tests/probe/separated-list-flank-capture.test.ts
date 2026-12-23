/**
 * Real-grammar regression coverage for the separator-as-slot design
 * (`AssembledSeparatedList`) against `object_type_content` — the ONE real
 * grammar kind with a genuinely nonterminal separator (`choice(',', ';')`),
 * merged from the former `object_type_content_comma`/`_semi` split by the
 * plan's Task 7. Three concerns:
 *
 * - Wire capture (the `_delimiter` bitflag: leading = 1, trailing = 2): the
 *   `wrap-separated-list-emit` unit tests only assert the EMITTED SOURCE
 *   contains the expected calls; this exercises the actual generated
 *   `wrapObjectTypeContent` against a real parse, locking in the
 *   span-comparison mechanism's runtime correctness (see
 *   `emitSeparatedListWrap`'s doc comment, codegen/src/emitters/wrap.ts).
 * - Render (Task 5/7's `emitListSlot`/`buildSeparatorKindMatchLines`): a
 *   real production bug here (a hardcoded space silently dropping every
 *   separator) was found and fixed only by Task 7's manual `probe-kind`
 *   verification, with no committed regression test at the time — these
 *   `rendered` assertions close that gap.
 * - Reconstruction (`emitSeparatedListFrom`): `from()` on an already-wrapped
 *   separatedList node keeps the instance's own `_delimiter`, threaded
 *   through as a factory option, rather than the factory's default.
 */
import { afterAll, describe, expect, it } from 'vitest';
import type { AnyUntypedNode } from '@sittir/types';
import { probeTrace } from '../../src/probe/kind.ts';
import { loadNativeEngine, disposeNativeEngines } from '../../src/validate/common.ts';
import { requireGrammarModule } from '../../src/grammar-internals.ts';

afterAll(disposeNativeEngines);

describe('separatedList wrap capture — real typescript grammar integration', () => {
	it('captures a present trailing comma with no leading comma', async () => {
		const trace = await probeTrace('typescript', 'type T = { a: string, b: number, };', {
			kind: 'object_type_content',
			engine: 'native'
		});

		expect(trace.trace.native?.deep?.untypedNode).toMatchObject({
			_delimiter: 2
		});
	});

	it('captures no trailing comma when the source has none', async () => {
		const trace = await probeTrace('typescript', 'type T = { a: string, b: number };', {
			kind: 'object_type_content',
			engine: 'native'
		});

		expect(trace.trace.native?.deep?.untypedNode).toMatchObject({
			_delimiter: 0
		});
	});
});

describe('separatedList render — real typescript grammar integration (nonterminal separator)', () => {
	it('preserves a trailing semicolon separator on round-trip', async () => {
		const trace = await probeTrace('typescript', 'interface Foo { a: string; b: number; }', {
			kind: 'object_type_content',
			engine: 'native'
		});

		const rendered = trace.trace.native?.deep?.rendered ?? '';
		expect(rendered).toContain(';');
		expect(rendered).not.toContain(',');
	});

	it('renders a copy of a comma list with the separator the source wrote between its members', async () => {
		const trace = await probeTrace('typescript', 'type Foo = { a: string, b: number };', {
			kind: 'object_type_content',
			engine: 'native'
		});

		expect(trace.trace.native?.deep?.rendered ?? '').toMatch(/a: string,\s*b: number/);
	});

	it('renders a copy without its layout with the options separator between its members', async () => {
		const trace = await probeTrace('typescript', 'type Foo = { a: string, b: number };', {
			kind: 'object_type_content',
			engine: 'native'
		});
		const { $_layout: layout, ...bare } = trace.trace.native!.deep!.untypedNode as AnyUntypedNode & { readonly $_layout?: object };

		expect(layout).toBeDefined();
		expect((await loadNativeEngine('typescript')).render(bare as AnyUntypedNode).toString()).toMatch(/a: string;\s*b: number/);
	});

	it('recovers from a mixed comma/semicolon separator without dropping content', async () => {
		const trace = await probeTrace('typescript', 'type Foo = { a, b; c };', {
			kind: 'object_type_content',
			engine: 'native'
		});

		const rendered = trace.trace.native?.deep?.rendered ?? '';
		expect(rendered).toContain('a');
		expect(rendered).toContain('b');
		expect(rendered).toContain('c');
	});
});

describe('separatedList from() reconstruction — preserves original separator facts', () => {
	it('preserves a trailing semicolon when reconstructing an already-wrapped node', async () => {
		const trace = await probeTrace('typescript', 'interface Foo { a: string; b: number; }', {
			kind: 'object_type_content',
			engine: 'native'
		});

		const wrapped = trace.trace.native?.deep?.untypedNode as { _delimiter?: number };
		expect(((wrapped._delimiter ?? 0) & 2) !== 0).toBe(true);

		const { _fromMap } = await requireGrammarModule('typescript', 'factories/coerce.ts');
		const coerce = _fromMap.object_type_content;
		if (coerce === undefined) throw new Error('Missing object_type_content coercion');
		const reconstructed = coerce(wrapped);
		expect((((reconstructed as unknown as { _delimiter?: number })._delimiter ?? 0) & 2) !== 0).toBe(true);
		const rendered = (await loadNativeEngine('typescript')).render(reconstructed as never).toString();
		expect(rendered).toContain(';');
		expect(rendered).not.toContain(',');
	});
});
