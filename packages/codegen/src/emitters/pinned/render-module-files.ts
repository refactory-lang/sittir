import { generatedNotice } from '../../util/generated-source.ts';
import type { RecordPlace } from '../record-layout.ts';
import type { RecordsEmitInput, RenderHashEmitInput } from '../inputs/render-module.ts';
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

export function emitRecords(builders: B, input: RecordsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { num, obj } = codeKit(t, kinds);
	const exported = (name: string, value: Parameters<typeof obj>[0][number][1]) =>
		t.exportStatementDefaultDeclaration({ content: t.lexicalDeclaration({ kind: 'const', declarators: [t.variableDeclaratorPlain({ name, value })] }) });
	const place = (at: RecordPlace) =>
		obj([
			['word', num(at.word)],
			...('count' in at ? [['count', t.true] as const] : []),
			...('bit' in at ? [['bit', num(at.bit)] as const] : []),
			...('run' in at && at.run ? [['run', t.true] as const] : [])
		]);
	const records = obj(input.records.map(({ name, words, places }) => [name, obj([['words', num(words)], ...places.map((at) => [at.field, place(at)] as const)])] as const));
	const root = t.program({
		statements: [
			exported('RECORD_HEADER_WORDS', num(input.headerWords)).$trivia.leading(...headed(t, input.grammar, `Each node's record layout, as ${input.renderDir}/node.rs stamps it.`)),
			exported('records', t.asExpression({ expression: records, type: 'const' })).$trivia.leading('\n\n')
		]
	});
	return { root, diagnostics: [] };
}
