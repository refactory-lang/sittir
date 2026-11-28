/**
 * transform-enrich-lift.test.ts — unit coverage for resolvePatch's ALIAS +
 * enrich-lift branch (enrichLiftArmOf, renameEnrichLift) and the sibling
 * alias() re-homing path in resolveAliasPlaceholder.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { transform } from '../transform/transform.ts';
import { variant } from '../primitives/variant.ts';
import { alias } from '../primitives/alias.ts';
import { field } from '../primitives/field.ts';
import { withWireContext } from '../wire/wire.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

describe('resolvePatch — ALIAS + enrich-lift', () => {
	beforeAll(() => installFakeDsl());
	afterAll(() => restoreFakeDsl());

	it('re-homes a hoisted enrich alias to the variant\'s rule name and renames the lift symbol', () => {
		const liftBody = { type: 'SEQ', members: [{ type: 'STRING', value: 'x' }, { type: 'SYMBOL', name: 'Y' }] } as any;
		const { result: patched, ctx } = withWireContext('hoisted_alias', () => {
			const g = globalThis as any;
			const aliasMember = {
				type: 'ALIAS',
				content: { type: 'SYMBOL', name: '_lift1', metadata: { symbolSource: 'group-lift' } },
				named: true,
				value: '_lift1'
			};
			const original = g.seq(g.choice(aliasMember, { type: 'SYMBOL', name: 'Other' } as any));
			return transform(original, { '0/0': variant('picked') }) as any;
		}, { grammar: { rules: { _lift1: liftBody } } });

		expect(ctx.deposits.get('hoisted_alias_picked')).toEqual({ ...liftBody, annotations: { hoisted: true } });
		expect(ctx.liftNames.get('_lift1')?.name).toBe('hoisted_alias_picked');
		const pickedArm = patched.members[0].members[0];
		expect(pickedArm.type).toBe('SYMBOL');
		expect(pickedArm.name).toBe('hoisted_alias_picked');
	});

	it('renames the minted arms of a token-form choice when variant() names its top-level arms', () => {
		const line = { type: 'TOKEN', content: { type: 'SEQ', members: [{ type: 'STRING', value: '//' }, { type: 'PATTERN', value: '.*' }] } } as any;
		const block = { type: 'TOKEN', content: { type: 'SEQ', members: [{ type: 'STRING', value: '/*' }, { type: 'STRING', value: '*/' }] } } as any;
		const bodies: Record<string, any> = { comment_arm1: line, comment_arm2: block };
		const { result: patched, ctx } = withWireContext('comment', () => {
			const lift = (name: string) => ({ type: 'SYMBOL', name, metadata: { symbolSource: 'group-lift' } });
			const original = { type: 'CHOICE', members: [lift('comment_arm1'), lift('comment_arm2')] } as any;
			return transform(original, { 0: variant('line'), 1: variant('block') }) as any;
		}, { grammar: { rules: bodies } });
		expect(ctx.liftNames.get('comment_arm1')?.name).toBe('comment_line');
		expect(ctx.liftNames.get('comment_arm2')?.name).toBe('comment_block');
		expect(ctx.deposits.get('comment_line')).toMatchObject({ type: 'TOKEN' });
		expect(patched.members.map((m: any) => m.name)).toEqual(['comment_line', 'comment_block']);
	});

	it("records a field edit inside a lifted group under the group, the rule that holds the field", () => {
		const body = { type: 'SEQ', members: [{ type: 'FIELD', name: 'subscript', content: { type: 'SYMBOL', name: 'X' } }] } as any;
		const { ctx } = withWireContext('subscript', () => {
			const original = { type: 'SEQ', members: [{ type: 'STRING', value: '[' }, { type: 'SYMBOL', name: 'subscripts', metadata: { symbolSource: 'group-lift' } }] } as any;
			return transform(original, { '1/0': field('elements') } as any) as any;
		}, { grammar: { rules: { subscripts: body } } });
		expect(ctx.bindingEffects).toContainEqual({ kind: 'segment', owner: 'subscripts', from: 'subscript:', to: 'elements:' });
		expect(ctx.bindingEffects).not.toContainEqual(expect.objectContaining({ kind: 'segment', owner: 'subscript' }));
	});

	it('alias() re-homes a bare symbol reference to an authored rule without minting a synthetic deposit', () => {
		const { result: patched, ctx } = withWireContext('rehome', () => {
			const original = { type: 'SYMBOL', name: 'authored_rule' } as any;
			return transform(original, { '.': alias('public_name') } as any) as any;
		});

		expect(patched.type).toBe('ALIAS');
		expect(patched.named).toBe(true);
		expect(patched.value).toBe('public_name');
		expect(patched.content).toEqual({ type: 'SYMBOL', name: 'authored_rule' });
		expect(ctx.deposits.size).toBe(0);
	});

	it('alias() over a field enrich inferred aliases the symbol in place, dropping the field and minting nothing', () => {
		const { result: patched, ctx } = withWireContext('extends_clause', () => {
			const g = globalThis as any;
			const inferred = { type: 'FIELD', name: 'extends_clause_single', content: { type: 'SYMBOL', name: '_extends_clause_single' }, metadata: { fieldSource: 'enriched', label: 'FIELD:extends_clause_single' } };
			return transform(g.seq({ type: 'STRING', value: 'extends' }, inferred), { 1: alias('extends_clause_single') } as any) as any;
		});

		expect(patched.members[1]).toEqual({
			type: 'ALIAS',
			named: true,
			value: 'extends_clause_single',
			content: { type: 'SYMBOL', name: '_extends_clause_single' },
			metadata: { editSite: { ownerKind: 'extends_clause', path: '1' }, label: 'ALIAS:named:extends_clause_single' }
		});
		expect(ctx.deposits.has('_extends_clause_single')).toBe(false);
		expect(ctx.deposits.size).toBe(0);
	});
});
