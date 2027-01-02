import { keptValuesOf, needsSteps, type KindModifiers } from '@semmetree/model/kind-modifiers';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import { modifiersByPath, type PortableBuildTable } from '@semmetree/model/portable-table';
import { kindModifiersOf } from '../../../bindings/kind-modifiers.ts';
import type { Vocabulary } from '../../../bindings/vocabulary.ts';
import type { ListedModifier, SteppedGuard } from '../../inputs/portable-is.ts';

export const steppedKindsOf = (vocabulary: Pick<Vocabulary, 'kinds'>, table: PortableBuildTable): Readonly<Record<string, KindModifiers>> =>
	Object.fromEntries([...kindModifiersOf(vocabulary, modifiersByPath(table))].filter(([, kind]) => needsSteps(kind)));

export const steppedGuardsOf = (kinds: Readonly<Record<string, KindModifiers>>): readonly SteppedGuard[] => Object.entries(kinds).map(([path, kind]) => ({ path, values: keptValuesOf(kind), listed: kind.listed }));

export const listedModifiersOf = ({ modifiers }: Pick<PortableReadTable, 'modifiers'>, guards: readonly SteppedGuard[]): readonly ListedModifier[] =>
	[...new Set(guards.flatMap(({ listed }) => listed))].sort().map((name) => ({
		name,
		tests: Object.entries(modifiers).flatMap(([kind, plans]) => {
			const plan = plans[name];
			return plan === undefined || plan === null ? [] : [{ kind: Number(kind), plan }];
		})
	}));
