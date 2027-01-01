import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const SOURCES = ['match x:\n    case C(_=y): pass\n', 'match x:\n    case C(p, _=_, b=1): pass\n'];

describe.each(['arena', 'object'] as const)("an underscore as a class pattern's keyword, in %s storage", async (nodeStorage) => {
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));

	it.each(SOURCES)('is the name of the attribute, and no wildcard: %j', (source) => {
		const tree = py.parse(source);
		expect(tree.$errors).toEqual([]);
		const [keyword] = Array.from(tree.$query().$descendants.ofType(py.kinds.KeywordPattern));
		expect(String(keyword!.member())).toBe('_');
		expect(py.is.identifier(keyword!.member())).toBe(true);
		expect(String(py.render(tree))).toBe(source);
	});

	it('is built as it is read', () => {
		expect(String(py.render(py.build.keywordPattern({ member: '_', pattern: 'y' })))).toBe('_=y');
	});
});
