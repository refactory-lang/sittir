import { describe, expect, it } from 'vitest';
import { ALIAS_KEYS, COMPOUND_KEYS, DELIMITER_PREFERENCE_KEYS, ENUM_KEYS, KEYWORD_KEYS, LIST_KEYS, NODE_KEYS, NODE_MAP_KEYS, NODE_REF_VALUE_KEYS, PATTERN_KEYS, PUNCTUATION_KEYS, SLOT_KEYS, SUPERTYPE_KEYS, TERMINAL_VALUE_KEYS } from '@sittir/model/node-model';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { compileGrammar } from '../../compiler/compile.ts';
import { grammarPackage } from '../../grammars.ts';
import { buildNodeModel, printNodeModel } from '../node-model.ts';

const KEYS: Readonly<Record<string, { readonly required: readonly string[]; readonly optional: readonly string[] }>> = {
	branch: COMPOUND_KEYS,
	envelope: COMPOUND_KEYS,
	polymorph: COMPOUND_KEYS,
	lexedPattern: COMPOUND_KEYS,
	supertypeEnvelope: COMPOUND_KEYS,
	pattern: PATTERN_KEYS,
	keyword: KEYWORD_KEYS,
	punctuation: PUNCTUATION_KEYS,
	enum: ENUM_KEYS,
	supertype: SUPERTYPE_KEYS,
	list: LIST_KEYS,
	alias: ALIAS_KEYS
};

const allowed = (list: { readonly required: readonly string[]; readonly optional: readonly string[] }) => new Set([...list.required, ...list.optional]);
const stray = (entry: object, list: { readonly required: readonly string[]; readonly optional: readonly string[] }) => Object.keys(entry).filter((key) => !allowed(list).has(key));
const missing = (entry: object, list: { readonly required: readonly string[] }) => list.required.filter((key) => !(key in entry));

describe('the node model record is its shapes written out', () => {
	it('writes only the keys a shape lists, and every key a shape requires', async () => {
		const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		const record = buildNodeModel(nodeMap, generatedIdTables);
		expect(stray(record, NODE_MAP_KEYS)).toEqual([]);
		expect(missing(record, NODE_MAP_KEYS)).toEqual([]);
		const problems: string[] = [];
		for (const node of record.nodes) {
			const list = KEYS[node.modelType] ?? NODE_KEYS;
			for (const key of stray(node, list)) problems.push(`${node.kind}: unlisted ${key}`);
			for (const key of missing(node, list)) problems.push(`${node.kind}: missing ${key}`);
			for (const slot of 'slots' in node ? node.slots : []) {
				for (const key of stray(slot, SLOT_KEYS)) problems.push(`${node.kind}.${slot.name}: unlisted ${key}`);
				for (const key of missing(slot, SLOT_KEYS)) problems.push(`${node.kind}.${slot.name}: missing ${key}`);
				for (const value of slot.values) {
					const valueKeys = value.kind === 'node-ref' ? NODE_REF_VALUE_KEYS : TERMINAL_VALUE_KEYS;
					for (const key of stray(value, valueKeys).filter((name) => name !== 'kind')) problems.push(`${node.kind}.${slot.name}: value unlisted ${key}`);
					for (const key of missing(value, valueKeys)) problems.push(`${node.kind}.${slot.name}: value missing ${key}`);
				}
			}
		}
		expect(problems).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);

	it('prints a record that parses back to the record it was built from', async () => {
		const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		const record = buildNodeModel(nodeMap, generatedIdTables);
		expect(JSON.parse(printNodeModel(record))).toEqual(JSON.parse(JSON.stringify(record)));
	}, FULL_PIPELINE_TIMEOUT);

	it('classifies a registered choice slot by its storage without any other emitter having run', async () => {
		const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		const record = buildNodeModel(nodeMap, generatedIdTables);
		const forIn = record.nodes.find((node) => node.kind === 'for_in_clause');
		const slot = forIn !== undefined && 'slots' in forIn ? forIn.slots.find((candidate) => candidate.name === 'trailing_comma') : undefined;
		expect(slot?.storageInfo).toBe('kindEnum');
	}, FULL_PIPELINE_TIMEOUT);

	it('writes a delimiter preference as its three listed members, the facet a whole slot', async () => {
		const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		const record = buildNodeModel(nodeMap, generatedIdTables);
		const string = record.nodes.find((node) => node.kind === 'string');
		const preference = string !== undefined && 'delimiterPreference' in string ? string.delimiterPreference : undefined;
		expect(Object.keys(preference ?? {}).sort()).toEqual([...DELIMITER_PREFERENCE_KEYS.required].sort());
		expect(preference).toMatchObject({ open: 'string_start', token: 'string_start', facet: { name: 'quote', propertyName: 'quote', optionDefaultArm: '"' } });
		expect(stray(preference!.facet, SLOT_KEYS)).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);

	it('writes no optional member that is false or empty', async () => {
		const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage('python') });
		const record = buildNodeModel(nodeMap, generatedIdTables);
		const empty = (value: unknown): boolean => value === false || (Array.isArray(value) && value.length === 0) || (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0);
		const empties: string[] = [];
		const check = (entry: object, list: { readonly optional: readonly string[] }, at: string): void => {
			for (const key of list.optional) if (key in entry && empty((entry as Record<string, unknown>)[key])) empties.push(`${at}.${key}`);
		};
		check(record, NODE_MAP_KEYS, 'record');
		for (const node of record.nodes) {
			check(node, KEYS[node.modelType] ?? NODE_KEYS, node.kind);
			for (const slot of 'slots' in node ? node.slots : []) check(slot, SLOT_KEYS, `${node.kind}.${slot.name}`);
		}
		expect(empties).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);
});
