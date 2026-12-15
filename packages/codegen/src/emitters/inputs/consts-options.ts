export interface TokenInteriorSlotInput {
	readonly name: string;
	readonly propertyName: string;
	readonly flag?: true;
}

export interface TokenInteriorInput {
	readonly kind: string;
	readonly regex: string;
	readonly slots: readonly TokenInteriorSlotInput[];
}

export interface BitflagMemberInput {
	readonly name: string;
	readonly shift: number;
}

export interface BitflagEnumInput {
	readonly name: string;
	readonly kind: string;
	readonly field: string;
	readonly none: boolean;
	readonly members: readonly BitflagMemberInput[];
}

export interface ConstsEmitInput {
	readonly interiors: readonly TokenInteriorInput[];
	readonly innerKinds: readonly string[];
	readonly bitflags: readonly BitflagEnumInput[];
}
