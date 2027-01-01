import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../evaluate.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

describe('patch sites are recorded', () => {
	it('records every edits: entry once, by owner kind, path and placeholder form', async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/patch-sites-grammar.ts'), NO_FILE_TYPES);
		expect(raw.patchSites).toEqual([
			{ ownerKind: 'host', path: '0', form: 'field', name: 'first', renames: ['a'] },
			{ ownerKind: 'host', path: '1', form: 'rule', name: 'helper' },
			{ ownerKind: 'pick', path: '1/0', form: 'variant', name: 'left' },
			{ ownerKind: 'pick', path: '1/1', form: 'variant', name: 'right' }
		]);
	});

	it("records each field a reauthored rule declares an upstream path moved to, as that path's field site", async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/reauthored-fields-grammar.ts'), NO_FILE_TYPES);
		expect(raw.patchSites).toEqual([{ ownerKind: 'host', path: '1/1', form: 'field', name: 'second' }]);
	});

	it('records the name of the field a field patch renames, on the variant that holds it', async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/renamed-variant-fields-grammar.ts'), NO_FILE_TYPES);
		expect(raw.patchSites?.filter((site) => site.form === 'field')).toEqual([
			{ ownerKind: 'host_long', path: '1', form: 'field', name: 'bounded', renames: ['left'] },
			{ ownerKind: 'host_short', path: '0', form: 'field', name: 'bounded', renames: ['left'] }
		]);
	});

	it('records a rename only where a field entry relabels a field, under its wrappers and across choice arms too, with the first name across edits at one site', async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/field-rename-sites-grammar.ts'), NO_FILE_TYPES);
		expect(raw.patchSites).toEqual([
			{ ownerKind: 'chained', path: '0', form: 'field', name: 'bounded', renames: ['left'] },
			{ ownerKind: 'picked', path: '0', form: 'field', name: 'bounded', renames: ['left', 'second'] },
			{ ownerKind: 'replaced', path: '0', form: 'literal' },
			{ ownerKind: 'wrapped', path: '0', form: 'field', name: 'bounded', renames: ['a'] }
		]);
	});

	it('keeps the first name when a later layer renames the field an earlier layer renamed at the same site', async () => {
		const raw = await evaluate(resolve(__dirname, '../../__tests__/fixtures/layered-rename-grammar.ts'), NO_FILE_TYPES);
		expect(raw.patchSites).toEqual([{ ownerKind: 'host', path: '0', form: 'field', name: 'bounded', renames: ['left'] }]);
	});
});
