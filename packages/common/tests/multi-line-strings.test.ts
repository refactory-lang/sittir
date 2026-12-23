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
	/** The list slot of a piece that has pieces of its own; they are set again too. */
	inner?: string;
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
	'a python string, its content set again too': { ...PYTHON, kind: 'String', slot: 'contents', inner: 'elements', literals: ['"a \\\nb"', '"""a\\\n\\x41"""', '"""\na\n"""', 'f"""a\n{{b}}\n"""'] },
	'a typescript string in double quotes': { ...TYPESCRIPT, kind: 'StringDouble', slot: 'elements', literals: ['"a \\\nb"', '"a\\\n\\n"', '"a\\\n"'] },
	'a typescript string in single quotes': { ...TYPESCRIPT, kind: 'StringSingle', slot: 'elements', literals: ["'a \\\n\\\nb'"] },
	'a typescript template': { ...TYPESCRIPT, kind: 'TemplateString', slot: 'elements', literals: ['`a\n${x}\nb`', '`a\\\nb`', '`a\\\n${x}`', '`${x}\n`'] },
	'a rust string': { ...RUST, kind: 'StringLiteral', slot: 'elements', literals: ['"a\n"', '"a \\\n   b"', '"a\n\\n"', '"a \\\n\\n"', '"\\\n"'] },
	'a c# verbatim string': { ...CSHARP, kind: 'VerbatimStringLiteral', slot: 'content', literals: ['@"a\n"', '@"\n"'] },
	'a c# interpolated verbatim string': { ...CSHARP, kind: 'InterpolatedStringExpression', slot: 'interpolatedVerbatimStringContents', literals: ['$@"a\n{x}\nb"', '$@"{x}\n{y}"', '$@"a\n"'] },
	'a c# interpolated raw string': { ...CSHARP, kind: 'InterpolatedStringExpression', slot: 'interpolatedRawStringContents', literals: ['$"""\n   a\n   {x}\n   """'] },
	'a java text block': { ...JAVA, kind: 'StringLiteralTextBlock', slot: 'elements', literals: ['"""\n   a\n   """', '"""\n\\n\n"""', '"""\n   a \\\n   b"""'] }
};

describe('a string over several lines, set to its own pieces in an indented block, keeps its text', () => {
	for (const nodeStorage of ['object', 'arena'] as const)
		for (const [name, { language, render, kind, slot, inner, literals, source, block, before }] of Object.entries(STRINGS))
			it.each(literals)(`${name}, ${nodeStorage}: %j`, async (text) => {
				using engine = (await createEngine(language as never, { nodeStorage, render } as never)) as any;
				const [literal] = engine.parse(source(text)).$query().$descendants.ofType(engine.kinds[kind]);
				const own = literal[slot]();
				const pieces = Array.isArray(own) ? own.map((piece) => (inner !== undefined && piece[inner] !== undefined ? piece.$with[inner]([...piece[inner]()]) : piece)) : own;
				expect(String(block(engine.build, literal.$with[slot](pieces)))).toContain(before + text);
			});
});
