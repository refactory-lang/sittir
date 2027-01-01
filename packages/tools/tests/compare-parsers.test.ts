import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceSpans } from '@semmetree/common';
import { load } from '../src/codegen-surface.ts';
import { compareParsers, createSpanComparison, formatParserComparison, namedSpans, type NamedSpan } from '../src/compare/parsers.ts';
import { repoTreeNamed } from '../src/compare/repo-tree.ts';

const span = (kind: string, start: number, end: number, ...children: NamedSpan[]): NamedSpan => ({ kind, start, end, children });

describe('comparing two named-span trees of one source', () => {
	const source = 'dyn A + B';

	it('reports spans that partly overlap, under the head parent', () => {
		const spans = createSpanComparison();
		spans.add('a.rs', source, span('file', 0, 9, span('bounds', 0, 9, span('dyn', 0, 5))), span('file', 0, 9, span('dyn', 0, 9, span('elements', 4, 9))));
		expect(spans.overlaps()).toMatchObject([{ baseKind: 'dyn', headKind: 'elements', within: 'dyn', count: 1, files: 1 }]);
		expect([...spans.restructuredFiles()]).toEqual(['a.rs']);
	});

	it('reports a base kind whose spans the head reads in two ways, and not one the head only renames', () => {
		const spans = createSpanComparison();
		const base = (): NamedSpan => span('file', 0, 9, span('type', 0, 3));
		spans.add('a.rs', source, base(), span('root', 0, 9, span('type_a', 0, 3)));
		spans.add('b.rs', source, base(), span('root', 0, 9, span('type_a', 0, 3)));
		expect(spans.splitKinds()).toEqual([]);
		spans.add('c.rs', source, base(), span('root', 0, 9, span('type_b', 0, 3)));
		expect(spans.splitKinds()).toMatchObject([{ baseKinds: 'type', spans: 3, readings: [{ headKinds: 'type_a', count: 2 }, { headKinds: 'type_b', count: 1 }] }]);
		expect([...spans.rereadFiles()]).toEqual(['c.rs']);
		expect([...spans.restructuredFiles()]).toEqual([]);
	});
});

describe('each way two trees of `a + b + c` can differ', () => {
	const source = 'a + b + c';
	const sum = (start: number, end: number, ...children: NamedSpan[]): NamedSpan => span('sum', start, end, ...children);
	const [a, b, c] = [span('id', 0, 1), span('id', 4, 5), span('id', 8, 9)];
	const flat = span('file', 0, 9, sum(0, 9, a, b, c));
	const left = span('file', 0, 9, sum(0, 9, sum(0, 5, a, b), c));
	const right = span('file', 0, 9, sum(0, 9, a, sum(4, 9, b, c)));
	const compared = (base: NamedSpan, head: NamedSpan) => {
		const spans = createSpanComparison();
		spans.add('x.rs', source, base, head);
		return spans;
	};

	it('a flat list the head nests: a span only the head has', () => {
		const spans = compared(flat, left);
		expect(spans.newKinds()).toMatchObject([{ headKinds: 'sum', count: 1, files: 1 }]);
		expect([...spans.addedFiles()]).toEqual(['x.rs']);
		expect(spans.overlaps()).toEqual([]);
	});

	it('a nested list the head flattens: a base kind that is gone', () => {
		const spans = compared(left, flat);
		expect(spans.renamedKinds()).toMatchObject([{ baseKinds: 'sum', headKinds: '(no node)', count: 1, files: 1 }]);
		expect(spans.newKinds()).toEqual([]);
	});

	it('a kind renamed at every place', () => {
		const spans = compared(span('file', 0, 9, sum(0, 9)), span('file', 0, 9, span('product', 0, 9)));
		expect(spans.renamedKinds()).toMatchObject([{ baseKinds: 'file>sum', headKinds: 'file>product', count: 1, files: 1 }]);
		expect(spans.splitKinds()).toEqual([]);
	});

	it('left grouping read as right grouping: a partial overlap, and a span only the head has', () => {
		const spans = compared(left, right);
		expect(spans.overlaps()).toMatchObject([{ baseKind: 'sum', headKind: 'sum' }]);
		expect(spans.newKinds()).toMatchObject([{ headKinds: 'sum' }]);
	});
});

describe('a source with characters of more than one byte', () => {
	const source = '// é 😀\nfn f() {}\n';
	const bytesBefore = (text: string): number => Buffer.byteLength(source.slice(0, source.indexOf(text)));

	it('spans its nodes in bytes', async () => {
		const { languageOf, treeParser } = await load('engineLoader');
		using parser = treeParser(await languageOf(repoTreeNamed('HEAD').read('packages/rust/.smtree/parser.wasm')));
		using tree = parser.parse(source);
		const [, item] = namedSpans(tree.root, sourceSpans(source)).children;
		expect(item).toMatchObject({ kind: 'function_item', start: bytesBefore('fn'), end: bytesBefore('}') + 1 });
	});

	it('quotes the text at a byte span', () => {
		const spans = createSpanComparison();
		const item = { start: bytesBefore('fn'), end: bytesBefore('}') + 1 };
		const tree = (kind: string): NamedSpan => span('file', 0, Buffer.byteLength(source), span(kind, item.start, item.end));
		spans.add('u.rs', source, tree('function_item'), tree('method'));
		expect(spans.renamedKinds()[0]!.examples[0]).toContain('⟦fn f() {}⟧');
	});
});

describe('naming a tree', () => {
	it('reads a file of a git ref and of a checkout path alike', () => {
		const committed = repoTreeNamed('HEAD');
		const checkout = repoTreeNamed(join(import.meta.dirname, '..', '..', '..'));
		expect(committed.label).toMatch(/^HEAD \([0-9a-f]{9}\)$/);
		expect(Buffer.from(committed.read('LICENSE')).equals(Buffer.from(checkout.read('LICENSE')))).toBe(true);
	});

	it('refuses a name that is neither', () => {
		expect(() => repoTreeNamed('no-such-ref')).toThrow();
	});
});

describe('comparing a parser with itself over real files', () => {
	const directory = mkdtempSync(join(tmpdir(), 'compare-parsers-'));
	writeFileSync(join(directory, 'clean.rs'), 'fn f() { let a = 1; }\n');
	writeFileSync(join(directory, 'broken.rs'), 'fn f( {\n');
	writeFileSync(join(directory, 'large.rs'), `// ${'x'.repeat(200)}\n`);
	writeFileSync(join(directory, 'notes.txt'), 'not rust\n');
	const options = { grammar: 'rust', base: 'HEAD', head: 'HEAD', directories: [directory], timeoutSeconds: 60, maxBytes: 100, every: 1 };

	it('finds no disagreement and accounts for every file', async () => {
		const comparison = await compareParsers(options);
		expect(comparison.files).toEqual({ found: 3, notSampled: 0, tooLarge: 1, outOfTime: 0, cleanOnBoth: 1, errorOnBoth: 1, errorOnlyOnBase: 0, errorOnlyOnHead: 0 });
		expect(comparison.restructuredFiles).toEqual([]);
		expect(comparison.rereadFiles).toEqual([]);
		expect(formatParserComparison(comparison, 5).split('\n')[0]).toBe('of 2 files, 0 differ in structure; 0 more give a kind a less common reading; 0 have spans only the head has; none newly fails to parse');
	});

	it('counts the files left at the time limit, and the ones the sample leaves out', async () => {
		expect((await compareParsers({ ...options, timeoutSeconds: 0 })).files).toMatchObject({ found: 3, outOfTime: 3 });
		expect((await compareParsers({ ...options, every: 2 })).files).toMatchObject({ found: 3, notSampled: 1 });
	});
});
