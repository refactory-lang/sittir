import type { LayoutKindsRef } from '../../compiler/model/layout-kinds.ts';
import type { BoundaryArm } from '../boundary-arms.ts';

export interface RenderOptionsSpacingSite {
	readonly constName: string;
	readonly display: string;
	readonly address: string;
	readonly label: string;
	readonly allowedIds: readonly number[];
	readonly defaultId: number;
	readonly strength: 'Fallback' | 'Cascade' | 'Declared';
}

export interface RenderOptionsDelimiterSite {
	readonly constName: string;
	readonly display: string;
	readonly key: string;
	readonly allowed: number;
	readonly defaultBits: number;
}

export interface ArmSiteInput {
	readonly arm: number;
	readonly site: number;
}

export interface EdgeSiteInput {
	readonly before?: number;
	readonly after?: number;
	readonly beforeArms: readonly ArmSiteInput[];
	readonly afterArms: readonly ArmSiteInput[];
	readonly beforeBounds: readonly BoundaryArm[];
	readonly afterBounds: readonly BoundaryArm[];
}

export type SeatPathInput = { readonly via: 'content' } | { readonly via: 'field'; readonly field: number };

export interface SeatTableInput {
	readonly name: string;
	readonly cells: readonly (number | null)[];
}

export interface RunTableInput {
	readonly name: string;
	readonly anyName: string;
	readonly any?: number;
	readonly rows: readonly { readonly seat: number; readonly run: number }[];
}

export type AddressNodeInput =
	| {
			readonly kind: 'branch';
			readonly key: string;
			readonly path: string;
			readonly children: readonly AddressNodeInput[];
	  }
	| {
			readonly kind: 'Spacing' | 'Delimiter';
			readonly key: string;
			readonly sites: readonly { readonly constName: string; readonly path: string }[];
	  };

export interface RefusalTestInput {
	readonly json: string;
	readonly error: string;
}

export interface ResolveTestsInput {
	readonly branch?: RefusalTestInput;
	readonly differing?: { readonly json: string; readonly consts: readonly string[]; readonly value: number };
	readonly refused?: RefusalTestInput;
	readonly unbalanced?: RefusalTestInput;
}

/** How a doc comment starts: with `opens`, and with none of `unless`. */
export interface DocOpening {
	readonly opens: string;
	readonly unless: readonly string[];
}

export interface RenderOptionsEmitInput {
	readonly spacingSites: readonly RenderOptionsSpacingSite[];
	readonly delimiterSites: readonly RenderOptionsDelimiterSite[];
	readonly edgeSites: readonly EdgeSiteInput[];
	readonly edgeRows: readonly (number | null)[];
	readonly kindFlags: readonly number[];
	readonly leafEdges: readonly number[];
	readonly indentId: number;
	readonly dedentId: number;
	readonly depthSites: readonly { readonly kind: string; readonly sites: readonly number[] }[];
	readonly whitespace: readonly { readonly id: number; readonly text: string }[];
	readonly gaps: readonly { readonly bit: number; readonly id: number }[];
	readonly seatTables: readonly SeatTableInput[];
	readonly runTables: readonly RunTableInput[];
	readonly seatWrappers: readonly (SeatPathInput | null)[];
	readonly separatorSites: readonly (number | null)[];
	readonly tokenSeams: readonly (LayoutKindsRef | null)[];
	readonly newline: string;
	readonly indent: string;
	readonly indentChars: string;
	readonly newlineArms: readonly string[];
	readonly width: boolean;
	readonly docComments: readonly DocOpening[];
	readonly lineMayEndAfter: readonly string[];
	readonly linesEndInBracketsOnly: boolean;
	readonly addresses: readonly AddressNodeInput[];
	readonly tests: ResolveTestsInput;
}
