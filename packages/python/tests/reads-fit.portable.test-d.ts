import type { UnfitReads } from '../../types/tests/support/reads-fit.ts';
import type { PythonMap } from '../src/portable/map.ts';

type Unfit = UnfitReads<PythonMap>;

export const everyReadFitsItsInput: [Unfit] extends [never] ? true : Unfit = true;
