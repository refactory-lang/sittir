//! Standalone ownership measurement over normalized tree snapshots.
//! The only input is the three adjacent binary data files.
//! Each case compares A (every record counted) to B (item roots and file root counted).
//! Both count list runs. The high bits below label references in this replay only.
//! No Semmetree API is implemented here. See README.md for omissions and methodology.
use std::{fs, hint::black_box as bb, time::Instant};
const ROOT: u32 = 2;
const LIST: u32 = 1 << 30;
const REF: u32 = 1 << 31;
const TAG: u32 = LIST | REF;
const MASK: u32 = !TAG;
const BATCH: usize = if cfg!(single) { 1 } else { 32 };
#[derive(Clone, Default)]
struct NodePath {
    route: Vec<u32>,
    at: u32,
}
struct Tree {
    id: u32,
    data: Vec<u32>,
    external: usize,
    records: usize,
    items: usize,
    runs: usize,
    slots: usize,
    edits: Vec<NodePath>,
}
impl Tree {
    fn collect(&mut self, ptr: u32, path: &mut Vec<u32>, seen: &mut [bool], summ: &mut [usize; 4]) {
        assert!(ptr != 0 && ptr < REF);
        let a = (ptr & MASK) as usize;
        assert!(!seen[a]);
        seen[a] = true;
        let len = self.data[a] as usize;
        let list = ptr & LIST != 0;
        if list {
            summ[2] += 1;
            summ[3] += len - 1
        } else {
            summ[0] += 1
        }
        for j in 1..len {
            let v = self.data[a + j];
            if v == 0 {
                continue;
            }
            path.push(j as u32);
            if v < REF {
                if list {
                    summ[1] += 1
                }
                self.collect(v, path, seen, summ)
            } else if v & TAG == REF {
                self.edits.push(NodePath {
                    route: path.clone(),
                    at: v,
                })
            }
            path.pop();
        }
    }
    fn load(data: &[u32], start: &mut usize) -> Self {
        let h = &data[*start..*start + 7];
        *start += 7;
        let len = h[1] as usize;
        let mut t = Self {
            id: h[0],
            data: data[*start..*start + len].to_vec(),
            external: h[2] as usize,
            records: h[3] as usize,
            items: h[4] as usize,
            runs: h[5] as usize,
            slots: h[6] as usize,
            edits: vec![],
        };
        *start += len;
        let mut s = [0; 4];
        t.collect(ROOT, &mut Vec::new(), &mut vec![false; len], &mut s);
        assert_eq!(s, [t.records, t.items, t.runs, t.slots]);
        assert_eq!(t.external, t.edits.len() + t.records);
        let mut r = 328421423u32.wrapping_add(t.id);
        for i in (1..t.edits.len()).rev() {
            r = r.wrapping_mul(1664525).wrapping_add(1013904223);
            t.edits.swap(i, r as usize % (i + 1));
        }
        t
    }
}
// A separate table for each variant. Packed addresses with 64-word start masks,
// prefix ranks and a byte per counted entry. No saturation in these batches.
struct Arena {
    data: Vec<u32>,
    bits: Vec<u64>,
    rank: Vec<u16>,
    base: Vec<u32>,
    count: Vec<u8>,
    ext: Vec<u32>,
    live: Vec<u32>,
    end: usize,
    placed: usize,
    last: usize,
    cut: usize,
    basecnt: usize,
    basealive: Vec<u32>,
    template: Vec<u8>,
}
impl Arena {
    fn new<const R: bool>(t: &Tree) -> Self {
        let cut = t.data.len().next_multiple_of(16384);
        let cap = cut + (t.data.len() * BATCH).min(1024 * 1024).max(8192);
        let mut a = Self {
            data: vec![0; cap],
            bits: vec![0; cap.div_ceil(64)],
            rank: vec![0; cap.div_ceil(64)],
            base: vec![0; cap.div_ceil(16384)],
            count: vec![0; cap.div_ceil(2)],
            ext: vec![1; t.external + 1],
            live: vec![0; cap.div_ceil(16384)],
            end: cut,
            placed: 0,
            last: usize::MAX,
            cut,
            basecnt: 0,
            basealive: vec![],
            template: vec![],
        };
        a.data[..t.data.len()].copy_from_slice(&t.data);
        let mut own = vec![false; t.data.len()];
        own[2] = true;
        let mut x = 2;
        while x < t.data.len() {
            let n = a.data[x] as usize;
            if !R || own[x] {
                a.mark(x)
            }
            a.live[x >> 14] += 1;
            for j in 1..n {
                let v = a.data[x + j];
                if v >= LIST && v < REF {
                    let b = (v & MASK) as usize;
                    own[b] = true;
                    for i in 1..a.data[b] as usize {
                        let y = a.data[b + i];
                        if y > 0 && y < LIST {
                            own[y as usize] = true
                        }
                    }
                }
            }
            x += n;
        }
        assert_eq!(x, t.data.len());
        assert_eq!(a.placed, t.runs + if R { t.items + 1 } else { t.records });
        a.basecnt = a.placed;
        a.template = a.count[..a.placed].to_vec();
        a.basealive = a.live.clone();
        a.reset();
        a
    }
    #[inline(always)]
    fn mark(&mut self, x: usize) {
        let b = x >> 6;
        if self.last != b {
            let ch = b >> 8;
            if self.last >> 8 != ch {
                self.base[ch] = self.placed as u32
            }
            self.bits[b] = 0;
            self.rank[b] = (self.placed as u32 - self.base[ch]) as u16;
            self.last = b;
        }
        self.bits[b] |= 1u64 << (x & 63);
        self.count[self.placed] = 1;
        self.placed += 1;
    }
    #[inline(always)]
    fn index(&self, x: usize) -> usize {
        let b = x >> 6;
        let m = 1u64 << (x & 63);
        let flags = self.bits[b];
        assert!(flags & m != 0);
        (self.base[x >> 14] + self.rank[b] as u32 + (flags & (m - 1)).count_ones()) as usize
    }
    fn reset(&mut self) {
        self.end = self.cut;
        self.placed = self.basecnt;
        self.last = usize::MAX;
    }
    fn check(&self) {
        assert_eq!(self.count[..self.basecnt], self.template);
        assert!(
            self.count[self.basecnt..self.placed]
                .iter()
                .all(|&v| v == 0)
        );
        assert_eq!(self.live, self.basealive);
        assert!(self.ext.iter().all(|&x| x == 1));
    }
    fn restore(&mut self) {
        self.count[..self.basecnt].copy_from_slice(&self.template);
        self.ext.fill(1);
        self.live.copy_from_slice(&self.basealive);
        self.reset();
    }
    fn empty(&self) {
        assert!(self.live.iter().all(|&n| n == 0));
        assert!(self.count[..self.placed].iter().all(|&n| n == 0));
        assert!(self.ext[1..].iter().all(|&n| n == 0));
        assert_eq!(self.ext[0], 1);
    }
    #[inline(always)]
    fn hold(&mut self, ptr: u32) {
        if ptr >= REF {
            self.ext[(ptr & MASK) as usize] += 1;
            return;
        }
        let k = self.index((ptr & MASK) as usize);
        let v = &mut self.count[k];
        assert!(*v > 0 && *v < 126);
        *v += 1;
    }
    #[inline(never)]
    fn copy<const R: bool>(&mut self, ptr: u32, owner: bool, path: &[u32]) -> u32 {
        let list = ptr & LIST != 0;
        let at = (ptr & MASK) as usize;
        let len = self.data[at] as usize;
        let out = self.end;
        self.end += len;
        self.data.copy_within(at..at + len, out);
        self.live[out >> 14] += 1;
        if !R || list || owner {
            self.mark(out)
        }
        let selected = path.first().copied().unwrap_or(0) as usize;
        for j in 1..len {
            let v = self.data[at + j];
            if v == 0 {
                continue;
            }
            if j == selected {
                self.data[out + j] = if path.len() == 1 {
                    assert!(v & TAG == REF);
                    self.ext[0] += 1;
                    REF
                } else {
                    self.copy::<R>(v, list, &path[1..])
                }
            } else if v >= REF {
                // Changed records discard the old span. An off-path copy retains its side.
                if selected != 0 && v & TAG == TAG {
                    self.data[out + j] = 0;
                } else {
                    self.hold(v)
                }
            } else if R && !list && v < LIST {
                self.data[out + j] = self.copy::<R>(v, false, &[]);
            } else {
                self.hold(v)
            }
        }
        out as u32 | (ptr & LIST)
    }
    #[inline(never)]
    fn drop_ptr<const R: bool>(&mut self, ptr: u32, owner: bool) {
        let list = ptr & LIST != 0;
        let at = (ptr & MASK) as usize;
        if !R || list || owner {
            let k = self.index(at);
            let cnt = &mut self.count[k];
            assert!(*cnt != 0);
            *cnt -= 1;
            if *cnt != 0 {
                return;
            }
        }
        self.live[at >> 14] -= 1;
        let len = self.data[at] as usize;
        for j in 1..len {
            let p = self.data[at + j];
            if p >= REF {
                let n = &mut self.ext[(p & MASK) as usize];
                assert!(*n > 0);
                *n -= 1
            } else if p != 0 {
                self.drop_ptr::<R>(p, list)
            }
        }
    }
    fn validate<const R: bool>(
        &self,
        before: u32,
        after: u32,
        path: &[u32],
        wanted: u32,
        owner: bool,
    ) {
        let a = (before & MASK) as usize;
        let b = (after & MASK) as usize;
        let list = before & LIST != 0;
        assert_eq!(before & LIST, after & LIST);
        if path.is_empty() && (!R || list || owner) {
            assert_eq!(a, b);
            return;
        }
        assert!(b >= self.cut);
        assert_eq!(self.data[a], self.data[b]);
        for j in 1..self.data[a] as usize {
            let p = self.data[a + j];
            let q = self.data[b + j];
            let sel = path.first().copied() == Some(j as u32);
            if sel && path.len() == 1 {
                assert_eq!(p, wanted);
                assert_eq!(q, REF)
            } else if p == 0 || p >= REF {
                assert_eq!(
                    q,
                    if p & TAG == TAG && !path.is_empty() {
                        0
                    } else {
                        p
                    }
                )
            } else {
                self.validate::<R>(p, q, if sel { &path[1..] } else { &[] }, wanted, list)
            }
        }
    }
}
#[derive(Default, Clone, Copy)]
struct M {
    build: u64,
    discard: u64,
    old: u64,
    final_: u64,
    words: u64,
    counts: u64,
    old_n: u64,
    top: usize,
}
fn nanos(t: Instant) -> u64 {
    t.elapsed().as_nanos() as u64
}
#[inline(never)]
fn batch<const R: bool>(a: &mut Arena, edit: &[NodePath], stats: &mut M, verify: bool) {
    a.reset();
    let mut outs = [0u32; BATCH];
    let t = Instant::now();
    for (i, p) in edit.iter().enumerate() {
        outs[i] = a.copy::<R>(ROOT, true, &p.route)
    }
    bb((&a.data, &a.bits, &a.count, &a.ext, &outs));
    stats.build += nanos(t);
    stats.words += (a.end - a.cut) as u64;
    stats.counts += (a.placed - a.basecnt) as u64;
    stats.top = stats.top.max(a.end - a.cut);
    if verify {
        for (i, p) in edit.iter().enumerate() {
            a.validate::<R>(ROOT, outs[i], &p.route, p.at, true)
        }
    }
    let t = Instant::now();
    for i in (0..edit.len()).rev() {
        a.drop_ptr::<R>(outs[i], true)
    }
    bb((&a.count, &a.ext, &a.live));
    stats.discard += nanos(t);
    if verify && BATCH > 1 {
        a.check()
    }
}
fn retire<const R: bool>(a: &mut Arena, paths: &[NodePath], stats: &mut M, n: usize, verify: bool) {
    for p in
        paths
            .iter()
            .cycle()
            .skip(n * 8 % paths.len().max(1))
            .take(if cfg!(all_old) && !verify {
                paths.len()
            } else {
                8
            })
    {
        a.reset();
        let out = a.copy::<R>(ROOT, true, &p.route);
        bb(out);
        let t = Instant::now();
        a.drop_ptr::<R>(ROOT, true);
        bb((&a.count, &a.ext, &a.live));
        stats.old += nanos(t);
        stats.old_n += 1;
        if verify {
            a.validate::<R>(ROOT, out, &p.route, p.at, true)
        }
        a.drop_ptr::<R>(out, true);
        if verify {
            a.empty()
        }
        a.restore();
    }
    // last owner of the original tree
    a.reset();
    let t = Instant::now();
    a.drop_ptr::<R>(ROOT, true);
    bb((&a.count, &a.ext, &a.live));
    stats.final_ += nanos(t);
    a.empty();
    a.restore()
}
fn bench(t: &Tree, lang: &str, rounds: usize, id: usize) {
    let mut all = Arena::new::<false>(t);
    let mut roots = Arena::new::<true>(t);
    let batches = t.edits.chunks(BATCH);
    let mut measured: Vec<(M, M)> = Vec::new();
    for round in 0..=rounds {
        let mut x = M::default();
        let mut y = M::default();
        let verify = round == 0;
        for (b, paths) in batches.clone().enumerate() {
            if (b + round + t.id as usize + id) % 2 == 0 {
                batch::<false>(&mut all, paths, &mut x, verify);
                batch::<true>(&mut roots, paths, &mut y, verify);
            } else {
                batch::<true>(&mut roots, paths, &mut y, verify);
                batch::<false>(&mut all, paths, &mut x, verify);
            }
        }
        all.check();
        roots.check();
        if (round + t.id as usize + id) % 2 == 0 {
            retire::<false>(&mut all, &t.edits, &mut x, round, verify);
            retire::<true>(&mut roots, &t.edits, &mut y, round, verify);
        } else {
            retire::<true>(&mut roots, &t.edits, &mut y, round, verify);
            retire::<false>(&mut all, &t.edits, &mut x, round, verify);
        }
        if !verify {
            measured.push((x, y));
        }
    }
    for (i, (x, y)) in measured.iter().enumerate() {
        assert!(y.words >= x.words && y.counts <= x.counts);
        println!(
            "{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{}",
            lang,
            t.id,
            i,
            t.edits.len(),
            x.old_n,
            x.build,
            y.build,
            x.discard,
            y.discard,
            x.old,
            y.old,
            x.final_,
            y.final_,
            x.words,
            y.words,
            x.counts,
            y.counts,
            x.top,
            y.top
        );
    }
}
fn main() {
    let args: Vec<_> = std::env::args().collect();
    let rounds = args[1].parse().unwrap();
    let id = args[2].parse().unwrap();
    let limit = args[3].parse().unwrap();
    println!(
        "lang,file,round,edits,nold,build1,build2,discard1,discard2,old1,old2,final1,final2,words1,words2,counts1,counts2,top1,top2"
    );
    for l in ["rust", "typescript", "python"] {
        let v = fs::read(format!("{}.bin", l)).unwrap();
        let a: Vec<u32> = v
            .chunks_exact(4)
            .map(|q| u32::from_ne_bytes(q.try_into().unwrap()))
            .collect();
        let mut start = 0;
        let mut i = 0;
        while start < a.len() && i < limit {
            let t = Tree::load(&a, &mut start);
            bench(&t, l, rounds, id);
            i += 1;
        }
        eprintln!("{} {}", l, i)
    }
}
