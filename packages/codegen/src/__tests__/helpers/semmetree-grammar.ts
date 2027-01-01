import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { evaluate } from '../../dsl/evaluate.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import type { ProjectedGrammar } from '../../dsl/verbs/effects.ts';
import { EMPTY_CONFLICT_RESOLUTIONS } from '../../dsl/conflict-resolutions.ts';
import { type ConflictResolutionsFile } from '@semmetree/model/conflict-resolutions';
import { layerPath, type GrammarLayer } from '../../grammars.ts';
import { BINDINGS_MODULE, GRAMMAR_ENTRY } from '@semmetree/model/grammars';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

const DSL = JSON.stringify(resolve(__dirname, '../../dsl/index.ts'));
const DSL_AUTHORING = JSON.stringify(resolve(__dirname, '../../dsl/dsl-authoring.ts'));

export interface FixtureLayers {
	readonly bindings?: string;
	readonly renames?: Readonly<Record<string, string>>;
	readonly layer?: GrammarLayer;
}

export function writeSemmetreeGrammarPackage(
	dir: string,
	baseModule: string,
	name: string,
	config = '',
	resolutions: ConflictResolutionsFile = EMPTY_CONFLICT_RESOLUTIONS,
	{ bindings, renames = {} }: Omit<FixtureLayers, 'layer'> = {}
): void {
	mkdirSync(join(dir, '.smtree'), { recursive: true });
	writeFileSync(join(dir, '.smtree', 'resolutions.json'), JSON.stringify(resolutions));
	writeFileSync(
		join(dir, GRAMMAR_ENTRY),
		`import base from ${JSON.stringify(baseModule)};\nimport resolutions from './.smtree/resolutions.json' with { type: 'json' };\nimport { enrich, wire, edit, replace, copy, field, alias, variant, arm, refine, preference, reauthored, role, group } from ${DSL};\nimport { merge } from ${DSL_AUTHORING};\nexport default grammar(enrich(base), wire({ resolutions, ${name === '' ? '' : `name: '${name}', `}${config} }));\n`
	);
	if (bindings !== undefined)
		writeFileSync(
			join(dir, BINDINGS_MODULE),
			`import semmetree from './${GRAMMAR_ENTRY}';\nimport { enrich, wire, edit, replace, copy, field, alias, variant, refine, lead, match, narrow, regex } from ${DSL};\nimport { merge } from ${DSL_AUTHORING};\nexport const renames = ${JSON.stringify(renames)};\nexport default grammar(enrich(semmetree), wire({ ${bindings} }));\n`
		);
}

export async function evaluateSemmetreeGrammar(
	baseModule: string,
	name: string,
	config = '',
	resolutions: ConflictResolutionsFile = EMPTY_CONFLICT_RESOLUTIONS,
	{ layer = 'top', ...layers }: FixtureLayers = {}
): Promise<ProjectedGrammar<RawGrammar>> {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-grammar-'));
	try {
		writeSemmetreeGrammarPackage(dir, baseModule, name, config, resolutions, layers);
		return await evaluate(layerPath({ dir }, layer), NO_FILE_TYPES);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
