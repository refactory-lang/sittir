import { runPinned } from '../../bindings/read.ts';
import { emitMessage } from '../../emit-generated.ts';
import type { RustRenderModuleParts } from '../render-module.ts';

export async function nodeRsText({ nodeInput }: Pick<RustRenderModuleParts, 'nodeInput'>, slot?: string): Promise<string> {
	const { text, diagnostics } = await runPinned('emit', { module: 'src/render/node.rs', input: nodeInput }, slot);
	if (text === undefined) throw new Error(`node.rs was not written:\n${diagnostics.map(emitMessage).join('\n')}`);
	return text;
}
