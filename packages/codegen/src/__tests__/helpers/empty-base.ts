import type { GrammarJson } from '@semmetree/model/grammar-json';

export const emptyBase: GrammarJson = { name: 'empty', rules: {} };

export function baseOf(rules: Record<string, unknown>): GrammarJson {
	return { name: 'base', rules } as GrammarJson;
}
