import { describe, expect, it } from 'vitest';
import * as api from '@semmetree/python/api';

describe('an object builder called with no engine in scope', () => {
	it('says how to build', async () => {
		const builders = (await api.hooks.objects()) as { readonly buildArgumentList: () => unknown };
		expect(() => builders.buildArgumentList()).toThrow('a builder runs only inside an engine: build through engine.build');
	});
});
