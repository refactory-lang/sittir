// Use a log printed by publish-relative.mjs, or the saved CSV with both runs.
// node report-publication.mjs publication-samples.csv
import {readFileSync} from 'node:fs';
const lines=readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/);
let rows;
if(lines.some(l=>l.startsWith('ROOT '))){
  if(!lines.includes('ROOT_OK') || !lines.includes('ROLLBACK OK')) throw Error('incomplete run');
  rows=lines.filter(l=>l.startsWith('ROOT ')).map(l=>({run:0,...JSON.parse(l.slice(5))}));
} else {
  const header=lines.shift().split(',');
  rows=lines.map(l=>{
    const row={};
    l.split(',').forEach((s,i)=>{
      const k=header[i];
      if(s!=='') row[k]=k==='mode'?s:Number(s);
    });
    return row;
  });
}

function median(xs) {
  const a=xs.slice().sort((a,b)=>a-b);
  return (a[(a.length-1)>>1]+a[a.length>>1])/2;
}
function report(data) {
  const result=[];
  for(const run of new Set(data.map(x=>x.run))) for(const n of [800,6400]){
    const samples=data.filter(x=>x.run===run&&x.n===n);
    const byMode=mode=>samples.filter(x=>x.mode===mode).sort((a,b)=>a.round-b.round);
    const modes=samples.some(x=>x.mode==='packed')?['off','current','relative','packed']:['off','current','relative'];
    const count=modes.length===4?16:12;
    const off=byMode('off'),current=byMode('current');
    for(const x of samples) {
      if((x.handoffImmediate??0)!==0 || (x.arenaPublishCalls??0)!==Number(x.mode!=='off') ||
         (x.arenaMoveToOutputCalls??0)!==Number(x.mode==='current') ||
         (x.arenaFinishMovesCalls??0)!==0 ||
         (x.mode==='packed' && x.runs!==3)) throw Error('wrong path');
      x.withIndex=(x.build??0)+x.edit+x.first;
      x.drop=x.astDrop+(x.lastDrop??0);
      x.total=x.withIndex+x.repeat+x.idle+x.drop;
    }
    for(const mode of modes) {
      const lane=byMode(mode);
      if(lane.length!==count||lane.some((x,i)=>x.round!==i))throw Error('missing or duplicate round');
      for(const metric of ['build','edit','first','writer','switchAndDrop','schedule','commit','handoffImmediate','handoffMicrotask','repeat','idle','turns','astDrop','lastDrop','drop','withIndex','total']) {
        if(lane.every(x=>x[metric]===undefined))continue;
        if(lane.some(x=>!Number.isFinite(x[metric])))throw Error('incomplete metric '+metric);
        const times=lane.map(x=>x[metric]);
        const diff=control=>control.every(r=>Number.isFinite(r[metric]))
          ? median(times.map((v,i)=>v-control[i][metric])) : null;
        result.push({run,n,mode,metric,unit:/^(turns|handoffImmediate|handoffMicrotask)$/.test(metric)?'count':'ms',count,median:median(times),
          min:Math.min(...times),max:Math.max(...times),deltaOff:diff(off),deltaCurrent:diff(current)});
      }
    }
  }
  return result;
}

const summary=report(rows);
console.log(Object.keys(summary[0]).join(','));
for(const row of summary)console.log(Object.values(row).map(v=>typeof v==='number'?+v.toFixed(7):v).join(','));
