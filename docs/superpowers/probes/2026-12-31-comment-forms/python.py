# Compares each changed file with its source by CPython's own syntax tree. python3 python.py <output folder of place.mjs>
import ast,json,os,sys
D=os.path.join(sys.argv[1],''); rows=json.load(open(D+'rows.json')); memo={}; ok=0; bad=[]
for r in rows:
    if r['f'] not in memo: memo[r['f']]=ast.dump(ast.parse(open(r['f']).read()))
    try: same=ast.dump(ast.parse(open(D+str(r['id'])+'.txt').read()))==memo[r['f']]
    except SyntaxError as e: same=False; r['e']=str(e)
    if same: ok+=1
    else: bad.append(r)
print('python: same code',ok,'of',len(rows),bad[:5])
