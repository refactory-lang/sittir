import { describe, it, expect } from 'vitest';
import { localRef, memberAt, moduleRef, objectOf, keyedRef, usedImports, withMembers, type Ref } from '../overlays/module.ts';
import { printTypeExpression } from '../type-expression.ts';
import { printValueExpression } from '../value-expression.ts';

const shown = (ref: Ref): { value: string; type: string } => ({ value: printValueExpression(ref.value), type: printTypeExpression(ref.type) });

describe('builder namespace wiring helpers', () => {
	it('keeps only the imports the body names', () => {
		const imports = ["import * as F from './raw.js';", "import { TSKindId } from '../types.js';"];
		expect(usedImports(imports, ['const x = { id: TSKindId.X };'])).toEqual(["import { TSKindId } from '../types.js';"]);
		expect(usedImports(imports, ['const x = F.buildX;'])).toEqual(["import * as F from './raw.js';"]);
	});

	it('spells a builder module entry, a module builder and a wiring local with their types', () => {
		expect(shown(keyedRef('buildX'))).toEqual({ value: "$at('buildX')", type: 'Builders["buildX"]' });
		expect(shown(moduleRef('F', 'buildX'))).toEqual({ value: 'F.buildX', type: 'typeof F.buildX' });
		expect(shown(localRef('x'))).toEqual({ value: 'x', type: 'Overlay.Routes<Builders>["x"]' });
		expect(localRef('x')).toMatchObject({ usesBuilders: true, local: 'x', refs: ['x'] });
		expect(keyedRef('buildX')).toMatchObject({ usesBuilders: true, refs: [] });
		expect(moduleRef('F', 'buildX')).toMatchObject({ usesBuilders: false, refs: [] });
	});

	it('records whether a type names the builder module, through members and spreads', () => {
		const plain = { key: 'a', ref: moduleRef('F', 'buildA') };
		expect(objectOf([plain]).usesBuilders).toBe(false);
		expect(withMembers(undefined, false, [plain]).usesBuilders).toBe(false);
		expect(withMembers(undefined, false, [plain, { key: 'b', ref: keyedRef('buildB') }]).usesBuilders).toBe(true);
		expect(withMembers(undefined, false, [{ spread: localRef('sub') }]).usesBuilders).toBe(true);
		expect(withMembers(keyedRef('buildX'), false, [plain]).usesBuilders).toBe(true);
	});

	it('names the locals a value refers to, through members, spreads and the callable, once each', () => {
		expect(objectOf([{ key: 'a', ref: localRef('x') }, { key: 'b', ref: moduleRef('F', 'buildB') }, { spread: localRef('y') }, { key: 'c', ref: localRef('x') }]).refs).toEqual(['x', 'y']);
		expect(withMembers(localRef('host'), true, [{ key: 'a', ref: localRef('x') }, { key: 'b', ref: localRef('host') }]).refs).toEqual(['host', 'x']);
		expect(withMembers(keyedRef('buildX'), false, [{ key: 'a', ref: moduleRef('F', 'buildA') }]).refs).toEqual([]);
	});

	it('returns a callable with no members as itself', () => {
		const callable = keyedRef('buildX');
		expect(withMembers(callable, false, [])).toBe(callable);
	});

	it('delegates a shared callable before attaching members, and attaches to an owned one', () => {
		const members = [{ key: 'semi', ref: localRef('x$semi') }];
		const shared = withMembers(keyedRef('buildX'), false, members);
		expect(printValueExpression(shared.value)).toBe("Object.freeze(Object.assign(delegate($at('buildX')), { semi: x$semi } as const))");
		expect(printTypeExpression(shared.type)).toBe('Builders["buildX"] & { readonly semi: Overlay.Routes<Builders>["x$semi"] }');
		const owned = withMembers(localRef('x$arm'), true, members);
		expect(printValueExpression(owned.value)).toBe('Object.freeze(Object.assign(x$arm, { semi: x$semi } as const))');
	});

	it('freezes members with no callable as a plain namespace', () => {
		const namespace = withMembers(undefined, false, [{ key: 'a', ref: moduleRef('F', 'buildA') }]);
		expect(printValueExpression(namespace.value)).toBe('Object.freeze({ a: F.buildA } as const)');
		expect(printTypeExpression(namespace.type)).toBe('{ readonly a: typeof F.buildA }');
	});

	it('types a spread member as the spread entry itself', () => {
		const ref = withMembers(keyedRef('buildX'), false, [{ spread: localRef('sub') }]);
		expect(printValueExpression(ref.value)).toBe("Object.freeze(Object.assign(delegate($at('buildX')), { ...sub } as const))");
		expect(printTypeExpression(ref.type)).toBe('Builders["buildX"] & Overlay.Routes<Builders>["sub"]');
	});

	it('resolves a member path through members, locals and spreads', () => {
		const arm = localRef('host$arm');
		const sub = withMembers(undefined, false, [{ key: 'inner', ref: localRef('sub$inner') }]);
		const host = withMembers(keyedRef('buildHost'), false, [
			{ key: 'arm', ref: arm },
			{ key: 'alias', ref: localRef('aliased') },
			{ key: 'spread', ref: withMembers(keyedRef('buildS'), false, [{ spread: localRef('sub') }]) }
		]);
		const aliased = withMembers(keyedRef('buildA'), false, [{ key: 'deep', ref: localRef('aliased$deep') }]);
		const locals = new Map<string, Ref>([
			['host', host],
			['sub', sub],
			['aliased', aliased]
		]);
		expect(memberAt(locals, host, ['arm'])).toBe(arm);
		expect(printTypeExpression(memberAt(locals, host, ['alias', 'deep'])!.type)).toBe('Overlay.Routes<Builders>["aliased$deep"]');
		expect(printTypeExpression(memberAt(locals, host, ['spread', 'inner'])!.type)).toBe('Overlay.Routes<Builders>["sub$inner"]');
		expect(memberAt(locals, host, ['missing'])).toBeUndefined();
	});
});
