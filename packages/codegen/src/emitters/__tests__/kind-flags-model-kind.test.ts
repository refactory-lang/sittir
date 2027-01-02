import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compiler/compile.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { grammarPackage } from '../../grammars.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { planRenderOptions } from '../render-options-rs.ts';

const COMPILE_TIMEOUT = 120_000;
const KIND_LINE_BREAK_TERMINATED = 1 << 2;
const KIND_TERMINATOR_ONLY = 1 << 5;
const KIND_LAYOUT_BREAKS = 1 << 6;
const KIND_SWALLOWS_CR = 1 << 7;
const KIND_KEEPS_TEXT = 1 << 8;
const KIND_SPELLS_LINE_BREAK = 1 << 9;
const BREAK_MEMBERS = ['_newline', '_blankline', '_double_blankline'];
const LAYOUT_MEMBERS = ['_tight', '_space', '_tab', ...BREAK_MEMBERS, '_indent', '_dedent'];

type KindFlagsPlan = Pick<ReturnType<typeof planRenderOptions>, 'kindFlags'>;

const flagged = (plan: KindFlagsPlan, kindEntries: ReturnType<typeof collectKindEntries>, flag: number): string[] => {
	const ids = plan.kindFlags.filter((row) => (row.flags & flag) !== 0).map((row) => row.id);
	return [...new Set(kindEntries.filter((entry) => entry.id !== undefined && ids.includes(entry.id)).map((entry) => entry.kind))].sort();
};

describe('a kind entry named apart from its model kind takes its model kind’s flags', () => {
	it.each([
		['typescript', '_empty_member', '  ', KIND_TERMINATOR_ONLY],
		['python', '_suite_block_class_definition', '    ', KIND_LINE_BREAK_TERMINATED]
	] as const)(
		'%s %s',
		async (grammar, kind, indent, flag) => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const id = kindEntries.find((entry) => entry.kind === kind)?.id;
			expect(id).toBeDefined();
			const plan = planRenderOptions([], kindEntries, nodeMap, NO_JOINS, new Map(), indent, grammar);
			expect((plan.kindFlags.find((row) => row.id === id)?.flags ?? 0) & flag).toBe(flag);
		},
		COMPILE_TIMEOUT
	);
});

describe('the line breaks that end a text are layout for a layout trivia kind, a token that is line breaks or holds none, one that ends in its line’s break, a kind whose text ends only at one and a part of a directive whose text takes in the first half of one; a carriage return that ends a text belongs to the break after it where the pattern stops at the line feed alone', () => {
	const RUST_COMMENTS = ['line_comment', 'line_comment_regular', 'line_comment_extra_slashes', 'line_comment_doc_outer', 'line_comment_doc_inner', '_line_doc_content'];
	const AUTOMATIC_SEMICOLONS = ['_automatic_semicolon', '_function_signature_automatic_semicolon', '_type_member_automatic_semicolon'];

	it.each([
		['python', '    ', ['line_continuation_newline', 'line_continuation_nul', 'comment', ...LAYOUT_MEMBERS], ['comment']],
		['go', '\t', ['source_file_text', 'line_break', 'comment_line', ...LAYOUT_MEMBERS], ['comment_line', '_interpreted_string_literal_content']],
		['csharp', '    ', ['preproc_if_text2', 'shebang_directive', 'comment_arm1', 'preproc_arg', ...LAYOUT_MEMBERS], ['shebang_directive', 'comment_arm1', 'preproc_arg', 'string_literal_content']],
		['java', '    ', ['_line_terminator', 'line_comment', ...LAYOUT_MEMBERS], ['line_comment']],
		['rust', '    ', ['shebang', ...RUST_COMMENTS, ...LAYOUT_MEMBERS], RUST_COMMENTS],
		['scm', '  ', ['comment', ...LAYOUT_MEMBERS], ['comment', 'string_content_text']],
		['regex', undefined, ['_tight', ...BREAK_MEMBERS], []],
		['typescript', '  ', [...AUTOMATIC_SEMICOLONS, 'hash_bang_line', 'comment_line', 'html_comment', ...LAYOUT_MEMBERS], ['hash_bang_line', 'comment_line', 'html_comment', 'regex_pattern']]
	] as const)(
		'%s',
		async (grammar, indent, endingInLayout, swallowing) => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const plan = planRenderOptions([], kindEntries, nodeMap, NO_JOINS, new Map(), indent, grammar);
			expect([KIND_LAYOUT_BREAKS, KIND_SWALLOWS_CR].map((flag) => flagged(plan, kindEntries, flag))).toEqual([[...endingInLayout].sort(), [...swallowing].sort()]);
		},
		COMPILE_TIMEOUT
	);
});

describe('a directive, or a part of one, whose slots do not hold all of its text keeps it', () => {
	it.each([
		['csharp', '    ', ['define', 'endregion', 'error', 'line', 'line_arm1', 'line_arm2', 'nullable', 'pragma', 'pragma_arm1', 'pragma_arm2', 'region', 'undef', 'warning'].map((name) => `preproc_${name}`)],
		['rust', '    ', []],
		['typescript', '  ', []]
	] as const)(
		'%s',
		async (grammar, indent, keeping) => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const plan = planRenderOptions([], kindEntries, nodeMap, NO_JOINS, new Map(), indent, grammar);
			expect(flagged(plan, kindEntries, KIND_KEEPS_TEXT)).toEqual(keeping);
		},
		COMPILE_TIMEOUT
	);
});

describe('a token whose fixed text is a line break is marked as one, and a token the source gives no text is not', () => {
	it.each([
		['go', '\t', ['line_break']],
		['typescript', '  ', []],
		['python', '    ', []]
	] as const)(
		'%s',
		async (grammar, indent, spelling) => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const plan = planRenderOptions([], kindEntries, nodeMap, NO_JOINS, new Map(), indent, grammar);
			expect(flagged(plan, kindEntries, KIND_SPELLS_LINE_BREAK)).toEqual(spelling);
		},
		COMPILE_TIMEOUT
	);
});
