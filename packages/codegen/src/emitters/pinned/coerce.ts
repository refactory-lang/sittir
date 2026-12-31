import { NUMBER_FUNCTION } from '../inputs/coerce.ts';
import type { CoerceEmitInput, CoerceHelper, CoercerCall, ItemFunctionInput, LeadFunctionInput, LexedFunctionInput, LexedSlot, ListTestInput, NumberFunctionInput, PatternConstant, PatternText, ScalarResult, SlotFunctionInput, StoredSlot, TaggedCall, TaggedFunctionInput, TaggedResult, TextResult } from '../inputs/coerce.ts';
import type { KindRefInput } from '../inputs/guards.ts';
import type { TypesItem } from '../inputs/types.ts';
import { codeKit, pinnedGapsOf, regexOf, type B, type Built, type Consequence, type Expression, type Statement, type TypeNode } from './code.ts';
import type { PinnedKinds, PinnedRead } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { emitItems } from './types.ts';

type SlotItem = Exclude<CoerceEmitInput['items'][number], TypesItem>;
type Parameter = readonly [name: string, type: TypeNode, optional?: true];

const BUILDERS = 'F';

export function emitCoerce(builders: B, input: CoerceEmitInput, pin: string, kinds: PinnedKinds, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, num, binary, and, paren, typeIs, ternary, ret, block, when, constant, union, raise, imported, specifier, typeRef, lambda, objectOf } = codeKit(t, kinds);
	const v = id('v');
	const where = id('where');
	const stringType: TypeNode = kinds.StringKeyword as never;
	const unknownType: TypeNode = kinds.UnknownKeyword as never;
	const anyType: TypeNode = kinds.AnyKeyword as never;
	const as = (value: Expression, type: TypeNode): Expression => t.asExpression({ expression: value as never, type: type as never });
	const never = (value: Expression): Expression => as(value, kinds.NeverKeyword as never);
	const isDefined = (value: Expression) => binary(value as never, '!==', id('undefined'));
	const text = (...parts: readonly (string | Expression)[]) => t.templateString(...(parts.map((part) => (typeof part === 'string' ? t.templateChars(part) : t.templateSubstitution(part as never))) as never[]));
	const parametersOf = (parameters: readonly Parameter[]) => {
		const [first, ...rest] = parameters.map(([parameter, type, optional]) => {
			const annotated = { name: parameter, type: t.typeAnnotation(type) };
			return optional ? t.optionalParameter(annotated) : t.requiredParameter(annotated);
		});
		return t.formalParameters(t.formalParametersElements(first!, ...rest));
	};
	const declared = (name: string, parameters: readonly Parameter[], returns: TypeNode | Built<B['typePredicateAnnotation']>, ...statements: Statement[]) =>
		t.functionDeclaration({ name, parameters: parametersOf(parameters), returnType: typeof returns === 'object' && returns.$type === kinds.TypePredicateAnnotation ? returns : t.typeAnnotation(returns as TypeNode), body: block(...statements) });
	const filled = ({ owner, key, many }: StoredSlot): TypeNode => {
		const stored = typeRef('NonNullable', t.lookupType({ objectType: t.qualifiedIdentifier({ qualifier: 'T', name: owner }), indexType: t.literalType(str(key)) }) as never);
		return typeRef('Admit', (many ? t.lookupType({ objectType: stored as never, indexType: kinds.NumberKeyword as never }) : stored) as never) as TypeNode;
	};
	const filling = (name: string, fills: StoredSlot | undefined, parameters: readonly Parameter[], ...statements: Statement[]) => [
		...(fills === undefined ? [] : [t.functionSignature({ name, parameters: parametersOf(parameters), returnType: t.typeAnnotation(filled(fills)), terminator: ';' })]),
		declared(name, parameters, anyType, ...statements)
	];
	const holds = (key: string): Expression => t.binaryExpression.in({ left: str(key), right: v });
	const refOf = (ref: KindRefInput): Expression => ('id' in ref ? num(ref.id) : dot(id('TSKindId'), ref.member));
	const builder = (name: string) => dot(id(BUILDERS), name);
	const chosen = (value: Expression, cases: readonly (readonly [labels: readonly Expression[], statements: readonly Statement[]])[], otherwise?: readonly Statement[]) => {
		const arms = cases.flatMap(([labels, statements]) => labels.map((label, i) => t.switchCase({ labels: label as never, statements: (i === labels.length - 1 ? statements : []) as never })));
		const last = otherwise === undefined ? [] : [t.switchDefault({ statements: otherwise as never })];
		return t.switchStatement({ value: paren(value), body: t.switchBody(...([...arms, ...last] as never[])) });
	};
	const placedBy = (place: string | undefined, value: Expression): Expression => (place === undefined ? value : call(builder(place), value as never));
	const coerced = ({ coercer, key }: CoercerCall, value: Expression): Expression => call(id(coercer), never(key === undefined ? value : (t.object(t.pair({ key, value: value as never })) as never)) as never);
	const wordsOf = (index: number): string => input.words[index]!.name;

	const textResult = (becomes: TextResult): Expression => {
		switch (becomes.result) {
			case 'id':
				return refOf(becomes.member);
			case 'built': {
				const given = becomes.words === undefined ? v : call(id('_word' satisfies CoerceHelper), v, id(wordsOf(becomes.words)), where);
				const argument = becomes.argument === 'text' ? [never(given)] : becomes.argument === 'none' ? [] : [refOf(becomes.argument.member)];
				return call(builder(becomes.builder), ...(argument as never[]));
			}
			case 'coerced':
				return coerced(becomes.call, v);
			case 'given':
				return v;
			case 'refused':
				throw new Error('a refused text is no value');
		}
	};
	const scalar = (becomes: ScalarResult, place: string | undefined, booleans: readonly [KindRefInput, KindRefInput] | undefined): Expression | undefined => {
		if (typeof becomes === 'object') return coerced(becomes, v);
		switch (becomes) {
			case 'literal':
				return placedBy(place, call(id(NUMBER_FUNCTION), v, where));
			case 'kindId':
				return placedBy(place, ternary(v, refOf(booleans![0]), refOf(booleans![1])));
			case 'given':
				return v;
			case 'refused':
				return undefined;
		}
	};
	const taggedCall = ({ name, namesSlot }: TaggedCall): Expression => call(id(name), v, ...(namesSlot ? [where] : []));
	const taggedResult = (becomes: TaggedResult, given: Expression): Expression => {
		const spelled = () => call(id('_text' satisfies CoerceHelper), v, where);
		switch (becomes.result) {
			case 'coerced':
				return becomes.renames === undefined ? coerced(becomes, given) : coerced({ coercer: becomes.renames }, coerced(becomes, given));
			case 'text': {
				const checked = becomes.words === undefined ? spelled() : call(id('_word' satisfies CoerceHelper), spelled(), id(wordsOf(becomes.words)), where);
				return call(builder(becomes.builder), never(checked) as never);
			}
			case 'constant':
				return call(id('_constant' satisfies CoerceHelper), v, str(becomes.text), refOf(becomes.member) as never, where);
			case 'textOrConfig': {
				const built = 'lexed' in becomes.text ? binary(call(id(becomes.text.lexed), spelled()), '??', call(id('_refuse' satisfies CoerceHelper), v, where, str('the text of its kind'))) : coerced(becomes.text, spelled());
				return ternary(holds('text'), built, coerced(becomes, given));
			}
		}
	};

	const lexedRuns = (patterns: SlotFunctionInput['patterns']): readonly (Extract<PatternText, { readonly becomes: unknown }> | { readonly lexed: readonly string[] })[] => {
		const runs: (Extract<PatternText, { readonly becomes: unknown }> | { readonly lexed: string[] })[] = [];
		for (const pattern of patterns) {
			const last = runs.at(-1);
			if ('becomes' in pattern) runs.push(pattern);
			else if (last !== undefined && 'lexed' in last) last.lexed.push(pattern.lexed);
			else runs.push({ lexed: [pattern.lexed] });
		}
		return runs;
	};
	const slotFunction = (item: SlotFunctionInput) => {
		const { place } = item;
		const leave = t.breakStatement();
		const orLeave = (value: Expression | undefined): Statement => (value === undefined ? leave : ret(value)) as Statement;
		const ids = item.ids.length === 0 ? [] : [chosen(v, [[item.ids.map(refOf), [ret(placedBy(item.idsPlaced ? place : undefined, v))]]])];
		const memberCall = (helper: CoerceHelper, spelling: string, member: KindRefInput) => call(id(helper), where, str(spelling), str('member' in member ? member.member : String(member.id)));
		const refuse = call(id('_refuse' satisfies CoerceHelper), v, where, str(item.takes));
		const refusedTexts = item.fixed.flatMap(({ text: spelling, becomes }) => (becomes?.result === 'refused' && becomes.member === undefined ? [str(spelling)] : []));
		const fixed = [
			...item.fixed.flatMap(({ text: spelling, becomes, refusedVerifying }) => {
				if (becomes?.result === 'refused' && becomes.member === undefined) return [];
				const built = orLeave(becomes === undefined ? undefined : becomes.result === 'refused' ? memberCall('_member', spelling, becomes.member!) : textResult(becomes));
				return [[[str(spelling)], [...(refusedVerifying === undefined ? [] : [t.expressionStatement(memberCall('_memberVerified', spelling, refusedVerifying))]), built]] as const];
			}),
			...(refusedTexts.length === 0 ? [] : [[refusedTexts, [ret(refuse)]] as const])
		];
		const patterns = lexedRuns(item.patterns).flatMap((run, index): Statement[] => {
			if ('becomes' in run) {
				const tested = 'constant' in run.pattern ? call(dot(builder(run.pattern.constant), 'test'), v) : isDefined(call(id(run.pattern.lexed), v));
				return [when(tested, orLeave(run.becomes.result === 'refused' ? undefined : textResult(run.becomes)) as Consequence)];
			}
			const name = `lexed${index}`;
			const [first, ...rest] = run.lexed.map((lexed): Expression => call(id(lexed), v));
			return [constant(name, rest.reduce((left, right) => binary(left as never, '??', right as never), first!)), when(isDefined(id(name)), ret(id(name)))];
		});
		const isArray = call(dot(id('Array'), 'isArray'), v);
		const renames = item.renames === undefined ? [] : [when(binary(dot(v, '$type'), '===', refOf(item.renames.member) as never), ret(placedBy(place, coerced({ coercer: item.renames.coercer }, v))))];
		const own =
			item.lone === undefined
				? [ret(placedBy(place, v))]
				: [
						constant('placed', placedBy(place, v)),
						ret(ternary(and([binary(id('placed'), '===', v), binary(dot(v, '$type'), '!==', refOf(item.lone.member) as never)])!, coerced({ coercer: item.lone.coercer }, v), id('placed')))
					];
		const asItems = item.list === undefined ? [] : [when(item.list.takes === undefined ? isArray : binary(isArray, '&&', t.unaryExpression({ operator: '!', argument: call(id(item.list.takes), dot(v, '$type')) })), ret(call(id(item.name), t.array(t.spreadElement(v)), where)))];
		const takesObject = item.emptyIsAbsent || item.list !== undefined || item.tagged !== undefined || item.config !== undefined;
		const inputs: { readonly label: string; readonly same: unknown; readonly statements: () => readonly Statement[] }[] = [
			{ label: 'number', same: item.ids.length === 0 ? item.number : [item.ids, item.number], statements: () => [...ids, orLeave(scalar(item.number, place, undefined))] },
			{ label: 'bigint', same: item.bigint, statements: () => [orLeave(scalar(item.bigint, place, undefined))] },
			{ label: 'boolean', same: item.boolean, statements: () => [orLeave(scalar(item.boolean, place, item.booleans))] },
			{
				label: 'string',
				same: fixed.length + patterns.length === 0 && item.text.result === 'coerced' ? item.text.call : [item.fixed, item.patterns, item.text],
				statements: () => [...(fixed.length === 0 ? [] : [chosen(v, fixed)]), ...patterns, orLeave(item.text.result === 'refused' ? undefined : textResult(item.text))]
			},
			{
				label: 'object',
				same: undefined,
				statements: () => [
					...(item.emptyIsAbsent ? [when(binary(isArray, '&&', binary(dot(v, 'length'), '===', num(0))), ret(id('undefined')))] : []),
					when(isArray, orLeave(item.list === undefined ? undefined : call(id(item.list.coercer), never(item.list.unwraps ? call(id('_only' satisfies CoerceHelper), v) : v) as never)) as Consequence),
					...(item.tagged === undefined
						? []
						: [when(holds('$type'), block(constant('tagged', taggedCall(item.tagged)), when(isDefined(id('tagged')), ret(placedBy(place, id('tagged')))), ...(item.config === undefined ? [] : [orLeave(undefined)])) as Consequence)]),
					orLeave(item.config === undefined ? undefined : taggedResult(item.config, v))
				]
			}
		];
		const taken = inputs.filter(({ label, same }) => (label === 'object' ? takesObject : same !== 'refused' && (label !== 'string' || fixed.length + patterns.length > 0 || item.text.result !== 'refused')));
		const cases = [...Map.groupBy(taken, ({ label, same }) => (label === 'object' ? label : JSON.stringify(same))).values()].map((group) => [group.map(({ label }) => str(label)), group[0]!.statements()] as const);
		return filling(
			item.name,
			item.fills,
			[['v', unknownType], ['where', stringType]],
			when(binary(binary(v, '===', id('undefined')), '||', binary(v, '===', t.null)), ret(item.absent === 'given' ? v : id('undefined'))),
			...(item.nodes ? [when(call(id('isNodeValue'), v), asItems.length + renames.length + own.length === 1 ? (own[0] as Consequence) : (block(...asItems, ...renames, ...own) as Consequence))] : []),
			...(cases.length === 0 ? [] : [chosen(t.unaryExpression({ operator: 'typeof', argument: v }), cases)]),
			ret(refuse)
		);
	};

	const listTest = ({ name, lists }: ListTestInput) => declared(name, [['kind', unknownType]], kinds.BooleanKeyword as never, chosen(id('kind'), [[lists.map(refOf), [ret(t.true)]]]), ret(t.false));

	const tagType = t.objectType({ opening: '{', members: [t.propertySignature({ readonly: true, name: '$type', optional: true, type: t.typeAnnotation(unknownType) }), t.propertySignature({ readonly: true, name: 'text', optional: true, type: t.typeAnnotation(unknownType) })], closing: '}' } as never) as TypeNode;
	const taggedFunction = (item: TaggedFunctionInput) => {
		return declared(item.name, [['v', tagType], ...(item.namesSlot ? [['where', stringType] as const] : [])], anyType, chosen(dot(v, '$type'), item.cases.map(({ member, becomes }) => [[refOf(member)], [ret(taggedResult(becomes, v))]] as const), item.rest === undefined ? undefined : [ret(taggedCall(item.rest))]));
	};

	const patternConstant = (pattern: PatternConstant) => constant(pattern.name, regexOf(t, pattern) as Expression);
	const lexedFunction = (item: LexedFunctionInput) => {
		const { pattern } = item;
		const groups = id('groups');
		const valueOf = ({ group, flag }: LexedSlot): Expression => (flag ? ternary(binary(dot(groups, group), '===', id('undefined')), id('undefined'), t.true) : dot(groups, group));
		const config = (slots: readonly LexedSlot[]) => {
			const [first, ...rest] = slots.map((slot) => t.pair({ key: slot.property, value: valueOf(slot) as never }));
			return first === undefined ? t.object() : t.object(first, ...rest);
		};
		const given = item.direct ? valueOf(item.slots[0]!) : (config(item.slots) as Expression);
		const optioned = item.options.length > 0;
		const options = () => {
			const [first, ...rest] = item.options.map((slot) => t.pair({ key: slot.property, value: valueOf(slot) as never }));
			return t.object(first!, ...rest, t.spreadElement(id('options')));
		};
		const args = [never(given), ...(optioned ? [never(options() as Expression)] : [])];
		return [
			...('constant' in pattern ? [] : [patternConstant(pattern)]),
			declared(
				item.name,
				[['text', stringType], ...(optioned ? [['options', kinds.ObjectKeyword as never, true] as const] : [])],
				anyType,
				constant('groups', t.memberExpression({ object: call(dot('constant' in pattern ? builder(pattern.constant) : id(pattern.name), 'exec'), id('text')), operator: '?.', property: 'groups' }) as Expression),
				ret(ternary(binary(groups, '===', id('undefined')), id('undefined'), call(builder(item.builder), ...(args as never[]))))
			)
		];
	};

	const leadFunction = (item: LeadFunctionInput) => {
		const given = id('text');
		return [
			...item.leads.map(({ pattern }) => patternConstant(pattern)),
			declared(item.name, [['text', stringType]], stringType, ...item.leads.map(({ pattern, builder: named }) => when(call(dot(id(pattern.name), 'test'), given), ret(call(id('_led' satisfies CoerceHelper), given, str(named))))), ret(given))
		];
	};

	const numberType = union([kinds.NumberKeyword as never, 'bigint']);
	const numberFunction = (item: NumberFunctionInput) => {
		const spelled = id('text');
		const checked = (integer: boolean, signed: boolean) => call(id('numberRefusal'), v, integer ? t.true : t.false, signed ? t.true : t.false);
		const refusal = (integer: boolean, signed: boolean): Statement[] => [constant('refused', checked(integer, signed)), when(isDefined(id('refused')), t.throwStatement(t.newExpression({ callee: 'RangeError', arguments: t.arguments(id('refused')) })))];
		const literals = item.literals.map(({ build, integer, signed }, i): Statement[] => {
			if ('lexed' in build) {
				const name = `literal${i}`;
				return [constant(name, call(id(build.lexed), spelled)), when(isDefined(id(name)), block(...refusal(integer, signed), ret(id(name))) as Consequence)];
			}
			return [when(call(dot(builder(build.pattern), 'test'), spelled), block(...refusal(integer, signed), ret(call(builder(build.builder), never(spelled) as never))) as Consequence)];
		});
		const { zero } = item;
		const ofZero = zero === undefined ? [] : [when(binary(spelled, '===', str('0')), block(...refusal(true, false), ret('member' in zero ? refOf(zero.member) : call(builder(zero.builder), never(spelled) as never))) as Consequence)];
		return declared(NUMBER_FUNCTION, [['v', numberType], ['where', stringType]], anyType, constant('text', call(id('String'), v)), ...ofZero, ...literals.flat(), ...refusal(false, false), ret(call(id('_refuse' satisfies CoerceHelper), v, where, str('a number the language can write'))));
	};

	const itemFunction = (item: ItemFunctionInput) => {
		const own = binary(dot(v, '$type'), '===', refOf(item.wrapper) as never);
		const untagged: Expression = item.key === undefined ? t.true : holds(item.key);
		const wrapped = ret(coerced({ coercer: item.coercer }, v));
		const refuse = ret(call(id('_refuse' satisfies CoerceHelper), v, where, str(`a $type tag, or a config with the key ${item.key}`)));
		return filling(
			item.name,
			item.fills,
			[['v', unknownType], ['where', stringType]],
			when(call(id('isNodeOfKind'), v, refOf(item.wrapper) as never), ret(v)),
			when(
				call(id('_isConfig' satisfies CoerceHelper), v),
				block(when(ternary(holds('$type'), own, untagged), wrapped), ...(item.key === undefined ? [] : [when(t.unaryExpression({ operator: '!', argument: paren(holds('$type')) }), refuse)])) as Consequence
			),
			ret(item.slot === undefined ? v : call(id(item.slot), v, where))
		);
	};

	const recordType = typeRef('Record', stringType, unknownType);
	const config = id('input');
	const own = id('own');
	const tag = dot(config, '$type');
	const orRefused = (name: CoerceHelper, isOwn: Expression) =>
		declared(name, [['input', unknownType], ['key', stringType], ['own', unknownType]], t.typePredicateAnnotation(t.typePredicate({ parameter: 'input', type: recordType })), ret(binary(call(id('_isConfig' satisfies CoerceHelper), config), '&&', paren(binary(call(id('isWrapperConfig'), as(config, unknownType) as never, id('key'), own), '||', paren(binary(isOwn as never, '&&', call(id('_refuseUndeclaredKey' satisfies CoerceHelper), config, id('key'), own))))))));
	const helpers: { readonly [N in CoerceHelper]: () => unknown } = {
		_led: () => declared('_led', [['text', stringType], ['builder', stringType]], kinds.NeverKeyword as never, raise(text(call(dot(id('JSON'), 'stringify'), id('text')), ' starts the way ', id('builder'), ' does, so it would not read back as this arm; build it with ', id('builder')))),
		_refuse: () => declared('_refuse', [['v', unknownType], ['where', stringType], ['takes', stringType]], kinds.NeverKeyword as never, raise(text(where, ': takes ', id('takes'), ', not ', ternary(typeIs(v, 'string'), call(dot(id('JSON'), 'stringify'), v), call(id('describeValue'), v))))),

		_member: () => declared('_member', [['where', stringType], ['text', stringType], ['member', stringType]], kinds.NeverKeyword as never, raise(text(where, ": '", id('text'), "' is an enum member, given by its kind id: kinds.", id('member')))),
		_memberVerified: () => declared('_memberVerified', [['where', stringType], ['text', stringType], ['member', stringType]], kinds.VoidKeyword as never, when(isDefined(t.memberExpression({ object: call(id('currentHandle')), operator: '?.', property: 'admit' })), t.expressionStatement(call(id('_member'), where, id('text'), id('member'))))),
		_word: () => {
			const refusing = t.functionType({ parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'text', type: t.typeAnnotation(stringType) }))), returnType: union([stringType, t.literalType(t.undefined)]) } as never) as TypeNode;
			return declared('_word', [['text', stringType], ['refused', refusing], ['where', stringType]], stringType, constant('reason', call(id('refused'), id('text'))), when(isDefined(id('reason')), raise(text(where, ": '", id('text'), "' ", id('reason')))), ret(id('text')));
		},
		_text: () => declared('_text', [['v', tagType], ['where', stringType]], stringType, when(typeIs(dot(v, 'text'), 'string'), ret(dot(v, 'text'))), raise(text(where, ': ', call(id('describeValue'), v), ' takes its text: { $type: <kind id>, text: "..." }'))),
		_constant: () => declared('_constant', [['v', tagType], ['text', stringType], ['id', kinds.NumberKeyword as never], ['where', stringType]], kinds.NumberKeyword as never, when(binary(dot(v, 'text'), '===', id('text')), ret(id('id'))), raise(text(where, ': ', call(id('describeValue'), v), ' takes its text, ', id('text')))),
		_only: () => declared('_only', [['items', t.readonlyType(t.arrayType(unknownType as never)) as TypeNode]], unknownType, ret(ternary(binary(binary(dot(id('items'), 'length'), '===', num(1)), '&&', call(id('isNodeValue'), t.subscriptExpression({ object: id('items'), index: num(0) }))), t.subscriptExpression({ object: id('items'), index: num(0) }), id('items')))),
		_each: () => {
			const itemType = (returnType: TypeNode) => t.functionType({ parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'item', type: t.typeAnnotation(unknownType) }), t.requiredParameter({ name: 'where', type: t.typeAnnotation(stringType) }))), returnType } as never) as TypeNode;
			const takesList = t.functionType({ parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'kind', type: t.typeAnnotation(unknownType) }))), returnType: kinds.BooleanKeyword } as never) as TypeNode;
			const parameters = (returnType: TypeNode): readonly Parameter[] => [['v', unknownType], ['one', itemType(returnType)], ['where', stringType], ['takesList', takesList, true]];
			const mapped = call(dot(id('items'), 'map'), t.arrowFunction.callSignature({ parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'item' }))), body: call(id('one'), id('item'), where) }));
			const whole = and([isDefined(id('takesList')), call(id('isNodeValue'), v), call(id('takesList'), dot(v, '$type'))])!;
			return [
				t.functionSignature({ name: '_each', typeParameters: t.typeParameters(t.typeParameter({ name: 'Item' })), parameters: parametersOf(parameters('Item')), returnType: t.typeAnnotation(t.readonlyType(t.arrayType('Item'))), terminator: ';' }),
				declared('_each', parameters(anyType), anyType, when(binary(binary(v, '===', id('undefined')), '||', binary(v, '===', t.null)), ret(t.array())), constant('items', ternary(binary(call(dot(id('Array'), 'isArray'), v), '&&', t.unaryExpression({ operator: '!', argument: paren(whole) })), v, t.array(v))), ret(mapped))
			];
		},
		_hasItems: () => declared('_hasItems', [['v', unknownType]], kinds.BooleanKeyword as never, ret(and([call(dot(id('Array'), 'isArray'), v), binary(dot(v, 'length'), '>', num(0)), t.unaryExpression({ operator: '!', argument: call(id('isNodeValue'), v) })])!)),
		_isConfig: () => declared('_isConfig', [['v', unknownType]], t.typePredicateAnnotation(t.typePredicate({ parameter: 'v', type: recordType })), ret(and([typeIs(v, 'object'), binary(v, '!==', t.null), t.unaryExpression({ operator: '!', argument: call(dot(id('Array'), 'isArray'), v) }), t.unaryExpression({ operator: '!', argument: call(id('isNodeValue'), v) })])!)),
		_refuseUndeclaredKey: () => declared('_refuseUndeclaredKey', [['config', recordType], ['key', stringType], ['own', unknownType]], kinds.NeverKeyword as never, t.throwStatement(call(id('configFieldOr'), objectOf([t.spreadElement(id('config')), t.pair({ key: '$type', value: own as never })]) as never, id('key'), lambda([], id('undefined')) as never, own) as never)),
		_isWrapperConfigOrRefuse: () => orRefused('_isWrapperConfigOrRefuse', binary(tag, '===', own)),
		_isOwnConfigOrRefuse: () => orRefused('_isOwnConfigOrRefuse', paren(binary(t.unaryExpression({ operator: '!', argument: paren(t.binaryExpression.in({ left: str('$type'), right: config })) as never }), '||', binary(tag, '===', own))))
	};

	const statementsOf = (item: SlotItem): readonly unknown[] => {
		switch (item.kind) {
			case 'slotFunction':
				return item.exported ? slotFunction(item).map((content) => t.exportStatementDefaultDeclaration({ content: content as never })) : slotFunction(item);
			case 'listTest':
				return [listTest(item)];
			case 'taggedFunction':
				return [taggedFunction(item)];
			case 'lexedFunction':
				return lexedFunction(item);
			case 'spellingPattern':
				return [patternConstant(item.pattern)];
			case 'leadFunction':
				return leadFunction(item);
			case 'numberFunction':
				return [numberFunction(item)];
			case 'itemFunction':
				return itemFunction(item);
			case 'coerceHelper':
				return [helpers[item.name]()].flat();
			case 'refusedWordsImport': {
				const names = input.words.map(({ name }) => specifier(name));
				return names.length === 0 ? [] : [imported('../refused-words.js', ...names)];
			}
		}
	};
	return emitItems(builders, input.items, pin, kinds, read, statementsOf);
}
