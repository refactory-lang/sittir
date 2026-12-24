import type { ConstsEmitInput } from '../inputs/consts-options.ts';
import { codeKit, pinnedGapsOf, type B, type Built } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitConsts(builders: B, input: ConstsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str, key, obj, objectOf, typeRef, typeImported, specifier, doc, header, num, binary } = codeKit(t, kinds);
	const exported = (content: Built<B['lexicalDeclaration']> | Built<B['enumDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const constant = (name: string, value: Parameters<typeof obj>[0][number][1], type?: Parameters<B['typeAnnotation']>[0]) =>
		exported(t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })] }));
	const interiors = objectOf(
		input.interiors.map(({ kind, regex, slots }) =>
			t.pair({
				key: key(kind),
				value: obj([
					['regex', str(regex)],
					['slots', t.array(...slots.map(({ name, propertyName, flag }) => obj([['name', str(name)], ['propertyName', str(propertyName)], ...(flag === undefined ? [] : [['flag', t.true] as const])])))]
				])
			})
		)
	);
	const tokenInteriors = constant(
		'TOKEN_INTERIORS',
		t.satisfiesExpression({
			expression: t.asExpression({ expression: interiors, type: 'const' }),
			type: t.objectType.curly({ members: [t.indexSignature({ readonly: true, name: 'kind', indexType: kinds.StringKeyword, type: t.typeAnnotation('TokenInterior') })] })
		})
	).$trivia.leading(doc('Slot structure of every token whose lexed text carries literal affixes, flags or enums around its content.'), '\n');
	const innerSites = constant(
		'INNER_SITES',
		t.newExpression({ callee: 'Set', typeArguments: t.typeArguments(kinds.StringKeyword), arguments: t.arguments(t.array(...input.innerKinds.map(str))) }),
		typeRef('ReadonlySet', 'string')
	).$trivia.leading(doc('The kinds whose template renders an inner side, where an empty node of the kind holds its trivia.'), '\n');
	const bitflags = input.bitflags.map(({ name, kind, field, none, members }) => {
		const [head, ...tail] = [...(none ? [t.enumAssignment({ name: 'None', value: num(0) })] : []), ...members.map((member) => t.enumAssignment({ name: member.name, value: binary(num(1), '<<', num(member.shift)) }))];
		return exported(t.enumDeclaration({ name, body: t.enumBody(t.enumBodyElements(head!, ...tail)) })).$trivia.leading(doc(`Bitflag set for \`${kind}.${field}\`.`), '\n');
	});
	const [first, ...rest] = [...(input.interiors.length > 0 ? [typeImported('@sittir/common/utils', specifier('TokenInterior')), tokenInteriors] : []), innerSites, ...bitflags];
	const root = t.program({ statements: [first!.$trivia.leading(header()), ...rest] });
	return { root, diagnostics: [] };
}
