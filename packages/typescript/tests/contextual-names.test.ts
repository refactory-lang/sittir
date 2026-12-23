import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rule = { readonly type: string; readonly name?: string; readonly value?: unknown; readonly content?: Rule; readonly members?: readonly Rule[] };

const { rules } = JSON.parse(readFileSync(new URL('../.sittir/src/grammar.json', import.meta.url), 'utf8')) as { readonly rules: Readonly<Record<string, Rule>> };

const wordOf = (rule: Rule): string | undefined => (rule.type === 'ALIAS' && rule.value === 'identifier' && rule.content?.type === 'STRING' ? (rule.content.value as string) : undefined);

function placesNaming(word: string): string[] {
	const places: string[] = [];
	const walk = (rule: Rule, path: string): void => {
		if (rule.type === 'CHOICE' && rule.members!.some((arm) => wordOf(arm) === word)) places.push(path);
		if (rule.content !== undefined) walk(rule.content, rule.type === 'FIELD' ? `${path}/${rule.name}:` : path);
		rule.members?.forEach((member, at) => walk(member, `${path}/${at}`));
	};
	for (const [kind, body] of Object.entries(rules)) walk(body, kind);
	return places;
}

describe('a word that modifies a class member and also names things', () => {
	it.each(['accessor', 'abstract'])('%s is a name wherever override is', (word) => {
		const override = placesNaming('override');
		expect(override).toContain('_property_name');
		expect(placesNaming(word)).toEqual(expect.arrayContaining(override));
	});
});
