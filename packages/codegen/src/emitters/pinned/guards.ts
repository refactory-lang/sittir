import type {
	DiscriminantInput,
	GuardConstInput,
	GuardEntryInput,
	GuardMemberTypeInput,
	GuardValueInput,
	IdSetInput,
	IsEmitInput,
	KindRefInput,
	MemberRowInput,
	PredicateInput
} from '../inputs/guards.ts';
import { codeKit, pinnedGapsOf, type Annotated, type B, type Built, type Expression, type Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

type AsType = Extract<Parameters<B['asExpression']>[0], { readonly expression: unknown }>['type'];

type IdRun = readonly [first: number, last: number];

const UNSPLIT_RUNS = 3;

function runsOf(ids: readonly number[]): readonly IdRun[] {
	const runs: [number, number][] = [];
	for (const id of [...new Set(ids)].sort((left, right) => left - right)) {
		const open = runs.at(-1);
		if (open !== undefined && open[1] === id - 1) open[1] = id;
		else runs.push([id, id]);
	}
	return runs;
}

export function emitIs(builders: B, input: IsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const kit = codeKit(t, kinds);
	const { id, dot, call, str, num, block, ret, header, specifier, typeSpecifier, imported, values, types, typeRef, union, shaped, binary, ternary, paren, constant, freeze, switched, when, objectOf: objectLiteral } = kit;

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
	const unknown = kinds.UnknownKeyword;
	const boolean = kinds.BooleanKeyword;
	const holdsType = t.functionType({ parameters: parameters(parameter('kind', 'number')), returnType: boolean });
	const valueOf = (value: GuardValueInput): Expression => {
		switch (value.form) {
			case 'name':
				return id(value.name);
			case 'kind':
				return call(id(`_${value.test}`), refExpr(value.ref));
			case 'members':
				return call(id(value.nodesOnly === true ? '_ng' : '_sg'), id(value.holds));
			case 'empty':
				return call(id('_sg'), t.arrowFunction.callSignature({ parameters: parameters(), returnType: t.typeAnnotation(boolean), body: t.false }));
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
	const asUnknown = (value: Expression, type: AsType) =>
		t.asExpression({ expression: t.asExpression({ expression: value, type: unknown }), type });
	const predicateType = t.functionType({ parameters: parameters(parameter('v', unknown)), returnType: boolean });
	const checker = (expression: Expression) => t.arrowFunction.callSignature({ parameters: parameters(parameter('v', unknown)), returnType: t.typeAnnotation(boolean), body: expression });
	const notNumber = binary(t.unaryExpression({ operator: 'typeof', argument: id('v') }), '!==', str('number'));
	const testing = (holds: Expression) => call(id('test'), id('v'), holds);
	const holding = (name: string, tested: Expression) =>
		constant(name, t.arrowFunction.callSignature({ parameters: parameters(parameter('holds', holdsType)), body: checker(tested) }));
	const only = (name: string, over: string) =>
		constant(
			name,
			t.arrowFunction.callSignature({
				parameters: parameters(parameter('id', 'number')),
				body: call(id(over), t.arrowFunction.callSignature({ parameters: parameters(parameter('kind', 'number')), returnType: t.typeAnnotation(boolean), body: binary(id('kind'), '===', id('id')) }))
			})
		);
	const undefinedId = id('undefined');
	const numbers = t.readonlyType(t.arrayType(kinds.NumberKeyword));
	const inRun = ([first, last]: IdRun): Expression => {
		if (first === last) return binary(id('kind'), '===', num(first));
		if (last === first + 1) return binary(inRun([first, first]), '||', inRun([last, last]));
		return binary(binary(id('kind'), '>=', num(first)), '&&', binary(id('kind'), '<=', num(last)));
	};
	const inRuns = (runs: readonly IdRun[]): Expression => {
		if (runs.length <= UNSPLIT_RUNS) return runs.map(inRun).reduce((left, right) => binary(left, '||', right));
		const middle = runs.length >> 1;
		return ternary(binary(id('kind'), '<', num(runs[middle]![0])), inRuns(runs.slice(0, middle)), inRuns(runs.slice(middle)));
	};
	const holdsFn = ({ name, ids }: IdSetInput) => fn(name, parameters(parameter('kind', 'number')), boolean, [ret(inRuns(runsOf(ids)))]);
	const notWhole = binary(paren(binary(id('type'), '|', num(0))), '!==', id('type'));
	const byKind = (answer: (row: MemberRowInput) => Expression, otherwise: Expression): readonly Statement[] =>
		input.memberRows.length === 0 ? [ret(otherwise)] : [switched('kind', input.memberRows.map((row) => [[row.key], ret(answer(row))] as const), refExpr, otherwise)];
	const isMember = exported(fn('isMember', parameters(parameter('kind', 'number'), parameter('type', 'number')), boolean, [when(notWhole, ret(t.false)), ...byKind((row) => call(id(row.holds), id('type')), binary(id('kind'), '===', id('type')))]));
	const membersOf = exported(fn('membersOf', parameters(parameter('kind', 'number')), numbers, byKind((row) => t.array(...row.ids.map(num)), t.array(id('kind')))));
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
		holding('_ng', binary(notNumber, '&&', testing(id('holds')))),
		holding('_sg', testing(id('holds'))),
		only('_g', '_ng'),
		only('_mg', '_sg'),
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
								body: binary(notNumber, '&&', testing(t.arrowFunction.callSignature({ parameters: parameters(parameter('type', 'number')), returnType: t.typeAnnotation(boolean), body: call(id('isMember'), id('k'), id('type')) })))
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
			...input.idSets.map(holdsFn),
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
