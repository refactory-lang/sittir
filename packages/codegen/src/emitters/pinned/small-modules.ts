import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { ConfigEmitInput, DescriptorEmitInput, IndexEmitInput, ReparseHostsEmitInput } from '../inputs/small-modules.ts';
import { codeKit, pinnedGapsOf, type B, type Built, type Expression, type TypeNode } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitConfig(builders: B, input: ConfigEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, call, str, obj, key } = codeKit(t, kinds);
	const imported = (name: string, source: string) =>
		t.importStatement.clauseFrom({ importClause: t.importClause(t.namedImports(t.importSpecifier.name({ name }))), source: str(source) });
	const config = obj([
		['resolve', obj([['alias', call(id('sourceAliases'))]])],
		[
			'test',
			t.object(
				t.spreadElement(id('sharedTest')),
				t.pair({ key: key('include'), value: t.array(str('tests/**/*.test.ts')) }),
				...(input.stable ? [] : [t.pair({ key: key('passWithNoTests'), value: t.true })]),
				t.pair({ key: key('env'), value: obj([['SITTIR_BACKEND', str('native')]]) })
			)
		]
	]);
	const root = t.program({
		statements: [
			imported('defineConfig', 'vitest/config'),
			imported('sourceAliases', '../codegen/src/grammars.ts'),
			imported('sharedTest', '../../vitest.base.config.ts'),
			t.exportStatementDefaultDeclaration({ content: call(id('defineConfig'), config) })
		]
	});
	return { root, diagnostics: [] };
}

export function emitIndex(builders: B, _input: IndexEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str } = codeKit(t, kinds);
	const source = './descriptor.js';
	const root = t.program({
		statements: [
			t.exportStatementDefaultFrom.nsFrom({ namespaceExport: t.namespaceExport.default(), source: str(source) }).$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`)),
			t.exportStatementDefaultFrom.starFrom({ typeOnly: true, content: str(source) })
		]
	});
	return { root, diagnostics: [] };
}

export function emitReparseHosts(builders: B, input: ReparseHostsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str, obj } = codeKit(t, kinds);
	const strings = (values: readonly string[]) => t.array(...values.map(str));
	const hosts = obj([
		['hosts', obj(Object.entries(input.hosts).map(([kind, template]) => [kind, str(template)] as const))],
		['priority', strings(input.priority)],
		['gated', strings(input.gated)]
	]);
	const declaration = t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'REPARSE_HOSTS', value: t.asExpression({ expression: hosts, type: 'const' }) })] });
	const root = t.program({
		statements: [t.exportStatementDefaultDeclaration({ content: declaration }).$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`))]
	});
	return { root, diagnostics: [] };
}

export function emitDescriptor(builders: B, input: DescriptorEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, obj, binary, ternary, block, ret, union, typeRef, header, specifier, typeImported, values, types, literal, freeze } = codeKit(t, kinds);
	const { api, grammar: self, portable } = input;
	const exportedTypes = (names: readonly string[], source: string) => {
		const [first, ...rest] = names.map((name) => t.exportSpecifier({ name }));
		return t.exportStatementDefaultFrom.clauseFrom({ typeOnly: true, exportClause: t.exportClause(first!, ...rest), source: str(source) });
	};
	const everyType = (source: string) => t.exportStatementDefaultFrom.starFrom({ typeOnly: true, content: str(source) });
	const exported = (content: Built<B['lexicalDeclaration']> | Built<B['typeAliasDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const constant = (name: string, value: Expression, type?: TypeNode | Built<B['intersectionType']>) =>
		exported(t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })] }));
	const language = typeRef(portable === undefined ? 'Language' : 'PortableLanguage', api);
	const hook = (name: string) => t.lookupType({ objectType: language, indexType: literal(name) });
	const imports = [
		typeImported('@sittir/types', specifier('ApiSurface'), specifier('BuilderMode'), specifier('CreateEngineOptions'), t.importSpecifier.as({ export: 'Engine', name: 'EngineOf' }), ...(portable === undefined ? ['Language'] : ['PortableEngine', 'PortableEngineOptions', 'PortableLanguage']).map(specifier)),
		types('./api.js', api),
		values('@sittir/common/language', 'languageGuards'),
		t.importStatement.clauseFrom({ importClause: t.importClause(t.namespaceImport(id(self))), source: str('./descriptor.js') }),
		values('./kinds.js', 'TSKindId'),
		values('./is.js', 'guardsWith'),
		...(portable === undefined ? [] : [values(portable.is, 'portableGuards', 'portableKinds'), types(portable.surface, 'PortableIs', 'PortableKinds')])
	];
	const engineType = t.typeAliasDeclaration({
		name: 'Engine',
		typeParameters: t.typeParameters(t.typeParameter({ name: 'M', constraint: t.constraint.extends('ApiSurface'), default: t.defaultType(literal('default')) })),
		value: typeRef('EngineOf', api, 'M')
	});
	const kindsConstant =
		portable === undefined
			? constant('kinds', id('TSKindId'))
			: constant(
					'kinds',
					call(dot(id('Object'), 'freeze'), t.object(t.spreadElement(id('TSKindId')), t.pair({ key: 'portable', value: t.asExpression({ expression: id('portableKinds'), type: 'PortableKinds' }) }))),
					t.andTypeExpression(t.typeQuery({ expression: id('TSKindId') }), t.objectType.curly({ members: [t.propertySignature({ readonly: true, name: 'portable', type: t.typeAnnotation('PortableKinds') })] }))
				);
	const shared =
		portable === undefined
			? []
			: [
					t.arrowFunction.parameter({
						content: id('language'),
						body: t.parenthesizedExpression.sequence(obj([['portable', t.asExpression({ expression: call(id('portableGuards'), id('language')), type: 'PortableIs' })]]))
					})
				];
	const optionsOfApi = t.lookupType({ objectType: api, indexType: literal('options') });
	const parameterOf = (name: string, constraint: TypeNode, otherwise?: TypeNode) =>
		t.typeParameter({ const: true, name, constraint: t.constraint.extends(constraint), ...(otherwise === undefined ? {} : { default: t.defaultType(otherwise) }) });
	const given = (type: TypeNode) => t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'options', type: t.typeAnnotation(type) })));
	const maybe = (type: TypeNode) => t.formalParameters(t.formalParametersElements(t.optionalParameter({ name: 'options', type: t.typeAnnotation(type) })));
	const promised = (type: TypeNode) => t.typeAnnotation(typeRef('Promise', type));
	const throughCommon = (made: Expression, result?: TypeNode) =>
		t.callExpressionCall({
			callee: dot(call(t.import, str('@sittir/common')), 'then'),
			...(result === undefined ? {} : { typeArguments: t.typeArguments(result) }),
			arguments: t.arguments(t.arrowFunction.parameter({ content: id('m'), body: made }))
		});
	const eitherEngine = union([typeRef('EngineOf', api, 'BuilderMode'), typeRef('PortableEngine', api)]);
	const made = call(dot(id('m'), 'createEngine'), id(self), id('options'));
	const create =
		portable === undefined
			? [
					constant(
						'createEngine',
						t.arrowFunction.callSignature({
							typeParameters: t.typeParameters(parameterOf('R', optionsOfApi), parameterOf('M', 'BuilderMode')),
							parameters: maybe(typeRef('CreateEngineOptions', api, 'R', 'M')),
							body: throughCommon(t.callExpressionCall({ callee: dot(id('m'), 'createEngine'), typeArguments: t.typeArguments(api, 'R', 'M'), arguments: t.arguments(id(self), id('options')) }))
						}),
						hook('createEngine')
					)
				]
			: [
					t.exportStatementDefaultDeclaration({
						content: t.functionSignature({
							name: 'createEngine',
							typeParameters: t.typeParameters(parameterOf('R', optionsOfApi, optionsOfApi), parameterOf('M', 'BuilderMode', literal('default'))),
							parameters: maybe(typeRef('CreateEngineOptions', api, 'R', 'M')),
							returnType: promised(typeRef('EngineOf', api, 'M')),
							terminator: ';'
						})
					}),
					t.exportStatementDefaultDeclaration({
						content: t.functionSignature({
							name: 'createEngine',
							typeParameters: t.typeParameters(parameterOf('R', optionsOfApi, optionsOfApi)),
							parameters: given(typeRef('PortableEngineOptions', api, 'R')),
							returnType: promised(typeRef('PortableEngine', api)),
							terminator: ';'
						})
					}),
					t.exportStatementDefaultDeclaration({
						content: t.functionDeclaration({
							name: 'createEngine',
							parameters: maybe(union([typeRef('CreateEngineOptions', api, optionsOfApi, 'BuilderMode'), typeRef('PortableEngineOptions', api)])),
							returnType: promised(eitherEngine),
							body: block(ret(throughCommon(ternary(binary(t.memberExpression({ object: id('options'), operator: '?.', property: 'api' }), '===', str('portable')), made, made), eitherEngine)))
						})
					})
				];
	const root = t.program({
		statements: [
			imports[0]!.$trivia.leading(header()),
			...imports.slice(1),
			everyType('./types.js'),
			everyType('./options.js'),
			exportedTypes(['IsGuards'], './is.js'),
			exportedTypes([api], './api.js'),
			...(portable === undefined ? [] : [exportedTypes([portable.map.name], portable.map.module)]),
			exportedTypes(['CSTNode'], '@sittir/types'),
			exported(engineType),
			constant('name', str(self)),
			constant('fileTypes', freeze(t.array(...input.fileTypes.map(str))), t.readonlyType(t.arrayType(kinds.StringKeyword))),
			kindsConstant,
			constant('is', call(id('languageGuards'), id('guardsWith'), id(self), ...shared)),
			constant('load', t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: call(dot(call(t.import, str('./api.js')), 'then'), t.arrowFunction.parameter({ content: id('m'), body: dot(id('m'), 'hooks') })) }), hook('load')),
			...create,
			t.expressionStatement(t.unaryExpression({ operator: 'void', argument: t.parenthesizedExpression.sequence(t.satisfiesExpression({ expression: id(self), type: language })) }))
		]
	});
	return { root, diagnostics: [] };
}
