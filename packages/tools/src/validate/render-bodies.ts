import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { grammarPackageDir, sittirDirOf } from '@sittir/codegen/grammars';
import type { TemplateRule } from '@sittir/types';
import type { Body } from '@sittir/model/render-body';
import { load } from '../codegen-surface.ts';

const { INDENT_TEXT, DEDENT_TEXT } = await load('spacing');

export function renderBodiesPath(grammar: string): string {
	return join(sittirDirOf({ dir: grammarPackageDir(grammar) }), 'render-bodies.json');
}

export function loadRenderBodies(grammar: string): Map<string, Body> {
	const path = renderBodiesPath(grammar);
	if (!existsSync(path)) throw new Error(`render-bodies: no catalog at ${path} — regenerate with \`sittir gen\``);
	const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Body>;
	return new Map(Object.entries(parsed));
}

export function deriveRuleKinds(grammar: string): Set<string> {
	return new Set(loadRenderBodies(grammar).keys());
}

export function bodyToLegacyRule(body: Body): TemplateRule {
	const clauses: Record<string, string> = {};
	const legacy = (nodes: Body): string => {
		let out = '';
		for (const node of nodes) {
			switch (node.kind) {
				case 'text':
					out += node.text;
					break;
				case 'tokenSeam':
					out += node.text;
					break;
				case 'indent':
					out += INDENT_TEXT;
					break;
				case 'dedent':
					out += DEDENT_TEXT;
					break;
				case 'space':
					out += ' ';
					break;
				case 'adjacent':
				case 'seam':
				case 'wordSeam':
					break;
				case 'slot':
					out += `$${node.name.toUpperCase()}`;
					break;
				case 'if':
					for (const arm of node.arms) {
						const clause = arm.kinds === undefined ? [arm.test, ...(arm.or ?? [])].join('_or_') : `${arm.test}_${arm.kinds.join('_')}`;
						clauses[`${clause}_clause`] = legacy(arm.body);
						out += `$${clause.toUpperCase()}_CLAUSE`;
					}
					if (node.fallback !== undefined) out += legacy(node.fallback);
					break;
				case 'repeat':
					clauses[`${node.test}_clause`] = legacy(node.body);
					out += `$${node.test.toUpperCase()}_CLAUSE`;
					break;
				default: {
					const _exhaustive: never = node;
					throw new Error(`bodyToLegacyRule: unhandled node ${(_exhaustive as { kind: string }).kind}`);
				}
			}
		}
		return out;
	};
	const template = legacy(body);
	if (Object.keys(clauses).length === 0) return template;
	return { template, ...clauses } as TemplateRule;
}
