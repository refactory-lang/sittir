import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['python', 'rust', 'typescript'] as const;

interface Case {
	readonly grammar: (typeof GRAMMARS)[number];
	readonly held: string;
	readonly wrapper: string;
	readonly source: string;
	readonly written?: string;
}

const CASES: readonly Case[] = [
	{ grammar: 'python', held: 'a decorated method', wrapper: 'decorated_definition_class_declaration', source: 'class C:\n    @d\n    def f(self):\n        x = $\n' },
	{ grammar: 'python', held: 'a decorated function', wrapper: 'decorated_definition', source: '@d\ndef f():\n    x = )\n' },
	{ grammar: 'typescript', held: 'a decorated class member', wrapper: 'class_body_member_method', source: 'class C {\n  @dec\n  $ m() {}\n}\n' },
	{ grammar: 'typescript', held: 'a labeled statement', wrapper: 'labeled_statement', source: 'a: debugger $\n' },
	{ grammar: 'rust', held: 'an attributed field', wrapper: 'attributed_field_declaration', source: 'struct S {\n    #[a]\n    x: ,\n}\n', written: 'struct S {\n    #[a]\n    x:,\n}\n' },
	{ grammar: 'rust', held: 'an attributed enum variant', wrapper: 'attributed_enum_variant', source: 'enum E {\n    #[a]\n    A($),\n}\n' },
	{ grammar: 'rust', held: 'an attributed type parameter', wrapper: 'attributed_type_parameter', source: 'fn f<#[a] T: $>() {}\n', written: 'fn f<#[a] T : $>() {}\n' }
];

describe.each(['arena', 'object'] as const)('a carried node that keeps what its container holds beside it, in %s storage', async (nodeStorage) => {
	const engines = new Map(
		await Promise.all(
			GRAMMARS.map(async (grammar) => {
				const language = await languageByName(grammar);
				const engine = await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage }));
				return [grammar, { engine, runtime: await portableOn(engine) }] as const;
			})
		)
	);

	describe.each(CASES)('$grammar: $held', ({ grammar, wrapper, source, written = source }) => {
		const opened = () => {
			const { engine, runtime } = engines.get(grammar)!;
			const carried: string[] = [];
			const read = runtime.read(engine.parse(source), (node) => carried.push(engine.trivia.kindName((node as { $type: number }).$type)!));
			return { engine, runtime, read, carried };
		};

		it(`reads as a carried ${wrapper}`, () => {
			expect(opened().carried).toEqual([wrapper]);
		});

		it('builds back', () => {
			const { engine, runtime, read } = opened();
			expect(String(engine.render(runtime.build(read) as never))).toBe(written);
		});
	});
});
