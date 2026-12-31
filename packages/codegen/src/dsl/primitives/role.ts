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
