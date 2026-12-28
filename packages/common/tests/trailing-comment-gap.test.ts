import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/index.ts';
import csharp from '../../csharp/src/index.ts';
import java from '../../java/src/index.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

const LANGUAGES = { csharp, java, python, rust, typescript };
type Name = keyof typeof LANGUAGES;

/** What asks for two blank lines after a list's item; python's defaults do so after a function. */
const RENDER: Record<Name, (kinds: any) => object | undefined> = {
	csharp: (kinds) => ({ block: { statements: { expressionStatement: { after: kinds.DoubleBlankline } } } }),
	java: (kinds) => ({ block: { statements: { expressionStatement: { after: kinds.DoubleBlankline } } } }),
	python: () => undefined,
	rust: (kinds) => ({ block: { statements: { functionItem: { after: kinds.DoubleBlankline } } } }),
	typescript: (kinds) => ({ statementBlock: { statements: { functionDeclaration: { after: kinds.DoubleBlankline } } } })
};

async function engineOf(name: Name, nodeStorage: 'object' | 'arena'): Promise<any> {
	using plain = (await createEngine(LANGUAGES[name] as never, { nodeStorage: 'object' } as never)) as any;
	return createEngine(LANGUAGES[name] as never, { nodeStorage, render: RENDER[name](plain.kinds) } as never);
}

/** The blank lines `text` has before the item that opens with `next`. */
function blankLinesBefore(text: string, next: string): number {
	const before = text.slice(0, text.indexOf(next));
	return before.slice(before.trimEnd().length).split('\n').length - 2;
}

interface Built {
	comments: Record<string, (build: any) => unknown>;
	/** A list of the functions `a` and `b`, with `trailing` after the first. */
	list: (build: any, trailing: readonly unknown[]) => unknown;
	next: string;
}

const trailed = (node: any, trailing: readonly unknown[]): unknown => (trailing.length === 0 ? node : node.$trivia.with({ trailing: trailing }));

const BUILT: Partial<Record<Name, Built>> = {
	python: {
		comments: { '# c': (build) => build.comment(' c') },
		list: (build, trailing) => {
			const named = (name: string) => build.functionDefinition({ name, parameters: build.parameters(), body: build.block(build.expressionStatement(build.identifier('x'))) });
			return build.module(trailed(named('a'), trailing), named('b'));
		},
		next: 'def b'
	},
	rust: {
		comments: { '// c': (build) => build.lineComment(' c'), '/// c': (build) => build.lineComment.docOuter(' c\n') },
		list: (build, trailing) => {
			const named = (name: string) => build.functionItem({ name, parameters: build.parameters(), body: build.block() });
			return build.block({ statements: [trailed(named('a'), trailing), named('b')] });
		},
		next: 'fn b'
	},
	typescript: {
		comments: { '// c': (build) => build.comment.line(' c'), '/* c */': (build) => build.comment.block(' c ') },
		list: (build, trailing) => {
			const named = (name: string) => build.functionDeclaration({ name, parameters: build.formalParameters(), body: build.statementBlock() });
			return build.statementBlock(trailed(named('a'), trailing), named('b'));
		},
		next: 'function b'
	}
};

/** A list of two items, the first with `comment` after it, and the kind and slot that hold the list. */
const PARSED: Record<Name, { source: (comment: string) => string; kind: string; slot: string; next: string; comments: string[] }> = {
	csharp: { source: (comment) => `class A {\n  void F() {\n    a();${comment}\n    b();\n  }\n}\n`, kind: 'Block', slot: 'statements', next: 'b()', comments: ['// c', '/* c */'] },
	java: { source: (comment) => `class A {\n  void f() {\n    a();${comment}\n    b();\n  }\n}\n`, kind: 'Block', slot: 'statements', next: 'b()', comments: ['// c', '/* c */'] },
	python: { source: (comment) => `def a(): pass${comment}\ndef b(): pass\n`, kind: 'Module', slot: 'statements', next: 'def b', comments: ['# c'] },
	rust: { source: (comment) => `fn f() {\n    fn a() {}${comment}\n    fn b() {}\n}\n`, kind: 'Block', slot: 'statements', next: 'fn b', comments: ['// c', '/* c */'] },
	typescript: { source: (comment) => `function f() {\n  function a() {}${comment}\n  function b() {}\n}\n`, kind: 'StatementBlock', slot: 'statements', next: 'function b', comments: ['// c', '/* c */'] }
};

describe('a trailing comment keeps the blank lines its owner is followed by', () => {
	for (const nodeStorage of ['object', 'arena'] as const) {
		for (const [name, { comments, list, next }] of Object.entries(BUILT) as [Name, Built][])
			it(`${name}, ${nodeStorage}: a built list`, async () => {
				using engine = await engineOf(name, nodeStorage);
				const written = (trailing: readonly unknown[]) => String(engine.render(list(engine.build, trailing)));
				expect(blankLinesBefore(written([]), next)).toBe(2);
				for (const [text, comment] of Object.entries(comments)) {
					const [alone, followed] = [written([comment(engine.build)]), written([comment(engine.build), '\n', comment(engine.build)])];
					expect([alone.split(text).length - 1, blankLinesBefore(alone, next)], text).toEqual([1, 2]);
					expect([followed.split(text).length - 1, blankLinesBefore(followed, next)], `${text} on two lines`).toEqual([2, 2]);
				}
			});
		for (const [name, { source, kind, slot, next, comments }] of Object.entries(PARSED) as [Name, (typeof PARSED)[Name]][])
			it(`${name}, ${nodeStorage}: the items of a parsed list, in it and in one built`, async () => {
				using engine = await engineOf(name, nodeStorage);
				for (const comment of ['', ...comments]) {
					const root = engine.parse(source(comment === '' ? '' : ` ${comment}`));
					const list = root.$type === engine.kinds[kind] ? root : [...root.$query().$descendants.ofType(engine.kinds[kind])][0];
					const items = [...list[slot](), list[slot]()[0]];
					const [edited, built] = [list.$with[slot](...items), engine.build[kind.charAt(0).toLowerCase() + kind.slice(1)]({ [slot]: items })].map((made) => String(made.$render()));
					expect([edited!.includes(comment), blankLinesBefore(edited!, next)], comment).toEqual([true, 0]);
					expect([built!.includes(comment), blankLinesBefore(built!, next)], comment).toEqual([true, 2]);
				}
			});
	}
});
