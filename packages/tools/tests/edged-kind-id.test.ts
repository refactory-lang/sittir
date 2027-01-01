import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readRust } from '../src/rust-source.ts';

const GRAMMARS = ['rust', 'typescript', 'python', 'scm', 'regex'] as const;

const nodeOf = (grammar: string): string | undefined => {
	const path = new URL(`../../../rust/crates/semmetree-${grammar}/src/render/node.rs`, import.meta.url);
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
};

const KIND_ID = /KindId\s*\(\s*(\d+)\s*\)/g;

export async function edgedKindIdMismatches(source: string): Promise<string[]> {
	const { impls, carriers } = await readRust(source, (statements, ids) => ({
		impls: statements.flatMap((statement) => {
			if (typeof statement !== 'object' || statement.$type !== ids.ImplItem) return [];
			const trait = statement.trait();
			if (trait === undefined) return [];
			const body = [...(statement.body() ?? [])].map(String).join('\n');
			return [{ trait: String(trait).replace(/\s+/g, ''), struct: String(statement.type()), kindIds: [...body.matchAll(KIND_ID)].map((match) => Number(match[1])) }];
		}),
		carriers: new Set(
			statements.flatMap((statement) => {
				if (typeof statement !== 'object' || statement.$type !== ids.StructItemNamed) return [];
				const fields = [...statement.body()].map((member) => ('fieldDeclaration' in member ? member.fieldDeclaration() : member));
				return fields.some((field) => String(field.name()) === 'kind') ? [String(statement.name())] : [];
			})
		)
	}));
	const edged = impls.filter(({ trait }) => trait.includes('options::Edged'));
	if (edged.length === 0) throw new Error('edged-kind-id: node.rs has no Edged impl');
	const kindOf = new Map(impls.filter(({ trait }) => trait.includes('view::KindOf')).map(({ struct, kindIds }) => [struct, kindIds] as const));
	return edged.flatMap(({ struct, kindIds: [id] }) => {
		const ids = kindOf.get(struct);
		if (ids === undefined || ids.includes(id!) || (ids.length === 0 && carriers.has(struct))) return [];
		return [`${struct}: Edged ${id}, KindOf [${ids.join(', ')}]`];
	});
}

describe('a node\'s edge kind id', () => {
	for (const grammar of GRAMMARS) {
		it(`${grammar}: is one of the kind ids its KindOf reports`, async () => {
			const source = nodeOf(grammar);
			if (source === undefined) return;
			expect(await edgedKindIdMismatches(source)).toEqual([]);
		}, 60_000);
	}

	const answering = (fields: string, answer: string): string => `
pub struct A { ${fields} }
impl ::semmetree_core::options::Edged for A { fn kind_id(&self) -> KindId { KindId(7) } }
impl ::semmetree_core::view::KindOf for A { fn kind_in(&self, kinds: &[KindId]) -> bool { ${answer} } }`;

	it('takes a KindOf that answers from the kind the node carries', async () => {
		expect(await edgedKindIdMismatches(answering('pub kind: KindId', 'kinds.contains(&self.kind)'))).toEqual([]);
	});

	it('reports a KindOf that names another kind, or none on a node that carries no kind', async () => {
		expect(await edgedKindIdMismatches(answering('height: u16', '[KindId(8), KindId(9)].iter().any(|id| kinds.contains(id))'))).toEqual(['A: Edged 7, KindOf [8, 9]']);
		expect(await edgedKindIdMismatches(answering('height: u16', 'false'))).toEqual(['A: Edged 7, KindOf []']);
	});

	it('fails on a node.rs with no Edged impl', async () => {
		await expect(edgedKindIdMismatches('pub struct A;')).rejects.toThrow(/no Edged impl/);
	});
});
