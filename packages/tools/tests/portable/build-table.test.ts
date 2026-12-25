import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableBuildTable } from '@sittir/model/portable-table';
import { Delimiter } from '@sittir/model/delimiter';
import { readPortableTable } from '@sittir/codegen/grammars';
import python from '@sittir/python';
import rust from '@sittir/rust';
import typescript from '@sittir/typescript';
import java from '@sittir/java';

const languages = { rust, python, typescript } as const;

const tables = Object.fromEntries(
	await Promise.all(
		Object.entries(languages).map(async ([name, language]) => [name, { table: readPortableTable(name)!, strict: await (await language.load()).namespaces.strict() }] as const)
	)
) as Record<keyof typeof languages, { readonly table: PortableBuildTable; readonly strict: object }>;

const armsOf = (grammar: keyof typeof languages, path: string): readonly PortableBuildArm[] => tables[grammar].table.paths[path]!.arms;
const armOf = (grammar: keyof typeof languages, path: string, kind: number): PortableBuildArm => armsOf(grammar, path).find((arm) => arm.kind === kind)!;

describe('the portable build table', () => {
	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: every builder an arm, step, preset, seat or container names is a strict builder, with its call shape', (grammar) => {
		const { table, strict } = tables[grammar];
		const named = new Set<string>();
		for (const { arms } of Object.values(table.paths))
			for (const arm of arms) {
				const presets = [...arm.presets, ...Object.values(arm.modifiers).flatMap((flag) => [...flag.presets, ...(flag.unset ?? [])])];
				const seats = arm.slots.flatMap((slot) => slot.seats);
				const builders = [
					arm.builder,
					...[...arm.slots.flatMap((slot) => slot.steps), ...presets.flatMap((preset) => preset.steps)].map((step) => step.builder),
					...presets.map((preset) => preset.builder),
					...seats.map((seat) => seat.leaf),
					...seats.flatMap((seat) => seat.within ?? []).map((container) => container.builder)
				];
				for (const builder of builders) if (builder !== undefined) named.add(builder);
			}
		for (const key of named) {
			const builder = key.split('.').reduce<unknown>((at, segment) => (at as Record<string, unknown> | undefined)?.[segment], strict);
			expect(typeof builder, key).toBe('function');
			expect(table.builders[key], key).toBeDefined();
		}
	});

	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: a seat takes text only where its holder spells it, never where its slot holds containers', (grammar) => {
		for (const { arms } of Object.values(tables[grammar].table.paths))
			for (const arm of arms)
				for (const slot of [...arm.slots, ...(arm.content === undefined ? [] : [arm.content])]) {
					for (const seat of slot.seats) if (seat.text) expect([seat.kinds, seat.leaf], `${arm.builder} ${slot.name}`).toEqual([[], undefined]);
					if (slot.seats.some((seat) => seat.within !== undefined)) expect(slot.seats[0]!.text, `${arm.builder} ${slot.name}`).toBeUndefined();
				}
		const seatOf = (path: string, name: string) => armsOf('python', path).flatMap((arm) => arm.slots).find((slot) => slot.name === name)!.seats[0]!;
		expect(seatOf('pattern.declaration.variable', 'pattern')).toMatchObject({ kinds: [] });
		expect(seatOf('pattern.declaration.variable', 'pattern').text).toBeUndefined();
		expect(seatOf('literal.number.float', 'imaginary').text).toBe(true);
		expect(armsOf('python', 'literal.string.escape').find((arm) => arm.content !== undefined)!.content!.seats[0]!.text).toBe(true);
	});

	it('tells a struct form apart by the kinds its fields hold, through the list that holds them, or by the fields missing', () => {
		const brace = armOf('rust', 'declaration.type.struct', rust.kinds.StructItemNamed);
		const tuple = armOf('rust', 'declaration.type.struct', rust.kinds.StructItemTuple);
		const unit = armOf('rust', 'declaration.type.struct', rust.kinds.StructItemUnit);
		expect(brace.builder).toBe('structItemNamed');
		expect(brace.when).toContainEqual({ slot: 'fields', kinds: [rust.kinds.FieldDeclaration] });
		expect(tuple.when).toContainEqual({ slot: 'fields', kinds: [rust.kinds.AttributedOrderedField] });
		expect(unit.when).toContainEqual(expect.objectContaining({ absent: expect.arrayContaining(['fields']) }));
	});

	it('presets the operator a refinement pins as its kind id', () => {
		expect(armsOf('rust', 'expression.binary.arithmetic.add')[0]!.presets).toEqual([{ steps: [{ key: 'operator' }], kind: rust.kinds.Plus }]);
	});

	it('builds a closure parameter through its holder, which takes its sole value', () => {
		const closure = armOf('rust', 'declaration.parameter', rust.kinds.ClosureParameter);
		expect(closure.builder).toBeUndefined();
		expect(closure.seated).toBe('direct');
	});

	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: a qualified identifier has no root entry', (grammar) => {
		expect(tables[grammar].table.paths['identifier.qualified']!.root).toBe(false);
	});

	it("keys a rust qualified type identifier by the type slots that admit it alone, and builds every kind of the fold through the fold's builder", () => {
		const typed = armOf('rust', 'identifier.qualified', rust.kinds.ScopedTypeIdentifier);
		expect(typed.holders).toContainEqual([rust.kinds.ReferenceType, 'type']);
		expect(armOf('rust', 'identifier.qualified', rust.kinds.QualifiedIdentifier).holders).not.toContainEqual([rust.kinds.ReferenceType, 'type']);
		expect(new Set(armsOf('rust', 'identifier.qualified').map((arm) => arm.builder))).toEqual(new Set(['qualifiedIdentifier']));
	});

	it('keys python list patterns by holder, with no hidden kind', () => {
		const arms = armsOf('python', 'pattern.expression.collection.list');
		expect(arms.map((arm) => arm.kind).sort()).toEqual([python.kinds.CaseListPattern, python.kinds.ListPattern].sort());
		for (const arm of arms) expect(arm.holders?.length ?? 0).toBeGreaterThan(0);
	});

	it('sets a presence modifier by its token once, though the slot holding it also bears the modifier name', () => {
		expect(armsOf('rust', 'declaration.function')[0]!.modifiers.async).toEqual({
			presets: [{ steps: [{ key: 'async', optional: true }], kind: rust.kinds.AsyncKeyword, presence: true }]
		});
	});

	it('sets a modifier by its token through the intermediate kind that holds it', () => {
		const method = readPortableTable('java')!.paths['declaration.member.method']!.arms.find((arm) => arm.kind === java.kinds.MethodDeclaration)!;
		expect(method.modifiers.final).toEqual({
			presets: [{ steps: [{ key: 'modifiers', builder: 'modifiers', optional: true }, { key: 'elements', many: true, order: expect.any(Number) }], kind: java.kinds.FinalKeyword }]
		});
	});

	it("lists a scanner's token at the node it opens or closes, and not at a node that holds one which reads by itself", () => {
		const { tokens } = tables.rust.table;
		expect(tokens?.[rust.kinds.RawStringLiteral]).toEqual(['rawStringLiteralStart', 'rawStringLiteralEnd']);
		expect(tokens?.[rust.kinds.FloatLiteral]).toEqual([]);
		expect(tokens?.[rust.kinds.BinaryExpression]).toBeUndefined();
	});

	it('picks a fixed literal by its text, and builds it as its kind id', () => {
		const u8 = armOf('rust', 'type.primitive', rust.kinds.U8Keyword);
		expect(u8.builder).toBeUndefined();
		expect(u8.when).toEqual([{ text: 'u8' }]);
	});

	it('picks a form that implies a modifier by the modifier', () => {
		expect(armOf('rust', 'expression.reference', rust.kinds.ReferenceExpressionMutable).when).toEqual([{ modifier: 'exclusive', set: true }, { absent: [], required: ['argument'] }]);
	});

	it('gives the empty-list pick only to a seated envelope that holds nothing but layout: python\'s empty suite', () => {
		const emptied = Object.entries(tables).flatMap(([grammar, { table }]) =>
			Object.entries(table.paths).flatMap(([path, { arms }]) =>
				arms.flatMap((arm) => arm.when.flatMap((test) => ('empty' in test ? [[grammar, path, arm.kind, test.empty] as const] : [])))
			)
		);
		expect(emptied).toEqual([['python', 'statement.block', python.kinds.SuiteEmpty, ['statements']]]);
		const arms = armsOf('python', 'statement.block');
		expect(arms.findIndex((arm) => arm.kind === python.kinds.SuiteEmpty)).toBeLessThan(arms.findIndex((arm) => arm.kind === python.kinds.Block));
	});

	it("orders a match arm by its body's kinds, narrower first, and keys the last arm by the slot that holds it", () => {
		expect(armsOf('rust', 'clause.case.match').map((arm) => arm.kind)).toEqual([rust.kinds.MatchArmBlock, rust.kinds.MatchArmExpression, rust.kinds.LastMatchArm]);
		expect(armOf('rust', 'clause.case.match', rust.kinds.MatchArmBlock).when).toContainEqual(expect.objectContaining({ slot: 'body' }));
		expect(armOf('rust', 'clause.case.match', rust.kinds.LastMatchArm).holders).toEqual([[rust.kinds.MatchBlockArms, 'arms']]);
	});

	it("builds a token tree's paren form by default, and each delimiter by its refinement", () => {
		expect(armsOf('rust', 'macro.token_tree')[0]!.kind).toBe(rust.kinds.TokenTreeParen);
		expect(armsOf('rust', 'macro.token_tree.bracket').map((arm) => arm.kind)).toEqual([rust.kinds.TokenTreeBracket, rust.kinds.BracketTokenTreeMacro]);
	});

	it('tells a static item from a let by the static modifier', () => {
		expect(armOf('rust', 'declaration.variable', rust.kinds.StaticItem).when).toContainEqual({ modifier: 'static', set: true });
		expect(armOf('rust', 'declaration.variable', rust.kinds.LetDeclaration).when).toContainEqual({ modifier: 'static', set: false });
	});

	it("takes a tie the derived steps leave from the grammar's default arm", () => {
		expect(armsOf('typescript', 'literal.string').map((arm) => arm.kind)).toEqual([typescript.kinds.StringDouble, typescript.kinds.StringSingle]);
		expect(armOf('typescript', 'literal.string', typescript.kinds.StringDouble).when).toContainEqual({ variant: 'string', value: typescript.kinds.StringDouble, default: true });
		expect(armOf('rust', 'declaration.macro', rust.kinds.MacroDefinitionParen).when).toContainEqual({ variant: 'macro_definition', value: rust.kinds.MacroDefinitionParen, default: true });
	});

	it('counts an arm that is the whole content of a forwarding variant envelope as that variant, so the declared default leads after the empty-list pick', () => {
		const block = armsOf('python', 'statement.block');
		expect(block.slice(0, 2).map((arm) => arm.kind)).toEqual([python.kinds.SuiteEmpty, python.kinds.Block]);
		expect(block[1]!.when).toContainEqual({ variant: '_suite', value: python.kinds.Block, default: true });
		expect(armOf('python', 'statement.block', python.kinds.SuiteInline).when).toContainEqual({ variant: '_suite', value: python.kinds.SuiteInline });
	});

	it('tells forms apart by the kinds a slot holds, where the slot reaches them through the containers its grammar slot holds', () => {
		expect(armOf('rust', 'declaration.type.struct', rust.kinds.StructItemNamed).when).toContainEqual({ slot: 'fields', kinds: [rust.kinds.FieldDeclaration] });
	});

	it("gives rust's struct pattern forms one construction path, each form's arm requiring its own list and testing the other's absent", () => {
		expect(armsOf('rust', 'pattern.expression.call.construct').map((arm) => arm.kind)).toEqual([rust.kinds.StructPattern, rust.kinds.TupleStructPattern]);
		expect(armOf('rust', 'pattern.expression.call.construct', rust.kinds.StructPattern).when).toContainEqual({ absent: ['arguments'], required: ['fields', 'type'] });
		expect(armOf('rust', 'pattern.expression.call.construct', rust.kinds.TupleStructPattern).when).toContainEqual({ absent: ['fields'], required: ['arguments', 'type'] });
	});

	it("builds a form through its holder's mount, the step saying how the mount takes its input and which of its slot's forms it enters", () => {
		const [given] = armOf('typescript', 'declaration.import.clause', typescript.kinds.ImportClause).slots.filter((slot) => slot.name === 'name' && slot.steps.length > 1);
		expect(given!.steps[0]).toEqual({
			key: 'content',
			builder: 'importClause.defaultImport',
			mounted: { call: 'child', key: 'content' },
			kinds: [typescript.kinds.ImportClauseDefaultImport]
		});
		expect(tables.typescript.table.builders['importClause.defaultImport']).toBe('config');
		const clause = armsOf('typescript', 'statement.export')
			.flatMap((arm) => arm.slots)
			.find((slot) => slot.name === 'exportClause' && slot.steps[0]?.builder === 'exportStatementDefaultFrom.named');
		expect(clause!.steps[0]).toEqual({
			key: 'content',
			builder: 'exportStatementDefaultFrom.named',
			mounted: { call: 'merge', key: 'content' },
			kinds: [typescript.kinds.ExportStatementDefaultFromNamed]
		});
	});

	it("states a nested mount's call at the holder its holder is seated in, and registers the nested builder by that call", () => {
		const value = armsOf('typescript', 'statement.export.default')[0]!.slots.find((slot) => slot.name === 'value')!;
		expect(value.steps[1]).toEqual({
			key: 'content',
			builder: 'exportStatementDefaultDeclaration.default.value',
			mounted: { call: 'child', key: 'content', outer: { call: 'keyedArgs', key: 'content', seats: 'direct' } },
			kinds: [typescript.kinds.ExportStatementDefaultDeclarationDefaultValue]
		});
		expect(tables.typescript.table.builders['exportStatementDefaultDeclaration.default.value']).toBe('config');
		const list = armsOf('python', 'clause.catch')[0]!.slots.flatMap((slot) => slot.seats.flatMap((seat) => seat.within ?? []));
		expect(list).toContainEqual({
			builder: 'exceptClause.exception.list',
			kind: python.kinds.ExceptClauseExceptionList,
			key: 'values',
			mounted: { call: 'child', key: 'content', outer: { call: 'keyedArgs', key: 'exception', seats: 'spread' } }
		});
	});

	it("keys an arm built through its holder's mount by its own kind, and names the holder", () => {
		const pub = armsOf('rust', 'modifier.visibility.public')[0]!;
		expect(pub.kind).toBe(rust.kinds.VisibilityModifierPublic);
		expect(pub.builder).toBe('visibilityModifier.public');
		expect(pub.mounted).toEqual({ call: 'child', key: 'content', holder: rust.kinds.VisibilityModifier });
	});

	it('builds a kind mounted in several holders once per mount a seat reaches, and never at the root', () => {
		const negative = tables.python.table.paths['literal.number.negative']!;
		expect(negative.root).toBe(false);
		expect(negative.arms.map((arm) => [arm.kind, arm.builder, arm.holders])).toEqual([
			[
				python.kinds.SimplePatternNegative,
				'simplePattern.negative',
				[
					[python.kinds.SimplePattern, 'content'],
					[python.kinds.UnionPattern, 'patterns']
				]
			],
			[python.kinds.SimplePatternNegative, 'keyValuePattern.negative', [[python.kinds.KeyValuePattern, 'key']]],
			[python.kinds.SimplePatternNegative, 'keywordPattern.negative', [[python.kinds.KeywordPattern, 'pattern']]]
		]);
	});

	it("reads a mounted kind at its holder where the holder's claim is its claim's parent", () => {
		const delegate = armsOf('python', 'expression.yield.delegate');
		expect(delegate.map((arm) => [arm.kind, arm.builder, arm.mounted])).toEqual([[python.kinds.Yield, 'yield', undefined]]);
		expect(delegate[0]!.slots.map((slot) => slot.steps.map((step) => step.key))).toEqual([['content', 'expression']]);
		expect(delegate[0]!.slots[0]!.steps[0]!.mounted).toEqual({ call: 'child', key: 'content' });
		expect(delegate[0]!.when).toEqual([{ absent: [], required: ['expression'] }]);
	});

	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: every seat states the kinds a value there has, so a slot with several routes takes one that seats it', (grammar) => {
		for (const { arms } of Object.values(tables[grammar].table.paths))
			for (const arm of arms) for (const slot of arm.slots) for (const seat of slot.seats) expect(Array.isArray(seat.kinds), `${slot.name} at ${seat.at.join('.')}`).toBe(true);
		const tokens = armsOf('rust', 'attribute')[0]!.slots.filter((slot) => slot.name === 'tokens');
		expect(tokens.find((route) => route.steps.at(-1)!.key === 'arguments')!.seats[0]!.kinds).toEqual([
			rust.kinds.DelimTokenTree,
			rust.kinds.DelimTokenTreeParen,
			rust.kinds.DelimTokenTreeBracket,
			rust.kinds.DelimTokenTreeBrace
		]);
	});

	it("splits a required form slot by the form that builds from nothing: its sibling arm presets the form's mount", () => {
		const [nothing, stated] = armsOf('rust', 'comment.line');
		expect([nothing!.kind, stated!.kind]).toEqual([rust.kinds.LineComment, rust.kinds.LineComment]);
		expect(nothing!.presets).toEqual([{ steps: [{ key: 'content', builder: 'lineComment.extraSlashes', mounted: { call: 'child', key: 'content' } }] }]);
		expect(nothing!.when).toContainEqual({ absent: ['$value'], required: [] });
		expect(stated!.presets).toEqual([]);
		expect(stated!.when).toContainEqual({ absent: [], required: ['$value'] });
	});

	it('builds a function type through its two forms, each its own kind with nothing to preset', () => {
		const [traitForm, fnForm] = armsOf('rust', 'type.expression.function');
		expect([traitForm!.kind, fnForm!.kind]).toEqual([rust.kinds.FunctionTypeTrait, rust.kinds.FunctionTypePointer]);
		expect([traitForm!.presets, fnForm!.presets]).toEqual([[], []]);
		expect(traitForm!.when).toEqual([{ absent: ['extern', 'typeParameters'], required: ['trait'] }]);
		expect(fnForm!.when).toEqual([{ absent: ['trait'], required: [] }]);
	});

	it('drops an arm with a required grammar slot no slot, modifier or preset fills, so a bare path builds only the forms with nothing to preset', () => {
		expect(armsOf('rust', 'pattern.expression.range').map((arm) => arm.kind)).toEqual([rust.kinds.RangePatternLowerBounded]);
		expect(armsOf('rust', 'expression.binary')).toEqual([]);
		expect(armsOf('rust', 'pattern.expression.range.inclusive').length).toBeGreaterThan(0);
	});

	it("requires the slots that complete the kind a route enters: an except clause's name, its type", () => {
		const names = armsOf('python', 'clause.catch')[0]!.slots.filter((slot) => slot.name === 'name');
		expect(names.map((route) => route.requires)).toEqual([[['type']]]);
	});

	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: a route requires only slots and modifiers of its own arm', (grammar) => {
		for (const { arms } of Object.values(tables[grammar].table.paths))
			for (const arm of arms) {
				const names = new Set([...arm.slots.map((slot) => slot.name), ...Object.keys(arm.modifiers)]);
				for (const slot of arm.slots)
					for (const group of slot.requires ?? []) for (const name of group) expect(names.has(name), `${slot.name} requires ${name}`).toBe(true);
			}
	});

	it('never takes an arm for a structure stating a slot the arm lacks', () => {
		const [named, assigned] = armsOf('typescript', 'declaration.member.enum_member');
		expect(named!.when).toContainEqual({ absent: ['value'], required: ['name'] });
		expect(assigned!.kind).toBe(typescript.kinds.EnumAssignment);
	});

	it('builds a number through the arm its path names for the scalar type, apart from the structural tests', () => {
		const { kinds } = typescript;
		expect(tables.typescript.table.paths['literal.number']!.builds).toEqual({ integer: kinds.NumberDecimal, float: kinds.NumberFloatPoint, bigint: kinds.NumberBigintDecimal });
		for (const { table } of Object.values(tables))
			for (const { arms, builds } of Object.values(table.paths)) {
				for (const [scalar, kind] of Object.entries(builds ?? {})) expect(arms.some((arm) => arm.kind === kind && arm.scalar === scalar)).toBe(true);
				for (const arm of arms) for (const test of arm.when) expect(Object.keys(test)).not.toContain('scalar');
			}
	});

	it('reads a value through every number arm, and builds one through the arm that spells every value: a legacy octal reads, its prefixed sibling builds', () => {
		expect(armOf('typescript', 'literal.number.integer.octal', typescript.kinds.NumberLegacyOctal).scalar).toBe('integer');
		expect(tables.typescript.table.paths['literal.number.integer.octal']!.builds).toEqual({ integer: typescript.kinds.NumberOctal });
		expect(armOf('python', 'literal.number.integer.octal', python.kinds.IntegerLegacyOctalPlain).scalar).toBe('integer');
		expect(tables.python.table.paths['literal.number.integer.octal']!.builds).toEqual({ integer: python.kinds.IntegerOctalPlain });
		expect(armOf('python', 'literal.number.integer.big.octal', python.kinds.IntegerLegacyOctalLong).scalar).toBe('bigint');
		expect(tables.python.table.paths['literal.number.integer.big.octal']!.builds).toEqual({ bigint: python.kinds.IntegerOctalLong });
	});

	it('takes the float form that spells every float, for a $value and first among the forms a structure of slots fits', () => {
		const kinds = armsOf('typescript', 'literal.number').map((arm) => arm.kind);
		expect(armOf('typescript', 'literal.number', typescript.kinds.NumberFloatPoint).scalar).toBe('float');
		expect(kinds.indexOf(typescript.kinds.NumberFloatPoint)).toBeLessThan(kinds.indexOf(typescript.kinds.NumberFloatScientific));
	});

	it("builds python's constructor through its split clone alone, at the root: the alias the literal claim reads gives its arm way", () => {
		const constructor = tables.python.table.paths['declaration.member.constructor']!;
		expect(constructor.arms.map((arm) => arm.kind)).toEqual([python.kinds.ConstructorDeclaration]);
		expect(constructor.root).toBe(true);
	});

	it('spells a templated slot from its holes', () => {
		expect(armOf('python', 'expression.member', python.kinds.Attribute).modifiers.privateName?.template).toEqual({ slot: 'property', pattern: '__${string}', holes: ['property'], match: '^__(?<property>.*[^_]_?)$' });
	});

	it("writes the other token where a modifier's slot must hold one of two, when the modifier is unset", () => {
		expect(armOf('typescript', 'expression.member', typescript.kinds.MemberExpression).modifiers.optionalChain).toEqual({
			presets: [{ steps: [{ key: 'operator' }], kind: typescript.kinds.OptionalChain }],
			unset: [{ steps: [{ key: 'operator' }], kind: typescript.kinds.Dot }]
		});
	});

	it('builds a $value at a path with no arms through the nearest descendant that takes its type', () => {
		expect(tables.rust.table.values?.['literal.number']).toEqual({ integer: 'literal.number.integer', float: 'literal.number.float' });
		expect(tables.python.table.values?.['literal.boolean']).toEqual({ true: 'literal.boolean.true', false: 'literal.boolean.false' });
		expect(tables.typescript.table.values?.['literal.number']).toBeUndefined();
	});

	it("tests a boolean arm by the value its binding declares, and names the slots a number's value is written from: a config builder's parts, or the digits, never an option", () => {
		expect(armsOf('rust', 'literal.boolean').map((arm) => arm.when)).toEqual([[{ literal: true }], [{ literal: false }]]);
		expect(armsOf('rust', 'literal.number.integer')[0]!.numeric).toEqual(['content']);
		expect(armsOf('python', 'literal.number.float')[0]!.numeric).toEqual({ integer: 'integer', fraction: 'fraction', exponent: 'exponent', exponentSign: 'exponentSign' });
		expect(armsOf('python', 'literal.number.integer.hex')[0]!.numeric).toEqual(['content']);
	});

	it('reaches a kind a modifier presets only through the modifier', () => {
		expect(armsOf('typescript', 'identifier').map((arm) => arm.kind)).not.toContain(typescript.kinds.PrivatePropertyIdentifier);
		expect(armOf('typescript', 'expression.member', typescript.kinds.MemberExpression).modifiers.privateName).toEqual({
			presets: [{ steps: [{ key: 'property' }], builder: 'privatePropertyIdentifier' }]
		});
	});

	const DELIMITERS = ['brace', 'bracket', 'paren'] as const;

	const expectedDiagnostics: Readonly<Record<keyof typeof languages, readonly string[]>> = {
		python: [
			'portable-narrowing-intersected pattern.expression.collection.list.elements',
			'portable-narrowing-intersected pattern.expression.collection.tuple.bare.elements',
			'portable-narrowing-intersected pattern.expression.collection.tuple.elements'
		],
		rust: [
			'portable-integer-partial literal.number.integer.binary',
			'portable-integer-partial literal.number.integer.hex',
			'portable-integer-partial literal.number.integer.octal',
			...['repetition.one_or_more', 'repetition.zero_or_more', 'repetition.zero_or_one', 'token_tree.brace', 'token_tree.bracket', 'token_tree.paren', 'token_tree'].flatMap((path) =>
				DELIMITERS.map(() => `portable-narrowing-intersected macro.${path}.tokens`)
			),
			'portable-narrowing-intersected pattern.expression.call.construct.type'
		],
		typescript: ['portable-kind-unclaimed clause.extends.types', 'portable-kind-unclaimed expression.instantiation.function']
	};

	it.each(Object.keys(languages) as (keyof typeof languages)[])('%s: the pick leaves no codegen diagnostic but the integer reads, the intersected narrowings and the floored unclaimed seat kinds named here', (grammar) => {
		const diagnostics = JSON.parse(readFileSync(new URL(`../../../${grammar}/.sittir/grammar-diagnostics.json`, import.meta.url), 'utf8')) as
			| readonly { readonly code: string; readonly message: string }[]
			| { readonly diagnostics: readonly { readonly code: string; readonly message: string }[] };
		const entries = Array.isArray(diagnostics) ? diagnostics : (diagnostics as { readonly diagnostics: readonly { readonly code: string; readonly message: string }[] }).diagnostics;
		const raised = entries.filter(({ code }) => code.startsWith('portable-') && !code.startsWith('portable-emit-') && code !== 'portable-kind-armless').map(({ code, message }) => `${code} ${message.split(':')[0]}`);
		expect(raised.sort()).toEqual(expectedDiagnostics[grammar]);
	});

	it('writes the trailing separator on the one item of a list claimed by its own separator, and on no other list', () => {
		const sole = { slot: 'elements', delimiter: Delimiter.Trailing };
		expect(armOf('python', 'expression.collection.tuple.bare', python.kinds.Subscripts).sole).toEqual(sole);
		expect(armOf('python', 'expression.collection.tuple.bare', python.kinds.ExpressionList).sole).toBeUndefined();
		const soles = Object.values(tables).flatMap(({ table }) => Object.values(table.paths).flatMap(({ arms }) => arms.filter((arm) => arm.sole !== undefined)));
		expect(soles.map((arm) => arm.kind).sort()).toEqual([python.kinds.ExpressionStatementTuple, python.kinds.Subscripts].sort());
	});

	it('builds the default form of a variant family, and the others by render option', () => {
		const arms = armsOf('python', 'literal.string.escape');
		const defaults = arms.filter((arm) => arm.when.some((test) => 'default' in test));
		expect(defaults.map((arm) => arm.kind)).toEqual([python.kinds.EscapeSequenceSimple]);
		expect(arms.indexOf(defaults[0]!)).toBeLessThan(arms.findIndex((arm) => arm.when.some((test) => 'variant' in test && !('default' in test))));
	});
});
