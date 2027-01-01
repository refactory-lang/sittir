//! The whitespace a writer writes of its own holds no carriage return, so
//! it spells every break `\n`, and the output spells it with the render's
//! newline as it appends it (`Output::text`): each grammar's default
//! indentation unit and the unit each round-trip fixture source infers hold
//! no line break at all, and each grammar's gap texts spell theirs `\n`. A
//! line's indentation is then that many copies of its unit, which a
//! recording render tallies by count (`SpacingWriter::with_indent`).

use semmetree_core::engine::EngineGrammar;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::spacing::{SpacingWriter, WordMatcher};
use semmetree_parity_tests::{each_grammar, fixture_sources};

/// The default unit of `name` and every unit its fixture sources infer,
/// each taken by a writer and checked: their count.
fn units_hold_no_line_break<G: EngineGrammar + Copy>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let _ = grammar;
    let inferred = fixture_sources(name).iter().filter_map(|source| semmetree_core::options::indent_unit(source)).collect::<Vec<_>>();
    let units = [vec![options().indent], inferred].concat();
    for unit in &units {
        let _ = SpacingWriter::new(&mut Vec::new(), WordMatcher::default_ident()).with_indent(unit);
        assert!(!unit.contains(['\n', '\r']), "{name}: the indentation unit {unit:?} holds a line break");
    }
    units.len()
}

#[test]
fn every_grammar_s_default_and_inferred_indentation_units_hold_no_line_break() {
    let counts = each_grammar!(units_hold_no_line_break);
    eprintln!("units checked: {counts:?}");
    assert!(counts.iter().all(|(_, count)| *count > 0), "{counts:?}");
}

/// Every gap kind of `name`'s whitespace table, its text checked: their
/// count.
fn gap_texts_spell_breaks_lf<G: EngineGrammar + Copy>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let _ = options;
    let (table, _) = grammar.whitespace();
    for &(gap, _) in table.gaps {
        let text = table.text_of_gap(semmetree_core::layout_kinds::LayoutKinds(gap));
        assert!(!text.contains('\r'), "{name}: gap {gap} is spelled {text:?}");
    }
    table.gaps.len()
}

#[test]
fn every_grammar_s_gap_texts_spell_their_breaks_lf() {
    let counts = each_grammar!(gap_texts_spell_breaks_lf);
    eprintln!("gaps checked: {counts:?}");
    assert!(counts.iter().all(|(_, count)| *count > 0), "{counts:?}");
}
