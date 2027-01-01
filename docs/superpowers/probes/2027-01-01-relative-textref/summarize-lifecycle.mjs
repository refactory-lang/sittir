// Usage: node summarize-lifecycle.mjs [engine.csv relative.csv]
// Inputs are simple CSV (no quoted fields) or the corresponding stdout logs.
import { readFileSync } from 'node:fs';

function read(path, tag) {
  const lines = readFileSync(path,'utf8').trim().split(/\r?\n/);
  const raw = lines.filter(s=>s.startsWith(tag+' '));
  if (raw.length) {
    const builds = new Map(lines.filter(s=>s.startsWith('BUILD ')).map(s=>{
      const [,n,r,us] = s.split(' ');
      return [n+'/'+r,Number(us)];
    }));
    return raw.map(s=>{
      const row = JSON.parse(s.slice(tag.length+1));
      if (tag==='REL') row.indexUs = builds.get(row.n+'/'+row.round);
      return {run:tag,...row};
    });
  }
  const keys = lines.shift().split(',');
  return lines.map(line=>{
    const row={};
    for (const [i,s] of line.split(',').entries()) {
      if(!s) continue;
      const k=keys[i];
      row[k] = k==='digest' || k==='run' ? s : k==='on' ? s==='true' : Number(s);
    }
    return row;
  });
}

function summarize(data, relative=false) {
  const med = xs => {
    const v = [...xs].sort((a,b)=>a-b);
    return (v[(v.length-1)>>1] + v[v.length>>1])/2;
  };
  const groups = new Map();
  for (const sample of data) {
    const row = {...sample};
    const key = row.run + '/' + row.n;
    if (!groups.has(key)) groups.set(key,new Map());
    const group = groups.get(key);
    const trial = row.pair ?? row.round;
    if (!group.has(trial)) group.set(trial,[]);
    const pair = group.get(trial);
    if (pair[Number(row.on)]) throw Error('duplicate pair member');
    pair[Number(row.on)] = row;
    if (relative) continue;
    for (const prefix of ['now','repeat','pending','search','ready','force','fresh','reverse']) {
      if (row[prefix+'Live'] !== 0) throw Error('arena still live');
    }
    if ((row.nowPrintMoveCalls ?? 0) !== Number(row.on)) throw Error('unexpected publication');
    row.manual = row.pendingViews + row.pendingRead;
    row.immediate1 = row.nowEditAndPrint + row.nowReleaseThroughFence + (row.nowAfterDrain ?? 0);
    row.immediate2 = row.repeatEditAndPrint + row.again + row.repeatReleaseThroughFence + (row.repeatAfterDrain ?? 0);
    for (let n=1;n<=4;n++) {
      const p = 'gap'+n;
      if (row[p+'Live'] === undefined) continue;
      if (row[p+'Live'] !== 0) throw Error('arena still live after spaced prints');
      let cost = row[p+'EditAndPrint'] + (row[p+'IdleDrain'] ?? 0)
        + row[p+'ReleaseThroughFence'] + (row[p+'AfterDrain'] ?? 0);
      for (let i=1;i<n;i++) cost += row[p+'Again'+i] + (row[p+'Pause'+i+'Drain'] ?? 0);
      row['spaced'+n] = cost;
    }
  }
  const fields = relative ? [
    'indexUs','edit','first','repeat','first128','repeat128','scan','release',
    'rootSwaps','firstBytesWritten','repeatBytesWritten','planVisits','repeatPlanVisits'
  ] : [
    'janPrint','janRepeat','janReverse','janAlternate','freshParse','nowEdit','nowPrint','nowPrintPublish',
    'nowPrintMove','nowPrintMoveRoots','pendingViews','pendingRead','pendingReadAgain','manual',
    'query','queryFinish','queryFinishCalls','queryAgain','finishRoot','idleDrain','idleDrainCalls',
    'idleDrainMax','idleToLast','nowRelease','nowFenceNativeRelease','nowReleaseThroughFence',
    'nowAfterDrain','readyReleaseThroughFence','forceReleaseThroughFence','immediate1','immediate2',
    'spaced1','spaced2','spaced3','spaced4'
  ];
  const summary = [];
  for(const [group,samples] of groups) {
    const [run,n] = group.split('/');
    const pairs = [...samples.values()];
    if (pairs.some(([a,b])=>!a || !b || a.digest !== b.digest)) throw Error('missing pair or different output');
    for (const metric of fields) {
      if (!pairs.some(([a,b])=>metric in a || metric in b)) continue;
      const off = pairs.map(([a])=>a[metric] ?? 0);
      const on = pairs.map(([,b])=>b[metric] ?? 0);
      const delta = on.map((v,i)=>v-off[i]);
      const ratio = off.every(v=>v>0) ? med(on.map((v,i)=>v/off[i])) : null;
      const unit = /Calls$|Roots$|^rootSwaps$|[vV]isits$/.test(metric) ? 'count'
        : metric.endsWith('BytesWritten') ? 'bytes' : relative ? 'us' : 'ms';
      summary.push({run,n,metric,unit,off:med(off),on:med(on),delta:med(delta),ratio,
        slower:delta.filter(x=>x>0).length, pairs:pairs.length});
    }
  }
  return summary;
}

const engine = read(process.argv[2] ?? 'lifecycle-engine.csv','ENGINE');
const model = read(process.argv[3] ?? 'lifecycle-relative.csv','REL');
console.log('run,n,metric,unit,off,on,delta,ratio,slower,pairs');
for (const result of [...summarize(engine), ...summarize(model,true)]) {
  console.log(Object.values(result).map(v=>typeof v==='number'?+v.toFixed(6):v).join(','));
}
