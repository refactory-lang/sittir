import type * as Rust from '@semmetree/rust';
import type { LayoutKindsRef } from '../../compiler/model/layout-kinds.ts';
import { rustCharLiteral, rustStringLiteral } from '../../util/string-literal.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';

export type RustItem = string | Rust.Expression.Bound;
export type RustType = string | Rust.Type.Bound;
export type RustStatement = Rust.Statement.Bound | Rust.Block.Bound | Rust.IfExpression.Bound | Rust.MatchExpression.Bound | Rust.ForExpression.Bound;

export const rustKit = (t: PinnedRustBuilders) => {
	const path = (qualifier: string, name: string) => t.qualifiedIdentifier({ qualifier, name });
	const path3 = (first: string, second: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: path(first, second), name });
	const path4 = (first: string, second: string, third: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: path3(first, second, third), name });
	const num = (value: number) => t.integerLiteral(String(value));
	const str = (text: string) =>
		t.stringLiteral({
			stringOpen: '"',
			elements: [
				...rustStringLiteral(text)
					.slice(1, -1)
					.matchAll(/\\u\{([0-9a-f]+)\}|\\(.)|([^\\]+)/g)
			].map(([, code, escaped, run]) =>
				code !== undefined
					? t.escapeSequence.unicodeBraced(`u{${code}}`)
					: escaped !== undefined
						? t.escapeSequence(escaped)
						: t.stringContent(run!)
			)
		});
	const char = (text: string) => {
		const [, code, escaped, plain] = /^'(?:\\u\{([0-9a-f]+)\}|\\(.)|(.))'$/su.exec(rustCharLiteral(text)) ?? [];
		if (code !== undefined) return t.charLiteral.escaped.unicodeBraced({ content: `u{${code}}` });
		return escaped !== undefined ? t.charLiteral.escaped.simple({ content: escaped }) : t.charLiteral.plain({ content: plain! });
	};
	const core = t.qualifiedIdentifier({ name: 'semmetree_core' });
	const inCore = (module: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: t.qualifiedIdentifier({ qualifier: core, name: module }), name });
	const coreMember = (module: string, type: string, name: string) =>
		t.qualifiedIdentifier({ qualifier: inCore(module, type), name });
	const inRoot = (name: string) => t.qualifiedIdentifier({ qualifier: core, name });
	const layoutKinds = (ref: LayoutKindsRef) =>
		'member' in ref
			? coreMember('layout_kinds', 'LayoutKinds', ref.member)
			: t.callExpression({
					function: coreMember('layout_kinds', 'LayoutKinds', 'from_bits'),
					arguments: t.arguments(num(ref.bits))
				});
	return { path, path3, path4, num, str, char, core, inCore, inRoot, coreMember, layoutKinds };
};

export const rustCodeOf = (t: PinnedRustBuilders, kinds: PinnedRustKinds) => {
	const kit = rustKit(t);
	const { path, num, inCore, inRoot, coreMember } = kit;

	const ofTrait = (type: RustType, trait: ReturnType<typeof inCore> | Rust.GenericType.Bound, name: string) => t.qualifiedIdentifier({ qualifier: t.bracketedType({ type, trait }), name });
	type Called =
		| string
		| ReturnType<typeof path>
		| ReturnType<typeof inCore>
		| ReturnType<typeof coreMember>
		| ReturnType<typeof ofTrait>
		| Rust.GenericFunction.Bound
		| Rust.FieldExpression.Bound;
	const call = (called: Called, ...[first, ...rest]: readonly RustItem[]) =>
		t.callExpression({ function: called, arguments: first === undefined ? t.arguments() : t.arguments(first, ...rest) });
	const at = (object: RustItem, property: string) => t.fieldExpression({ object, property });
	const on = (object: RustItem, method: string, ...args: RustItem[]) => call(at(object, method), ...args);
	const ref = (argument: RustItem) => t.referenceExpression.bare({ argument });
	const mutRef = (argument: RustItem) => t.referenceExpression.mut({ argument });
	const array = ([first, ...rest]: readonly RustItem[]) => (first === undefined ? t.arrayExpression.list() : t.arrayExpression.list(first, ...rest));
	const kindId = (id: number) => call(inCore('types', 'KindId'), num(id));
	const option = (name: string) => path('options', name);
	const some = (value: RustItem) => call('Some', value);
	const ok = () => call('Ok', kinds.UnitExpression);

	const done = (expression: RustItem) => t.expressionStatement.withSemi(expression);
	const tried = (expression: RustItem) => done(t.tryExpression(expression));
	const bind = (name: string, value: RustItem) => t.letDeclaration({ name, value });
	const block = (statements: readonly RustStatement[], trailingExpression?: RustItem) => t.block({ statements, ...(trailingExpression === undefined ? {} : { trailingExpression }) });
	const field = (name: string, value: RustItem) => t.fieldInitializer({ name, value });

	const mutable = (type: RustType) => t.referenceType({ exclusive: true, type });
	const shared = (type: RustType) => t.referenceType({ type });
	const generic = (type: string | ReturnType<typeof inCore> | ReturnType<typeof inRoot>, first: RustType | Rust.Lifetime.Bound, ...rest: (RustType | Rust.Lifetime.Bound)[]) => t.genericType({ type, typeArguments: [first, ...rest] });
	const held = (type: string | ReturnType<typeof inCore>) => generic(type, t.lifetime('_'));
	const dynSink = t.dynamicType(inCore('render', 'RenderSink'));
	const types = {
		kindId: inCore('types', 'KindId'),
		sink: mutable(dynSink),
		readSink: shared(dynSink),
		context: shared(held(inCore('prepare', 'RenderContext'))),
		renderError: inCore('render', 'RenderError'),
		renderResult: inCore('render', 'RenderResult'),
		prepared: generic('Result', kinds.UnitType, inCore('render', 'RenderError')),
		bytes: generic('Result', generic('Vec', kinds.U8Keyword), inCore('render', 'RenderError'))
	};
	const parameter = (name: string, type: RustType) => t.parameter({ name, type });

	return { ...kit, ofTrait, call, at, on, ref, mutRef, array, kindId, option, some, ok, done, tried, bind, block, field, mutable, shared, generic, held, types, parameter };
};
