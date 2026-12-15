import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { ConfigEmitInput, DescriptorEmitInput, IndexEmitInput, ReparseHostsEmitInput } from '../inputs/small-modules.ts';
import { codeKit, pinnedGapsOf, type B, type Built, type Expression, type TypeNode } from './code.ts';
import type { EmitBuilt } from './index.ts';

export function emitConfig(builders: B, input: ConfigEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, call, str, obj, key } = codeKit(t);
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

export function emitIndex(builders: B, _input: IndexEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str } = codeKit(t);
	const source = './descriptor.js';
	const root = t.program({
		statements: [
			t.exportStatementDefaultFrom.nsFrom({ namespaceExport: t.namespaceExport.default(), source: str(source) }).$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`)),
			t.exportStatementDefaultFrom.starFrom({ typeOnly: true, content: str(source) })
		]
	});
	return { root, diagnostics: [] };
}

export function emitReparseHosts(builders: B, input: ReparseHostsEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str, obj, key } = codeKit(t);
	const strings = (values: readonly string[]) => t.array(...values.map(str));
	const hosts = obj([
		['hosts', t.object(...Object.entries(input.hosts).map(([kind, template]) => t.pair({ key: key(kind), value: str(template) })))],
		['priority', strings(input.priority)],
		['gated', strings(input.gated)]
	]);
	const declaration = t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'REPARSE_HOSTS', value: t.asExpression({ expression: hosts, type: 'const' }) })] });
	const root = t.program({
		statements: [t.exportStatementDefaultDeclaration({ content: declaration }).$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`))]
	});
	return { root, diagnostics: [] };
}

export function emitDescriptor(builders: B, input: DescriptorEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, obj, typeRef } = codeKit(t);
	const { api, grammar: self, portableSurface } = input;
	const named = (names: readonly string[]) => {
		const [first, ...rest] = names.map((name) => t.importSpecifier.name({ name }));
		return t.importClause(t.namedImports(first!, ...rest));
	};
	const values = (names: readonly string[], source: string) => t.importStatement.clauseFrom({ importClause: named(names), source: str(source) });
	const types = (names: readonly string[], source: string) => t.importStatement.clauseFrom({ typeKeyword: 'type', importClause: named(names), source: str(source) });
	const exportedTypes = (names: readonly string[], source: string) => {
		const [first, ...rest] = names.map((name) => t.exportSpecifier({ name }));
		return t.exportStatementDefaultFrom.clauseFrom({ typeOnly: true, exportClause: t.exportClause(first!, ...rest), source: str(source) });
	};
	const everyType = (source: string) => t.exportStatementDefaultFrom.starFrom({ typeOnly: true, content: str(source) });
	const exported = (content: Built<B['lexicalDeclaration']> | Built<B['typeAliasDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const constant = (name: string, value: Expression, type?: TypeNode | Built<B['intersectionType']>) =>
		exported(t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })] }));
	const literal = (text: string) => t.literalType(str(text));
	const language = typeRef('Language', api);
	const hook = (name: string) => t.lookupType({ type: language, indexType: literal(name) });
	const descriptorTypes = ['ApiSurface', 'BuilderMode', 'CreateEngineOptions'].map((name) => t.importSpecifier.name({ name }));
	const imports = [
		t.importStatement.clauseFrom({
			typeKeyword: 'type',
			importClause: t.importClause(t.namedImports(descriptorTypes[0]!, ...descriptorTypes.slice(1), t.importSpecifier.as({ name: 'Engine', alias: 'EngineOf' }), t.importSpecifier.name({ name: 'Language' }))),
			source: str('@sittir/types')
		}),
		types([api], './api.js'),
		values(['languageGuards'], '@sittir/common/language'),
		t.importStatement.clauseFrom({ importClause: t.importClause(t.namespaceImport(id(self))), source: str('./descriptor.js') }),
		values(['TSKindId'], './kinds.js'),
		values(['guardsWith'], './is.js'),
		...(portableSurface === undefined ? [] : [values(['portable', 'portableGuardsOf'], '@sittir/common/portable'), types(['PortableIs', 'PortableKinds'], portableSurface)])
	];
	const engineType = t.typeAliasDeclaration({
		name: 'Engine',
		typeParameters: t.typeParameters(t.typeParameter({ name: 'M', constraint: t.constraint.extends('ApiSurface'), default: t.defaultType(literal('default')) })),
		value: typeRef('EngineOf', api, 'M')
	});
	const kinds =
		portableSurface === undefined
			? constant('kinds', id('TSKindId'))
			: constant(
					'kinds',
					call(dot(id('Object'), 'freeze'), t.object(t.spreadElement(id('TSKindId')), t.pair({ key: 'portable', value: t.asExpression({ expression: dot(id('portable'), 'kinds'), type: 'PortableKinds' }) }))),
					t.intersectionType({ left: t.typeQuery({ expression: id('TSKindId') }), right: t.objectType.curly({ members: [t.propertySignature({ readonly: true, name: 'portable', type: t.typeAnnotation('PortableKinds') })] }) })
				);
	const shared =
		portableSurface === undefined
			? []
			: [
					t.arrowFunction.parameter({
						content: id('language'),
						body: t.parenthesizedExpression.sequence(obj([['portable', t.asExpression({ expression: call(id('portableGuardsOf'), id('language')), type: 'PortableIs' })]]))
					})
				];
	const create = t.arrowFunction.callSignature({
		typeParameters: t.typeParameters(
			t.typeParameter({ const: true, name: 'R', constraint: t.constraint.extends(t.lookupType({ type: api, indexType: literal('options') })) }),
			t.typeParameter({ const: true, name: 'M', constraint: t.constraint.extends('BuilderMode') })
		),
		parameters: t.formalParameters(t.formalParametersElements(t.optionalParameter({ name: 'options', type: t.typeAnnotation(typeRef('CreateEngineOptions', api, 'R', 'M')) }))),
		body: call(
			dot(call(t.import, str('@sittir/common')), 'then'),
			t.arrowFunction.parameter({ content: id('m'), body: t.callExpressionCall({ function: dot(id('m'), 'createEngine'), typeArguments: t.typeArguments(api, 'R', 'M'), arguments: t.arguments(id(self), id('options')) }) })
		)
	});
	const root = t.program({
		statements: [
			imports[0]!.$trivia.leading(t.comment.line(` ${GENERATED_HEADER_TEXT}`)),
			...imports.slice(1),
			everyType('./types.js'),
			everyType('./options.js'),
			exportedTypes(['IsGuards'], './is.js'),
			exportedTypes([api], './api.js'),
			exportedTypes(['CSTNode'], '@sittir/types'),
			exported(engineType),
			constant('name', str(self)),
			constant('fileTypes', call(dot(id('Object'), 'freeze'), t.array(...input.fileTypes.map(str))), t.readonlyType(t.arrayType('string'))),
			kinds,
			constant('is', call(id('languageGuards'), id('guardsWith'), id(self), ...shared)),
			constant('load', t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: call(dot(call(t.import, str('./api.js')), 'then'), t.arrowFunction.parameter({ content: id('m'), body: dot(id('m'), 'hooks') })) }), hook('load')),
			constant('createEngine', create, hook('createEngine')),
			t.expressionStatement(t.unaryExpression({ operator: 'void', argument: t.parenthesizedExpression.sequence(t.satisfiesExpression({ expression: id(self), type: language })) }))
		]
	});
	return { root, diagnostics: [] };
}
