import type { UnfitReads } from '../../types/tests/support/reads-fit.ts';
import type { RustMap } from '../src/portable/map.ts';

type Unfit = UnfitReads<RustMap>;

export const everyReadFitsItsInput: [Unfit] extends [never] ? true : Unfit = true;
