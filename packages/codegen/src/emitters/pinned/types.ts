import type { EnumItem, NamespaceItem, TypeAliasItem, TypesEmitInput, TypesItem } from '../inputs/types.ts';
import { codeKit, pinnedGapsOf, stringOf, type B } from './code.ts';
import type { PinnedRead } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { typeNodeOf } from './type-expression.ts';

type Statements = NonNullable<Parameters<B['program']>[0]>['statements'];

export function emitTypes(builders: B, input: TypesEmitInput, pin: string, _kinds: unknown, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const comment = (node: { readonly $trivia: { leading(...comments: ReturnType<B['comment']['line']>[]): unknown } }, lines: readonly string[] | undefined) =>
		lines === undefined || lines.length === 0 ? node : (node.$trivia.leading(...lines.map((line) => t.comment.line(` ${line}`))) as typeof node);
	const alias = (item: TypeAliasItem) => {
		const declaration = t.typeAliasDeclaration({ name: item.name, value: typeNodeOf(t, item.type) });
		return item.exported ? t.exportStatementDefaultDeclaration({ content: declaration }) : declaration;
	};
	const enumeration = (item: EnumItem) => {
		const [first, ...rest] = item.members.map((member) => t.enumAssignment({ name: member.name, value: stringOf(t, member.value) }));
		return t.exportStatementDefaultDeclaration({ content: t.enumDeclaration({ name: item.name, body: first === undefined ? t.enumBody() : t.enumBody(t.enumBodyElements({ delimiter: 0 }, first, ...rest)) }) });
	};
	const namespace = (item: NamespaceItem) => t.exportStatementDefaultDeclaration({ content: t.internalModule({ name: item.name, body: t.statementBlock(...item.members.map(alias)) }) });
	const statementsOf = (item: TypesItem): readonly unknown[] => {
		switch (item.kind) {
			case 'verbatim':
				return [...read(item.text)];
			case 'typeAlias':
				return [comment(alias(item) as never, item.comment)];
			case 'enum':
				return [comment(enumeration(item) as never, item.comment)];
			case 'namespace':
				return [comment(namespace(item) as never, item.comment)];
		}
	};
	return { root: t.program({ statements: input.items.flatMap(statementsOf) as Statements }), diagnostics: [] };
}
