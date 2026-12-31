import { describe, expect, it } from 'vitest';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitWrap } from '../../__tests__/helpers/emit-wrap.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { objectViewLines, ownerViewParts, type ObjectView } from '../node-members.ts';

const synth = () => ({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries)) });

const functionBody = (source: string, name: string): string => {
	const start = source.indexOf(`function ${name}(`);
	expect(start).toBeGreaterThanOrEqual(0);
	return source.slice(start, source.indexOf('\n}\n', start));
};

describe('the object builders of a grammar', () => {
	const source = emitFactories(synth());

	it('return a text leaf as its literal, and write no view of its kind: every leaf is shown by one shared view', () => {
		expect(functionBody(source, 'buildIdentifier')).toContain('return leafLiteral(TSKindId.Identifier as const, D.buildIdentifier$text(text))');
		expect(source).not.toContain('objectIdentifier');
		expect(functionBody(source, 'viewNode')).toMatch(/case \d+ \/\* Identifier \*\/:\s+return leafView\(data, handle, route\);/);
	});

	it("give a node's data and its start to its kind's view: a slot that can hold a node is placed, any other is stored as it is", () => {
		const body = functionBody(source, 'buildCallExpression');
		expect(body).toContain('const start = startOf(handle);');
		expect(body).toMatch(/return objectCallExpression\$view\(\{ \$type: TSKindId\.CallExpression as const, .*\$_layout: undefined \}, handle, start\)/);
		expect(body).toContain('_callee: placeSlot(handle, \'call_expression\', "callee", start, "_callee", _callee)');
		expect(body).toMatch(/, _keyword,/);
	});

	it("show the data by one literal: its kind's readers and the setters by name, the engine handle and the data, the receivers last", () => {
		const view = functionBody(source, 'objectCallExpression$view');
		expect(view).toContain('(data: NodeData, handle: EngineHandle | undefined, route: ObjectLink | null): object {');
		for (const member of ['$link: route,', '$with: undefined as unknown as object,', 'callee: objectCallExpression$callee,', '$render: objectRender,', '$trivia: undefined as unknown as object,', '$engine: handle && objectEngine,', '$update: handleUpdate,', '$withEdits: handleWithEdits,', '[HANDLE]: handle,', '[INPUT]: data,']) expect(view).toContain(member);
		expect(view).toContain('node.$with = { callee: $with$callee, keyword: $with$keyword, operator: $with$operator, [RECEIVER]: node };');
		expect(view).toContain('node.$trivia = { leading: triviaLeading, trailing: triviaTrailing, with: triviaWith, [RECEIVER]: node };');
		expect(view).not.toMatch(/_callee|=>|withMethods|withAccessors|defineProperty/);
	});

	it('read a slot from the data, one that can hold a node through its view', () => {
		expect(functionBody(source, 'objectCallExpression$callee')).toContain('return objectSlot(this, "_callee", viewNode);');
		expect(functionBody(source, 'objectCallExpression$keyword')).toContain('return this[INPUT]._keyword;');
	});

	it('write each setter member once, by its name, for every kind that has it', () => {
		expect(source.match(/function \$with\$callee\(/g)).toHaveLength(1);
		expect(functionBody(source, '$with$callee')).toContain('return callSetter(this, "callee", args);');
	});

	it('pick the view of a kind id by a switch, an ERROR after it, and refuse a kind none shows', () => {
		const view = functionBody(source, 'viewNode');
		expect(view).toMatch(/switch \(data\.\$type\) \{\s+case \d+ \/\* CallExpression \*\/:\s+return objectCallExpression\$view\(data, handle, route\);/);
		expect(view.indexOf('if (data.$type === ERROR_KIND_ID) return errorView(data, handle, route);')).toBeGreaterThan(view.lastIndexOf('case '));
		expect(view).toContain('throw new Error(`no view shows a node of kind ${data.$type}`);');
	});
});

describe('a record handle', () => {
	const source = emitWrap(synth());

	it('names the setter members the object views name, and has $update and $withEdits', () => {
		const view = functionBody(source, 'viewCallExpression');
		expect(view).toContain('node.$with = { callee: O.$with$callee, keyword: O.$with$keyword, operator: O.$with$operator, [RECEIVER]: node };');
		expect(view).toContain('$update: handleUpdate,');
		expect(view).toContain('$withEdits: handleWithEdits,');
		expect(view).toContain('with: triviaWith, [RECEIVER]: node };');
	});

	it('is picked by a switch over the kind id, and data an object engine stores goes to its view', () => {
		expect(functionBody(source, 'viewRecord')).toMatch(/case \d+ \/\* CallExpression \*\/:\s+return viewCallExpression\(data, tree\);/);
		expect(source).toContain('O.viewNode(data as NodeData, currentHandle(), null)');
	});
});

describe('objectViewLines', () => {
	const linesOf = (part: Partial<ObjectView>): string[] => objectViewLines({ members: 'objectPair', type: 'TSKindId.Pair as const', accessors: [], setters: [], plan: { viewPlan: undefined, slots: [], elements: [], groups: [] }, list: undefined, trivia: undefined, shapes: false, root: false, verbatim: false, ...part });
	const textOf = (part: Partial<ObjectView>): string => linesOf(part).join('\n');

	it('adds the inner side only where the kind has one, and never a named gap', () => {
		expect(textOf({ trivia: { inner: false } })).not.toContain('inner:');
		expect(textOf({ trivia: { inner: true } })).toContain('inner: triviaInner, with: triviaWith, [RECEIVER]: node');
		expect(textOf({ trivia: { inner: true } })).not.toContain('innerAt');
	});

	it('writes no $trivia for a kind that holds no trivia, and always holds the engine handle its shared members read', () => {
		const text = textOf({});
		expect(text).not.toMatch(/\$trivia|triviaLeading/);
		expect(text).toContain('[HANDLE]: handle,');
		expect(text).toContain('$render: objectRender,');
	});

	it('names no setter in $with for a kind with none', () => {
		expect(linesOf({ setters: ['left'] })).toContain('  node.$with = { left: $with$left, [RECEIVER]: node };');
		expect(linesOf({})).toContain('  node.$with = { [RECEIVER]: node };');
	});

	it('gives a root $save and the errors of its data, and a node of another kind neither', () => {
		expect(linesOf({ root: true })).toEqual(expect.arrayContaining(['    $save: handleSave,', '    $errors: (data as { readonly $errors?: unknown }).$errors,']));
		expect(textOf({})).not.toMatch(/\$save|\$errors/);
	});

	it('gives a token that can read verbatim the text its data holds, and no other kind one', () => {
		expect(linesOf({ verbatim: true })).toContain('    $verbatim: data.$verbatim,');
		expect(textOf({})).not.toContain('$verbatim');
	});

	it('reads a required slot of a token interior through a check of its text, and no other slot', () => {
		const accessors = [
			{ name: 'quote', read: 'this[INPUT]._quote', required: true },
			{ name: 'prefix', read: 'this[INPUT]._prefix', required: false }
		];
		const lines = linesOf({ verbatim: true, accessors });
		expect(lines).toContain('  return readInterior(this, "quote", this[INPUT]._quote);');
		expect(lines).toContain('  return this[INPUT]._prefix;');
		expect(textOf({ accessors })).not.toContain('readInterior');
	});

	it('lets every node with a handle be searched, and gives the members of a parsed one only when its data names a position', () => {
		expect(linesOf({})).toContain('    $query: handle && objectQuery,');
		expect(textOf({})).not.toContain('$snapshot');
		expect(linesOf({})).toContain('  if (data.$_layout?.at !== undefined) showPosition(node);');
	});

	it("reads the list an owner holds over the owner's own items, and any other slot on its own", () => {
		const list = ownerViewParts({ owner: { accessor: 'elements', storage: '_elements' }, elements: 'items', count: '_item', hoisted: false, options: [] }, { accessor: 'elements', storage: '_elements' }, 'objectPair');
		const lines = linesOf({ list, accessors: [{ name: 'elements', read: '_elements', required: true, hydrates: 'one' }, { name: 'left', read: '_left', required: true, hydrates: 'one' }] });
		expect(lines).toContain('  return objectList(this, "_elements", viewNode);');
		expect(lines).toContain('  return objectSlot(this, "_left", viewNode);');
	});
});
