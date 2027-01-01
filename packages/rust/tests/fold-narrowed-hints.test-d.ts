/**
 * Type-level pins for a slot's hints: they take the element type its read
 * gives, a fold's narrowing included.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import type * as T from '../src/types.ts';

const rs = await createEngine(rust);

export function aUsePathTakesOnlyTheFoldMemberItsReadGives(): void {
	const list = rs.build.useList(rs.build.identifier('a'));
	const usePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'y' });
	const typePath = rs.build.qualifiedIdentifier({ qualifier: rs.build.genericType({ type: 'Vec', typeArguments: 'T' }), name: 'y' });
	rs.build.scopedUseList({ path: usePath, list });
	rs.build.scopedUseList({ path: 'x', list: [usePath] });
	// @ts-expect-error a path qualified by a generic type is a type path, which no use path is
	rs.build.scopedUseList({ path: typePath, list });
	// @ts-expect-error a use list's item is a use path, which no type path is
	rs.build.scopedUseList({ path: 'x', list: [typePath] });
	rs.build.useList(usePath);
	// @ts-expect-error a use list's builder takes the items its read gives, and no type path is one
	rs.build.useList(typePath);
}

export function aOneSlotUsePathTakesOnlyTheFoldMemberItsReadGives(): void {
	const usePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'y' });
	const typePath = rs.build.qualifiedIdentifier({ qualifier: rs.build.genericType({ type: 'Vec', typeArguments: 'T' }), name: 'y' });
	const group: T.UseWildcardGroup.BuildArgs = [usePath];
	// @ts-expect-error a path qualified by a generic type is a type path, which no use path is
	const typeGroup: T.UseWildcardGroup.BuildArgs = [typePath];
	const scope: T.VisibilityModifierPublicScopePath.BuildArgs = [usePath];
	// @ts-expect-error a visibility scope is a module path, which no type path is
	const typeScope: T.VisibilityModifierPublicScopePath.BuildArgs = [typePath];
	const bound: T.RangePatternLowerBounded.BuildArgs = [usePath];
	// @ts-expect-error a range pattern's bound is a value path, which no type path is
	const typeBound: T.RangePatternLowerBounded.BuildArgs = [typePath];
	void [group, typeGroup, scope, typeScope, bound, typeBound];
}
