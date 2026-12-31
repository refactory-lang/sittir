import { describe, expect, it } from 'vitest';
import { namespaceSection, namespaceTree, readsStating, structurePathsAt } from '../namespaces.ts';

const tree = (entries: Record<string, readonly string[]>) =>
	namespaceTree(new Map(Object.entries(entries).map(([kind, vocabs]) => [kind, vocabs.map((vocab) => ({ vocab }))])), [], []);

describe('structurePathsAt', () => {
	const KINDS = ['declaration.member.method.public', 'declaration.member.method.public.static', 'declaration.member.method.static', 'expression.call', 'statement.if'];

	it('takes a path and what lies under it as one root, and names apart the paths that state its facts in another order', () => {
		expect(structurePathsAt('declaration.member.method.static', [], KINDS)).toEqual({ under: ['declaration.member.method.static'], also: ['declaration.member.method.public.static'] });
	});

	it('answers a path no read is spelled under by the reads that state its facts, the broadest of them', () => {
		const reads = ['declaration.member.method.extern.public', 'declaration.member.method.public', 'declaration.member.method.public.static', 'declaration.member.method.static'];
		expect(readsStating('declaration.member.method.public', [], reads)).toEqual(['declaration.member.method.public']);
		expect(readsStating('declaration.member.method.extern', [], reads)).toEqual(['declaration.member.method.extern.public']);
		expect(readsStating('declaration.member.method.private', [], reads)).toEqual([]);
	});

	it('adds as a root what an alias of the language places under the path', () => {
		const alias = { name: 'Expression.If', path: 'expression.if', targetName: 'Statement.If', target: 'statement.if', feature: undefined };
		expect(structurePathsAt('expression', [alias], KINDS)).toEqual({ under: ['expression', 'statement.if'], also: [] });
	});
});

describe('namespaceTree', () => {
	it('admits a crossing under every path whose facts it names', () => {
		const root = tree({
			raw: ['literal.string.raw'],
			interpolated_raw: ['literal.string.interpolated.raw'],
			plain: ['literal.string'],
			rawness: ['literal.string.rawness'],
			other_root: ['expression.string.raw']
		});
		const string = root.children.get('literal')?.children.get('string');
		expect(string?.children.get('raw')?.kinds).toEqual(['interpolated_raw', 'raw']);
		expect(string?.children.get('interpolated')?.kinds).toEqual(['interpolated_raw']);
	});

	it('nests every claimed path under its prefixes, each node holding the kinds read at or under it', () => {
		const root = tree({
			binary_expression: ['expression.binary', 'expression.binary.add'],
			call_expression: ['expression.call']
		});
		expect([...root.children.keys()]).toEqual(['expression']);
		const expression = root.children.get('expression')!;
		expect(expression.kinds).toEqual(['binary_expression', 'call_expression']);
		expect(expression.children.get('binary')?.children.get('add')?.kinds).toEqual(['binary_expression']);
		expect(expression.children.get('call')?.path).toBe('expression.call');
	});
});

describe('namespaceSection', () => {
	it("counts each depth's paths, the kinds read exactly there, and the paths refining a read path", () => {
		const entries = new Map(
			Object.entries({
				binary: ['expression.binary', 'expression.binary.add'],
				assign: ['expression.assignment.add'],
				call: ['expression.call']
			}).map(([kind, vocabs]) => [kind, vocabs.map((vocab) => ({ vocab }))])
		);
		expect(namespaceSection(entries)).toEqual({
			levels: [
				{ depth: 1, paths: 1, kinds: 0, refinements: 0 },
				{ depth: 2, paths: 3, kinds: 2, refinements: 0 },
				{ depth: 3, paths: 2, kinds: 2, refinements: 1 }
			]
		});
	});
});
