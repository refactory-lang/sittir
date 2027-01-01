//! The trivia type of the nodes a test declares: a layout run, the one
//! trivia a read builds as a node, carries nothing and renders nothing; it
//! never crosses the boundary.

#[derive(Debug, Clone, PartialEq)]
pub struct NoTrivia;

impl semmetree_core::render::Render for NoTrivia {
    fn render(&self, _: &mut dyn semmetree_core::render::RenderSink) -> semmetree_core::render::RenderResult {
        Ok(())
    }
}

impl semmetree_core::trivia::TriviaSeam for NoTrivia {}

impl semmetree_core::prepare::Prepare for NoTrivia {
    fn prepare(&mut self, _: &semmetree_core::prepare::RenderContext<'_>) -> Result<(), semmetree_core::render::RenderError> {
        Ok(())
    }
}

impl semmetree_core::trivia::FromTriviaText for NoTrivia {
    fn from_text(_: semmetree_core::trivia::TriviaText) -> Self {
        NoTrivia
    }

    fn from_layout(_: semmetree_core::trivia::TriviaText) -> Option<Self> {
        Some(NoTrivia)
    }
}

semmetree_core::refuse_napi_codec!(NoTrivia);
