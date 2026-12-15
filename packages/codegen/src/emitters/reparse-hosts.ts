import { REPARSE_HOST_PRIORITY } from '../dsl/wire/reparse-hosts.ts';
import type { ReparseHostsConfig } from '@sittir/model/reparse-hosts';
import type { ReparseHostsEmitInput } from './inputs/small-modules.ts';

export function reparseHostsEmitInput(config: ReparseHostsConfig | undefined): ReparseHostsEmitInput | undefined {
	if (config === undefined) return undefined;
	return { hosts: config.hosts, priority: config.priority ?? REPARSE_HOST_PRIORITY, gated: config.gated ?? [] };
}
