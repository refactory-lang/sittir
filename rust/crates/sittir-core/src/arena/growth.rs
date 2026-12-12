//! How a cost grows with the size of what it reads, for the tests that hold
//! a cost linear in that size.

use std::time::Duration;

/// The two sizes timed: four times the size multiplies a linear cost by
/// four and a quadratic one by sixteen.
const SIZES: [u32; 2] = [4_000, 16_000];

/// Asserts `time`, the cost of `what` at a size, grows linearly with the
/// size. The growth of five pairs, each a small run timed just before a
/// large one, is the least pair's: load steady across a pair cancels in its
/// ratio, and a quadratic cost multiplies every pair's by sixteen.
pub(crate) fn assert_linear(what: &str, mut time: impl FnMut(u32) -> Duration) {
    let [small, large] = SIZES;
    let (growth, small_time, large_time) = (0..5)
        .map(|_| {
            let (small_time, large_time) = (time(small), time(large));
            (large_time.as_secs_f64() / small_time.as_secs_f64(), small_time, large_time)
        })
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .expect("five pairs");
    eprintln!("{what}, the least growth of five pairs: {small} {small_time:?}, {large} {large_time:?}, growth {growth:.2}");
    assert!(growth < 8.0, "{what}: four times the size, {small} to {large}, multiplied the time by {growth:.2} ({small_time:?} to {large_time:?}): linear multiplies it by four, quadratic by sixteen");
}
