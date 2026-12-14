import type { PortableBuildTable } from '@sittir/types';
import type { PortableEmitCode, PortableEmitInput } from './portable-build.ts';
import type { ProjectionEmitInput } from './portable-project.ts';

export interface EmitInputs {
	'src/portable/build.ts': PortableEmitInput<PortableBuildTable>;
	'src/portable/project.ts': ProjectionEmitInput;
}

export type EmitModule = keyof EmitInputs;

export interface EmitRequest<M extends EmitModule = EmitModule> {
	readonly module: M;
	readonly file: string;
	readonly input: EmitInputs[M];
}

export type EmitCode = PortableEmitCode;

export interface EmitDiagnostic {
	readonly code: EmitCode;
	readonly module: EmitModule;
	readonly message: string;
	readonly path?: string;
	readonly slot?: string;
}

export interface EmitOutput {
	readonly text?: string;
	readonly diagnostics: readonly EmitDiagnostic[];
}
