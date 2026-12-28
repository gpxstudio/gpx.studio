mod parse;
mod write;

pub use parse::*;
pub use write::*;

/// The attribute of a surface, highway, SAC scale or MTB scale that tells how many consecutive
/// points have the value, from the one it is written in: it is not repeated in the others. Without
/// it, the value is the one of its point only, as in the files written before it existed.
const RUN_LENGTH_ATTRIBUTE: &str = "len";
