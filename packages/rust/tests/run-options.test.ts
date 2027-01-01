import { describe, it, expect } from 'vitest';
import rust from '../src/index.ts';
import { TSKindId } from '../src/types.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const rs = await sharedEngine(() => createEngine(rust));

const use = (name: string) => rs.build.useDeclaration({ argument: rs.build.identifier(name) });
const fn = (name: string) => rs.build.functionItem({ name, parameters: rs.build.parameters(), body: rs.build.block() });
const runs = {
	sourceFile: {
		statements: {
			_: { run: { after: TSKindId.Blankline } },
			attributeItem: { run: { after: TSKindId.Newline } }
		}
	}
} as const;

describe('a run option spaces the gap where a run of one kind ends', () => {
	it('leaves the items of a run to their seats', () => {
		const file = rs.build.sourceFile({ statements: [use('a'), use('b'), fn('f')] });
		expect(rs.render(file, runs).toString()).toBe('use a;\nuse b;\n\nfn f() {}\n');
	});

	it("takes the ending kind's own run before the wildcard's", () => {
		const attribute = rs.build.attributeItem(rs.build.attribute({ path: rs.build.identifier('test') }));
		const file = rs.build.sourceFile({ statements: [attribute, fn('t'), fn('u')] });
		expect(rs.render(file, runs).toString()).toBe('#[test]\nfn t() {}\n\nfn u() {}\n');
	});
});
