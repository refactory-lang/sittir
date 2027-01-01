import { Delimiter } from '@semmetree/model/delimiter';
import type { KindsEmitInput } from '../inputs/kinds.ts';
import { codeKit, pinnedGapsOf, type B } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitKinds(builders: B, input: KindsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	if (!input.members.some(({ member }) => member === input.errorMember)) throw new Error(`the kinds input names the error member '${input.errorMember}', which is not among its members`);
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, num, header, typeImported, specifier } = codeKit(t, kinds);
	const [first, ...rest] = input.members.map(({ member, id: value }) => t.enumAssignment({ name: member, value: num(value) }));
	const enumeration = t.enumDeclaration({ name: 'TSKindId', body: first === undefined ? t.enumBody() : t.enumBody(t.enumBodyElements({ delimiter: Delimiter.None }, first, ...rest)) });
	const root = t.program({
		statements: [
			typeImported('@semmetree/common/error-kind', specifier('ERROR_KIND_ID')).$trivia.leading(header()),
			t.exportStatementDefaultDeclaration({ content: enumeration }),
			t.expressionStatement(call(dot(id('Object'), 'freeze'), id('TSKindId'))),
			t.expressionStatement(
				t.unaryExpression({
					operator: 'void',
					argument: t.parenthesizedExpression.sequence(t.satisfiesExpression({ expression: dot(id('TSKindId'), input.errorMember), type: t.typeQuery({ expression: id('ERROR_KIND_ID') }) }))
				})
			)
		]
	});
	return { root, diagnostics: [] };
}
