import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const ts = await sharedEngine(() => createEngine(typescript));

describe('template characters take a dollar sign that no brace follows', () => {
	it.each(['the $type tag', 'cost$', '$$', '$a', 'a $ b'])('builds %j', (text) => {
		expect(ts.build.templateString(text).$render()).toBe(`\`${text}\``);
	});

	it.each(['a${b', '${', '$${'])('refuses %j, which opens a substitution', (text) => {
		expect(() => ts.build.templateString(text)).toThrow(/^TemplateString\.elements: takes _template_chars, /);
	});
});
