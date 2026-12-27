import { describe, expect, it } from 'vitest';
import { boundKindName } from '../names.ts';
import { type BoundNaming, boundNameCollisions, readVocabulary, vocabularyNamespaces, vocabularyShortened, vocabularySubNamespaces } from '../vocabulary.ts';
import { VOCABULARY_DIR } from '../facts.ts';

const named = (shortened: ReadonlySet<string>): BoundNaming => ({ shortened, subNamespaces: new Set() });

const MEMBER = ['declaration', 'declaration.member.method', 'declaration.member.method.signature', 'statement', 'statement.loop', 'statement.loop.counted'];

describe('a bound name leaves out a segment that is no kind', () => {
	const namespaces = vocabularyNamespaces(MEMBER);
	const shortened = vocabularyShortened(MEMBER);

	it('finds the namespaces: the prefixes of kind paths that are no kind', () => {
		expect([...namespaces]).toEqual(['declaration.member']);
	});

	it('binds declaration.member.method as method_declaration', () => {
		expect(boundKindName('declaration.member.method', false, named(shortened))).toBe('method_declaration');
		expect(boundKindName('declaration.member.method', true, named(shortened))).toBe('_method_declaration');
		expect(boundKindName('declaration.member.method.signature', false, named(shortened))).toBe('signature_method_declaration');
	});

	it('keeps a segment whose path is a kind, since what lies beneath refines it', () => {
		expect(boundKindName('statement.loop.counted', false, named(shortened))).toBe('counted_loop_statement');
	});

	it('keeps a path with no namespace as its segments reversed', () => {
		expect(boundKindName('declaration.function.signature', false, named(new Set()))).toBe('signature_function_declaration');
	});
});

describe('a namespace is left out only when every name beneath it is unique within the parent', () => {
	it('keeps the segment for every child when one name beneath it is a member of the parent', () => {
		const kinds = ['expression', 'expression.binary', 'expression.binary.shift.left', 'expression.binary.shift.right_unsigned', 'expression.binary.arithmetic.add'];
		const shortened = vocabularyShortened(kinds, (path) => (path === 'expression.binary' ? ['left', 'right', 'operator'] : []));
		expect(boundKindName('expression.binary.shift.left', false, named(shortened))).toBe('left_shift_binary_expression');
		expect(boundKindName('expression.binary.shift.right_unsigned', false, named(shortened))).toBe('right_unsigned_shift_binary_expression');
		expect(boundKindName('expression.binary.arithmetic.add', false, named(shortened))).toBe('add_binary_expression');
	});

	it('keeps the segment for every child when one name beneath it is a kind beneath the parent', () => {
		const kinds = ['declaration', 'declaration.method', 'declaration.member.method', 'declaration.member.field'];
		const shortened = vocabularyShortened(kinds);
		expect(boundKindName('declaration.member.method', false, named(shortened))).toBe('method_member_declaration');
		expect(boundKindName('declaration.member.field', false, named(shortened))).toBe('field_member_declaration');
	});

	it('compares a member in snake case', () => {
		const kinds = ['declaration', 'declaration.group.type_parameters'];
		expect(boundKindName('declaration.group.type_parameters', false, named(vocabularyShortened(kinds, () => ['typeParameters'])))).toBe('type_parameters_group_declaration');
	});

	it("binds the vocabulary's shift family with its segment, since left and right are slots of expression.binary", async () => {
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		expect(boundKindName('expression.binary.shift.left', false, vocabulary)).toBe('left_shift_binary_expression');
		expect(boundKindName('expression.binary.shift.right', false, vocabulary)).toBe('right_shift_binary_expression');
		expect(boundKindName('expression.binary.shift.right_unsigned', false, vocabulary)).toBe('right_unsigned_shift_binary_expression');
		expect(boundKindName('expression.binary.arithmetic.add', false, vocabulary)).toBe('add_binary_expression');
		expect(boundKindName('declaration.member.method', false, vocabulary)).toBe('method_declaration');
	});
});

describe('a name beneath a sub-grammar ends in the sub-grammar and the sub-namespace it keeps', () => {
	const kinds = [
		'declaration',
		'element.spread',
		'expression',
		'literal',
		'pattern',
		'pattern.element.spread.map',
		'pattern.expression.collection.tuple',
		'type',
		'type.declaration.interface',
		'type.expression',
		'type.expression.binary.logical.or',
		'type.expression.collection.list',
		'type.expression.unary.keyof',
		'type.literal',
		'type.mapped',
		'type.mapped.optional',
		'type.primitive',
		'type.primitive.boolean',
		'type.template'
	];
	const naming: BoundNaming = {
		shortened: new Set(['pattern.element', 'pattern.expression', 'pattern.expression.collection', 'type.declaration', 'type.expression.binary', 'type.expression.binary.logical', 'type.expression.collection']),
		subNamespaces: vocabularySubNamespaces(kinds)
	};

	it('finds the sub-namespaces: the top-level namespaces that hold kinds beneath a sub-grammar', () => {
		expect([...naming.subNamespaces].sort()).toEqual(['pattern.element', 'pattern.expression', 'type.declaration', 'type.expression']);
	});

	it('ends a name that keeps its sub-namespace in the sub-grammar and the sub-namespace', () => {
		expect(boundKindName('type.expression.binary.logical.or', false, naming)).toBe('or_type_expression');
		expect(boundKindName('type.expression.collection.list', false, naming)).toBe('list_type_expression');
		expect(boundKindName('type.expression.unary.keyof', false, naming)).toBe('keyof_unary_type_expression');
		expect(boundKindName('type.expression', false, naming)).toBe('type_expression');
		expect(boundKindName('type.expression', true, naming)).toBe('_type_expression');
	});

	it('leaves a name that keeps no sub-namespace ending in its namespace', () => {
		expect(boundKindName('type.literal', false, naming)).toBe('literal_type');
		expect(boundKindName('type.mapped.optional', false, naming)).toBe('optional_mapped_type');
		expect(boundKindName('type.primitive.boolean', false, naming)).toBe('boolean_primitive_type');
		expect(boundKindName('type.template', false, naming)).toBe('template_type');
		expect(boundKindName('type.declaration.interface', false, naming)).toBe('interface_type');
		expect(boundKindName('pattern.element.spread.map', false, naming)).toBe('map_spread_pattern');
		expect(boundKindName('pattern.expression.collection.tuple', false, naming)).toBe('tuple_pattern');
	});

	it("binds the vocabulary's type expressions with the sub-grammar before the sub-namespace", async () => {
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		expect(boundKindName('type.expression', false, vocabulary)).toBe('type_expression');
		expect(boundKindName('type.expression.collection.list', false, vocabulary)).toBe('list_type_expression');
		expect(boundKindName('type.expression.reference.raw', false, vocabulary)).toBe('raw_reference_type_expression');
		expect(boundKindName('type.literal', false, vocabulary)).toBe('literal_type');
		expect(boundKindName('type.expression.comprehension.map.optional', false, vocabulary)).toBe('optional_map_comprehension_type_expression');
		expect(boundKindName('pattern.element.spread.map', false, vocabulary)).toBe('map_spread_pattern');
	});
});

describe('a shortened name another kind already has', () => {
	it('is a collision naming both kinds, on each kind whose name was shortened', () => {
		const kinds = ['declaration', 'declaration.member.method', 'declaration.type.method', 'declaration.member.field'];
		expect(boundNameCollisions(kinds, named(vocabularyShortened(kinds)))).toEqual([
			{ name: 'method_declaration', kind: 'declaration.member.method', other: 'declaration.type.method' },
			{ name: 'method_declaration', kind: 'declaration.type.method', other: 'declaration.member.method' }
		]);
	});

	it('is on the shortened kind when a sub-grammar name is the same, since a sub-grammar name is no shortening', () => {
		const kinds = ['expression', 'expression.binary', 'expression.type.binary', 'expression.type.wrapper.conditional', 'type', 'type.expression', 'type.expression.conditional'];
		expect(boundNameCollisions(kinds, { shortened: vocabularyShortened(kinds), subNamespaces: vocabularySubNamespaces(kinds) })).toEqual([
			{ name: 'conditional_type_expression', kind: 'expression.type.wrapper.conditional', other: 'type.expression.conditional' }
		]);
	});

	it('names neither when no two kinds share a name', () => {
		expect(boundNameCollisions(MEMBER, named(vocabularyShortened(MEMBER)))).toEqual([]);
	});

	it('never happens across the vocabulary', async () => {
		const vocabulary = await readVocabulary(VOCABULARY_DIR);
		expect(boundNameCollisions(vocabulary.kinds.keys(), vocabulary)).toEqual([]);
	});
});
