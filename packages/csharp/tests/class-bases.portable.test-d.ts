import type * as V from '../../types/src/vocabulary/index.ts';
import type { CsharpMap } from '../src/portable/map.ts';

type Own<P extends keyof V.Paths<CsharpMap>> = V.PathInput<CsharpMap, P>;

export const chained: Own<'declaration.member.constructor'> = { name: 'C', parameters: [], statements: [], initializer: 'base', arguments: ['x'] };
export const sibling: Own<'declaration.member.constructor'>['initializer'] = 'this';
// @ts-expect-error a constructor calls one of its own class or of the class it extends
export const unknown: Own<'declaration.member.constructor'>['initializer'] = 'other';

export const derived: Own<'declaration.type.class'> = { name: 'A', members: [], extends: 'B', arguments: ['x'], implements: ['I'] };
// @ts-expect-error arguments are handed to the class a class extends
export const unnamed: Own<'declaration.type.class'> = { name: 'A', members: [], arguments: ['x'], implements: ['I'] };
// @ts-expect-error a class extends one class
export const several: Own<'declaration.type.class'>['extends'] = ['B', 'C'];
// @ts-expect-error a struct extends no class
export const struct: Own<'declaration.type.struct'>['extends'] = 'B';
