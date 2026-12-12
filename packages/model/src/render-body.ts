export interface TextNode {
	readonly kind: 'text';
	readonly text: string;
	readonly join?: JoinArm;
}

export interface SlotNode {
	readonly kind: 'slot';
	readonly name: string;
	readonly join?: JoinArm;
}

export interface SpaceNode {
	readonly kind: 'space';
}

export interface AdjacentNode {
	readonly kind: 'adjacent';
}

export interface SeamNode {
	readonly kind: 'seam';
	readonly field: string;
}

export interface WordSeamNode {
	readonly kind: 'wordSeam';
}

export interface IndentNode {
	readonly kind: 'indent';
}

export interface DedentNode {
	readonly kind: 'dedent';
}

export interface TokenSeamNode {
	readonly kind: 'tokenSeam';
	readonly text: string;
	readonly lexeme?: true;
}

export interface IfArm {
	readonly test: string;
	readonly kinds?: readonly string[];
	readonly or?: readonly string[];
	readonly requires?: readonly string[];
	readonly body: Body;
}

export interface IfNode {
	readonly kind: 'if';
	readonly padded?: true;
	readonly arms: readonly IfArm[];
	readonly fallback: Body | undefined;
	readonly fallbackRequires?: readonly string[];
}

export interface RepeatNode {
	readonly kind: 'repeat';
	readonly test: string;
	readonly body: Body;
}

export type BodyNode =
	| TextNode
	| SlotNode
	| RepeatNode
	| SpaceNode
	| AdjacentNode
	| SeamNode
	| IfNode
	| IndentNode
	| DedentNode
	| TokenSeamNode
	| WordSeamNode;

export type Body = readonly BodyNode[];

export interface JoinArm {
	readonly previous: boolean;
	readonly next: boolean;
}
