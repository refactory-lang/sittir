import type { UnfitReads } from '../../types/tests/support/reads-fit.ts';
import type { JavaMap } from '../src/portable/map.ts';

type Unfit = UnfitReads<JavaMap>;

export const everyReadFitsItsInput: [Unfit] extends [never] ? true : Unfit = true;
