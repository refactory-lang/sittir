export const WITNESSED_CAUSES = ['accepts-other-kind', 'semantic-gap', 'rejects-valid-syntax', 'misreads-valid-syntax', 'accepts-invalid-syntax', 'ruled-narrowing'] as const;

export type WitnessedCause = (typeof WITNESSED_CAUSES)[number];

export type RuleCause = 'alias-shape' | WitnessedCause;

export type WitnessFormItem = string | { readonly symbol: string };

export interface OtherKindWitness {
	readonly text: string;
	readonly form: readonly WitnessFormItem[];
	readonly kind: string;
}

export interface SemanticGapWitness extends OtherKindWitness {
	readonly meaning: string;
}

export type MisreadWitness = OtherKindWitness & ({ readonly read: string; readonly nodeText?: undefined } | { readonly read?: undefined; readonly nodeText: string });

export interface InvalidSyntaxWitness extends OtherKindWitness {
	readonly production: string;
	readonly counterpart?: string;
}

export interface RuledNarrowingWitness extends OtherKindWitness {
	readonly ruling: string;
	readonly counterpart?: string;
}

export type Witnesses<W> = readonly [W, ...W[]];

interface CauseWitnesses {
	readonly 'accepts-other-kind': OtherKindWitness;
	readonly 'semantic-gap': SemanticGapWitness;
	readonly 'rejects-valid-syntax': OtherKindWitness;
	readonly 'misreads-valid-syntax': MisreadWitness;
	readonly 'accepts-invalid-syntax': InvalidSyntaxWitness;
	readonly 'ruled-narrowing': RuledNarrowingWitness;
}

export type CauseWitness<C extends WitnessedCause> = CauseWitnesses[C];

export type CausePair =
	| { readonly [C in WitnessedCause]: readonly [C, Witnesses<CauseWitness<C>>] }[WitnessedCause]
	| readonly [Exclude<RuleCause, WitnessedCause>];

export interface DeclaredCause {
	readonly cause: RuleCause;
	readonly witnesses?: Witnesses<OtherKindWitness>;
}

export type RuleCauseDeclaration =
	| { readonly kind: 'reauthored'; readonly causes: readonly DeclaredCause[]; readonly fields?: Readonly<Record<string, string>> }
	| { readonly kind: 'vocabulary'; readonly serves?: string };

export interface ReauthoredOptions {
	readonly fields: Readonly<Record<string, string>>;
}

export interface VocabularyOptions {
	readonly serves: string;
}

const RULE_CAUSE = Symbol.for('semmetree.ruleCause');

function tag<F extends (...args: never[]) => unknown>(body: F, declaration: RuleCauseDeclaration): F {
	Object.defineProperty(body, RULE_CAUSE, { value: declaration, enumerable: false, writable: false });
	return body;
}

function declaredCause([cause, witnesses]: CausePair): DeclaredCause {
	return witnesses === undefined ? { cause } : { cause, witnesses };
}

export function reauthored<F extends (...args: never[]) => unknown, C extends WitnessedCause>(
	cause: C,
	witnesses: Witnesses<CauseWitness<C>>,
	body: F,
	options?: ReauthoredOptions
): F;
export function reauthored<F extends (...args: never[]) => unknown>(cause: Exclude<RuleCause, WitnessedCause>, body: F, options?: ReauthoredOptions): F;
export function reauthored<F extends (...args: never[]) => unknown>(causes: readonly [CausePair, CausePair, ...CausePair[]], body: F, options?: ReauthoredOptions): F;
export function reauthored<F extends (...args: never[]) => unknown>(
	first: RuleCause | readonly [CausePair, ...CausePair[]],
	...rest: [F, ReauthoredOptions?] | [Witnesses<OtherKindWitness>, F, ReauthoredOptions?]
): F {
	const at = typeof rest[0] === 'function' ? 0 : 1;
	const body = rest[at] as F;
	const options = rest[at + 1] as ReauthoredOptions | undefined;
	const pairs = (typeof first === 'string' ? [at === 0 ? [first] : [first, rest[0]]] : first) as readonly [CausePair, ...CausePair[]];
	const causes = pairs.flatMap((pair) => [declaredCause(pair)]);
	return tag(body, options === undefined ? { kind: 'reauthored', causes } : { kind: 'reauthored', causes, fields: options.fields });
}

export function vocabulary<F extends (...args: never[]) => unknown>(body: F): F;
export function vocabulary<F extends (...args: never[]) => unknown>(options: VocabularyOptions, body: F): F;
export function vocabulary<F extends (...args: never[]) => unknown>(first: F | VocabularyOptions, body?: F): F {
	if (body === undefined) return tag(first as F, { kind: 'vocabulary' });
	return tag(body, { kind: 'vocabulary', serves: (first as VocabularyOptions).serves });
}

export function withRuleCause<F extends (...args: never[]) => unknown>(body: F, declaration: RuleCauseDeclaration): F {
	return tag(body, declaration);
}

export function ruleCauseOf(fn: unknown): RuleCauseDeclaration | undefined {
	if (typeof fn !== 'function') return undefined;
	return (fn as { [RULE_CAUSE]?: RuleCauseDeclaration })[RULE_CAUSE];
}
