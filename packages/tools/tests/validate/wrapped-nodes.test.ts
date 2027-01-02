import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, slotsOf, takenSlots, written, type Builder, type Node, type Root } from './typed-calls.ts';

/** The wrappers between `value` and the node of it that stands for `given`: a tree gives a view of its own of a node placed in it, so it is known by its kind and its text. */
const holding = (value: unknown, given: Node): readonly Node[] | undefined => {
	for (const held of Array.isArray(value) ? value : [value]) {
		if (!isNode(held)) continue;
		if (held.$type === given.$type && written(String(held)) === written(String(given))) return [];
		for (const [, inner] of slotsOf(held)) {
			const within = holding(inner, given);
			if (within !== undefined) return [held, ...within];
		}
	}
	return undefined;
};

/** Each wrapper that writes text of its own around a node given in its place, with that text. */
const WRITING: Readonly<Record<string, readonly string[]>> = {
	go: ['Block: {…}', 'PackageClause: package…', 'ElidedLiteralValue: {…}', 'RangeClauseBare: range…', 'RawStringLiteral: `…`', 'ParameterList: (…)', 'InterpretedStringLiteral: "…"'],
	python: ['BareTuplePattern: …,', 'SliceGroup: :…', 'ArgumentList: (…)', 'TuplePattern: (…,)', 'DecoratorPlain: @…', 'DecoratorExpression: @…', 'FormatSpecifier: :…', 'PrintStatementPlain: print…', 'ElseClause: else:…', 'ElseClause: …else:', 'ListSplat: *…'],
	typescript: ['ExpressionStatement: …;', 'NamespaceExport: *as…', 'ClassBodyMemberDeclaration: …;', 'ComputedPropertyName: […]', 'ObjectPattern: {…}', 'TypeAnnotation: :…', 'AssertsAnnotation: :…', 'TypePredicateAnnotation: :…', 'StatementBlock: {…}', 'ModuleBlock: {…}', 'ParenthesizedExpression: (…)', 'TemplateType: ${…}', 'Constraint: extends…', 'ImportAttribute: with{…}', 'Arguments: (…)', 'FormalParametersElementsReceiverGroup: ,…', 'NamedImports: {…}', 'Asserts: asserts…', 'TemplateSubstitution: ${…}', 'StringDouble: "…"'],
	rust: ['ExpressionStatementTerminated: …;', 'UseWildcardGroup: …::', 'TypeArguments: <…>', 'Lifetime: \'…', 'ExternModifier: extern…', 'OrderedFieldDeclarationList: (…)', 'FieldDeclarationList: {…,}', 'ParametersElementsReceiverGroup: ,…', 'WhereClause: where…', 'ImplItemPositiveClause: …for', 'Label: \'…', 'DelimTokenTreeParen: (…)', 'ParenTokenTreeMacro: (…)', 'AttributeItem: #[…]'],
	csharp: ['ExpressionStatement: …;', 'AttributeArgumentList: (…)', 'ArrowExpressionClause: =>…', 'AccessorList: {…}', 'InitializerExpression: {…}', 'ArgumentList: (…)', 'ParameterList: (…)', 'PositionalPatternClause: (…)', 'PropertyPatternClause: {…}', 'ElementBindingExpression: […]', 'SelectClause: select…', 'FinallyClause: finally{…}', 'CallingConventionArm: unmanaged[…]', 'DeclarationListBodyWithBody: {…}', 'AttributeListPlain: […]', 'InterpolatedStringExpressionRegular: $"…"', 'ArrayRankSpecifier: […]', 'InterpolationFormatClause: :…'],
	java: ['ExpressionStatement: …;', 'MarkerAnnotation: @…', 'FormalParameters: (…)', 'Block: {…}', 'Dimension: …[]', 'StringInterpolation: \\{…}', 'ParenthesizedExpression: (…)', 'ArgumentList: (…)', 'TypeArguments: <…>', 'StringLiteralLine: "…"'],
	scm: ['String: "…"', 'ImmediateString: "…"'],
};

describe.each(GRAMMARS)('a node given where its wrapper goes (%s)', (grammar) => {
	it('gains only the text of a wrapper known to write some', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const nodes = new Map<string, Node>();
		const slots = new Map<string, () => readonly [Builder, string, Record<string, unknown>]>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const node of [root, ...root.$query().$descendants]) {
				const name = isNode(node) ? names.get(node.$type) : undefined;
				if (name === undefined) continue;
				if (!nodes.has(name)) nodes.set(name, node);
				const build = builders[calleeOf(name)];
				if (typeof build !== 'function') continue;
				for (const [key] of slotsOf(node)) if (!slots.has(`${name}.${key}`)) slots.set(`${name}.${key}`, () => [build, key, Object.fromEntries(takenSlots(build, slotsOf(node), key))]);
			}
		}
		const found = new Map<string, string>();
		for (const [what, read] of slots) {
			const [build, key, given] = read();
			for (const [kind, node] of nodes) {
				let made: Node;
				try {
					made = build({ ...given, [key]: Array.isArray(given[key]) ? [node] : node }) as Node;
					String(made);
				} catch {
					continue;
				}
				const wrappers = holding((made[key] as (() => unknown) | undefined)?.(), node);
				if (wrappers === undefined) continue;
				const own = written(String(node));
				const writing = wrappers.findLast((wrapper) => written(String(wrapper)) !== own);
				if (writing === undefined) continue;
				const shape = `${names.get(writing.$type)}: ${written(String(writing)).replace(own, '…')}`;
				if (!found.has(shape)) found.set(shape, `${what} <- ${kind}`);
			}
		}
		const writing = WRITING[grammar] ?? [];
		expect({ new: [...found].filter(([shape]) => !writing.includes(shape)), gone: writing.filter((shape) => !found.has(shape)) }).toEqual({ new: [], gone: [] });
	}, 240_000);
});
