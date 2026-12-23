import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

interface StringCase {
	language: unknown;
	kind: string;
	slot: string;
	/** The list slot of a piece that has pieces of its own; they are set again too. */
	inner?: string;
	/** The literals, each with a line break at the end of one of its pieces. */
	literals: string[];
	/** A source that holds `literal`, and the text of an indented block built around it. */
	source: (literal: string) => string;
	block: (build: any, literal: unknown) => unknown;
	written: (literal: string) => string;
}

const PYTHON: Pick<StringCase, 'language' | 'source' | 'block' | 'written'> = {
	language: python,
	source: (literal) => `g(${literal})\n`,
	block: (build, literal) => build.functionDefinition({ name: 'f', parameters: build.parameters(), body: build.block(build.expressionStatement(build.call({ function: 'g', arguments: build.argumentList(literal) }))) }),
	written: (literal) => `def f():\n    g(${literal})\n`
};
const TYPESCRIPT: typeof PYTHON = {
	language: typescript,
	source: (literal) => `g(${literal});\n`,
	block: (build, literal) => build.functionDeclaration({ name: 'f', parameters: build.formalParameters(), body: build.statementBlock(build.expressionStatement(build.callExpression.call({ function: 'g', arguments: build.arguments(literal) }))) }),
	written: (literal) => `function f() {\n  g(${literal});\n}`
};
const RUST: typeof PYTHON = {
	language: rust,
	source: (literal) => `fn f() { g(${literal}); }\n`,
	block: (build, literal) => build.functionItem({ name: 'f', parameters: build.parameters(), body: build.block({ statements: [build.expressionStatement(build.callExpression({ function: 'g', arguments: build.arguments(literal) }))] }) }),
	written: (literal) => `fn f() {\n    g(${literal});\n}`
};

const STRINGS: Record<string, StringCase> = {
	'a python string': { ...PYTHON, kind: 'String', slot: 'contents', literals: ['"""\na\n"""', '"a \\\nb"', '"""a\\\n\\x41"""', 'f"""a\n{x}\nb"""', 'f"""{x}\n{y}"""', 'f"""\n{x}\n"""', 'f"""a\n{{b}}\n"""'] },
	'a python string, its content set again too': { ...PYTHON, kind: 'String', slot: 'contents', inner: 'elements', literals: ['"a \\\nb"', '"""a\\\n\\x41"""', '"""\na\n"""', 'f"""a\n{{b}}\n"""'] },
	'a typescript string in double quotes': { ...TYPESCRIPT, kind: 'StringDouble', slot: 'elements', literals: ['"a \\\nb"', '"a\\\n\\n"', '"a\\\n"'] },
	'a typescript string in single quotes': { ...TYPESCRIPT, kind: 'StringSingle', slot: 'elements', literals: ["'a \\\n\\\nb'"] },
	'a typescript template': { ...TYPESCRIPT, kind: 'TemplateString', slot: 'elements', literals: ['`a\n${x}\nb`', '`a\\\nb`', '`a\\\n${x}`', '`${x}\n`'] },
	'a rust string': { ...RUST, kind: 'StringLiteral', slot: 'elements', literals: ['"a\n"', '"a \\\n   b"', '"a\n\\n"', '"a \\\n\\n"', '"\\\n"'] }
};

describe('a string over several lines, set to its own pieces in an indented block, keeps its text', () => {
	for (const nodeStorage of ['object', 'arena'] as const)
		for (const [name, { language, kind, slot, inner, literals, source, block, written }] of Object.entries(STRINGS))
			it.each(literals)(`${name}, ${nodeStorage}: %j`, async (text) => {
				using engine = (await createEngine(language as never, { nodeStorage })) as any;
				const [literal] = engine.parse(source(text)).$query().$descendants.ofType(engine.kinds[kind]);
				const pieces = [...literal[slot]()].map((piece) => (inner !== undefined && piece[inner] !== undefined ? piece.$with[inner]([...piece[inner]()]) : piece));
				const rebuilt = literal.$with[slot](pieces);
				expect(String(block(engine.build, rebuilt))).toBe(written(text));
			});
});
