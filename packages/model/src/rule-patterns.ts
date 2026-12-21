export type ParserHiddenName = `_${string}`;

export function isParserHiddenName(name: string): name is ParserHiddenName {
	return name.startsWith('_');
}

export type GrammarRecord = Record<string, unknown>;

export const isRecord = (value: unknown): value is GrammarRecord => typeof value === 'object' && value !== null && !Array.isArray(value);

export function fieldRules(rule: unknown, out: (GrammarRecord & { readonly name: string })[] = []): (GrammarRecord & { readonly name: string })[] {
	if (Array.isArray(rule)) for (const r of rule) fieldRules(r, out);
	else if (isRecord(rule)) {
		if (rule.type === 'FIELD' && typeof rule.name === 'string') out.push(rule as GrammarRecord & { readonly name: string });
		for (const value of Object.values(rule)) fieldRules(value, out);
	}
	return out;
}

export function fieldNames(rule: unknown, out: Set<string> = new Set()): Set<string> {
	for (const field of fieldRules(rule)) out.add(field.name);
	return out;
}
