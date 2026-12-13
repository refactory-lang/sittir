import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';

const rs = await sharedEngine(() => createEngine(rust));
const id = (name: string) => rs.build.identifier(name);
const globalPath = () => rs.build.qualifiedIdentifier({ qualifier: rs.build.qualifiedIdentifier({ name: id('a') }), name: id('B') });

describe('a path that starts at the root is spaced from what comes before it', () => {
	it('after the use keyword', () => {
		expect(rs.render(rs.build.useDeclaration({ argument: globalPath() })).toString()).toBe('use ::a::B;');
	});

	it('after the equals of a type alias', () => {
		expect(rs.render(rs.build.typeItem({ name: id('T'), value: globalPath() })).toString()).toBe('type T = ::a::B;');
	});

	it('after the impl keyword', () => {
		const impl = rs.build.implItemBody({
			traitClause: { $type: rs.kinds.ImplItemPositiveClause, trait: globalPath() },
			type: id('X'),
			body: rs.build.extensionDeclarationBody()
		});
		expect(rs.render(impl).toString()).toBe('impl ::a::B for X {}');
	});

	it('leaves a joining separator tight', () => {
		expect(rs.render(rs.build.useDeclaration({ argument: rs.build.qualifiedIdentifier({ qualifier: id('a'), name: id('B') }) })).toString()).toBe('use a::B;');
	});
});
