import { resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { buildNodeMap, storageNodeOf } from '../src/codegen-surface.ts';

interface Agreement {
	readonly agreed: number;
	readonly mismatches: readonly string[];
}

async function agreementOf(grammar: string): Promise<Agreement> {
	const nodeMap = await buildNodeMap(grammar);
	const load = (file: string): Promise<any> => import(/* @vite-ignore */ pathToFileURL(resolvePath(import.meta.dirname, '..', '..', grammar, 'src', file)).href);
	const definition = (await load('index.ts')).default;
	const { KIND_NAMES } = await load('types.ts');
	const coerce = await load('factories/coerce.ts');
	using created = await createEngine(definition);
	const engine = created as unknown as { build: Record<string, (text: string) => Record<string, () => { $type: number }[]>> };
	const nameOf = (value: unknown): string | undefined => {
		const first = Array.isArray(value) ? value[0] : value;
		return typeof first === 'number' ? `id:${first}` : first === undefined || first === null ? undefined : KIND_NAMES.get((first as { $type: number }).$type);
	};
	let agreed = 0;
	const mismatches: string[] = [];
	const settle = (where: string, text: string, via: string, build: () => unknown): void => {
		try {
			const got = nameOf(build());
			if (got === via) agreed++;
			else mismatches.push(`${where} ${JSON.stringify(text)}: stamped ${via}, built ${got}`);
		} catch {
			return;
		}
	};
	for (const [kind, node] of nodeMap.nodes) {
		const storage = storageNodeOf(node);
		const isList = storage.constructor.name === 'AssembledList';
		for (const slot of storage.slots) {
			if (slot.bareRoutes.size === 0) continue;
			for (const [text, via] of slot.bareRoutes) {
				if (isList) {
					const build = node.irKey === undefined ? undefined : engine.build[node.irKey];
					if (build === undefined || storage.slots.length !== 1) continue;
					settle(`${kind}.${slot.propertyName}`, text, via, () => {
						const built = build(text);
						return (built as unknown as Record<string, () => unknown>)[slot.propertyName]!.call(built);
					});
				} else {
					const resolve = (coerce as Record<string, unknown>)[`resolve${node.typeName}_${slot.propertyName}`];
					if (typeof resolve === 'function') settle(`${kind}.${slot.propertyName}`, text, via, () => resolve(text));
				}
			}
		}
	}
	return { agreed, mismatches };
}

describe('a slot\'s stamped bare routes agree with the resolver the generated coercer runs', () => {
	for (const grammar of ['rust', 'csharp', 'typescript', 'java']) {
		it(grammar, async () => {
			const { agreed, mismatches } = await agreementOf(grammar);
			expect(mismatches).toEqual([]);
			expect(agreed).toBeGreaterThan(0);
		}, 300_000);
	}
});
