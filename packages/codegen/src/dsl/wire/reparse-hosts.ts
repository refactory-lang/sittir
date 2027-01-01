import type { ReparseHostsShape } from '@semmetree/model/node-model';
import type { ReparseHostsConfig } from '@semmetree/model/reparse-hosts';

export const REPARSE_HOST_PRIORITY: readonly string[] = [
	'declaration',
	'statement',
	'_declaration_statement',
	'_simple_statement',
	'_compound_statement',
	'expression',
	'type',
	'pattern',
	'_expression',
	'_type',
	'_literal',
	'_literal_pattern',
	'_pattern'
];

export function resolvedReparseHosts(config: ReparseHostsConfig | undefined): ReparseHostsShape | null {
	return config === undefined ? null : { hosts: config.hosts, priority: config.priority ?? REPARSE_HOST_PRIORITY, gated: config.gated ?? [] };
}
