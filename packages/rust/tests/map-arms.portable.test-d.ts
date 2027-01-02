import type * as V from '../../types/src/vocabulary/index.ts';
import type { RustMap } from '../src/portable/map.ts';

interface WithArms<P extends string, Arms> extends Omit<RustMap, 'overrides'> {
	readonly overrides: { readonly [At in P]: { readonly $arms: Arms } };
}
type MisfitOf<P extends string, Arms> = V.Fits<WithArms<P, Arms>>;
type Variable = 'declaration.variable';
type Repetition = 'macro.repetition.one_or_more';
interface Unoverridden extends Omit<RustMap, 'overrides'> {
	readonly overrides: {};
}
type Token = NonNullable<V.Paths<Unoverridden>[Repetition]['tokens']>[number];

export const anArmOfItsPathFits: MisfitOf<Variable, { readonly let_declaration: V.Form<'name'> }> = true;
export const anArmTakesNoMemberItsPathLacks: MisfitOf<Variable, { readonly let_declaration: V.Form<never, never, { readonly colour: 'red' }> }> = { fitsNoDefault: 'declaration.variable.colour' };
export const anArmIsAForm: MisfitOf<Variable, { readonly let_declaration: 'name' }> = { fitsNoDefault: 'declaration.variable.$arms.let_declaration' };
export const anArmHoldsAListAsItsPathDoes: MisfitOf<Repetition, { readonly token_repetition: V.Form<never, never, { readonly tokens: Token[] }> }> = true;
export const anArmHoldsNoReadonlyList: MisfitOf<Repetition, { readonly token_repetition: V.Form<never, never, { readonly tokens: readonly Token[] }> }> = { fitsNoDefault: 'macro.repetition.one_or_more.$arms.token_repetition' };
