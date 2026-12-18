/* Pure geometry policy shared by Review and QA; no DOM or network access. */
(function(root){
'use strict';
// v36 fast path: index BOX AABBs, scan points once, retain exact XYZ containment.
// The grid has bounded memory; unusually large boxes use an uncapped exact fallback.
function boxPresence(source,objects,E,stats={}){
 const cell=4,eps=1e-6,grid=new Map(),large=[],out={},prepared=[];let entries=0,remaining=objects.length,valid=0;
 stats.points=0;stats.tests=0;stats.gridEntries=0;
 for(const o of objects){
  const box=new E.Object3D();box.position.set(...o.center);box.rotation.set(...o.rotation,'XYZ');box.updateMatrixWorld(true);
  const w=box.matrixWorld.elements,m=box.matrixWorld.clone().invert().elements,h=o.size.map(v=>v/2),lo=[],hi=[];
  for(let a=0;a<3;a++){const extent=Math.abs(w[a])*(h[0]+eps)+Math.abs(w[a+4])*(h[1]+eps)+Math.abs(w[a+8])*(h[2]+eps);lo[a]=o.center[a]-extent;hi[a]=o.center[a]+extent;}
  if(![...lo,...hi,...h,...m].every(Number.isFinite)||h.some(v=>v<=0))throw Error('Invalid BBOX geometry');
  const p={id:o.id,m,h,lo,hi,found:false};prepared.push(p);out[o.id]={has:false,count:0,minDistance:null};
  const a=lo.map(v=>Math.floor(v/cell)),b=hi.map(v=>Math.floor(v/cell)),cells=(b[0]-a[0]+1)*(b[1]-a[1]+1)*(b[2]-a[2]+1);
  if(cells>4096||entries+cells>200000){large.push(p);continue;}entries+=cells;
  for(let x=a[0];x<=b[0];x++)for(let y=a[1];y<=b[1];y++)for(let z=a[2];z<=b[2];z++){const key=`${x},${y},${z}`;let bucket=grid.get(key);if(!bucket)grid.set(key,bucket=[]);bucket.push(p);}
 }
 stats.gridEntries=entries;
 for(let i=0;i<source.count;i++){
  const x=source.getX(i),y=source.getY(i),z=source.getZ(i);stats.points++;
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))continue;valid++;
  const bucket=grid.get(`${Math.floor(x/cell)},${Math.floor(y/cell)},${Math.floor(z/cell)}`);
  for(let pool=0;pool<2;pool++)for(const p of (pool?large:bucket||[])){
   if(p.found)continue;const {lo,hi,m,h}=p;
   if(x<lo[0]||x>hi[0]||y<lo[1]||y>hi[1]||z<lo[2]||z>hi[2])continue;stats.tests++;
   if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<=h[0]+eps&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<=h[1]+eps&&Math.abs(m[2]*x+m[6]*y+m[10]*z+m[14])<=h[2]+eps){p.found=true;remaining--;out[p.id]={has:true,count:1,minDistance:Math.hypot(x,y)};}
  }
  if(!remaining)break;
 }
 if(!valid)throw Error('PCD không có điểm hợp lệ');return out;
}
const api={scan:boxPresence};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SpatialPresence=api;
})(typeof window!=='undefined'?window:globalThis);
