import type { DocOpening } from '@sittir/model/portable-table';
import type { ClaimFact } from './facts.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { NodeMap } from '../compiler/types.ts';
import { isNodeRef, storageKindOfRef, storageNodeOf } from '../compiler/model/node-map.ts';
import { leadSources, notFollowing, type LeadAlternative } from '../compiler/model/spelled-trivia.ts';

const REGEX_PUNCTUATION = /\\([\\^$.*+?()[\]{}|/])/g;
const PLAIN = /^(?:\\[\\^$.*+?()[\]{}|/]|[^\\^$.*+?()[\]{}|])*/;
const NOT_THEN = /^(?:\(\[\^((?:\\.|[^\]\\])+)\]\|\$\)|\[\^((?:\\.|[^\]\\])+)\])$/;

const unescaped = (source: string): string => source.replace(REGEX_PUNCTUATION, '$1');

export function docOpeningsOf(claims: readonly ClaimFact[], nodeMap: NodeMap, ofKind: (kind: string) => boolean): readonly DocOpening[] {
	const openings = claims.flatMap((claim) => {
		const path = claim.vocab.split('.');
		if (path[0] !== 'comment' || !path.includes('doc') || claim.kind === null || !ofKind(claim.kind)) return [];
		const refuse = (why: string): never => {
			throw emitShapeFailure({ code: 'trivia-doc-comment-untestable', message: `trivia: ${claim.kind} as ${claim.vocab}: ${why}, so its text cannot tell a doc comment` });
		};
		const patterns = claim.predicates.flatMap((predicate) => (predicate.operator === 'match' ? predicate.arguments.flatMap((argument) => ('text' in argument ? [argument.text] : [])) : []));
		if (patterns.length > 0) return patterns.map((pattern) => openingOfPattern(pattern) ?? refuse(`its pattern ${JSON.stringify(pattern)} states no plain opening`));
		const arms = claim.children.flatMap((child) => ('kinds' in child ? child.kinds : []));
		if (arms.length === 0) return refuse('it states neither a pattern nor a kind inside it');
		return arms.map((arm) => openingOfArm(nodeMap, claim.kind!, arm) ?? refuse(`how ${arm} opens is not one fixed text`));
	});
	const distinct = new Map(openings.map((opening) => [JSON.stringify(opening), opening] as const));
	return [...distinct.values()].sort((a, b) => (a.opens < b.opens ? -1 : a.opens > b.opens ? 1 : 0));
}

export function openingOfPattern(pattern: string): DocOpening | undefined {
	if (!pattern.startsWith('^')) return undefined;
	const prefix = PLAIN.exec(pattern.slice(1))![0];
	const rest = pattern.slice(1 + prefix.length);
	const opens = unescaped(prefix);
	if (opens === '') return undefined;
	if (rest === '') return { opens, unless: [] };
	const refused = NOT_THEN.exec(rest);
	const characters = refused?.[1] ?? refused?.[2];
	return characters === undefined ? undefined : { opens, unless: [...unescaped(characters)].map((character) => opens + character) };
}

const openingOfLead = (lead: LeadAlternative): DocOpening | undefined => {
	if ('literal' in lead) {
		const refused = lead.followedBy === undefined ? [] : notFollowing(lead.followedBy);
		return refused === undefined ? undefined : { opens: lead.literal, unless: refused.map((character) => lead.literal + character) };
	}
	return PLAIN.exec(lead.pattern)![0] === lead.pattern ? { opens: unescaped(lead.pattern), unless: [] } : undefined;
};

function openingsOf(nodeMap: NodeMap, kind: string): readonly DocOpening[] | undefined {
	const openings = leadSources(nodeMap, kind, new Set()).map(openingOfLead);
	return openings.every((opening) => opening !== undefined) ? (openings as readonly DocOpening[]) : undefined;
}

function besideArm(nodeMap: NodeMap, holder: string, arm: string): readonly string[] {
	const slots = storageNodeOf(nodeMap.nodes.get(holder))?.slots ?? [];
	return slots
		.map((slot) => slot.values.filter(isNodeRef).map((value) => storageKindOfRef(value.node)))
		.filter((kinds) => kinds.includes(arm))
		.flatMap((kinds) => kinds.filter((kind) => kind !== arm));
}

function openingOfArm(nodeMap: NodeMap, holder: string, arm: string): DocOpening | undefined {
	const [lead, ...otherLeads] = openingsOf(nodeMap, holder) ?? [];
	const [mark, ...otherMarks] = openingsOf(nodeMap, arm) ?? [];
	if (lead === undefined || mark === undefined || otherLeads.length > 0 || otherMarks.length > 0) return undefined;
	const opens = lead.opens + mark.opens;
	const longer = besideArm(nodeMap, holder, arm)
		.flatMap((kind) => (openingsOf(nodeMap, kind) ?? []).map((other) => lead.opens + other.opens))
		.filter((text) => text !== opens && text.startsWith(opens));
	const refused = mark.unless.map((text) => lead.opens + text);
	return { opens, unless: [...new Set([...longer, ...refused])].sort() };
}

export function plainDocStartsOf(claims: readonly ClaimFact[], nodeMap: NodeMap, kind: string): readonly DocOpening[] {
	const openings = docOpeningsOf(claims, nodeMap, (claimed) => claimed === kind);
	if (openings.length === 0) return [];
	const [mark, ...others] = openingsOf(nodeMap, kind) ?? [];
	if (mark === undefined || others.length > 0) {
		throw emitShapeFailure({ code: 'trivia-doc-comment-untestable', message: `trivia: how ${kind} opens is not one fixed text, so a plain comment of it cannot be told from a doc comment` });
	}
	const stated = openings.filter(({ opens, unless }) => unless.length > 0 || opens.at(-1) !== opens.at(-2));
	return stated.filter(({ opens }) => opens.startsWith(mark.opens)).map(({ opens, unless }) => ({ opens: opens.slice(mark.opens.length), unless: unless.filter((text) => text.startsWith(mark.opens)).map((text) => text.slice(mark.opens.length)) }));
}
