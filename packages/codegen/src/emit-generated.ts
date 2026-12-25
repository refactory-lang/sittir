import { format as oxfmtFormat } from 'oxfmt';
import { emitModule } from './bindings/read.ts';
import { GrammarDiagnosticError } from './compiler/diagnostics/grammar-diagnostics.ts';
import type { GrammarDiagnostic } from '@sittir/model/diagnostics';
import { OXFMT_EFFECTIVE_CONFIG } from './oxfmt-config.ts';
import { assertAsciiSource } from './util/generated-source.ts';
import type { EmitDiagnostic, EmitModule, EmitRequest } from './emitters/inputs/index.ts';

export interface Emitted {
	readonly text: string;
	readonly diagnostics: readonly EmitDiagnostic[];
}

export const emitMessage = ({ module, path, slot, message }: EmitDiagnostic): string => `${path === undefined ? module : `${path}${slot === undefined ? '' : `.${slot}`}`}: ${message}`;

export async function emitGenerated<M extends EmitModule>(grammar: string, request: EmitRequest<M>): Promise<Emitted> {
	const { text, diagnostics } = await emitModule(grammar, request);
	const gaps = diagnostics.filter(({ code }) => code === 'emit-pinned-gap');
	if (gaps.length > 0) {
		const blocked = gaps.map((gap): GrammarDiagnostic => ({ scope: 'grammar', grammar, code: gap.code, severity: 'error', canProceed: false, message: emitMessage(gap) }));
		throw new GrammarDiagnosticError(blocked, blocked);
	}
	if (text === undefined) throw new Error(`the emitter of ${request.module} returned no text and reported no pinned gap`);
	return { text, diagnostics };
}

export async function formattedSource(path: string, source: string): Promise<string> {
	const formatted = await oxfmtFormat(path, source, OXFMT_EFFECTIVE_CONFIG);
	if (formatted.errors.length > 0) throw new Error(`oxfmt failed to format ${path}`);
	assertAsciiSource(path, formatted.code);
	return formatted.code;
}
