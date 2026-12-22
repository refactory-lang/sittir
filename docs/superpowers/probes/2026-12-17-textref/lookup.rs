// Standalone design probe. Run rustc -O --edition 2021 lookup.rs && ./lookup.
// Inputs are disjoint, positive-width edits in a single original byte space.
// A row replaces a whole original interval. No insertions, layout, arena or I/O.
use std::{hint::black_box as bb, mem::size_of, time::Instant};

#[repr(C)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct Row {
    start: u32,
    len: u32,
    target: u32,
}
impl Row {
    fn end(self) -> u32 {
        self.start + self.len
    }
}

// Range overlap, including rows straddling a boundary. A renderer must still
// reject partial coverage. This measures finding and visiting rows only.
fn find(rows: &[Row], lo: u32, hi: u32) -> u64 {
    if rows.is_empty() || lo >= hi {
        return 0;
    }
    let first = if rows.len() == 1 {
        usize::from(rows[0].end() <= lo)
    } else {
        rows.partition_point(|r| r.end() <= lo)
    };
    let mut sum = 0;
    for r in &rows[first..] {
        if r.start >= hi {
            break;
        }
        sum += u64::from(r.target);
    }
    sum
}

fn brute(rows: &[Row], lo: u32, hi: u32) -> u64 {
    rows.iter()
        .filter(|r| lo < hi && r.end() > lo && r.start < hi)
        .map(|r| u64::from(r.target))
        .sum()
}

// Replace an existing interval or insert a disjoint one. Keep the input immutable.
fn replace(old: &[Row], row: Row) -> Vec<Row> {
    let i = old.partition_point(|r| r.start < row.start);
    let same = old.get(i).is_some_and(|r| r.start == row.start);
    let mut out = Vec::with_capacity(old.len() + usize::from(!same));
    out.extend_from_slice(&old[..i]);
    out.push(row);
    out.extend_from_slice(&old[i + usize::from(same)..]);
    out
}
fn sequential(edits: &[Row]) -> Vec<Row> {
    let mut rows = Vec::new();
    for &r in edits {
        rows = replace(bb(&rows), r)
    }
    rows
}
fn batch(edits: &[Row]) -> Vec<Row> {
    let mut rows = edits.to_vec();
    // Stable sort, then keep the last edit of each original interval.
    rows.sort_by_key(|r| r.start);
    rows.dedup_by(|later, earlier| {
        if later.start != earlier.start {
            return false;
        }
        *earlier = *later;
        true
    });
    rows
}

fn random(s: &mut u64) -> usize {
    *s ^= *s << 13;
    *s ^= *s >> 7;
    *s ^= *s << 17;
    *s as usize
}

fn samples(mut run: impl FnMut(), repeats: usize) -> f64 {
    let mut one = || {
        let t = Instant::now();
        for _ in 0..repeats {
            run()
        }
        t.elapsed().as_nanos() as f64 / repeats as f64
    };
    one();
    let mut times = [0.0_f64; 11];
    for t in &mut times {
        *t = one()
    }
    times.sort_by(f64::total_cmp);
    times[5]
}

fn main() {
    assert_eq!(size_of::<Row>(), 12);
    const Q: usize = 65536;
    let mut seed = 0x6519f82e13_u64;
    let mut checked = 0;
    println!("rows lookup_ns sequential_us batch_us sequential_target_writes_bytes");
    for n in [0usize, 1, 8, 64, 1024, 6400] {
        let rows: Vec<_> = (0..n as u32)
            .map(|i| Row {
                start: i * 16 + 4,
                len: i % 6 + 1,
                target: 1 + i * 23,
            })
            .collect();
        let mut edits = rows.clone();
        for i in (1..n).rev() {
            edits.swap(i, random(&mut seed) % (i + 1))
        }
        assert_eq!(sequential(&edits), rows);
        assert_eq!(batch(&edits), rows);
        let mut mixed = edits.clone();
        for &row in edits.iter().step_by(3) {
            mixed.push(Row {
                target: row.target + 1,
                ..row
            });
            mixed.push(Row {
                target: row.target + 2,
                ..row
            });
        }
        let expected: Vec<_> = rows
            .iter()
            .map(|r| *mixed.iter().rev().find(|m| m.start == r.start).unwrap())
            .collect();
        assert_eq!(sequential(&mixed), expected);
        assert_eq!(batch(&mixed), expected);
        for _ in 0..4096 {
            let a = (random(&mut seed) % (16 * n + 16)) as u32;
            let b = (random(&mut seed) % (16 * n + 16)) as u32;
            let (lo, hi) = (a.min(b), a.max(b));
            assert_eq!(find(&rows, lo, hi), brute(&rows, lo, hi));
            checked += 1;
        }
        // Exactly half single-hit and half misses, except for the empty case.
        let mut queries: Vec<_> = (0..Q)
            .map(|i| {
                let slot = (random(&mut seed) % n.max(1)) as u32;
                let lo = slot * 16 + if i % 2 == 0 { 4 } else { 10 };
                (lo, lo + 6)
            })
            .collect();
        for i in (1..Q).rev() {
            queries.swap(i, random(&mut seed) % (i + 1))
        }
        for &(lo, hi) in &queries {
            assert_eq!(find(&rows, lo, hi), brute(&rows, lo, hi));
            checked += 1;
        }
        let lookup = samples(
            || {
                let mut total = 0;
                for &(lo, hi) in bb(&queries) {
                    total += find(bb(&rows), lo, hi)
                }
                bb(total);
            },
            4,
        ) / Q as f64;
        let seq = samples(
            || {
                bb(sequential(bb(&edits)));
            },
            (65536 / n.max(1).pow(2)).max(1),
        );
        let bat = samples(
            || {
                bb(batch(bb(&edits)));
            },
            (65536 / n.max(1)).max(1),
        );
        println!(
            "{n} {lookup:.2} {:.3} {:.3} {}",
            seq / 1e3,
            bat / 1e3,
            n * (n + 1) / 2 * size_of::<Row>()
        );
    }
    println!("passed {checked} lookup comparisons and sequential/batch checks");
}
