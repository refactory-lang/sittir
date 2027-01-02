import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type BindingFacts, type ClaimFact, type SlotFact, type ModelNode, type Vocabulary, canonicalFacts, canonicalPaths, headOf, modifierSegment, readVocabulary, resolveModifiers, VOCABULARY_DIR } from '../index.ts';

const vocabularyIn = async (...lines: readonly string[]) => {
	const dir = mkdtempSync(join(tmpdir(), 'vocabulary-'));
	writeFileSync(join(dir, 'declaration.ts'), [...lines, ''].join('\n'));
	try {
		return await readVocabulary(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

describe('readVocabulary', () => {
	it('reads the parent a heritage clause names through V. however the reference is written', async () => {
		const vocabulary = await vocabularyIn(
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'\treadonly name: string;',
			'}',
			'export interface Generic<G, K = "declaration.generic"> extends SubKindOf<V.Declaration<G>> {',
			"\treadonly $path: K;",
			'}',
			'export interface Parenthesized<G, K = "declaration.parenthesized"> extends SubKindOf<(V.Declaration<G>)> {',
			"\treadonly $path: K;",
			'}',
			'export interface Bare<G, K = "declaration.bare"> extends V.Declaration {',
			"\treadonly $path: K;",
			'}'
		);
		for (const path of ['declaration.generic', 'declaration.parenthesized', 'declaration.bare']) {
			expect(vocabulary.kinds.get(path)?.parent, path).toBe('declaration');
			expect([...vocabulary.slots(path).keys()], path).toEqual(['name']);
		}
	});

	describe('the default form of a path', () => {
		const KIND = (name: string, path: string, indent = '\t'): string => `${indent}export interface ${name}<G, K = "${path}"> { readonly $path: K; }`;
		const withForms = (...lines: readonly string[]) =>
			vocabularyIn(KIND('Declaration', 'declaration', ''), 'export namespace Declaration {', KIND('Simple', 'declaration.simple'), KIND('Other', 'declaration.other'), ...lines, '}');

		it('is a kind right beneath it or a form of the bindings, and is no path of its own', async () => {
			const vocabulary = await withForms('\texport type DefaultForm<G> = V.Declaration.Simple<G>;', '\texport namespace Other {', "\t\texport type DefaultForm = 'Path';", '\t}');
			expect(vocabulary.kinds.get('declaration')?.defaultForm).toEqual({ path: 'declaration.simple' });
			expect(vocabulary.kinds.get('declaration.other')?.defaultForm).toEqual({ place: 'Path' });
			expect(headOf(vocabulary, 'declaration.simple')).toBe('declaration');
			expect(['declaration', 'declaration.other'].map((path) => headOf(vocabulary, path))).toEqual([undefined, undefined]);
			expect([...vocabulary.kinds.keys()].sort()).toEqual(['declaration', 'declaration.other', 'declaration.simple']);
			expect(vocabulary.aliases).toEqual([]);
			expect([...vocabulary.namespaces].filter((path) => path.includes('default'))).toEqual([]);
		});

		it.each([
			['a kind elsewhere', ['\texport type DefaultForm<G> = V.Declaration<G>;'], 'the DefaultForm of Declaration is V.Declaration, which is no kind right beneath it'],
			['two of them', ['\texport type DefaultForm<G> = V.Declaration.Simple<G>;', "\texport type DefaultForm = 'Path';"], 'Declaration has two DefaultForms'],
			['a namespace that is no kind', ['\texport namespace Nowhere {', "\t\texport type DefaultForm = 'Path';", '\t}'], 'Declaration.Nowhere has a DefaultForm and is no kind'],
			['a text that names no form', ["\texport type DefaultForm = 'simple';"], "the DefaultForm of Declaration is 'simple'; write a kind beneath it as V.…<G>, or a form of the bindings as a text like 'Path'"]
		])('is refused for %s', async (_what, lines, message) => {
			await expect(withForms(...lines)).rejects.toThrow(`vocabulary: ${message}`);
		});
	});

	it('marks the slots whose declared type admits null: by name, behind a feature, or as unknown', async () => {
		const vocabulary = await vocabularyIn(
			'export interface Declaration<G, K = "declaration"> {',
			'\treadonly $path: K;',
			"\treadonly named?: Slot<G, K, 'named', V.Expression.Any<G> | null>[];",
			"\treadonly gated?: Slot<G, K, 'gated', V.Expression.Any<G> | gate.In<G, features.Elisions, null>>[];",
			"\treadonly open?: Slot<G, K, 'open', unknown>[];",
			"\treadonly closed?: Slot<G, K, 'closed', V.Literal.Null<G> | gate.In<G, features.Elisions, V.Expression.Any<G>>>[];",
			"\treadonly null?: Slot<G, K, 'null', V.Expression.Any<G>>;",
			'}'
		);
		expect([...vocabulary.slots('declaration')].flatMap(([name, slot]) => (slot.admitsNull === true ? [name] : []))).toEqual(['named', 'gated', 'open']);
	});

	it('refuses a kind that restates a slot it does not declare', async () => {
		await expect(
			vocabularyIn(
				'export interface Declaration<G, K = "declaration"> {',
				"\treadonly $path: K;",
				'\treadonly name: string;',
				'}',
				'export interface Bare<G, K = "declaration.bare"> extends SubKindOf<V.Declaration<G>, \'name\'> {',
				"\treadonly $path: K;",
				'}'
			)
		).rejects.toThrow(/Bare restates name, which it does not declare/);
	});

	it('drops a slot a refinement narrows to never from its slots, and keeps it on the parent', async () => {
		const vocabulary = await vocabularyIn(
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'\treadonly name: string;',
			'\treadonly parameters?: string[];',
			'}',
			'export interface Bare<G, K = "declaration.bare"> extends SubKindOf<V.Declaration<G>> {',
			"\treadonly $path: K;",
			'\treadonly parameters?: never;',
			'}'
		);
		expect([...vocabulary.slots('declaration').keys()]).toEqual(['name', 'parameters']);
		expect([...vocabulary.slots('declaration.bare').keys()]).toEqual(['name']);
	});

	it('drops a slot the feature that owns it narrows to never at a refinement, in every composition', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'vocabulary-'));
		const write = (file: string, lines: readonly string[]): void => {
			mkdirSync(dirname(join(dir, file)), { recursive: true });
			writeFileSync(join(dir, file), [...lines, ''].join('\n'));
		};
		write('declaration.ts', [
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'\treadonly name: string;',
			'}',
			'export namespace Declaration {',
			'\texport interface Parameter<G, K = "declaration.parameter"> extends SubKindOf<V.Declaration<G>> {',
			"\t\treadonly $path: K;",
			'\t}',
			'\texport namespace Parameter {',
			'\t\texport interface Rest<G, K = "declaration.parameter.rest"> extends SubKindOf<V.Declaration.Parameter<G>> {',
			"\t\t\treadonly $path: K;",
			'\t\t}',
			'\t}',
			'}'
		]);
		write('features/bounded/index.ts', ["export type * from './declaration.ts';", 'export interface Bounded {', '\treadonly bounded: true;', '}']);
		write('features/bounded/declaration.ts', [
			'export namespace Declaration {',
			'\texport interface Parameter<G> {',
			'\t\treadonly bounds?: string[];',
			'\t}',
			'\texport namespace Parameter {',
			'\t\texport interface Rest<G> {',
			'\t\t\treadonly bounds?: never;',
			'\t\t}',
			'\t}',
			'}'
		]);
		write('compositions.ts', ['export interface WithBounded extends Bounded {}', 'export interface WithoutBounded {}']);
		try {
			const vocabulary = await readVocabulary(dir);
			for (const view of [vocabulary, vocabulary.composedAs('WithBounded')]) {
				expect([...view.slots('declaration.parameter').keys()]).toEqual(['bounds', 'name']);
				expect([...view.slots('declaration.parameter.rest').keys()]).toEqual(['name']);
			}
			expect([...vocabulary.composedAs('WithoutBounded').slots('declaration.parameter.rest').keys()]).toEqual(['name']);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("keeps a parent's slot off a refinement that restates it only in a feature the composition lacks", async () => {
		const dir = mkdtempSync(join(tmpdir(), 'vocabulary-'));
		const write = (file: string, lines: readonly string[]): void => {
			mkdirSync(dirname(join(dir, file)), { recursive: true });
			writeFileSync(join(dir, file), [...lines, ''].join('\n'));
		};
		write('literal.ts', [
			'export interface Float<G, K = "literal.float"> {',
			"\treadonly $path: K;",
			'\treadonly integer?: string;',
			'\treadonly fraction?: string;',
			'}',
			'export namespace Float {',
			"\texport interface LeadingPoint<G, K = 'literal.float.leading_point'> extends SubKindOf<V.Float<G, K>, 'integer'> {",
			"\t\treadonly $path: K;",
			'\t}',
			'}'
		]);
		write('features/leading-integers/index.ts', ["export type * from './literal.ts';", 'export interface LeadingIntegers {', "\treadonly 'leading-integers': true;", '}']);
		write('features/leading-integers/literal.ts', ['export namespace Float {', '\texport interface LeadingPoint<G> {', '\t\treadonly integer?: string;', '\t}', '}']);
		write('compositions.ts', ['export interface WithIntegers extends LeadingIntegers {}', 'export interface WithoutIntegers {}']);
		try {
			const vocabulary = await readVocabulary(dir);
			expect([...vocabulary.composedAs('WithIntegers').slots('literal.float.leading_point').keys()].sort()).toEqual(['fraction', 'integer']);
			expect([...vocabulary.composedAs('WithoutIntegers').slots('literal.float.leading_point').keys()]).toEqual(['fraction']);
			expect([...vocabulary.composedAs('WithoutIntegers').slots('literal.float').keys()]).toEqual(['integer', 'fraction']);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('reads an interface or namespace however it is exported or declared', async () => {
		const vocabulary = await vocabularyIn(
			"export declare interface Declared<G, K = 'declared'> { readonly $path: K; }",
			"export default interface Defaulted<G, K = 'defaulted'> { readonly $path: K; }",
			"declare interface Ambient<G, K = 'ambient'> { readonly $path: K; }",
			"export declare namespace Exported { export interface Inner<G, K = 'exported.inner'> { readonly $path: K; } }",
			"declare namespace Ambient { interface Inner<G, K = 'ambient.inner'> { readonly $path: K; } }",
			"namespace Bare { interface Inner<G, K = 'bare.inner'> { readonly $path: K; } }"
		);
		expect([...vocabulary.kinds].map(([path, kind]) => [path, kind.name])).toEqual([
			['declared', 'Declared'],
			['defaulted', 'Defaulted'],
			['ambient', 'Ambient'],
			['exported.inner', 'Exported.Inner'],
			['ambient.inner', 'Ambient.Inner'],
			['bare.inner', 'Bare.Inner']
		]);
	});

	it('reads a token alias as a kind: its path from its Text path, its parent from its namespace, its modifiers from Modified', async () => {
		const vocabulary = await vocabularyIn(
			"export interface Type<G, K = 'type'> { readonly $path: K; }",
			'export namespace Type {',
			"\texport type Primitive<G extends GrammarMap> = Modified<Text<G, 'type.primitive'>, 'unsigned' | 'wide'>;",
			'\texport namespace Primitive {',
			"\t\texport type Unchecked<G extends GrammarMap> = Text<G, 'type.primitive.unchecked'>;",
			'\t}',
			"\texport type Other<G extends GrammarMap> = Slot<G, 'type', 'other', unknown>;",
			'}'
		);
		expect([...vocabulary.kinds].map(([path, kind]) => [path, kind.name, kind.parent])).toEqual([
			['type', 'Type', undefined],
			['type.primitive', 'Type.Primitive', 'type'],
			['type.primitive.unchecked', 'Type.Primitive.Unchecked', 'type.primitive']
		]);
		expect([...vocabulary.slots('type.primitive')].map(([name, facts]) => [name, facts.modifier])).toEqual([
			['unsigned', true],
			['wide', true]
		]);
		expect(modifierSegment(vocabulary, 'type.primitive.unchecked.unsigned')).toEqual({ parent: 'type.primitive.unchecked', modifier: 'unsigned' });
	});

	it('refuses a name spelled with an escape, which a syntactic reader would read as a different name', async () => {
		await expect(vocabularyIn('export interface Declaration<G, K = "declaration"> {', "\treadonly $path: K;", '\treadonly accessor?: Fla\\u0067;', '}')).rejects.toThrow(
			/Fla\\u0067.*escape/
		);
		await expect(vocabularyIn('export interface Declaration<G, K = "decl\\u0061ration"> {', "\treadonly $path: K;", '}')).rejects.toThrow(/escape/);
	});

	it('reads a module-keyword namespace as a namespace', async () => {
		const vocabulary = await vocabularyIn(
			"module Plain { interface Inner<G, K = 'plain.inner'> { readonly $path: K; } }",
			"export module Exported { export interface Inner<G, K = 'exported.inner'> { readonly $path: K; } }",
			"declare module Declared { interface Inner<G, K = 'declared.inner'> { readonly $path: K; } }"
		);
		expect([...vocabulary.kinds].map(([path, kind]) => [path, kind.name])).toEqual([
			['plain.inner', 'Plain.Inner'],
			['exported.inner', 'Exported.Inner'],
			['declared.inner', 'Declared.Inner']
		]);
	});

	it('refuses a file that does not parse cleanly rather than reading what the parser recovered', async () => {
		await expect(vocabularyIn("interface Declaration<G> { $path: 'declaration'; abstract?: ; }")).rejects.toThrow(/declaration\.ts: .*parse/is);
	});

	it('stamps the arity of a slot from its type: a list where it is an array, either where a union holds an array arm, and one value otherwise', async () => {
		const vocabulary = await vocabularyIn(
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'\treadonly extern?: V.Modifier.Extern<G>;',
			"\treadonly name: G['slots']['declaration']['name'];",
			'\treadonly bounds?: V.Type.Any<G>[];',
			'\treadonly extends?: readonly (V.Type<G> | V.Clause<G>)[];',
			'\treadonly arguments: V.Expression<G> | V.Expression<G>[];',
			'}'
		);
		const slots = vocabulary.slots('declaration');
		expect(Object.fromEntries([...slots].map(([name, slot]) => [name, slot.arity ?? 'one']))).toEqual({ extern: 'one', name: 'one', bounds: 'list', extends: 'list', arguments: 'either' });
	});

	it('takes a slot as a list only in a language whose feature makes it one', async () => {
		const vocabulary = await vocabularyIn(
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'\treadonly extends?: gate.In<G, features.Multiple, Slot<G, K, "extends", V.Type.Any<G>>[], gate.In<G, features.Single & features.Classes, V.Type.Any<G>>>;',
			'\treadonly names: gate.In<G, features.Multiple, V.Type.Any<G>[]>;',
			'}'
		);
		const arities = (slots: ReadonlyMap<string, { readonly arity?: string }>) => Object.fromEntries([...slots].map(([name, slot]) => [name, slot.arity ?? 'one']));
		expect(arities(vocabulary.slots('declaration'))).toEqual({ extends: 'either', names: 'list' });
		const own = await readVocabulary(VOCABULARY_DIR);
		const inClasses = (language: string) => own.composedAs(`${language}Features`).slots('declaration.type.class').get('extends')?.arity ?? 'one';
		expect(['Python', 'Csharp', 'Java', 'TypeScript'].map(inClasses)).toEqual(['list', 'one', 'one', 'one']);
	});

	it('reads a slot named by a keyword like any other', async () => {
		const vocabulary = await vocabularyIn('export interface Declaration<G, K = "declaration"> {', "\treadonly $path: K;", '\treadonly static?: Modifier;', '\treadonly type: string;', '}');
		expect([...vocabulary.slots('declaration')]).toEqual([
			['static', { optional: true, modifier: true }],
			['type', { optional: false, modifier: false }]
		]);
	});

	it('refuses a slot not named by a plain identifier', async () => {
		const declaration = (slot: string) => ['export interface Declaration<G, K = "declaration"> {', "\treadonly $path: K;", `\t${slot}`, '}'];
		await expect(vocabularyIn(...declaration("readonly 'async'?: Modifier;"))).rejects.toThrow(/'async'.*identifier/);
		await expect(vocabularyIn(...declaration('readonly [key]?: Modifier;'))).rejects.toThrow(/\[key\].*identifier/);
	});

	it('reads past a module augmentation named by a string: it augments another file and names no namespace', async () => {
		const vocabulary = await vocabularyIn(
			"export interface Declaration<G, K = 'declaration'> { readonly $path: K; }",
			"declare module './other.ts' { interface Inner<G> extends Declaration<G> {} }"
		);
		expect([...vocabulary.kinds.keys()]).toEqual(['declaration']);
	});

	it('refuses a vocabulary kind declared inside a module augmentation named by a string, rather than dropping it', async () => {
		await expect(
			vocabularyIn("export interface Declaration<G, K = 'declaration'> { readonly $path: K; }", "declare module './other.ts' { interface Inner<G, K = 'inner'> { readonly $path: K; } }")
		).rejects.toThrow(/inner.*'\.\/other\.ts'/);
	});

	it('reads an interface as a kind only when its $path is a type parameter, its path that parameter\'s default', async () => {
		const vocabulary = await vocabularyIn(
			"export interface Declaration<G, K = 'declaration'> { readonly $path: K; readonly static?: Modifier; }",
			'export interface Options { readonly $path: true; readonly aaa?: Modifier; }',
			'export interface Numbered { readonly $path: -1; readonly bbb?: Modifier; }'
		);
		expect([...vocabulary.kinds.keys()]).toEqual(['declaration']);
		expect([...vocabulary.modifiers]).toEqual(['static']);
	});

	it('refuses a $path spelled as its path, or naming a type parameter with no path default', async () => {
		await expect(vocabularyIn("export interface Declaration<G> { readonly $path: 'declaration'; }")).rejects.toThrow(/spells its \$path/);
		await expect(vocabularyIn('export interface Declaration<G, K> { readonly $path: K; }')).rejects.toThrow(/no type parameter whose default is its path/);
	});
});

const vocabularyOf = async (...extra: readonly string[]): Promise<Vocabulary> => {
	const dir = mkdtempSync(join(tmpdir(), 'vocabulary-'));
	writeFileSync(
		join(dir, 'declaration.ts'),
		[
			'export interface Declaration<G, K = "declaration"> {',
			"\treadonly $path: K;",
			'}',
			'export namespace Declaration {',
			'\texport interface Method<G, K = "declaration.method"> extends SubKindOf<V.Declaration<G>> {',
			"\t\treadonly $path: K;",
			'\t\treadonly name: string;',
			'\t\treadonly static?: Modifier;',
			'\t\treadonly privateName?: Modifier;',
			'\t\treadonly body?: string;',
			'\t}',
			...extra,
			'}',
			''
		].join('\n')
	);
	try {
		return await readVocabulary(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

const claim = (vocab: string): ClaimFact => ({
	vocab,
	kind: 'function_definition',
	field: null,
	predicates: [],
	toplevel: true,
	within: [],
	fieldLiterals: {},
	absent: [],
	tokens: [],
	children: [],
	line: 1
});

describe('modifierSegment', () => {
	it('reads a claim path whose last segment is a Modifier of its parent path as the parent and the modifier', async () => {
		const vocabulary = await vocabularyOf();
		expect(modifierSegment(vocabulary, 'declaration.method.static')).toEqual({ parent: 'declaration.method', modifier: 'static' });
		expect(modifierSegment(vocabulary, 'declaration.method.private_name')).toEqual({ parent: 'declaration.method', modifier: 'privateName' });
	});

	it('reads no modifier where the last segment is a kind, a slot that is data, or names nothing', async () => {
		const vocabulary = await vocabularyOf();
		expect(modifierSegment(vocabulary, 'declaration.method')).toBeUndefined();
		expect(modifierSegment(vocabulary, 'declaration.method.body')).toBeUndefined();
		expect(modifierSegment(vocabulary, 'declaration.method.getter')).toBeUndefined();
		expect(modifierSegment(vocabulary, 'declaration')).toBeUndefined();
	});

	it('refuses a path that is both a vocabulary kind and a Modifier of its parent: one name names one thing', async () => {
		const vocabulary = await vocabularyOf(
			'\texport namespace Method {',
			'\t\texport interface Static<G, K = "declaration.method.static"> extends SubKindOf<V.Declaration.Method<G>> {',
			"\t\t\treadonly $path: K;",
			'\t\t}',
			'\t}'
		);
		expect(() => modifierSegment(vocabulary, 'declaration.method.static')).toThrow(/declaration\.method\.static.*kind.*declaration\.method.*static/);
	});
});

describe('resolveModifiers', () => {
	it('claims a modifier segment\'s parent path with the modifier, and leaves every other claim as it is', async () => {
		const facts: BindingFacts = { claims: [claim('declaration.method.static'), claim('declaration.method')], slots: [], containers: [], templates: [], unclaimed: [] };
		const resolved = resolveModifiers(facts, await vocabularyOf(), new Map());
		expect(resolved.claims.map((c) => [c.vocab, c.modifier])).toEqual([
			['declaration.method', 'static'],
			['declaration.method', undefined]
		]);
	});
});

const vocabularyFiles = async (files: Readonly<Record<string, readonly string[]>>): Promise<Vocabulary> => {
	const dir = mkdtempSync(join(tmpdir(), 'vocabulary-'));
	for (const [file, lines] of Object.entries(files)) writeFileSync(join(dir, file), [...lines, ''].join('\n'));
	try {
		return await readVocabulary(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

const SYNONYM_KINDS = [
	'export interface Declaration<G, K = "declaration"> {',
	"\treadonly $path: K;",
	'}',
	'export namespace Declaration {',
	'\texport interface Parameter<G, K = "declaration.parameter"> extends SubKindOf<V.Declaration<G>> {',
	"\t\treadonly $path: K;",
	'\t\treadonly name?: string;',
	'\t\treadonly mutable?: Modifier;',
	'\t}',
	'\texport namespace Parameter {',
	'\t\texport interface Receiver<G, K = "declaration.parameter.receiver"> extends SubKindOf<V.Declaration.Parameter<G>> {',
	"\t\t\treadonly $path: K;",
	'\t\t}',
	'\t}',
	'\texport interface Self<G, K = "declaration.self"> extends SubKindOf<V.Declaration<G>> {',
	"\t\treadonly $path: K;",
	'\t}',
	'\texport interface Method<G, K = "declaration.method"> extends SubKindOf<V.Declaration<G>> {',
	"\t\treadonly $path: K;",
	'\t}',
	'}'
];

const synonymVocabulary = (table: readonly string[] = ["\treadonly receiver: 'self' | 'this';"], flags: readonly string[] = ["\treadonly mutable: 'mut';"]) =>
	vocabularyFiles({
		'declaration.ts': [...SYNONYM_KINDS, 'export interface DeclarationSynonyms {', ...table, '}'],
		'utils.ts': ['export interface ModifierSynonyms {', ...flags, '}']
	});

describe('synonym tables', () => {
	it("reads each level's table beside its level kind, and the modifiers' table beside Modifier", async () => {
		const vocabulary = await vocabularyFiles({
			'declaration.ts': [
				...SYNONYM_KINDS,
				'export interface DeclarationSynonyms {',
				"\treadonly receiver: 'self' | \"this\";",
				"\treadonly null: 'none';",
				'}',
				"export interface ExpressionSynonyms { readonly member: 'field'; }"
			],
			'utils.ts': ["export interface ModifierSynonyms { readonly mutable: 'mut'; }"]
		});
		expect([...vocabulary.synonyms.levels].map(([level, table]) => [level, [...table]])).toEqual([
			[
				'declaration',
				[
					['receiver', ['self', 'this']],
					['null', ['none']]
				]
			]
		]);
		expect([...vocabulary.synonyms.modifiers]).toEqual([['mutable', ['mut']]]);
		expect(vocabulary.kinds.has('declaration_synonyms')).toBe(false);
	});

	it('refuses a table entry that is not a union of string literals', async () => {
		await expect(synonymVocabulary(['\treadonly receiver: string;'])).rejects.toThrow(/DeclarationSynonyms\.receiver lists its synonyms as a union of string literals/);
		await expect(synonymVocabulary(["\treadonly receiver: 'self' | number;"])).rejects.toThrow(/DeclarationSynonyms\.receiver/);
	});

	it('refuses a second table for a level, which interface merging would otherwise fold into one', async () => {
		await expect(
			vocabularyFiles({
				'declaration.ts': [...SYNONYM_KINDS, "export interface DeclarationSynonyms { readonly receiver: 'self'; }", "export interface DeclarationSynonyms { readonly method: 'fn'; }"]
			})
		).rejects.toThrow(/DeclarationSynonyms is declared more than once/);
	});

	it("refuses a second modifiers' table", async () => {
		await expect(
			vocabularyFiles({ 'declaration.ts': [...SYNONYM_KINDS, 'export interface ModifierSynonyms {}'], 'utils.ts': ['export interface ModifierSynonyms {}'] })
		).rejects.toThrow(/ModifierSynonyms is declared 2 times/);
	});
});

describe('canonicalPaths', () => {
	it('reads a synonym as the canonical segment at its position, canonical names first', async () => {
		const canonical = canonicalPaths(await synonymVocabulary());
		expect(canonical('declaration.parameter.receiver')).toBe('declaration.parameter.receiver');
		expect(canonical('declaration.parameter.self')).toBe('declaration.parameter.receiver');
		expect(canonical('declaration.parameter.this')).toBe('declaration.parameter.receiver');
		expect(canonical('declaration.self')).toBe('declaration.self');
	});

	it('reads a synonym only where its canonical segment has a position, and keeps what it cannot resolve as written', async () => {
		const canonical = canonicalPaths(await synonymVocabulary());
		expect(canonical('declaration.method.this')).toBe('declaration.method.this');
		expect(canonical('declaration.unknown.this')).toBe('declaration.unknown.this');
		expect(canonical('expression.this')).toBe('expression.this');
	});

	it("reads a modifier's synonym in a path's last segment as the modifier, and nowhere else", async () => {
		const canonical = canonicalPaths(await synonymVocabulary());
		expect(canonical('declaration.parameter.mut')).toBe('declaration.parameter.mutable');
		expect(canonical('declaration.parameter.mut.receiver')).toBe('declaration.parameter.mut.receiver');
		expect(canonical('declaration.method.mut')).toBe('declaration.method.mut');
	});

	it('reads a segment that only prefixes kinds as a canonical name at its position', async () => {
		const canonical = canonicalPaths(
			await vocabularyFiles({
				'declaration.ts': [
					"export interface Declaration<G, K = 'declaration'> { readonly $path: K; }",
					"export namespace Declaration { export namespace Slot { export interface Receiver<G, K = 'declaration.slot.receiver'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; } } }",
					"export namespace Declaration { export namespace Port { export interface Receiver<G, K = 'declaration.port.receiver'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; } } }",
					"export interface DeclarationSynonyms { readonly port: 'slot' | 'socket'; }"
				]
			})
		);
		expect(canonical('declaration.slot.receiver')).toBe('declaration.slot.receiver');
		expect(canonical('declaration.socket.receiver')).toBe('declaration.port.receiver');
	});

	it('refuses a word that is a synonym of two segments at one position', async () => {
		const canonical = canonicalPaths(await synonymVocabulary(["\treadonly receiver: 'self';", "\treadonly parameter: 'param';", "\treadonly self: 'param';"]));
		expect(() => canonical('declaration.param')).toThrow(/declaration\.param spells declaration\.parameter and declaration\.self/);
	});
});

const slotFact = (name: string): SlotFact => ({ route: 'rename', owner: 'parameter', name, field: null, kind: null, after: null, anchor: null });

describe('canonicalFacts', () => {
	it("drops a capture its pattern's predicates name where no path its claim reads declares it, and keeps one a path declares", async () => {
		const vocabulary = await vocabularyIn(
			"export interface Declaration<G, K = 'declaration'> { readonly $path: K; }",
			"export interface Constant<G, K = 'declaration.constant'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; readonly name: string; }",
			"export interface Constructor<G, K = 'declaration.constructor'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; readonly body: string; }"
		);
		const slot = (name: string) => ({ name, propertyName: name, required: true, multiple: false, storage: 'verbatim', kinds: ['identifier'], terminals: [] });
		const assignment: ModelNode = { kind: 'assignment', modelType: 'branch', unit: false, layout: false, seated: false, anon: false, hidden: false, clone: false, slots: [slot('name'), slot('body')], subtypes: [], defaultSubtype: null, elementKinds: [], enumMembers: [], text: null, pattern: null, variantOf: null, splitFrom: null, aliasStorage: null, interiorPart: null, textLeavesThrough: [], shownAs: [], spells: [] };
		const named = (name: string, claims: readonly number[], tested?: true): SlotFact => ({ route: 'rename', owner: 'assignment', name, field: name, kind: null, after: null, anchor: null, claims, ...(tested ? { tested } : {}) });
		const facts: BindingFacts = {
			claims: [{ ...claim('declaration.constant'), kind: 'assignment' }, { ...claim('declaration.constructor'), kind: 'assignment' }],
			slots: [named('name', [0], true), named('name', [1], true), named('body', [1])],
			containers: [],
			templates: [],
			unclaimed: []
		};
		const canonical = canonicalFacts(facts, vocabulary, new Map([['assignment', assignment]]));
		expect(canonical.slots.map((slot) => [slot.route === 'dropped' ? null : slot.name, slot.claims])).toEqual([
			['name', [0]],
			['body', [1]]
		]);
	});

	it('reads a claim on an alias, or beneath one, as the target, and keeps the path the claim named', async () => {
		const vocabulary = await vocabularyIn(
			"export interface Declaration<G, K = 'declaration'> { readonly $path: K; }",
			'export namespace Declaration {',
			"\texport interface Struct<G, K = 'declaration.struct'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; readonly packed?: Modifier; }",
			'\texport namespace Struct {',
			"\t\texport interface Public<G, K = 'declaration.struct.public'> extends SubKindOf<V.Declaration.Struct<G>> { readonly $path: K; }",
			'\t}',
			"\texport interface Definition<G, K = 'declaration.definition'> extends SubKindOf<V.Declaration<G>> { readonly $path: K; }",
			'\texport namespace Definition {',
			'\t\texport type Struct<G extends GrammarMap> = V.Declaration.Struct.Any<G>;',
			'\t}',
			'\texport namespace Member {',
			'\t\texport type Definition<G extends GrammarMap> = V.Declaration.Definition.Any<G>;',
			'\t}',
			'}'
		);
		const written = ['declaration.definition', 'declaration.definition.struct', 'declaration.definition.struct.public', 'declaration.definition.struct.packed', 'declaration.member.definition.struct', 'declaration.struct'];
		const facts: BindingFacts = { claims: written.map((vocab) => ({ ...claim(vocab), kind: 'type_spec' })), slots: [], containers: [], templates: [{ vocabs: ['declaration.definition.struct'], target: 'type_spec', template: '', holes: [], match: '^$' }], unclaimed: [] };
		const spec: ModelNode = { kind: 'type_spec', modelType: 'branch', unit: false, layout: false, seated: false, anon: false, hidden: false, clone: false, slots: [], subtypes: [], defaultSubtype: null, elementKinds: [], enumMembers: [], text: null, pattern: null, variantOf: null, splitFrom: null, aliasStorage: null, interiorPart: null, textLeavesThrough: [], shownAs: [], spells: [] };
		const canonical = canonicalFacts(facts, vocabulary, new Map([['type_spec', spec]]));
		expect(canonical.claims.map(({ vocab, named }) => [vocab, named])).toEqual([
			['declaration.definition', undefined],
			['declaration.struct', 'declaration.definition.struct'],
			['declaration.struct.public', 'declaration.definition.struct.public'],
			['declaration.struct.packed', 'declaration.definition.struct.packed'],
			['declaration.struct', 'declaration.member.definition.struct'],
			['declaration.struct', undefined]
		]);
		expect(canonical.templates.map(({ vocabs }) => vocabs)).toEqual([['declaration.struct']]);
	});

	it('reads an alias before a synonym that is spelled alike', async () => {
		const vocabulary = await vocabularyFiles({
			'declaration.ts': [
				...SYNONYM_KINDS,
				'export namespace Declaration {',
				'\texport namespace Parameter {',
				'\t\texport type Self<G extends GrammarMap> = V.Declaration.Method<G>;',
				'\t}',
				'}',
				'export interface DeclarationSynonyms {',
				"\treadonly receiver: 'self';",
				'}'
			]
		});
		const facts: BindingFacts = { claims: [claim('declaration.parameter.self')], slots: [], containers: [], templates: [], unclaimed: [] };
		expect(canonicalFacts(facts, vocabulary, new Map()).claims.map(({ vocab, named }) => [vocab, named])).toEqual([['declaration.method', 'declaration.parameter.self']]);
	});

	it("hands on canonical claim paths, template paths and modifier captures, so resolveModifiers reads canonical names", async () => {
		const vocabulary = await synonymVocabulary();
		const facts: BindingFacts = {
			claims: [{ ...claim('declaration.parameter.self'), kind: 'parameter' }, { ...claim('declaration.parameter.mut'), kind: 'parameter' }],
			slots: [slotFact('mut'), slotFact('name'), slotFact('other')],
			containers: [],
			templates: [{ vocabs: ['declaration.parameter.this'], target: 'parameter', template: '', holes: [], match: '^$' }],
			unclaimed: []
		};
		const parameter: ModelNode = { kind: 'parameter', modelType: 'branch', unit: false, layout: false, seated: false, anon: false, hidden: false, clone: false, slots: [], subtypes: [], defaultSubtype: null, elementKinds: [], enumMembers: [], text: null, pattern: null, variantOf: null, splitFrom: null, aliasStorage: null, interiorPart: null, textLeavesThrough: [], shownAs: [], spells: [] };
		const model = new Map([['parameter', parameter]]);
		const canonical = canonicalFacts(facts, vocabulary, model);
		expect(canonical.claims.map((c) => c.vocab)).toEqual(['declaration.parameter.receiver', 'declaration.parameter.mutable']);
		expect(canonical.templates.map((t) => t.vocabs)).toEqual([['declaration.parameter.receiver']]);
		expect(canonical.slots.map((m) => (m.route === 'dropped' ? null : m.name))).toEqual(['mutable', 'name', 'other']);
		const resolved = resolveModifiers(canonical, vocabulary, model);
		expect(resolved.claims.map((c) => [c.vocab, c.modifier])).toEqual([
			['declaration.parameter.receiver', undefined],
			['declaration.parameter', 'mutable']
		]);
		expect(resolved.slots.map((m) => [m.route === 'dropped' ? null : m.name, m.modifier])).toEqual([
			['mutable', true],
			['name', undefined],
			['other', undefined]
		]);
	});
});
