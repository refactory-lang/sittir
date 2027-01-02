import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Language, Parser, type Node } from 'web-tree-sitter';
import { writeSemmetreeGrammarPackage } from '../../__tests__/helpers/semmetree-grammar.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { runTreeSitterCliCapturing } from '../../transpile/tree-sitter-cli.ts';
import { stubScannerSource } from '../../transpile/transpile-overrides.ts';
import { evaluate } from '../evaluate.ts';

interface Layered {
	readonly diagnostics: readonly string[];
	readonly owners: (code: string) => readonly unknown[] | undefined;
	readonly levels: readonly string[];
	readonly spans: (text: string) => Promise<readonly string[]>;
}

function namedSpans(node: Node, out: string[] = []): string[] {
	if (node.isNamed && node.type !== 'ERROR') out.push(`${node.startIndex}-${node.endIndex}`);
	for (const child of node.children) if (child !== null) namedSpans(child, out);
	return out;
}

async function layered(dir: string, base: string, config: string): Promise<Layered> {
	writeFileSync(join(dir, 'base.js'), base);
	writeSemmetreeGrammarPackage(dir, join(dir, 'base.js'), 'demo', config);
	const evaluated = (await evaluate(join(dir, 'grammar.smtree.ts'), NO_FILE_TYPES)) as {
		readonly layerDiagnostics?: readonly {
			readonly code: string;
			readonly details?: { readonly owners?: readonly unknown[] };
		}[];
		readonly precedences?: readonly (readonly { readonly name?: string; readonly value?: string }[])[];
	};
	const semmetree = join(dir, '.smtree');
	const entry = join(semmetree, 'grammar.js');
	writeFileSync(entry, "export { default } from '../grammar.smtree.ts';\n");
	return {
		diagnostics: (evaluated.layerDiagnostics ?? []).map((diagnostic) => diagnostic.code),
		owners: (code) =>
			(evaluated.layerDiagnostics ?? []).find((diagnostic) => diagnostic.code === code)?.details?.owners,
		levels: (evaluated.precedences ?? []).map((level) => level.map((entry) => entry.name ?? entry.value).join(' > ')),
		spans: async (text) => {
			const generated = runTreeSitterCliCapturing(['generate', entry], semmetree);
			if (generated.status !== 0) throw new Error(`tree-sitter generate failed: ${generated.stderr}`);
			mkdirSync(join(semmetree, 'src'), { recursive: true });
			writeFileSync(join(semmetree, 'src', 'scanner.c'), stubScannerSource('demo'));
			const built = runTreeSitterCliCapturing(['build', '--wasm', '-o', 'parser.wasm'], semmetree);
			if (built.status !== 0) throw new Error(`tree-sitter build failed: ${built.stderr}`);
			await Parser.init();
			const parser = new Parser();
			parser.setLanguage(await Language.load(join(semmetree, 'parser.wasm')));
			const tree = parser.parse(text);
			if (tree === null) throw new Error(`no tree for ${text}`);
			return namedSpans(tree.rootNode);
		}
	};
}

async function inTempDir<T>(run: (dir: string) => Promise<T>): Promise<T> {
	const dir = mkdtempSync(join(tmpdir(), 'mint-precedence-'));
	try {
		return await run(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("a minted rule is ranked by its own owner's precedences and no other's", () => {
	it("gives a rule that only references another owner's mint none of its own levels: `-a!` reads as `-(a!)`, as upstream's [post, unary] ranks it", async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.post, $.unary]], rules: { source: ($) => repeat($._e), _e: ($) => choice($.unary, $.post, $.atom), atom: () => /[a-z]+/, unary: ($) => choice(seq('-', $._e), seq('+', $._e)), post: ($) => seq($._e, '!') } });\n",
				"edits: { unary: { '0': variant('neg'), '1': variant('pos') } }, rules: { source: ($) => repeat(field('elements', choice($._e, $.holder))), holder: ($) => seq('#', field('unary_neg', $.unary_neg)) }, precedences: ($, previous) => [[$.holder, $.post], ...previous]"
			);
			expect(grammar.diagnostics).toEqual([]);
			const spans = await grammar.spans('-a!');
			expect(spans).toContain('1-3');
			expect(spans).not.toContain('0-2');
		});
	}, 120_000);

	it("refuses to copy a level that ranks an owner by name beside a named level its mints carry, and keeps upstream's tie: `-a!` reads as `(-a)!`", async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.op, 'p', $.atom]], rules: { source: ($) => repeat($._e), _e: ($) => choice($.op, $.atom), atom: () => /[a-z]+/, op: ($) => prec.left('p', choice(seq('-', $._e), seq($._e, '!'))) } });\n",
				"edits: { op: { '0': variant('prefix'), '1': variant('postfix') } }"
			);
			expect(grammar.diagnostics).toEqual(['precedence-level-mixed-mint']);
			const spans = await grammar.spans('-a!');
			expect(spans).toContain('0-2');
			expect(spans).not.toContain('1-3');
		});
	}, 120_000);

	it('refuses to rank a mint that holds productions of two owners the precedences rank differently', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				''
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it('refuses a mint shared by two owners that one level ranks at different positions', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word, $.right]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				''
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it('refuses a rule two alias edits deposit for owners the precedences rank differently', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', seq($.word, '=', $.word), '>'), right: ($) => seq('[', seq($.word, '=', $.word), ']'), word: () => /[a-z]+/ } });\n",
				"edits: { left: { '1': alias('shared') }, right: { '1': alias('shared') } }"
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it('copies no level for a mint the authored inline list inlines, so a named level beside its owner is no clash', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, 'p', $.word]], rules: { source: ($) => repeat($.left), left: ($) => prec.left('p', seq('<', seq($.word, '=', $.word), '>')), word: () => /[a-z]+/ } });\n",
				"edits: { left: { '1': alias('shared') } }, inline: ($, previous) => [...previous, $._shared]"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(await grammar.spans('<a=b>')).toContain('0-5');
		});
	}, 120_000);

	it("refuses a shared mint even when its owners' levels rank them alike, rather than re-derive tree-sitter's comparison", async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word], [$.right, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				''
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it('counts an owner only while its body still reaches the mint, so reauthoring one owner away from a shared mint ranks it by the other', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				"rules: { right: ($) => seq('[', field('word', $.word), ']') }"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(grammar.levels).toEqual(['left > word', 'left_group > word']);
		});
	}, 120_000);

	it('ranks a lift the layer renames under its new name', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat($.left), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), word: () => /[a-z]+/ } });\n",
				"edits: { left: { '1/0': alias('pair') } }"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(grammar.levels).toEqual(['left > word', '_pair > word']);
		});
	}, 120_000);

	it('leaves a stage evaluated without a layer unrefused, so a final layer can repair the shape', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				"precedences: () => [], rules: { source: ($) => repeat(field('items', choice($.left, $.right))) }"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(grammar.levels).toEqual([]);
		});
	}, 120_000);

	it("keeps an owner that reaches its mint through rules the grammar inlines, in turn, whose productions are the owner's", async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				"rules: { right: ($) => seq('[', repeat($._carrier), ']'), _carrier: ($) => $._inner, _inner: ($) => $.left_group }, inline: ($, previous) => [...previous, $._carrier, $._inner]"
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it("ranks the mints of an inlined rule by the callers it is spliced into: `-a!` reads as `-(a!)`, as upstream's [post, unary] ranks it", async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', inline: ($) => [$._helper], precedences: ($) => [[$.post, $.unary]], rules: { source: ($) => repeat($._e), _e: ($) => choice($.unary, $.post, $.atom), atom: () => /[a-z]+/, unary: ($) => $._helper, _helper: ($) => choice(seq('-', $._e), seq('+', $._e)), post: ($) => seq($._e, '!') } });\n",
				"edits: { _helper: { '0': alias('neg') } }"
			);
			expect(grammar.diagnostics).toEqual([]);
			const spans = await grammar.spans('-a!');
			expect(spans).toContain('1-3');
			expect(spans).not.toContain('0-2');
		});
	}, 120_000);

	it('refuses a mixed level when the named level reaches the mints through rules the grammar inlines', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', inline: ($) => [$._prefix, $._postfix], precedences: ($) => [[$.op, 'p', $.atom]], rules: { source: ($) => repeat($._e), _e: ($) => choice($.op, $.atom), atom: () => /[a-z]+/, op: ($) => choice(seq($._prefix, optional(';')), seq($._postfix, optional(';'))), _prefix: ($) => prec.left('p', seq('-', $._e)), _postfix: ($) => prec.left('p', seq($._e, '!')) } });\n",
				"edits: { op: { '0': variant('prefix'), '1': variant('postfix') } }"
			);
			expect(grammar.diagnostics).toEqual(['precedence-level-mixed-mint']);
			const spans = await grammar.spans('-a!');
			expect(spans).toContain('0-2');
			expect(spans).not.toContain('1-3');
		});
	}, 120_000);

	it('ranks the mints of a whole-rule copy of an inlined rule, which joins the inline list: `-a!` reads as `-(a!)`', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', inline: ($) => [$._helper], precedences: ($) => [[$.post, $.unary]], rules: { source: ($) => repeat($._e), _e: ($) => choice($.unary, $.post, $.atom), atom: () => /[a-z]+/, unary: ($) => $._helper, _helper: ($) => choice(seq('-', $._e), seq('+', $._e)), post: ($) => seq($._e, '!') } });\n",
				"rules: { unary: () => edit(copy('_helper'), { '0': alias('neg') }) }"
			);
			expect(grammar.diagnostics).toEqual([]);
			const spans = await grammar.spans('-a!');
			expect(spans).toContain('1-3');
			expect(spans).not.toContain('0-2');
		});
	}, 120_000);

	it('ranks the lift a shared lift diverges into for the holder that keeps the original body', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.right, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', repeat(seq($.word, '=', $.word)), '>'), right: ($) => seq('[', repeat(seq($.word, '=', $.word)), ']'), word: () => /[a-z]+/ } });\n",
				"edits: { left: { '1/0/0': field('key') } }"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(grammar.levels).toEqual([
				'left > right > word',
				'left > right_group1 > word',
				'left_group > right > word',
				'left_group > right_group1 > word'
			]);
		});
	}, 120_000);

	it('ranks a mint of a mint its owner reaches directly once the layer bypasses the mint between them', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat($.left), left: ($) => seq('<', repeat(seq($.word, '=', choice(seq('-', $.word), $.word))), '>'), word: () => /[a-z]+/ } });\n",
				"edits: { left_group: { '2/0': alias('neg') } }, rules: { left: ($) => seq('<', repeat($._neg), '>') }"
			);
			expect(grammar.diagnostics).toEqual([]);
			expect(grammar.levels).toContain('_neg > word');
		});
	}, 120_000);

	it('counts a caller of a whole-rule copy of an inlined owner as an owner of the mints the copy still reaches', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', inline: ($) => [$._helper], precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $.right)), left: ($) => seq('<', $._helper, '>'), right: ($) => seq('[', $._helper, ']'), _helper: ($) => repeat(seq($.word, '=', $.word)), word: () => /[a-z]+/ } });\n",
				"rules: { right: () => seq('[', copy('_helper'), ']') }"
			);
			expect(grammar.diagnostics).toEqual(['precedence-mint-shared-by-owners']);
		});
	}, 120_000);

	it('reads the inline list a whole-rule copy joins after the layer renames its source lift, so a copy the layer leaves out of it owns as itself', async () => {
		await inTempDir(async (dir) => {
			const grammar = await layered(
				dir,
				"module.exports = grammar({ name: 'demo', precedences: ($) => [[$.left, $.word]], rules: { source: ($) => repeat(choice($.left, $._holder)), left: ($) => seq('<', repeat(seq($.word, '=', $.word, optional(seq(':', $.word)))), '>'), _holder: ($) => seq('#', $.word), word: () => /[a-z]+/ } });\n",
				"edits: { left: { '1/0/3/0': alias('pair') }, _left_optional1: { '.': alias('neg') }, _pair: { '.': alias('neg') } }, rules: { _holder: () => copy('_left_optional1') }"
			);
			expect(grammar.owners('precedence-mint-shared-by-owners')).toEqual([
				'left',
				'_left_optional1_holder',
				'left_group'
			]);
		});
	}, 120_000);
});
