use semmetree_core::tree_sitter;
use semmetree_core::read::{Depth, ReadCtx, ReadError, ReadNode, SideEntry, SideLookup, DEBUG_READ_CHECKS};
use semmetree_core::types::KindId;

fn parse(language: &tree_sitter::Language, source: &str) -> tree_sitter::Tree {
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(language).unwrap();
    parser.parse(source, None).unwrap()
}
use semmetree_core::{SlotValue, Node};
use semmetree_rust::render::{field_ids as field, kind_ids as kind};
use semmetree_typescript::render::kind_ids as ts;

mod no_trivia;

use no_trivia::NoTrivia;

semmetree_core::grammar_nodes!(NoTrivia; NoTrivia, Ident, Params, Block, Function, FunctionWithoutBody, ParamsWithoutTokenList, OneFunction, File, Inserted, Primitive, Type, Typed, Predefined, IsOrNot, TsIdent, TsNumber, Declarator, DeclarationKind, Terminator, Declaration, BlockTerminator, StatementBlock, Decimal, ClosureParam, NamedParam, Closure, Param, List, Owner, Name, ClosureParamOfChoice, NamedParamOfChoice, ClosureOfChoice, TupleP, ClosureParamP, NamedParamP, ClosureP, PyIdent, PyTuple, PyTarget, PyAsPattern);

type Layout = Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>;

::semmetree_core::records_codec! {
    impl ::semmetree_core::arena::RecordCells for Ident {
        fn shape(_: ::semmetree_core::types::KindId) -> ::core::option::Option<::semmetree_core::arena::RecordShape> {
            ::core::option::Option::None
        }
    }
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::IDENTIFIER, text, words = 2)]
struct Ident {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::PARAMETERS, layout = [kind::LPAREN, kind::RPAREN])]
struct Params {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::BLOCK, layout = [kind::LBRACE, kind::RBRACE])]
struct Block {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_statements")]
    #[slot(number = 0, field = field::STATEMENTS)]
    statements: Vec<SlotValue<Function>>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::FUNCTION_ITEM, layout = [kind::FN_KEYWORD])]
struct Function {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_name")]
    #[slot(number = 0, field = field::NAME)]
    name: SlotValue<Ident>,
    #[wire(key = "_parameters")]
    #[slot(number = 1, field = field::PARAMETERS)]
    parameters: SlotValue<Params>,
    #[wire(key = "_body")]
    #[slot(number = 2, field = field::BODY)]
    body: SlotValue<Box<Block>>,
}

/// `Function` with no route for its body: debug routing diagnoses the gap.
#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::FUNCTION_ITEM, layout = [kind::FN_KEYWORD])]
struct FunctionWithoutBody {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_name")]
    #[slot(number = 0, field = field::NAME)]
    name: SlotValue<Ident>,
    #[wire(key = "_parameters")]
    #[slot(number = 1, field = field::PARAMETERS)]
    parameters: SlotValue<Params>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::PARAMETERS)]
struct ParamsWithoutTokenList {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::SOURCE_FILE)]
struct OneFunction {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_statement")]
    #[slot(number = 0, field = field::STATEMENTS)]
    statement: SlotValue<Function>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::SOURCE_FILE)]
struct File {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_statements")]
    #[slot(number = 0, field = field::STATEMENTS)]
    statements: Vec<SlotValue<Function>>,
}

/// A zero-width node read as a text leaf: its span is empty, so it reads as its fixed text.
#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::_AUTOMATIC_SEMICOLON, text = ";")]
struct Inserted {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

fn parse_rust(source: &str) -> tree_sitter::Tree {
    parse(&semmetree_rust::language(), source)
}

/// Read the tree's root into `T`, as tree 7, seating no sides.
fn read<T: ReadNode>(tree: &tree_sitter::Tree, source: &str, depth: Depth) -> Result<T, ReadError> {
    T::read(&mut tree.walk(), &mut ReadCtx::new(source, semmetree_core::types::TreeId(7), T::decided_kind), depth)
}

/// A tree's trivia, every layout owner placed, as a read's side lookup, each
/// entry as a parsed tree gives it: an extra or an `ERROR` as its
/// coordinate, a layout run as `NoTrivia`.
struct Table<'t> {
    tree: &'t tree_sitter::Tree,
    source: &'t str,
    trivia: semmetree_parity_tests::PlacedTrivia,
}

impl<'t> Table<'t> {
    /// The table of a rust `tree`.
    fn of(tree: &'t tree_sitter::Tree, source: &'t str) -> Self {
        Table { tree, source, trivia: semmetree_parity_tests::PlacedTrivia::of(tree, source, semmetree_rust::RustGrammar) }
    }
}

impl SideLookup for Table<'_> {
    fn side(&self, index: semmetree_core::types::NodeIndex, side: semmetree_core::trivia_table::TriviaSide, edge_changed: bool) -> Box<dyn std::any::Any> {
        use semmetree_core::trivia_table::Assigned;
        let ctx = ReadCtx::new(self.source, semmetree_core::types::TreeId(7), |grammar, _| grammar);
        let source = |at: semmetree_core::types::NodeIndex| {
            let node = semmetree_core::engine::node_at_index(self.tree, at)?;
            let coord = ctx.coordinate(&node, at);
            Some(SideEntry::Source { kind: coord.kind?, span: Some(coord.span), entry: semmetree_core::trivia::TriviaEntry::new(SlotValue::Coord(coord)) })
        };
        let mut entries: Vec<SideEntry<NoTrivia>> = self
            .trivia
            .side(index, side)
            .iter()
            .filter_map(|assigned| match *assigned {
                Assigned::Extra(at) | Assigned::Error(at) => source(at),
                Assigned::Member(_) => Some(SideEntry::Layout(semmetree_core::trivia::TriviaEntry::new(SlotValue::Node(NoTrivia)))),
            })
            .collect();
        if edge_changed {
            semmetree_core::trivia::without_edge_runs(&mut entries, side, |entry| matches!(entry, SideEntry::Layout(_)));
        }
        Box::new(entries)
    }
}

/// Read the `nth` node of kind `kind` into `T`, as tree 7, seating its sides from the tree's table.
fn read_seated<T: ReadNode>(source: &str, kind: KindId, nth: usize, depth: Depth) -> Result<T, ReadError> {
    let tree = parse(&semmetree_rust::language(), source);
    let table = Table::of(&tree, source);
    let read = T::read(&mut find(&tree, kind, nth), &mut ReadCtx::new(source, semmetree_core::types::TreeId(7), T::decided_kind).with_sides(&table), depth);
    read
}

/// A cursor on the `nth` node of grammar kind `kind`, in pre-order.
fn find(tree: &tree_sitter::Tree, kind: KindId, nth: usize) -> tree_sitter::TreeCursor<'_> {
    let mut cursor = tree.walk();
    let mut seen = 0;
    for index in (0..semmetree_core::read::descendant_count(&tree.root_node())).map(semmetree_core::types::NodeIndex::new) {
        semmetree_core::read::goto(&mut cursor, index);
        if semmetree_core::read::grammar_id(&cursor.node()) == kind {
            if seen == nth {
                return cursor;
            }
            seen += 1;
        }
    }
    panic!("no node {nth} of kind {kind:?}");
}

/// Read the `nth` node of kind `kind` into `T`, as tree 7, as an owner no parent placed trivia on.
fn read_nth<T: ReadNode>(
    tree: &tree_sitter::Tree,
    source: &str,
    kind: KindId,
    nth: usize,
    depth: Depth,
) -> Result<T, ReadError> {
    T::read(&mut find(tree, kind, nth), &mut ReadCtx::new(source, semmetree_core::types::TreeId(7), T::decided_kind), depth)
}

/// What the read placed on a node beside its own coordinate, which every read
/// node names: `None` when it placed nothing.
fn placed(layout: &Layout) -> Option<semmetree_core::layout::NodeLayout<NoTrivia>> {
    let mut layout = (**layout.as_ref().expect("a read node names itself")).clone();
    assert!(layout.at.take().is_some(), "a read node names itself");
    (layout != semmetree_core::layout::NodeLayout::default()).then_some(layout)
}

fn function(file: &File, i: usize) -> &Function {
    file.statements[i].node().expect("read within the depth")
}

/// The spans of a side's extras and `ERROR`s, which a seated read gives as coordinates; its layout runs are left out.
fn trivia_spans(layout: &Layout, side: &str) -> Vec<(u32, u32)> {
    let trivia = layout.as_ref().and_then(|l| l.trivia.as_ref());
    let entries = match side {
        "leading" => trivia.and_then(|t| t.leading.clone()),
        "trailing" => trivia.and_then(|t| t.trailing.clone()),
        "inner" => trivia.and_then(|t| t.inner.clone()),
        other => panic!("{other} is not a trivia side"),
    };
    entries
        .unwrap_or_default()
        .iter()
        .filter_map(|e| e.value().and_then(SlotValue::coord).map(|c| (c.span.start, c.span.end)))
        .collect()
}

#[test]
fn a_function_reads_into_its_slots_with_its_layout_tokens_skipped() {
    let source = "fn f() {}";
    let file: File = read(&parse_rust(source), source, Depth::All).unwrap();
    let f = function(&file, 0);
    assert_eq!(f.name.node().unwrap().text, "f");
    assert_eq!(f.body.node().unwrap().statements, vec![]);
    assert_eq!((placed(&f.layout), placed(&file.layout)), (None, None));
}

#[test]
fn a_block_doc_comment_reads_whole_with_its_named_marker_skipped_as_layout() {
    for source in ["/** x */\nfn f() {}\n", "/*! x */\n"] {
        let tree = parse_rust(source);
        let comment = read_nth::<semmetree_rust::render::node::BlockCommentNode>(&tree, source, kind::BLOCK_COMMENT, 0, Depth::All);
        assert!(comment.is_ok(), "{source:?}: {comment:?}");
    }
}

#[test]
fn a_child_no_route_takes_is_refused_only_with_debug_checks() {
    let source = "fn f() {}";
    let tree = parse_rust(source);
    let result = read_nth::<FunctionWithoutBody>(&tree, source, kind::FUNCTION_ITEM, 0, Depth::All);
    let mut cursor = tree.walk();
    assert!(cursor.goto_first_child());
    let mut nodes = semmetree_core::read::LentCursor::new(&mut cursor, source.as_bytes());
    let at = nodes.here();
    let routes = FunctionWithoutBody::routes(&mut nodes, &at);
    if DEBUG_READ_CHECKS {
        let refused = result.unwrap_err();
        let ReadError::Unrouted { kind: parent, child, index } = refused else { panic!("{refused:?}") };
        assert_eq!((parent, child), (kind::FUNCTION_ITEM, kind::BLOCK));
        let mut at = tree.walk();
        semmetree_core::read::goto(&mut at, index);
        assert_eq!(semmetree_core::read::grammar_id(&at.node()), kind::BLOCK);
        assert!(routes.is_none());
    } else {
        let value = result.unwrap();
        assert_eq!(value.name.node().unwrap().text, "f");
        assert!(value.parameters.node().is_some());
        let routes = routes.unwrap();
        let body = routes.children.iter().position(|child| child.grammar == kind::BLOCK).unwrap();
        assert!(matches!(routes.routes[body], semmetree_core::read::Route::Layout));
    }
}

#[test]
fn punctuation_without_token_metadata_is_checked_only_in_debug() {
    let source = "fn f() {}";
    let tree = parse_rust(source);
    let result = read_nth::<ParamsWithoutTokenList>(&tree, source, kind::PARAMETERS, 0, Depth::All);
    if DEBUG_READ_CHECKS {
        assert!(matches!(result, Err(ReadError::Unrouted { kind: parent, child, .. }) if parent == kind::PARAMETERS && child == kind::LPAREN));
    } else {
        result.unwrap();
    }
}

#[test]
fn a_missing_required_slot_is_refused_in_both_read_modes() {
    let source = "";
    let result = read_nth::<OneFunction>(&parse_rust(source), source, kind::SOURCE_FILE, 0, Depth::All);
    assert!(matches!(result, Err(ReadError::Missing { kind: parent, slot: "statement", .. }) if parent == kind::SOURCE_FILE));
}

#[test]
fn an_overfull_slot_is_refused_in_both_read_modes() {
    let source = "fn f() {} fn g() {}";
    let result = read_nth::<OneFunction>(&parse_rust(source), source, kind::SOURCE_FILE, 0, Depth::All);
    assert!(matches!(result, Err(ReadError::Overfull { kind: parent, slot: "statement", .. }) if parent == kind::SOURCE_FILE));
}

#[test]
fn a_required_slot_with_one_child_reads_in_both_modes() {
    let source = "fn f() {}";
    let value = read_nth::<OneFunction>(&parse_rust(source), source, kind::SOURCE_FILE, 0, Depth::All).unwrap();
    assert_eq!(value.statement.node().unwrap().name.node().unwrap().text, "f");
}

#[test]
fn past_the_depth_a_child_with_structure_is_its_coordinate() {
    let source = "fn f() { fn g() {} }";
    let tree = parse_rust(source);
    let shallow: File = read(&tree, source, Depth::ONE).unwrap();
    let coord = shallow.statements[0].coord().expect("a coordinate at depth one");
    assert_eq!((coord.span.start, coord.span.end, coord.kind), (0, 20, Some(kind::FUNCTION_ITEM)));
    assert_eq!(coord.tree, semmetree_core::types::TreeId(7));
    let two: File = read(&tree, source, Depth::Levels(std::num::NonZeroU32::new(2).unwrap())).unwrap();
    let f = function(&two, 0);
    assert_eq!(f.name.node().unwrap().text, "f", "a leaf is inline");
    assert!(f.body.coord().is_some(), "a block holding a function is past the depth");
}

#[test]
fn a_read_with_no_side_lookup_seats_nothing() {
    let source = "// a\nfn f() {} // b\n";
    let file: File = read(&parse_rust(source), source, Depth::All).unwrap();
    assert_eq!((placed(&function(&file, 0).layout), placed(&file.layout)), (None, None));
}

#[test]
fn a_seated_read_gives_each_node_the_sides_its_tree_assigns_it() {
    // rust's line_comment ends before its newline: `// a` is 0..4, `// b` is 15..19
    let source = "// a\nfn f() {} // b\n";
    let file: File = read_seated(source, kind::SOURCE_FILE, 0, Depth::All).unwrap();
    let f = function(&file, 0);
    assert_eq!(trivia_spans(&f.layout, "leading"), vec![(0, 4)]);
    assert_eq!(trivia_spans(&f.layout, "trailing"), vec![(15, 19)]);
}

#[test]
fn a_seated_read_gives_a_comment_in_an_empty_block_to_the_blocks_inner_side() {
    let source = "fn f() { /* c */ }";
    let file: File = read_seated(source, kind::SOURCE_FILE, 0, Depth::All).unwrap();
    let block = function(&file, 0).body.node().unwrap();
    assert_eq!(trivia_spans(&block.layout, "inner"), vec![(9, 16)]);
}

#[test]
fn a_seated_read_gives_a_file_of_comments_to_its_inner_side() {
    let source = "// only\n";
    let file: File = read_seated(source, kind::SOURCE_FILE, 0, Depth::All).unwrap();
    assert_eq!(file.statements, vec![]);
    assert_eq!(trivia_spans(&file.layout, "inner"), vec![(0, 7)]);
}

#[test]
fn an_error_inside_a_node_is_trivia() {
    let source = "fn f() { @ }";
    let file: File = read_seated(source, kind::SOURCE_FILE, 0, Depth::All).unwrap();
    let block = function(&file, 0).body.node().unwrap();
    let inner = block.layout.as_ref().unwrap().trivia.as_ref().unwrap().inner.as_ref().unwrap();
    assert_eq!(inner[0].value().and_then(SlotValue::coord).unwrap().kind, Some(kind::ERROR));
}

#[test]
fn a_missing_token_routes_as_its_kind() {
    // the parser closes the parameters with a zero-width MISSING `)`, one of their layout tokens
    let source = "fn f( {}";
    let tree = parse_rust(source);
    assert!(find(&tree, kind::RPAREN, 0).node().is_missing());
    let file: File = read(&tree, source, Depth::All).unwrap();
    assert_eq!(placed(&function(&file, 0).parameters.node().unwrap().layout), None);
}

#[test]
fn a_text_leaf_that_spans_nothing_reads_as_its_fixed_text() {
    let source = "let x = 1\n";
    let tree = parse(&semmetree_typescript::language(), source);
    let inserted: Inserted = read_nth(&tree, source, ts::_AUTOMATIC_SEMICOLON, 0, Depth::ONE).unwrap();
    assert_eq!(inserted.text, ";");
}

use semmetree_python::render::kind_ids as py;
use semmetree_typescript::render::field_ids as ts_field;

#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(kind = kind::_PRIMITIVE_TYPE, spelled)]
enum Primitive {
    #[kind(kind::U8_KEYWORD)]
    U8,
    #[kind(kind::BOOL_KEYWORD)]
    Bool,
}

impl semmetree_core::view::KindOf for Primitive {
    fn kind_in(&self, kinds: &[KindId]) -> bool {
        match self {
            Primitive::U8 => kinds.contains(&kind::U8_KEYWORD),
            Primitive::Bool => kinds.contains(&kind::BOOL_KEYWORD),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(choice)]
enum Type {
    #[kind(kind::NEVER_TYPE)]
    Never,
    #[kind(kind::_PRIMITIVE_TYPE, kind::U8_KEYWORD, kind::BOOL_KEYWORD)]
    Primitive(Primitive),
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::FUNCTION_ITEM, layout = [kind::FN_KEYWORD, kind::DASH_GT])]
struct Typed {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_name")]
    #[slot(number = 0, field = field::NAME)]
    name: SlotValue<Ident>,
    #[wire(key = "_parameters")]
    #[slot(number = 1, field = field::PARAMETERS)]
    parameters: SlotValue<Params>,
    #[wire(key = "_return_type")]
    #[slot(number = 2, field = field::RETURN_TYPE)]
    return_type: Option<SlotValue<Type>>,
    #[wire(key = "_body")]
    #[slot(number = 3, field = field::BODY)]
    body: SlotValue<Box<Block>>,
}

fn typed_function(source: &str) -> Result<Typed, ReadError> {
    read_nth(&parse_rust(source), source, kind::FUNCTION_ITEM, 0, Depth::All)
}

#[test]
fn a_unit_variant_stores_its_kind_and_an_enum_kind_reads_the_member_its_token_is() {
    assert_eq!(typed_function("fn f() -> ! {}").unwrap().return_type, Some(SlotValue::Node(Type::Never)));
    assert_eq!(typed_function("fn f() -> u8 {}").unwrap().return_type, Some(SlotValue::Node(Type::Primitive(Primitive::U8))));
    assert_eq!(typed_function("fn f() -> bool {}").unwrap().return_type, Some(SlotValue::Node(Type::Primitive(Primitive::Bool))));
}

#[test]
fn an_enum_kind_whose_token_is_none_of_its_members_is_refused() {
    let err = typed_function("fn f() -> u16 {}").unwrap_err();
    assert!(matches!(err, ReadError::Unspelled { kind: refused, .. } if refused == kind::_PRIMITIVE_TYPE), "{err:?}");
}

#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(kind = ts::PREDEFINED_TYPE, spelled)]
enum Predefined {
    #[kind(ts::SYMBOL_KEYWORD)]
    Symbol,
    #[kind(ts::UNIQUE)]
    UniqueSymbol,
}

impl semmetree_core::view::KindOf for Predefined {
    fn kind_in(&self, kinds: &[KindId]) -> bool {
        match self {
            Predefined::Symbol => kinds.contains(&ts::SYMBOL_KEYWORD),
            Predefined::UniqueSymbol => kinds.contains(&ts::UNIQUE),
        }
    }
}

#[test]
fn a_member_spelled_by_two_tokens_reads_as_the_id_both_display() {
    for (source, member) in [("declare const x: unique symbol;", Predefined::UniqueSymbol), ("declare const x: symbol;", Predefined::Symbol)] {
        let tree = parse(&semmetree_typescript::language(), source);
        assert_eq!(read_nth::<Predefined>(&tree, source, ts::PREDEFINED_TYPE, 0, Depth::All).unwrap(), member, "{source}");
    }
}

#[test]
fn a_spelled_member_reports_as_its_unit_the_id_its_read_stores() {
    for (source, stored) in [("declare const x: unique symbol;", ts::UNIQUE), ("declare const x: symbol;", ts::SYMBOL_KEYWORD)] {
        let tree = parse(&semmetree_typescript::language(), source);
        let mut cursor = find(&tree, ts::PREDEFINED_TYPE, 0);
        let at = semmetree_core::read::index_of(&cursor);
        let mut nodes = semmetree_core::read::LentCursor::new(&mut cursor, source.as_bytes());
        let here = nodes.here();
        assert_eq!(Predefined::unit_id(&mut nodes, &here), Some(stored), "{source}");
        assert_eq!(semmetree_core::read::index_of(&cursor), at, "the cursor ends where it started");
    }
}

/// Members `is` and `not` but not `is not`, whose node holds one token of each.
#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(kind = py::_IS_NOT, spelled)]
enum IsOrNot {
    #[kind(py::IS_KEYWORD)]
    Is,
    #[kind(py::NOT_KEYWORD)]
    Not,
}

impl semmetree_core::view::KindOf for IsOrNot {
    fn kind_in(&self, kinds: &[KindId]) -> bool {
        match self {
            IsOrNot::Is => kinds.contains(&py::IS_KEYWORD),
            IsOrNot::Not => kinds.contains(&py::NOT_KEYWORD),
        }
    }
}

#[test]
fn a_node_whose_tokens_display_different_ids_is_none_of_its_members() {
    // read by its first token, `is not` would be `is`
    let source = "a is not b\n";
    let tree = parse(&semmetree_python::language(), source);
    let err = read_nth::<IsOrNot>(&tree, source, py::_IS_NOT, 0, Depth::All).unwrap_err();
    assert!(matches!(err, ReadError::Unspelled { kind: refused, .. } if refused == py::_IS_NOT), "{err:?}");
}

#[test]
fn a_seated_read_keeps_a_unit_stored_child_past_its_depth_a_coordinate_whose_holder_frames_its_sides() {
    // `!` is stored as a unit and holds the comment on its line: a unit variant has no layout to carry it
    let source = "fn f() -> ! /* c */ {}";
    let tree = parse_rust(source);
    let table = Table::of(&tree, source);
    let never = semmetree_core::read::index_of(&find(&tree, kind::NEVER_TYPE, 0));
    let trailing = table.side(never, semmetree_core::trivia_table::TriviaSide::Trailing, false).downcast::<Vec<SideEntry<NoTrivia>>>().unwrap();
    assert!(matches!(trailing.as_slice(), [SideEntry::Source { span: Some(span), .. }] if (span.start, span.end) == (12, 19)), "{trailing:?}");
    let f: Typed = read_seated(source, kind::FUNCTION_ITEM, 0, Depth::ONE).unwrap();
    assert!(f.return_type.as_ref().and_then(SlotValue::coord).is_some_and(|coord| coord.index == never));
    let parameters = semmetree_core::read::index_of(&find(&tree, kind::PARAMETERS, 0));
    let before = table.side(parameters, semmetree_core::trivia_table::TriviaSide::Trailing, false).downcast::<Vec<SideEntry<NoTrivia>>>().unwrap();
    assert!(before.is_empty(), "the comment does not trail the parameters: {before:?}");
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::IDENTIFIER, text)]
struct TsIdent {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::NUMBER_DECIMAL, text)]
struct TsNumber {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::VARIABLE_DECLARATOR_PLAIN, layout = [ts::EQ])]
struct Declarator {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_name")]
    #[slot(number = 0, field = ts_field::NAME)]
    name: SlotValue<TsIdent>,
    #[wire(key = "_value")]
    #[slot(number = 1, field = ts_field::VALUE)]
    value: Option<SlotValue<TsNumber>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(choice)]
enum DeclarationKind {
    #[kind(ts::LET_KEYWORD)]
    Let,
    #[kind(ts::CONST_KEYWORD)]
    Const,
}

#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(choice)]
enum Terminator {
    #[kind(ts::_AUTOMATIC_SEMICOLON)]
    Inserted,
    #[kind(ts::SEMI)]
    Semi,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::LEXICAL_DECLARATION)]
struct Declaration {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_kind")]
    #[slot(number = 0, field = ts_field::KIND)]
    kind: SlotValue<DeclarationKind>,
    #[wire(key = "_declarators")]
    #[slot(number = 1, field = ts_field::DECLARATORS)]
    declarators: Vec<SlotValue<Declarator>>,
    #[wire(key = "_terminator")]
    #[slot(number = 2, field = ts_field::TERMINATOR)]
    terminator: Option<SlotValue<Terminator>>,
}

#[test]
fn a_zero_width_terminator_is_a_unit_and_owns_nothing() {
    // the comment sits before the zero-width terminator, inside the declaration
    let source = "let x = 1 // c\nlet y = 2;";
    let tree = parse(&semmetree_typescript::language(), source);
    let first: Declaration = read_nth(&tree, source, ts::LEXICAL_DECLARATION, 0, Depth::All).unwrap();
    let second: Declaration = read_nth(&tree, source, ts::LEXICAL_DECLARATION, 1, Depth::All).unwrap();
    assert_eq!(first.terminator, Some(SlotValue::Node(Terminator::Inserted)));
    assert_eq!(second.terminator, Some(SlotValue::Node(Terminator::Semi)));
    let declarator = first.declarators[0].node().unwrap();
    assert_eq!(placed(&declarator.layout), None, "a read with no side lookup seats nothing");
}

#[derive(Debug, Clone, Copy, PartialEq, Node)]
#[node(choice)]
enum BlockTerminator {
    #[kind(ts::_AUTOMATIC_SEMICOLON)]
    Inserted,
    #[node(blank)]
    Blank,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = ts::STATEMENT_BLOCK, layout = [ts::LBRACE, ts::RBRACE])]
struct StatementBlock {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_terminator")]
    #[slot(number = 0, field = ts_field::TERMINATOR)]
    terminator: Option<SlotValue<BlockTerminator>>,
}

#[test]
fn an_absent_slot_with_a_blank_arm_reads_as_its_blank() {
    // the parser inserts no terminator after the `if` block, and one after the `else` block
    let source = "if (a) { } else { }";
    let tree = parse(&semmetree_typescript::language(), source);
    let consequence: StatementBlock = read_nth(&tree, source, ts::STATEMENT_BLOCK, 0, Depth::All).unwrap();
    let alternative: StatementBlock = read_nth(&tree, source, ts::STATEMENT_BLOCK, 1, Depth::All).unwrap();
    assert_eq!(consequence.terminator, Some(SlotValue::Node(BlockTerminator::Blank)));
    assert_eq!(alternative.terminator, Some(SlotValue::Node(BlockTerminator::Inserted)));
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(
    kind = kind::INTEGER_LITERAL_DECIMAL,
    interior = "^(?<content>(?:[0-9][0-9_]*))(?<suffix>isize|usize|u128|i128|u16|i16|u32|i32|u64|i64|f32|f64|u8|i8)?$"
)]
struct Decimal {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$verbatim")]
    #[verbatim]
    verbatim: Option<String>,
    #[wire(key = "_content")]
    #[slot(number = 0, capture = "content")]
    content: String,
    #[wire(key = "_suffix")]
    #[slot(number = 1, capture = "suffix")]
    suffix: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETER, display, content = content, words = 3)]
struct ClosureParam {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_content")]
    #[slot(number = 0, word = 2)]
    content: SlotValue<Ident>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(choice)]
enum NamedParam {
    #[kind(kind::_CLOSURE_PARAMETER, display)]
    ClosureParameter(Box<ClosureParam>),
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETERS_ELEMENTS, item = item)]
struct Closure {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_item")]
    #[slot(number = 0, field = field::ITEM, separator = kind::COMMA)]
    item: Vec<SlotValue<NamedParam>>,
    #[wire(key = "_delimiter")]
    #[flank(trailing = 0)]
    delimiter: Option<semmetree_core::types::Delimiter>,
}

#[test]
fn a_token_interior_reads_its_slots_from_its_text() {
    let source = "const X: u8 = 1_000u8;";
    let tree = parse_rust(source);
    let decimal: Decimal = read_nth(&tree, source, kind::INTEGER_LITERAL_DECIMAL, 0, Depth::ONE).unwrap();
    assert_eq!((decimal.content.as_str(), decimal.suffix.as_deref(), decimal.verbatim.as_deref()), ("1_000", Some("u8"), None));
    let span = |start, end| Some(semmetree_core::types::Span { start, end });
    let captures = decimal.layout.as_deref().map(|layout| layout.captures.clone());
    assert_eq!(captures, Some(vec![span(14, 19), span(19, 21)]), "each capture's span in the source, at its field's stamped index");
}

/// The layout an envelope's content keeps: the coordinate the envelope holds, which names the content's node, and nothing else.
fn coordinate_only<T>(envelope: Option<&semmetree_core::layout::NodeLayout<T>>) -> Box<semmetree_core::layout::NodeLayout<T>> {
    let at = envelope.and_then(|layout| layout.at.clone());
    assert!(at.is_some(), "the envelope holds the content's coordinate");
    Box::new(semmetree_core::layout::NodeLayout { at, ..semmetree_core::layout::NodeLayout::default() })
}

#[test]
fn an_envelope_holds_its_content_and_the_trivia_its_content_was_given() {
    let source = "fn f() { |x /* c */, y| x; }";
    let closure: Closure = read_seated(source, kind::_CLOSURE_PARAMETERS_ELEMENTS, 0, Depth::All).unwrap();
    let Some(SlotValue::Node(NamedParam::ClosureParameter(envelope))) = closure.item.first() else { panic!("{:?}", closure.item) };
    let content = envelope.content.node().unwrap();
    assert_eq!(content.text, "x");
    assert_eq!(content.layout, Some(coordinate_only(content.layout.as_deref())));
    assert_eq!(trivia_spans(&envelope.layout, "trailing"), vec![(12, 19)]);
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::ATTRIBUTED_PARAMETER)]
struct Param {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::PARAMETERS_ELEMENTS, item = item)]
struct List {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_item")]
    #[slot(number = 0, field = field::ITEM, separator = kind::COMMA)]
    item: Vec<SlotValue<Param>>,
    #[wire(key = "_delimiter")]
    #[flank(trailing = 0)]
    delimiter: Option<semmetree_core::types::Delimiter>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::PARAMETERS, layout = [kind::LPAREN, kind::RPAREN], min_depth = 2)]
struct Owner {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_elements")]
    #[slot(number = 0, field = field::ELEMENTS)]
    elements: Option<SlotValue<List>>,
}

fn owner(source: &str) -> Owner {
    read_nth(&parse_rust(source), source, kind::PARAMETERS, 0, Depth::ONE).unwrap()
}

#[test]
fn a_list_owner_brings_its_list_and_the_list_knows_its_trailing_separator() {
    let plain = owner("fn f(a: u8, b: u8) {}");
    let list = plain.elements.as_ref().unwrap().node().expect("min_depth reads the list");
    assert_eq!(list.item.len(), 2);
    assert!(list.item.iter().all(|item| item.coord().is_some()), "the items have structure: past the depth");
    assert_eq!(list.delimiter, Some(semmetree_core::types::Delimiter::NONE));
    let trailing = owner("fn f(a: u8, b: u8,) {}");
    assert_eq!(trailing.elements.unwrap().node().unwrap().delimiter, Some(semmetree_core::types::Delimiter::TRAILING));
}

#[test]
fn a_row_read_equals_the_same_node_in_a_whole_read_trivia_included() {
    let source = "// lead\nfn f() { fn g() {} } // trail\n";
    let tree = parse_rust(source);
    let table = Table::of(&tree, source);
    let mut ctx = ReadCtx::new(source, semmetree_core::types::TreeId(7), <File as ReadNode>::decided_kind).with_sides(&table);
    let whole: File = File::read(&mut tree.walk(), &mut ctx, Depth::All).unwrap();
    let shallow: File = File::read(&mut tree.walk(), &mut ctx, Depth::ONE).unwrap();
    let index = shallow.statements[0].coord().unwrap().index;
    let outer: Function = semmetree_core::read::read_at::<Function>(&mut tree.walk(), &mut ctx, index, Depth::All).unwrap();
    assert_eq!(&outer, function(&whole, 0));
    assert_eq!(trivia_spans(&outer.layout, "leading"), vec![(0, 7)]);

    let inner_row = semmetree_core::read::index_of(&find(&tree, kind::FUNCTION_ITEM, 1));
    let inner: Function = semmetree_core::read::read_at::<Function>(&mut tree.walk(), &mut ctx, inner_row, Depth::All).unwrap();
    let body = function(&whole, 0).body.node().unwrap();
    assert_eq!(&inner, body.statements[0].node().unwrap());
}

::semmetree_core::records_codec! {
    impl ::semmetree_core::arena::RecordCells for Name {
        fn shape(_: ::semmetree_core::types::KindId) -> ::core::option::Option<::semmetree_core::arena::RecordShape> {
            ::core::option::Option::None
        }
    }
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(choice)]
enum Name {
    #[kind(kind::IDENTIFIER)]
    Ident(Ident),
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETER, display, content = content, words = 3)]
struct ClosureParamOfChoice {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_content")]
    #[slot(number = 0, word = 2)]
    content: SlotValue<Name>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(choice)]
enum NamedParamOfChoice {
    #[kind(kind::_CLOSURE_PARAMETER, display)]
    ClosureParameter(ClosureParamOfChoice),
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETERS_ELEMENTS, item = item)]
struct ClosureOfChoice {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_item")]
    #[slot(number = 0, field = field::ITEM, separator = kind::COMMA)]
    item: Vec<SlotValue<NamedParamOfChoice>>,
    #[wire(key = "_delimiter")]
    #[flank(trailing = 0)]
    delimiter: Option<semmetree_core::types::Delimiter>,
}

#[test]
fn an_envelope_over_a_choice_holds_the_trivia_its_content_variant_was_given() {
    let source = "fn f() { |x /* c */, y| x; }";
    let closure: ClosureOfChoice = read_seated(source, kind::_CLOSURE_PARAMETERS_ELEMENTS, 0, Depth::All).unwrap();
    let Some(SlotValue::Node(NamedParamOfChoice::ClosureParameter(envelope))) = closure.item.first() else { panic!("{:?}", closure.item) };
    let Some(Name::Ident(ident)) = envelope.content.node() else { panic!("{:?}", envelope.content) };
    assert_eq!(ident.text, "x");
    assert_eq!(ident.layout, Some(coordinate_only(ident.layout.as_deref())));
    assert_eq!(trivia_spans(&envelope.layout, "trailing"), vec![(12, 19)]);
}

#[test]
fn a_coordinate_reads_one_level_into_its_generated_node() {
    use semmetree_core::prepare::Prepare;
    use semmetree_rust::render::node::FunctionItemNode;
    let source = "fn f() { g(); }\n";
    let tree = parse_rust(source);
    let mut cursor = find(&tree, kind::FUNCTION_ITEM, 0);
    let mut ctx = ReadCtx::new(source, semmetree_core::types::TreeId(7), <FunctionItemNode as ReadNode>::decided_kind);
    let read = FunctionItemNode::read_coordinate(&mut cursor, &mut ctx).expect("a generated node reads a coordinate").unwrap();
    let direct = read_nth::<FunctionItemNode>(&tree, source, kind::FUNCTION_ITEM, 0, Depth::ONE).unwrap();
    assert_eq!(read, direct);
}


#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::TUPLE_PATTERN, layout = [kind::LPAREN, kind::RPAREN], words = 3)]
struct TupleP {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
}

::semmetree_core::records_codec! {
    impl ::semmetree_core::arena::RecordCells for TupleP {
        fn shape(_: ::semmetree_core::types::KindId) -> ::core::option::Option<::semmetree_core::arena::RecordShape> {
            ::core::option::Option::None
        }
    }
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETER, display, content = content, words = 3)]
struct ClosureParamP {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_content")]
    #[slot(number = 0, word = 2)]
    content: SlotValue<TupleP>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(choice)]
enum NamedParamP {
    #[kind(kind::_CLOSURE_PARAMETER, display)]
    ClosureParameter(ClosureParamP),
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::_CLOSURE_PARAMETERS_ELEMENTS, item = item)]
struct ClosureP {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_item")]
    #[slot(number = 0, field = field::ITEM, separator = kind::COMMA)]
    item: Vec<SlotValue<NamedParamP>>,
    #[wire(key = "_delimiter")]
    #[flank(trailing = 0)]
    delimiter: Option<semmetree_core::types::Delimiter>,
}

#[test]
fn a_child_content_envelope_leaves_its_content_the_inner_trivia_the_content_holds() {
    let spans = |layout: &Layout| ["leading", "inner", "trailing"].map(|side| trivia_spans(layout, side));
    let read = |source: &str| {
        let closure: ClosureP = read_seated(source, kind::_CLOSURE_PARAMETERS_ELEMENTS, 0, Depth::All).unwrap();
        let Some(SlotValue::Node(NamedParamP::ClosureParameter(envelope))) = closure.item.into_iter().next_back() else { panic!("an envelope") };
        let tuple = envelope.content.node().expect("a tuple pattern").clone();
        (spans(&envelope.layout), spans(&tuple.layout))
    };
    assert_eq!(read("fn f() { |(/* c */)| 1; }"), ([vec![], vec![], vec![]], [vec![], vec![(11, 18)], vec![]]), "inside the parentheses, the comment is the tuple pattern's inner trivia");
    assert_eq!(read("fn f() { |() /* c */,| 1; }"), ([vec![], vec![], vec![(13, 20)]], [vec![], vec![], vec![]]), "a comment at the edge is the envelope's");
    assert_eq!(read("fn f() { |(), /* c */ ()| 1; }"), ([vec![(14, 21)], vec![], vec![]], [vec![], vec![], vec![]]), "a comment at the edge is the envelope's");
}


use semmetree_python::render::field_ids as pyf;

::semmetree_core::records_codec! {
    impl ::semmetree_core::arena::RecordCells for PyIdent {
        fn shape(_: ::semmetree_core::types::KindId) -> ::core::option::Option<::semmetree_core::arena::RecordShape> {
            ::core::option::Option::None
        }
    }
}

::semmetree_core::records_codec! {
    impl ::semmetree_core::arena::RecordCells for PyTuple {
        fn shape(_: ::semmetree_core::types::KindId) -> ::core::option::Option<::semmetree_core::arena::RecordShape> {
            ::core::option::Option::None
        }
    }
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = py::IDENTIFIER, text, words = 2)]
struct PyIdent {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = py::TUPLE, layout = [py::LPAREN, py::RPAREN], words = 3)]
struct PyTuple {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = py::_AS_PATTERN_TARGET, display, content = content, words = 3)]
struct PyTarget {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_content")]
    #[slot(number = 0, word = 2)]
    content: SlotValue<PyTuple>,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = py::AS_PATTERN, layout = [py::AS_KEYWORD])]
struct PyAsPattern {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<semmetree_core::layout::NodeLayout<NoTrivia>>>,
    #[height]
    height: u16,
    #[wire(key = "_expression")]
    #[slot(number = 0, field = pyf::EXPRESSION)]
    expression: SlotValue<PyIdent>,
    #[wire(key = "_alias")]
    #[slot(number = 1, field = pyf::ALIAS)]
    alias: SlotValue<PyTarget>,
}

#[test]
fn a_python_child_content_envelope_leaves_its_content_the_inner_trivia_the_content_holds() {
    let source = "with a as (  # c\n): pass\n";
    let tree = parse(&semmetree_python::language(), source);
    let table = Table::of(&tree, source);
    let read: PyAsPattern = PyAsPattern::read(&mut find(&tree, py::AS_PATTERN, 0), &mut ReadCtx::new(source, semmetree_core::types::TreeId(7), PyAsPattern::decided_kind).with_sides(&table), Depth::All).unwrap();
    let envelope = read.alias.node().expect("an envelope");
    let tuple = envelope.content.node().expect("a tuple");
    assert!(trivia_spans(&envelope.layout, "inner").is_empty(), "the envelope holds no inner trivia");
    assert_eq!(trivia_spans(&tuple.layout, "inner").len(), 1, "the comment is the tuple's inner trivia");
}
