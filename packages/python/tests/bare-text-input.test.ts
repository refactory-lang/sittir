import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python);
const verifyingStrict = await createEngine(python, { verifyStructure: 'runtime', api: 'strict' });

describe('a text leaf slot takes a built node strictly and its text loosely', () => {
	it('rejects bare text strictly, naming the leaf builders', () => {
		// @ts-expect-error a strict slot takes a built node, not text
		expect(() => verifyingStrict.build.stringContent('hello')).toThrow(/a strict factory takes a built node, not a string/);
	});

	it('builds the first text kind, in lexical rank order, whose pattern accepts the text', () => {
		expect(py.build.stringContent('hello').$render()).toBe('hello');
	});

	it('throws when no text kind accepts the text', () => {
		expect(() => py.build.stringContent('')).toThrow(/^StringContent\.elements: takes .*\bstring_fragment, not ""$/);
	});

	it.each([['a"b'], ['.*\\.txt$'], ['a\nb'], ['a{b}']])(
		'builds a string fragment from %j, text the scanner reads inside some string',
		(text) => {
			expect(py.build.stringContent(text).$render()).toBe(text);
			expect(py.build.stringFragment(text).$text()).toBe(text);
		}
	);

	it.each(['1', '1j', '10L', '0x1F', '0o17', '1.5', '.5', '1e10'])('builds a case pattern from the number %s, whether or not its kind keeps parts of the text apart', (text) => {
		expect(py.build.casePattern(text).$render()).toBe(text);
		expect(py.build.keyValuePattern({ key: text, value: text }).$render()).toBe(`${text}: ${text}`);
	});

	it('builds no string delimiter on its own: the string derives them', () => {
		expect('stringStart' in py.build).toBe(false);
		expect('stringEnd' in py.build).toBe(false);
	});

	it('rejects bare text strictly in a node slot', () => {
		// @ts-expect-error a strict node slot takes a built node, not text
		expect(() => verifyingStrict.build.returnStatement('x')).toThrow(/ReturnStatement\.\w+: a strict factory takes a built node, not a string; expected a built /);
	});
});
