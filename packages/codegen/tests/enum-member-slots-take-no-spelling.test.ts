import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, PACKAGES_DIR } from '../src/grammars.ts';

interface Slot {
	readonly name: string;
	readonly propertyName: string;
	readonly storageInfo?: string;
	readonly values?: readonly { readonly kind: string; readonly parseKind?: string }[];
}

interface ModelNode {
	readonly kind: string;
	readonly typeName?: string;
	readonly modelType: string;
	readonly slots?: readonly Slot[];
}

const nodesOf = (grammar: string): ModelNode[] =>
	readFileSync(join(PACKAGES_DIR, grammar, '.sittir', 'node-model.json5'), 'utf8')
		.split('\n')
		.filter((line) => line.startsWith('\t\t{"kind"'))
		.map((line) => JSON.parse(line.trim().replace(/,$/, '')) as ModelNode);

interface MemberSlot {
	readonly kind: string;
	readonly typeName: string;
	readonly slot: Slot;
}

function memberSlotsOf(grammar: string): MemberSlot[] {
	const nodes = nodesOf(grammar);
	const enums = new Set(nodes.filter((node) => node.modelType === 'enum').map((node) => node.kind));
	return nodes.flatMap((node) =>
		(node.slots ?? [])
			.filter((slot) => slot.storageInfo === 'kindEnum' && (slot.values ?? []).length > 0 && (slot.values ?? []).every((value) => value.kind === 'node-ref' && enums.has(value.parseKind ?? '')))
			.map((slot) => ({ kind: node.kind, typeName: node.typeName!, slot }))
	);
}

const between = (text: string, from: string, to: string): string => {
	const start = text.indexOf(from);
	if (start < 0) throw new Error(`no ${from}`);
	const end = text.indexOf(to, start + from.length);
	return text.slice(start, end < 0 ? undefined : end);
};

function firstTypeArgument(source: string, opener: string): string {
	let depth = 0;
	const start = source.indexOf(opener) + opener.length;
	for (let at = start; at < source.length; at++) {
		const char = source[at];
		if (char === '<') depth++;
		else if (char === '>') depth--;
		else if (char === ',' && depth === 0) return source.slice(start, at).trim();
		if (depth < 0) return source.slice(start, at).trim();
	}
	throw new Error(`unterminated ${opener}`);
}

describe.each(allGrammars())('%s: a slot that holds only enum members', (grammar) => {
	const slots = memberSlotsOf(grammar);
	const types = readFileSync(join(PACKAGES_DIR, grammar, 'src', 'types.ts'), 'utf8');
	const coerce = readFileSync(join(PACKAGES_DIR, grammar, 'src', 'factories', 'coerce.ts'), 'utf8');

	it.each(slots.map((entry) => [`${entry.typeName}.${entry.slot.propertyName}`, entry] as const))('%s takes the kind id of a member and no spelling', (_, { typeName, slot }) => {
		const owner = between(types, `export interface ${typeName} {`, '\n}\n');
		const hint = between(between(owner, '__inputHints__?: {', '\n\t};'), `readonly ${slot.name}`, '>;');
		expect(firstTypeArgument(hint, 'KindEnum<')).toBe('never');
		const resolver = between(coerce, `export function resolve${typeName}_${slot.propertyName}(`, '\nexport function');
		expect(resolver).not.toContain('as const');
	});

	it('imports the member helper exactly when a resolver uses it', () => {
		const imported = /import \{[^}]*\bmemberStorage\b[^}]*\} from '@sittir\/common\/utils'/.test(coerce);
		expect(imported).toBe(slots.length > 0);
		expect(/\bmemberStorage\s*[<(]/.test(coerce)).toBe(slots.length > 0);
	});

	it('finds the slots the grammar holds', () => {
		expect(slots.length).toBe({ rust: 1, typescript: 17, java: 1, csharp: 19, scm: 2 }[grammar] ?? 0);
	});
});
