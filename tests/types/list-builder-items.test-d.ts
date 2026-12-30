import { createEngine } from '@sittir/common';
import { Delimiter } from '@sittir/model/delimiter';
import type { Admit, ListOptions, NarrowingMember } from '@sittir/types';
import rust from '../../packages/rust/src/index.ts';

const strict = (await createEngine(rust, { api: 'strict' })).build;
const loose = (await createEngine(rust)).build;

type Count<List> = List extends { readonly length: infer Length } ? Length : 'not a list';
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

const p = strict.parameter({ mutable: false, name: strict.identifier('a'), type: strict.identifier('A') });
const q = strict.parameter({ mutable: false, name: strict.identifier('b'), type: strict.identifier('B') });

const strictOne = strict.parametersElements(p);
const strictTwo = strict.parametersElements(p, q);
const looseOne = loose.parametersElements(p);
const looseTwo = loose.parametersElements(p, q);
const paramsWithTwo = loose.parameters(strictTwo);
const aliasOfParams = paramsWithTwo;
paramsWithTwo.$update((draft) => {
	draft.elements = undefined;
});
// @ts-expect-error An edit through another handle can remove the elements.
void aliasOfParams.elements().length;
type Held<L extends { readonly [NarrowingMember]: { elements(): unknown } }> = ReturnType<L[typeof NarrowingMember]['elements']>;
type HeldCount<L extends { items(): readonly unknown[] }> = Count<ReturnType<L['items']>>;

type GivenCount<L extends { readonly [NarrowingMember]: { items(): readonly unknown[] } }> = Count<
	ReturnType<L[typeof NarrowingMember]['items']>
>;

const options: ListOptions<{ delimiter?: Delimiter.Trailing }> = { delimiter: Delimiter.Trailing };
const strictGroup = strict.parametersElements({ content: p });
const looseGroup = loose.parametersElements({ content: p });
const strictFirst = strict.parametersElements({ content: p }, q);
const looseFirst = loose.parametersElements({ content: p }, q);
const looseLast = loose.parametersElements(p, { content: q });
const groups = strict.parametersElements({ content: p }, { content: q });
const paramsWithGroups = loose.parameters(groups);
const withOptions = loose.parametersElements(options, { content: p }, q);
const withEmptyOptions = strict.parametersElements({}, { content: p });
const replaced = strictTwo.$with.items(q);

type GivenCounts = readonly [
	GivenCount<typeof strictOne>,
	GivenCount<typeof strictTwo>,
	GivenCount<typeof looseOne>,
	GivenCount<typeof looseTwo>,
	HeldCount<Held<typeof paramsWithTwo>>,
	GivenCount<typeof strictGroup>,
	GivenCount<typeof looseGroup>,
	GivenCount<typeof strictFirst>,
	GivenCount<typeof looseFirst>,
	GivenCount<typeof looseLast>,
	GivenCount<typeof groups>,
	HeldCount<Held<typeof paramsWithGroups>>,
	GivenCount<typeof withOptions>,
	GivenCount<typeof withEmptyOptions>,
	GivenCount<typeof replaced>
];
export const givenCounts: Same<GivenCounts, readonly [1, 2, 1, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2, 1, 1]> = true;

declare const params: (typeof p)[];
const spread = loose.parametersElements({ content: p }, ...params);
export const unknownLength: Same<GivenCount<typeof spread>, number> = true;

type Single = Admit<{
	readonly $type: typeof strictOne.$type;
	readonly items: () => readonly [rust.AttributedParameter.Bound];
}>;
export const accepted: Single = strictOne;
// @ts-expect-error A position that accepts one parameter rejects a pair.
export const refused: Single = strictTwo;

const alias = strictTwo;
strictTwo.$update((draft) => {
	draft.splice(0, 1);
});
export const liveLength: Same<typeof alias.length, number> = true;
export const structuralLength: Same<Count<ReturnType<typeof alias.items>>, number> = true;
export const forwarded: Same<ReturnType<typeof paramsWithTwo.elements>, ReturnType<rust.Parameters.Bound['elements']>> = true;
export const replacedLength: Same<Count<ReturnType<typeof replaced.items>>, number> = true;
// @ts-expect-error An edit through another handle can remove the second item.
export const second: NonNullable<(typeof alias)[number]> = alias[1];
// @ts-expect-error The structural read is subject to the same edits.
export const stale = alias.items()[1].content();
