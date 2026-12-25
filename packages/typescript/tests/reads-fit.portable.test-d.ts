import type { UnfitReads } from '../../types/tests/support/reads-fit.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type Unfit = UnfitReads<TypeScriptMap>;

export const everyReadFitsItsInput: [Unfit] extends [never] ? true : Unfit = true;
