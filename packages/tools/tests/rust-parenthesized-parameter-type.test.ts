import { describe, expect, it } from 'vitest';
import { loadLanguageForGrammar, treeParser, upstreamLanguageOf } from '../src/validate/common.ts';

async function parse(source: string): Promise<{ semmetree: string; upstream: string }> {
	using semmetreeParser = treeParser(await loadLanguageForGrammar('rust'));
	using upstreamParser = treeParser(await upstreamLanguageOf('rust'));
	using semmetree = semmetreeParser.parse(source);
	using upstream = upstreamParser.parse(source);
	return { semmetree: semmetree.root.toString(), upstream: upstream.root.toString() };
}

describe('rust reads a parenthesized primitive parameter as a type, as upstream does', () => {
	it.each([
		['fn f((u8)) {}', 'parenthesized_type', '(attributed_parameter content: (parenthesized_type type: (primitive_type)))'],
		['fn f((u8,)) {}', 'tuple_type', '(attributed_parameter content: (tuple_type elements: (tuple_type_elements item: (primitive_type))))']
	])('parses `%s` as a %s over primitive_type', async (source, _kind, parameter) => {
		const { semmetree, upstream } = await parse(source);
		expect(upstream).toContain('(parameters (tuple_type (primitive_type)))');
		expect(semmetree).not.toContain('ERROR');
		expect(semmetree).toContain(parameter);
	});
});
