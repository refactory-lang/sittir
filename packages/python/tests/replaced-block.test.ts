import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a new block in a parsed statement ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;
	type Suite = any;
	const name = (text: string) => build.identifier(text);
	const CONTENTS = {
		simple: { statements: () => [name('x'), name('y')], lines: ['x', 'y'] },
		compound: { statements: () => [build.whileStatement({ condition: 'y', body: build.suiteBlock(name('z')) })], lines: ['while y:', '    z'] }
	} as const;
	const blockFor = (kind: string, content: keyof typeof CONTENTS): Suite => {
		const statements = CONTENTS[content].statements() as any[];
		return kind === 'class' ? (build.suiteBlockClassDeclaration as any)(...statements) : (build.suiteBlock as any)(...statements);
	};
	const indented = (content: keyof typeof CONTENTS, depth = 1): string => CONTENTS[content].lines.map((line) => `${'    '.repeat(depth)}${line}\n`).join('');

	/** The parsed `source` with the block of its first statement replaced, by `$with` or by `$update`. */
	const replaced = {
		$with: (source: string, slot: string, block: Suite): string => {
			const root = engine.parse(source) as any;
			const [first, ...rest] = root.statements();
			return String(root.$with.statements(first.$with[slot](block), ...rest).$render());
		},
		$update: (source: string, slot: string, block: Suite): string => {
			const root = engine.parse(source) as any;
			root.$update((draft: any) => void (draft.statements[0][slot] = block));
			return String(root.$render());
		}
	};
	const ROUTES = ['$with', '$update'] as const;

	const MATRIX = [
		{ kind: 'if', head: 'if a:', slot: 'consequence' },
		{ kind: 'def', head: 'def f():', slot: 'body' },
		{ kind: 'class', head: 'class C:', slot: 'body' }
	].flatMap((statement) => (['simple', 'compound'] as const).flatMap((content) => ROUTES.map((route) => ({ ...statement, content, route }))));

	it.each(MATRIX)('of `$head` starts on its own line ($content statements, $route)', ({ kind, head, slot, content, route }) => {
		expect(replaced[route](`${head}\n    pass\n`, slot, blockFor(kind, content))).toBe(`${head}\n${indented(content)}`);
	});

	it.each([
		{ head: 'while a:', slot: 'body', tail: '' },
		{ head: 'for i in a:', slot: 'body', tail: '' },
		{ head: 'with a:', slot: 'body', tail: '' },
		{ head: 'try:', slot: 'body', tail: 'finally:\n    pass\n' }
	])('of `$head` starts on its own line', ({ head, slot, tail }) => {
		for (const route of ROUTES) {
			expect(replaced[route](`${head}\n    pass\n${tail}`, slot, blockFor('block', 'simple'))).toBe(`${head}\n${indented('simple')}${tail}`);
		}
	});

	it.each(ROUTES)('leaves the statement after it where it was (%s)', (route) => {
		expect(replaced[route]('if a:\n    pass\nb()\n', 'consequence', blockFor('if', 'simple'))).toBe(`if a:\n${indented('simple')}b()\n`);
	});

	it.each(ROUTES)('starts on its own line where the old block stood after the `:` (%s)', (route) => {
		expect(replaced[route]('if a: pass\n', 'consequence', blockFor('if', 'simple'))).toBe(`if a:\n${indented('simple')}`);
	});

	it.each(ROUTES)('does not carry over the comment the old block opened with (%s)', (route) => {
		expect(replaced[route]('if a:  # c\n    pass\n', 'consequence', blockFor('if', 'simple'))).toBe(`if a:\n${indented('simple')}`);
	});

	it.each(ROUTES)('starts on its own line where the statement had no body (%s)', (route) => {
		expect(replaced[route]('while a:\n', 'body', blockFor('while', 'simple'))).toBe(`while a:\n${indented('simple')}`);
	});

	it('of `match` starts on its own line', () => {
		const clause = () => build.caseClause({ pattern: build.identifier('q'), body: build.suiteBlock(name('x')) } as never);
		const root = engine.parse('match a:\n    case b:\n        pass\n') as any;
		const body = (build.matchBlock as any)(clause());
		expect(String(root.$with.statements(root.statements()[0].$with.body(body)).$render())).toBe('match a:\n    case q:\n        x\n');
	});

	it('is indented to the depth of a nested statement', () => {
		const root = engine.parse('def f():\n    if a:\n        pass\n') as any;
		root.$update((draft: any) => void (draft.statements[0].body.block[0].consequence = blockFor('if', 'simple')));
		expect(String(root.$render())).toBe(`def f():\n    if a:\n${indented('simple', 2)}`);
	});

	it.each(ROUTES)('that is written on one line stays after the `:` (%s)', (route) => {
		const statement = (text: string) => build.expressionStatement(name(text));
		const inline = (build.suiteInline as any)(build.simpleStatements(statement('x'), statement('y')));
		expect(replaced[route]('if a:\n    pass\n', 'consequence', inline)).toBe('if a: x; y\n');
	});
});
