import type { ReadsFitIn, ReadsFitOutside } from '../../types/tests/support/reads-fit.ts';
import type { PythonMap } from '../src/portable/map.ts';

export const everyDeclarationReadFitsItsInput: ReadsFitIn<PythonMap, 'declaration'> = true;
export const everyExpressionReadFitsItsInput: ReadsFitIn<PythonMap, 'expression'> = true;
export const everyOtherReadFitsItsInput: ReadsFitOutside<PythonMap, 'declaration' | 'expression'> = true;
