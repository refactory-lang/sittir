import type { HintBody, HintLeaf, OptionArm, OptionsEmitInput } from '../inputs/consts-options.ts';
import { codeKit, pinnedGapsOf, type B, type Built, type TypeNode, type UnionArm } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

const armsOf = (hint: HintBody | HintLeaf): readonly OptionArm[] => ('members' in hint ? hint.members.flatMap((member) => armsOf(member.hint)) : 'arms' in hint ? hint.arms : []);

export function emitOptions(builders: B, input: OptionsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str, header, typeRef, typeImported, specifier, literal, id, union } = codeKit(t, kinds);
	const arms = input.labels.flatMap((label) => armsOf(label.body));
	const usesKindIds = arms.some((arm) => arm.form === 'kind');
	const usesDelimiters = arms.some((arm) => arm.form === 'delimiter');
	const exported = (content: Built<B['typeAliasDeclaration']> | Built<B['interfaceDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const unionOrNever = (types: readonly UnionArm[]): TypeNode => (types.length === 0 ? kinds.NeverKeyword : union(types));
	const qualified = (qualifier: string, name: string) => t.qualifiedIdentifier({ qualifier, name });
	const armType = (arm: OptionArm): UnionArm => {
		switch (arm.form) {
			case 'kind':
				return qualified('TSKindId', arm.member) as unknown as UnionArm;
			case 'nameless':
				return t.literalType(t.number.decimal(String(arm.id)));
			case 'blank':
				return t.literalType(t.null);
			default: {
				const [qualifier, name] = arm.text.split('.') as [string, string];
				return qualified(qualifier, name) as unknown as UnionArm;
			}
		}
	};
	const hintType = (hint: HintBody | HintLeaf): TypeNode => {
		if ('members' in hint) return t.objectType.curly({ members: hint.members.map((member) => t.propertySignature({ readonly: true, name: member.key, optional: true, type: t.typeAnnotation(hintType(member.hint)) })) });
		return 'alias' in hint ? hint.alias : unionOrNever(hint.arms.map(armType));
	};
	const spelled = (texts: readonly string[]): TypeNode => unionOrNever(texts.map(literal));
	const kindIds = [...(usesKindIds ? ['TSKindId'] : []), 'WhitespaceKindId', 'LayoutKindId'];
	const imports = [
		typeImported('@semmetree/types', specifier('DerivedOptions')),
		...(usesDelimiters ? [t.importStatement.clauseFrom({ importClause: t.importClause(t.namedImports(specifier('Delimiter'))), source: str('@semmetree/common/utils') })] : []),
		typeImported('./types.js', ...kindIds.map(specifier)),
		t.importStatement.clauseFrom({ typeOnly: true, importClause: t.importClause(t.namespaceImport(id('T'))), source: str('./types.js') })
	];
	const [first, ...rest] = imports;
	const width = input.width ? [t.literalType(t.true)] : [];
	const root = t.program({
		statements: [
			first!.$trivia.leading(header()),
			...rest,
			t.exportStatementDefaultFrom.clauseFrom({ typeOnly: true, exportClause: t.exportClause(t.exportSpecifier({ name: 'WhitespaceKindId' }), t.exportSpecifier({ name: 'LayoutKindId' })) }),
			exported(t.typeAliasDeclaration({ name: 'IndentChar', value: spelled(input.indentChars) })),
			exported(t.typeAliasDeclaration({ name: 'LineEnding', value: spelled(input.newlineArms) })),
			exported(
				t.interfaceDeclaration({
					name: 'LabelOptions',
					body: t.interfaceBody.curly({ members: input.labels.map((label) => t.propertySignature({ readonly: true, name: label.key, optional: true, type: t.typeAnnotation(hintType(label.body)) })) })
				})
			).$trivia.leading(t.comment.line('/ The virtual kinds the grammar declares beside its node kinds, by the sites bound to them.'), '\n'),
			exported(
				t.typeAliasDeclaration({
					name: 'Options',
					value: t.andTypeExpression(typeRef('DerivedOptions', qualified('T', 'OptionsHintMap') as unknown as TypeNode, 'IndentChar', 'LineEnding', ...width), 'LabelOptions')
				})
			)
		]
	});
	return { root, diagnostics: [] };
}
