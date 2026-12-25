import type { RefusedWordsEmitInput } from '../inputs/refused-words.ts';
import { codeKit, pinnedGapsOf, type B } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitRefusedWords(builders: B, { lists }: RefusedWordsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, str, ret, block, paren, header, constant, union } = codeKit(t, kinds);
	const [first, ...rest] = lists.map(({ name, words }) => {
		const cases = [...Map.groupBy(words, ([, reason]) => reason)].flatMap(([reason, held]) => held.map(([text], i) => t.switchCase({ labels: str(text), statements: i === held.length - 1 ? [ret(str(reason))] : [] })));
		const refused = t.arrowFunction.callSignature({
			parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'text', type: t.typeAnnotation(kinds.StringKeyword) }))),
			returnType: t.typeAnnotation(union([kinds.StringKeyword, t.literalType(t.undefined)])),
			body: block(t.switchStatement({ value: paren(id('text')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(id('undefined'))] })) }))
		});
		return t.exportStatementDefaultDeclaration({ content: constant(name, refused) });
	});
	if (first === undefined) throw new Error('the refused words name no list');
	return { root: t.program({ statements: [first.$trivia.leading(header()), ...rest] }), diagnostics: [] };
}
