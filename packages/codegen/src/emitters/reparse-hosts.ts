import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { REPARSE_HOST_PRIORITY } from '../dsl/wire/reparse-hosts.ts';
import type { ReparseHostsConfig } from '@sittir/model/reparse-hosts';

export function emitReparseHosts(config: ReparseHostsConfig | undefined): string | undefined {
	if (config === undefined) return undefined;
	const rows = Object.entries(config.hosts).map(([kind, template]) => `\t\t${asciiJson(kind)}: ${asciiJson(template)}`);
	return [
		GENERATED_HEADER,
		'',
		'export const REPARSE_HOSTS = {',
		'\thosts: {',
		rows.join(',\n'),
		'\t},',
		`\tpriority: ${asciiJson(config.priority ?? REPARSE_HOST_PRIORITY)},`,
		`\tgated: ${asciiJson(config.gated ?? [])}`,
		'} as const;',
		''
	].join('\n');
}
