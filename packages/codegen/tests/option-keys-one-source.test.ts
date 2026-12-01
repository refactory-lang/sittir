import { describe, expect, it } from 'vitest';
import { structure as typescriptStructure } from '../../typescript/src/utils.ts';
import { structure as pythonStructure } from '../../python/src/utils.ts';
import { structure as rustStructure } from '../../rust/src/utils.ts';
import { structure as scmStructure } from '../../scm/src/utils.ts';
import { structure as regexStructure } from '../../regex/src/utils.ts';
import { KIND_NAMES as typescriptNames } from '../../typescript/src/types.ts';
import { KIND_NAMES as pythonNames } from '../../python/src/types.ts';
import { KIND_NAMES as rustNames } from '../../rust/src/types.ts';
import { KIND_NAMES as scmNames } from '../../scm/src/types.ts';
import { KIND_NAMES as regexNames } from '../../regex/src/types.ts';
import { _optionKeys as typescriptKeys } from '../../typescript/src/factories/coerce.ts';
import { _optionKeys as pythonKeys } from '../../python/src/factories/coerce.ts';
import { _optionKeys as rustKeys } from '../../rust/src/factories/coerce.ts';
import { _optionKeys as scmKeys } from '../../scm/src/factories/coerce.ts';
import { _optionKeys as regexKeys } from '../../regex/src/factories/coerce.ts';

const grammars = [
	['typescript', typescriptStructure, typescriptNames, typescriptKeys],
	['python', pythonStructure, pythonNames, pythonKeys],
	['rust', rustStructure, rustNames, rustKeys],
	['scm', scmStructure, scmNames, scmKeys],
	['regex', regexStructure, regexNames, regexKeys]
] as const;

describe.each(grammars)('the option keys of %s have one source', (_name, structure, names, optionKeys) => {
	it('gives each structure row the keys its coercer routes', () => {
		const rows = Object.values(structure).filter((row) => (row.options?.length ?? 0) > 0);
		for (const row of rows) {
			const routed = optionKeys[row.kind];
			if (routed !== undefined) expect(row.options, row.kind).toEqual(routed);
		}
		for (const [kind, keys] of Object.entries(optionKeys)) {
			const row = Object.values(structure).find((candidate) => candidate.kind === kind);
			if (row !== undefined) expect(row.options ?? [], kind).toEqual(keys);
		}
		expect(names.size).toBeGreaterThan(0);
	});
});
