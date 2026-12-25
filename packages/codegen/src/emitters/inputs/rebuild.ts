import type { ValueExpression } from './value-expression.ts';

export interface RebuildEmitInput {
	readonly command: string;
	readonly grammar: string;
	readonly engine: string;
	readonly descriptor: string;
	readonly strict: boolean;
	readonly name: string;
	readonly value: ValueExpression;
}
