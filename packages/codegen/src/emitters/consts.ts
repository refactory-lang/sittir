import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NodeMap } from '../compiler/types.ts';
import { storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';

import { collectInteriors } from './interior.ts';
import { innerKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { kindTypeName, pascalCase } from '../compiler/model/casing.ts';
import { keywordPresenceKind, keywordPresenceValues, keywordPresenceIsNonEmptyRepeat } from '../compiler/model/field-storage.ts';
import { compareOrdinal } from '../util/ordinal.ts';

export interface EmitConstsConfig extends InnerSideCtx {
	grammar: string;
}

export function emitConsts(config: EmitConstsConfig): string {
	const { nodeMap } = config;
	const lines: string[] = [GENERATED_HEADER, ''];

	emitTokenInteriors(lines, nodeMap);
	emitInnerKinds(lines, config);
	emitBitflagConstEnums(lines, nodeMap);

	return lines.join('\n');
}

function emitInnerKinds(lines: string[], ctx: InnerSideCtx): void {
	const kinds = [...innerKinds(ctx)].sort(compareOrdinal);
	lines.push('/** The kinds whose template renders an inner side, where an empty node of the kind holds its trivia. */');
	lines.push(`export const INNER_SITES: ReadonlySet<string> = new Set<string>(${asciiJson(kinds)});`);
	lines.push('');
}

function emitTokenInteriors(lines: string[], nodeMap: NodeMap): void {
	const interiors = collectInteriors(nodeMap);
	if (interiors.size === 0) return;
	lines.push("import type { TokenInterior } from '@sittir/common/utils';");
	lines.push('');
	lines.push('/** Slot structure of every token whose lexed text carries literal affixes, flags or enums around its content. */');
	lines.push('export const TOKEN_INTERIORS = {');
	for (const [kind, interior] of [...interiors].sort(([a], [b]) => compareOrdinal(a, b))) {
		lines.push(`  ${asciiJson(kind)}: ${asciiJson({ regex: interior.regex, slots: interior.slots })},`);
	}
	lines.push("} as const satisfies { readonly [kind: string]: TokenInterior };");
	lines.push('');
}

interface BitflagBinding {
	readonly kind: string;
	readonly field: AssembledNonterminal;
	readonly constName: string;
	readonly values: readonly string[];
	readonly nonEmptyRepeat: boolean;
}

function emitBitflagConstEnums(lines: string[], nodeMap: NodeMap): void {
	const bindings = collectBitflagBindings(nodeMap);
	if (bindings.length === 0) return;
	bindings.sort((a, b) => compareOrdinal(a.constName, b.constName));

	lines.push('// Bitflag enums: ordered-unique literal sets per bitflag field');
	const seen = new Set<string>();
	for (const b of bindings) {
		if (seen.has(b.constName)) continue;
		seen.add(b.constName);
		lines.push(`/** Bitflag set for \`${b.kind}.${b.field.name}\`. */`);
		lines.push(`export enum ${b.constName} {`);
		if (!b.nonEmptyRepeat) {
			lines.push('  None = 0,');
		}
		b.values.forEach((v, i) => {
			lines.push(`  ${bitflagMemberName(v)} = 1 << ${i},`);
		});
		lines.push('}');
		lines.push('');
	}
}

function collectBitflagBindings(nodeMap: NodeMap): BitflagBinding[] {
	const candidates: {
		kind: string;
		field: AssembledNonterminal;
		bare: string;
		prefixed: string;
		values: readonly string[];
		nonEmptyRepeat: boolean;
	}[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		for (const f of storageNodeOf(node).slots) {
			if (keywordPresenceKind(f, nodeMap) !== 'bitflag') continue;
			const values = keywordPresenceValues(f, nodeMap);
			if (values.length < 2) continue;
			candidates.push({
				kind,
				field: f,
				bare: bitflagBareConstName(f.propertyName),
				prefixed: bitflagPrefixedConstName(kind, f.propertyName),
				values,
				nonEmptyRepeat: keywordPresenceIsNonEmptyRepeat(f)
			});
		}
	}
	const bareCounts = new Map<string, number>();
	for (const c of candidates) bareCounts.set(c.bare, (bareCounts.get(c.bare) ?? 0) + 1);
	return candidates.map((c) => ({
		kind: c.kind,
		field: c.field,
		constName: (bareCounts.get(c.bare) ?? 0) > 1 ? c.prefixed : c.bare,
		values: c.values,
		nonEmptyRepeat: c.nonEmptyRepeat
	}));
}

export function bitflagBareConstName(propertyName: string): string {
	return pascalCase(propertyName);
}

export function bitflagPrefixedConstName(kind: string, propertyName: string): string {
	return kindTypeName(kind) + pascalCase(propertyName);
}

export function resolveBitflagConstName(
	kind: string,
	field: AssembledNonterminal,
	nodeMap: NodeMap
): string | undefined {
	if (keywordPresenceKind(field, nodeMap) !== 'bitflag') return undefined;
	const bareCounts = new Map<string, number>();
	for (const [k, n] of nodeMap.nodes) {
		for (const f of storageNodeOf(n).slots) {
			if (keywordPresenceKind(f, nodeMap) !== 'bitflag') continue;
			const bare = bitflagBareConstName(f.propertyName);
			bareCounts.set(bare, (bareCounts.get(bare) ?? 0) + 1);
			void k;
			void n;
		}
	}
	const bare = bitflagBareConstName(field.propertyName);
	return (bareCounts.get(bare) ?? 0) > 1 ? bitflagPrefixedConstName(kind, field.propertyName) : bare;
}

const PUNCT_MNEMONIC: Record<string, string> = {
	'<': 'Lt',
	'>': 'Gt',
	'<=': 'Le',
	'>=': 'Ge',
	'==': 'Eq',
	'!=': 'Ne',
	'<>': 'NeAlt',
	'===': 'EqStrict',
	'!==': 'NeStrict',
	'+': 'Plus',
	'-': 'Minus',
	'*': 'Star',
	'/': 'Slash',
	'%': 'Percent',
	'**': 'StarStar',
	'//': 'SlashSlash',
	'&': 'Amp',
	'|': 'Pipe',
	'^': 'Caret',
	'~': 'Tilde',
	'&&': 'AmpAmp',
	'||': 'PipePipe',
	'??': 'Nullish',
	'<<': 'Shl',
	'>>': 'Shr',
	'>>>': 'Ushr',
	'=': 'Assign',
	'+=': 'PlusAssign',
	'-=': 'MinusAssign',
	'*=': 'StarAssign',
	'/=': 'SlashAssign',
	'%=': 'PercentAssign',
	'**=': 'StarStarAssign',
	'//=': 'SlashSlashAssign',
	'&=': 'AmpAssign',
	'|=': 'PipeAssign',
	'^=': 'CaretAssign',
	'<<=': 'ShlAssign',
	'>>=': 'ShrAssign',
	'>>>=': 'UshrAssign',
	'!': 'Bang',
	'?': 'Question',
	'@': 'At',
	'#': 'Hash',
	$: 'Dollar',
	'.': 'Dot',
	',': 'Comma',
	':': 'Colon',
	';': 'Semi',
	'(': 'LParen',
	')': 'RParen',
	'[': 'LBracket',
	']': 'RBracket',
	'{': 'LBrace',
	'}': 'RBrace',
	'=>': 'FatArrow',
	'->': 'ThinArrow',
	'::': 'DoubleColon'
};

function bitflagMemberName(keyword: string): string {
	const punctName = PUNCT_MNEMONIC[keyword];
	if (punctName) return punctName;

	const segments = keyword
		.replace(/[^\w]+/g, '_')
		.split('_')
		.filter(Boolean);
	if (segments.length === 0) {
		const codepoints = Array.from(keyword)
			.map((c) => c.codePointAt(0)!.toString(16))
			.join('');
		return `Op_${codepoints || 'empty'}`;
	}
	const name = pascalCase(segments.join('_'));
	return /^\d/.test(name) ? `K${name}` : name;
}

