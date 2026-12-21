export interface KindMemberInput {
	readonly member: string;
	readonly id: number;
}

export interface KindsEmitInput {
	readonly members: readonly KindMemberInput[];
	readonly errorMember: string;
}
