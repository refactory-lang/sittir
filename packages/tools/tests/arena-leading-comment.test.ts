import { afterAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { disposeNativeEngines, useValidationNodeStorage } from '../src/validate/common.ts';
import { validateFactoryStorage } from '../src/validate/factory-storage.ts';

afterAll(async () => {
	await disposeNativeEngines();
	useValidationNodeStorage('object');
});

describe('a built record whose first child holds the comment before it', () => {
	it('is found behind the comment, as an object is', async () => {
		useValidationNodeStorage('arena');
		const { render } = await validateFactoryStorage('go');
		expect(render.errors.filter(({ entry }) => entry === 'Comments with asterisks')).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);
});
