export interface ConfigEmitInput {
	readonly stable: boolean;
}

export type IndexEmitInput = Readonly<Record<never, never>>;

export interface DescriptorEmitInput {
	readonly grammar: string;
	readonly api: string;
	readonly fileTypes: readonly string[];
	readonly portableSurface?: string;
}

export interface ReparseHostsEmitInput {
	readonly hosts: Readonly<Record<string, string>>;
	readonly priority: readonly string[];
	readonly gated: readonly string[];
}
