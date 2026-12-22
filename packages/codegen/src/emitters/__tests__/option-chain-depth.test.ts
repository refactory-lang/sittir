import { stripTypeScriptTypes } from 'node:module';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';
import { join } from 'node:path';
import { beforeAll, describe as suite, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { resolveRenderRules, whitespaceTextOf } from '../../compiler/model/render-rules.ts';
import { collectSitePreferences } from '../../compiler/model/site-preferences.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { stampStaticSpacing } from '../templates.ts';
import { NO_JOINS } from '@sittir/model/join-seams';
import { emitAll, type EmitAllResult } from '../emit.ts';
import { printTypesInput } from '../types.ts';
import { probeDiagnostics, type TypeCheckDiagnostic } from '../../typecheck.ts';
import { REPO_ROOT } from '../../grammars.ts';
import { configFieldOr, isNodeOfKind, isNodeValue, isWrapperConfig } from '@sittir/common/utils';

const describe = suite.skipIf(!isBootstrapped(bootstrapDir()));

const tokens = [
	"semi: () => ';'",
	"comma: () => ','",
	"bang: () => '!'",
	'identifier: () => /[a-z]+/'
];

const oneLevel = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

const twoLevel = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => seq(field('inner', $.inner), optional(field('outer_end', $.semi)))",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { outer: { 'outer_end:': preference('blank') }, inner: { 'inner_comma:': preference('blank') } }"
};

const optionalTwoLevel = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => seq(optional(field('inner', $.inner)), optional(field('outer_end', $.semi)), field('bar', $.pipe))",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		"pipe: () => '|'",
		...tokens
	],
	options: "options: { outer: { 'outer_end:': preference('blank') }, inner: { 'inner_comma:': preference('blank') } }"
};

const threeLevel = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => seq(field('middle', $.middle), optional(field('outer_end', $.semi)))",
		"middle: ($) => seq(field('inner', $.inner), optional(field('middle_end', $.pipe)))",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		"pipe: () => '|'",
		...tokens
	],
	options:
		"options: { outer: { 'outer_end:': preference('blank') }, middle: { 'middle_end:': preference('blank') }, inner: { 'inner_comma:': preference('blank') } }"
};

const patternEnd = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(field('base', $.identifier), optional(field('inner_comma', $.comma)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

const emptyInner = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(optional(field('base', $.base)), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(optional(field('name', $.identifier)), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

const optionalInner = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => optional(field('inner', $.inner))",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

const emptyRequired = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(\"(\", optional(field('n', $.identifier)), \")\")",
		"lp: () => '('",
		"rp: () => ')'",
		...tokens
	],
	options: ''
};

const transparentOverTwoLevel = {
	rules: [
		'source: ($) => repeat($.top)',
		"top: ($) => field('wrapped', $.outer)",
		"outer: ($) => seq(field('inner', $.inner), optional(field('outer_end', $.semi)))",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { outer: { 'outer_end:': preference('blank') }, inner: { 'inner_comma:': preference('blank') } }"
};

const transparentChain = {
	rules: [
		'source: ($) => repeat($.top)',
		"top: ($) => field('wrapped', $.outer)",
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('base_bang', $.bang)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

async function emitted(grammar: { rules: readonly string[]; options: string }): Promise<{ factories: string; loose: string; pkg: EmitAllResult }> {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: grammar.rules.join(', ') }, grammar.options);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	nodeMap.scc = computeNodeSCC(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const rulesConfig = { nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) };
	const renderRules = resolveRenderRules(rulesConfig, (spaced) => stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)).seamed;
	collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
	const pkg = emitAll({ grammar: 'demo', nodeMap, generatedIdTables, joins: NO_JOINS, options: raw.options, renderAs: raw.renderAs, triviaKinds: [] });
	return { factories: pkg.factories, loose: pkg.from, pkg };
}

const flatSpecifiers = (text: string): string => text.replace(/from '(?:\.\.?\/)+([^']+)\.js'/g, "from './$1.ts'");

async function typeProbe(pkg: EmitAllResult, probe: string): Promise<TypeCheckDiagnostic[]> {
	return probeDiagnostics(
		{
			extends: join(REPO_ROOT, 'tsconfig.json'),
			sources: {
				'types.ts': flatSpecifiers(printTypesInput(pkg.types)),
				'types-internal.ts': flatSpecifiers(printTypesInput(pkg.typesInternal)),
				'kinds.ts': flatSpecifiers(emitThroughPin('src/kinds.ts', pkg.kinds).text!),
				'is.ts': flatSpecifiers(emitThroughPin('src/is.ts', pkg.is).text!),
				'objects.ts': flatSpecifiers(pkg.factories),
				'data.ts': flatSpecifiers(pkg.factoriesData),
				'factories.ts': "export * from './objects.ts';",
				'from.ts': flatSpecifiers(pkg.from),
				'raw.ts': "export * from './objects.ts';",
				'probe.ts': probe
			}
		},
		REPO_ROOT
	);
}

function emittedFunction(text: string, name: string): string {
	const start = text.indexOf(`export function ${name}(`);
	if (start < 0) throw new Error(`no ${name} in the emitted output`);
	const end = text.indexOf('\n}\n', start) + 2;
	return stripTypeScriptTypes(text.slice(start, end)).replace(/^export /m, '');
}

type Recorded = { readonly builder: string; readonly args: readonly unknown[] };

describe('an option chain is refused by name when an option bag is two or more hops away, or a second bag sits on the chain', () => {
	it('refuses two option bags on a forwarder that owns options (two-level)', async () => {
		await expect(emitted(twoLevel)).rejects.toMatchObject({
			blocking: [expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'outer' })]
		});
	});

	it('refuses an optional input on a two-level chain as the same rule', async () => {
		await expect(emitted(optionalTwoLevel)).rejects.toMatchObject({
			blocking: [expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'outer' })]
		});
	});

	it('refuses three option bags on a forwarding chain (three-level), on the owning node', async () => {
		await expect(emitted(threeLevel)).rejects.toMatchObject({
			blocking: expect.arrayContaining([expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'outer' })])
		});
	});

	it('refuses a transparent wrapper over a two-level chain, on the node that owns the second bag', async () => {
		await expect(emitted(transparentOverTwoLevel)).rejects.toMatchObject({
			blocking: [expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'outer' })]
		});
	});

	it('refuses an option bag that forwards into a pattern (pattern-ending), on the forwarder', async () => {
		await expect(emitted(patternEnd)).rejects.toMatchObject({
			blocking: [expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'outer' })]
		});
	});

	it('refuses a transparent wrapper whose option bag sits two hops below it, on the wrapper', async () => {
		await expect(emitted(transparentChain)).rejects.toMatchObject({
			blocking: [expect.objectContaining({ code: 'option-chain-depth', ownerKind: 'top' })]
		});
	});
});

describe('a forwarder whose option bag is one hop away is supported', () => {
	let factories: string;
	let pkg: EmitAllResult;

	beforeAll(async () => {
		({ factories, pkg } = await emitted(oneLevel));
	});

	it('emits, and the declared calls type-check', async () => {
		expect(factories.length).toBeGreaterThan(0);
		const diagnostics = await typeProbe(
			pkg,
			[
				"import { buildBase, buildComma, buildIdentifier, buildInner, buildOuter } from './factories.ts';",
				'const config = { name: buildIdentifier("x") };',
				'const innerOpts = { innerComma: buildComma };',
				'const builtInner = buildInner(buildBase(config));',
				'export const withOptions = buildOuter(config, innerOpts);',
				'export const alone = buildOuter(builtInner);',
				"// @ts-expect-error a built inner takes no options through its forwarder",
				'export const builtWithOptions = buildOuter(builtInner, innerOpts);'
			].join('\n')
		);
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);

	it('runs: a config with the inner bag reaches the inner builder; a built inner given options throws', () => {
		const recorded: Recorded[] = [];
		const stub = (builder: string) => (...args: unknown[]) => {
			recorded.push({ builder, args });
			return { $type: builder, args };
		};
		const source = `${emittedFunction(factories, 'buildOuter')}\nreturn buildOuter;`;
		const kinds = new Proxy({}, { get: (_target, key) => String(key) });
		const buildOuter = new Function('_buildOuter', 'buildInner', 'TSKindId', source)(stub('_buildOuter'), stub('buildInner'), kinds) as (...args: unknown[]) => unknown;
		buildOuter({ name: 'x' }, { innerComma: ',' });
		expect(recorded.map((r) => r.builder)).toEqual(['buildInner', '_buildOuter']);
		expect(recorded[0]!.args[1]).toEqual({ innerComma: ',' });
		expect(() => buildOuter({ $type: 'Inner' }, { innerComma: ',' })).toThrow('carries its own options');
	});
});

describe('an omitted outer input still forwards the inner options, in both storage emitters', () => {
	it('passes the inner options to the outer builder when the inner target takes no arguments', async () => {
		const { pkg } = await emitted(emptyInner);
		for (const text of [pkg.factories, pkg.factoriesRecords]) {
			const recorded: Recorded[] = [];
			const stub = (builder: string) => (...args: unknown[]) => {
				recorded.push({ builder, args });
				return { $type: builder, args };
			};
			const source = `${emittedFunction(text, 'buildOuter')}\nreturn buildOuter;`;
			const kinds = new Proxy({}, { get: (_target, key) => String(key) });
			const buildOuter = new Function('_buildOuter', 'buildInner', 'TSKindId', source)(stub('_buildOuter'), stub('buildInner'), kinds) as (...args: unknown[]) => unknown;
			buildOuter(undefined, { innerComma: ',' });
			expect(recorded.map((r) => r.builder)).toEqual(['buildInner', '_buildOuter']);
			expect(recorded[0]!.args).toEqual([undefined, { innerComma: ',' }]);
		}
	});
});

describe('the generated package of the two-level fixture is refused; the generated package of a supported chain compiles', () => {
	it('compiles: every emitted module of a one-level chain type-checks with no diagnostics', async () => {
		const { pkg } = await emitted(oneLevel);
		const diagnostics = await typeProbe(pkg, 'export {};');
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});

describe('a loose input that forwards options to an optional child', () => {
	let from: string;

	beforeAll(async () => {
		from = (await emitted(optionalInner)).pkg.from;
	});

	function callCoerce(args: readonly unknown[]): { result: unknown; forwarded: readonly (readonly unknown[])[] } {
		const forwarded: unknown[][] = [];
		const F = { buildOuter: (...callArgs: unknown[]) => ({ $type: 'Outer', args: callArgs }) };
		const coerceToInner = (...callArgs: unknown[]) => {
			forwarded.push(callArgs);
			return { $type: 'Inner', args: callArgs };
		};
		const _resolveByKind = (_kind: string, child: unknown, options: unknown) => coerceToInner(child, options);
		const _optionsOf = (options: object, keys: readonly string[]) => {
			const found: Record<string, unknown> = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
			for (const key of keys) if ((options as Record<string, unknown>)[key] !== undefined) found[key] = (options as Record<string, unknown>)[key];
			return found;
		};
		const isNodeOfKind = (value: unknown, kind: unknown) => (value as { $type?: unknown } | undefined)?.$type === kind;
		const configFieldOr = (input: unknown, name: string, fallback: () => unknown) =>
			input !== null && typeof input === 'object' && (input as { $type?: unknown }).$type === undefined
				? (input as Record<string, unknown>)[name]
				: fallback();
		const kinds = new Proxy({}, { get: (_target, key) => String(key) });
		const coerceToOuter = new Function(
			'F',
			'coerceToInner',
			'_resolveByKind',
			'_optionsOf',
			'isNodeOfKind',
			'isNodeValue',
			'configFieldOr',
			'isWrapperConfig',
			'currentHandle',
			'TSKindId',
			`${emittedFunction(from, 'coerceToOuter')}\nreturn coerceToOuter;`
		)(F, coerceToInner, _resolveByKind, _optionsOf, isNodeOfKind, isNodeValue, configFieldOr, isWrapperConfig, () => undefined, kinds) as (...a: unknown[]) => unknown;
		return { result: coerceToOuter(...args), forwarded };
	}

	it('leaves the child absent when the input is omitted and no options are given', () => {
		const { result, forwarded } = callCoerce([undefined]);
		expect(forwarded).toEqual([]);
		expect((result as { args: unknown[] }).args[0]).toBeUndefined();
	});

	it('refuses options given with an omitted input, since they would have no node to belong to', () => {
		expect(() => callCoerce([undefined, { innerComma: ',' }])).toThrow('options were given with no inner');
	});

	it('forwards the options with a config that carries the child', () => {
		const { forwarded } = callCoerce([{ inner: { base: 'x' } }, { innerComma: ',' }]);
		expect(forwarded).toEqual([[{ base: 'x' }, { innerComma: ',' }]]);
	});

	it('refuses options given with a built child, whether passed directly or inside a config', () => {
		expect(() => callCoerce([{ $type: 'Inner' }, { innerComma: ',' }])).toThrow('carries its own options');
		expect(() => callCoerce([{ inner: { $type: 'Inner' } }, { innerComma: ',' }])).toThrow('carries its own options');
	});
});

describe('a required child whose default is not built by forwarding is filled with it when omitted', () => {
	it('builds with no value, and the emitted factory fills the child with its default', async () => {
		const { pkg, factories } = await emitted(emptyRequired);
		expect(emittedFunction(factories, 'buildOuter')).toContain('D.buildOuter$data(value, buildInner)');
		expect(emittedFunction(pkg.factoriesData, 'buildOuter$data')).toMatch(/orDefault\([^;]*buildInner\(\)/);
		const diagnostics = await typeProbe(
			pkg,
			["import { buildInner, buildOuter } from './factories.ts';", 'export const built = buildOuter(buildInner());', 'export const bare = buildOuter();'].join('\n')
		);
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});

const optionsOnlyOuter = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => seq(field('base', $.base), optional(field('outer_end', $.semi)))",
		"base: ($) => alias('base', $.base)",
		...tokens
	],
	options: "options: { outer: { 'outer_end:': preference('blank') } }"
};

describe('an options-only call on a zero-argument target routes its bag to the outer options, in both storage emitters', () => {
	it('passes a bag in the first position to the outer builder as its options', async () => {
		const { pkg } = await emitted(optionsOnlyOuter);
		const bag = { outerEnd: ';' };
		for (const text of [pkg.factories, pkg.factoriesRecords]) {
			const body = emittedFunction(text, 'buildOuter');
			const referenced = [...new Set(body.match(/\b_?build[A-Z]\w*/g) ?? [])].filter((n) => n !== 'buildOuter');
			const recorded: Recorded[] = [];
			const stubs = referenced.map((builder) => (...args: unknown[]) => {
				recorded.push({ builder, args });
				return { $type: builder, args };
			});
			const kinds = new Proxy({}, { get: (_target, key) => String(key) });
			const buildOuter = new Function(...referenced, 'isNodeValue', 'TSKindId', `${body}\nreturn buildOuter;`)(...stubs, isNodeValue, kinds) as (...args: unknown[]) => unknown;
			buildOuter(bag);
			const outer = recorded.find((r) => r.builder === '_buildOuter');
			expect(outer?.args[1]).toBe(bag);
			expect(outer?.args[0]).not.toBe(bag);
		}
	});
});

describe('an empty list given for an optional forwarded child is absent in the loose coercer', () => {
	it('builds the outer with no child for an empty list, alone or held in a config, and refuses options then', async () => {
		const { pkg } = await emitted(optionalInner);
		const body = `${emittedFunction(pkg.from, 'coerceToOuter')}\nreturn coerceToOuter;`;
		const built: unknown[] = [];
		const coerceToOuter = new Function('F', 'coerceToInner', '_optionsOf', 'isNodeValue', 'configFieldOr', 'isWrapperConfig', 'currentHandle', 'isNodeOfKind', 'TSKindId', body)(
			{ buildOuter: (child: unknown) => built.push(child) },
			(input: unknown) => ({ inner: input }),
			(options: object, keys: readonly string[]) => {
			const found: Record<string, unknown> = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
			for (const key of keys) if ((options as Record<string, unknown>)[key] !== undefined) found[key] = (options as Record<string, unknown>)[key];
			return found;
		},
			isNodeValue,
			configFieldOr,
			isWrapperConfig,
			() => undefined,
			isNodeOfKind,
			new Proxy({}, { get: (_target, key) => String(key) })
		) as (...args: unknown[]) => void;
		coerceToOuter([]);
		coerceToOuter({ inner: [] });
		expect(built).toEqual([undefined, undefined]);
		expect(() => coerceToOuter([], { innerComma: ',' })).toThrow('options were given with no inner');
	});
});

const nodeNamedOptions = {
	rules: [
		'source: ($) => repeat($.outer)',
		"outer: ($) => field('inner', $.inner)",
		"inner: ($) => seq(field('base', $.base), optional(field('inner_comma', $.comma)))",
		"base: ($) => seq(field('name', $.identifier), optional(field('options', $.identifier)))",
		...tokens
	],
	options: "options: { inner: { 'inner_comma:': preference('blank') } }"
};

describe('a config field named options does not hide the options parameter of a forwarder', () => {
	it('type-checks a config holding a node-valued options field with an options bag', async () => {
		const { pkg } = await emitted(nodeNamedOptions);
		const diagnostics = await typeProbe(
			pkg,
			[
				"import { buildBase, buildComma, buildIdentifier, buildInner, buildOuter } from './factories.ts';",
				'const config = { name: buildIdentifier("x"), options: buildIdentifier("y") };',
				'const innerOpts = { innerComma: buildComma };',
				'export const withOptions = buildOuter(config, innerOpts);'
			].join('\n')
		);
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});

describe('an optional forwarder declares its options once, and refuses a third argument', () => {
	it('type-checks the two-argument calls and rejects a bag in the third position', async () => {
		const { pkg } = await emitted(emptyInner);
		const diagnostics = await typeProbe(
			pkg,
			[
				"import { buildComma, buildOuter } from './factories.ts';",
				'const innerOpts = { innerComma: buildComma };',
				'export const bare = buildOuter(undefined, innerOpts);',
				'// @ts-expect-error a third argument is not an options bag',
				'export const extra = buildOuter(undefined, undefined, innerOpts);'
			].join('\n')
		);
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});

describe('an options-only overload on a zero-argument target leaves every emitted module type-checking', () => {
	it('type-checks the loose coercer and the factories with the options-only overload declared', async () => {
		const { pkg } = await emitted(optionsOnlyOuter);
		const diagnostics = await typeProbe(pkg, 'export {};');
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});

describe('a forwarder over a multi-field child keeps a single options parameter', () => {
	it('rejects a third argument after the config and the options bag', async () => {
		const { pkg } = await emitted(oneLevel);
		const diagnostics = await typeProbe(
			pkg,
			[
				"import { buildComma, buildIdentifier, buildOuter } from './factories.ts';",
				'const config = { name: buildIdentifier("x") };',
				'const innerOpts = { innerComma: buildComma };',
				'export const withOptions = buildOuter(config, innerOpts);',
				'// @ts-expect-error a third argument is not an options bag',
				'export const extra = buildOuter(config, undefined, innerOpts);',
				"import type * as T from './types-internal.ts';",
				'const twoArgs: T.Outer.BuildArgs = [config, innerOpts];',
				'// @ts-expect-error a built-args tuple takes no third argument',
				'const threeArgs: T.Outer.BuildArgs = [config, undefined, innerOpts];'
			].join('\n')
		);
		expect(diagnostics.map((d) => d.head)).toEqual([]);
	}, 300_000);
});
