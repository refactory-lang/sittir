import type { ReadsFitIn, ReadsFitOutside } from '../../types/tests/support/reads-fit.ts';
import type { RustMap } from '../src/portable/map.ts';

export const everyDeclarationReadFitsItsInput: ReadsFitIn<RustMap, 'declaration'> = true;
export const everyExpressionReadFitsItsInput: ReadsFitIn<RustMap, 'expression'> = true;
export const everyOtherReadFitsItsInput: ReadsFitOutside<RustMap, 'declaration' | 'expression'> = true;
