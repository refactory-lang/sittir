import type { PortableValueBuild } from '@semmetree/model/portable-table';

export interface PortableEmitSlot {
	readonly paths: readonly string[];
	readonly texts: readonly string[];
	readonly unmapped: readonly string[];
	readonly string: boolean;
	readonly scalars: readonly ('bigint' | 'number' | 'true' | 'false')[];
	readonly optional: boolean;
	readonly lists?: true;
	readonly narrowed: readonly string[];
	readonly wrapped?: true;
	readonly holes?: true;
	readonly textPath?: string;
	readonly structured?: true;
	readonly arms?: Readonly<Record<string, readonly string[]>>;
	readonly apart?: true;
	readonly withheld?: Readonly<Record<string, readonly string[]>>;
}

export interface PortableOwnTextClaim {
	readonly kind: string;
	readonly fixed?: string;
	readonly pattern?: string;
}

export interface PortableEmitInput<Table> {
	readonly grammar: string;
	readonly map: string;
	readonly node: string;
	readonly imports: { readonly vocabulary: string; readonly builders: string; readonly map: string; readonly utils: string; readonly nodes: string; readonly types: string; readonly internal: string; readonly surface: string; readonly words: string };
	readonly table: Table;
	readonly slots: Readonly<Record<string, Readonly<Record<string, PortableEmitSlot>>>>;
	readonly viewed: readonly string[];
	readonly textPaths: readonly string[];
	readonly neededLists?: Readonly<Record<string, readonly (readonly (readonly string[])[])[]>>;
	readonly fixedTexts?: Readonly<Record<string, readonly string[]>>;
	readonly textInputs: readonly string[];
	readonly textValues: readonly string[];
	readonly textKinds: readonly string[];
	readonly holes: readonly (readonly [holder: number, key: string])[];
	readonly readsEmptyWhenAbsent?: Readonly<Record<string, readonly string[]>>;
	readonly pathHolders?: Readonly<Record<string, string>>;
	readonly modifierHolders?: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly lackedLists?: Readonly<Record<string, Readonly<Record<string, string | null>>>>;
	readonly textChoices?: Readonly<Record<string, readonly string[]>>;
	readonly valueBuilds?: Readonly<Record<string, PortableValueBuild>>;
	readonly ownTextClaims?: Readonly<Record<string, Readonly<Record<number, PortableOwnTextClaim>>>>;
	readonly decided: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly narrowings: Readonly<Record<number, string>>;
	readonly copies?: readonly string[];
	readonly folds?: Readonly<Record<number, string>>;
	readonly tails?: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>>>;
}

export type PortableEmitCode = 'portable-emit-unplaced-path' | 'portable-emit-unplaced-arm' | 'portable-emit-unfit-slot' | 'emit-pinned-gap' | 'portable-emit-type' | 'portable-emit-tail-is-path' | 'portable-emit-ungenerated-read' | 'portable-emit-no-root-arm';

export interface PortableEmitDiagnostic {
	readonly code: PortableEmitCode;
	readonly path: string;
	readonly slot?: string;
	readonly message: string;
}
