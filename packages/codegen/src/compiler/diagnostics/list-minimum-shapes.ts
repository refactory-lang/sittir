import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { CHOICE, OPTIONAL, REPEAT, REPEAT1, SEQ, SYMBOL } from '@semmetree/model/rule-types';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { isBlank, separatedListBodyInfo, symbolFactsOf, type SymbolSource } from '../../dsl/rule-patterns.ts';
import { catalogSymbolSource, predictedEntriesOf } from '../../dsl/symbol-table.ts';
import type { RawGrammar } from '../types.ts';
import { childPositionsOf, isRuleNode, type RuleNode } from './rule-positions.ts';

export interface UnsupportedMinimumList {
	readonly ownerKind: string;
	readonly path: string;
	readonly shape: 'optional' | 'final-item';
	readonly list?: string;
}

const optionalAt = (node: RuleNode, optional: boolean): boolean =>
	optional || node.type === OPTIONAL || node.type === REPEAT || (node.type === CHOICE && Array.isArray(node.members) && node.members.some(isBlank));

type Walked = Pick<RawGrammar, 'rules' | 'predictedKinds'> & Parameters<typeof symbolFactsOf>[0];

export function unsupportedMinimumLists(raw: Walked): UnsupportedMinimumList[] {
	let symbols: SymbolSource | undefined;
	const sourceOf = (): SymbolSource => (symbols ??= catalogSymbolSource({ ...symbolFactsOf(raw), kindEntries: predictedEntriesOf(raw.predictedKinds) }));
	const found: UnsupportedMinimumList[] = [];
	const hiddenLists = new Set<string>();
	const walk = (node: unknown, ownerKind: string, path: string, optional: boolean): void => {
		if (!isRuleNode(node)) return;
		if (node.type === SEQ && Array.isArray(node.members) && node.members.some((member) => isRuleNode(member) && member.type === REPEAT1)) {
			const info = separatedListBodyInfo(node as never, sourceOf());
			if (info !== null && (info.repeat as { type?: string } | undefined)?.type === REPEAT1) {
				if (info.final !== undefined) found.push({ ownerKind, path, shape: 'final-item' });
				else if (info.form === 'head') {
					if (optional) found.push({ ownerKind, path, shape: 'optional' });
					if (isParserHiddenName(ownerKind) && path === '') hiddenLists.add(ownerKind);
				}
			}
		}
		const inner = optionalAt(node, optional);
		for (const child of childPositionsOf(node, path)) walk(child.child, ownerKind, child.path, inner);
	};
	for (const [ownerKind, rule] of Object.entries(raw.rules)) walk(rule, ownerKind, '', false);
	const references = (node: unknown, ownerKind: string, path: string, optional: boolean): void => {
		if (!isRuleNode(node)) return;
		if (node.type === SYMBOL && optional && typeof node.name === 'string' && hiddenLists.has(node.name)) found.push({ ownerKind, path, shape: 'optional', list: node.name });
		const inner = optionalAt(node, optional);
		for (const child of childPositionsOf(node, path)) references(child.child, ownerKind, child.path, inner);
	};
	for (const [ownerKind, rule] of Object.entries(raw.rules)) references(rule, ownerKind, '', false);
	return found;
}

export function listMinimumShapeRecords(raw: RawGrammar): GrammarDiagnostic[] {
	return unsupportedMinimumLists(raw).map(({ ownerKind, path, shape, list }) => ({
		scope: 'grammar',
		code: 'list-minimum-unsupported',
		severity: 'fail',
		grammar: raw.name,
		ownerKind,
		message: `'${ownerKind}' holds ${list === undefined ? 'a list' : `the list '${list}'`} that needs two items ${shape === 'optional' ? 'in an optional position' : 'as repeated items followed by a required final item'}${path === '' ? '' : ` at '${path}'`}: the low-level types hold a list of two or more only where it is required and its last item is no separate kind, so a lone item would type`,
		proposal: shape === 'optional' ? 'Write the list in a required position, optional around the kind that holds it, or ask for the shape to be supported.' : 'Write the list as seq(item, repeat1(seq(separator, item))), or ask for the shape to be supported.',
		canProceed: false,
		details: { path, shape, ...(list === undefined ? {} : { list }) }
	}));
}
