import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage })) })));

describe.each(engines)('a function moved one level deeper ($nodeStorage storage)', ({ engine }) => {
	/** `fn f` of `SOURCE` moved into the body of `fn outer`, after `change`. */
	const SOURCE = 'fn outer() {\n    g();\n}\nfn f<T>()\nwhere\n    T: X,\n{\n    a;\n}\n';
	const moved = (change: (fn: any) => void): string => {
		const root = engine.parse(SOURCE) as any;
		root.$update((draft: any) => {
			const fn = draft.statements.pop();
			change(fn);
			draft.statements[0].body.statements.push(fn);
		});
		return String(root.$render());
	};
	const head = 'fn outer() {\n    g();\n    fn f<T>()\n    where\n        T: X,\n';

	it('indents its lines with it', () => {
		expect(moved(() => {})).toBe(`${head}    {\n        a;\n    }\n}\n`);
	});

	it('indents a new body where the old one started a line', () => {
		expect(moved((fn) => void (fn.body = engine.build.block()))).toBe(`${head}    {}\n}\n`);
	});
});
