//! A built block with an empty body closes the indent it opened: `finish`
//! asserts the depth returned to zero, and that assertion only runs in a
//! debug build.

use semmetree_core::prepare::RenderContext;
use semmetree_core::render::SourceTable;

use semmetree_python::render::options;
use semmetree_python::render::node::{
    render_node_parts, AnyNode, BlockNode, RenderRoot, SuiteBlockNode,
};

struct NoSources;
impl SourceTable for NoSources {
    fn source_of(&self, _: semmetree_core::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        None
    }
}

#[test]
fn an_empty_suite_block_closes_the_indent_it_opened() {
    let options = options::defaults();
    let ctx = RenderContext::new(&options, &NoSources);
    let block = BlockNode::new(None, Vec::new(), None);
    let suite = SuiteBlockNode::new(None, ::semmetree_core::SlotValue::Node(block));
    let root: RenderRoot = ::semmetree_core::SlotValue::Node(AnyNode::SuiteBlock(suite));
    let (_, rendered) = render_node_parts(root, &ctx).expect("render");
    assert!(!String::from_utf8_lossy(&rendered).contains('\u{FDD0}'));
}
