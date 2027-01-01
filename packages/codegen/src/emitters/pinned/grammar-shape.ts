import type { GrammarShapeEmitInput, Json } from '../inputs/grammar-shape.ts';
import { codeKit, pinnedGapsOf, type B, type Expression } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitGrammarShape(builders: B, input: GrammarShapeEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, str, num, obj, typeImported, specifier } = codeKit(t, kinds);
	const value = (json: Json): Expression => {
		if (typeof json === 'string') return str(json);
		if (typeof json === 'number') return json < 0 ? t.unaryExpression({ operator: '-', argument: num(-json) }) : num(json);
		if (typeof json === 'boolean') return json ? t.true : t.false;
		if (json === null) return t.null;
		if (Array.isArray(json)) return t.array(...json.map(value));
		return obj(Object.entries(json).map(([key, held]) => [key, value(held)]));
	};
	const declarator = t.variableDeclaratorPlain({
		name: input.constName,
		value: t.satisfiesExpression({ expression: t.asExpression({ expression: value(input.shape), type: 'const' }), type: 'GrammarJson' })
	});
	const root = t.program({
		statements: [
			typeImported('@semmetree/model/grammar-json', specifier('GrammarJson')),
			t.exportStatementDefaultDeclaration({ content: t.lexicalDeclaration({ kind: 'const', declarators: [declarator] }) }),
			t.exportStatementDefaultDeclaration({ content: t.typeAliasDeclaration({ name: input.typeName, value: t.typeQuery({ expression: id(input.constName) }) }) })
		]
	});
	return { root, diagnostics: [] };
}
