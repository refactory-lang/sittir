import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { editedRender } from '../../common/tests/support/edited-render.ts';
import rust from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }))
};

describe.each(Object.keys(engines) as (keyof typeof engines)[])('an empty line comment, whose zero-width content writes no seam, keeps its row when the code around it is edited (%s storage)', (storage) => {
	it.each([
		['fn f() {} //\nfn g() {}\n', 'f', 'fn f() {} //\nfn g() {}\n'],
		['fn f() {\n    a(); //\n    b();\n}\n', 'a', 'fn f() {\n    a(); //\n    b();\n}\n']
	])('%j, edited at %j, renders %j, the gap between items as the source writes it', (source, text, expected) => {
		expect(editedRender(engines[storage], source, text)).toBe(expected);
	});
});
