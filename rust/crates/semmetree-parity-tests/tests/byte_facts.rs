//! What the writer asks of a source's bytes (`byte_facts`) is the same
//! whether a read finds it as it writes its records or a walk of the tree
//! does, and is what a look at every token of the tree says.
#![cfg(feature = "arena")]

use std::collections::BTreeSet;

use semmetree_core::arena::{ArenaRead as _, HydrateNode, RecordGrammar};
use semmetree_core::byte_facts::ByteFacts;
use semmetree_core::engine::{claim_tree_id, Backing as _, Engine};
use semmetree_core::layout_kinds::LayoutKinds;
use semmetree_core::line_endings::BreakSpelling;
use semmetree_core::nodes::Kid;
use semmetree_core::options::{KindFlags, ResolvedOptions};
use semmetree_core::read::{descendant_count, goto};
use semmetree_core::render::WhitespaceTable;
use semmetree_core::tree_sitter;
use semmetree_core::types::{narrow, NodeIndex, Span};
use semmetree_parity_tests::{every_grammar_read, read_fixtures};

/// A token of a parsed source and what its text says of the breaks in it.
struct Token {
    span: Span,
    /// The breaks that end it are layout.
    ends_in_layout: bool,
    /// It is itself layout, as a go statement's line break is.
    line_break: bool,
    /// The next node starts where it ends, after the break it ends in, and
    /// its text goes on there.
    goes_on: bool,
}

/// No node starts where the last token of `found` ends.
fn goes_on_no_more(found: &mut [Token]) {
    if let Some(last) = found.last_mut() {
        last.goes_on = false;
    }
}

/// Each token of the source, found by meeting every node of the tree: a node
/// with none under it, an extra, whole, an `ERROR` with no node in it, and
/// the text between two nodes, but in an `ERROR`, that no node covers.
fn tokens(cursor: &mut tree_sitter::TreeCursor<'_>, source: &str, table: &WhitespaceTable, options: &ResolvedOptions, found: &mut Vec<Token>) {
    let kid = Kid::at(cursor);
    if let Some(last) = found.last_mut() {
        last.goes_on &= last.span.end == kid.start;
    }
    if kid.count == 1 || (kid.extra && !kid.error()) {
        let ends_line = source[kid.span().range()].ends_with('\n');
        let spaced = |kind| table.leaf_edges_of(kind).is_some_and(|(before, after)| before.and(after).has(LayoutKinds::SPACE));
        let line_break = ends_line && (spaced(kid.grammar) || spaced(kid.display));
        let ends_in_layout = !kid.error() && (kid.extra || options.kind_has(kid.grammar, KindFlags::LAYOUT_BREAKS));
        found.push(Token { span: kid.span(), ends_in_layout, line_break, goes_on: ends_line && !kid.extra && !line_break });
        return;
    }
    let mut at = kid.start;
    let uncovered = |from: u32, to: u32, found: &mut Vec<Token>| {
        let text = &source[Span { start: from, end: to }.range()];
        let start = from + narrow(text.len() - text.trim_ascii_start().len());
        if !kid.error() && !text.trim_ascii().is_empty() {
            goes_on_no_more(found);
            found.push(Token { span: Span { start, end: start + narrow(text.trim_ascii().len()) }, ends_in_layout: false, line_break: false, goes_on: false });
        }
    };
    cursor.goto_first_child();
    loop {
        let under = Kid::at(cursor);
        uncovered(at, under.start, found);
        tokens(cursor, source, table, options, found);
        at = under.end;
        if !cursor.goto_next_sibling() {
            break;
        }
    }
    uncovered(at, kid.end, found);
    cursor.goto_parent();
}

/// The lines of `source` that begin inside a token, the breaks that are
/// bytes of one, each by its last byte's offset, and how the others are
/// spelled, each line break looked for in each token.
fn of_every_token(tree: &tree_sitter::Tree, source: &str, table: &WhitespaceTable, options: &ResolvedOptions) -> (BTreeSet<u32>, BTreeSet<u32>, BreakSpelling) {
    let mut found = Vec::new();
    tokens(&mut tree.walk(), source, table, options, &mut found);
    goes_on_no_more(&mut found);
    let bytes = source.as_bytes();
    let ends_break = |text: &[u8], at: usize| text[at] == b'\n' || (text[at] == b'\r' && text.get(at + 1) != Some(&b'\n'));
    let (mut lines, mut breaks) = (BTreeSet::new(), BTreeSet::new());
    for token in found.iter().filter(|token| !token.line_break) {
        let text = &bytes[token.span.range()];
        let own = if token.ends_in_layout { source[token.span.range()].trim_end_matches(['\r', '\n']).len() } else { text.len() };
        for at in (0..text.len()).filter(|&at| ends_break(text, at)) {
            let offset = token.span.start + narrow(at);
            if at < own {
                breaks.insert(offset);
            }
            if text[at] == b'\n' && (at + 1 < text.len() || token.goes_on) {
                lines.insert(offset + 1);
            }
        }
    }
    let outside = (0..bytes.len()).filter(|&at| ends_break(bytes, at) && !breaks.contains(&narrow(at))).map(|at| match (bytes[at], at > 0 && bytes[at - 1] == b'\r') {
        (b'\n', false) => "\n",
        (b'\n', true) => "\r\n",
        _ => "\r",
    });
    let spelling = match outside.collect::<BTreeSet<_>>().into_iter().collect::<Vec<_>>()[..] {
        [] | ["\n"] => BreakSpelling::Lf,
        ["\r\n"] => BreakSpelling::Crlf,
        _ => BreakSpelling::Other,
    };
    (lines, breaks, spelling)
}

/// Whether the last node with bytes of the `ERROR` `cursor` stands on, at
/// some level, is of a kind whose text ends only at a line break, with none
/// there.
fn owes_break(cursor: &tree_sitter::TreeCursor<'_>, source: &str, options: &ResolvedOptions) -> bool {
    let mut node = cursor.node();
    if source[..Span::of(&node).range().end].ends_with('\n') {
        return false;
    }
    while !options.kind_has(semmetree_core::read::grammar_id(&node), KindFlags::LINE_TERMINATED) {
        let Some(last) = (0..node.child_count()).rev().filter_map(|at| node.child(at)).find(|child| !Span::of(child).range().is_empty()) else { return false };
        node = last;
    }
    true
}

/// Sources of `name` that hold tokens over several lines, beside each other
/// and beside layout: strings of more than one node, comments that a node
/// holds and that none does.
fn over_several_lines(name: &str) -> &'static [&'static str] {
    match name {
        "csharp" => &["#define A\nclass C {\n  string s = @\"a\n b\n\";\n  void M() { while (true) break /* a\n  b */; }\n  /* a\n  b */\n}\n"],
        "go" => &["package p\n\nvar x = `a\n b\n`\n\n/* a\nb */\nfunc f() {\n\ta(/* c\n d */)\nl:\n\tb()\n}\n"],
        "java" => &["class C {\n  String s = \"\"\"\n    a\n  \\t b\n    \"\"\" + \"\"\"\n\"\"\";\n  /** a\n   * b */\n  int a;\n}\n"],
        "python" => &["x = f\"\"\"a\n{b}\n\"\"\"\ny = \\\n1\nz = '''\n  a\\\n b\n'''\n"],
        "rust" => &["/** a\n b */\nfn f() {\n    g(\"a\\\n  b\n c\", r#\"a\n b\"#, '\n' /* c\nd */);\n}\n"],
        "typescript" => &["/* a\n  b */\nconst t = `a\n${b}\n  c`;\nlet x: unique /* a\n b */ symbol;\nconst s = 'a\\\n b';\n"],
        _ => &[],
    }
}

/// `source` as it stands, with `\r\n` line ends, and with each line a level
/// deeper, each whole and broken off at two thirds, where its tokens lie in
/// an `ERROR`.
fn spellings(source: &str) -> Vec<String> {
    let whole = [source.to_owned(), source.replace('\n', "\r\n"), source.replace('\n', "\n\t")];
    let broken_off = whole.iter().map(|text| text[..text.floor_char_boundary(text.len() * 2 / 3)].to_owned());
    broken_off.chain(whole.clone()).collect()
}

/// The facts of `source`'s bytes, as its tree finds them and as a read of it
/// into records does.
fn found_by_both<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, source: &str) -> ByteFacts {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let tree = engine.parse(source, claim_tree_id().expect("an id")).expect("a parse");
    let parsed = engine.parse_records::<N>(source).expect("a read");
    let built = engine.built();
    assert_eq!(built.byte_facts(parsed.source), tree.byte_facts(), "{name} {source:?}: the records' and the tree's");
    tree.byte_facts().clone()
}

#[test]
fn the_facts_of_a_source_s_bytes_are_those_a_look_at_every_token_finds_in_both_storages() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> [usize; 4] {
        let mut seen = [0; 4];
        let sources = read_fixtures(name).into_iter().chain(over_several_lines(name).iter().map(|&source| source.to_owned()));
        for source in sources.flat_map(|source| spellings(&source)) {
            let facts = found_by_both::<G, N>(name, grammar, options, &source);
            let tree = semmetree_parity_tests::parsed(grammar, options(), &source);
            let (lines, breaks, spelling) = of_every_token(tree.tree(), &source, G::WHITESPACE, &options());
            assert_eq!(facts.spelling(), spelling, "{name} {source:?}");
            let (mut cursor, mut owing, mut errors_to) = (tree.tree().walk(), BTreeSet::new(), 0);
            for index in (0..descendant_count(&tree.tree().root_node())).map(NodeIndex::new) {
                goto(&mut cursor, index);
                let span = Kid::at(&cursor).span();
                assert!(facts.lines(span).iter().eq(lines.range(span.start.min(span.end)..span.end).filter(|&&line| line > span.start)), "{name} {source:?}: the lines at {span:?}: {:?}, not {lines:?}", facts.lines(span));
                assert!(facts.breaks(span).iter().eq(breaks.range(span.start.min(span.end)..span.end)), "{name} {source:?}: the breaks at {span:?}: {:?}, not {breaks:?}", facts.breaks(span));
                let outermost = Kid::at(&cursor).error() && index.0 >= errors_to;
                if outermost {
                    errors_to = index.0 + Kid::at(&cursor).count;
                }
                let owes = outermost && owes_break(&cursor, &source, &options());
                assert!(!owes || facts.owes_break(span), "{name} {source:?}: the ERROR at {span:?} owes the line break after it");
                owing.extend(owes.then_some(span.end));
                seen[0] += 1;
                seen[1] += usize::from(!facts.lines(span).is_empty());
                seen[2] += usize::from(!facts.breaks(span).is_empty());
            }
            let owed = (0..=narrow(source.len())).filter(|&end| facts.owes_break(Span { start: 0, end }));
            assert!(owed.eq(owing.iter().copied()), "{name} {source:?}: the ERRORs that owe a line break end at {owing:?}");
            seen[3] += owing.len();
        }
        seen
    }
    let mut owed = 0;
    for (name, [nodes, lines, breaks, owing]) in every_grammar_read!(check) {
        eprintln!("{name}: {nodes} nodes, {lines} over a line inside a token, {breaks} over a break inside one, {owing} ERRORs that owe a line break");
        owed += owing;
        assert_eq!(lines > 0 && breaks > 0, !over_several_lines(name).is_empty(), "{name}: whether some source holds a token over several lines");
    }
    assert!(owed > 0, "some ERROR ends in a line comment");
}

/// The lines of `source` that begin inside a token, as both storages answer.
fn lines_inside_tokens<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Vec<&str> {
    let lines = found_by_both::<G, N>("a source", grammar, options, source).lines(Span::whole(source));
    lines.iter().map(|&at| source[at as usize..].lines().next().unwrap_or_default()).collect()
}

#[test]
fn a_line_after_a_token_s_line_break_starts_inside_a_token_only_where_text_goes_on() {
    let java = |source| lines_inside_tokens::<_, semmetree_java::render::AnyNode>(semmetree_java::JavaGrammar, semmetree_java::render::options::defaults, source);
    assert_eq!(java("class C {\nString s = \"\"\"\na\n  b\n\"\"\";\n}\n"), ["a", "  b", "\"\"\";"], "a text block's lines, its closing quotes' too");
    assert_eq!(java("class C {\nString s = \"\"\"\n\\t a\n\"\"\";\n}\n"), ["\\t a", "\"\"\";"], "a text block that starts with an escape");
    assert_eq!(java("class C {\nString s = \"\"\"\n\"\"\";\n}\n"), ["\"\"\";"], "an empty text block");
    assert_eq!(java("class C {\n// c\nint a;\n}\n"), [""; 0], "a comment");
    let go = |source| lines_inside_tokens::<_, semmetree_go::render::AnyNode>(semmetree_go::GoGrammar, semmetree_go::render::options::defaults, source);
    assert_eq!(go("package p\n\nconst (\na = 1\nb = 2\n)\n\nfunc f() {\na()\nl:\nb()\n}\n"), [""; 0], "what a statement's line break ends");
    assert_eq!(go("package p\n\nvar x = `a\n b\n`\n"), [" b", "`"], "a raw string");
    let csharp = |source| lines_inside_tokens::<_, semmetree_csharp::render::AnyNode>(semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, source);
    assert_eq!(csharp("#define A\n#undef B\n#if A\n#endif\nclass C { string s = @\"a\n b\n\"; }\n"), [" b", "\"; }"], "directives, and a verbatim string");
    assert_eq!(csharp("class C { void M() { while (true) break /* a\n  b */; } }\n"), ["  b */; } }"], "a comment between two tokens the grammar fixes");
    let rust = |source| lines_inside_tokens::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, source);
    assert_eq!(rust("mod m {\n/// c\nfn f() {}\n//! d\n/** e\nf */\nfn g() { h(\"a\\\nb\"); }\n}\n"), ["f */", "b\"); }"], "comments, and a string's escaped line break");
    assert_eq!(rust("fn f() { let c = '\n'; }\n"), ["'; }"], "a character");
    assert_eq!(rust("fn f() { a(; /* b\nc */ d(\"e\nf\");\n"), ["c */ d(\"e", "f\");"], "the tokens an error holds, and nothing between them");
    let python = |source| lines_inside_tokens::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, source);
    assert_eq!(python("x = f\"\"\"a\n{b}\n\"\"\"\ny = \\\n1\n"), ["{b}", "\"\"\""], "an interpolated string, and a continued line");
    assert_eq!(python("x = f\"\"\"a\\\n {b}\"\"\"\n"), [" {b}\"\"\""], "a string piece after an escaped line break, starting with a space");
    assert_eq!(python("f\"\"\"a\r\n{b}\"\"\"\n"), ["{b}\"\"\""], "a piece that ends in `\\r\\n`");
    let typescript = |source| lines_inside_tokens::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, source);
    assert_eq!(typescript("`a\r\n${b}`;\n"), ["${b}`;"], "a template's piece that ends in `\\r\\n`");
}

#[test]
fn a_source_s_breaks_inside_tokens_never_say_how_it_spells_its_lines() {
    let rust = |source| found_by_both::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, source);
    let lf = rust("fn f() {}\nconst S: &str = r\"a\r\nb\";\n");
    assert_eq!((lf.spelling(), lf.is_plain()), (BreakSpelling::Lf, false), "a `\\r\\n` inside a raw string");
    let crlf = rust("fn f() {}\r\nconst S: &str = r\"a\nb\";\r\n");
    assert_eq!(crlf.spelling(), BreakSpelling::Crlf, "a `\\n` inside one");
    assert!(rust("fn f() {}\n// c\nfn g() {}\n").is_plain(), "a comment on a line of its own");
}
