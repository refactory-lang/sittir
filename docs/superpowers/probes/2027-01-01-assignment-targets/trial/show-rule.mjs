import fs from 'node:fs';
const [lang, ...names] = process.argv.slice(2);
const g = JSON.parse(fs.readFileSync(`packages/${lang}/.smtree/src/grammar.json`, 'utf8'));
const sh = (r) => { switch (r.type) { case 'STRING': return JSON.stringify(r.value); case 'PATTERN': return '/' + r.value.slice(0, 20) + '/'; case 'SYMBOL': return r.name; case 'BLANK': return 'ε'; case 'SEQ': return '(' + r.members.map(sh).join(' ') + ')'; case 'CHOICE': return '(' + r.members.map(sh).join('|') + ')'; case 'REPEAT': return sh(r.content) + '*'; case 'REPEAT1': return sh(r.content) + '+'; case 'FIELD': return r.name + ':' + sh(r.content); case 'ALIAS': return sh(r.content) + '→' + r.value; case 'PREC': case 'PREC_LEFT': case 'PREC_RIGHT': case 'PREC_DYNAMIC': return `${r.type.slice(4) || 'P'}[${r.value}]` + sh(r.content); default: return r.content ? sh(r.content) : r.type; } };
for (const n of names) console.log(`${lang}.${n} = ${g.rules[n] ? sh(g.rules[n]).slice(0, 900) : 'NONE'}\n`);
