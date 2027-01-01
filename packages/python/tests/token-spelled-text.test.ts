import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const py = await createEngine(python);

describe('a relative import spelled only by tokens', () => {
	it('renders back to its source', () => {
		const source = 'from .. import x\n';
		expect(py.parse(source).$render()).toBe(source);
	});
});
