import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/model/delimiter';
import type { ListOptions } from '@semmetree/types';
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
const heldTwo = loose.parameters(strictTwo).elements();

export const counts: readonly [
	Same<Count<ReturnType<typeof strictOne.items>>, 1>,
	Same<Count<ReturnType<typeof strictTwo.items>>, 2>,
	Same<Count<ReturnType<typeof looseOne.items>>, 1>,
	Same<Count<ReturnType<typeof looseTwo.items>>, 2>,
	Same<Count<ReturnType<typeof heldTwo.items>>, 2>
] = [true, true, true, true, true];

const options: ListOptions<{ delimiter?: Delimiter.Trailing }> = { delimiter: Delimiter.Trailing };
const groups = strict.parametersElements({ content: p }, { content: q });
export const strictGroup: 1 = strict.parametersElements({ content: p }).items().length;
export const looseGroup: 1 = loose.parametersElements({ content: p }).items().length;
export const strictFirst: 2 = strict.parametersElements({ content: p }, q).items().length;
export const looseFirst: 2 = loose.parametersElements({ content: p }, q).items().length;
export const looseLast: 2 = loose.parametersElements(p, { content: q }).items().length;
export const bothGroups: 2 = groups.items().length;
export const heldGroups: 2 = loose.parameters(groups).elements().items().length;
export const withOptions: 2 = loose.parametersElements(options, { content: p }, q).items().length;
export const withEmptyOptions: 1 = strict.parametersElements({}, { content: p }).items().length;

declare const params: (typeof p)[];
const spread = loose.parametersElements({ content: p }, ...params);
export const unknownLength: Same<Count<ReturnType<typeof spread.items>>, number> = true;
