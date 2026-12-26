import type { ReadsFitIn, ReadsFitOutside } from '../../types/tests/support/reads-fit.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

export const everyDeclarationReadFitsItsInput: ReadsFitIn<TypeScriptMap, 'declaration'> = true;
export const everyExpressionReadFitsItsInput: ReadsFitIn<TypeScriptMap, 'expression'> = true;
export const everyOtherReadFitsItsInput: ReadsFitOutside<TypeScriptMap, 'declaration' | 'expression'> = true;
