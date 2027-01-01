import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GRAMMAR_ENTRY } from '@semmetree/model/grammars';
import { grammarPackages } from '../../grammars.ts';
import { evaluateDsl } from '../../dsl/evaluate.ts';
import { ENRICHED_SHAPE_FILE, emitEnrichedShapeSource, enrichedShapeFile } from '../emit-grammar-shape.ts';

describe('enriched shapes are derived from the base the first layer edits', () => {
	for (const pkg of grammarPackages()) {
		it(`${pkg.name}: ${ENRICHED_SHAPE_FILE} matches a fresh emit of its layer's base`, async () => {
			const evaluated = await evaluateDsl(join(pkg.dir, GRAMMAR_ENTRY));
			expect(evaluated.firstLayerBase, `${pkg.name}: the evaluated layer carries its base`).toBeDefined();
			expect(readFileSync(enrichedShapeFile(pkg), 'utf8')).toBe(await emitEnrichedShapeSource(pkg, evaluated.firstLayerBase!));
		}, 180_000);
	}
});
