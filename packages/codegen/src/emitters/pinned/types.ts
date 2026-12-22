import type { EnumItem, InterfaceItem, KindNameReaderItem, LookupTableItem, NamespaceItem, TypeAliasItem, TypesEmitInput, TypesItem } from '../inputs/types.ts';
import type { KindRefInput } from '../inputs/guards.ts';
import { codeKit, pinnedGapsOf, stringOf, type B } from './code.ts';
import type { PinnedKinds, PinnedRead } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { literalType, objectType, typeIdentifier, unionType, verbatimTypeTexts } from '../type-expression.ts';
import { signatureOf, typeNodeOf, type OperandPosition, type VerbatimTypes } from './type-expression.ts';

type Statements = NonNullable<Parameters<B['program']>[0]>['statements'];

export function emitTypes(builders: B, input: TypesEmitInput, pin: string, kinds: PinnedKinds, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const pending = new Map<string, unknown[]>();
	const texts = input.items.flatMap((item) => (item.kind === 'typeAlias' ? verbatimTypeTexts(item.type) : item.kind === 'interface' ? verbatimTypeTexts(objectType(item.members)) : item.kind === 'namespace' ? item.members.flatMap((member) => verbatimTypeTexts(member.type)) : []));
	if (texts.length > 0) {
		const declared = read(texts.map((text, index) => `type _${index} = ${text};`).join('\n')) as readonly { value(): unknown }[];
		texts.forEach((text, index) => pending.set(text, [...(pending.get(text) ?? []), declared[index]!.value()]));
	}
	const groupedKinds: Record<OperandPosition, ReadonlySet<number>> = {
		element: new Set([kinds.UnionType, kinds.IntersectionType, kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType, kinds.ReadonlyType]),
		union: new Set([kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType]),
		intersection: new Set([kinds.UnionType, kinds.FunctionType, kinds.ConstructorType, kinds.ConditionalType])
	};
	const verbatim: VerbatimTypes = {
		read: (text) => pending.get(text)!.shift() as ReturnType<VerbatimTypes['read']>,
		groups: (node, position) => typeof node !== 'string' && groupedKinds[position].has(node.$type)
	};
	const comment = (node: { readonly $trivia: { leading(...comments: ReturnType<B['comment']['line']>[]): unknown } }, lines: readonly string[] | undefined) =>
		lines === undefined || lines.length === 0 ? node : (node.$trivia.leading(...lines.map((line) => t.comment.line(` ${line}`))) as typeof node);
	const alias = (item: TypeAliasItem) => {
		const declaration = t.typeAliasDeclaration({ name: item.name, value: typeNodeOf(t, item.type, verbatim) });
		return item.exported ? t.exportStatementDefaultDeclaration({ content: declaration }) : declaration;
	};
	const declaredInterface = (item: InterfaceItem) =>
		t.exportStatementDefaultDeclaration({ content: t.interfaceDeclaration({ name: item.name, body: t.interfaceBody.curly({ members: item.members.map((member) => signatureOf(t, member, verbatim)) }) }) });
	const enumeration = (item: EnumItem) => {
		const [first, ...rest] = item.members.map((member) => t.enumAssignment({ name: member.name, value: stringOf(t, member.value) }));
		return t.exportStatementDefaultDeclaration({ content: t.enumDeclaration({ name: item.name, body: first === undefined ? t.enumBody() : t.enumBody(t.enumBodyElements({ delimiter: 0 }, first, ...rest)) }) });
	};
	const { id, dot, num, str, ret, doc, typeRef } = codeKit(t);
	const lookupTable = (item: LookupTableItem) => {
		const entries = item.entries.map(([key, text]) => t.array(num(key), str(text)));
		const table = t.lexicalDeclaration({
			kind: 'const',
			declarators: [t.variableDeclaratorPlain({ name: item.name, type: t.typeAnnotation(typeRef('ReadonlyMap', 'number', 'string')), value: t.newExpression({ function: 'Map', arguments: t.arguments(t.array(...entries)) }) })]
		});
		const exported = t.exportStatementDefaultDeclaration({ content: table });
		return item.doc === undefined ? exported : exported.$trivia.leading(doc(item.doc));
	};
	const kindNameReader = (item: KindNameReaderItem) => {
		const cases = item.cases.map((entry) => t.switchCase({ labels: str(entry.name), statements: [ret(kindValue(entry.ref))] }));
		const unknown = t.switchDefault({ statements: [t.throwStatement(t.newExpression({ function: 'TypeError', arguments: t.arguments(t.templateString(t.templateChars('unknown kind name '), t.templateSubstitution(id('kindName')))) }))] });
		return t.exportStatementDefaultDeclaration({
			content: t.functionDeclaration({
				name: item.name,
				parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'kindName', type: t.typeAnnotation('string') }))),
				returnType: t.typeAnnotation(typeNodeOf(t, unionType([typeIdentifier('TSKindId'), ...item.nameless.map((id) => literalType(id))]))),
				body: t.statementBlock(t.switchStatement({ value: t.parenthesizedExpression.sequence(id('kindName')), body: t.switchBody(...cases, unknown) }))
			})
		});
	};
	const kindValue = (ref: KindRefInput) => ('id' in ref ? num(ref.id) : dot(id('TSKindId'), ref.member));
	const namespace = (item: NamespaceItem) => t.exportStatementDefaultDeclaration({ content: t.internalModule({ name: item.name, body: t.statementBlock(...item.members.map(alias)) }) });
	const statementsOf = (item: TypesItem): readonly unknown[] => {
		switch (item.kind) {
			case 'verbatim':
				return [...read(item.text)];
			case 'typeAlias':
				return [comment(alias(item) as never, item.comment)];
			case 'interface':
				return [comment(declaredInterface(item) as never, item.comment)];
			case 'enum':
				return [comment(enumeration(item) as never, item.comment)];
			case 'namespace':
				return [comment(namespace(item) as never, item.comment)];
			case 'lookupTable':
				return [comment(lookupTable(item) as never, item.comment)];
			case 'kindNameReader':
				return [comment(kindNameReader(item) as never, item.comment)];
		}
	};
	return { root: t.program({ statements: input.items.flatMap(statementsOf) as Statements }), diagnostics: [] };
}
