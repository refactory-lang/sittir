import { describe, expect, it } from 'vitest';
import { emitFactoryModules } from '../../__tests__/helpers/emit-factories.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { DataConstructors, type DataConstruction } from '../data-constructors.ts';

const occurrences = (text: string, part: string): number => text.split(part).length - 1;

describe('the object and record builders of a kind take their stored slots from one data constructor', () => {
	const { objects, records, data } = emitFactoryModules({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries)) });

	it("writes a compound's slots once, in the data module, and both builders call it", () => {
		expect(occurrences(data, 'function buildCallExpression$data(')).toBe(1);
		expect(data).toMatch(/function buildCallExpression\$data\(config: [^)]*\): Pick<T\.CallExpression, '_callee'[^>]*> \{/);
		expect(data).toContain('const _callee = ');
		for (const builders of [objects, records]) {
			expect(builders).toMatch(/const \{ _callee[^}]* \} = D\.buildCallExpression\$data\(config\);/);
			const builder = builders.indexOf('function buildCallExpression(');
			expect(builders.slice(builder, builders.indexOf('\n}\n', builder))).not.toContain('config.callee');
		}
	});

	it("checks a leaf's spelling once, in the data module, before the leaf is made", () => {
		expect(occurrences(data, 'function buildIdentifier$text(')).toBe(1);
		expect(data).toContain('text must be non-empty');
		for (const builders of [objects, records]) {
			expect(builders).toContain('D.buildIdentifier$text(text)');
			expect(builders).not.toContain('text must be non-empty');
		}
	});

	it('imports no builder module, so any of them can load first', () => {
		expect(data).not.toMatch(/ from '\.\/(?:objects|raw|records|coerce)\.js';/);
	});

	it("declares the patterns once, in the data module, and the object module exports them on", () => {
		expect(data).toMatch(/^export const _leafRe_buildIdentifier = /m);
		expect(objects).toMatch(/^export \{ [^}]*_leafRe_buildIdentifier[^}]* \};$/m);
		for (const builders of [objects, records]) expect(builders).not.toContain('const _leafRe_buildIdentifier');
	});
});

describe('DataConstructors', () => {
	const constructors = (): DataConstructors => new DataConstructors(new Map([['buildBlock', 'Block']]));
	const holder: DataConstruction = {
		builder: 'buildHolder',
		node: 'Holder',
		params: [
			{ name: 'config', type: 'T.Holder.Config' },
			{ name: 'options', type: 'T.Holder.Options | undefined' }
		],
		head: ['  const _body = orDefault(config.body, () => buildBlock());', "  const _name = rejectBareText(config.name, 'Holder.name', 'buildIdentifier(…)');"],
		fields: ['_body', '_name']
	};

	it('takes the builders of a default child from its caller, and only the parameters its slots read', () => {
		const data = constructors();
		expect(data.construct('objects', holder)).toEqual(['  const { _body, _name } = D.buildHolder$data(config, buildBlock);']);
		expect(data.lines()[0]).toContain("function buildHolder$data(config: T.Holder.Config, buildBlock: (...args: any[]) => Admit<T.Block>): Pick<T.Holder, '_body' | '_name'> {");
	});

	it('takes no builder that only an error message names', () => {
		expect(constructors().construct('objects', { ...holder, head: [holder.head[1]!], fields: ['_name'] })).toEqual(['  const { _name } = D.buildHolder$data(config);']);
	});

	it('refuses a default child whose builder builds no kind', () => {
		expect(() => new DataConstructors(new Map()).construct('objects', holder)).toThrow('buildBlock builds no kind');
	});

	it('writes no function for a builder that stores no slot', () => {
		const data = constructors();
		expect(data.construct('objects', { ...holder, head: [], fields: [] })).toEqual([]);
		expect(data.lines()).toEqual([]);
	});

	it('refuses two builders that would fill a slot of one kind differently, naming both and the slot', () => {
		const refused = (change: Partial<DataConstruction>): (() => string[]) => {
			const data = constructors();
			data.construct('objects', holder);
			return () => data.construct('records', { ...holder, ...change });
		};
		expect(refused({ head: [holder.head[0]!, '  const _name = config.name;', '  if (_name === undefined) throw new Error();'] })).toThrow('the objects builder and the records builder of buildHolder fill _name differently');
		expect(refused({ head: ['  const _body = config.body;', holder.head[1]!] })).toThrow('fill _body differently');
		expect(refused({ head: [holder.head[1]!], fields: ['_name'] })).toThrow('fill _body differently');
		expect(refused({ params: [{ name: 'config', type: 'T.Other.Config' }] })).toThrow('the objects builder and the records builder of buildHolder take their arguments differently');
	});

	it("refuses two builders that would check one leaf's text differently, naming both", () => {
		const data = constructors();
		data.text('objects', 'buildWord', 'string', "if (text === '') throw new Error();");
		expect(() => data.text('records', 'buildWord', 'string', '')).toThrow('the objects builder and the records builder of buildWord check its text differently');
	});
});
