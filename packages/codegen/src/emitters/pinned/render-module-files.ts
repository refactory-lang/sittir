import { generatedNotice } from '../../util/generated-source.ts';
import type { RenderHashEmitInput } from '../inputs/render-module.ts';
import { codeKit, pinnedGapsOf, type B } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';

const headed = (t: B, grammar: string, ...lines: readonly string[]) => {
	const [head, ...rest] = [...generatedNotice(grammar), '', ...lines].map((line) => t.comment.line(line === '' ? '' : ` ${line}`));
	return [head!, ...rest.flatMap((line) => ['\n', line]), '\n\n'] as const;
};

export function emitHashTs(builders: B, input: RenderHashEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { str } = codeKit(t, kinds);
	const declaration = t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name: 'RENDER_MODULE_HASH', value: str(input.hash) })] });
	const exported = t.exportStatementDefaultDeclaration({ content: declaration });
	const root = t.program({
		statements: [
			exported.$trivia.leading(
				...headed(
					t,
					input.grammar,
					`Companion to ${input.renderDir}/hash.rs; the two must agree at`,
					'runtime for the native backend to be picked. A mismatch means the native',
					'binary predates the last regeneration.'
				)
			)
		]
	});
	return { root, diagnostics: [] };
}
