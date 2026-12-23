import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/index.ts';
import csharp from '../../csharp/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import scm from '../../scm/src/index.ts';
import typescript from '../../typescript/src/index.ts';

type Part = (number: number) => string;

interface Comments {
	parts: Part[];
	/** What finds each of them in a text, without the line break one may end with. */
	mark: RegExp;
}

interface ListCase {
	language: unknown;
	kind: string;
	slot: string;
	/** Whether the slot's setter takes its items as arguments, not as one array. */
	spread?: true;
	/** The source: the text around the list, `<` where the list starts, its two items, and `>` where it ends. */
	source: [before: string, first: string, second: string, after: string];
	separators: string[];
	/** Whether its separator can't start a line, but after a line comment. */
	endsLine?: true;
	comments: Comments;
}

const BREAKS: Part[] = [() => '\n', () => '\n\n', () => '\n\n\n'];
const C: Comments = { parts: [(number) => `/* c${number} */`, (number) => `/* c${number}\n m */`, (number) => `// c${number}\n`], mark: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g };
const RUST: Comments = { ...C, parts: [...C.parts, (number) => `/// c${number}\n`] };
const PYTHON: Comments = { parts: [(number) => `# c${number}\n`], mark: /#[^\n]*/g };
const PYTHON_BRACKETS: Comments = { parts: [...PYTHON.parts, () => '\\\n'], mark: /#[^\n]*|\\(?=\n)/g };
const SCM: Comments = { parts: [(number) => `; c${number}\n`], mark: /;[^\n]*/g };

const LISTS: Record<string, ListCase> = {
	'a typescript array': { language: typescript, kind: 'Array', slot: 'elements', source: ['<[', 'a', 'b', ']>;\n'], separators: [','], comments: C },
	'a typescript array of keywords': { language: typescript, kind: 'Array', slot: 'elements', source: ['<[', 'true', 'null', ']>;\n'], separators: [','], comments: C },
	'typescript statements': { language: typescript, kind: 'StatementBlock', slot: 'statements', spread: true, source: ['function f() <{ ', 'a();', 'b();', ' }>\n'], separators: [''], comments: C },
	'typescript class members': { language: typescript, kind: 'ClassBody', slot: 'members', spread: true, source: ['class C <{\n', 'a;', 'b;', '\n}>\n'], separators: [''], comments: C },
	'a typescript union': { language: typescript, kind: 'OrTypeExpression', slot: 'types', spread: true, source: ['type A = <', 'a', 'b', '>;\n'], separators: ['|'], comments: C },
	'a typescript union that starts with its operator': { language: typescript, kind: 'OrTypeExpression', slot: 'types', spread: true, source: ['type A = <| ', 'a', 'b', '>;\n'], separators: ['|'], comments: C },
	'a typescript intersection': { language: typescript, kind: 'AndTypeExpression', slot: 'types', spread: true, source: ['type A = <', 'a', 'b', '>;\n'], separators: ['&'], comments: C },
	'a typescript intersection that starts with its operator': { language: typescript, kind: 'AndTypeExpression', slot: 'types', spread: true, source: ['type A = <& ', 'a', 'b', '>;\n'], separators: ['&'], comments: C },
	'rust arguments': { language: rust, kind: 'Arguments', slot: 'elements', source: ['fn f() { g<(', 'true', 'b', ')>; }\n'], separators: [','], comments: RUST },
	'rust statements': { language: rust, kind: 'Block', slot: 'statements', spread: true, source: ['fn f() <{ ', 'a();', 'b();', ' }>\n'], separators: [''], comments: RUST },
	'rust fields': { language: rust, kind: 'FieldDeclarationList', slot: 'elements', source: ['struct S <{\n', 'a: u8', 'b: u8', '\n}>\n'], separators: [','], comments: RUST },
	'a python list': { language: python, kind: 'List', slot: 'elements', source: ['<[', 'True', 'b', ']>\n'], separators: [','], comments: PYTHON_BRACKETS },
	'python 2 print arguments after a file': { language: python, kind: 'PrintChevronArguments', slot: 'items', source: ['print >>f<, ', 'a', 'b', '>\n'], separators: [','], endsLine: true, comments: PYTHON },
	'python statements': { language: python, kind: 'Module', slot: 'statements', spread: true, source: ['<', 'x = 1', 'y = 2', '\n>'], separators: ['', ';'], comments: PYTHON },
	'go arguments': { language: go, kind: 'ArgumentList', slot: 'elements', source: ['package p\n\nfunc f() {\n\tg<(', 'a', 'b', ')>\n}\n'], separators: [','], comments: C },
	'go arguments after a type': { language: go, kind: 'SpecialArgumentListGroup', slot: 'expressions', source: ['package p\n\nfunc f() {\n\tmake([]int<, ', 'a', 'b', '>)\n}\n'], separators: [','], endsLine: true, comments: C },
	'go statements': { language: go, kind: 'Statements', slot: 'items', spread: true, source: ['package p\n\nfunc f() {\n\t<', 'a()', 'b()', '>\n}\n'], separators: ['', ';'], comments: C },
	'java arguments': { language: java, kind: 'ArgumentList', slot: 'expressions', source: ['class A { void f() { g<(', 'a', 'b', ')>; } }\n'], separators: [','], comments: C },
	'java statements': { language: java, kind: 'Block', slot: 'statements', spread: true, source: ['class A { void f() <{ ', 'a();', 'b();', ' }> }\n'], separators: [''], comments: C },
	'c# arguments': { language: csharp, kind: 'ArgumentList', slot: 'arguments', source: ['class A { void F() { G<(', 'a', 'b', ')>; } }\n'], separators: [','], comments: C },
	'c# interfaces after a base class': { language: csharp, kind: 'RecordBasePrimaryConstructor', slot: 'names', source: ['record R(int X) : B(1)<, ', 'I', 'J', '>;\n'], separators: [','], endsLine: true, comments: C },
	'c# statements': { language: csharp, kind: 'Block', slot: 'statements', spread: true, source: ['class A { void F() <{ ', 'a();', 'b();', ' }> }\n'], separators: [''], comments: C },
	'scm patterns': { language: scm, kind: 'Program', slot: 'definitions', spread: true, source: ['<', '(a)', '(b)', '\n>'], separators: [''], comments: SCM }
};

const startsLine = (text: string, separators: string[]) => text.split('\n').some((line, at, lines) => at > 0 && separators.some((separator) => line.trimStart().startsWith(separator)) && !lines[at - 1]!.includes('//'));
const breaks = (text: string) => /^\n+$/.test(text);

/** Every text of up to two parts between two items, with the separator at each place among them. */
function gapsOf({ separators, comments }: ListCase): string[] {
	const parts = [...BREAKS, ...comments.parts];
	const runs = [[], ...parts.map((part) => [part(1)]), ...parts.flatMap((one) => parts.map((two) => [one(1), two(2)]))].filter(([one, two]) => !(one && two && breaks(one) && breaks(two)));
	const join = (texts: string[]) => texts.reduce((text, next) => `${text}${text.endsWith('\n') || /^[\n,;]/.test(next) ? '' : ' '}${next}`, '');
	return separators.flatMap((separator) => (separator === '' ? runs.map(join) : runs.flatMap((run) => Array.from({ length: run.length + 1 }, (_, at) => join([...run.slice(0, at), separator, ...run.slice(at)])))));
}

/** The comments of `text` in order, each with the blank lines before it, and the blank lines before its end. */
function contentOf(text: string, { mark }: Comments): string[] {
	const blanks = (gap: string) => '⏎'.repeat(Math.max(...gap.split(/\S+/).map((run) => Math.min(run.split('\n').length - 2, 2)), 0));
	let at = 0;
	const found = [...text.matchAll(mark)].map((comment) => {
		const before = blanks(text.slice(at, comment.index));
		at = comment.index + comment[0].length;
		return before + comment[0];
	});
	return [...found, blanks(text.slice(at))];
}

describe.each(['object', 'arena'] as const)('a list given its own items back (%s storage)', (nodeStorage) => {
	it.each(Object.entries(LISTS))('%s keep what lies between two of them, whatever it is', async (_, list) => {
		using engine = (await createEngine(list.language as never, { nodeStorage })) as any;
		const { slot, spread, source: [before, first, second, after], separators, endsLine, comments } = list;
		const [head, open] = before.split('<') as [string, string];
		const [close, tail] = after.split('>') as [string, string];
		const parse = (text: string) => {
			const root = engine.parse(head + text + tail);
			const node = root.$type === engine.kinds[list.kind] ? root : [...root.$query().$descendants.ofType(engine.kinds[list.kind])][0];
			return { errors: root.$errors.length, node, items: node === undefined ? [] : [...(slot === 'items' ? node : node[slot]())] };
		};
		const rebuild = (node: any, items: unknown[]): string => (spread ? node.$with[slot](...items) : node.$with[slot](items)).$render();
		const between = (text: string) => contentOf(text.slice(text.indexOf(first) + first.length, text.lastIndexOf(second)), comments);
		const commentsOf = (...texts: string[]) => String(texts.flatMap((text) => text.match(comments.mark) ?? []).sort());
		const reads = (text: string, ...expected: string[]) => {
			const { errors, items } = parse(text);
			const bare = text.replace(comments.mark, '');
			const found = [first, second].filter((item) => bare.includes(item)).sort((one, other) => bare.indexOf(one) - bare.indexOf(other));
			return errors === 0 && items.length === expected.length && String(found) === String(expected);
		};
		const wrong: string[] = [];
		let checked = 0;
		for (const gap of gapsOf(list)) {
			const text = open + first + gap + second + close;
			const { errors, node, items } = parse(text);
			if (errors || items.length !== 2) continue;
			checked++;
			const same = rebuild(node, items);
			const again = parse(same);
			if (!reads(same, first, second) || String(between(same)) !== String(between(text)) || rebuild(again.node, again.items) !== same) wrong.push(`${JSON.stringify(gap)} came back as ${JSON.stringify(same)}`);
			if (endsLine && startsLine(same, separators) && !startsLine(text, separators)) wrong.push(`${JSON.stringify(gap)} came back with its separator on a line of its own, as ${JSON.stringify(same)}`);
			const turned = rebuild(node, [items[1], items[0]]);
			if (!reads(turned, second, first) || commentsOf(turned) !== commentsOf(text)) wrong.push(`${JSON.stringify(gap)} came back in reverse order as ${JSON.stringify(turned)}`);
			const alone = items.map((item) => rebuild(node, [item])) as [string, string];
			if (!reads(alone[0], first) || !reads(alone[1], second) || commentsOf(...alone) !== commentsOf(text)) wrong.push(`${JSON.stringify(gap)} came back one item at a time as ${JSON.stringify(alone)}`);
		}
		expect(checked).toBeGreaterThan(10);
		expect(wrong).toEqual([]);
	});
});
