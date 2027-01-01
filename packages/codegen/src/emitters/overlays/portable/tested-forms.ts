import type { SlotStep } from '@semmetree/model/node-model-portable';
import type { SlotModel } from '../../../bindings/facts.ts';
import { concreteKinds, heldPath, heldSteps, modelNode, reachedBy, slotAnchor, type ChildTest, type Guaranteed, type ReadEntry } from '../../../bindings/routes.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { membershipKindsOf } from '../../membership.ts';

export interface TestedForm {
	readonly path: readonly SlotStep[];
	readonly kinds: readonly string[];
}

interface TestedForms {
	readonly sameStep: (a: SlotStep, b: SlotStep) => boolean;
	readonly stepsTo: (owner: string, subject: ChildTest['subject']) => readonly SlotStep[] | undefined;
	readonly formOf: (kind: string, entry: ReadEntry) => TestedForm | undefined;
	readonly formsReadBefore: (kind: string, entry: ReadEntry, entries: readonly ReadEntry[]) => readonly TestedForm[];
	readonly holdsKind: (kinds: readonly string[], held: string) => boolean;
	readonly entersOtherKind: (path: readonly SlotStep[], guaranteed: Guaranteed) => boolean;
}

export function testedFormsOf(model: SlotModel, nodeMap: NodeMap): TestedForms {
	const storageName = (kind: string): string => modelNode(model, kind)?.kind ?? kind;
	const sameStep = (a: SlotStep, b: SlotStep): boolean => storageName(a.owner) === storageName(b.owner) && a.slot === b.slot;
	const stepsTo = (owner: string, { up, down }: ChildTest['subject']): readonly SlotStep[] | undefined => {
		if (up !== 0) return undefined;
		let holder: string | undefined = owner;
		const out: SlotStep[] = [];
		for (const selector of down) {
			if (holder === undefined) return undefined;
			const steps = heldSteps(model, holder, selector);
			const last = steps?.at(-1);
			if (steps === undefined || last === undefined) return undefined;
			out.push(...heldPath(steps, slotAnchor(model, last.holder, selector)));
			holder = selector.kind ?? undefined;
		}
		return out;
	};
	const formOf = (kind: string, { pins, claim, children }: ReadEntry): TestedForm | undefined => {
		const childTestsOnly = pins.length === 0 && claim.predicates.length === 0 && claim.tokens.length === 0 && claim.within.length === 0 && Object.keys(claim.fieldLiterals).length === 0;
		if (!childTestsOnly) return undefined;
		const tests = children.flatMap((child) => {
			if (!('kinds' in child)) return [];
			const path = stepsTo(kind, child.subject);
			return path === undefined || path.length === 0 ? [] : [{ path, kinds: child.kinds }];
		});
		if (tests.length === 0 || tests.length < children.length) return undefined;
		const deepest = tests.reduce((a, b) => (b.path.length > a.path.length ? b : a));
		const implied = (test: TestedForm): boolean =>
			test === deepest ||
			(test.path.length < deepest.path.length &&
				test.path.every((step, i) => sameStep(step, deepest.path[i]!)) &&
				test.kinds.length === 1 &&
				storageName(test.kinds[0]!) === storageName(deepest.path[test.path.length]!.owner));
		return tests.every(implied) ? deepest : undefined;
	};
	const unshared = <T>(tests: readonly T[], own: readonly T[]): readonly T[] => tests.filter((test) => !own.some((one) => JSON.stringify(one) === JSON.stringify(test)));
	const formBeyond = (kind: string, entry: ReadEntry, other: ReadEntry): TestedForm | undefined =>
		formOf(kind, {
			...other,
			children: unshared(other.children, entry.children),
			claim: { ...other.claim, predicates: unshared(other.claim.predicates, entry.claim.predicates) }
		});
	const formsReadBefore = (kind: string, entry: ReadEntry, entries: readonly ReadEntry[]): readonly TestedForm[] => {
		const at = entries.indexOf(entry);
		return entries.flatMap((other, i) => {
			const first = other.refines.includes(entry.vocab) || (i < at && other.vocab !== entry.vocab && !entry.refines.includes(other.vocab));
			return first && other.absent.length === 0 ? (formBeyond(kind, entry, other) ?? []) : [];
		});
	};
	const holdsKind = (kinds: readonly string[], held: string): boolean =>
		kinds.some((named) => reachedBy(model, held, named).length > 0 || concreteKinds(model, [named]).flatMap((kind) => [kind, ...membershipKindsOf([kind], nodeMap)]).includes(held));
	const entersOtherKind = (path: readonly SlotStep[], guaranteed: Guaranteed): boolean =>
		path.slice(1).some((step, i) => {
			const kinds = guaranteed.present(path.slice(0, i + 1));
			return kinds !== undefined && kinds.length > 0 && !holdsKind(kinds, step.owner);
		});
	return { sameStep, stepsTo, formOf, formsReadBefore, holdsKind, entersOtherKind };
}
