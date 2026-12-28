import { describe, expect, it, vi } from 'vitest';
import { buildFactoryNodeFromReference, type FactoryDispatchArtifacts, type SlotAccessorOf } from '../validate/common.ts';

const KINDS = ['holder', 'child', 'mark', 'word', 'shared'];
const id = (kind: string): number => KINDS.indexOf(kind) + 1;
const kindNameFromId = (kindId: number): string | undefined => KINDS[kindId - 1];
const accessorOf: SlotAccessorOf = (typeId) => ({ kind: String(typeId), slots: [], accessors: {}, separator: false, nullary: false });
const name = { propertyName: 'name', unnamed: false, slotCount: 1, required: false, multiple: false, nonEmpty: false };
const factorySlots = { holder: { name }, child: { name } };

const written = { $trivia: { with: vi.fn() } };

function disposable(kind: string): { readonly $type: number; $update(callback: (draft: typeof written) => void): void; readonly [Symbol.dispose]: ReturnType<typeof vi.fn> } {
	return { $type: id(kind), $update: (callback) => callback(written), [Symbol.dispose]: vi.fn() };
}

function refused(): never {
	throw new Error('refused');
}

const sides = (...kinds: string[]) => ({ $_layout: { trivia: { leading: kinds.map((kind) => ({ $type: id(kind) })) } } });

function build(data: object, kind: string, factoryMap: Record<string, unknown>, shapes: Record<string, string> = {}): unknown {
	const artifacts = { factoryMap, factoryShapes: { word: 'text', ...shapes }, fieldAliasMap: {}, factoryFields: {}, factorySlots } as unknown as FactoryDispatchArtifacts;
	return buildFactoryNodeFromReference(data as never, kind, artifacts, { kindNameFromId, accessorOf, tree: {} as never });
}

describe('the validators release what a refused build built', () => {
	it('releases the children of a factory that returns null', () => {
		const child = disposable('child');
		expect(build({ $type: id('holder'), _name: { $type: id('child') } }, 'holder', { holder: () => null, child: () => child })).toBeNull();
		expect(child[Symbol.dispose]).toHaveBeenCalledOnce();
	});

	it('releases the sides already built when a later side is refused', () => {
		const holder = disposable('holder');
		const mark = disposable('mark');
		expect(() => build({ $type: id('holder'), ...sides('mark', 'child') }, 'holder', { holder: () => holder, mark: () => mark, child: refused })).toThrow('refused');
		expect(mark[Symbol.dispose]).toHaveBeenCalledOnce();
		expect(holder[Symbol.dispose]).toHaveBeenCalledOnce();
	});

	it('releases a node built from text when its sides are refused', () => {
		const word = disposable('word');
		expect(() => build({ $type: id('word'), $text: 'w', ...sides('child') }, 'word', { word: () => word, child: refused })).toThrow('refused');
		expect(word[Symbol.dispose]).toHaveBeenCalledOnce();
	});

	it('releases the sides of a child built inside a build that is refused later', () => {
		const child = disposable('child');
		const mark = disposable('mark');
		expect(() => build({ $type: id('holder'), _name: { $type: id('child'), ...sides('mark') } }, 'holder', { holder: refused, child: () => child, mark: () => mark })).toThrow('refused');
		expect(child[Symbol.dispose]).toHaveBeenCalledOnce();
		expect(mark[Symbol.dispose]).toHaveBeenCalledOnce();
	});

	it('releases a callable a child factory returns, with what it was built from, when its parent is refused', () => {
		const mark = disposable('mark');
		const closure = Object.assign(() => mark, { $type: id('child'), [Symbol.dispose]: vi.fn() });
		expect(() => build({ $type: id('holder'), _name: { $type: id('child'), _name: { $type: id('mark') } } }, 'holder', { holder: refused, child: () => closure, mark: () => mark })).toThrow('refused');
		expect(closure[Symbol.dispose]).toHaveBeenCalledOnce();
		expect(mark[Symbol.dispose]).toHaveBeenCalledOnce();
	});

	it('leaves a factory-map constant alone when the build that used it is refused', () => {
		const shared = disposable('shared');
		expect(() => build({ $type: id('holder'), _name: { $type: id('shared') } }, 'holder', { holder: refused, shared }, { shared: 'constant' })).toThrow('refused');
		expect(shared[Symbol.dispose]).not.toHaveBeenCalled();
	});
});
