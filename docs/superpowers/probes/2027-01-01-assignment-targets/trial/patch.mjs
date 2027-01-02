import fs from 'node:fs';
const [lang, out] = process.argv.slice(2);
const g = JSON.parse(fs.readFileSync(`packages/${lang}/.smtree/src/grammar.json`, 'utf8'));
const R = g.rules;
const sym = (name) => ({ type: 'SYMBOL', name });
const str = (value) => ({ type: 'STRING', value });
const choice = (...members) => ({ type: 'CHOICE', members });
const seq = (...members) => ({ type: 'SEQ', members });
const field = (name, content) => ({ type: 'FIELD', name, content });
const walk = (r, f) => { if (!r || typeof r !== 'object') return r; const n = f(r); if (n !== r) return n; if (r.members) return { ...r, members: r.members.map((m) => walk(m, f)) }; if (r.content) return { ...r, content: walk(r.content, f) }; return r; };
const setField = (rule, name, to) => { let hits = 0; R[rule] = walk(R[rule], (r) => r.type === 'FIELD' && r.name === name ? (hits++, field(name, to)) : r); if (!hits) throw new Error(`${rule}.${name}`); };
const names = (rule) => { const out = []; const w = (r) => r.type === 'CHOICE' ? r.members.forEach(w) : /^PREC/.test(r.type) ? (r.content.type === 'ALIAS' && r.content.value === 'identifier' ? out.push(r) : w(r.content)) : (r.type === 'SYMBOL' && r.name === 'identifier') || (r.type === 'ALIAS' && r.value === 'identifier') ? out.push(r) : undefined; w(R[rule]); return out; };
const sup = (name, rule) => { R[name] = rule; g.supertypes.push(name); };
const T = sym(process.env.LV === 'direct' ? 'lvalue_expression' : '_target');
if (lang === 'rust' || lang === 'go') {
	const u = R.unary_expression;
	const body = u.content;
	R.unary_expression_deref = { ...u, content: seq(field('operator', str('*')), field('argument', sym('_expression'))) };
	R.unary_expression_operator = { ...u, content: walk(body, (r) => r.type === 'CHOICE' && r.members.some((m) => m.value === '*') ? { ...r, members: r.members.filter((m) => m.value !== '*') } : r) };
	sup('unary_expression', choice(sym('unary_expression_deref'), sym('unary_expression_operator')));
}
if (lang === 'rust') {
	sup('_target', choice(...names('_expression_except_range'), sym('self'), walk(R._expression_except_range, (r) => r).members.find((m) => m.type === 'ALIAS' && m.content.name === 'scoped_identifier'), sym('field_expression'), sym('index_expression'), sym('parenthesized_expression'), sym('unary_expression_deref')));
	setField('compound_assignment_expr', 'left', T);
	{ const low = (m) => process.env.TPREC ? { type: 'PREC', value: Number(process.env.TPREC), content: m } : m; sup('_destructured', choice(...['tuple_expression', 'array_expression', 'struct_expression', 'call_expression'].map((n) => low(sym(n))))); }
	setField('assignment_expression', 'left', choice(T, sym('_destructured')));
}
if (lang === 'rust' && process.env.RTRAP) {
	g.externals.push(sym('_refused'));
	const ops = ['unary_expression_operator', 'binary_expression', 'type_cast_expression', 'reference_expression', 'range_expression'].filter((n) => R[n]).map(sym);
	const a = R.assignment_expression, c = R.compound_assignment_expr;
	R.assignment_expression = { ...a, content: choice(a.content, seq(choice(...ops), str('='), sym('_refused'))) };
	R.compound_assignment_expr = { ...c, content: choice(c.content, seq(choice(...ops), c.content.members[1], sym('_refused'))) };
}
if (lang === 'rust' && process.env.OPERAND) {
	const assigns = ['assignment_expression', 'compound_assignment_expr'];
	const all = R._expression_except_range.members;
	const rest = all.filter((m) => !assigns.includes(m.name));
	if (rest.length !== all.length - 2) throw new Error('rust assigns');
	sup('_operand', choice(...rest));
	R._expression_except_range = choice(sym('_operand'), ...assigns.map(sym));
	const to = (r) => r.type === 'SYMBOL' && r.name === '_expression' ? choice(sym('_operand'), sym('range_expression')) : r.type === 'SYMBOL' && r.name === '_expression_except_range' ? sym('_operand') : r;
	for (const n of ['unary_expression_deref', 'unary_expression_operator']) R[n] = walk(R[n], to);
	const plain = (r) => r.type === 'SYMBOL' && (r.name === '_expression' || r.name === '_expression_except_range') ? sym('_operand') : r;
	if (process.env.OPERAND !== 'unary') for (const n of ['binary_expression', 'type_cast_expression']) R[n] = walk(R[n], process.env.RANGEOPS ? to : plain);
	for (const n of ['call_expression', 'field_expression', 'index_expression', 'try_expression', 'await_expression']) { let first = true; R[n] = walk(R[n], (r) => first && r.type === 'SYMBOL' && (r.name === '_expression' || r.name === '_expression_except_range') ? (first = false, sym('_operand')) : r); if (first) throw new Error(n); }
	for (const n of Object.keys(R).filter((n) => /^range_expression_/.test(n))) R[n] = walk(R[n], plain);
	R.reference_expression && (R.reference_expression = walk(R.reference_expression, to));
	for (const n of Object.keys(R).filter((n) => /^reference_expression_/.test(n))) R[n] = walk(R[n], to);
}
if (lang === 'go') {
	sup('_target', choice(...names('_expression'), sym('selector_expression'), sym('index_expression'), sym('parenthesized_expression'), sym('unary_expression_deref')));
	setField('inc_statement', 'argument', T); setField('dec_statement', 'argument', T); setField('assignment_statement_compound', 'left', T);
	R._target_list = walk(R.expression_list, (r) => r.type === 'FIELD' ? field(r.name, T) : r);
	const list = { type: 'ALIAS', content: sym('_target_list'), named: true, value: 'expression_list' };
	setField('assignment_statement_plain', 'targets', list); setField('receive_statement_assign', 'targets', list);
	setField('range_clause_assign', 'key', T);
}
if (lang === 'java') {
	sup('_target', choice(sym('identifier'), sym('_reserved_identifier'), sym('field_access'), sym('array_access'), sym('parenthesized_expression')));
	setField('update_expression_prefix', 'argument', T); setField('update_expression_postfix', 'argument', T); setField('assignment_expression', 'left', T);
}
if (lang === 'typescript') { for (const r of ['update_expression_prefix', 'update_expression_postfix']) setField(r, 'argument', sym('_augmented_assignment_lhs')); }
if (lang === 'python') { sup('_target', choice(sym('identifier'), sym('keyword_identifier'), sym('subscript'), sym('attribute'), sym('parenthesized_pattern'))); setField('augmented_assignment', 'left', T); }
if (lang === 'csharp') {
	const alias = (n) => walk(R.lvalue_expression, (r) => r).members.find((m) => m.type === 'ALIAS' && m.value === n);
	if (process.env.LV === 'direct') { if (process.env.MOVE) { const moved = ['checked_expression', 'refvalue_expression', 'conditional_access_expression']; R.non_lvalue_expression.members = R.non_lvalue_expression.members.filter((m) => !moved.includes(m.name)); R.lvalue_expression.members.push(...moved.map(sym)); } }
	else if (process.env.LV === 'only') sup('_target', choice(sym('lvalue_expression')));
	else if (process.env.LV) sup('_target', choice(sym('lvalue_expression'), sym('parenthesized_expression'), sym('postfix_unary_expression_non_null'), sym('checked_expression'), sym('invocation_expression'), sym('refvalue_expression')));
	else sup('_target', choice(str('this'), sym('_simple_name_expression'), sym('member_access_expression'), sym('element_access_expression'), alias('pointer_indirection_expression'), alias('parenthesized_lvalue_expression'), sym('parenthesized_expression'), sym('postfix_unary_expression_non_null'), sym('checked_expression'), sym('invocation_expression'), sym('refvalue_expression')));
	const P = (process.env.PARTS ?? 'post,pre,split,left').split(',');
	if (P.includes('post')) setField('postfix_unary_expression_update', 'argument', T); if (P.includes('pre')) setField('prefix_unary_expression_update', 'argument', T);
	const E = a0(); function a0() { return R.assignment_expression.content.members[0].content; }
	const a = R.assignment_expression; const op = R._assignment_expression_operator;
	const binding = a.content.members[0].content.members.find((m) => m.type === 'ALIAS');
	if (P.includes('leftonly')) setField('assignment_expression', 'left', choice(T, binding, sym('tuple_expression')));
	if (P.includes('full')) {
		if (!g.externals.some((e) => e.name === '_refused')) g.externals.push(sym('_refused'));
		const has = (names) => names.filter((n) => R[n]).map(sym);
		const members = (n) => R[n].members.map((m) => (/^PREC/.test(m.type) ? m.content : m));
		const isTarget = new Set(['_simple_name_expression', 'member_access_expression', 'element_access_expression', 'parenthesized_expression', 'parenthesized_lvalue_expression', 'postfix_unary_expression', 'checked_expression', 'invocation_expression', 'refvalue_expression', 'conditional_access_expression', 'tuple_expression', 'this']);
		const key = (m) => m.type === 'ALIAS' || m.type === 'STRING' ? m.value : m.name;
		const refusedLeft = has((process.env.OPS ?? 'binary_expression,prefix_unary_expression,cast_expression,await_expression,is_expression,as_expression,range_expression,switch_expression,with_expression').split(','));
		const extra = process.env.EXTRA === '0' ? [] : has(['parenthesized_expression', 'postfix_unary_expression_non_null', 'checked_expression', 'invocation_expression', 'refvalue_expression']);
		R._target = choice(sym('lvalue_expression'), ...extra); if (!g.supertypes.includes('_target')) g.supertypes.push('_target');
		R.lvalue_expression = { ...R.lvalue_expression, members: R.lvalue_expression.members.filter((m) => m.name !== 'tuple_expression') };
		R.non_lvalue_expression.members.push(sym('tuple_expression'));
		R._parenthesized_lvalue_expression = R._parenthesized_lvalue_expression;
		const post = R.postfix_unary_expression_update, op2 = post.content ? post.content.members[1] : post.members[1];
		const refusedPost = R._primary_expression.members.filter((m) => !isTarget.has(key(/^PREC/.test(m.type) ? m.content : m)));
		const body = choice(seq(field('argument', T), op2), seq(choice(...refusedPost, sym('conditional_access_expression')), op2, sym('_refused')));
		if (process.env.POST === 'part') {
			const core = ['this', '_simple_name_expression', 'member_access_expression', 'element_access_expression', 'parenthesized_lvalue_expression'];
			const inner = (m) => (/^PREC/.test(m.type) ? m.content : m);
			const split = (n, name) => { const all = R[n].members; R[n] = { ...R[n], members: [...all.filter((m) => !core.includes(key(inner(m)))), sym(name)] }; return all.filter((m) => core.includes(key(inner(m)))); };
			const taken = split('lvalue_expression', '_target_primary');
			split('_primary_expression', '_target_primary');
			R._target_primary = choice(...taken); g.supertypes.push('_target_primary');
			const arg = field('argument', choice(sym('_target_primary'), ...extra));
			R.postfix_unary_expression_update = post.content ? { ...post, content: seq(arg, op2) } : seq(arg, op2);
			if (process.env.DIRECT) R._target = choice(sym('_target_primary'), R.lvalue_expression.members.find((m) => m.value === 'pointer_indirection_expression'), ...extra);
		} else if (process.env.POST !== '0') R.postfix_unary_expression_update = post.content ? { ...post, content: body } : body;
		const pre = R.prefix_unary_expression_update;
		R.prefix_unary_expression_update = walk(pre, (r) => r.type === 'FIELD' && r.name === 'argument' ? field('argument', T) : r);
		const operators = op.members.filter((m) => m.value !== '=');
		const right = a.content.members[2];
		const opt = has(['conditional_access_expression']);
		R.binary_expression_assignment = { ...a, content: choice(seq(field('left', choice(T, binding, ...opt, sym('tuple_expression'))), field('operator', str('=')), right), seq(choice(...refusedLeft), str('='), sym('_refused'))) };
		R.binary_expression_augmented = { ...a, content: choice(seq(field('left', choice(T, binding, ...opt)), field('operator', choice(...operators)), right), seq(choice(...refusedLeft, sym('tuple_expression')), choice(...operators), sym('_refused'))) };
		if (process.env.SPREAD) R.spread_element = { type: 'PREC_DYNAMIC', value: 1, content: R.spread_element };
		if (process.env.OPERAND) {
			R.binary_expression_assignment = { ...a, content: R.binary_expression_assignment.content.members[0] };
			R.binary_expression_augmented = { ...a, content: R.binary_expression_augmented.content.members[0] };
			const statement = R._expression_statement_expression.members.filter((m) => m.name !== 'assignment_expression');
			if (statement.length !== R._expression_statement_expression.members.length - 1) throw new Error('csharp statement');
			sup('_statement_operand', choice(...statement));
			R._expression_statement_expression = choice(sym('_statement_operand'), sym('assignment_expression'));
			R.non_lvalue_expression = { ...R.non_lvalue_expression, members: R.non_lvalue_expression.members.map((m) => m.name === '_expression_statement_expression' ? sym('_statement_operand') : m) };
			sup('_operand', R.expression);
			R.expression = choice(sym('_operand'), sym('assignment_expression'));
			const up = (r) => r.type === 'SYMBOL' && r.name === 'non_lvalue_expression' ? choice(r, sym('assignment_expression')) : r;
			for (const n of Object.keys(R)) if (!['_operand', 'expression'].includes(n)) R[n] = walk(R[n], up);
			const to = (r) => r.type === 'SYMBOL' && r.name === 'expression' ? sym('_operand') : r;
			for (const n of ['binary_expression', 'cast_expression', 'is_expression', 'as_expression', 'await_expression', 'prefix_unary_expression_operator', 'prefix_unary_expression_reference', 'range_expression']) if (R[n]) R[n] = walk(R[n], to);
			for (const n of ['conditional_expression', 'switch_expression', 'with_expression']) if (R[n]) { let first = true; R[n] = walk(R[n], (r) => first && r.type === 'SYMBOL' && r.name === 'expression' ? (first = false, sym('_operand')) : r); }
		}
		delete R._assignment_expression_operator; g.inline = g.inline.filter((n) => n !== '_assignment_expression_operator');
		sup('assignment_expression', choice(sym('binary_expression_assignment'), sym('binary_expression_augmented')));
	}
	if (P.includes('ops')) {
		const ops = (process.env.OPS ?? 'binary_expression,prefix_unary_expression,cast_expression,await_expression,is_expression,as_expression,conditional_expression,range_expression,switch_expression,with_expression,lambda_expression,ref_expression,throw_expression,assignment_expression').split(',').filter((n) => R[n]).map(sym);
		const good = { ...a.content, members: [field('left', choice(T, binding, sym('tuple_expression'))), a.content.members[1], a.content.members[2]] };
		const trap = { ...a.content, members: [choice(...ops), a.content.members[1], process.env.TRAP === 'refused' ? sym('_refused') : a.content.members[2]] };
		if (process.env.TRAP === 'refused' && !g.externals.some((e) => e.name === '_refused')) g.externals.push(sym('_refused'));
		R.assignment_expression = { ...a, content: choice(good, trap) };
	}
	if (P.includes('split')) {
	const form = (left, operator) => ({ ...a, content: seq(field('left', left), field('operator', operator), a.content.members[2]) });
	R.assignment_expression_plain = form(P.includes('left') ? choice(T, binding, sym('tuple_expression')) : E, str('='));
	R.assignment_expression_compound = form(P.includes('left') ? choice(T, binding) : E, { ...op, members: op.members.filter((m) => m.value !== '=') });
	delete R._assignment_expression_operator;
	sup('assignment_expression', choice(sym('assignment_expression_plain'), sym('assignment_expression_compound')));
	}
}
if (process.env.TPREC) for (const n of ['_target', '_target_primary']) if (R[n] && (n === '_target' || process.env.TPREC2)) R[n] = { ...R[n], members: R[n].members.map((m) => ({ type: 'PREC', value: Number(process.env.TPREC), content: /^PREC/.test(m.type) ? m.content : m })) };
if (lang === 'go') R._target.members.push(...['iota', 'nil', 'true', 'false'].map(sym));
if (process.env.FORM) {
	const swap = (from, to, only) => { for (const n of Object.keys(R)) if (!only || only.includes(n)) R[n] = walk(R[n], (r) => r.type === 'SYMBOL' && r.name === from ? sym(to) : r); };
	const move = (from, to) => { R[to] = R[from]; delete R[from]; swap(from, to); g.conflicts = g.conflicts.map((c) => c.map((x) => x === from ? to : x)); g.precedences = g.precedences.map((l) => l.map((e) => e.type === 'SYMBOL' && e.name === from ? sym(to) : e)); g.supertypes = g.supertypes.filter((x) => x !== from); };
	const drop = (n, rule) => { R[rule] = walk(R[rule], (r) => r.type === 'CHOICE' ? { ...r, members: r.members.filter((m) => !(m.type === 'SYMBOL' && m.name === n)) } : r); };
	const forms = { rust: ['assignment_expression', 'compound_assignment_expr'], go: ['assignment_statement_plain', 'assignment_statement_compound'], java: ['assignment_expression'], csharp: ['assignment_expression'], python: ['assignment_untyped', 'augmented_assignment'], typescript: ['assignment_expression', 'augmented_assignment_expression'] }[lang];
	const base = lang === 'python' ? 'binary_operator' : 'binary_expression';
	const named = [];
	if (lang !== 'typescript') { move(base, 'binary_expression_default'); named.push('binary_expression_default'); } else { named.push('binary_expression_default', 'binary_expression_in'); g.supertypes = g.supertypes.filter((x) => x !== 'binary_expression'); }
	const to = ['binary_expression_assignment', 'binary_expression_augmented'];
	forms.forEach((f, i) => { move(f, to[i]); named.push(to[i]); });
	const host = { rust: '_expression_except_range', java: 'expression', typescript: 'expression', csharp: 'non_lvalue_expression' }[lang];
	if (host) { for (const n of named) drop(n, host); R[host].members.push(sym('binary_expression')); }
	R.binary_expression = choice(...named.map(sym)); g.supertypes.push('binary_expression');
	if (lang === 'go' || lang === 'python') process.env.ALL && (R[lang === 'go' ? '_expression' : 'primary_expression'] = walk(R[lang === 'go' ? '_expression' : 'primary_expression'], (r) => r.type === 'SYMBOL' && r.name === 'binary_expression_default' ? sym('binary_expression') : r));
}
if (process.env.INLINE) { if (R._target) g.inline.push('_target'); if (process.env.INLINE === '2') g.inline.push('_primary_expression'); }
fs.mkdirSync(`${out}/src`, { recursive: true });
fs.writeFileSync(`${out}/grammar.json`, JSON.stringify(g));
