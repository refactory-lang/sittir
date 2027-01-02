import rust from '@semmetree/rust';

const rs = await rust.createEngine();

export function attachDocComment() {
	const fn = rs.build.statement
		.function({
			visibilityModifier: 'pub',
			name: 'main',
			parameters: rs.build.parameters(),
			body: rs.build.block(),
		})
		.$trivia.with({ leading: [rs.build.lineComment.docOuter('Entry point.')] });

	return fn.$render();
}

export function commentAnEmptyBody() {
	return rs.build.statement
		.function({
			name: 'todo',
			parameters: rs.build.parameters(),
			body: rs.build.block().$trivia.with({ inner: [rs.build.lineComment(' TODO')] }),
		})
		.$render();
}
