/**
 * Type-level tests for the words a position refuses: a leaf whose literal text is one of the words its declared
 * position carries is refused, naming the word and the path; a word the position admits, a word whose text is only
 * `string`, and a position that carries no words refuse nothing; the words change no type's assignability. A
 * position that carries only a node's words, read by the slot's key, passes them to a list's items and checks
 * nothing else.
 *
 * Run with: pnpm --filter @semmetree/types type-check
 */

import type { Admit, NodeMarker, LeafLiteral, RefuseUndeclared, RefusedWordsAt, RefusesWords, ShadowsTexts } from '../src/index.ts';

type Expect<T extends true> = T;
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

type Word<Text extends string = string> = LeafLiteral<7, Text>;
type Declared = {
	readonly name: Word & RefusesWords<'class' | 'default'>;
	readonly names?: readonly (Word & RefusesWords<'for'>)[];
	readonly free?: Word;
};

export type Refused = [
	Expect<Equal<RefuseUndeclared<{ name: Word<'class'> }, Declared>, { readonly refused: "'class' is a word this slot refuses: name" }>>,
	Expect<Equal<RefuseUndeclared<{ name: Word<'x'>; names: readonly [Word<'a'>, Word<'for'>] }, Declared>, { readonly refused: "'for' is a word this slot refuses: names.1" }>>,
	Expect<Equal<RefuseUndeclared<Word<'default'>, Word & RefusesWords<'default'>>, { readonly refused: "'default' is a word this slot refuses" }>>
];

export type Admitted = [
	Expect<Equal<RefuseUndeclared<{ name: Word<'x'> }, Declared>, unknown>>,
	Expect<Equal<RefuseUndeclared<{ name: Word<string> }, Declared>, unknown>>,
	Expect<Equal<RefuseUndeclared<{ name: Word<'x'>; free: Word<'class'> }, Declared>, unknown>>
];

interface Holder {
	readonly __refusedWords__?: { readonly name: 'class'; readonly names: 'for' };
}

export type ReadByKey = [
	Expect<Equal<RefuseUndeclared<Word<'class'>, RefusedWordsAt<Holder, 'name'>>, { readonly refused: "'class' is a word this slot refuses" }>>,
	Expect<Equal<RefuseUndeclared<readonly [Word<'a'>, Word<'for'>], RefusedWordsAt<Holder, 'names'>>, { readonly refused: "'for' is a word this slot refuses: 1" }>>,
	Expect<Equal<RefuseUndeclared<readonly [{ readonly key: Word<'x'> }], RefusedWordsAt<Holder, 'names'>>, unknown>>,
	Expect<Equal<RefuseUndeclared<-1, RefusedWordsAt<Holder, 'name'>>, unknown>>,
	Expect<Equal<RefusedWordsAt<Holder, 'free'>, never>>
];

type NarrowedNode = { readonly $type: 8; readonly pattern: () => Word } & NodeMarker;

export type Assignable = [
	Expect<Equal<Admit<NarrowedNode & RefusesWords<'class'>>, Admit<NarrowedNode>>>,
	Expect<Equal<Word<'class'> extends Declared['name'] ? true : false, true>>,
	Expect<Equal<Word extends Declared['name'] ? true : false, true>>,
	Expect<Equal<Declared['name'] extends Word ? true : false, true>>
];

type Narrower = { readonly $type?: 9; readonly name: string & ShadowsTexts<'_'> };
type TwoForms = Narrower | { readonly $type?: 9; readonly name: string & RefusesWords<'for'> };

export type ATextOneFormTakes = [
	Expect<Equal<RefuseUndeclared<{ readonly $type: 9; name: '_' }, Narrower>, { readonly refused: "'_' is a word this slot refuses: name" }>>,
	Expect<Equal<RefuseUndeclared<{ readonly $type: 9; name: '_' }, TwoForms>, unknown>>,
	Expect<Equal<RefuseUndeclared<readonly [{ readonly $type: 9; name: '_' }], readonly TwoForms[]>, unknown>>,
	Expect<Equal<RefuseUndeclared<'_', (string & ShadowsTexts<'_'>) | (string & ShadowsTexts<'_' | 'x'>)>, { readonly refused: "'_' is a word this slot refuses" }>>
];
