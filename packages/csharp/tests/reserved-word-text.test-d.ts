/**
 * Type-level pins: a list given inside a list refuses a reserved word given as text, as the list does on its own, and still takes a name.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import { createEngine } from '@sittir/common';
import csharp from '../src/index.ts';

const { build } = await createEngine(csharp);

// @ts-expect-error `abstract` is a reserved word
build.attributeListPlain(['abstract']);
// @ts-expect-error `abstract` is a reserved word in the attribute list too
build.typeParameter({ name: 'T', attributes: [['abstract']] });
// @ts-expect-error `abstract` is a reserved word beside a name too
build.typeParameter({ name: 'T', attributes: [['Obsolete', 'abstract']] });

build.attributeListPlain(['Obsolete']);
build.typeParameter({ name: 'T', attributes: [['Obsolete']] });
build.typeParameter({ name: 'T', attributes: [['Obsolete'], ['A', 'B']] });
