import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/index.ts';
import csharp from '../../csharp/src/index.ts';
import { TSKindId as CSharpKind } from '../../csharp/src/kinds.ts';
import java from '../../java/src/index.ts';
import { TSKindId as JavaKind } from '../../java/src/kinds.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

interface Language {
	language: unknown;
	/** Options that put a block's statements on lines of their own, where the grammar's defaults don't. */
	render?: object;
	/** A source that holds `literal`. */
	source: (literal: string) => string;
	/** An indented block built around a literal, and the text it writes before the literal. */
	block: (build: any, literal: unknown) => unknown;
	before: string;
}

interface StringCase extends Language {
	kind: string;
	slot: string;
	/** The slots inside a piece whose contents are set again too, outermost first: a piece built this way is written part by part. */
	inside?: string[];
	/** The literals, each with a line break at the end of one of its pieces. */
	literals: string[];
}

const PYTHON: Language = {
	language: python,
	source: (literal) => `g(${literal})\n`,
	block: (build, literal) => build.functionDefinition({ name: 'f', parameters: build.parameters(), body: build.block(build.expressionStatement(build.call({ function: 'g', arguments: build.argumentList(literal) }))) }),
	before: '\n    g('
};
const TYPESCRIPT: Language = {
	language: typescript,
	source: (literal) => `g(${literal});\n`,
	block: (build, literal) => build.statementBlock(build.expressionStatement(build.callExpression.call({ function: 'g', arguments: build.arguments(literal) }))),
	before: '\n  g('
};
const RUST: Language = {
	language: rust,
	source: (literal) => `fn f() { g(${literal}); }\n`,
	block: (build, literal) => build.block({ statements: [build.expressionStatement(build.callExpression({ function: 'g', arguments: build.arguments(literal) }))] }),
	before: '\n    g('
};
const CSHARP: Language = {
	language: csharp,
	render: { block: { statements: { start: CSharpKind.Indent, end: CSharpKind.Dedent } } },
	source: (literal) => `class A { object F() { return ${literal}; } }\n`,
	block: (build, literal) => build.block(build.returnStatement(literal)),
	before: '\n    return '
};
const JAVA: Language = {
	...CSHARP,
	language: java,
	render: { block: { statements: { start: JavaKind.Indent, end: JavaKind.Dedent } } }
};

const STRINGS: Record<string, StringCase> = {
	'a python string': { ...PYTHON, kind: 'String', slot: 'contents', literals: ['"""\na\n"""', '"a \\\nb"', '"""a\\\n\\x41"""', 'f"""a\n{x}\nb"""', 'f"""{x}\n{y}"""', 'f"""\n{x}\n"""', 'f"""a\n{{b}}\n"""'] },
	'a python string, its content set again too': { ...PYTHON, kind: 'String', slot: 'contents', inside: ['elements'], literals: ['"a \\\nb"', '"""a\\\n\\x41"""', '"""\na\n"""', 'f"""a\n{{b}}\n"""'] },
	'a python string, its escapes set again too': { ...PYTHON, kind: 'String', slot: 'contents', inside: ['elements', 'content'], literals: ['"a \\\nb"', '"a\\\n"', '"\\\n\\\n"'] },
	'a python string with a format specifier': { ...PYTHON, kind: 'String', slot: 'contents', literals: ['f"""{x:\n}"""', 'f"""{x:a\nb}"""', 'f"""{x:a\n    b}"""', 'f"""{x:a\n{w}\n}"""'] },
	'a python string, its format specifiers set again too': { ...PYTHON, kind: 'String', slot: 'contents', inside: ['formatSpecifier', 'elements'], literals: ['f"""{x:\n}"""', 'f"""{x:a\nb}"""', 'f"""{x:a\n{w}\n}"""'] },
	'a typescript string in double quotes': { ...TYPESCRIPT, kind: 'StringDouble', slot: 'elements', literals: ['"a \\\nb"', '"a\\\n\\n"', '"a\\\n"'] },
	'a typescript string, its escapes set again too': { ...TYPESCRIPT, kind: 'StringDouble', slot: 'elements', inside: ['content'], literals: ['"a \\\nb"', '"a\\\n"', '"\\\n\\\n"'] },
	'a typescript string in single quotes': { ...TYPESCRIPT, kind: 'StringSingle', slot: 'elements', literals: ["'a \\\n\\\nb'"] },
	'a typescript template': { ...TYPESCRIPT, kind: 'TemplateString', slot: 'elements', literals: ['`a\n${x}\nb`', '`a\\\nb`', '`a\\\n${x}`', '`${x}\n`'] },
	'a rust string': { ...RUST, kind: 'StringLiteral', slot: 'elements', literals: ['"a\n"', '"a \\\n   b"', '"a\n\\n"', '"a \\\n\\n"', '"\\\n"'] },
	'a rust string, its escapes set again too': { ...RUST, kind: 'StringLiteral', slot: 'elements', inside: ['content'], literals: ['"a \\\n\\n"', '"\\\n"'] },
	'a c# verbatim string': { ...CSHARP, kind: 'VerbatimStringLiteral', slot: 'content', literals: ['@"a\n"', '@"\n"'] },
	'a c# interpolated verbatim string': { ...CSHARP, kind: 'InterpolatedStringExpression', slot: 'interpolatedVerbatimStringContents', literals: ['$@"a\n{x}\nb"', '$@"{x}\n{y}"', '$@"a\n"'] },
	'a c# interpolated raw string': { ...CSHARP, kind: 'InterpolatedStringExpression', slot: 'interpolatedRawStringContents', literals: ['$"""\n   a\n   {x}\n   """'] },
	'a java text block': { ...JAVA, kind: 'StringLiteralTextBlock', slot: 'elements', literals: ['"""\n   a\n   """', '"""\n        a\n          b\n        """', '"""\n\\n\n"""', '"""\n\n"""', '"""\n\n   a"""', '"""\n   a \\\n   b"""'] },
	'a java text block, its escapes set again too': { ...JAVA, kind: 'StringLiteralTextBlock', slot: 'elements', inside: ['content'], literals: ['"""\n   a \\\n   b"""', '"""\n   a\\\n"""'] }
};

/** `value` with the contents of its slot `slots[0]` set again, each of them treated the same way with the slots after it. */
function setAgain(value: any, slots: string[]): any {
	const [slot, ...rest] = slots;
	if (slot === undefined || typeof value?.[slot] !== 'function') return value;
	const held = value[slot]();
	return value.$with[slot](Array.isArray(held) ? held.map((item) => setAgain(item, rest)) : setAgain(held, rest));
}

for (const nodeStorage of ['object', 'arena'] as const)
	for (const [name, { language, render, kind, slot, inside = [], literals, source, block, before }] of Object.entries(STRINGS))
		describe(`${name}, ${nodeStorage}, in an indented block`, () => {
			const written = async (text: string, change: (literal: any) => unknown): Promise<string> => {
				using engine = (await createEngine(language as never, { nodeStorage, render } as never)) as any;
				const [literal] = engine.parse(source(text)).$query().$descendants.ofType(engine.kinds[kind]);
				return String(block(engine.build, change(literal)));
			};
			it.each(literals)('keeps its text when set to its own pieces: %j', async (text) => {
				expect(await written(text, (literal) => setAgain(literal, [slot, ...inside]))).toContain(before + text);
			});
			if (inside.length === 0)
				it.each(literals)('keeps its text as it was read: %j', async (text) => {
					expect(await written(text, (literal) => literal)).toContain(before + text);
				});
		});

describe('a java text block', () => {
	for (const nodeStorage of ['object', 'arena'] as const)
		it(`keeps its text when its statement moves to another block, ${nodeStorage}`, async () => {
			const text = '"""\n            a\n              b\n            """';
			using engine = (await createEngine(java as never, { nodeStorage } as never)) as any;
			const root = engine.parse(`class A {\n    void f() {\n        g(${text});\n    }\n    void h() {\n        if (a) {\n            z();\n        }\n    }\n}\n`);
			const [statement] = root.$query().$descendants.ofType(engine.kinds.ExpressionStatement);
			const target = [...root.$query().$descendants.ofType(engine.kinds.Block)].at(-1);
			expect(String(target.$with.statements(statement))).toContain(text);
		});
});
