/**
 * Type-level pins for declaration emit: a value typed by a slot setter, by a
 * builder's parameter, by `engine.render`, and by a fold's builder and its
 * setters is exported without an annotation, so the program's declaration emit
 * must name every type its hover shows (TS2883 or TS4023 otherwise).
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check` reports TS2883, and
 * `declaration-emit.test.ts` writes the declarations, which is what reports TS4023.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);
const rsStrict = await createEngine(rust, { api: 'strict' });

export const setter = rs.build.block().$with.statements;
export const builder = rsStrict.build.functionItem;
export const render = rs.render;
export const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'y' });
export const renamed = path.$with.name(rs.build.identifier('z'));
