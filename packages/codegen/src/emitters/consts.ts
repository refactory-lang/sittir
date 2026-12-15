import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NodeMap } from '../compiler/types.ts';
import { storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';

import { collectInteriors } from './interior.ts';
import { innerKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { kindTypeName, pascalCase } from '../compiler/model/casing.ts';
import { keywordPresenceKind, keywordPresenceValues, keywordPresenceIsNonEmptyRepeat } from '../compiler/model/field-storage.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import type { BitflagEnumInput, ConstsEmitInput } from './inputs/consts-options.ts';

export interface EmitConstsConfig extends InnerSideCtx {
	grammar: string;
}

export function constsEmitInput(config: EmitConstsConfig): ConstsEmitInput {
	const { nodeMap } = config;
	return {
		interiors: [...collectInteriors(nodeMap)]
			.sort(([a], [b]) => compareOrdinal(a, b))
			.map(([kind, interior]) => ({ kind, regex: interior.regex, slots: interior.slots })),
		innerKinds: [...innerKinds(config)].sort(compareOrdinal),
		bitflags: bitflagEnumsOf(collectBitflagBindings(nodeMap))
	};
}

export function constsText(input: ConstsEmitInput): string {
	const lines: string[] = [GENERATED_HEADER, ''];

	if (input.interiors.length > 0) {
		lines.push("import type { TokenInterior } from '@sittir/common/utils';");
		lines.push('');
		lines.push('/** Slot structure of every token whose lexed text carries literal affixes, flags or enums around its content. */');
		lines.push('export const TOKEN_INTERIORS = {');
		for (const interior of input.interiors) {
			lines.push(`  ${asciiJson(interior.kind)}: ${asciiJson({ regex: interior.regex, slots: interior.slots })},`);
		}
		lines.push("} as const satisfies { readonly [kind: string]: TokenInterior };");
		lines.push('');
	}
	lines.push('/** The kinds whose template renders an inner side, where an empty node of the kind holds its trivia. */');
	lines.push(`export const INNER_SITES: ReadonlySet<string> = new Set<string>(${asciiJson(input.innerKinds)});`);
	lines.push('');
	if (input.bitflags.length > 0) {
		lines.push('// Bitflag enums: ordered-unique literal sets per bitflag field');
		for (const flags of input.bitflags) {
			lines.push(`/** Bitflag set for \`${flags.kind}.${flags.field}\`. */`);
			lines.push(`export enum ${flags.name} {`);
			if (flags.none) lines.push('  None = 0,');
			for (const member of flags.members) lines.push(`  ${member.name} = 1 << ${member.shift},`);
			lines.push('}');
			lines.push('');
		}
	}
	return lines.join('\n');
}

export interface BitflagBinding {
	readonly kind: string;
	readonly field: AssembledNonterminal;
	readonly constName: string;
	readonly values: readonly string[];
	readonly nonEmptyRepeat: boolean;
}

export function bitflagEnumsOf(bindings: readonly BitflagBinding[]): BitflagEnumInput[] {
	const seen = new Set<string>();
	return [...bindings]
		.sort((a, b) => compareOrdinal(a.constName, b.constName))
		.flatMap((binding) => {
			if (seen.has(binding.constName)) return [];
			seen.add(binding.constName);
			return [
				{
					name: binding.constName,
					kind: binding.kind,
					field: binding.field.name,
					none: !binding.nonEmptyRepeat,
					members: binding.values.map((value, shift) => ({ name: bitflagMemberName(value), shift }))
				}
			];
		});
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

