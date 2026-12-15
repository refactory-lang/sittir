import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { REPARSE_HOST_PRIORITY } from '../dsl/wire/reparse-hosts.ts';
import type { ReparseHostsConfig } from '@sittir/model/reparse-hosts';
import type { ReparseHostsEmitInput } from './inputs/small-modules.ts';

export function reparseHostsEmitInput(config: ReparseHostsConfig | undefined): ReparseHostsEmitInput | undefined {
	if (config === undefined) return undefined;
	return { hosts: config.hosts, priority: config.priority ?? REPARSE_HOST_PRIORITY, gated: config.gated ?? [] };
}

export function reparseHostsText(input: ReparseHostsEmitInput): string {
	const rows = Object.entries(input.hosts).map(([kind, template]) => `\t\t${asciiJson(kind)}: ${asciiJson(template)}`);
	return [
		GENERATED_HEADER,
		'',
		'export const REPARSE_HOSTS = {',
		'\thosts: {',
		rows.join(',\n'),
		'\t},',
		`\tpriority: ${asciiJson(input.priority)},`,
		`\tgated: ${asciiJson(input.gated)}`,
		'} as const;',
		''
	].join('\n');
}
