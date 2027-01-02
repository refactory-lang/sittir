"""show-rule.py <grammar.json> <rule ...>: a rule of a generated grammar.json on one line."""
import json,sys
g=json.load(open(sys.argv[1]))
def s(r):
    t=r['type']
    if t=='SYMBOL': return r['name']
    if t=='STRING': return repr(r['value'])
    if t in('CHOICE','SEQ'): return ('(' + (' | ' if t=='CHOICE' else ' ').join(map(s,r['members']))+')')
    if t=='ALIAS': return s(r['content'])+'=>'+r['value']
    if t=='FIELD': return r['name']+':'+s(r['content'])
    if 'content' in r: return (t[:5]+(str(r.get('value')) if 'value' in r else ''))+'['+s(r['content'])+']'
    return t
for n in sys.argv[2:]:
    print(n,'=',s(g['rules'][n])[:1500] if n in g['rules'] else None); print()
