import { asciiJson } from '../../util/generated-source.ts';
import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { storageNodeOf, AbstractAssembledCompound, AssembledPolymorph, AssembledSupertype, isNodeRef, storageKindOfRef, type AssembledNode } from './node-map.ts';
import { type FullFormAffix } from '@semmetree/model/node-model-members';
import { leadingRegex } from './leaf-pattern.ts';
import { leadingChars, patternDfa } from './pattern-automaton.ts';
import { escapeRegexLiteral } from '../../util/word-matcher.ts';
import { exportedIrKeyOf } from './surface.ts';
import type { SpelledTriviaForm, SpelledTriviaTable } from '@semmetree/model/node-model-members';

export const COMMENT_IR_KEY = 'comment';

export interface LeadText {
	readonly text: string;
	readonly unless?: readonly string[];
}

export interface TriviaSibling {
	readonly lead: RegExp;
	readonly texts?: readonly LeadText[];
	readonly builder: string;
}

export type LeadAlternative = { readonly literal: string; readonly followedBy?: string } | { readonly pattern: string };

export interface TriviaForm {
	readonly kind: string;
	readonly open: string;
	readonly close: string;
	readonly coercer: string;
	readonly siblings: readonly TriviaSibling[];
}

export function defaultTriviaForm(nodeMap: NodeMap): TriviaForm | undefined {
	const comment = [...nodeMap.nodes.values()].find((node) => exportedIrKeyOf(node) === COMMENT_IR_KEY);
	if (comment === undefined) return undefined;
	const commentStorage = storageNodeOf(comment);
	const defaultRef =
		commentStorage instanceof AssembledSupertype
			? commentStorage.subtypes.filter(isNodeRef).find((ref) => ref.default === true)
			: undefined;
	const arm = defaultRef === undefined ? comment : nodeMap.nodes.get(storageKindOfRef(defaultRef.node));
	const armStorage = storageNodeOf(arm);
	if (arm === undefined || !(armStorage instanceof AbstractAssembledCompound) || armStorage.fullForm === undefined) {
		throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: ir.${COMMENT_IR_KEY} has no default arm with a full form to take delimiters from` });
	}
	const fullForm = armStorage.fullForm;
	const fixedText = (affix: FullFormAffix): string => {
		const [text] = affix.texts;
		if (text === undefined || affix.texts.length !== 1)
			throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: the default comment kind '${arm.kind}' has a spelled delimiter` });
		return text;
	};
	if (arm.fromFunctionName === undefined)
		throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: the default comment kind '${arm.kind}' has no coercer` });
	return {
		kind: arm.kind,
		open: fixedText(fullForm.open),
		close: fixedText(fullForm.close),
		coercer: arm.fromFunctionName,
		siblings: siblingLeads(nodeMap, arm)
	};
}

export function spelledTriviaTable(nodeMap: NodeMap): SpelledTriviaTable | undefined {
	const comment = [...nodeMap.nodes.values()].find((node) => exportedIrKeyOf(node) === COMMENT_IR_KEY);
	if (comment === undefined) return undefined;
	const commentStorage = storageNodeOf(comment);
	if (!(commentStorage instanceof AssembledSupertype)) return { reason: `ir.${COMMENT_IR_KEY} is one kind, '${comment.kind}'` };
	const forms = commentStorage.subtypes.filter(isNodeRef).flatMap((ref): SpelledTriviaForm[] => {
		const arm = nodeMap.nodes.get(storageKindOfRef(ref.node));
		const armStorage = storageNodeOf(arm);
		const form = armStorage instanceof AbstractAssembledCompound ? armStorage.fullForm : undefined;
		if (arm === undefined || form === undefined) return [];
		return [{ kind: arm.kind, opens: form.open.texts, closes: form.close.texts }];
	});
	if (forms.length < 2) return { reason: `fewer than two kinds of ir.${COMMENT_IR_KEY} have a fixed spelling` };
	const clash = spelledFormsClash(forms);
	if (clash !== undefined) return { reason: clash };
	const longest = (form: SpelledTriviaForm): number => Math.max(...form.opens.map((open) => open.length));
	return { forms: [...forms].sort((a, b) => longest(b) - longest(a) || (a.kind < b.kind ? -1 : 1)) };
}

export function spelledFormsClash(forms: readonly SpelledTriviaForm[]): string | undefined {
	for (const [index, a] of forms.entries()) {
		for (const b of forms.slice(index + 1)) {
			for (const open of a.opens) {
				const other = b.opens.find((text) => open === '' || text === '' || open.startsWith(text) || text.startsWith(open));
				if (other !== undefined) {
					return `'${a.kind}' (${asciiJson(open)}) and '${b.kind}' (${asciiJson(other)}) are not told apart by how they open`;
				}
			}
		}
	}
	return undefined;
}

export function siblingLeads(nodeMap: NodeMap, node: AssembledNode): TriviaSibling[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledPolymorph)) return [];
	return nodeStorage.arms.flatMap((name) => {
		if (nodeStorage.defaultArms.has(name)) return [];
		const arm = nodeMap.nodes.get(name);
		const builderPath = arm === undefined ? undefined : arm.builderPath;
		if (arm === undefined || builderPath === undefined) throw emitShapeFailure({ code: 'trivia-arm-without-builder', message: `trivia: '${node.kind}' arm '${name}' has no builder` });
		const leads = leadSources(nodeMap, name, new Set());
		const sources = leads.map((lead) => ('literal' in lead ? `${escapeRegexLiteral(lead.literal)}${lead.followedBy === undefined ? '' : `(?=${lead.followedBy})`}` : `(?:${lead.pattern})`));
		const texts = leads.flatMap(leadTextOf);
		return [
			{
				lead: leadingRegex(name, sources.join('|')),
				...(texts.length === leads.length ? { texts } : {}),
				builder: `ir.${builderPath.join('.')}`
			}
		];
	});
}

const LISTED_CHARS = 16;

export function notFollowing(followedBy: string): readonly string[] | undefined {
	const dfa = patternDfa(followedBy);
	const [start] = dfa?.states ?? [];
	if (dfa === undefined || start === undefined || start.accepting || !start.edges.every((edge) => dfa.states[edge.to]!.accepting)) return undefined;
	const refused = leadingChars(dfa).complement();
	if (refused.size() > LISTED_CHARS) return undefined;
	return refused.ranges.flatMap(([low, high]) => Array.from({ length: high - low + 1 }, (_, at) => String.fromCodePoint(low + at)));
}

function leadTextOf(lead: LeadAlternative): LeadText[] {
	if (!('literal' in lead)) return [];
	if (lead.followedBy === undefined) return [{ text: lead.literal }];
	const unless = notFollowing(lead.followedBy);
	return unless === undefined ? [] : [{ text: lead.literal, unless }];
}

export function leadSources(nodeMap: NodeMap, kind: string, seen: ReadonlySet<string>): LeadAlternative[] {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || seen.has(kind)) throw emitShapeFailure({ code: 'trivia-start-unreadable', message: `trivia: cannot read how '${kind}' starts` });
	const within = new Set([...seen, kind]);
	return storageNodeOf(node).leadingTerminals.flatMap((terminal) => {
		if (terminal === 'empty') throw emitShapeFailure({ code: 'trivia-can-start-empty', message: `trivia: '${kind}' can start empty, so any text could read as it` });
		if ('symbol' in terminal) return leadSources(nodeMap, terminal.symbol, within);
		return ['literal' in terminal ? terminal : { pattern: terminal.pattern }];
	});
}
