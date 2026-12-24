/**
 * Type-level pins: a word whose literal text its slot refuses is a compile error where it is placed; a word the slot
 * admits, or whose text is only known at run time, is accepted.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import type * as T from '../src/types.ts';
import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);
const strict = await createEngine(typescript, { api: 'strict' });

declare const namespaceImport: T.NamespaceImport.Parsed;

export function refusedLiterals(): void {
	// @ts-expect-error 'class' is a reserved word at ImportSpecifierName.name
	strict.build.importSpecifierName({ name: strict.build.identifier('class') });
	// @ts-expect-error 'default' is ExportSpecifier.name's keyword
	strict.build.exportSpecifier({ name: strict.build.identifier('default') });
	// @ts-expect-error the loose builder refuses the word too
	ts.build.importSpecifierName({ name: ts.build.identifier('class') });
	// @ts-expect-error a positional slot refuses it
	strict.build.throwStatement(strict.build.identifier('for'));
	// @ts-expect-error a list's items refuse it
	strict.build.object(strict.build.identifier('x'), strict.build.identifier('for'));
	// @ts-expect-error a built node's setter refuses it
	strict.build.importSpecifierName({ name: strict.build.identifier('x') }).$with.name(strict.build.identifier('class'));
	// @ts-expect-error a setter whose input hint names a node type rather than the config refuses it
	namespaceImport.$with.name(strict.build.identifier('class'));
}

export function admittedWords(text: string, read: T.Identifier.Parsed): readonly unknown[] {
	return [
		strict.build.exportSpecifier({ name: read }),
		strict.build.exportSpecifier({ name: strict.build.identifier('class') }),
		strict.build.throwStatement(read),
		ts.build.exportSpecifier({ name: ts.build.identifier(text) }),
		strict.build.exportSpecifier({ name: strict.build.identifier('x') }).$with.name(strict.build.identifier('y')),
		namespaceImport.$with.name(strict.build.identifier('y')),
		strict.build.exportSpecifier({ name: strict.build.identifier('x') }),
		strict.build.exportSpecifier({ name: strict.build.identifier(text) }),
		strict.build.memberExpression({ object: strict.build.identifier('a'), operator: ts.kinds.Dot, property: strict.build.identifier('class') })
	];
}
