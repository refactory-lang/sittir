import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import { findEntryForKindName } from '@semmetree/model/symbol-table';
import { EMPTY_VOCABULARY } from '../../__tests__/helpers/vocabulary.ts';
import { readTestOf } from '../../emitters/overlays/portable/read-tests.ts';
import { allGrammars, nodeModelPath } from '../../grammars.ts';
import { readBindings, resolveRoutes, slotModelOf } from '../index.ts';
import { resolvedModelNodes } from '../input.ts';
import { concreteKinds, holdsChildTests } from '../routes.ts';

const recordOf = (grammar: string): NodeModelRecord => JSON.parse(readFileSync(nodeModelPath(grammar, NODE_MODEL_FILE), 'utf8')) as NodeModelRecord;

const idLookupOf = (record: NodeModelRecord) => {
	const entries = record.nodes.flatMap((node) => ('kindId' in node && node.kindId !== undefined ? [{ kind: node.kind, id: node.kindId }] : []));
	return (kind: string): number | undefined => findEntryForKindName(entries, kind)?.id;
};

describe('a kind that others are folded into', () => {
	it.each(allGrammars())('is asked for by the kind a read stores its nodes as, in %s', (grammar) => {
		const record = recordOf(grammar);
		const model = slotModelOf(record, {});
		const idOf = idLookupOf(record);
		const folding = resolvedModelNodes(record.nodes).filter(({ foldedKinds }) => foldedKinds !== undefined);
		expect(folding.filter(({ kind }) => !concreteKinds(model, [kind]).map(idOf).includes(idOf(kind))).map(({ kind }) => kind)).toEqual([]);
	});

	const record = recordOf('typescript');
	const model = slotModelOf(record, {});
	const typeOf = idLookupOf(record);
	const idOf = (kind: string): number => typeOf(kind)!;
	const slotOf = (kind: string, name: string) => ({ slots: { [idOf(kind)]: model.get(kind)!.slots.findIndex((slot) => slot.name === name) } });
	const testsOn = async (kind: string, scm: string) => {
		const routes = resolveRoutes({ grammar: 'typescript', bindings: await readBindings(scm), model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });
		return (routes.readEntries.get(kind) ?? []).map((entry) => readTestOf(entry, model, slotOf, () => undefined, typeOf).map(({ plan }) => plan));
	};
	const [AUTOMATIC, SIGNATURE] = [idOf('_automatic_semicolon'), idOf('_function_signature_automatic_semicolon')];

	it.each(['expression_statement', 'class_declaration'])('is the kind a claim on a %s ended by a line break tests for', async (kind) => {
		expect(await testsOn(kind, `((${kind} terminator: (automatic_semicolon)) @statement.ended)`)).toEqual([[{ op: 'is', types: [AUTOMATIC], ...slotOf(kind, 'terminator') }]]);
	});

	it('is the kind an exclusion bars', async () => {
		const terminator = slotOf('function_signature', 'terminator');
		expect(await testsOn('function_signature', '((function_signature terminator: (_) @_t) @statement.ended (#not-kind-eq? @_t "automatic_semicolon"))')).toEqual([
			[
				{ op: 'not', of: { op: 'is', types: [AUTOMATIC], ...terminator } },
				{ op: 'is', types: [AUTOMATIC, SIGNATURE], ...terminator }
			]
		]);
	});

	it.each([
		['class_declaration', 'terminator', 'automatic_semicolon'],
		['setter_parameter', 'pattern', 'lhs_expression']
	])('is held by a %s whose claim names its %s as the parser shows it, %s', async (kind, field, shown) => {
		const { claims } = await readBindings(`((${kind} ${field}: (${shown})) @statement.ended)`);
		expect(holdsChildTests(model, kind, claims[0]!)).toBe(true);
	});
});
