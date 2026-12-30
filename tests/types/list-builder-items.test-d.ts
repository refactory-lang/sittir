import { createEngine } from '@sittir/common';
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
