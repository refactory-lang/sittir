import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { StructureRow } from '@semmetree/types';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import { runLooseText, type BuilderCall } from '../src/__tests__/helpers/loose-module.ts';
import { allGrammars, grammarPackageDir, nodeModelPath } from '../src/grammars.ts';

const imported = (grammar: string, file: string): Promise<Record<string, unknown>> => import(pathToFileURL(join(grammarPackageDir(grammar), 'src', file)).href);
const holds = (args: readonly unknown[], key: string, value: unknown): boolean => args.some((arg) => typeof arg === 'object' && arg !== null && (arg as Readonly<Record<string, unknown>>)[key] === value);

describe.each(allGrammars())('the option keys of %s have one source', (grammar) => {
	it('hands the strict builder every option key a structure row names, given in a config', async () => {
		const { structure } = (await imported(grammar, 'utils.ts')) as { readonly structure: Readonly<Record<string, StructureRow>> };
		const { TSKindId } = (await imported(grammar, 'kinds.ts')) as { readonly TSKindId: Readonly<Record<string, number>> };
		const refusedWords = await imported(grammar, 'refused-words.ts').catch(() => ({}));
		const model = JSON.parse(readFileSync(nodeModelPath(grammar, NODE_MODEL_FILE), 'utf8')) as NodeModelRecord;
		const coercers = new Map(model.nodes.flatMap(({ kind, coercer }) => (coercer === undefined ? [] : [[kind, coercer] as const])));
		const loose = runLooseText(readFileSync(join(grammarPackageDir(grammar), 'src/factories/coerce.ts'), 'utf8'), refusedWords, { kinds: TSKindId });
		const unread = Object.values(structure).flatMap(({ kind, options }) => {
			const coercer = coercers.get(kind);
			return coercer === undefined ? [] : (options ?? []).filter((key) => {
				const given = `${kind}.${key}`;
				const { args } = loose[coercer]!({ [key]: given }) as BuilderCall;
				return !holds(args, key, given);
			}).map((key) => `${kind}.${key}`);
		});
		expect(unread).toEqual([]);
	});
});
