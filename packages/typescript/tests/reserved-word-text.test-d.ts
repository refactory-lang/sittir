/**
 * Type-level pins: a slot refuses a reserved word given as text where no build takes it, itself or through the kind the text goes to, and still takes a reserved word that builds.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const { build, kinds } = await createEngine(typescript);

// @ts-expect-error `null` is a reserved word
build.typeAliasDeclaration({ name: 'N', value: 'null' });
// @ts-expect-error `class` is a reserved word
build.typeAliasDeclaration({ name: 'N', value: 'class' });
// @ts-expect-error `class` goes to the annotation's type, which refuses it
build.functionDeclaration({ name: 'f', parameters: [], returnType: 'class', body: [] });
// @ts-expect-error `class` is a reserved word
build.returnStatement('class');

build.typeAliasDeclaration({ name: 'N', value: kinds.Null });
build.typeAliasDeclaration({ name: 'N', value: 'this' });
build.typeAliasDeclaration({ name: 'N', value: 'undefined' });
build.typeAliasDeclaration({ name: 'N', value: 'A' });
build.typeAliasDeclaration({ name: 'N', value: 'A' as string });
build.returnStatement('null');
build.returnStatement('this');
