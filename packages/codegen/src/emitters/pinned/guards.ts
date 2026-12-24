import type {
	DiscriminantInput,
	GuardConstInput,
	GuardEntryInput,
	GuardMemberTypeInput,
	GuardValueInput,
	IsEmitInput,
	KindRefInput,
	MemberRowInput,
	PredicateInput
} from '../inputs/guards.ts';
import { codeKit, pinnedGapsOf, type Annotated, type B, type Built, type Expression, type Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

type AsType = Extract<Parameters<B['asExpression']>[0], { readonly expression: unknown }>['type'];

export function emitIs(builders: B, input: IsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const kit = codeKit(t, kinds);
	const { id, dot, call, str, num, block, ret, header, specifier, typeSpecifier, imported, values, types, typeRef, union, shaped, binary, paren, constant, freeze, when, objectOf: objectLiteral } = kit;

	const refExpr = (ref: KindRefInput) => ('id' in ref ? num(ref.id) : dot(id('TSKindId'), ref.member));
	const refType = (ref: KindRefInput) => ('id' in ref ? t.literalType(num(ref.id)) : t.qualifiedIdentifier({ qualifier: 'TSKindId', name: ref.member }));
	const unionOf = (refs: readonly KindRefInput[]) => union(refs.map(refType));
	const typeOfDiscriminant = (discriminant: DiscriminantInput) => {
		if (discriminant.form === 'number') return 'number';
		if (discriminant.form === 'kinds') return unionOf(discriminant.refs);
		return t.lookupType({ objectType: 'KindMembers', indexType: refType(discriminant.key) });
	};
	const tagged = shaped('$type', 'number');
	const subject = t.typeParameters(t.typeParameter({ name: 'T', constraint: t.constraint.extends(union([tagged, 'number'])) }));
	const tagOf = (type: Parameters<typeof shaped>[1]) => shaped('$type', type);
	const predicateParts = (predicate: PredicateInput) => {
		if (predicate.form === 'seated') {
			const seated = t.typeParameters(t.typeParameter({ name: 'T', constraint: t.constraint.extends(tagged) }));
			return { typeParameters: seated, narrowed: t.andTypeExpression('T', tagOf(unionOf(predicate.refs))) };
		}
		const discriminant = typeOfDiscriminant(predicate.discriminant);
		if (predicate.form === 'narrow') return { typeParameters: subject, narrowed: typeRef('NarrowTo', 'T', discriminant) };
		return { typeParameters: subject, narrowed: t.andTypeExpression(typeRef('Extract', 'T', tagged), tagOf(discriminant)) };
	};
	const signature = (predicate: PredicateInput) => {
		const { typeParameters, narrowed } = predicateParts(predicate);
		return {
			typeParameters,
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'v', type: t.typeAnnotation('T') }))),
			returnType: t.typePredicateAnnotation(t.typePredicate({ parameter: 'v', type: narrowed }))
		};
	};
	const memberKey = (name: string) => (/^\d+$/.test(name) ? num(Number(name)) : name === 'constructor' ? str(name) : name);
	const memberTypeOf = (member: GuardMemberTypeInput): Built<B['propertySignature']> | Built<B['methodSignaturePlain']> | Built<B['callSignature']> => {
		if (member.form === 'method') return t.methodSignaturePlain({ name: memberKey(member.name), ...signature(member.predicate) });
		if (member.form === 'nested') return t.propertySignature({ name: member.name, type: t.typeAnnotation(t.lookupType({ objectType: 'IsGuards', indexType: t.literalType(str(member.guardKey)) })) });
		return t.propertySignature({ readonly: true, name: member.name, type: t.typeAnnotation(objectOf(member.predicate, member.members)) });
	};
	const objectOf = (predicate: PredicateInput, members: readonly GuardMemberTypeInput[]) =>
		t.objectType({ opening: '{', members: [t.callSignature(signature(predicate)), ...members.map(memberTypeOf)], closing: '}' });
	const entryOf = (entry: GuardEntryInput) =>
		entry.form === 'method'
			? t.methodSignaturePlain({ name: memberKey(entry.key), ...signature(entry.predicate) })
			: t.propertySignature({ readonly: true, name: entry.key, type: t.typeAnnotation(objectOf(entry.predicate, entry.members)) });
	const kindMethod = t.methodSignaturePlain({
		name: 'kind',
		typeParameters: t.typeParameters(t.typeParameter({ name: 'K', constraint: t.constraint.extends(t.indexTypeQuery('NamespaceMap')) })),
		parameters: t.formalParameters(
			t.formalParametersElements(t.requiredParameter({ name: 'v', type: t.typeAnnotation(tagged) }), t.requiredParameter({ name: 'kind', type: t.typeAnnotation('K') }))
		),
		returnType: t.typePredicateAnnotation(t.typePredicate({ parameter: 'v', type: tagged }))
	});
	const rowOf = (row: MemberRowInput) => t.propertySignature({ name: t.computedPropertyName(refExpr(row.key)), type: t.typeAnnotation(unionOf(row.members)) });
	const interfaceOf = (name: string, members: readonly (Built<B['propertySignature']> | Built<B['methodSignaturePlain']> | Built<B['callSignature']>)[]) => {
		return t.exportStatementDefaultDeclaration({ content: t.interfaceDeclaration({ name, body: t.interfaceBody.curly({ members }) }) });
	};
	const entries = [...input.structural.map(entryOf), kindMethod, ...input.others.map(entryOf)];
	const exported = (content: Built<B['functionDeclaration']> | Built<B['lexicalDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const parameter = (name: string, type: Parameters<B['typeAnnotation']>[0]) => t.requiredParameter({ name, type: t.typeAnnotation(type) });
	const parameters = (...list: (Built<B['requiredParameter']> | Built<B['optionalParameter']>)[]) => {
		const [first, ...rest] = list;
		return first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...rest));
	};
	const fn = (name: string, params: Built<B['formalParameters']>, returns: Annotated, statements: readonly Statement[], typeParameters?: Built<B['typeParameters']>) =>
		t.functionDeclaration({ name, ...(typeParameters === undefined ? {} : { typeParameters }), parameters: params, returnType: t.typeAnnotation(returns), body: block(...statements) });
	const newSet = (...items: Expression[]) => t.newExpression({ callee: 'Set', typeArguments: t.typeArguments(kinds.NumberKeyword), arguments: t.arguments(t.array(...items)) });
	const setOfIds = (ids: readonly number[]) => newSet(...ids.map(num));
	const readonlyNumbers = typeRef('ReadonlySet', 'number');
	const mapOfNumbers = (rows?: readonly (readonly [Expression, Expression])[]) =>
		t.newExpression({
			callee: 'Map',
			typeArguments: t.typeArguments(kinds.NumberKeyword, readonlyNumbers),
			arguments: rows === undefined ? t.arguments() : t.arguments(t.array(...rows.map(([key, value]) => t.array(key, value))))
		});
	const valueOf = (value: GuardValueInput): Expression => {
		switch (value.form) {
			case 'name':
				return id(value.name);
			case 'kind':
				return call(id(`_${value.test}`), refExpr(value.ref));
			case 'id':
				return call(id('_mg'), num(value.id));
			case 'set':
				return call(id('_sg'), id(value.set));
			case 'empty':
				return call(id('_sg'), t.newExpression({ callee: 'Set', typeArguments: t.typeArguments(kinds.NumberKeyword), arguments: t.arguments() }));
			case 'tree':
				return call(id('_vg'), valueOf(value.base), objectLiteral(value.members.map(({ name, value: member }) => t.pair({ key: key(name), value: valueOf(member) }))));
			case 'seat':
				return call(
					id('_at'),
					id(value.host),
					str(value.seat),
					valueOf(value.child),
					...(value.stored === undefined ? (value.hoisted ? [t.true] : []) : [value.hoisted ? t.true : t.false, str(value.stored)])
				);
		}
	};
	const key = (name: string) => (/^\d+$/.test(name) ? num(Number(name)) : kit.key(name));
	const declared = (list: readonly GuardConstInput[]) => list.map(({ name, value }) => constant(name, valueOf(value)));
	const tableOf = (list: readonly { readonly key: string; readonly value: GuardValueInput }[]) => list.map((entry) => t.pair({ key: key(entry.key), value: valueOf(entry.value) }));
	const unknown = kinds.UnknownKeyword;
	const boolean = kinds.BooleanKeyword;
	const asUnknown = (value: Expression, type: AsType) =>
		t.asExpression({ expression: t.asExpression({ expression: value, type: unknown }), type });
	const predicateType = t.functionType({ parameters: parameters(parameter('v', unknown)), returnType: boolean });
	const checker = (expression: Expression) => t.arrowFunction.callSignature({ parameters: parameters(parameter('v', unknown)), returnType: t.typeAnnotation(boolean), body: expression });
	const notNumber = binary(t.unaryExpression({ operator: 'typeof', argument: id('v') }), '!==', str('number'));
	const testing = (kinds: Expression) => call(id('test'), id('v'), kinds);
	const cached = (name: string, parameterName: string, tested: Expression) =>
		constant(name, t.arrowFunction.callSignature({ parameters: parameters(parameter(parameterName, 'number')), body: block(constant('kinds', call(id('_kinds'), id(parameterName))), ret(checker(tested))) }));
	const setGuard = constant(
		'_sg',
		t.arrowFunction.callSignature({ parameters: parameters(parameter('kinds', readonlyNumbers)), body: checker(testing(id('kinds'))) })
	);
	const undefinedId = id('undefined');
	const lookup = constant('members', call(dot(id('_members'), 'get'), id('kind')));
	const kindsFn = fn('_kinds', parameters(parameter('kind', 'number')), readonlyNumbers, [
		lookup,
		when(binary(id('members'), '!==', undefinedId), ret(id('members'))),
		t.lexicalDeclaration({ kind: 'let', declarators: [t.variableDeclaratorPlain({ name: 'single', value: call(dot(id('_single'), 'get'), id('kind')) })] }),
		when(
			binary(id('single'), '===', undefinedId),
			t.expressionStatement(call(dot(id('_single'), 'set'), id('kind'), paren(t.assignmentExpression({ left: id('single'), right: t.newExpression({ callee: 'Set', arguments: t.arguments(t.array(id('kind'))) }) }))))
		),
		ret(id('single'))
	]);
	const isMember = exported(fn('isMember', parameters(parameter('kind', 'number'), parameter('type', 'number')), boolean, [ret(call(dot(call(id('_kinds'), id('kind')), 'has'), id('type')))]));
	const membersOf = exported(fn('membersOf', parameters(parameter('kind', 'number')), t.readonlyType(t.arrayType(kinds.NumberKeyword)), [ret(t.array(t.spreadElement(call(id('_kinds'), id('kind')))))]));
	const generic = (name: string, constraint: Parameters<typeof t.constraint.extends>[0]) => t.typeParameters(t.typeParameter({ name, constraint: t.constraint.extends(constraint) }));
	const variantFn = fn(
		'_vg',
		parameters(parameter('guard', 'G'), parameter('variants', 'object')),
		'G',
		[ret(freeze(call(dot(id('Object'), 'defineProperties'), id('guard'), call(dot(id('Object'), 'getOwnPropertyDescriptors'), id('variants')))))],
		generic('G', 'object')
	);
		const seatFn = fn(
		'_at',
		parameters(
			parameter('host', predicateType),
			parameter('seat', 'string'),
			parameter('guard', 'G'),
			t.requiredParameter({ name: 'hoisted', value: t.false }),
			t.optionalParameter({ name: 'stored', type: t.typeAnnotation(kinds.StringKeyword) })
		),
		'G',
		[
			constant('inner', asUnknown(id('guard'), predicateType)),
			t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'forms', type: t.typeAnnotation(typeRef('Record', 'string', 'object')), value: t.object() })] }),
			t.forInStatement({
				operator: 'of',
				target: t.forDeclaration.letConstKind({ kind: 'const', declarators: 'name' }),
				iterable: call(dot(id('Object'), 'keys'), id('guard')),
				body: t.expressionStatement(
					t.assignmentExpression({
						left: t.subscriptExpression({ object: id('forms'), index: id('name') }),
						right: call(
							id('_at'),
							id('host'),
							id('seat'),
							t.nonNullExpression(t.subscriptExpression({ object: paren(t.asExpression({ expression: id('guard'), type: typeRef('Record', 'string', 'object') })), index: id('name') })),
							id('hoisted'),
							id('stored')
						)
					})
				)
			}),
			ret(
				asUnknown(
					call(
						id('_vg'),
						checker(
							binary(
								paren(
									binary(
										call(id('host'), id('v')),
										'&&',
										paren(
											binary(
												call(id('inner'), call(t.nonNullExpression(t.subscriptExpression({ object: paren(t.asExpression({ expression: id('v'), type: t.genericType({ type: 'Record', typeArguments: t.typeArguments(kinds.StringKeyword, t.functionType({ parameters: parameters(), returnType: unknown })) }) })), index: id('seat') })))),
												'||',
												paren(
													binary(
														binary(id('stored'), '!==', undefinedId),
														'&&',
														call(id('inner'), call(id('storedSlotRead'), t.asExpression({ expression: id('v'), type: kinds.ObjectKeyword }), id('seat'), id('stored'), t.false))
													)
												)
											)
										)
									)
								),
								'||',
								paren(binary(id('hoisted'), '&&', call(id('inner'), id('v'))))
							)
						),
						id('forms')
					),
					'G'
				)
			)
		],
		generic('G', 'object')
	);
	const bodyOf = [
		cached('_g', 'id', binary(notNumber, '&&', testing(id('kinds')))),
		cached('_mg', 'kind', testing(id('kinds'))),
		setGuard,
		...declared(input.kindConsts),
		...declared(input.formConsts),
		...declared(input.supertypeConsts),
		ret(
			asUnknown(
				freeze(
					objectLiteral([
						...tableOf(input.structuralTable),
						t.pair({
							key: 'kind',
							value: t.arrowFunction.callSignature({
								parameters: parameters(parameter('v', tagged), parameter('k', 'number')),
								returnType: t.typeAnnotation(boolean),
								body: binary(notNumber, '&&', testing(call(id('_kinds'), id('k'))))
							})
						}),
						...tableOf(input.otherTable)
					])
				),
				'IsGuards'
			)
		)
	];
	const note = (text: string) => t.comment.line(` ${text}`);
	const guardsWith = exported(fn('guardsWith', parameters(parameter('test', 'KindTest')), 'IsGuards', bodyOf)).$trivia.leading(
		note("Runtime: every guard holds through the one kind test it is built with; an engine's `ofType` reads the same test.")
	);
	const imports = [
		imported('./kinds.js', specifier('TSKindId')),
		imported('@sittir/common/language', specifier('holdsKinds'), typeSpecifier('KindTest')),
		...(input.seats ? [values('@sittir/common/language', 'storedSlotRead')] : []),
		types('./types.js', 'NamespaceMap'),
		...(input.narrowImport ? [types('@sittir/types', 'NarrowTo')] : [])
	];
	const [firstImport, ...otherImports] = imports;
	const root = t.program({
		statements: [
			firstImport!.$trivia.leading(header(), note('Per-grammar type guards: is.'), note('Composition: kind x shape = concrete type via NamespaceMap.'), '\n'),
			...otherImports,
			interfaceOf('KindMembers', input.memberRows.map(rowOf)).$trivia.leading(note('KindMembers: each supertype and enum kind, mapped to the kind ids it holds for.'), '\n'),
			interfaceOf('IsGuards', entries).$trivia.leading(note('IsGuards: per-kind + supertype type-narrowing guards.'), '\n'),
			...input.idSets.map(({ name, ids }) => constant(name, setOfIds(ids))),
			constant('_members', mapOfNumbers(input.memberRows.map((row) => [refExpr(row.key), row.set.form === 'name' ? id(row.set.name) : setOfIds(row.set.ids)] as const))),
			constant('_single', mapOfNumbers()),
			kindsFn,
			isMember,
			membersOf,
			...(input.varied ? [variantFn] : []),
			...(input.seats ? [seatFn] : []),
			guardsWith,
			exported(constant('is', call(id('guardsWith'), id('holdsKinds'))))
		]
	});
	return { root, diagnostics: [] };
}
