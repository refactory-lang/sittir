//! Isolated UTF-8 placement comparison. Compile with rustc --edition=2021 -O.
//! All four variants share the same writer, fixture, byte checks and owner.
//! No dependencies, native addon, JS bridge or grammar are involved.
use std::hint::black_box;
use std::time::Instant;

const ABS: u8 = 0;
const FLAT: u8 = 1;
const TREE: u8 = 2;
const GROUPED: u8 = 3;
const GROUP: usize = 64;
const LABELS: [&str; 4] = ["absolute", "flat-relative", "tree-relative", "group-relative"];

// Identical private occurrences, indexed by stable method ID. In ABS the
// fields are file byte positions. In the other two they are local to the body.
struct Doc<const M: u8, const K: usize> {
    bytes: Vec<u8>,
    order: Vec<usize>,
    calls: Vec<[u32; K]>,
    index: Vec<u32>, // cumulative ends (file or group), or a tree of byte widths
    group_start: Vec<u32>,
    base: usize,
    body_size: usize,
    blocks: bool,
}

// Names may change width. Each body has K one-byte callees, separated by
// literal text. The first and last method of each block also carry its braces.
fn body<const K: usize>(id: usize) -> (String, [u32; K]) {
    let mut s = String::from("(a: A) {\n");
    let mut calls = [0; K];
    for (j, at) in calls.iter_mut().enumerate() {
        s.push_str("    ");
        *at = s.len() as u32;
        s.push(if (id + j) % 3 == 0 { 'p' } else { 'k' });
        s.push_str("(a);\n");
    }
    s.push_str("}\n");
    (s, calls)
}

fn head(i: usize, n: usize, blocks: bool) -> &'static str {
    if !blocks { "fn " }
    else if i == 0 { "impl A {\n    fn " }
    else if i == n / 2 { "impl B {\n    fn " }
    else { "    fn " }
}

fn tail(i: usize, n: usize, blocks: bool) -> &'static str {
    if blocks && (i + 1 == n / 2 || i + 1 == n) { "}\n" } else { "" }
}

impl<const M: u8, const K: usize> Doc<M, K> {
    fn new(n: usize, blocks: bool) -> Self {
        let base = n.next_power_of_two();
        let mut d = Self {
            bytes: Vec::new(), order: (0..n).collect(), calls: Vec::with_capacity(n),
            index: vec![0; if M == TREE { 2 * base } else { n }],
            group_start: if M == GROUPED { vec![0; n.div_ceil(GROUP)] } else { Vec::new() },
            base, body_size: body::<K>(0).0.len(), blocks,
        };
        for i in 0..n {
            let start = d.bytes.len();
            d.bytes.extend_from_slice(head(i, n, blocks).as_bytes());
            d.bytes.extend_from_slice(format!("f{i}").as_bytes());
            let (suffix, mut offsets) = body::<K>(i);
            if M == ABS {
                for at in &mut offsets { *at += d.bytes.len() as u32; }
            }
            d.calls.push(offsets);
            d.bytes.extend_from_slice(suffix.as_bytes());
            d.bytes.extend_from_slice(tail(i, n, blocks).as_bytes());
            d.record(i, start, d.bytes.len());
        }
        d.finish_index();
        d
    }

    fn record(&mut self, i: usize, start: usize, end: usize) {
        if M == TREE { self.index[self.base + i] = (end - start) as u32; }
        else if M == GROUPED {
            if i % GROUP == 0 { self.group_start[i / GROUP] = start as u32; }
            self.index[i] = end as u32 - self.group_start[i / GROUP];
        } else { self.index[i] = end as u32; }
    }

    fn finish_index(&mut self) {
        if M == TREE {
            for j in (1..self.base).rev() {
                self.index[j] = self.index[2 * j] + self.index[2 * j + 1];
            }
        }
    }

    // An indexed route needs a prefix sum. Ordered traversal carries a cursor.
    fn end(&self, i: usize) -> usize {
        if M == GROUPED { return (self.group_start[i / GROUP] + self.index[i]) as usize; }
        if M != TREE { return self.index[i] as usize; }
        let mut j = self.base + i;
        let mut end = self.index[j];
        while j > 1 {
            if j & 1 == 1 { end += self.index[j - 1]; }
            j >>= 1;
        }
        end as usize
    }

    fn next_end(&self, i: usize, start: usize) -> usize {
        if M == TREE { start + self.index[self.base + i] as usize }
        else { self.end(i) }
    }

    fn body_start(&self, i: usize, end: usize) -> usize {
        end - self.body_size - tail(i, self.order.len(), self.blocks).len()
    }

    fn position(&self, i: usize, j: usize, end: usize) -> usize {
        let offset = self.calls[self.order[i]][j] as usize;
        if M == ABS { offset } else { self.body_start(i, end) + offset }
    }

    fn shift_calls(&mut self, id: usize, delta: u32) {
        for at in &mut self.calls[id] { *at = at.wrapping_add(delta); }
    }

    // One successful rename plus full byte emission from the previous clean
    // version. The two possible replacement lengths force a real displacement.
    fn rename_print(&mut self, i: usize) {
        let end = self.end(i);
        let start = if M == TREE { end - self.index[self.base + i] as usize }
                    else if i == 0 { 0 } else { self.end(i - 1) };
        let lo = start + head(i, self.order.len(), self.blocks).len();
        let hi = self.body_start(i, end);
        let name = if hi - lo == 1 { "longer_δ" } else { "x" };
        let mut out = Vec::with_capacity(self.bytes.len() - (hi - lo) + name.len());
        out.extend_from_slice(&self.bytes[..lo]);
        out.extend_from_slice(name.as_bytes());
        out.extend_from_slice(&self.bytes[hi..]);
        let delta = (name.len() as u32).wrapping_sub((hi - lo) as u32);
        if M == TREE {
            let mut j = self.base + i;
            while j != 0 {
                self.index[j] = self.index[j].wrapping_add(delta);
                j >>= 1;
            }
        } else if M == GROUPED {
            let next = i / GROUP + 1;
            let stop = (next * GROUP).min(self.order.len());
            for e in &mut self.index[i..stop] { *e = e.wrapping_add(delta); }
            for e in &mut self.group_start[next..] { *e = e.wrapping_add(delta); }
        } else {
            for e in &mut self.index[i..] { *e = e.wrapping_add(delta); }
            if M == ABS {
                for k in i..self.order.len() { self.shift_calls(self.order[k], delta); }
            }
        }
        self.bytes = out;
    }

    fn reverse_plan(&self) -> Vec<(usize, usize, usize)> {
        assert!(!self.blocks);
        let mut start = 0;
        let mut spans = Vec::with_capacity(self.order.len());
        for (i, &id) in self.order.iter().enumerate() {
            let end = self.next_end(i, start);
            spans.push((id, start, end));
            start = end;
        }
        spans.reverse();
        spans
    }

    fn reverse_print(&mut self) {
        let spans = self.reverse_plan();
        let mut out = Vec::with_capacity(self.bytes.len());
        for (i, (id, from, to)) in spans.into_iter().enumerate() {
            let start = out.len();
            out.extend_from_slice(&self.bytes[from..to]);
            if M == ABS { self.shift_calls(id, (start as u32).wrapping_sub(from as u32)); }
            self.order[i] = id;
            self.record(i, start, out.len());
        }
        self.finish_index();
        self.bytes = out;
    }

    fn predicate(&self) -> usize {
        let mut start = 0;
        let mut hits = 0;
        for i in 0..self.order.len() {
            let end = self.next_end(i, start);
            for j in 0..K {
                hits += usize::from(self.bytes[self.position(i, j, end)] == b'k');
            }
            start = end;
        }
        hits
    }

    // The caller already has the enclosing end from this exact layout.
    // No cached spelling and no reuse of a saved end across edits.
    fn routed(&self, routes: &[(usize, usize)]) -> usize {
        let mut sum = 0;
        for &(i, end) in routes {
            sum += self.bytes[self.position(i, 0, end)] as usize;
        }
        sum
    }

    fn indexed(&self, lookups: &[usize]) -> usize {
        let mut sum = 0;
        for &i in lookups {
            let p = self.position(i, 0, self.end(i));
            sum += self.bytes[p] as usize;
        }
        sum
    }
}

// A separate string builder checks every byte and every queryable position.
fn verify<const M: u8, const K: usize>(n: usize, blocks: bool) {
    let mut d = Doc::<M,K>::new(n, blocks);
    let mut names: Vec<String> = (0..n).map(|i| format!("f{i}")).collect();
    let mut order: Vec<usize> = (0..n).collect();
    for step in 0..13 {
        if !blocks && (step == 3 || step == 9) {
            d.reverse_print();
            order.reverse();
        } else if step > 0 {
            let i = if blocks { (step % 2) * (n / 2) + step * 3 } else { n / 2 };
            let name = &mut names[order[i]];
            *name = if name.len() == 1 { "longer_δ".into() } else { "x".into() };
            d.rename_print(i);
        }
        assert_eq!(order, d.order);
        let mut oracle = String::new();
        let mut count = 0;
        let mut sum = 0;
        for (i, &id) in order.iter().enumerate() {
            oracle.push_str(head(i, n, blocks));
            oracle.push_str(&names[id]);
            let (s, _) = body::<K>(id);
            let mut found = 0;
            for (pos, _) in s.match_indices("(a);") {
                let at = oracle.len() + pos - 1;
                let b = s.as_bytes()[pos - 1];
                if found == 0 { sum += b as usize; }
                if b == b'k' { count += 1; }
                assert_eq!(d.position(i, found, d.end(i)), at);
                assert_eq!(d.bytes[at], b);
                found += 1;
            }
            assert_eq!(found, K);
            oracle.push_str(&s);
            oracle.push_str(tail(i, n, blocks));
            assert_eq!(d.end(i), oracle.len());
        }
        assert_eq!(d.bytes, oracle.as_bytes());
        assert_eq!(d.predicate(), count);
        assert_eq!(d.indexed(&(0..n).collect::<Vec<_>>()), sum);
        assert_eq!(d.routed(&(0..n).map(|i| (i, d.end(i))).collect::<Vec<_>>()), sum);
        if !blocks {
            let pending = d.reverse_plan();
            for (j, &(id, a, b)) in pending.iter().enumerate() {
                assert_eq!(id, order[n - 1 - j]);
                assert_eq!(&d.bytes[a..b], format!("fn {}{}", names[id], body::<K>(id).0).as_bytes());
            }
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Work { RenamePrint, ReversePlan, ReversePrint, AlternatePrint, Predicate, Indexed128, Routed128 }

fn time<const M: u8, const K: usize>(n: usize, work: Work, reps: usize) -> f64 {
    let mut d = Doc::<M,K>::new(n, work == Work::AlternatePrint);
    let mut seed = 42_u32;
    let lookups: Vec<usize> = (0..128).map(|_| {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (seed >> 8) as usize % n
    }).collect();
    if work != Work::RenamePrint { d.rename_print(n / 2); }
    let routes: Vec<_> = if work == Work::Routed128 {
        lookups.iter().map(|&i| (i, d.end(i))).collect()
    } else { Vec::new() };
    black_box(&d);
    let t = Instant::now();
    for j in 0..reps {
        match work {
            Work::RenamePrint => d.rename_print(n / 2),
            Work::ReversePlan => { black_box(d.reverse_plan()); }
            Work::ReversePrint => d.reverse_print(),
            Work::AlternatePrint => d.rename_print((j % 2) * (n / 2) + (j % 10) * 3),
            Work::Predicate => { black_box(d.predicate()); }
            Work::Routed128 => { black_box(d.routed(black_box(&routes))); }
            Work::Indexed128 => { black_box(d.indexed(black_box(&lookups))); }
        }
        black_box(&d);
    }
    let elapsed = t.elapsed();
    black_box(d);
    elapsed.as_secs_f64() * 1e6 / reps as f64
}

fn median(mut data: Vec<f64>) -> f64 {
    data.sort_unstable_by(f64::total_cmp);
    (data[(data.len() - 1) / 2] + data[data.len() / 2]) / 2.0
}

fn compare<const K: usize>(n: usize) {
    for blocks in [false, true] {
        verify::<ABS,K>(n, blocks);
        verify::<FLAT,K>(n, blocks);
        verify::<TREE,K>(n, blocks);
        verify::<GROUPED,K>(n, blocks);
    }
    let lanes = [time::<ABS,K>, time::<FLAT,K>, time::<TREE,K>, time::<GROUPED,K>];
    for work in [Work::RenamePrint, Work::ReversePlan, Work::ReversePrint,
                 Work::AlternatePrint, Work::Predicate, Work::Indexed128, Work::Routed128] {
        let mut reps = 10;
        loop {
            let fastest = lanes.iter().map(|f| f(n, work, reps)).fold(f64::INFINITY, f64::min);
            if fastest * reps as f64 >= 4000. || reps >= 40960 { break; }
            reps *= 2;
        }
        let mut samples = [[0.; 4]; 12];
        let orders = [[0, 1, 3, 2], [1, 2, 0, 3], [2, 3, 1, 0], [3, 0, 2, 1]];
        for (r, values) in samples.iter_mut().enumerate() {
            // Balance both position and immediate predecessor within each block of four.
            for i in orders[r % orders.len()] {
                values[i] = lanes[i](n, work, reps);
            }
        }
        for i in 0..4 {
            let us = median(samples.iter().map(|s| s[i]).collect());
            let ratio = median(samples.iter().map(|s| s[i] / s[0]).collect());
            let slower = samples.iter().filter(|s| s[i] > s[0]).count();
            println!("ROW {n} {K} {work:?} {} {reps} {us:.4} {ratio:.4} {slower}", LABELS[i]);
        }
        println!("RAW {n} {K} {work:?} {samples:.5?}");
    }
}

fn main() {
    println!("ROW methods calls_per_method operation layout repetitions median_us paired_ratio_to_absolute slower_of_12");
    for n in [800, 6400] {
        compare::<1>(n);
        compare::<8>(n);
    }
    println!("All placement, order, text and byte checks passed.");
}
