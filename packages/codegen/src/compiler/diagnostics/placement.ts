import { placementOf, type Placement } from '../../dsl/rule-metadata.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import type { RawGrammar } from '../types.ts';

interface RuleNode {
	readonly type?: unknown;
	readonly [key: string]: unknown;
}

interface TokenTies {
	readonly doubleImmediate: boolean;
	readonly strings: ReadonlyMap<string, string>;
}

const TOKEN_WRAPPERS = new Set(['TOKEN', 'IMMEDIATE_TOKEN', 'PREC', 'PREC_LEFT', 'PREC_RIGHT', 'PREC_DYNAMIC', 'ALIAS', 'FIELD', 'RESERVED']);

const isNode = (value: unknown): value is RuleNode => typeof value === 'object' && value !== null && !Array.isArray(value);
const isToken = (node: RuleNode): boolean => node.type === 'TOKEN' || node.type === 'IMMEDIATE_TOKEN';
const isRepetition = (node: RuleNode): boolean => node.type === 'REPEAT' || node.type === 'REPEAT1';
const isImmediate =(node: RuleNode): boolean => node.type === 'IMMEDIATE_TOKEN' || (node.type === 'TOKEN' && node.immediate === true);
const childrenOf = (node: RuleNode): unknown[] => [...(Array.isArray(node.members) ? node.members : []), ...(node.content === undefined ? [] : [node.content])];

function visitNodes(rule: unknown, visit: (node: RuleNode) => boolean): void {
	if (Array.isArray(rule)) return rule.forEach((member) => visitNodes(member, visit));
	if (!isNode(rule)) return;
	if (visit(rule)) for (const child of childrenOf(rule)) visitNodes(child, visit);
}

function tokenTies(rules: Readonly<Record<string, unknown>>): TokenTies {
	let doubleImmediate = false;
	const strings = new Map<string, string>();
	for (const body of Object.values(rules))
		visitNodes(body, (node) => {
			if (!isToken(node)) return true;
			let immediates = 0;
			let inner: unknown = node;
			while (isNode(inner) && typeof inner.type === 'string' && TOKEN_WRAPPERS.has(inner.type)) {
				if (isImmediate(inner)) immediates += 1;
				inner = inner.content;
			}
			if (isNode(inner) && inner.type === 'STRING' && typeof inner.value === 'string') strings.set(inner.value, `${isImmediate(node) ? 'token.immediate' : 'token'}(${JSON.stringify(inner.value)})`);
			else if (immediates >= 2) doubleImmediate = true;
			return false;
		});
	return { doubleImmediate, strings };
}

function reachableRules(rules: Readonly<Record<string, unknown>>, extras: readonly unknown[]): ReadonlySet<string> {
	const start = Object.keys(rules)[0];
	const reached = new Set<string>();
	const pending = start === undefined ? [] : [start];
	const reach = (rule: unknown) =>
		visitNodes(rule, (node) => {
			if (node.type === 'SYMBOL' && typeof node.name === 'string' && node.name in rules && !reached.has(node.name)) pending.push(node.name);
			return true;
		});
	reach(extras);
	for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
		if (reached.has(name)) continue;
		reached.add(name);
		reach(rules[name]);
	}
	return reached;
}

const sameTarget = (node: unknown, target: RuleNode): boolean =>
	isNode(node) && node.type === target.type && (target.type === 'SYMBOL' ? node.name === target.name : node.value === target.value);
const targetName = (target: RuleNode): string => String(target.type === 'SYMBOL' ? target.name : target.value);

const aliasNameOf = (node: RuleNode): string => (node.named === false ? `anonymous '${String(node.value)}'` : `'${String(node.value)}'`);

function aliasesOf(target: RuleNode, raw: Pick<RawGrammar, 'rules' | 'extras'>, reachable: ReadonlySet<string>): { readonly unaliased: boolean; readonly aliases: ReadonlySet<string> } {
	let unaliased = raw.extras.some((extra) => sameTarget(extra, target));
	const aliases = new Set<string>();
	const visit = (rule: unknown, under: string | undefined): void => {
		if (Array.isArray(rule)) return rule.forEach((member) => visit(member, under));
		if (!isNode(rule) || isToken(rule)) return;
		if (sameTarget(rule, target)) {
			if (under === undefined) unaliased = true;
			else aliases.add(under);
			return;
		}
		const inner = rule.type === 'ALIAS' ? aliasNameOf(rule) : isRepetition(rule) ? undefined : under;
		for (const child of childrenOf(rule)) visit(child, inner);
	};
	for (const name of reachable) visit(raw.rules[name], undefined);
	return { unaliased, aliases };
}

function stringReason(node: RuleNode, ties: TokenTies): string | undefined {
	const content = node.type === 'ALIAS' ? node.content : node;
	if (!isNode(content) || content.type !== 'STRING' || typeof content.value !== 'string') return undefined;
	const tie = ties.strings.get(content.value) ?? (ties.doubleImmediate ? 'a pattern token under two token.immediate wrappers' : undefined);
	return tie === undefined ? undefined : `the placed '${content.value}' can tie ${tie}, which token order would decide`;
}

function aliasReason(node: RuleNode, raw: Pick<RawGrammar, 'rules' | 'extras' | 'inline'>, reachable: ReadonlySet<string>): string | undefined {
	if (node.type !== 'ALIAS' || !isNode(node.content)) return undefined;
	const target = node.content;
	if (target.type === 'SYMBOL' && raw.inline.includes(String(target.name))) return undefined;
	const { unaliased, aliases } = aliasesOf(target, raw, reachable);
	const others = [...aliases].filter((alias) => alias !== aliasNameOf(node));
	if (unaliased || others.length === 0) return undefined;
	const name = targetName(target);
	return `the placed alias of '${name}' as ${aliasNameOf(node)} can change the default alias tree-sitter gives '${name}' (aliased also as ${others.join(', ')}, never unaliased)`;
}

export function placementRecords(raw: Pick<RawGrammar, 'name' | 'rules' | 'extras' | 'inline'>): GrammarDiagnostic[] {
	const placed: { readonly node: RuleNode; readonly placement: Placement }[] = [];
	for (const body of Object.values(raw.rules))
		visitNodes(body, (node) => {
			const placement = placementOf(node.metadata);
			if (placement !== undefined) placed.push({ node, placement });
			return true;
		});
	if (placed.length === 0) return [];
	const ties = tokenTies(raw.rules);
	const reachable = reachableRules(raw.rules, raw.extras);
	return placed.flatMap(({ node, placement }): GrammarDiagnostic[] => {
		const reason = stringReason(node, ties) ?? aliasReason(node, raw, reachable);
		if (reason === undefined) return [];
		return [
			{
				scope: 'grammar',
				code: 'narrow-invalid',
				severity: 'fail',
				canProceed: false,
				grammar: raw.name,
				ownerKind: placement.ownerKind,
				message: `${placement.entry}: ${reason}, through the supertype '${placement.supertype}'`,
				details: { supertype: placement.supertype, entry: placement.entry }
			}
		];
	});
}
