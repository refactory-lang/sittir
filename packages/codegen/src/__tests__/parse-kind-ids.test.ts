import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compiler/compile.ts';
import { loadPackageIdTables } from '../compiler/generated-metadata.ts';
import { grammarPackage } from '../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';

const GRAMMARS = ['rust', 'typescript', 'python', 'regex', 'scm'];

interface ParseIdValue {
	readonly parseKindId?: number;
	readonly parseKind?: { readonly name: string };
	readonly storageKindId?: number;
	readonly storageKind?: string;
}

function valuesOf(node: unknown): ParseIdValue[] {
	const slots = (node as { readonly slots?: readonly { readonly values?: readonly ParseIdValue[] }[] }).slots ?? [];
	return slots.flatMap((slot) => slot.values ?? []);
}

describe('parse-kind-ids: every slot parseKindId is the parser symbol map shown id', () => {
	for (const grammar of GRAMMARS) {
		it(
			grammar,
			async () => {
				const pkg = grammarPackage(grammar);
				const tables = await loadPackageIdTables(pkg);
				const { nodeMap } = await compileGrammar({ package: pkg, generatedIdTables: tables });
				const folded = new Map<number, number>();
				for (const [shown, raws] of tables.folds) for (const raw of raws) if (raw !== shown) folded.set(raw, shown);
				const publicOf = (id: number): number => folded.get(id) ?? id;

				const notPublic: string[] = [];
				const storageMismatch: string[] = [];
				for (const [kind, node] of nodeMap.nodes) {
					for (const value of valuesOf(node)) {
						const p = value.parseKindId;
						if (p === undefined) continue;
						if (folded.has(p)) notPublic.push(`${kind}: parseKindId ${p} is folded to ${folded.get(p)}`);
						if (value.parseKind?.name === value.storageKind && value.storageKindId !== undefined && p !== publicOf(value.storageKindId)) {
							storageMismatch.push(`${kind}: parseKindId ${p}, storage ${value.storageKindId} public ${publicOf(value.storageKindId)}`);
						}
					}
				}
				expect(notPublic, `${grammar} slot parse ids the symbol map folds away:\n${notPublic.join('\n')}`).toEqual([]);
				expect(storageMismatch, `${grammar} slot parse ids off their storage:\n${storageMismatch.join('\n')}`).toEqual([]);
			},
			FULL_PIPELINE_TIMEOUT
		);
	}
});
