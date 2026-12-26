export interface ConfigEmitInput {
	readonly stable: boolean;
}

export type IndexEmitInput = Readonly<Record<never, never>>;

export interface PortableGuardsInput {
	readonly surface: string;
	readonly is: string;
	readonly map: { readonly module: string; readonly name: string };
}

export interface DescriptorEmitInput {
	readonly grammar: string;
	readonly api: string;
	readonly fileTypes: readonly string[];
	readonly portable?: PortableGuardsInput;
}

export interface ReparseHostsEmitInput {
	readonly hosts: Readonly<Record<string, string>>;
	readonly priority: readonly string[];
	readonly gated: readonly string[];
}
