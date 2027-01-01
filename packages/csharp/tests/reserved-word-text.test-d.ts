/**
 * Type-level pins: a slot of several kinds takes a text that the slot's default kind builds from, alone or as an item, and refuses a reserved word, also inside a list given as an item.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import { createEngine } from '@semmetree/common';
import csharp from '../src/index.ts';

const { build } = await createEngine(csharp);

// @ts-expect-error `abstract` is a reserved word
build.attributeListPlain(['abstract']);
// @ts-expect-error `abstract` is a reserved word in the attribute list too
build.typeParameter({ name: 'T', attributes: [['abstract']] });
// @ts-expect-error `abstract` is a reserved word as an item
build.typeParameter({ name: 'T', attributes: ['abstract'] });
// @ts-expect-error `abstract` is a reserved word alone
build.typeParameter({ name: 'T', attributes: 'abstract' });
// @ts-expect-error `abstract` is a reserved word beside a name too
build.typeParameter({ name: 'T', attributes: [['Obsolete', 'abstract']] });

build.attributeListPlain(['Obsolete']);
build.typeParameter({ name: 'T', attributes: [['Obsolete']] });
build.typeParameter({ name: 'T', attributes: [['Obsolete'], ['A', 'B']] });
build.typeParameter({ name: 'T', attributes: ['Obsolete', 'A'] });
build.typeParameter({ name: 'T', attributes: 'Obsolete' });
