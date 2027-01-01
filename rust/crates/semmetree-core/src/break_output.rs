//! The output that lays lists out by width. Outside a list it writes each
//! write as it comes. From a list's opening it records the line, and at the
//! line's end decides the recorded lists outermost first: a list whose first
//! line does not fit, or that already breaks in one of its own gaps, writes
//! each gap it may as a line break.

use crate::output::{GapFacts, ListPlace, Output};

/// One list the writer opened, by its place in `BreakOutput::lists`.
#[derive(Debug, Default)]
struct List {
    decided: bool,
    broken: bool,
    /// Whether one of its own gaps holds a line break the writer wrote.
    written_break: bool,
    /// Whether one of its own gaps reached the output as a line break.
    breaks_a_gap: bool,
    /// Whether the grammar's depth arms already indent its items.
    grammar_indents: bool,
    /// The writer's depth of the line the list opens on.
    open_depth: usize,
    /// Whether nothing is written before its first item, so there is no line
    /// for its items to sit a level below.
    opens_the_output: bool,
}

#[derive(Debug, Clone, Copy)]
struct Place {
    list: usize,
    at: ListPlace,
    admits_break: bool,
}

#[derive(Debug)]
struct Gap {
    text: Vec<u8>,
    explicit: bool,
    places: Vec<Place>,
    /// The list in whose own gap this comment's line break stands.
    between_items_of: Option<usize>,
}

#[derive(Debug)]
enum Event {
    /// Layout, its breaks spelled `\n`.
    Text(Vec<u8>),
    /// A token's bytes, as they are (`Output::exact`).
    Exact(Vec<u8>),
    Gap(Gap),
    /// Layout that takes no columns (`Output::unmeasured`).
    Unmeasured(Vec<u8>),
    Indent(usize),
    Open(usize),
    Close(usize),
    /// A list's trailing separator, written if one of the list's own gaps
    /// breaks: one already written, or the tail gap that follows.
    Trailing { list: usize, token: String, tail_admits_break: bool },
}

/// An [`Output`] that breaks lists to keep lines within `width` columns, a
/// tab counting two. Lines are measured from column 0, and a `\r` is a line
/// break as a `\n` is. Layout, its own breaks included, is spelled `newline`
/// as it is appended.
pub struct BreakOutput<'o> {
    out: &'o mut Vec<u8>,
    newline: &'o [u8],
    width: usize,
    unit: String,
    lists: Vec<List>,
    /// The lists the output has closed since its last text: a gap still to be
    /// written may name one.
    closed: Vec<usize>,
    /// The entries of `lists` no gap can name, for later lists to take.
    free: Vec<usize>,
    /// The lists open where the writer is.
    open: Vec<usize>,
    /// The lists open where the output is, behind `open` while a line is
    /// recorded.
    written_open: Vec<usize>,
    places: Vec<Place>,
    record: Vec<Event>,
    recording: bool,
    column: usize,
    /// The writer's depth of the line being written.
    depth: usize,
    /// The list places of the last gap written as the writer spelled it, for
    /// the indentation that follows it.
    after_break: Vec<Place>,
    /// Whether the last gap written was a break this output made, so the
    /// space the writer would put between two words is not wanted.
    broke: bool,
    /// Whether any text has reached the output.
    started: bool,
    /// Whether the line being written holds only its indentation.
    blank_line: bool,
}

/// The columns `text`, which holds no line break, takes: one a character,
/// two a tab.
fn columns(text: &[u8]) -> usize {
    crate::utf8::chars(text).map(|c| if c == '\t' { 2 } else { 1 }).sum()
}

impl<'o> BreakOutput<'o> {
    pub fn new(out: &'o mut Vec<u8>, width: u32, unit: &str) -> Self {
        Self {
            out,
            newline: b"\n",
            width: usize::try_from(width).unwrap_or(usize::MAX),
            unit: unit.to_owned(),
            lists: Vec::new(),
            closed: Vec::new(),
            free: Vec::new(),
            open: Vec::new(),
            written_open: Vec::new(),
            places: Vec::new(),
            record: Vec::new(),
            recording: false,
            column: 0,
            depth: 0,
            after_break: Vec::new(),
            broke: false,
            started: false,
            blank_line: false,
        }
    }

    /// The output spelling layout's line breaks `newline` as it appends them.
    #[must_use]
    pub(crate) fn with_newline(mut self, newline: &'o str) -> Self {
        self.newline = newline.as_bytes();
        self
    }

    /// Whether `gap` is written as a line break its list makes.
    fn breaking(&self, gap: &Gap) -> Option<Place> {
        if gap.explicit || gap.text.contains(&b'\n') {
            return None;
        }
        gap.places.iter().rev().copied().find(|place| place.admits_break && self.lists[place.list].broken)
    }

    fn push(&mut self, event: Event) {
        if !self.recording {
            self.write(&event);
            return;
        }
        let ends_line = match &event {
            Event::Text(text) | Event::Exact(text) => crate::line_endings::holds_break(text),
            Event::Gap(gap) => gap.text.contains(&b'\n') || self.breaking(gap).is_some(),
            _ => false,
        };
        self.record.push(event);
        if ends_line {
            self.flush();
        }
    }

    /// The columns the line reaches if the list opened at `at` in `record`
    /// stays flat: up to the next place the line can end.
    fn flat_columns(&self, record: &[Event], at: usize, list: usize) -> usize {
        let mut column = self.column;
        let mut closed = false;
        for event in &record[at + 1..] {
            match event {
                Event::Text(text) | Event::Exact(text) => match text.iter().position(|&byte| crate::line_endings::is_break(byte)) {
                    Some(end) => return column + columns(&text[..end]),
                    None => column += columns(text),
                },
                Event::Gap(gap) => {
                    let ends = gap.text.contains(&b'\n')
                        || (!gap.explicit
                            && gap.places.iter().any(|place| {
                                let other = &self.lists[place.list];
                                place.list != list && place.admits_break && (other.broken || (closed && !other.decided))
                            }));
                    if ends {
                        return column;
                    }
                    column += columns(&gap.text);
                }
                Event::Close(other) => closed |= *other == list,
                Event::Unmeasured(_) | Event::Indent(_) | Event::Open(_) | Event::Trailing { .. } => {}
            }
        }
        column
    }

    fn flush(&mut self) {
        self.recording = false;
        let mut record = std::mem::take(&mut self.record);
        for at in 0..record.len() {
            if let Event::Open(list) = record[at] {
                let flat = self.flat_columns(&record, at, list);
                let entry = &mut self.lists[list];
                entry.broken = entry.written_break || flat > self.width;
                entry.decided = true;
                entry.open_depth = self.depth;
            }
            self.write(&record[at]);
        }
        record.clear();
        self.record = record;
    }

    /// The levels the broken lists open where the output is add to the
    /// writer's depth.
    fn added_levels(&self, lists: &[usize]) -> usize {
        lists.iter().map(|&list| &self.lists[list]).filter(|list| list.breaks_a_gap && !list.grammar_indents && !list.opens_the_output).count()
    }

    /// Appends `text`, layout spelled `newline` (`line_endings::spell_into`)
    /// or a token's bytes as they are.
    fn write_bytes(&mut self, text: &[u8], layout: bool) {
        match text.iter().rposition(|&byte| crate::line_endings::is_break(byte)) {
            Some(end) => self.column = columns(&text[end + 1..]),
            None => self.column += columns(text),
        }
        self.started |= !text.is_empty();
        if layout {
            crate::line_endings::spell_into(self.out, text, self.newline);
        } else {
            self.out.extend_from_slice(text);
        }
    }

    fn write(&mut self, event: &Event) {
        match event {
            Event::Text(text) | Event::Exact(text) => {
                let layout = matches!(event, Event::Text(_));
                if std::mem::take(&mut self.broke) && layout && text == b" " {
                    return;
                }
                self.after_break.clear();
                self.free.append(&mut self.closed);
                if let Some(&last) = text.last() {
                    self.blank_line = last == b'\n';
                }
                self.write_bytes(text, layout);
            }
            Event::Gap(gap) => self.write_gap(gap),
            Event::Unmeasured(text) => {
                let column = self.column;
                self.write_bytes(text, true);
                self.column = column;
                self.blank_line = false;
            }
            &Event::Indent(depth) => {
                for place in std::mem::take(&mut self.after_break) {
                    let list = &mut self.lists[place.list];
                    if place.at != ListPlace::Tail && depth > list.open_depth {
                        list.grammar_indents = true;
                    }
                }
                self.depth = depth;
                let levels = depth + self.added_levels(&self.written_open);
                for _ in 0..levels {
                    let unit = std::mem::take(&mut self.unit);
                    self.write_bytes(unit.as_bytes(), true);
                    self.unit = unit;
                }
            }
            &Event::Open(list) => {
                self.written_open.push(list);
            }
            Event::Close(_) => {
                self.close_written();
            }
            Event::Trailing { list, token, tail_admits_break } => {
                let list = &self.lists[*list];
                if list.written_break || list.breaks_a_gap || (list.broken && *tail_admits_break) {
                    self.blank_line = false;
                    self.write_bytes(token.as_bytes(), true);
                }
            }
        }
    }

    fn write_gap(&mut self, gap: &Gap) {
        self.broke = false;
        self.after_break.clear();
        let breaking = self.breaking(gap);
        if let Some(head) = breaking.filter(|place| !self.started && place.at == ListPlace::Head) {
            self.lists[head.list].opens_the_output = true;
        } else if let Some(place) = breaking {
            let below = self.written_open.iter().position(|&list| list == place.list).unwrap_or(self.written_open.len());
            let outer = self.added_levels(&self.written_open[..below]);
            let list = &mut self.lists[place.list];
            list.breaks_a_gap = true;
            let depth = list.open_depth;
            self.depth = depth;
            let levels = depth + outer + usize::from(place.at != ListPlace::Tail && !list.opens_the_output);
            let break_text = match (self.blank_line, self.column) {
                (false, _) => ["\n", &self.unit.repeat(levels)].concat(),
                (true, 0) => self.unit.repeat(levels),
                (true, _) => String::new(),
            };
            self.blank_line = true;
            self.broke = true;
            self.write_bytes(break_text.as_bytes(), true);
            return;
        }
        if gap.text.contains(&b'\n') {
            self.depth = 0;
            for list in gap.places.iter().map(|place| place.list).chain(gap.between_items_of) {
                self.lists[list].breaks_a_gap = true;
            }
            self.after_break.clone_from(&gap.places);
        }
        if !gap.text.is_empty() {
            self.blank_line = gap.text.ends_with(b"\n");
        }
        self.write_bytes(&gap.text, true);
    }

    /// Closes the innermost list open where the output is.
    fn close_written(&mut self) {
        self.closed.extend(self.written_open.pop());
    }

    /// Takes the list places waiting for a gap, as a gap that spells nothing.
    fn settle_places(&mut self) {
        if !self.places.is_empty() {
            self.gap(b"", GapFacts { explicit: false, between_items: false });
        }
    }
}

impl Output for BreakOutput<'_> {
    const LAYS_OUT: bool = true;

    fn text(&mut self, s: &[u8]) {
        self.settle_places();
        self.push(Event::Text(s.to_vec()));
    }

    fn exact(&mut self, s: &[u8]) {
        self.settle_places();
        self.push(Event::Exact(s.to_vec()));
    }

    fn gap(&mut self, text: &[u8], facts: GapFacts) {
        let places = std::mem::take(&mut self.places);
        let between_items_of = self.open.last().copied().filter(|_| facts.between_items);
        if text.contains(&b'\n') {
            for list in places.iter().map(|place| place.list).chain(between_items_of) {
                let list = &mut self.lists[list];
                list.written_break = true;
                list.broken = true;
            }
        }
        self.push(Event::Gap(Gap { text: text.to_vec(), explicit: facts.explicit, places, between_items_of }));
    }

    fn unmeasured(&mut self, s: &[u8]) {
        self.settle_places();
        self.push(Event::Unmeasured(s.to_vec()));
    }

    fn indent(&mut self, _: &str, depth: usize) {
        self.push(Event::Indent(depth));
    }

    fn list_open(&mut self) {
        let list = if let Some(list) = self.free.pop() {
            self.lists[list] = List::default();
            list
        } else {
            self.lists.push(List::default());
            self.lists.len() - 1
        };
        self.open.push(list);
        self.recording = true;
        self.record.push(Event::Open(list));
    }

    fn list_gap(&mut self, place: ListPlace, admits_break: bool) {
        if let Some(&list) = self.open.last() {
            self.places.push(Place { list, at: place, admits_break });
        }
    }

    fn list_close(&mut self) {
        let Some(list) = self.open.pop() else { return };
        if self.recording {
            self.record.push(Event::Close(list));
        } else {
            self.close_written();
        }
    }

    fn trailing_if_broken(&mut self, token: &str, tail_admits_break: bool) {
        if let Some(&list) = self.open.last() {
            // Held until the tail gap is in the record: its break decides too,
            // also after a line has ended inside the list.
            self.recording = true;
            self.record.push(Event::Trailing { list, token: token.to_owned(), tail_admits_break });
        }
    }

    /// Nothing follows a list place still waiting here, so it is no gap.
    fn finish(&mut self) {
        self.places.clear();
        self.flush();
    }
}

#[cfg(test)]
mod tests {
    use super::BreakOutput;
    use crate::output::{GapFacts, ListPlace, Output};

    const PLAIN: GapFacts = GapFacts { explicit: false, between_items: false };

    #[test]
    fn a_closed_lists_entry_is_taken_by_a_later_list() {
        let mut out = Vec::new();
        let mut w = BreakOutput::new(&mut out, 80, "    ");
        w.list_open();
        for _ in 0..100 {
            w.list_open();
            w.list_gap(ListPlace::Head, true);
            w.text(b"a");
            w.list_gap(ListPlace::Tail, true);
            w.list_close();
            w.gap(b"", PLAIN);
            w.text(b",");
            w.gap(b"\n", PLAIN);
        }
        w.list_close();
        w.finish();
        assert!(w.lists.len() <= 3, "{} entries for 101 lists, one open inside another", w.lists.len());
        assert_eq!(out, "a,\n".repeat(100).into_bytes());
    }

    #[test]
    fn layout_and_the_output_s_own_breaks_take_the_newline_as_appended_and_a_token_s_bytes_stay() {
        let mut out = Vec::new();
        let mut w = BreakOutput::new(&mut out, 12, "  ").with_newline("\r\n");
        w.text(b"a");
        w.gap(b"\n", PLAIN);
        assert_eq!(w.out.as_slice(), b"a\r\n", "an offset is final once written");
        w.exact(b"'1\n2\r\n3'");
        w.gap(b"\n", PLAIN);
        w.text(b"f(");
        w.list_open();
        w.list_gap(ListPlace::Head, true);
        w.text(b"alpha_beta");
        w.gap(b"", PLAIN);
        w.text(b",");
        w.list_gap(ListPlace::AfterSeparator, true);
        w.exact(b"'x\r\ny'");
        w.list_gap(ListPlace::Tail, true);
        w.list_close();
        w.gap(b"", PLAIN);
        w.text(b")");
        w.finish();
        assert_eq!(out, b"a\r\n'1\n2\r\n3'\r\nf(\r\n  alpha_beta,\r\n  'x\r\ny'\r\n)");
    }

    #[test]
    fn a_carriage_return_in_a_token_s_bytes_ends_the_line_it_measures() {
        let flat = |token: &[u8]| {
            let mut out = Vec::new();
            let mut w = BreakOutput::new(&mut out, 8, "  ");
            w.exact(token);
            w.text(b"f(");
            w.list_open();
            w.list_gap(ListPlace::Head, true);
            w.text(b"a");
            w.list_gap(ListPlace::Tail, true);
            w.list_close();
            w.gap(b"", PLAIN);
            w.text(b")");
            w.finish();
            String::from_utf8(out).unwrap()
        };
        assert_eq!(flat(b"'123456\r'"), "'123456\r'f(a)", "the line after the `\\r` holds `'f(a)`");
        assert_eq!(flat(b"'1234567'"), "'1234567'f(\n  a\n)");
    }
}
