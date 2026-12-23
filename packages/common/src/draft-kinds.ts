import type { EngineHandle } from './engine-scope.ts';
import type { Held } from './handle.ts';
import type { ListViewWrapper } from './list-fills.ts';

export type DraftSteps = readonly [step: DraftStep, ...inner: DraftStep[]];
export type DraftStep = readonly [kind: number, slot: string];

export type DraftProperty =
	| { readonly via: DraftSteps; readonly group?: string; readonly each?: undefined; readonly list?: undefined }
	| { readonly each: DraftSteps; readonly via?: undefined; readonly group?: undefined; readonly list?: undefined }
	| { readonly list: number; readonly via?: undefined; readonly group?: undefined; readonly each?: undefined };

export interface DraftKind {
	readonly build: (slots: Readonly<Record<string, unknown>>, options: object) => unknown;
	readonly many?: readonly string[];
	readonly units?: readonly string[];
	readonly texts?: readonly string[];
	readonly counts?: readonly string[];
	readonly crosses?: Readonly<Record<string, readonly string[]>>;
	readonly branch?: { readonly slots: readonly string[]; readonly required: readonly string[] };
	readonly properties?: Readonly<Record<string, DraftProperty>>;
	readonly settings?: readonly (readonly [option: string, storageKey: string])[];
	readonly list?: { readonly items: string; readonly wrapper?: ListViewWrapper; readonly singleElementNeedsTrailing?: true };
	readonly name?: (text: string) => unknown;
	readonly check?: (node: Readonly<Record<string, () => unknown>>, handle: EngineHandle) => void;
}

export type DraftKinds = Readonly<Record<number, DraftKind>>;

export type DraftLeaves = Readonly<Record<number, (literal: Held, holder: Held) => object>>;
