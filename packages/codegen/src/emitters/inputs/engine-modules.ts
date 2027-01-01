export interface SpelledTriviaBuilder {
	readonly open: string;
	readonly close: string;
	readonly module: 'raw' | 'comments';
	readonly builder: string;
	readonly spelledType?: { readonly open: string; readonly close: string };
}

export interface BuilderModeImport {
	readonly mode: string;
	readonly module: string;
	readonly alias: string;
}

export interface RenderEngineEmitInput {
	readonly grammar: string;
	readonly rootTypeName: string;
}

export interface PortableModulesInput {
	readonly surface: string;
	readonly query: string;
	readonly build: string;
	readonly project: string;
	readonly structures: string;
	readonly map: { readonly module: string; readonly name: string };
}

export interface ApiEmitInput {
	readonly grammar: string;
	readonly api: string;
	readonly nodeType: string;
	readonly typeMap: string;
	readonly rootTypeName: string;
	readonly rootTreeTypeName: string;
	readonly rootKinds: readonly number[];
	readonly builderModes: readonly BuilderModeImport[];
	readonly commentCoercer?: string;
	readonly spelledTrivia: readonly SpelledTriviaBuilder[];
	readonly portable?: PortableModulesInput;
}

export interface BackendEmitInput {
	readonly grammar: string;
	readonly loader: string;
	readonly binaryName: string;
	readonly platformPackage: string;
	readonly renderNodeAbi: number;
}
