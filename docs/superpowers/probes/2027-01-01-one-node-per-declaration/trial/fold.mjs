import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const root = '/Users/pmouli/GitHub.nosync/refactory-lang/sittir';
const [lang, which, tag] = process.argv.slice(2);
const d = `${root}/scratchpad/keep-design/1980/${tag}`;
const g = JSON.parse(fs.readFileSync(`${root}/packages/${lang}/.smtree/src/grammar.json`, 'utf8'));
const R = g.rules, t0 = Date.now();
const ref = (r, n) => r && (r.type === 'SYMBOL' && r.name === n) || (r?.type === 'ALIAS' && r.content.name === n);
const users = (n) => Object.keys(R).filter((k) => JSON.stringify(R[k]).includes(`"name":"${n}"`));
const kindsOf = (r, out = []) => { if (r.type === 'CHOICE') r.members.forEach((m) => kindsOf(m, out)); else if (/^PREC|^FIELD/.test(r.type)) kindsOf(r.content, out); else if (r.type === 'SYMBOL') { const q = R[r.name]; if (r.name.startsWith('_') || g.supertypes.includes(r.name)) kindsOf(q, out); else out.push(r.name); } else if (r.type === 'ALIAS') kindsOf(r.content, out); else out.push('?' + (r.value ?? r.type)); return out; };
const into = (r, prefix) => r.type === 'SEQ' ? { ...r, members: [prefix, ...r.members] } : /^PREC/.test(r.type) ? { ...r, content: into(r.content, prefix) } : r.type === 'CHOICE' ? { ...r, members: r.members.map((m) => into(m, prefix)) } : { type: 'SEQ', members: [prefix, r] };
const drop = (n) => { for (const k of users(n)) { const w = (r) => { if (r?.type === 'CHOICE') { const keep = r.members.filter((m) => !(ref(m, n) || (/^PREC/.test(m.type) && ref(m.content, n)))); return { ...r, members: keep.map(w) }; } if (r?.members) return { ...r, members: r.members.map(w) }; if (r?.content) return { ...r, content: w(r.content) }; return r; }; R[k] = w(R[k]); } };
const optional = (c) => ({ type: 'CHOICE', members: [c, { type: 'BLANK' }] });
const report = [];
const A = { type: 'FIELD', name: 'attributes', content: { type: 'SYMBOL', name: '_attributes' } };
const Aopt = { type: 'CHOICE', members: [A, { type: 'BLANK' }] };
if (process.env.ITEMS) R._attributes = { type: 'REPEAT1', content: { type: 'SYMBOL', name: 'attribute_item' } };
if (process.env.ITEMS) {
	const hosts = ['_declaration_statement', '_declaration_statement_trait_item', '_declaration_statement_impl_item'];
	const out = new Set(['attribute_item', 'inner_attribute_item', 'empty_statement']);
	const names = new Set(hosts.flatMap((h) => R[h].members.flatMap((m) => m.type === 'SYMBOL' ? [m.name] : m.type === 'ALIAS' ? [m.content.name] : [])).filter((n) => !out.has(n)));
	const target = (n) => g.supertypes.includes(n) || R[n].type === 'CHOICE' && R[n].members.every((m) => m.type === 'SYMBOL') ? R[n].members.flatMap((m) => target(m.name)) : [n];
	const leaf = new Set([...names].flatMap(target));
	if (process.env.NOMACRO) leaf.delete('macro_invocation');
	for (const n of leaf) R[n] = into(R[n], Aopt);
	for (const h of hosts) R[h] = { ...R[h], members: R[h].members.filter((m) => m.name !== 'attribute_item') };
	if (process.env.STMT) {
		const opt = (r) => ({ type: 'SEQ', members: [Aopt, r] });
		const e = R.expression_statement; R.expression_statement = { ...e, members: e.members.map((m) => /^PREC/.test(m.type) ? { ...m, content: opt(m.content) } : m) };
		R.expression_statement_terminated = into(R.expression_statement_terminated, Aopt);
		const t = (r) => r.type === 'FIELD' && r.name === 'trailing_expression' ? opt(r) : r.members ? { ...r, members: r.members.map(t) } : r.content ? { ...r, content: t(r.content) } : r;
		for (const n of Object.keys(R).filter((n) => JSON.stringify(R[n]).includes('"name":"trailing_expression"'))) R[n] = t(R[n]);
	}
	report.push('items: ' + [...leaf].join(' '));
}
for (const wrapper of which.split(',').filter(Boolean)) {
	let body = R[wrapper]; while (/^PREC/.test(body.type)) body = body.content;
	const [first, inner, last] = body.members;
	const prefix = first.type === 'STRING' ? optional(first) : first.type === 'FIELD' && first.content.type === 'REPEAT1' ? optional(first) : first;
	const kinds = [...new Set(kindsOf(inner))];
	report.push(`${wrapper} -> ${kinds.join(' ')} | used by ${users(wrapper).join(' ')}`);
	const before = users(wrapper);
	if (process.env.MEMBER) {
		const sym = (name) => ({ type: 'SYMBOL', name });
		const shared = '_decorators'; R[shared] = { type: 'REPEAT1', content: { type: 'SYMBOL', name: 'decorator' } };
		const list = optional({ type: 'FIELD', name: 'attributes', content: sym(shared) });
		const at = process.env.MEMBER === 'copy'
			? kinds.map((k) => { R['_member_' + k] = into(R[k], list); return { type: 'ALIAS', content: sym('_member_' + k), named: true, value: k }; })
			: kinds.map((k) => { R[k] = into(R[k], list); return sym(k); });
		const members = process.env.TAIL ? at.map((m) => ({ type: 'SEQ', members: [m, last] })) : at;
		for (const h of before) R[h] = { ...R[h], members: R[h].members.flatMap((m) => (ref(m, wrapper) ? members : [m])) };
		delete R[wrapper];
		g.conflicts = g.conflicts.map((c) => c.filter((x) => x !== wrapper)).filter((c) => c.length > 0); g.supertypes = g.supertypes.filter((x) => x !== wrapper); g.inline = g.inline.filter((x) => x !== wrapper);
		continue;
	}
	for (const k of kinds) if (!k.startsWith('?')) { R[k] = into(R[k], prefix); if (last) { const tail = (r) => r.type === 'SEQ' ? { ...r, members: [...r.members, last] } : { ...r, content: tail(r.content) }; if (process.env.TAIL) R[k] = tail(R[k]); } }
	drop(wrapper);
	const left = users(wrapper).filter((k) => k !== wrapper);
	for (const k of left) { const w = (r) => ref(r, wrapper) ? inner : r?.members ? { ...r, members: r.members.map(w) } : r?.content ? { ...r, content: w(r.content) } : r; R[k] = w(R[k]); }
	if (wrapper === 'ambient_declaration' && process.env.GLOBAL) for (const h of before.filter((h) => R[h])) { if (JSON.stringify(R[h]).includes('_declaration_after_declare') || h === 'declaration') R[h] = { ...R[h], members: [...R[h].members, { type: 'SYMBOL', name: 'global_module_declaration' }] }; }
	delete R[wrapper];
	g.conflicts = g.conflicts.map((c) => c.filter((x) => x !== wrapper)).filter((c) => c.length > 0);
	g.supertypes = g.supertypes.filter((x) => x !== wrapper); g.inline = g.inline.filter((x) => x !== wrapper);
}
fs.mkdirSync(`${d}/src`, { recursive: true });
spawnSync('cp', ['-R', `${root}/packages/${lang}/.smtree/src/scanner.c`, `${root}/packages/${lang}/.smtree/src/tree_sitter`, `${d}/src/`]);
const added = []; let last = '';
while (Date.now() - t0 < 50000) {
	fs.writeFileSync(`${d}/grammar.json`, JSON.stringify(g));
	const r = spawnSync(`${root}/node_modules/.bin/tree-sitter`, ['generate', 'grammar.json'], { cwd: d, encoding: 'utf8' });
	last = (r.stdout ?? '') + (r.stderr ?? ''); if (r.status === 0) { last = 'generates'; break; }
	const m = last.match(/Add a conflict for these rules: (.*)/); if (!m) break;
	const c = [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]); if (added.some((a) => a.join() === c.join())) { last = 'repeated ' + c; break; }
	added.push(c); g.conflicts.push(c);
}
const states = (f) => Number(fs.readFileSync(f, 'utf8').slice(0, 4000).match(/STATE_COUNT (\d+)/)?.[1]);
console.log(`== ${tag}: ${last.slice(0, 900)} | +${added.length} conflicts | states ${states(`${root}/packages/${lang}/.smtree/src/parser.c`)} -> ${last === 'generates' ? states(`${d}/src/parser.c`) : '-'}\n   ${report.join('\n   ')}\n   ${added.map((a) => a.join('+')).join('; ')}`);
