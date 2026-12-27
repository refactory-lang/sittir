import type { PinnedKinds } from './engine.ts';
import type { QuerySlotInput, UtilsEmitInput } from '../inputs/utils.ts';
import { arrayType, literalType, lookupType, predefinedType, readonlyType, typeIdentifier } from '../type-expression.ts';
import { alike, codeKit, pinnedGapsOf, regexOf, type B, type Expression } from './code.ts';
import type { EmitBuilt } from './index.ts';
import { typeNodeOf } from './type-expression.ts';

export function emitUtils(builders: B, input: UtilsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, num, str, obj, objectOf, key, header, imported, typeImported, specifier, typeSpecifier, freeze, ternary, typeIs, paren, typeRef, lambda, block, ret, switched } = codeKit(t, kinds);
	const jsonOf = (value: unknown): Expression => {
		if (value === undefined) return id('undefined');
		if (value === null) return t.null;
		if (typeof value === 'string') return str(value);
		if (typeof value === 'number') return num(value);
		if (typeof value === 'boolean') return value ? t.true : t.false;
		if (Array.isArray(value)) return t.array(...value.map(jsonOf));
		return obj(Object.entries(value as Record<string, unknown>).map(([name, entry]) => [name, jsonOf(entry)] as const));
	};
	const numbers = (values: readonly number[]) => t.array(...values.map(num));
	const setOf = (item: PinnedKinds['StringKeyword'] | PinnedKinds['NumberKeyword'], values: Expression) => t.newExpression({ callee: 'Set', typeArguments: t.typeArguments(item), arguments: t.arguments(values) });
	const tableOf = (rows: readonly (readonly [number, Expression])[]) => freeze(objectOf(rows.map(([kindId, value]) => t.pair({ key: num(kindId), value }))));
	const slotEntry = (slot: QuerySlotInput): Expression => {
		const base = [slot.accessor, slot.slot, slot.keyword, slot.storageKey];
		if (slot.spellings !== undefined) return jsonOf([...base, slot.keywordKind, slot.blank === true ? true : undefined, slot.spellings]);
		if (slot.blank === true) return jsonOf([...base, slot.keywordKind, true]);
		return jsonOf(slot.keywordKind === undefined ? base : [...base, slot.keywordKind]);
	};
	const declared = (name: string, value: Expression, type?: Parameters<B['typeAnnotation']>[0]) =>
		t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })] });
	const exported = (...declaration: Parameters<typeof declared>) => t.exportStatementDefaultDeclaration({ content: declared(...declaration) });
	const slotPaths = input.querySlots.flatMap(([kindId, slots]) => {
		const through = slots.flatMap(({ accessor, through }) => (through === undefined ? [] : [[accessor, through] as const]));
		return through.length === 0 ? [] : [[kindId, alike(through)] as const];
	});
	const pathNames = new Map(alike(slotPaths.flatMap(([, held]) => held)).map(([, path], i) => [JSON.stringify(path), { name: `path${i}`, path }]));
	const slotPathOf = lambda(
		slotPaths.length === 0 ? [] : ['kind', 'slot'],
		slotPaths.length === 0
			? id('undefined')
			: block(switched('kind', alike(slotPaths).map(([held, paths]) => [held, switched('slot', paths.map(([names, path]) => [names, ret(id(pathNames.get(JSON.stringify(path))!.name))]), str, id('undefined'))]), num, id('undefined')))
	);
	const { trivia } = input;
	const kindName = t.arrowFunction.callSignature({
		parameters: t.formalParameters(
			t.formalParametersElements(t.requiredParameter({ name: 'type', type: t.typeAnnotation(typeNodeOf(t, kinds, lookupType(typeIdentifier('AnyUntypedNode'), literalType('$type'))) as never) }))
		),
		body: paren(ternary(typeIs(id('type'), 'number'), call(dot(id('KIND_NAMES'), 'get'), id('type')), id('type')))
	});
	const innerRegions = t.newExpression({
		callee: 'Map',
		typeArguments: t.typeArguments(kinds.NumberKeyword, typeNodeOf(t, kinds, readonlyType(arrayType(predefinedType('string')))) as never),
		arguments: t.arguments(t.array(...trivia.innerRegions.map(([kindId, regions]) => t.array(num(kindId), t.array(...regions.map(str))))))
	});
	const whitespace =
		trivia.whitespace === undefined
			? []
			: [
					[
						'whitespace',
						freeze(
							obj([
								['run', regexOf(t, trivia.whitespace.run) as Expression],
								['kindIdByText', freeze(objectOf(trivia.whitespace.kindIdByText.map(([text, kindId]) => t.pair({ key: key(text), value: num(kindId) }))))]
							])
						)
					] as const
				];
	const facts = obj([
		['kindName', kindName],
		['kinds', setOf(kinds.StringKeyword, t.array(...trivia.kinds.map(str)))],
		['innerKinds', id('INNER_SITES')],
		['rebuildWrappers', setOf(kinds.NumberKeyword, numbers(trivia.rebuildWrappers))],
		['listKinds', setOf(kinds.NumberKeyword, numbers(trivia.listKinds))],
		['layout', setOf(kinds.NumberKeyword, numbers(trivia.layout))],
		['innerRegions', innerRegions],
		['namedUnits', setOf(kinds.NumberKeyword, numbers(trivia.namedUnits))],
		...whitespace
	]);
	const root = t.program({
		statements: [
			typeImported('@sittir/types', ...['AnyUntypedNode', ...(pathNames.size === 0 ? [] : ['QuerySlotPath']), 'QuerySlotPaths', 'QuerySlots', 'StructureTable', 'TriviaFacts'].map(specifier)).$trivia.leading(header()),
			imported('@sittir/common/utils', specifier('bindRuntime')),
			imported('./types.js', specifier('KIND_NAMES'), typeSpecifier(input.typeMap)),
			imported('./consts.js', specifier('INNER_SITES')),
			typeImported('./kinds.js', specifier('TSKindId')),
			exported('triviaFacts', freeze(t.satisfiesExpression({ expression: facts, type: typeRef('TriviaFacts', 'TSKindId') }))),
			exported('querySlots', tableOf(input.querySlots.map(([kindId, slots]) => [kindId, t.array(...slots.map(slotEntry))] as const)), 'QuerySlots'),
			...[...pathNames.values()].map(({ name, path }) => declared(name, jsonOf(path), 'QuerySlotPath')),
			exported('querySlotPaths', slotPathOf, 'QuerySlotPaths'),
			exported('structure', tableOf(input.structure.map(([kindId, row]) => [kindId, jsonOf(row)] as const)), 'StructureTable'),
			t.exportStatementDefaultDeclaration({
				content: t.lexicalDeclaration({
					kind: 'const',
					declarators: [t.variableDeclaratorPlain({ name: t.objectPattern('isNode'), value: t.callExpressionCall({ callee: 'bindRuntime', typeArguments: t.typeArguments(input.typeMap), arguments: t.arguments() }) })]
				})
			})
		]
	});
	return { root, diagnostics: [] };
}
