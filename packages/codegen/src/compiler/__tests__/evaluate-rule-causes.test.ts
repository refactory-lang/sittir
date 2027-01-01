import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../../dsl/evaluate.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

describe('evaluate carries rule-cause declarations', () => {
	it('drains declared causes and lists bare bodies as undeclared', async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/rule-cause-grammar.ts'), NO_FILE_TYPES);
		expect(raw.ruleCauses).toEqual({
			a: { kind: 'reauthored', causes: [{ cause: 'alias-shape' }] },
			_helper: { kind: 'vocabulary' }
		});
		expect(raw.undeclaredRules).toEqual(['c']);
	});
});
