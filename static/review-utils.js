/* Pure helpers shared by the viewer and regression tests. */
(function(root){
 'use strict';
 function parseIdList(text){return [...new Set(String(text).replace(/\bID\s*[:：#]?\s*/gi,'').split(/[\s,;，、；\[\]"'“”‘’]+/).map(v=>v.replace(/^#+/,'').trim()).filter(Boolean))];}
 function matchIdList(tracks,ids){const wanted=new Set(ids);return tracks.filter(t=>wanted.has(String(t.label))||wanted.has(String(t.id)));}
 function missingIdList(tracks,ids){const available=new Set(tracks.flatMap(t=>[String(t.label),String(t.id)]));return ids.filter(id=>!available.has(id));}
 function sceneName(name){const match=String(name).match(/\d{8}_\d{6}_\d{6}_\d{10}/);if(match)return match[0];return String(name).split(/[\\/]/).filter(Boolean).at(-1)?.replace(/^Scene_/i,'')||String(name);}
 function compareTracks(a,b){return String(a.label).localeCompare(String(b.label),undefined,{numeric:true,sensitivity:'base'})||String(a.id).localeCompare(String(b.id));}
 function classGroups(classes,tracks,query){
  query=String(query).trim().toLowerCase();const numeric=/^\d+$/.test(query);
  return classes.map(cls=>{const all=tracks.filter(t=>t.class===cls.name),nameMatches=!numeric&&cls.name.toLowerCase().includes(query);
   const filtered=all.filter(t=>!query||nameMatches||String(t.label).toLowerCase().startsWith(query)).sort(compareTracks);
   return {cls,tracks:all,filtered};}).filter(g=>g.tracks.length&&(!query||g.filtered.length||(!numeric&&g.cls.name.toLowerCase().includes(query))));
 }
 function checkedSummary(classes,tracks,checked){
  const groups=classes.map(cls=>{const matches=tracks.filter(t=>t.class===cls.name&&checked.has(t.id)).sort(compareTracks);return {name:cls.name,tracks:matches,tags:matches.reduce((n,t)=>n+new Set(t.frames).size,0)};}).filter(g=>g.tracks.length);
  const all=groups.flatMap(g=>g.tracks).sort(compareTracks);return {groups,tracks:all,tags:groups.reduce((n,g)=>n+g.tags,0)};
 }
 function annotationText(o){
  const values=o.raw?.classValues;
  const rows=Array.isArray(values)?values.filter(v=>v&&v.name!=null&&Object.hasOwn(v,'value')).map(v=>`${v.name} : ${typeof v.value==='object'?JSON.stringify(v.value):String(v.value??'')}`):[];
  return `${o.class} · ID ${o.label}\n${rows.length?rows.join('\n'):'No attribute'}`;
 }
 function trajectorySegments(centers){
  const ordered=(centers||[]).filter(v=>Number.isFinite(v.frame)&&Array.isArray(v.center)&&v.center.length===3&&v.center.every(Number.isFinite)).slice().sort((a,b)=>a.frame-b.frame);
  const points=[];for(let i=1;i<ordered.length;i++)points.push(...ordered[i-1].center,...ordered[i].center);return points;
 }
 function heightColor(z,threshold,bottom,top){return z>=threshold?top:bottom;}
 function edgeExtensionSegments(size,span,includeHeight=false){
  const positions=[],dash=.18,step=.5;
  for(let axis=0;axis<(includeHeight?3:2);axis++){const others=[0,1,2].filter(v=>v!==axis);
   for(const a of [-1,1])for(const b of [-1,1])for(let start=-span;start<span;start+=step){
    const p=[0,0,0],q=[0,0,0];p[others[0]]=q[others[0]]=a*size[others[0]]/2;p[others[1]]=q[others[1]]=b*size[others[1]]/2;p[axis]=start;q[axis]=Math.min(span,start+dash);positions.push(...p,...q);
   }
  }return positions;
 }
 function subviewSlice(points,size,axis){
  const positions=[],colors=[],indices=[],half=size[axis]/2,epsilon=1e-6;
  for(let i=0;i<points.indices.length;i++){
   if(Math.abs(points.positions[i*3+axis])>half+epsilon)continue;
   positions.push(...points.positions.slice(i*3,i*3+3));colors.push(...points.colors.slice(i*3,i*3+3));indices.push(points.indices[i]);
  }
  return {positions,colors,indices};
 }
 function boxPoints(source,m,size,margin=.6){
  const inside=[],positions=[],colors=[],indices=[],half=size.map(n=>n/2),eps=1e-6;
  for(let i=0;i<source.count;i++){
   const x=source.getX(i),y=source.getY(i),z=source.getZ(i),lx=m[0]*x+m[4]*y+m[8]*z+m[12],ly=m[1]*x+m[5]*y+m[9]*z+m[13],lz=m[2]*x+m[6]*y+m[10]*z+m[14];
   const contained=Math.abs(lx)<=half[0]+eps&&Math.abs(ly)<=half[1]+eps&&Math.abs(lz)<=half[2]+eps;
   if(contained)inside.push(i);
   if(Math.abs(lx)<=half[0]+margin&&Math.abs(ly)<=half[1]+margin&&Math.abs(lz)<=half[2]+margin){indices.push(i);positions.push(lx,ly,lz);colors.push(...(contained?[1,0,0]:[.09,.15,.9]));}
  }
  return {inside,count:inside.length,positions,colors,indices};
 }
 function boxPointMembership(source,m,size){
  const inside=[],half=size.map(n=>n/2),eps=1e-6;
  for(let i=0;i<source.count;i++){
   const x=source.getX(i),y=source.getY(i),z=source.getZ(i);
   const lx=m[0]*x+m[4]*y+m[8]*z+m[12],ly=m[1]*x+m[5]*y+m[9]*z+m[13],lz=m[2]*x+m[6]*y+m[10]*z+m[14];
   if(Math.abs(lx)<=half[0]+eps&&Math.abs(ly)<=half[1]+eps&&Math.abs(lz)<=half[2]+eps)inside.push(i);
  }
  return {inside,count:inside.length};
 }
 const utils={subviewSlice,parseIdList,matchIdList,missingIdList,sceneName,compareTracks,classGroups,checkedSummary,annotationText,trajectorySegments,heightColor,edgeExtensionSegments,boxPoints,boxPointMembership};if(typeof module!=='undefined'&&module.exports)module.exports=utils;else root.ReviewUtils=utils;
})(typeof window!=='undefined'?window:globalThis);
