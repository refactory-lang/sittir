import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import { portableBuild as python } from '../../python/src/portable/build.ts';
import { portableBuild as rust } from '../../rust/src/portable/build.ts';
import { portableBuild as typescript } from '../../typescript/src/portable/build.ts';
import { languageByName } from '../src/languages.ts';

const BUILDS = { python, rust, typescript };

const BOTH = ['runtime.build', 'the generated build'] as const;
const INTERPRETED = ['runtime.build'] as const;

interface Case {
	readonly grammar: keyof typeof BUILDS;
	readonly held: string;
	readonly wrapper: string;
	readonly source: string;
	readonly builds: readonly (typeof BOTH)[number][];
	readonly written?: string;
}

const CASES: readonly Case[] = [
	{ grammar: 'python', held: 'a decorated method', wrapper: 'decorated_definition_class_declaration', source: 'class C:\n    @d\n    def f(self):\n        x = $\n', builds: BOTH },
	{ grammar: 'python', held: 'a decorated function', wrapper: 'decorated_definition', source: '@d\ndef f():\n    x = )\n', builds: BOTH },
	{ grammar: 'typescript', held: 'a decorated class member', wrapper: 'class_body_member_method', source: 'class C {\n  @dec\n  $ m() {}\n}\n', builds: INTERPRETED },
	{ grammar: 'typescript', held: 'a labeled statement', wrapper: 'labeled_statement', source: 'a: debugger $\n', builds: BOTH },
	{ grammar: 'rust', held: 'an attributed field', wrapper: 'attributed_field_declaration', source: 'struct S {\n    #[a]\n    x: ,\n}\n', builds: INTERPRETED, written: 'struct S {\n    #[a]\n    x:,\n}\n' },
	{ grammar: 'rust', held: 'an attributed enum variant', wrapper: 'attributed_enum_variant', source: 'enum E {\n    #[a]\n    A($),\n}\n', builds: INTERPRETED },
	{ grammar: 'rust', held: 'an attributed type parameter', wrapper: 'attributed_type_parameter', source: 'fn f<#[a] T: $>() {}\n', builds: INTERPRETED, written: 'fn f<#[a] T : $>() {}\n' }
];

describe.each(['arena', 'object'] as const)('a carried node that keeps what its container holds beside it, in %s storage', async (nodeStorage) => {
	const engines = new Map(
		await Promise.all(
			Object.keys(BUILDS).map(async (grammar) => {
				const language = await languageByName(grammar);
				const engine = await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage }));
				return [grammar, { engine, runtime: await portableRuntime(engine) }] as const;
			})
		)
	);

	describe.each(CASES)('$grammar: $held', ({ grammar, wrapper, source, builds, written = source }) => {
		const opened = () => {
			const { engine, runtime } = engines.get(grammar)!;
			const carried: string[] = [];
			const read = runtime.read(engine.parse(source), (node) => carried.push(engine.trivia.kindName((node as { $type: number }).$type)!));
			const generated = scopeBuilders(engine, BUILDS[grammar] as object) as unknown as { readonly file: (structure: unknown) => unknown };
			return { engine, runtime, read, carried, generated };
		};

		it(`reads as a carried ${wrapper}`, () => {
			expect(opened().carried).toEqual([wrapper]);
		});

		it.each(builds)('builds back through %s', (build) => {
			const { engine, runtime, read, generated } = opened();
			const node = build === 'runtime.build' ? runtime.build(read as never) : generated.file(read);
			expect(String(engine.render(node as never))).toBe(written);
		});
	});
});
