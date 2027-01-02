import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

describe('a loose entry whose one slot holds a child built from spread elements', () => {
	it('takes the spread elements the strict builder takes', () => {
		expect(ts.build.typeArguments('A', 'B').$render()).toBe('<A, B>');
		expect(ts.build.typeArguments('A', 'B').$render()).toBe(tsStrict.build.typeArguments(tsStrict.build.identifier('A'), tsStrict.build.identifier('B')).$render());
	});
});
