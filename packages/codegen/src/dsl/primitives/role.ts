import type { GrammarRule } from '@sittir/model/grammar-json';
import type { AnyRule, Rule } from '@sittir/model/rule';
import { CHOICE, OPTIONAL, REPEAT, SEQ, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import type { ExternalRole } from '../../types/ir.ts';
import { isSymbolLike } from '../../types/runtime-shapes.ts';

let currentRoles: Map<string, ExternalRole> | null = null;

const VALID_ROLE_NAMES: ReadonlySet<ExternalRole['role']> = new Set(['indent', 'dedent', 'newline', 'sentinel', 'lookahead']);

export function role(symbol: Rule, roleName: ExternalRole['role']): Rule {
	if (!isSymbolLike(symbol)) {
		throw new Error(
			`role(): first argument must be a symbol reference (e.g. $._indent), got ${JSON.stringify(symbol)}`
		);
	}
	if (!VALID_ROLE_NAMES.has(roleName)) {
		throw new Error(
			`role(): second argument must be one of ${[...VALID_ROLE_NAMES].map((name) => `'${name}'`).join(' | ')}, got ${JSON.stringify(roleName)}`
		);
	}
	if (currentRoles !== null) {
		currentRoles.set(symbol.name, { role: roleName });
	}
	return symbol;
}

function namesWithRole(roles: ReadonlyMap<string, ExternalRole> | undefined, has: (role: ExternalRole['role']) => boolean): ReadonlySet<string> {
	return new Set([...(roles ?? [])].filter(([, { role }]) => has(role)).map(([name]) => name));
}

export function sentinelNamesOf(roles: ReadonlyMap<string, ExternalRole> | undefined): ReadonlySet<string> {
	return namesWithRole(roles, (role) => role === 'sentinel');
}

export function isZeroWidthRole(role: ExternalRole['role']): role is 'sentinel' | 'lookahead' {
	return role === 'sentinel' || role === 'lookahead';
}

export function zeroWidthNamesOf(roles: ReadonlyMap<string, ExternalRole> | undefined): ReadonlySet<string> {
	return namesWithRole(roles, isZeroWidthRole);
}

export function needsSentinel(rule: AnyRule | GrammarRule, sentinels: ReadonlySet<string>): boolean {
	if (sentinels.size === 0) return false;
	const needs = (node: AnyRule | GrammarRule): boolean => {
		switch (node.type) {
			case SYMBOL:
				return sentinels.has(node.name);
			case SEQ:
				return node.members.some(needs);
			case CHOICE:
				return node.members.length > 0 && node.members.every(needs);
			case OPTIONAL:
			case REPEAT:
				return false;
			default:
				return 'content' in node && typeof node.content === 'object' && needs(node.content as AnyRule | GrammarRule);
		}
	};
	return needs(rule);
}

function holdsOnlySentinels(rule: AnyRule | GrammarRule, sentinels: ReadonlySet<string>): boolean {
	switch (rule.type) {
		case SYMBOL:
			return sentinels.has(rule.name);
		case CHOICE:
			return rule.members.some((member) => member.type !== 'BLANK') && rule.members.every((member) => member.type === 'BLANK' || holdsOnlySentinels(member, sentinels));
		case OPTIONAL:
			return holdsOnlySentinels(rule.content as AnyRule | GrammarRule, sentinels);
		default:
			return false;
	}
}

export function besideSentinels<R extends AnyRule | GrammarRule>(rule: R, sentinels: ReadonlySet<string>): R {
	if (sentinels.size === 0 || (rule.type !== SEQ && rule.type !== CHOICE)) return rule;
	const members = (rule.members as R[]).filter((member) => rule.type !== SEQ || !holdsOnlySentinels(member, sentinels)).map((member) => besideSentinels(member, sentinels));
	if (rule.type === SEQ && members.length === 1 && rule.members.length > 1) return members[0]!;
	return members.length === rule.members.length && members.every((member, at) => member === rule.members[at]) ? rule : ({ ...rule, members } as R);
}

export function withRoleScope<T>(fn: () => T): {
	roles: Map<string, ExternalRole>;
	result: T;
} {
	const previous = currentRoles;
	const fresh = new Map<string, ExternalRole>();
	currentRoles = fresh;
	try {
		const result = fn();
		return { roles: fresh, result };
	} finally {
		currentRoles = previous;
	}
}
