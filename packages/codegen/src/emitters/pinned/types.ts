import { Delimiter } from '@sittir/model/delimiter';
import type { BuilderNamespaceItem, EnumItem, ConstantItem, ExportFromItem, ExportStarItem, ExportTypesItem, FunctionItem, ImportItem, ImportSpecifierInput, InterfaceItem, NamespaceImportItem, KindNameReaderItem, LookupTableItem, NamespaceItem, NamespaceMember, SignatureInput, SignatureParameter, TypeAliasItem, TypeParameter, TypesEmitInput, TypesItem } from '../inputs/types.ts';
import type { KindRefInput } from '../inputs/guards.ts';
import { codeKit, pinnedGapsOf, stringOf, type B } from './code.ts';
import type { PinnedKinds, PinnedRead } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { genericType, keyofType, literalType, lookupType, typeIdentifier, unionType, verbatimTypeTexts } from '../type-expression.ts';
import { signatureOf, typeNodeOf, type OperandPosition, type VerbatimTypes } from './type-expression.ts';
import { valueNodeOf } from './value-expression.ts';
import { verbatimValueTexts } from '../value-expression.ts';
import { itemTypes, itemValues, readsLooseParam } from '../type-references.ts';
import { ANY_BUILDERS_TYPE, BUILDERS_ACCESS, BUILDERS_PARAM, BUILDERS_TYPE, LOOSE_PARAM } from '../overlays/module.ts';

type Statements = NonNullable<Parameters<B['program']>[0]>['statements'];

export function emitTypes(builders: B, input: TypesEmitInput, pin: string, kinds: PinnedKinds, read: PinnedRead): EmitBuilt {
	return emitItems<never>(builders, input.items, pin, kinds, read, () => []);
}

const TYPES_ITEM_KINDS: { readonly [K in TypesItem['kind']]: true } = {
	import: true,
	namespaceImport: true,
	exportStar: true,
	exportTypes: true,
	exportFrom: true,
	text: true,
	typeAlias: true,
	interface: true,
	enum: true,
	namespace: true,
	lookupTable: true,
	kindNameReader: true,
	builderNamespace: true,
	constant: true,
	function: true
};

export const isTypesItem = (item: { readonly kind: string }): item is TypesItem => Object.hasOwn(TYPES_ITEM_KINDS, item.kind);

export function emitItems<E extends { readonly kind: string }>(builders: B, items: readonly (TypesItem | E)[], pin: string, kinds: PinnedKinds, read: PinnedRead, other: (item: E) => readonly unknown[]): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const input = { items: items.filter(isTypesItem) };
	const pending = new Map<string, unknown[]>();
	const interfacesOf = (item: TypesItem | NamespaceMember): readonly InterfaceItem[] => (item.kind === 'interface' ? [item] : item.kind === 'namespace' ? item.members.flatMap(interfacesOf) : []);
	const surfaces = new Map<InterfaceItem, readonly unknown[]>();
	for (const item of input.items.flatMap(interfacesOf)) {
		if (item.verbatimMembers === undefined || item.verbatimMembers.length === 0) continue;
		const [declaration] = read(`interface _ {\n${item.verbatimMembers.join('\n')}\n}`) as readonly { body(): { members(): Iterable<unknown> | undefined } }[];
		const members = [...(declaration!.body().members() ?? [])];
		if (members.length === 0) throw new Error(`interface ${item.name}: its member text parsed to no member`);
		surfaces.set(item, members);
	}
	const texts = input.items.flatMap(itemTypes).flatMap(verbatimTypeTexts);
	if (texts.length > 0) {
		const declared = read(texts.map((text, index) => `type _${index} = ${text};`).join('\n')) as readonly { value(): unknown }[];
		texts.forEach((text, index) => pending.set(text, [...(pending.get(text) ?? []), declared[index]!.value()]));
	}
	const valueTexts = input.items.flatMap(itemValues).flatMap(verbatimValueTexts);
	const pendingValues = new Map<string, unknown[]>();
	if (valueTexts.length > 0) {
		const declared = read(valueTexts.map((text, index) => `const _${index} = ${text};`).join('\n')) as readonly { declarators(): readonly { value(): unknown }[] }[];
		valueTexts.forEach((text, index) => pendingValues.set(text, [...(pendingValues.get(text) ?? []), declared[index]!.declarators()[0]!.value()]));
	}
	const groupedKinds: Record<OperandPosition, ReadonlySet<number>> = {
		element: new Set([kinds.OrTypeExpression, kinds.AndTypeExpression, kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType, kinds.ReadonlyType, kinds.IndexTypeQuery]),
		union: new Set([kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType]),
		intersection: new Set([kinds.OrTypeExpression, kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType])
	};
	const verbatim: VerbatimTypes = {
		read: (text) => pending.get(text)!.shift() as ReturnType<VerbatimTypes['read']>,
		groups: (node, position) => typeof node === 'object' && groupedKinds[position].has(node.$type)
	};
	const values = { read: (text: string) => pendingValues.get(text)!.shift() as never };
	const exportedWhen = <N>(exported: boolean, declaration: N) => (exported ? t.exportStatementDefaultDeclaration({ content: declaration as never }) : declaration);
	const typeParametersOf = (parameters: readonly TypeParameter[]) => {
		const [first, ...rest] = parameters.map((parameter) =>
			t.typeParameter({
				name: parameter.name,
				...(parameter.const === true ? { const: true as const } : {}),
				...(parameter.constraint === undefined ? {} : { constraint: t.constraint(typeNodeOf(t, kinds, parameter.constraint, verbatim) as never) }),
				...(parameter.default === undefined ? {} : { default: t.defaultType(typeNodeOf(t, kinds, parameter.default, verbatim) as never) })
			})
		);
		return t.typeParameters(first!, ...rest);
	};
	const alias = (item: TypeAliasItem) =>
		exportedWhen(
			item.exported,
			t.typeAliasDeclaration({ name: item.name, ...(item.typeParameters === undefined || item.typeParameters.length === 0 ? {} : { typeParameters: typeParametersOf(item.typeParameters) }), value: typeNodeOf(t, kinds, item.type, verbatim) })
		);
	const declaredInterface = (item: InterfaceItem) => {
		const body = t.interfaceBody.curly({ members: [...item.members.map((member) => signatureOf(t, kinds, member, verbatim)), ...(surfaces.get(item) ?? [])] as never });
		const heritage = item.extends === undefined || item.extends.length === 0 ? undefined : t.extendsTypeClause(...(item.extends.map((type) => typeNodeOf(t, kinds, type, verbatim)) as [never, ...never[]]));
		return exportedWhen(
			item.exported,
			t.interfaceDeclaration({
				name: item.name,
				...(item.typeParameters === undefined || item.typeParameters.length === 0 ? {} : { typeParameters: typeParametersOf(item.typeParameters) }),
				...(heritage === undefined ? {} : { extendsTypeClause: heritage }),
				body
			})
		);
	};
	const enumeration = (item: EnumItem) => {
		const [first, ...rest] = item.members.map((member) => t.enumAssignment({ name: member.name, value: stringOf(t, member.value) }));
		return t.exportStatementDefaultDeclaration({ content: t.enumDeclaration({ name: item.name, body: first === undefined ? t.enumBody() : t.enumBody(t.enumBodyElements({ delimiter: Delimiter.None }, first, ...rest)) }) });
	};
	const { id, dot, num, str, ret, doc, typeRef, header, imported, typeImported, specifier, typeSpecifier, renamed } = codeKit(t, kinds);
	type Trivia = { readonly $trivia: { leading(...comments: (ReturnType<B['comment']['line']> | ReturnType<typeof doc>)[]): unknown } };
	const leading = (node: Trivia, lines: readonly string[] | undefined, text: string | undefined, preface: readonly ReturnType<B['comment']['line']>[] = []): unknown => {
		const comments = [...preface, ...(lines ?? []).map((line) => t.comment.line(` ${line}`)), ...(text === undefined ? [] : [doc(text)])];
		return comments.length === 0 ? node : node.$trivia.leading(...comments);
	};
	const lookupTable = (item: LookupTableItem) => {
		const entries = item.entries.map(([key, text]) => t.array(num(key), str(text)));
		const table = t.lexicalDeclaration({
			kind: 'const',
			declarators: [t.variableDeclaratorPlain({ name: item.name, type: t.typeAnnotation(typeRef('ReadonlyMap', 'number', 'string')), value: t.newExpression({ callee: 'Map', arguments: t.arguments(t.array(...entries)) }) })]
		});
		return t.exportStatementDefaultDeclaration({ content: table });
	};
	const kindNameReader = (item: KindNameReaderItem) => {
		const cases = item.cases.map((entry) => t.switchCase({ labels: str(entry.name), statements: [ret(kindValue(entry.ref))] }));
		const unknown = t.switchDefault({ statements: [t.throwStatement(t.newExpression({ callee: 'TypeError', arguments: t.arguments(t.templateString(t.templateChars('unknown kind name '), t.templateSubstitution(id('kindName')))) }))] });
		return t.exportStatementDefaultDeclaration({
			content: t.functionDeclaration({
				name: item.name,
				parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'kindName', type: t.typeAnnotation(kinds.StringKeyword) }))),
				returnType: t.typeAnnotation(typeNodeOf(t, kinds, unionType([typeIdentifier('TSKindId'), ...item.nameless.map((id) => literalType(id))]))),
				body: t.statementBlock(t.switchStatement({ value: t.parenthesizedExpression.sequence(id('kindName')), body: t.switchBody(...cases, unknown) }))
			})
		});
	};
	const kindValue = (ref: KindRefInput) => ('id' in ref ? num(ref.id) : dot(id('TSKindId'), ref.member));
	const member = (item: NamespaceMember): unknown => leading((item.kind === 'typeAlias' ? alias(item) : item.kind === 'interface' ? declaredInterface(item) : namespace(item)) as never, undefined, item.doc);
	const namespace = (item: NamespaceItem): unknown => exportedWhen(item.exported, t.internalModule({ name: item.name, body: t.statementBlock(...(item.members.map(member) as never[])) }));
	const importSpecifierOf = (spec: ImportSpecifierInput) => (spec.local === undefined ? (spec.typeOnly === true ? typeSpecifier : specifier)(spec.name) : renamed(spec.name, spec.local, spec.typeOnly));
	const exportFromOf = (item: ExportFromItem) => {
		const [head, ...others] = item.specifiers.map((spec) => t.exportSpecifier({ ...(spec.typeOnly === true ? { typeOnly: true as const } : {}), name: spec.name, ...(spec.local === undefined ? {} : { alias: spec.local }) }));
		return t.exportStatementDefaultFrom.clauseFrom({ exportClause: t.exportClause(head!, ...others), source: str(item.source) });
	};
	const constantOf = (item: ConstantItem) => {
		const declaration = t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: item.name, type: t.typeAnnotation(typeNodeOf(t, kinds, item.type, verbatim) as never), value: valueNodeOf(t, kinds, item.value, values) as never })] });
		return exportedWhen(item.exported, declaration);
	};
	const importOf = (item: ImportItem, preface: readonly ReturnType<B['comment']['line']>[]) => {
		const [first, ...rest] = item.specifiers.map(importSpecifierOf);
		const statement = (item.typeOnly ? typeImported : imported)(item.source, first!, ...rest);
		if (item.reexport !== true) return [leading(statement as never, undefined, undefined, preface)];
		const [head, ...others] = item.specifiers.map((spec) => t.exportSpecifier({ name: spec.name }));
		return [leading(statement as never, undefined, undefined, preface), t.exportStatementDefaultFrom.clauseFrom({ exportClause: t.exportClause(head!, ...others), source: str(item.source) })];
	};
	const namespaceImportOf = (item: NamespaceImportItem) => t.importStatement.clauseFrom({ ...(item.typeOnly ? { typeOnly: true as const } : {}), importClause: t.importClause(t.namespaceImport({ name: item.name })), source: str(item.source) });
	const exportTypesOf = (item: ExportTypesItem) => {
		const [head, ...others] = item.names.map((name) => t.exportSpecifier({ name }));
		return t.exportStatementDefaultFrom.clauseFrom({ typeOnly: true, exportClause: t.exportClause(head!, ...others) });
	};
	const exportStarOf = (item: ExportStarItem) => t.exportStatementDefaultFrom.starFrom({ typeOnly: true, content: str(item.source) });
	const namespaceFunction = (item: BuilderNamespaceItem) => {
		const builders = typeIdentifier(BUILDERS_TYPE);
		const accessor = t.arrowFunction.callSignature({
			typeParameters: t.typeParameters(t.typeParameter({ name: 'K', constraint: t.constraint(typeNodeOf(t, kinds, keyofType(builders), verbatim) as never) })),
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'key', type: t.typeAnnotation('K') }))),
			returnType: t.typeAnnotation(typeNodeOf(t, kinds, lookupType(builders, typeIdentifier('K')), verbatim) as never),
			body: t.subscriptExpression({ object: id(BUILDERS_PARAM), index: id('key') })
		});
		const constant = (name: string, value: unknown, type?: unknown) =>
			t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type as never) }), value: value as never })] });
		const body = [
			constant(BUILDERS_ACCESS, accessor),
			...item.decls.map((decl) => constant(decl.name, valueNodeOf(t, kinds, decl.value, values), typeNodeOf(t, kinds, decl.type, verbatim))),
			t.returnStatement(valueNodeOf(t, kinds, item.returns, values))
		];
		return t.exportStatementDefaultDeclaration({
			content: t.functionDeclaration({
				name: item.name,
				typeParameters: t.typeParameters(t.typeParameter({ name: BUILDERS_TYPE, constraint: t.constraint(ANY_BUILDERS_TYPE) })),
				parameters: t.formalParameters(
					t.formalParametersElements(
						t.requiredParameter({ name: BUILDERS_PARAM, type: t.typeAnnotation(BUILDERS_TYPE) }),
						...(readsLooseParam(item) ? [t.requiredParameter({ name: LOOSE_PARAM, type: t.typeAnnotation(kinds.BooleanKeyword) })] : [])
					)
				),
				returnType: t.typeAnnotation(typeNodeOf(t, kinds, genericType(item.interface, builders), verbatim) as never),
				body: t.statementBlock(...(body as never[]))
			})
		});
	};
	const parameterOf = (parameter: SignatureParameter) => {
		const type = t.typeAnnotation(typeNodeOf(t, kinds, parameter.type, verbatim) as never);
		const name = parameter.rest === true ? t.restPattern(id(parameter.name)) : parameter.name;
		return parameter.optional === true ? t.optionalParameter({ name, type }) : t.requiredParameter({ name, type });
	};
	const signatureSlots = (name: string, signature: SignatureInput) => {
		const [first, ...rest] = signature.parameters.map(parameterOf);
		return {
			name,
			...(signature.typeParameters === undefined || signature.typeParameters.length === 0 ? {} : { typeParameters: typeParametersOf(signature.typeParameters) }),
			parameters: first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first as never, ...(rest as never[]))),
			returnType: t.typeAnnotation(typeNodeOf(t, kinds, signature.returnType, verbatim) as never)
		};
	};
	const functionOf = (item: FunctionItem, preface: readonly ReturnType<B['comment']['line']>[]) => {
		const visible = <N>(declaration: N) => exportedWhen(item.exported !== false, declaration);
		const overloads = item.overloads.map((signature) => visible(t.functionSignature({ ...signatureSlots(item.name, signature), terminator: ';' })));
		const [declared] = read(`function _() {\n${item.body.join('\n')}\n}`) as readonly { body(): unknown }[];
		const implementation = visible(t.functionDeclaration({ ...signatureSlots(item.name, item.implementation), body: declared!.body() as never }));
		const [first, ...rest] = [...overloads, implementation];
		return [leading(first as never, item.comment, undefined, preface), ...rest];
	};
	const statementsOf = (item: TypesItem, preface: readonly ReturnType<B['comment']['line']>[]): readonly unknown[] => {
		switch (item.kind) {
			case 'function':
				return functionOf(item, preface);
			case 'import':
				return importOf(item, preface);
			case 'namespaceImport':
				return [leading(namespaceImportOf(item) as never, undefined, undefined, preface)];
			case 'exportStar':
				return [leading(exportStarOf(item) as never, undefined, undefined, preface)];
			case 'exportTypes':
				return [leading(exportTypesOf(item) as never, undefined, undefined, preface)];
			case 'text': {
				const [first, ...rest] = read(item.text) as readonly unknown[];
				return first === undefined ? [] : [leading(first as never, undefined, undefined, preface), ...rest];
			}
			case 'exportFrom':
				return [leading(exportFromOf(item) as never, undefined, undefined, preface)];
			case 'constant':
				return [leading(constantOf(item) as never, item.comment, undefined, preface)];
			case 'typeAlias':
				return [leading(alias(item) as never, item.comment, item.doc, preface)];
			case 'interface':
				return [leading(declaredInterface(item) as never, item.comment, item.doc, preface)];
			case 'enum':
				return [leading(enumeration(item) as never, item.comment, undefined, preface)];
			case 'namespace':
				return [leading(namespace(item) as never, item.comment, item.doc, preface)];
			case 'lookupTable':
				return [leading(lookupTable(item) as never, item.comment, item.doc, preface)];
			case 'kindNameReader':
				return [leading(kindNameReader(item) as never, item.comment, undefined, preface)];
			case 'builderNamespace':
				return [leading(namespaceFunction(item) as never, item.comment, undefined, preface)];
		}
	};
	const statements = items.flatMap((item, index) => (isTypesItem(item) ? statementsOf(item, index === 0 ? [header()] : []) : other(item)));
	return { root: t.program({ statements: statements as Statements }), diagnostics: [] };
}
