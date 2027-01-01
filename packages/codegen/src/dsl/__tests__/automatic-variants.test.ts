import { ALIAS, CHOICE, FIELD, OPTIONAL, PATTERN, SEQ, STRING, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { enrich } from '../enrich.ts';
import { transform } from '../transform/transform.ts';
import { field } from '../primitives/field.ts';
import { variant } from '../primitives/variant.ts';
import { withWireContext } from '../wire/wire.ts';
import { getEnrichAutomaticVariants, isSupertypeOwner, relabelledArm } from '../automatic-variants.ts';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import { variantChildrenOf } from '../../compiler/model/variant-children.ts';
import { readBag, makeAnnotations, withoutSourceKeys } from '../annotations.ts';
import type { RuleAnnotationsShape } from '@semmetree/model/annotations';
import { armOf } from '../../compiler/model/node-map.ts';
import type { Rule } from '@semmetree/model/rule';
import type { RuleAnnotations } from '@semmetree/model/rule-annotations-brand';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

type Arm = { readonly type?: string; readonly annotations?: RuleAnnotations; readonly content?: Arm; readonly members?: readonly Arm[] };
type Members = { readonly members: readonly Arm[] };

function enriched(rules: Record<string, Rule<'evaluate'>>) {
	return enrich({ grammar: { name: 'test', rules } }) as unknown as { grammar: { rules: Record<string, Rule<'evaluate'>> } };
}

const choiceOf = (rule: unknown): Members => (rule as { members: unknown[] }).members[1] as Members;
const labelOf = (arm: Arm): RuleAnnotationsShape | undefined => {
	const bag = readBag(withoutSourceKeys(arm.annotations ?? arm.content?.annotations));
	if (bag === undefined) return undefined;
	const { definedBy: _definedBy, ...rest } = bag;
	return Object.keys(rest).length === 0 ? undefined : rest;
};
const definedByOf = (arm: Arm) => readBag(arm.annotations ?? arm.content?.annotations)?.definedBy;
const variantLabel = (annotations: RuleAnnotationsShape | undefined): Pick<RuleAnnotationsShape, 'variant' | 'variantOf'> | undefined =>
	annotations?.variantOf === undefined
		? undefined
		: { ...(annotations.variant === undefined ? {} : { variant: annotations.variant }), variantOf: annotations.variantOf };

beforeAll(() => {
	installFakeDsl();
});
afterAll(() => {
	restoreFakeDsl();
});

describe('automatic variants', () => {
	const pick: Rule<'evaluate'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: 'pick' },
			{ type: CHOICE, members: [{ type: SYMBOL, name: 'apple' }, { type: SYMBOL, name: 'banana' }] },
			{ type: STRING, value: 'done' }
		]
	};
	const leaves = { apple: { type: STRING, value: 'a' }, banana: { type: STRING, value: 'b' } } as Record<string, Rule<'evaluate'>>;

	it('stamps each arm of an unfielded choice with its display', () => {
		const base = enriched({ pick, ...leaves });
		expect(choiceOf(base.grammar.rules.pick).members.map(labelOf)).toEqual([
			{ variant: 'apple', variantOf: 'pick' },
			{ variant: 'banana', variantOf: 'pick' }
		]);
	});

	it('labels an optional arm whole in either representation, since tree-sitter cannot tell choice(x, blank()) from optional(x)', () => {
		const banana = { type: SYMBOL, name: 'banana' };
		const [lead, , close] = (pick as unknown as Members).members;
		const withArm = (arm: unknown) => ({ type: SEQ, members: [lead, { type: CHOICE, members: [{ type: SYMBOL, name: 'apple' }, arm] }, close] }) as unknown as Rule<'evaluate'>;
		const secondLabel = (arm: unknown) => variantLabel(labelOf(choiceOf(enriched({ pick: withArm(arm), ...leaves }).grammar.rules.pick).members[1]!));
		const choiceForm = secondLabel({ type: CHOICE, members: [banana, { type: 'BLANK' }] });
		expect(choiceForm).toBeDefined();
		expect(choiceForm).toEqual(secondLabel({ type: OPTIONAL, content: banana }));
	});

	it('reads an arm through every optional around it, in either representation', () => {
		const fruits = [{ type: SYMBOL, name: 'banana' }, { type: SYMBOL, name: 'cherry' }];
		const [lead, , close] = (pick as unknown as Members).members;
		const withArm = (arm: unknown) => ({ type: SEQ, members: [lead, { type: CHOICE, members: [{ type: SYMBOL, name: 'apple' }, arm] }, close] }) as unknown as Rule<'evaluate'>;
		const labels = (arm: unknown) => {
			const found: unknown[] = [];
			const walk = (node: Arm): void => {
				const label = variantLabel(node.annotations);
				if (label !== undefined) found.push(label);
				node.members?.forEach(walk);
				if (node.content !== undefined) walk(node.content);
			};
			walk(choiceOf(enriched({ pick: withArm(arm), ...leaves, cherry: { type: STRING, value: 'c' } }).grammar.rules.pick).members[1]!);
			return found;
		};
		const blank = { type: 'BLANK' };
		const treeSitterOptional = (content: unknown) => ({ type: CHOICE, members: [content, blank] });
		const semmetreeOptional = (content: unknown) => ({ type: OPTIONAL, content });
		const one = labels(treeSitterOptional(treeSitterOptional(fruits[0])));
		expect(one).toHaveLength(1);
		expect(one).toEqual(labels(semmetreeOptional(semmetreeOptional(fruits[0]))));
		const several = labels(treeSitterOptional(treeSitterOptional({ type: CHOICE, members: fruits })));
		expect(several).toEqual(['banana', 'cherry'].map((name) => ({ variant: name, variantOf: 'pick' })));
		expect(several).toEqual(labels(semmetreeOptional(semmetreeOptional({ type: CHOICE, members: fruits }))));
	});

	it('labels the members of an optional arm of several members in either representation', () => {
		const fruits = [{ type: SYMBOL, name: 'banana' }, { type: SYMBOL, name: 'cherry' }];
		const [lead, , close] = (pick as unknown as Members).members;
		const withArm = (arm: unknown) => ({ type: SEQ, members: [lead, { type: CHOICE, members: [{ type: SYMBOL, name: 'apple' }, arm] }, close] }) as unknown as Rule<'evaluate'>;
		const secondArm = (arm: unknown) => choiceOf(enriched({ pick: withArm(arm), ...leaves, cherry: { type: STRING, value: 'c' } }).grammar.rules.pick).members[1]!;
		const memberLabels = (arms: readonly Arm[]) => arms.filter((arm) => arm.type !== 'BLANK').map((arm) => variantLabel(labelOf(arm)));
		const expected = ['banana', 'cherry'].map((name) => ({ variant: name, variantOf: 'pick' }));
		expect(memberLabels(secondArm({ type: CHOICE, members: [...fruits, { type: 'BLANK' }] }).members!)).toEqual(expected);
		expect(memberLabels(secondArm({ type: OPTIONAL, content: { type: CHOICE, members: fruits } }).content!.members!)).toEqual(expected);
	});

	it('gives an upstream-fielded choice no automatic stamp', () => {
		const fielded: Rule<'evaluate'> = { type: SEQ, members: [{ type: STRING, value: 'pick' }, { type: FIELD, name: 'fruit', content: choiceOf(pick) as unknown as Rule<'evaluate'> }] };
		const base = enriched({ pick: fielded, ...leaves });
		const field = (base.grammar.rules.pick as unknown as { members: { content: Members }[] }).members[1]!.content;
		expect(field.members.map(labelOf)).toEqual([undefined, undefined]);
	});

	it("strips enrich's automatic variants when a patch fields the slot, keeping an authored variant()", () => {
		const base = enriched({ pick, ...leaves });
		const { result } = withWireContext(
			'pick',
			() => {
				const authored = transform(base.grammar.rules.pick as unknown as RuntimeRule, { '1/1': variant('yellow') });
				return transform(authored, { 1: field('fruit') });
			},
			base
		);
		const choice = (result as unknown as { members: { content: Members }[] }).members[1]!.content;
		expect(choice.members.map((arm) => variantLabel(labelOf(arm)))).toEqual([undefined, { variant: 'yellow', variantOf: 'pick' }]);
	});

	it('strips the automatic variant of an arm a patch fields directly', () => {
		const base = enriched({ pick, ...leaves });
		const { result } = withWireContext('pick', () => transform(base.grammar.rules.pick as unknown as RuntimeRule, { '1/0': field('fruit') }), base);
		const fielded = choiceOf(result).members[0]!;
		expect(fielded.type).toBe(FIELD);
		expect(variantLabel(labelOf(fielded.content!))).toBeUndefined();
		expect(variantLabel(labelOf(choiceOf(result).members[1]!))).toEqual({ variant: 'banana', variantOf: 'pick' });
	});

	it('strips the automatic variant of a labelled group reference a patch fields', () => {
		const rules = {
			basket: { type: SEQ, members: [{ type: STRING, value: 'basket' }, { type: SYMBOL, name: '_basket_fruit' }] },
			_basket_fruit: { ...choiceOf(pick), type: CHOICE, annotations: { hoisted: true } },
			...leaves
		} as unknown as Record<string, Rule<'evaluate'>>;
		const base = enriched(rules);
		const reference = (base.grammar.rules.basket as unknown as Members).members[1]!;
		expect(variantLabel(labelOf(reference))).toEqual({ variant: 'fruit', variantOf: 'basket' });
		const { result } = withWireContext('basket', () => transform(base.grammar.rules.basket as unknown as RuntimeRule, { 1: field('fruit') }), base);
		expect(variantLabel(labelOf((result as unknown as Members).members[1]!.content!))).toBeUndefined();
	});

	it('labels arms through prec, including the arms of a prec-wrapped choice', () => {
		const ranked = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'ranked' },
				{
					type: CHOICE,
					members: [
						{ type: 'PREC', value: 1, content: { type: SYMBOL, name: 'a' } },
						{ type: 'PREC', value: 2, content: { type: CHOICE, members: [{ type: SYMBOL, name: 'b' }, { type: SYMBOL, name: 'c' }] } },
						{ type: SYMBOL, name: 'd' }
					]
				}
			]
		} as unknown as Rule<'evaluate'>;
		const letters = Object.fromEntries(['a', 'b', 'c', 'd'].map((n) => [n, { type: STRING, value: n }])) as Record<string, Rule<'evaluate'>>;
		const [a, bc, d] = choiceOf(enriched({ ranked, ...letters }).grammar.rules.ranked).members;
		const labels = [a!.content!, ...bc!.content!.members!, d!].map((arm) => variantLabel(labelOf(arm)));
		expect(labels).toEqual(['a', 'b', 'c', 'd'].map((name) => ({ variant: name, variantOf: 'ranked' })));
	});

	const seqAround = (inner: Rule<'evaluate'>): Rule<'evaluate'> => ({ type: SEQ, members: [{ type: STRING, value: '(' }, inner, { type: STRING, value: ')' }] });
	const apples: Rule<'evaluate'> = { type: CHOICE, members: [{ type: SYMBOL, name: 'apple' }, { type: SYMBOL, name: 'banana' }] };
	const spliceInto = (host: string, target: string): Rule<'evaluate'> => ({ type: SEQ, members: [{ type: STRING, value: host }, { type: SYMBOL, name: target }] });

	it('labels the arms of a seq-bodied hidden rule spliced into one host as the host\'s variants', () => {
		const base = enriched({ host: spliceInto('go', '_target'), _target: seqAround(apples), ...leaves });
		expect(choiceOf(base.grammar.rules._target).members.map((arm) => variantLabel(labelOf(arm)))).toEqual([
			{ variant: 'apple', variantOf: 'host' },
			{ variant: 'banana', variantOf: 'host' }
		]);
	});

	it('labels the arms of a hoisted group spliced into one host as the host\'s variants', () => {
		const group: Rule<'evaluate'> = {
			type: SEQ,
			annotations: { hoisted: true },
			members: [{ type: CHOICE, members: [{ type: SYMBOL, name: 'prefix' }, { type: 'BLANK' } as Rule<'evaluate'>] }, apples]
		};
		const base = enriched({ host: spliceInto('go', '_target'), _target: group, prefix: { type: STRING, value: '#' }, ...leaves });
		expect(choiceOf(base.grammar.rules._target).members.map((arm) => variantLabel(labelOf(arm)))).toEqual([
			{ variant: 'apple', variantOf: 'host' },
			{ variant: 'banana', variantOf: 'host' }
		]);
	});

	it('keeps the arms of a choice-bodied hidden rule spliced into one host as its own', () => {
		const arms: Rule<'evaluate'> = {
			type: CHOICE,
			members: [
				{ type: SEQ, members: [{ type: STRING, value: 'a' }, { type: SYMBOL, name: 'apple' }] },
				{ type: SEQ, members: [{ type: STRING, value: 'b' }, { type: SYMBOL, name: 'banana' }] }
			]
		};
		const base = enriched({ host: spliceInto('go', '_target'), _target: arms, ...leaves });
		expect((base.grammar.rules._target as unknown as Members).members.map((arm) => variantLabel(labelOf(arm)))).toEqual([
			{ variantOf: '_target' },
			{ variantOf: '_target' }
		]);
	});

	it('keeps the arms of a hidden rule spliced into several hosts as its own', () => {
		const base = enriched({ first: spliceInto('first', '_target'), second: spliceInto('second', '_target'), _target: seqAround(apples), ...leaves });
		expect(choiceOf(base.grammar.rules._target).members.map((arm) => variantLabel(labelOf(arm)))).toEqual([
			{ variant: 'apple', variantOf: '_target' },
			{ variant: 'banana', variantOf: '_target' }
		]);
	});

	it('names the members of a hidden supertype by the supertype member rule', () => {
		const rules = {
			_expression: { type: CHOICE, members: [{ type: SYMBOL, name: 'binary_expression' }, { type: SYMBOL, name: 'unary_expression' }] },
			binary_expression: { type: STRING, value: '+' },
			unary_expression: { type: STRING, value: '-' }
		} as Record<string, Rule<'evaluate'>>;
		const members = (enriched(rules).grammar.rules._expression as unknown as Members).members;
		expect(members.map((arm) => labelOf(arm)?.variant)).toEqual(['binary', 'unary']);
	});

	it('reads definedBy enrich from an automatic label and override from an authored one', () => {
		const base = enriched({ pick, ...leaves });
		const { result } = withWireContext('pick', () => transform(base.grammar.rules.pick as unknown as RuntimeRule, { '1/1': variant('yellow') }), base);
		const rules = { pick: result as never };
		expect(variantChildrenOf('pick', rules.pick).map((child) => [child.name, child.definedBy])).toEqual([
			['apple', 'enrich'],
			['yellow', 'override']
		]);
	});

	it('names a literal arm from its resolved token kind, by the supertype member rule under a supertype owner', () => {
		expect((armOf({ annotations: makeAnnotations({ variantOf: 'logic' }), resolvedKind: 'logic_and' }, { kindEntries: [] }))).toEqual({ variant: 'and', variantOf: 'logic', definedBy: 'override' });
		const tokens = {
			kindEntries: [
				{ kind: 'or_keyword', id: 1, literalText: 'or', anon: true, keyword: true },
				{ kind: 'pipe_pipe', id: 2, literalText: '||', anon: true }
			]
		} as never;
		expect((armOf({ annotations: makeAnnotations({ variantOf: 'logic' }), resolvedKind: 'or_keyword' }, tokens))).toEqual({ variant: 'or', variantOf: 'logic', definedBy: 'override' });
		expect((armOf({ annotations: makeAnnotations({ variantOf: 'logic' }), resolvedKind: 'pipe_pipe' }, tokens))).toEqual({ variant: 'pipe_pipe', variantOf: 'logic', definedBy: 'override' });
		const supertypeOwner = { kindEntries: [], simplifiedRules: { _literal: { type: SUPERTYPE } } } as never;
		expect((armOf({ annotations: makeAnnotations({ variantOf: '_literal' }), resolvedKind: 'true_literal' }, supertypeOwner))).toEqual({ variant: 'true', variantOf: '_literal', definedBy: 'override' });
	});

	it('keeps an authored variant() that spells the automatic name when a patch fields the slot', () => {
		const base = enriched({ pick, ...leaves });
		const { result } = withWireContext(
			'pick',
			() => {
				const authored = transform(base.grammar.rules.pick as unknown as RuntimeRule, { '1/0': variant('apple', { default: true }) });
				return transform(authored, { 1: field('fruit') });
			},
			base
		);
		const choice = (result as unknown as { members: { content: Members }[] }).members[1]!.content;
		expect(choice.members.map(labelOf)).toEqual([{ variant: 'apple', variantOf: 'pick', default: true }, undefined]);
	});
});

describe('the supertype recognizer', () => {
	const sym = (name: string) => ({ type: SYMBOL, name });
	const shapes = {
		'a prec-wrapped choice': { type: 'PREC', value: 1, content: { type: CHOICE, members: [sym('a_thing'), sym('b_thing')] } },
		'a choice holding a choice': { type: CHOICE, members: [sym('a_thing'), { type: CHOICE, members: [sym('b_thing'), sym('c_thing')] }] },
		'a choice with a prec-wrapped arm': { type: CHOICE, members: [sym('a_thing'), { type: 'PREC_LEFT', value: 1, content: sym('b_thing') }] }
	};
	const supertypeInLink = (rules: Record<string, Rule<'evaluate'>>): boolean => {
		const raw = {
			name: 'probe',
			rules: structuredClone(rules),
			ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
			extras: [],
			externals: [],
			supertypes: [],
			factoryInline: [],
			inline: [],
			conflicts: [],
			precedences: [],
			word: null,
			references: []
		} as unknown as RawGrammar;
		return linkPredicted(raw).rules._thing?.type === SUPERTYPE;
	};
	const leaves = {
		a_thing: { type: PATTERN, value: 'a' },
		b_thing: { type: PATTERN, value: 'b' },
		c_thing: { type: PATTERN, value: 'c' }
	};
	for (const [label, body] of Object.entries(shapes)) {
		it(`classifies ${label} the same in link and in the stamp`, () => {
			const rules = {
				root: { type: SEQ, members: [{ type: STRING, value: 'r' }, sym('_thing')] },
				_thing: body,
				...leaves
			} as unknown as Record<string, Rule<'evaluate'>>;
			expect(isSupertypeOwner('_thing', rules, new Set(), new Set())).toBe(supertypeInLink(rules));
		});
	}
	it('treats a choice whose member is precedence-wrapped as a supertype owner, in the stamp and in link', () => {
		const rules = {
			root: { type: SEQ, members: [{ type: STRING, value: 'r' }, sym('_thing')] },
			_thing: { type: CHOICE, members: [sym('a_thing'), { type: 'PREC_LEFT', value: 1, content: sym('b_thing') }] },
			...leaves
		} as unknown as Record<string, Rule<'evaluate'>>;
		expect(isSupertypeOwner('_thing', rules, new Set(), new Set())).toBe(true);
		expect(supertypeInLink(rules)).toBe(true);
	});
});

describe('relabelling an arm', () => {
	const site = { type: ALIAS, content: { type: SYMBOL, name: 'shown_source' }, named: true, value: 'shown' };

	it('keeps an authored label whole', () => {
		const original = { type: SYMBOL, name: 'x', annotations: { variant: 'mine', variantOf: 'p', default: true } };
		const out = relabelledArm(site, original, { supertypeOwners: new Set() }) as Arm;
		expect(labelOf(out)).toEqual({ variant: 'mine', variantOf: 'p', default: true });
	});

	it('restamps an automatic label from the new site and records it as automatic', () => {
		const stamped = enriched({
			p: { type: SEQ, members: [{ type: STRING, value: 'p' }, { type: CHOICE, members: [{ type: SYMBOL, name: 'x' }, { type: SYMBOL, name: 'y' }] }] },
			x: { type: STRING, value: 'x' },
			y: { type: STRING, value: 'y' }
		} as Record<string, Rule<'evaluate'>>);
		const record = getEnrichAutomaticVariants(stamped)!;
		const out = relabelledArm(site, choiceOf(stamped.grammar.rules.p).members[0]!, record) as Arm;
		expect(labelOf(out)).toEqual({ variant: 'shown', variantOf: 'p' });
		expect(definedByOf(out)).toBe('enrich');
	});
});
