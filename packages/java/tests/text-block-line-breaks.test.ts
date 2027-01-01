// A text block's line terminator after its opening delimiter is layout and
// takes the render's line ending; the line breaks of its content are the
// bytes of a token and keep their spelling.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const engines = {
	object: await sharedEngine(() => createEngine(java, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(java, { nodeStorage: 'arena' }))
};

describe.each(['object', 'arena'] as const)('a CRLF text block in %s storage', (storage) => {
	const engine = engines[storage];
	const source = 'class A { String s = """\r\nx\r\ny"""; }\r\n';

	it('keeps the breaks of its content while its line terminator takes the line ending', () => {
		const root = engine.parse(source);
		expect(root.$errors).toEqual([]);
		expect(engine.render(root).toString()).toBe('class A { String s = """\nx\r\ny"""; }\n');
		expect(engine.render(root, { layout: { newline: '\r\n' } }).toString()).toBe(source);
	});

	it('keeps them through the templates', () => {
		expect(engine.diagnostics.renderTemplates(engine.parse(source))).toContain('"""\nx\r\ny"""');
	});
});
