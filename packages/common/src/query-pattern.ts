const CONSTRUCTS = /\\(?<reference>[1-9]\d*|k<[^>]*>)|\\.|\[(?:\\.|[^\]\\])*\]|\(\?(?:(?<ahead>[=!])|(?<behind><[=!])|(?<flags>[a-z-]+:))/gsu;

function unmatchedNatively(source: string): string | undefined {
	for (const { 0: spelled, groups } of source.matchAll(CONSTRUCTS)) {
		if (groups!.reference !== undefined) return `the back-reference ${spelled}`;
		if (groups!.ahead !== undefined) return `the look-ahead ${spelled}`;
		if (groups!.behind !== undefined) return `the look-behind ${spelled}`;
		if (groups!.flags !== undefined) return `the inline flag ${spelled}`;
	}
	return undefined;
}

export function patternRefusal(source: string): string | undefined {
	try {
		new RegExp(source, 'u');
	} catch (error) {
		return (error as SyntaxError).message;
	}
	const construct = unmatchedNatively(source);
	return construct === undefined ? undefined : `${construct} has no native equivalent`;
}
