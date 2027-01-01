/**
 * Type-level pins: a slot of several kinds takes a text that the slot's default kind builds from, as it takes that kind's items.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const { build } = await createEngine(typescript);

build.importType({ module: './a.js' });
build.importType({ module: ['./a.js'] });
build.exportDeclarationAll({ source: './a.js' });
build.importStatement.clause({ importClause: 'A', source: './a.js' });
// @ts-expect-error a number is no text of a string
build.importType({ source: 1 });
