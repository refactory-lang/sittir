import { createRequire } from 'node:module';

const requireTypes = createRequire(new URL('../../../../packages/types/package.json', import.meta.url));
const ts = requireTypes('typescript');
const K = ts.SyntaxKind;
const comparisons = new Map([
	[K.EqualsEqualsEqualsToken, 'eq'],
	[K.ExclamationEqualsEqualsToken, 'eq'],
	[K.LessThanToken, 'lt'],
	[K.LessThanEqualsToken, 'lte'],
	[K.GreaterThanToken, 'gt'],
	[K.GreaterThanEqualsToken, 'gte']
]);

function unwrap(expr) {
	while (ts.isParenthesizedExpression(expr)) expr = expr.expression;
	return expr;
}

function method(expr) {
	if (!ts.isCallExpression(expr) || expr.questionDotToken || expr.typeArguments) return;
	const access = expr.expression;
	if (!ts.isPropertyAccessExpression(access) || access.questionDotToken || !ts.isIdentifier(access.name)) return;
	return { owner: unwrap(access.expression), name: access.name.text, args: expr.arguments };
}

function parameter(arrow, fail) {
	if (
		!ts.isArrowFunction(arrow) ||
		arrow.modifiers ||
		arrow.typeParameters ||
		arrow.type ||
		arrow.parameters.length !== 1 ||
		ts.isBlock(arrow.body)
	) {
		fail(arrow, 'expected a synchronous one-parameter expression arrow');
	}
	const p = arrow.parameters[0];
	if (!ts.isIdentifier(p.name) || p.type || p.questionToken || p.dotDotDotToken || p.initializer)
		fail(p, 'expected a single untyped parameter name');
	return p.name.text;
}

function lower(arrow, fail, captures, enclosing = []) {
	const name = parameter(arrow, fail);
	const scope = [...enclosing, name];
	const self = (expr) => ts.isIdentifier(expr) && expr.text === name;
	const slot = (expr) =>
		ts.isPropertyAccessExpression(expr) &&
		!expr.questionDotToken &&
		ts.isIdentifier(expr.name) &&
		self(unwrap(expr.expression));

	function value(expr, domain) {
		const x = unwrap(expr);
		if (ts.isIdentifier(x) && !scope.includes(x.text)) {
			if (['arguments', 'eval', 'undefined', 'NaN', 'Infinity'].includes(x.text)) fail(x, 'expected a lexical value');
			captures.add(x.text);
			return x.text;
		}
		if (domain === 'pattern' && ts.isRegularExpressionLiteral(x)) return x.getText();
		if (domain === 'count' && ts.isNumericLiteral(x) && Number.isSafeInteger(Number(x.text))) return x.getText();
		if (domain === 'field' && (ts.isStringLiteralLike(x) || x.kind === K.TrueKeyword || x.kind === K.FalseKeyword))
			return x.getText();
		fail(x, 'expected a literal or a captured scalar identifier');
	}

	function target(expr) {
		const x = unwrap(expr);
		if (slot(x)) return { text: x.getText(), domain: 'field' };
		const call = method(x);
		if (call && slot(call.owner)) {
			if (call.name === 'count' && !call.args.length) return { text: x.getText(), domain: 'count' };
			if (call.name === 'at' && call.args.length === 1) {
				const i = unwrap(call.args[0]);
				const n = ts.isPrefixUnaryExpression(i) && i.operator === K.MinusToken ? i.operand : i;
				if (ts.isNumericLiteral(n) && Number.isSafeInteger(Number(n.text)))
					return { text: x.getText(), domain: 'field' };
			}
		}
		fail(x, 'expected a field, field.at(integer) or field.count() on this parameter');
	}

	function compare(lhs, test, rhs) {
		const { text, domain } = target(lhs);
		if (domain !== 'count' && test !== 'eq' && test !== 'match') fail(lhs, 'ordering requires count()');
		if (domain === 'count' && test === 'match') fail(lhs, 'patterns require a text field');
		return text + '.' + test + '(' + value(rhs, test === 'match' ? 'pattern' : domain) + ')';
	}

	function condition(expr) {
		const x = unwrap(expr);
		if (ts.isPrefixUnaryExpression(x) && x.operator === K.ExclamationToken) return condition(x.operand) + '.not()';
		if (ts.isBinaryExpression(x)) {
			const op = x.operatorToken.kind;
			if (op === K.AmpersandAmpersandToken || op === K.BarBarToken) {
				return condition(x.left) + (op === K.AmpersandAmpersandToken ? '.and(' : '.or(') + condition(x.right) + ')';
			}
			const test = comparisons.get(op);
			if (!test) fail(x.operatorToken, 'unsupported operator or coercion');
			return compare(x.left, test, x.right) + (op === K.ExclamationEqualsEqualsToken ? '.not()' : '');
		}

		const call = method(x);
		if (!call) fail(x, 'expected a recorded test');
		const { owner, name: test, args } = call;
		if (test === 'some' && slot(owner) && args.length <= 1) {
			return owner.getText() + '.some(' + (args.length ? lower(unwrap(args[0]), fail, captures, scope) : '') + ')';
		}
		if (test === 'is' && (self(owner) || slot(owner)) && args.length === 1) {
			return owner.getText() + '.is(' + value(args[0], 'field') + ')';
		}
		if (test === 'not' && !args.length) return condition(owner) + '.not()';
		if ((test === 'and' || test === 'or') && args.length === 1)
			return condition(owner) + '.' + test + '(' + condition(args[0]) + ')';
		if (args.length === 1 && ['eq', 'match', 'lt', 'lte', 'gt', 'gte'].includes(test))
			return compare(owner, test, args[0]);
		fail(x, 'unsupported call in a recorded condition');
	}

	return name + ' => ' + condition(arrow.body);
}

function argument(node, expr, fail, checker) {
	const name = parameter(expr, fail);
	const body = unwrap(expr.body);
	if (ts.isBinaryExpression(body) && body.operatorToken.kind === K.EqualsEqualsToken) {
		const lhs = unwrap(body.left);
		const rhs = unwrap(body.right);
		if (
			!ts.isIdentifier(lhs) ||
			lhs.text !== name ||
			!checker ||
			!(ts.isStringLiteralLike(rhs) || ts.isIdentifier(rhs))
		) {
			fail(body, 'whole-text equality requires a checked text view and a string');
		}
		const string = (t) => !!(t.flags & ts.TypeFlags.StringLike);
		const text = checker.getTypeAtLocation(lhs).getProperty('$text');
		const hasText =
			text &&
			checker
				.getTypeOfSymbolAtLocation(text, lhs)
				.getCallSignatures()
				.some((sig) => !sig.parameters.length && string(sig.getReturnType()));
		const acceptsText = checker
			.getTypeAtLocation(node.expression)
			.getCallSignatures()
			.some(
				(sig) =>
					sig.parameters.length === 1 &&
					checker.getTypeOfSymbolAtLocation(sig.parameters[0], node).flags === ts.TypeFlags.String
			);
		if (!hasText || !acceptsText || !string(checker.getTypeAtLocation(rhs))) {
			fail(body, 'whole-text equality requires $text(), where(string) and a string operand');
		}
		return rhs.getText();
	}
	const captures = new Set();
	const predicate = lower(expr, fail, captures);
	const names = [...captures].join(', ');
	return names ? '((' + names + ') => ' + predicate + ')(' + names + ')' : predicate;
}

export function translate(source, fileName = 'query.mts', program) {
	const file = program?.getSourceFile(fileName) ?? ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
	if (program && program.getSourceFile(fileName)?.text !== source) throw new Error('expected the same checked source');
	const changes = [];
	function fail(node, reason) {
		const pos = file.getLineAndCharacterOfPosition(node.getStart(file));
		throw new SyntaxError(fileName + ':' + (pos.line + 1) + ':' + (pos.character + 1) + ' ' + reason);
	}
	if (file.parseDiagnostics.length)
		fail(file, ts.flattenDiagnosticMessageText(file.parseDiagnostics[0].messageText, '\n'));

	function visit(node) {
		if (ts.isCallExpression(node) && node.arguments.length) {
			const arg = node.arguments[0];
			const marker = source.slice(node.arguments.pos, arg.getStart(file));
			if (marker.includes('/* @sittir */')) {
				const call = method(node);
				if (
					marker.trim() !== '/* @sittir */' ||
					call?.name !== 'where' ||
					node.arguments.length !== 1 ||
					ts.isOptionalChain(node)
				) {
					fail(node, 'mark only the single arrow argument of a direct .where()');
				}
				const replacement = argument(node, unwrap(arg), fail, program?.getTypeChecker());
				changes.push([node.arguments.pos, arg.end, replacement]);
				visit(node.expression);
				return;
			}
		}
		ts.forEachChild(node, visit);
	}
	visit(file);
	let output = source;
	for (const [from, to, text] of changes.sort((a, b) => b[0] - a[0]))
		output = output.slice(0, from) + text + output.slice(to);
	return output;
}
