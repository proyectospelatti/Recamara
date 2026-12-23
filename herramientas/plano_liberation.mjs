import * as T from '../src/liberation/terreno.js';
import { writeFileSync } from 'node:fs';
const t0=performance.now();T.build();console.log('ms',performance.now()-t0|0);
const n=1024,o=new Float32Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=(i+.5)*2-1024,z=(j+.5)*2-1024,k=(j*n+i)*4;o[k]=T.height(x,z);o[k+1]=T.forest(x,z);o[k+2]=T.shore(x,z);o[k+3]=T.lakeAt(x,z)}
writeFileSync('/tmp/plano.bin',Buffer.from(o.buffer));writeFileSync('/tmp/plano.json',JSON.stringify({sectors:T.sectors,roads:T.roadLines,lakes:T.lakes}));
for(const r of T.roadLines){let m=0,L=0;for(let i=1;i<r.line.length;i++){const a=r.line[i-1],b=r.line[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);L+=d;m=Math.max(m,Math.abs(b[2]-a[2])/d)}
 let wet=r.line.filter(p=>T.height(p[0],p[1])<1||T.lakeAt(p[0],p[1])<1).length;console.log(r.name,Math.round(L)+'m','pend max',(m*100).toFixed(1)+'%','mojados',wet)}
console.log(T.sectors.map(s=>s.id+' y'+s.y.toFixed(1)+' costa '+T.shore(s.x,s.z).toFixed(0)).join('\n'));
