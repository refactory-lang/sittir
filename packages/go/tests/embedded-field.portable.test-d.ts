import type * as V from '../../types/src/vocabulary/index.ts';
import type { GoMap } from '../src/portable/map.ts';

type Field = V.PathInput<GoMap, 'declaration.member.field'>;
type Embedded = V.PathInput<GoMap, 'declaration.member.field.embedded'>;

export const named: Field = { $path: 'declaration.member.field', names: ['n'], type: 'int' };
export const embedded: Embedded = { $path: 'declaration.member.field.embedded', type: 'Base' };
// @ts-expect-error every other field has a name
export const nameless: Field = { $path: 'declaration.member.field', type: 'int' };
// @ts-expect-error an embedded field has none
export const both: Embedded = { $path: 'declaration.member.field.embedded', names: ['n'], type: 'Base' };
// @ts-expect-error nor an access level, which its type's name would give
export const level: V.PathInput<GoMap, 'declaration.member.field.embedded'>['$path'] = 'declaration.member.field.embedded.public';
