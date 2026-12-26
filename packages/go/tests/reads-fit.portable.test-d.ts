import type { ReadsFitIn, ReadsFitOutside } from '../../types/tests/support/reads-fit.ts';
import type { GoMap } from '../src/portable/map.ts';

export const everyDeclarationReadFitsItsInput: ReadsFitIn<GoMap, 'declaration'> = true;
export const everyExpressionReadFitsItsInput: ReadsFitIn<GoMap, 'expression'> = true;
export const everyOtherReadFitsItsInput: ReadsFitOutside<GoMap, 'declaration' | 'expression'> = true;
