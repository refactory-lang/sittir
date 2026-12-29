import type { ConstsEmitInput } from '../inputs/consts-options.ts';
import { codeKit, pinnedGapsOf, type B, type Built, type Expression } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitConsts(builders: B, input: ConstsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str, typeRef, doc, header } = codeKit(t, kinds);
	const exported = (content: Built<B['lexicalDeclaration']> | Built<B['enumDeclaration']>) => t.exportStatementDefaultDeclaration({ content });
	const constant = (name: string, value: Expression, type?: Parameters<B['typeAnnotation']>[0]) =>
		exported(t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })] }));
	const innerSites = constant(
		'INNER_SITES',
		t.newExpression({ callee: 'Set', typeArguments: t.typeArguments(kinds.StringKeyword), arguments: t.arguments(t.array(...input.innerKinds.map(str))) }),
		typeRef('ReadonlySet', 'string')
	).$trivia.leading(doc('The kinds whose template renders an inner side, where an empty node of the kind holds its trivia.'), '\n');
	const root = t.program({ statements: [innerSites.$trivia.leading(header())] });
	return { root, diagnostics: [] };
}
