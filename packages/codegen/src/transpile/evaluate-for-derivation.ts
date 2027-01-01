import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { EvaluatedGrammar } from '../compiler/types.ts';
import { baseNamesOf } from '../dsl/bind.ts';
import { layerPath, type GrammarPackage } from '../grammars.ts';
import { sha256 } from '../util/content-hash.ts';
import type { UpstreamContext } from './derive-conflicts.ts';
import { treeSitterPruned, type TreeSitterGrammarDoc } from './prune-grammar-json.ts';
import { treeSitterCliVersion } from './tree-sitter-cli.ts';
import { canonical } from '@semmetree/model/evaluate-for-derivation';

export interface GrammarDerivationInputs extends UpstreamContext {
	readonly grammarHash: string;
	readonly ruleCount: number;
}

export interface DerivationInputs {
	readonly base: GrammarDerivationInputs;
	readonly bound: GrammarDerivationInputs;
}

export const DERIVATION_INPUTS_MARKER = '\u0000semmetree-derivation-inputs\u0000';

const PARSER_INPUT = ['rules', 'extras', 'externals', 'inline', 'supertypes', 'word', 'precedences', 'reserved'] as const satisfies readonly (keyof TreeSitterGrammarDoc)[];

export function grammarHash<G extends TreeSitterGrammarDoc>(evaluated: G, upstream: UpstreamContext, treeSitterVersion: string): string {
	const pruned: TreeSitterGrammarDoc = treeSitterPruned(evaluated).grammar;
	const parserInput = Object.fromEntries(PARSER_INPUT.map((key) => [key, pruned[key]]));
	return sha256(JSON.stringify(canonical({ parserInput, upstream, treeSitterVersion })));
}

export function derivationInputsOf(evaluated: EvaluatedGrammar): GrammarDerivationInputs {
	const records = evaluated.derivationRecords;
	if (records === undefined) throw new Error('evaluated grammar carries no derivation records: no layer pass built it');
	const upstream: UpstreamContext = {
		upstreamConflicts: records.upstreamConflicts,
		sourceEdges: records.sourceEdges,
		baseNames: baseNamesOf(evaluated.renamedFrom, evaluated.splitFrom)
	};
	return {
		grammarHash: grammarHash(evaluated, upstream, treeSitterCliVersion()),
		ruleCount: Object.keys(evaluated.rules).length,
		...upstream
	};
}

const requireFromHere = createRequire(import.meta.url);

export function evaluateForDerivation(pkg: Pick<GrammarPackage, 'dir'>): DerivationInputs {
	const layers = [layerPath(pkg, 'semmetree'), layerPath(pkg, 'top')];
	const child = spawnSync(
		process.execPath,
		['--import', pathToFileURL(requireFromHere.resolve('tsx')).href, fileURLToPath(new URL('./evaluate-for-derivation.child.ts', import.meta.url)), ...layers],
		{ encoding: 'utf8', maxBuffer: 1 << 28 }
	);
	if (child.error) throw child.error;
	const at = child.stdout.lastIndexOf(DERIVATION_INPUTS_MARKER);
	if (child.status !== 0 || at < 0) {
		throw new Error(`evaluating ${layers.join(' and ')} for conflict derivation failed (exit ${child.status}):\n${child.stderr}`);
	}
	return JSON.parse(child.stdout.slice(at + DERIVATION_INPUTS_MARKER.length)) as DerivationInputs;
}
