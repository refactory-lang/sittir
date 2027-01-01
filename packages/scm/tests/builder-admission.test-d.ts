/**
 * Type-level pins for what a builder admits where a slot names a node: a
 * node of the slot's kinds, built, parsed or a draft, checked by kind; never
 * a node of another kind, and never the storage shape.
 *
 * Compile-time only: `pnpm --filter @semmetree/scm type-check`.
 */

import type * as T from '../src/types.ts';
import scm from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const q = await createEngine(scm);
const qStrict = await createEngine(scm, { api: 'strict' });

export function draftsIntoBuilders(): string[] {
	const list = q.parse('[(a) (b)]\n').definitions()[0]!;
	if (!q.is.list(list)) return [];
	const draft = list.$with.definitions(...list.definitions());
	return [
		q.build.fieldDefinition({ name: 'f', definition: draft }).$render(),
		qStrict.build.fieldDefinition({ name: q.build.identifier('f'), definition: draft }).$render(),
		q.build.fieldDefinition({ name: 'f', definition: list.definitions()[0]! }).$render()
	];
}

export function wrongKindRefused(): void {
	// @ts-expect-error a Capture is not a Definition
	q.build.fieldDefinition({ name: 'f', definition: q.build.capture('c') });
	// @ts-expect-error a Capture is not a Definition
	qStrict.build.fieldDefinition({ name: q.build.identifier('f'), definition: q.build.capture('c') });
}

export function storageShapeRefused(storage: T.List): void {
	const field = q.build.fieldDefinition({ name: 'f', definition: q.parse('(a)\n').definitions()[0]! });
	// @ts-expect-error the storage interface is not a node
	qStrict.build.fieldDefinition({ name: q.build.identifier('f'), definition: storage });
	// @ts-expect-error a storage-shaped literal is not a node
	qStrict.build.fieldDefinition({ name: q.build.identifier('f'), definition: { $type: q.kinds.List } });
	// @ts-expect-error the storage interface is not a node
	field.$with.definition(storage);
	// @ts-expect-error a storage-shaped literal is not a node
	field.$with.definition({ $type: q.kinds.List });
}

export function emptyListOfGroupsRefused(): void {
	const word = q.build.anonymousNode({ name: 'it' });
	q.build.grouping({ groupingGroups: [word] });
	// @ts-expect-error a grouping holds at least one group
	q.build.grouping({ groupingGroups: [] });
	// @ts-expect-error a grouping holds at least one group
	qStrict.build.grouping({ groupingGroups: [] });
}
