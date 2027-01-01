import type * as V from '@semmetree/types/vocabulary';
import type { JavaMap } from '../src/portable/map.ts';

type Signature = V.Read<JavaMap, 'declaration.member.method.signature'>;

export const parametersAreAlwaysThere: undefined extends Signature['parameters'] ? false : true = true;
export const defaultValueCanHoldAValue: [Exclude<Signature['defaultValue'], undefined>] extends [never] ? false : true = true;
