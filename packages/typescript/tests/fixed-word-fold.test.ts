import { describe, expectTypeOf, it } from 'vitest';
import type { Admit } from '@semmetree/types';
import type { MappedType, MappedTypeReadonlyToken, TSKindId } from '../src/types.ts';

type HeldToken = NonNullable<MappedType.LooseConfig['readonlyToken']>;

describe('a kind whose fold carries a fixed word is taken bare only as itself', () => {
	it('keeps its own builder taking its content bare', () => {
		expectTypeOf<TSKindId.Dash>().toMatchTypeOf<MappedTypeReadonlyToken.Loose>();
	});

	it('types a holder as taking that kind only as itself', () => {
		expectTypeOf<Admit<MappedTypeReadonlyToken>>().toMatchTypeOf<HeldToken>();
		expectTypeOf<TSKindId.Dash>().not.toMatchTypeOf<HeldToken>();
	});
});
