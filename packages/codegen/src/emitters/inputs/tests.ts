import type { ValueExpression } from './value-expression.ts';

export type NodeTestMatcher =
	| { readonly kind: 'toBe'; readonly value: ValueExpression }
	| { readonly kind: 'toBeDefined' }
	| { readonly kind: 'toBeGreaterThanZero' }
	| { readonly kind: 'toContain'; readonly text: string }
	| { readonly kind: 'notToThrow' };

export type NodeTestStatement =
	| { readonly kind: 'boundValue'; readonly name: string; readonly value: ValueExpression }
	| { readonly kind: 'expectation'; readonly actual: ValueExpression; readonly matcher: NodeTestMatcher }
	| { readonly kind: 'builtNodeCheck'; readonly node: string };

export interface NodeTestCase {
	readonly title: string;
	readonly knownFailure?: string;
	readonly statements: readonly NodeTestStatement[];
}

export interface NodeTestBlock {
	readonly title: string;
	readonly knownFailure?: string;
	readonly cases: readonly NodeTestCase[];
}

export interface NodeTestsEmitInput {
	readonly blocks: readonly NodeTestBlock[];
	readonly untested: readonly string[];
}
