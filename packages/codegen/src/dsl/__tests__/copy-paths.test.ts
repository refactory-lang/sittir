import { describe, expect, it } from 'vitest';
import { collectSymbolRefs } from '../../util/reachable-rules.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';
import { projection, withoutIds } from './_parse-projection.ts';

// Every layer that is not meant to fail must leave no layer diagnostic.
async function evaluateClean(...args: Parameters<typeof evaluateTempGrammar>): ReturnType<typeof evaluateTempGrammar> {
	const raw = await evaluateTempGrammar(...args);
	expect(raw.layerDiagnostics ?? []).toEqual([]);
	return raw;
}

// The splitGrammar outputs for the touched kinds of each base, computed from
// splitGrammar on the base evaluated without bindings.
const PIN_S1 = {
  "rules": {
    "owner": {
      "type": "SYMBOL",
      "name": "context_body"
    },
    "context_body": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "{"
        },
        {
          "type": "REPEAT",
          "content": {
            "type": "SYMBOL",
            "name": "item"
          }
        },
        {
          "type": "STRING",
          "value": "}"
        }
      ]
    }
  },
  "splitFrom": {
    "context_body": "body"
  },
  "options": {
    "body": {
      "before": {
        "__semmetreePlaceholder": "preference",
        "default": "space"
      },
      "items:/end": {
        "__semmetreePlaceholder": "preference",
        "default": "newline"
      }
    },
    "_labels": {
      "context_body/\"{\"/after": "body/before",
      "body/\"{\"/after": "body/before"
    },
    "context_body": {
      "before": {
        "__semmetreePlaceholder": "preference",
        "default": "space"
      },
      "items:/end": {
        "__semmetreePlaceholder": "preference",
        "default": "newline"
      }
    }
  }
} as const;
const PIN_S2 = {
  "rules": {
    "owner": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "("
        },
        {
          "type": "SYMBOL",
          "name": "_items_owner"
        },
        {
          "type": "STRING",
          "value": ")"
        }
      ]
    },
    "_items_owner": {
      "type": "FIELD",
      "name": "elements",
      "content": {
        "type": "REPEAT1",
        "content": {
          "type": "CHOICE",
          "members": [
            {
              "type": "SYMBOL",
              "name": "owner_a"
            },
            {
              "type": "SYMBOL",
              "name": "word"
            }
          ]
        }
      },
      "annotations": {
        "fieldSource": "enriched"
      }
    },
    "owner_a": {
      "type": "STRING",
      "value": "a"
    }
  },
  "splitFrom": {
    "owner_a": "a",
    "_items_owner": "_items"
  }
} as const;
const PIN_S2_CHOICE = {
  "rules": {
    "owner": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "("
        },
        {
          "type": "SYMBOL",
          "name": "_items_owner"
        },
        {
          "type": "STRING",
          "value": ")"
        }
      ]
    },
    "_items_owner": {
      "type": "CHOICE",
      "members": [
        {
          "type": "SYMBOL",
          "name": "owner_a",
          "annotations": {
            "definedBy": "enrich",
            "variant": "a",
            "variantOf": "_items"
          }
        },
        {
          "type": "SYMBOL",
          "name": "word",
          "annotations": {
            "definedBy": "enrich",
            "variant": "word",
            "variantOf": "_items"
          }
        }
      ]
    },
    "owner_a": {
      "type": "STRING",
      "value": "a"
    }
  },
  "splitFrom": {
    "owner_a": "a",
    "_items_owner": "_items"
  }
} as const;
const PIN_S3 = {
  "rules": {
    "outer": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "impl"
        },
        {
          "type": "FIELD",
          "name": "body",
          "content": {
            "type": "SYMBOL",
            "name": "outer_list"
          }
        }
      ]
    },
    "outer_list": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "{"
        },
        {
          "type": "FIELD",
          "name": "stmts",
          "content": {
            "type": "REPEAT",
            "content": {
              "type": "SYMBOL",
              "name": "_stmt_outer"
            }
          },
          "annotations": {
            "fieldSource": "enriched"
          }
        },
        {
          "type": "STRING",
          "value": "}"
        }
      ]
    },
    "_stmt_outer": {
      "type": "CHOICE",
      "members": [
        {
          "type": "SYMBOL",
          "name": "method",
          "annotations": {
            "definedBy": "enrich",
            "variant": "fn",
            "variantOf": "_stmt"
          }
        },
        {
          "type": "SYMBOL",
          "name": "konst",
          "annotations": {
            "definedBy": "enrich",
            "variant": "konst",
            "variantOf": "_stmt"
          }
        }
      ]
    },
    "method": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "fn"
        },
        {
          "type": "FIELD",
          "name": "word",
          "content": {
            "type": "SYMBOL",
            "name": "word"
          },
          "annotations": {
            "fieldSource": "enriched"
          }
        }
      ]
    }
  },
  "splitFrom": {
    "method": "fn",
    "outer_list": "list",
    "_stmt_outer": "_stmt"
  }
} as const;
const PIN_S4 = {
  "rules": {
    "outer": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "impl"
        },
        {
          "type": "FIELD",
          "name": "body",
          "content": {
            "type": "SYMBOL",
            "name": "outer_list"
          }
        }
      ]
    },
    "outer_list": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "{"
        },
        {
          "type": "FIELD",
          "name": "stmts",
          "content": {
            "type": "REPEAT",
            "content": {
              "type": "SYMBOL",
              "name": "_stmt_outer"
            }
          },
          "annotations": {
            "fieldSource": "enriched"
          }
        },
        {
          "type": "STRING",
          "value": "}"
        }
      ]
    },
    "_stmt_outer": {
      "type": "CHOICE",
      "members": [
        {
          "type": "SYMBOL",
          "name": "method",
          "annotations": {
            "definedBy": "enrich",
            "variant": "fn",
            "variantOf": "_stmt"
          }
        },
        {
          "type": "SYMBOL",
          "name": "assoc",
          "annotations": {
            "definedBy": "enrich",
            "variant": "konst",
            "variantOf": "_stmt"
          }
        }
      ]
    },
    "method": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "fn"
        },
        {
          "type": "FIELD",
          "name": "word",
          "content": {
            "type": "SYMBOL",
            "name": "word"
          },
          "annotations": {
            "fieldSource": "enriched"
          }
        }
      ]
    },
    "assoc": {
      "type": "SEQ",
      "members": [
        {
          "type": "STRING",
          "value": "const"
        },
        {
          "type": "FIELD",
          "name": "word",
          "content": {
            "type": "SYMBOL",
            "name": "word"
          },
          "annotations": {
            "fieldSource": "enriched"
          }
        }
      ]
    }
  },
  "splitFrom": {
    "method": "fn",
    "outer_list": "list",
    "_stmt_outer": "_stmt",
    "assoc": "konst"
  }
} as const;

const S1_RULES = 'source: ($) => repeat(choice($.owner, $.body)), owner: ($) => $.body, body: ($) => seq(\'{\', repeat($.item), \'}\'), item: () => /x/';
const S1_OPTIONS = `options: { body: { before: preference('space'), 'items:/end': preference('newline') }, _labels: { 'body/"{"/after': 'body/before' } }`;
const S2_RULES = "source: ($) => repeat(choice($.owner, $.keep)), keep: ($) => seq('!', $._items), owner: ($) => seq('(', $._items, ')'), _items: ($) => repeat1(choice($.a, $.word)), a: () => 'a'";
const S2_CHOICE_RULES = "source: ($) => repeat(choice($.owner, $.keep)), keep: ($) => seq('!', $._items), owner: ($) => seq('(', $._items, ')'), _items: ($) => choice($.a, $.word), a: () => 'a'";
const S3_RULES = "source: ($) => repeat(choice($.outer, $.list)), outer: ($) => seq('impl', field('body', $.list)), list: ($) => seq('{', repeat($._stmt), '}'), _stmt: ($) => choice($.fn, $.konst), fn: ($) => seq('fn', $.word), konst: ($) => seq('const', $.word)";

const pick = (rules: Record<string, unknown>, names: readonly string[]): Record<string, unknown> => Object.fromEntries(names.map((name) => [name, rules[name]]));

describe('a copy path matches the split it spells', () => {
	it('S1: a direct copy of a body with its options matches the split of the body', async () => {
		const path = await evaluateClean({ extras: '', rules: S1_RULES }, S1_OPTIONS, {
			bindings: "edits: { owner: { '(body)': ($) => alias(copy('body'), $.context_body) } }"
		});
		const projected = projection(path);
		expect(
			withoutIds({ rules: pick(projected.rules, ['owner', 'context_body']), splitFrom: projected.splitFrom, options: projected.options })
		).toEqual(PIN_S1);
	}, 60_000);

	it('S2: a copy through a hidden rule matches the split of the arm', async () => {
		const path = await evaluateClean({ extras: '', rules: S2_RULES }, '', {
			bindings: "edits: { owner: { '(a)': ($) => alias(copy('a'), $.owner_a) } }"
		});
		const projected = projection(path);
		expect(withoutIds({ rules: pick(projected.rules, ['owner', '_items_owner', 'owner_a']), splitFrom: projected.splitFrom })).toEqual({
			rules: PIN_S2.rules,
			splitFrom: PIN_S2.splitFrom
		});
	}, 60_000);

	it('S2b: a copy through a hidden choice matches the split of the arm', async () => {
		const path = await evaluateClean({ extras: '', rules: S2_CHOICE_RULES }, '', {
			bindings: "edits: { owner: { '(a)': ($) => alias(copy('a'), $.owner_a) } }"
		});
		const projected = projection(path);
		expect(withoutIds({ rules: pick(projected.rules, ['owner', '_items_owner', 'owner_a']), splitFrom: projected.splitFrom })).toEqual({
			rules: PIN_S2_CHOICE.rules,
			splitFrom: PIN_S2_CHOICE.splitFrom
		});
	}, 60_000);

	it('S3: a copy through a hidden rule and a container matches the split of the rust shape', async () => {
		const path = await evaluateClean({ extras: '', rules: S3_RULES }, '', {
			bindings: "edits: { outer: { 'body:/(list as outer_list)/(fn)': ($) => alias(copy('fn'), $.method) } }"
		});
		const projected = projection(path);
		expect(withoutIds({ rules: pick(projected.rules, ['outer', 'outer_list', '_stmt_outer', 'method']), splitFrom: projected.splitFrom })).toEqual(
			{ rules: PIN_S3.rules, splitFrom: PIN_S3.splitFrom }
		);
	}, 60_000);

	it('S4: a second copy in the same context reuses the container and the hidden copy', async () => {
		const path = await evaluateClean({ extras: '', rules: S3_RULES }, '', {
			bindings:
				"edits: { outer: { 'body:/(list as outer_list)/(fn)': ($) => alias(copy('fn'), $.method), 'body:/(list as outer_list)/(konst)': ($) => alias(copy('konst'), $.assoc) } }"
		});
		const projected = projection(path);
		expect(
			withoutIds({ rules: pick(projected.rules, ['outer', 'outer_list', '_stmt_outer', 'method', 'assoc']), splitFrom: projected.splitFrom })
		).toEqual({ rules: PIN_S4.rules, splitFrom: PIN_S4.splitFrom });
	}, 60_000);
});

describe('a copy path names its copies by the spelling of the path', () => {
	it('C1: an unnamed container segment references the copy back to its source name', async () => {
		const raw = await evaluateClean({ extras: '', rules: S3_RULES }, '', {
			bindings: "edits: { outer: { 'body:/(list)/(fn)': ($) => alias(copy('fn'), $.method) } }"
		});
		expect(raw.rules.outer).toMatchObject({
			type: 'SEQ',
			members: [{ type: 'STRING', value: 'impl' }, { type: 'FIELD', name: 'body', content: { type: 'ALIAS', named: true, value: 'list', content: { type: 'SYMBOL', name: '_list_outer' } } }]
		});
	}, 60_000);

	it('C2: a part copy names the arm by its path and is referenced bare', async () => {
		const raw = await evaluateClean({ extras: '', rules: "owner: ($) => $._decl, _decl: ($) => choice(seq('a', $.word), seq('b', $.word))" }, '', {
			bindings: "rules: { owner: ($) => seq('(', copy('_decl', '1'), ')') }"
		});
		expect(raw.rules._decl_1_owner).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: 'b' }, { type: 'SYMBOL', name: 'word' }] });
		expect(raw.rules.owner).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, { type: 'SYMBOL', name: '_decl_1_owner' }, { type: 'STRING', value: ')' }] });
	}, 60_000);

	it('C3: a copy whose name the grammar already has is a rule-name-taken diagnostic of the layer', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `${S3_RULES}, _stmt_outer: ($) => $.word` }, '', {
			bindings: "edits: { outer: { 'body:/(list as outer_list)/(fn)': ($) => alias(copy('fn'), $.method) } }"
		});
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'rule-name-taken', ownerKind: 'outer' }));
	}, 60_000);

	it('C3b: a segment followed by more segments enters an alias that shows its kind, copying the aliased rule under the segment\'s name, and a second path through it reaches that copy', async () => {
		const raw = await evaluateClean({ extras: '', rules: S3_RULES.replace("field('body', $.list)", "field('body', alias($.list, $.block_list))") }, '', {
			bindings: "edits: { outer: { 'body:/(block_list as outer_list)/(fn)': ($) => alias(copy('fn'), $.method), 'body:/(block_list as outer_list)/(konst)': ($) => alias(copy('konst'), $.assoc) } }"
		});
		expect(raw.rules.outer).toMatchObject({
			type: 'SEQ',
			members: [{ type: 'STRING', value: 'impl' }, { type: 'FIELD', name: 'body', content: { type: 'ALIAS', named: true, value: 'outer_list', content: { type: 'SYMBOL', name: '_list_outer' } } }]
		});
		expect(raw.rules._stmt_outer).toMatchObject({ type: 'CHOICE', members: [{ type: 'ALIAS', named: true, value: 'method' }, { type: 'ALIAS', named: true, value: 'assoc' }] });
	}, 60_000);

	it('C4: an alias on a symbol inside a copied context relabels the reference and mints no copy of the symbol', async () => {
		const raw = await evaluateClean({ extras: '', rules: S3_RULES }, '', {
			bindings: "edits: { outer: { 'body:/(list as outer_list)/(fn)': alias('method') } }"
		});
		expect(raw.rules._stmt_outer).toMatchObject({
			type: 'CHOICE',
			members: [{ type: 'ALIAS', named: true, value: 'method', content: { type: 'SYMBOL', name: 'fn' } }, { type: 'SYMBOL', name: 'konst' }]
		});
		expect(raw.rules).not.toHaveProperty('_fn_outer');
	}, 60_000);

	it('C5: a literal split names the copy of a member whose name field is replaced in the copy', async () => {
		const raw = await evaluateClean(
			{ extras: '', rules: "cls: ($) => seq('{', repeat(choice($.meth, $.field_def)), '}'), meth: ($) => seq(field('name', $.prop), '(', ')'), field_def: ($) => seq('let', $.prop), prop: () => /[a-z]+/" },
			'',
			{
				bindings: "edits: { cls: { '(meth)': ($, member) => choice(member, alias(replace(copy('meth'), 'name:', alias('constructor', $.prop)), $.ctor)) } }"
			}
		);
		expect(raw.rules._meth_cls).toMatchObject({
			type: 'SEQ',
			members: [
				{ type: 'FIELD', name: 'name', content: { type: 'ALIAS', named: true, value: 'prop', content: { type: 'STRING', value: 'constructor' } } },
				{ type: 'STRING', value: '(' },
				{ type: 'STRING', value: ')' }
			]
		});
		expect(raw.rules.cls).toMatchObject({
			type: 'SEQ',
			members: [
				{ type: 'STRING', value: '{' },
				{ type: 'FIELD', name: 'elements', annotations: { fieldSource: 'enriched' }, content: { type: 'REPEAT', content: { type: 'CHOICE' } } },
				{ type: 'STRING', value: '}' }
			]
		});
		const arms = JSON.stringify((raw.rules.cls as { members: { content: { content: unknown } }[] }).members[1]!.content.content);
		expect(arms).toContain('"name":"meth"');
		expect(arms).toContain('"value":"ctor"');
		expect(arms).toContain('"name":"_meth_cls"');
		expect(arms).toContain('"name":"field_def"');
	}, 60_000);

	it('C5 refusal: a repeated single kind that an edit turns into a choice is a layer-not-enrich-fixpoint naming the field it would add', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '', rules: "cls: ($) => seq('{', repeat($.meth), '}'), meth: ($) => seq('(', ')'), prop: () => /[a-z]+/" },
			'',
			{ bindings: "edits: { cls: { '(meth)': ($, member) => choice(member, $.prop) } }" }
		);
		expect(raw.layerDiagnostics).toContainEqual(
			expect.objectContaining({
				code: 'layer-not-enrich-fixpoint',
				details: expect.objectContaining({ rules: ['cls'], addedFields: [{ rule: 'cls', field: 'elements' }] }),
				proposal: expect.stringContaining("field('elements', \u2026)")
			})
		);
	}, 60_000);
});

describe('the source keeps its labels after a copy is named', () => {
	it('keeps the source labels and inherits the copy label under the name the copy is shown as, without projection', async () => {
		const base = await evaluateClean({ extras: '', rules: S1_RULES }, S1_OPTIONS, { bindings: '' });
		const raw = await evaluateClean({ extras: '', rules: S1_RULES }, S1_OPTIONS, {
			bindings: "edits: { owner: { '(body)': ($) => alias(copy('body'), $.context_body) } }"
		});
		const options = raw.options as Record<string, unknown>;
		expect(options._labels).toEqual({ 'body/"{"/after': 'body/before', 'context_body/"{"/after': 'body/before' });
		expect(options.body).toEqual((base.options as Record<string, unknown>).body);
	}, 60_000);
});

const SITED_RULES = "owner: ($) => choice($.body, $.other), other: ($) => seq('<', $.item, '>'), body: ($) => seq('{', repeat($.item), '}'), item: () => /x/";
const SITED_OPTIONS = `options: { body: { 'items:/(item)/after': preference('space') }, other: { '(item)/before': preference('space') } }`;

describe('an alias inside a copy renames option paths only where the copy is shown', () => {
	it('scopes the alias to the shown copy and the copy display to its owner, and leaves the source and other owners as they were', async () => {
		const base = await evaluateClean({ extras: '', rules: SITED_RULES }, SITED_OPTIONS, { bindings: '' });
		const raw = await evaluateClean({ extras: '', rules: SITED_RULES }, SITED_OPTIONS, {
			bindings: "edits: { owner: { '(body as context_body)/(item)': alias('entry') } }"
		});
		const before = base.options as Record<string, unknown>;
		const options = raw.options as Record<string, unknown>;
		expect(options.body).toEqual(before.body);
		expect(options.other).toEqual(before.other);
		expect(Object.keys(options.context_body as object)).toEqual(['items:/(entry)/after']);
		expect(raw.bindingEffects).toEqual([
			{ kind: 'alias', from: 'item', to: 'entry', scope: 'context_body' },
			{ kind: 'alias', from: 'body', to: 'context_body', scope: 'owner' }
		]);
	}, 60_000);
});

const refsOf = (rule: unknown): ReadonlySet<string> => {
	const refs = new Set<string>();
	collectSymbolRefs(rule, refs);
	return refs;
};

const reachedFrom = (rules: Readonly<Record<string, unknown>>, start: string): ReadonlySet<string> => {
	const reached = new Set<string>();
	const queue = [start];
	while (queue.length > 0) {
		const name = queue.pop()!;
		if (reached.has(name) || rules[name] === undefined) continue;
		reached.add(name);
		queue.push(...refsOf(rules[name]));
	}
	return reached;
};

describe('a copy path through a group lift that a hidden rule holds', () => {
	const LIFTED = {
		extras: '$.outer, $.other',
		rules:
			"outer: ($) => seq('impl', field('body', $._suite)), other: ($) => seq('def', field('body', $._suite)), _suite: ($) => alias($._inline, $.blk), _inline: ($) => seq(':', $._stmts), _stmts: ($) => seq($._item, repeat(seq(';', $._item)), optional(';'), '.'), _item: ($) => choice($.pair, $.word), pair: ($) => seq($.word, '=', $.word)"
	};
	const showsFrom = (rules: Readonly<Record<string, unknown>>, start: string, display: string): boolean =>
		[...reachedFrom(rules, start)].some((name) => JSON.stringify(rules[name]).includes(`"named":true,"value":"${display}"`));

	it('edits a copy of the lift for each entry the context makes, and leaves the shared lift and its holder as they were', async () => {
		const plain = await evaluateClean(LIFTED, '', { bindings: 'edits: {}' });
		const raw = await evaluateClean(LIFTED, '', {
			bindings: "edits: { outer: { 'body:/(blk as outer_blk)/(pair)': alias('w'), 'body:/(blk as outer_blk)/(word)': alias('v') } }"
		});
		expect([showsFrom(raw.rules, 'outer', 'w'), showsFrom(raw.rules, 'outer', 'v')]).toEqual([true, true]);
		expect([showsFrom(raw.rules, 'other', 'w'), showsFrom(raw.rules, 'other', 'v')]).toEqual([false, false]);
		expect(withoutIds({ _stmts: raw.rules._stmts, items: raw.rules.items })).toEqual(withoutIds({ _stmts: plain.rules._stmts, items: plain.rules.items }));
	}, 60_000);
});

describe('a layer patch through a group lift that a context copy shares', () => {
	const SHARED = {
		extras: '$.outer, $.other',
		rules:
			"outer: ($) => seq('impl', field('body', $._suite)), other: ($) => seq('def', field('body', $._suite)), _suite: ($) => alias($._inline, $.blk), _inline: ($) => seq(':', $._stmts), _stmts: ($) => seq($._item, repeat(seq(';', $._item)), optional(';'), '.', $.tail), tail: ($) => '!', _item: ($) => choice($.pair, $.word), pair: ($) => seq($.word, '=', $.word)"
	};

	it('gives the patched holder the edited lift, and the copy the lift as it was under a name of its own', async () => {
		const plain = await evaluateClean(SHARED, '', { bindings: 'edits: {}' });
		const raw = await evaluateClean(SHARED, '', {
			bindings: "edits: { outer: { 'body:/(blk as outer_blk)/(tail)': alias('t') }, _stmts: { '0/0': field('head') } }"
		});
		const [kept] = [...refsOf(raw.rules._stmts_outer)].filter((name) => name !== 'tail');
		expect(kept).not.toBe('items');
		expect(withoutIds(raw.rules[kept!])).toEqual(withoutIds(plain.rules.items));
		expect(JSON.stringify(raw.rules.items)).toContain('"name":"head"');
		expect([reachedFrom(raw.rules, 'outer').has('items'), reachedFrom(raw.rules, 'other').has('items')]).toEqual([false, true]);
	}, 60_000);
});

const MINT_RULES =
	"source: ($) => repeat($.holder), holder: ($) => seq('do', $._head), _head: ($) => choice(seq(field('kind', 'let'), field('left', choice($.a, $.word))), seq(field('kind', 'var'), field('left', $.word), ';')), a: () => 'a'";
const OWNER_RULES = "source: ($) => repeat(choice($.owner, $.holder)), holder: ($) => seq('do', $.word), owner: ($) => seq('let', field('left', choice(seq('&', $.word), $.a))), a: () => 'a'";

const armLabelsOf = (rule: unknown): unknown[] => (rule as { members: { annotations?: { variant?: string; variantOf?: string } }[] }).members.map(({ annotations }) => annotations?.variantOf);

describe('a copy carries its authored labels and labels the rest at its own site', () => {
	it('labels the arms of a part copy of a mint the model drops by the copy, so the model holds what they name', async () => {
		const raw = await evaluateClean({ extras: '', rules: MINT_RULES }, '', {
			bindings: "rules: { holder: ($) => seq('do', field('binding', $.binding)), binding: ($) => field('name', copy.base('head_arm1', '1/0')) }"
		});
		expect(raw.rules).not.toHaveProperty('head_arm1');
		expect(armLabelsOf(raw.rules._head_arm1_1_0_binding)).toEqual(['_head_arm1_1_0_binding', '_head_arm1_1_0_binding']);
		const { nodeMap } = assemblePredicted(raw);
		expect(() => hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline), grammar: 'demo' })).not.toThrow();
	}, 60_000);

	it('keeps an authored label as its source wrote it', async () => {
		const raw = await evaluateClean({ extras: '', rules: OWNER_RULES }, '', {
			bindings: "edits: { owner: { 'left:/0': variant('ref') } }, rules: { holder: ($) => seq('do', field('binding', $.binding)), binding: ($) => field('name', copy('owner', '1/0')) }"
		});
		const [authored] = (raw.rules._owner_1_0_binding as { members: { annotations?: unknown }[] }).members;
		expect(authored?.annotations).toEqual({ variant: 'ref', variantOf: 'owner' });
	}, 60_000);
});

describe('a copy shown as the display its source is shown as', () => {
	const SHOWN_LIST = {
		extras: '',
		rules: "x: ($) => seq('(', alias($._x_elements, $.x_elements), ')'), y: ($) => seq('[', alias($._x_elements, $.x_elements), ']'), _x_elements: ($) => seq($.item, repeat(seq('+', $.item))), item: () => /[0-9]+/"
	};

	it('joins the family of the hidden list it copies, keeps that display and is enrich\'s fixpoint', async () => {
		const raw = await evaluateTempGrammar(SHOWN_LIST, '', { bindings: "edits: { y: { '1': ($) => alias(copy('_x_elements'), $.x_elements) } }" });
		expect((raw.layerDiagnostics ?? []).map((diagnostic) => diagnostic.code)).toEqual([]);
		expect(JSON.stringify(raw.rules.y)).toContain('"name":"_x_elements_y"');
		expect(JSON.stringify(raw.rules.y)).toContain('"value":"x_elements"');
		expect(JSON.stringify(raw.rules.x)).toContain('"value":"x_elements"');
	}, 60_000);
});
