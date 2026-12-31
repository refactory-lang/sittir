import { describe, expect, it } from 'vitest';
import ts from 'typescript6';
import { loadCorpusEntries, loadLanguageForGrammar, treeParser, type TSNode } from '../src/validate/common.ts';

const LONGEST_ENTRY = 4000;
const COMMENT = ' // c\n';

interface Gap {
	readonly source: string;
	readonly at: number;
	readonly before: TSNode;
}

const childrenOf = (node: TSNode): TSNode[] => Array.from({ length: node.childCount }, (_, i) => node.child(i)!);
const isLayout = (node: TSNode): boolean => /comment/.test(node.type) || (node.childCount === 0 && /^[\s;]*$/.test(node.text));
const shapeOf = (node: TSNode): string => (node.childCount === 0 ? `${node.type}=${node.text}` : `(${node.type} ${childrenOf(node).filter((child) => !isLayout(child)).map(shapeOf).join(' ')})`);
const leavesOf = (node: TSNode): TSNode[] => (node.childCount === 0 ? (isLayout(node) ? [] : [node]) : childrenOf(node).flatMap((child) => (/comment/.test(child.type) ? [] : leavesOf(child))));
const filled = ({ source, at }: Gap, text: string): string => source.slice(0, at) + text + source.slice(at);
const shown = ({ source, at }: Gap): string => `${source.slice(Math.max(0, at - 16), at)}⏎${source.slice(at, at + 16)}`.replace(/\s+/g, ' ').trim();

const TAKEN_THOUGH_TSC_REFUSES = [
	'as any as Array⏎<number> bar sat',
	'satisfies number⏎[] "foobar" as c',
	'type t = [string⏎?, ...B] // lab',
	'{} f(a < b, c >⏎ d); x as B<T> >',
	', c > d); x as B⏎<T> > c;'
];

const REFUSED_THOUGH_TSC_TAKES = [
	'ter { static⏎ findConfigurati',
	'private static⏎ bar(); privat',
	'private static⏎ async bar(): T;',
	's Foo { static⏎ 2: string; pu',
	'public static⏎ 2: string = \'st',
	'public static⏎ readonly \'hello',
	'tring\'; static⏎ readonly \'hello',
	'{ @foo static⏎ 2: string; @b',
	'e) public static⏎ 2: string = \'st',
	'bar = 5; static⏎ one(a) { return',
	'abstract get⏎ readonlyProp():',
	'let foo: ({a}⏎: Foo) => number',
	'any): asserts x⏎ is number { }',
	'ny) => asserts x⏎ is number;',
	'nds { x: infer X⏎ extends number',
	'rt {}; export {}⏎ from "m"; expor',
	'number; static⏎ #d = 1; acces',
	'!: number; get⏎ #g() { retu',
	'urn 1; } set⏎ #g(v) {} #h()',
	'#h() {} static⏎ #i(): void; s',
	': void; static⏎ #i() {} }',
	'[m]() {} get⏎ x() { retur',
	'urn 1; } set⏎ [g](v) {} } ab'
];

async function gapsOf(grammar: string, judge: (gap: Gap, read: (text: string) => string | undefined) => string | undefined): Promise<{ gaps: number; wrong: { fault: string; gap: string }[] }> {
	using parser = treeParser(await loadLanguageForGrammar(grammar));
	const read = (text: string): string | undefined => {
		using tree = parser.parse(text);
		return tree.root.hasError ? undefined : shapeOf(tree.root);
	};
	const wrong: { fault: string; gap: string }[] = [];
	let gaps = 0;
	for (const { source } of loadCorpusEntries(grammar)) {
		if (source.length > LONGEST_ENTRY) continue;
		using tree = parser.parse(source);
		if (tree.root.hasError) continue;
		const leaves = leavesOf(tree.root);
		for (const [i, before] of leaves.slice(0, -1).entries()) {
			const gap: Gap = { source, at: before.endIndex, before };
			if (source.slice(before.endIndex, leaves[i + 1]!.startIndex).includes('\n') || read(filled(gap, ' ')) !== shapeOf(tree.root)) continue;
			gaps += 1;
			const fault = judge(gap, read);
			if (fault !== undefined) wrong.push({ fault, gap: shown(gap) });
		}
	}
	return { gaps, wrong };
}

describe('a line comment put into a gap of the corpus', () => {
	it('reads in go as the semicolon its line ends in, or as white space, but for a switch whose subject would become its initializer', async () => {
		const endsLine = (text: string): boolean =>
			/^(\+\+|--)$|[)\]}"'`]$/.test(text) ||
			(/[\p{L}\p{N}_.]$/u.test(text) &&
				!/^(case|chan|const|default|defer|else|for|func|go|goto|if|import|interface|map|package|range|select|struct|switch|type|var|\.+)$/.test(text));
		const { gaps, wrong } = await gapsOf('go', (gap, read) => (read(filled(gap, COMMENT)) === read(filled(gap, endsLine(gap.before.text) ? ' ;' : ' ')) ? undefined : 'differs'));

		expect(gaps).toBeGreaterThan(1300);
		expect(wrong.map(({ gap }) => gap)).toEqual(['n() { switch e⏎ { case 1, 2']);
	}, 120_000);

	it('is refused in typescript where tsc refuses it or reads other code', async () => {
		const compiled = (text: string): string | undefined => {
			const file = ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, false);
			let refused = (file as unknown as { parseDiagnostics: readonly unknown[] }).parseDiagnostics.length > 0;
			const shape = (node: ts.Node): string => {
				refused ||= ts.isArrowFunction(node) && text.slice(node.equalsGreaterThanToken.pos, node.equalsGreaterThanToken.end).includes('\n');
				const children: string[] = [];
				ts.forEachChild(node, (child) => void children.push(shape(child)));
				return `(${node.kind}${children.join('') || ((node as ts.Identifier).text ?? '')}${(node as ts.BinaryExpression).operatorToken?.kind ?? (node as ts.PrefixUnaryExpression).operator ?? ''})`;
			};
			const whole = shape(file);
			return refused ? undefined : whole;
		};
		const { gaps, wrong } = await gapsOf('typescript', (gap, read) => {
			const alone = compiled(gap.source);
			if (alone === undefined) return undefined;
			const keeps = read(filled(gap, COMMENT)) === read(gap.source);
			const keepsCompiled = compiled(filled(gap, COMMENT)) === alone;
			return keeps === keepsCompiled ? undefined : keeps ? 'taken' : 'refused';
		});

		expect(gaps).toBeGreaterThan(3900);
		expect(wrong.filter(({ fault }) => fault === 'taken').map(({ gap }) => gap)).toEqual(TAKEN_THOUGH_TSC_REFUSES);
		expect(wrong.filter(({ fault }) => fault === 'refused').map(({ gap }) => gap)).toEqual(REFUSED_THOUGH_TSC_TAKES);
	}, 240_000);
});
