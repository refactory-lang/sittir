import type { PinnedKinds } from './engine.ts';
import type { QuerySlotInput, UtilsEmitInput } from '../inputs/utils.ts';
import { arrayType, literalType, lookupType, predefinedType, readonlyType, typeIdentifier } from '../type-expression.ts';
import { alike, codeKit, pinnedGapsOf, regexOf, type B, type Expression } from './code.ts';
import type { EmitBuilt } from './index.ts';
import { typeNodeOf } from './type-expression.ts';

const PLACE_VISITORS = ['cell', 'list', 'flag', 'count'] as const;

interface PlaceVisit {
	readonly visitor: (typeof PLACE_VISITORS)[number];
	readonly at: readonly number[];
	readonly shown?: string | number;
}

export function emitUtils(builders: B, input: UtilsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, num, str, obj, objectOf, key, header, imported, typeImported, specifier, typeSpecifier, freeze, and, ternary, typeIs, paren, typeRef, lambda, block, ret, switched } = codeKit(t, kinds);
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
	const slotFact = <T>(name: string, factOf: (slot: QuerySlotInput) => T | undefined, otherwise: () => Expression) => {
		const rows = input.querySlots.flatMap(([kindId, slots]) => {
			const facts = slots.flatMap((slot) => {
				const fact = factOf(slot);
				return fact === undefined ? [] : [[slot.accessor, fact] as const];
			});
			return facts.length === 0 ? [] : [[kindId, alike(facts)] as const];
		});
		const named = new Map(alike(rows.flatMap(([, held]) => held)).map(([, fact], i) => [JSON.stringify(fact), { name: `${name}${i}`, fact }]));
		const answer = lambda(
			rows.length === 0 ? [] : ['kind', 'slot'],
			rows.length === 0
				? otherwise()
				: block(switched('kind', alike(rows).map(([kinds, facts]) => [kinds, switched('slot', facts.map(([names, fact]) => [names, ret(id(named.get(JSON.stringify(fact))!.name))]), str, otherwise())]), num, otherwise()))
		);
		return { named: [...named.values()], answer };
	};
	const paths = slotFact('path', ({ through }) => through, () => id('undefined'));
	const held = slotFact('kinds', ({ held }) => held, () => t.array());
	const wordLists = new Map(alike(input.querySlots.flatMap(([, slots]) => slots.flatMap(({ keyword, named }) => (keyword === undefined && named !== undefined ? [['', named] as const] : [])))).map(([, named], i) => [JSON.stringify(named), { name: `words${i}`, named }]));
	const shownAt = ({ keyword, keywordKind, named }: QuerySlotInput): string | number | undefined => {
		if (keyword === undefined) return named === undefined ? 'NO_WORDS' : wordLists.get(JSON.stringify(named))!.name;
		return keywordKind !== undefined && named?.includes(keywordKind) === true ? keywordKind : undefined;
	};
	const visits = input.querySlots.flatMap(([kindId, slots]) => {
		const parts = slots.flatMap((slot): (readonly [storageKey: string, shown: string | number])[] => {
			const shown = shownAt(slot);
			return shown === undefined ? [] : [[slot.storageKey, shown]];
		});
		return parts.length === 0 ? [] : [[kindId, parts] as const];
	});
	const visitStored = lambda(
		visits.length === 0 ? [] : ['kind', 'stored', 'slot', ...(visits.some(([, parts]) => parts.some(([, shown]) => typeof shown === 'number')) ? ['word'] : [])],
		visits.length === 0
			? t.true
			: block(switched('kind', alike(visits).map(([labels, parts]) => [labels, ret(and(parts.map(([storageKey, shown]) => call(id(typeof shown === 'number' ? 'word' : 'slot'), str(storageKey), dot(id('stored'), storageKey), typeof shown === 'number' ? num(shown) : id(shown))))!)]), num, t.true))
	);
	const placed = input.querySlots.flatMap(([kindId, slots]) => {
		const parts = slots.flatMap((held): PlaceVisit[] => {
			const { slot, place } = held;
			if (place === undefined) return [];
			const shown = shownAt(held);
			if ('run' in place) {
				if (typeof shown !== 'string') throw new Error(`utils: slot ${held.accessor} holds a keyword, and its record holds a value there`);
				return [{ visitor: place.run ? 'list' : 'cell', at: [slot, place.word], shown }];
			}
			const at = [slot, place.word, ...('bit' in place ? [place.bit] : [])];
			return [{ visitor: 'bit' in place ? 'flag' : 'count', at, ...(shown === undefined ? {} : { shown }) }];
		});
		return parts.length === 0 ? [] : [[kindId, parts] as const];
	});
	const visitorsUsed = PLACE_VISITORS.map((visitor) => placed.some(([, parts]) => parts.some((part) => part.visitor === visitor)));
	const visitPlaces = lambda(
		placed.length === 0 ? [] : ['kind', ...PLACE_VISITORS.slice(0, visitorsUsed.lastIndexOf(true) + 1).map((visitor, i) => (visitorsUsed[i] ? visitor : `_${visitor}`))],
		placed.length === 0
			? t.true
			: block(switched('kind', alike(placed).map(([labels, parts]) => [labels, ret(and(parts.map(({ visitor, at, shown }) => call(id(visitor), ...at.map(num), ...(shown === undefined ? [] : [typeof shown === 'number' ? num(shown) : id(shown)]))))!)]), num, t.true))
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
		['layout', setOf(kinds.NumberKeyword, numbers(trivia.layout))],
		['innerRegions', innerRegions],
		['namedUnits', setOf(kinds.NumberKeyword, numbers(trivia.namedUnits))],
		...whitespace
	]);
	const root = t.program({
		statements: [
			typeImported('@semmetree/types', ...['AnyUntypedNode', ...(paths.named.length === 0 ? [] : ['QuerySlotPath']), 'QuerySlotPaths', 'QuerySlotKinds', 'QuerySlots', 'StructureTable', 'TriviaFacts', 'VisitPlaces', 'VisitStored'].map(specifier)).$trivia.leading(header()),
			imported('@semmetree/common/utils', specifier('bindRuntime')),
			imported('./types.js', specifier('KIND_NAMES'), typeSpecifier(input.typeMap)),
			imported('./consts.js', specifier('INNER_SITES')),
			typeImported('./kinds.js', specifier('TSKindId')),
			exported('triviaFacts', freeze(t.satisfiesExpression({ expression: facts, type: typeRef('TriviaFacts', 'TSKindId') }))),
			exported('querySlots', tableOf(input.querySlots.map(([kindId, slots]) => [kindId, t.array(...slots.map(slotEntry))] as const)), 'QuerySlots'),
			...paths.named.map(({ name, fact }) => declared(name, jsonOf(fact), 'QuerySlotPath')),
			exported('querySlotPaths', paths.answer, 'QuerySlotPaths'),
			...held.named.map(({ name, fact }) => declared(name, numbers(fact), typeNodeOf(t, kinds, readonlyType(arrayType(predefinedType('number')))) as never)),
			exported('querySlotKinds', held.answer, 'QuerySlotKinds'),
			...(visits.some(([, parts]) => parts.some(([, shown]) => shown === 'NO_WORDS')) || placed.some(([, parts]) => parts.some(({ shown }) => shown === 'NO_WORDS')) ? [declared('NO_WORDS', numbers([]), typeNodeOf(t, kinds, readonlyType(arrayType(predefinedType('number')))) as never)] : []),
			...[...wordLists.values()].map(({ name, named }) => declared(name, numbers(named), typeNodeOf(t, kinds, readonlyType(arrayType(predefinedType('number')))) as never)),
			exported('visitStored', visitStored, 'VisitStored'),
			exported('visitPlaces', visitPlaces, 'VisitPlaces'),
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
