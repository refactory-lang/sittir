import type { ReadsFitIn, ReadsFitOutside } from '../../types/tests/support/reads-fit.ts';
import type { CsharpMap } from '../src/portable/map.ts';

export const everyDeclarationReadFitsItsInput: ReadsFitIn<CsharpMap, 'declaration'> = true;
export const everyExpressionReadFitsItsInput: ReadsFitIn<CsharpMap, 'expression'> = true;
export const everyOtherReadFitsItsInput: ReadsFitOutside<CsharpMap, 'declaration' | 'expression'> = true;
