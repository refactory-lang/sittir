import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const layoutKinds: Readonly<Record<string, readonly string[]>> = {
	typescript: ['Tight', 'Space', 'Tab', 'Newline', 'Blankline', 'DoubleBlankline', 'Indent', 'Dedent'],
	python: ['Tight', 'Space', 'Tab', 'Newline', 'Blankline', 'DoubleBlankline', 'Indent', 'Dedent'],
	rust: ['Tight', 'Space', 'Tab', 'Newline', 'Blankline', 'DoubleBlankline', 'Indent', 'Dedent'],
	scm: ['Tight', 'Space', 'Tab', 'Newline', 'Blankline', 'DoubleBlankline', 'Indent', 'Dedent'],
	regex: ['Tight', 'Newline', 'Blankline', 'DoubleBlankline']
};

const read = (grammar: string, file: string): string => readFileSync(new URL(`../../${grammar}/src/${file}`, import.meta.url), 'utf8');

describe.each(Object.entries(layoutKinds))('the layout kinds of %s', (grammar, names) => {
	const types = read(grammar, 'types.ts');
	const coerce = read(grammar, 'factories/coerce.ts');

	it.each(names)('gives %s a layout namespace, not a keyword one', (name) => {
		expect(types).toMatch(new RegExp(`export interface ${name}Ns extends LayoutNs<TSKindId\\.${name}, TSKindId\\.${name}> \\{\\}`));
		expect(types).not.toMatch(new RegExp(`${name}Ns extends KeywordNs`));
	});

	it('leaves layout texts out of the string map slot inputs read', () => {
		const start = types.indexOf('export type LeafStringMap = {');
		const map = types.slice(start, types.indexOf('};', start));
		for (const name of names) expect(map, name).not.toContain(`[TSKindId.${name}]:`);
	});

	it('leaves layout texts out of the loose text table', () => {
		const registry = coerce.slice(coerce.indexOf('const _leafRegistry'), coerce.indexOf('};', coerce.indexOf('const _leafRegistry')));
		for (const name of names) {
			const kind = `_${name.replace(/[A-Z]/g, (c, i) => (i === 0 ? c.toLowerCase() : `_${c.toLowerCase()}`))}`;
			expect(registry, kind).not.toContain(`\t${kind}:`);
		}
	});

	it('leaves layout texts out of every slot input hint', () => {
		const layout = new Set(names.map((name) => `TSKindId.${name}`));
		const spelled = [...types.matchAll(/KindEnum<([^,>]+), ([^>]+)>/g)].filter(([, texts, ids]) =>
			texts !== 'never' && ids!.split(' | ').some((id) => layout.has(id))
		);
		expect(spelled.map(([hint]) => hint)).toEqual([]);
	});

	it('leaves layout texts out of every slot text table', () => {
		const spelled = names.flatMap((name) => [...coerce.matchAll(new RegExp(`\\[[^\\[\\]]+, TSKindId\\.${name}\\]`, 'g'))].map(([row]) => row));
		expect(spelled).toEqual([]);
	});
});
