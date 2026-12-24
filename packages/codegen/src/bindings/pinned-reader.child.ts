import { createInterface } from 'node:readline';
import { BindingsSyntaxError } from './facts.ts';
import { bindingPatternsInProcess, readBindingsInProcess, roundTripBindingsInProcess } from './pinned-reader.ts';
import { rebuildFileInProcess } from './pinned-rebuild.ts';
import { exportedStringsInProcess } from './pinned-typescript.ts';
import { vocabularyDeclaredInProcess, vocabularyFeatureIndexInProcess } from './pinned-vocabulary.ts';
import type { EmitOutput, EmitRequest } from '../emitters/inputs/index.ts';
import { EMITTERS_ENTRY, PINNED_READER_MARKER, pinnedLine, type PinnedInput, type PinnedOutput, type PinnedReaderMode, type PinnedReaderReply, type PinnedReaderRequest } from './read.ts';

interface Emitters {
	readonly emitInProcess: (request: EmitRequest) => Promise<EmitOutput>;
}

const READS: { readonly [M in PinnedReaderMode]: (input: PinnedInput<M>) => Promise<PinnedOutput<M>> } = {
	facts: readBindingsInProcess,
	patterns: bindingPatternsInProcess,
	roundTrip: roundTripBindingsInProcess,
	vocabularyDeclared: vocabularyDeclaredInProcess,
	vocabularyFeatureIndex: vocabularyFeatureIndexInProcess,
	exportedStrings: exportedStringsInProcess,
	rebuildFile: rebuildFileInProcess,
	emit: async (request) => ((await import(EMITTERS_ENTRY.href)) as Emitters).emitInProcess(request)
};

const run = <M extends PinnedReaderMode>({ mode, input }: PinnedReaderRequest<M>): Promise<PinnedOutput<M>> => READS[mode](input);

async function answer(request: PinnedReaderRequest): Promise<PinnedReaderReply> {
	const { id } = request;
	try {
		return { id, value: await run(request) };
	} catch (error) {
		if (error instanceof BindingsSyntaxError) return { id, syntaxLines: error.lines };
		return { id, error: error instanceof Error ? (error.stack ?? error.message) : String(error) };
	}
}

let queue = Promise.resolve();
createInterface({ input: process.stdin })
	.on('line', (line) => {
		const request = JSON.parse(line) as PinnedReaderRequest;
		queue = queue.then(async () => {
			process.stdout.write(`${PINNED_READER_MARKER}${pinnedLine(await answer(request))}`);
		});
	})
	.on('close', () => {
		void queue.then(() => process.exit(0));
	});
