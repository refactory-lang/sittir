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
	readonly ends?: string;
}

export const EMPTY: Body = [];

export function text(value: string): Body {
	return value === '' ? EMPTY : [{ kind: 'text', text: value }];
}

export function slot(name: string): Body {
	return [{ kind: 'slot', name }];
}

export function gate(test: string, body: Body): Body {
	return [{ kind: 'if', arms: [{ test, body }], fallback: undefined }];
}

export function concat(...bodies: readonly Body[]): Body {
	const out: BodyNode[] = [];
	for (const body of bodies) {
		for (const node of body) {
			const prev = out[out.length - 1];
			if (prev?.kind === 'text' && node.kind === 'text') {
				const join = armOf(prev.join?.previous === true, node.join?.next === true);
				out[out.length - 1] = join === undefined ? { kind: 'text', text: prev.text + node.text } : { kind: 'text', text: prev.text + node.text, join };
				continue;
			}
			out.push(node);
		}
	}
	return out;
}

export function armOf(previous: boolean, next: boolean, ends?: string): JoinArm | undefined {
	return previous || next ? { previous, next, ...(next && ends !== undefined ? { ends } : {}) } : undefined;
}

export function bothArms(one: JoinArm | undefined, other: JoinArm | undefined): JoinArm | undefined {
	const nexts = [one, other].filter((arm) => arm?.next === true);
	const ends = nexts.every((arm) => arm!.ends !== undefined) ? [...new Set(nexts.flatMap((arm) => [...arm!.ends!]))].sort().join('') : undefined;
	return armOf(one?.previous === true || other?.previous === true, nexts.length > 0, ends);
}
