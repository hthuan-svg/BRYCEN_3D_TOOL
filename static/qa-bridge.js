/* Adapt the v36 QA engine to original scene IDs and raw frame indices. */
(function(root){
'use strict';
const stable=value=>JSON.stringify(canonical(value));
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
async function digest(value){const bytes=new TextEncoder().encode(stable(value)),hash=await root.crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
function remap(report,tracks){const out=JSON.parse(JSON.stringify(report));for(const w of out.warnings)for(const obj of w.objects){let t=tracks.find(t=>t.id===obj.id&&t.class===obj.class&&String(t.label)===obj.label);if(!t){const candidates=tracks.filter(t=>t.class===obj.class&&String(t.label)===obj.label);if(candidates.length!==1)return null;t=candidates[0];}obj.id=t.id;}return out;}
async function scan(source,engine,onProgress=()=>{}){
 const rows=[],objects=new Map(),byId=new Map(),frameSet=new Set(source.frame_order),sourceFrames=new Map();let counter=0;
 const unique=new Map();for(const entry of source.frames)for(const o of entry.objects)if(!unique.has(String(o.id)))unique.set(String(o.id),{object:o,frame:entry.frame});
 const ordered=[...unique.values()].sort((a,b)=>String(a.object.label).localeCompare(String(b.object.label),undefined,{numeric:true})||a.object.class.localeCompare(b.object.class)||a.frame-b.frame||stable([a.object.center,a.object.size]).localeCompare(stable([b.object.center,b.object.size]))||String(a.object.id).localeCompare(String(b.object.id)));
 for(const {object:o} of ordered){counter++;byId.set(String(o.id),counter);objects.set(counter,{id:String(o.id),label:String(o.label),class:o.class});}
 for(const [entryIndex,entry] of source.frames.entries()){
  for(const o of entry.objects){
   const key=String(o.id);
   const contour={size3D:Object.fromEntries(['x','y','z'].map((k,i)=>[k,o.size[i]])),center3D:Object.fromEntries(['x','y','z'].map((k,i)=>[k,o.center[i]])),rotation3D:Object.fromEntries(['x','y','z'].map((k,i)=>[k,o.rotation[i]]))};
   const classValues=Object.entries(o.attributes||{}).map(([name,value])=>({name,value}));
   const start=rows.length;engine.toRows({instances:[{trackName:key,className:o.class,contour,classValues}]},String(entry.frame)+'.json',rows);
   rows[start].ID=byId.get(key);
   sourceFrames.set(key+'|'+entry.frame,{label:String(o.label),class:o.class,size:o.size,center:o.center,rotation:o.rotation,attributes:o.attributes||{}});
  }
  if(entryIndex%100===0)onProgress('reading',Math.round(50*entryIndex/Math.max(1,source.frames.length)));
 }
 onProgress('checking',55);const results=engine.runChecks(rows,source.frame_order),warnings=[],seen=new Set();
 const total=results.reduce((n,[,list])=>n+list.length,0);let done=0;
 for(const [file,list] of results){
  if(file==='invalid_P.csv')throw Error('Excluded spatial QA rule was executed');
  for(const row of list){
   if(source.spatial_preferences&&file.startsWith('invalid_position_')){
    const pref=source.spatial_preferences,enabled=file==='invalid_position_70m.csv'?(pref.range70_groups||[]).includes('occ'):(pref.range100_groups||[]).includes(row.Class==='Traffic_light'?'lights':'signs');
    if(!enabled)continue;
   }
   const ids=[...new Set([row.ID,row.Object_ID,row.Other_ID].filter(v=>v!==undefined).map(Number))];
   const refs=ids.map(id=>objects.get(id));if(!refs.length||refs.some(o=>!o))throw Error('QA object reference is invalid');
   const frames=[...new Set(Object.entries(row).filter(([k,v])=>/frame/i.test(k)&&!/^tool/i.test(k)&&!/(diff|count|total|number)/i.test(k)&&frameSet.has(v)).map(([,v])=>v))].sort((a,b)=>a-b);
   if(!frames.length)throw Error('QA frame reference is invalid');
   const frame=[row.Frame,row.Frame_To,row.Frame_After,row.Frame_Change_1,row.Frame_From,row.Frame_Before].find(v=>frameSet.has(v))??frames[0];
   const details={...row};for(const key of ['ID','Object_ID','Other_ID','Pair'])delete details[key];
   // Tool-frame ordinals are presentation only; inserting an earlier empty frame
   // must not erase a reviewed warning. Match on raw frames and semantic evidence.
   const semantic=Object.fromEntries(Object.entries(details).filter(([key])=>!/^tool/i.test(key)));
   const evidence=refs.map(o=>frames.map(f=>sourceFrames.get(o.id+'|'+f)||{label:o.label,class:o.class,frame:f,absent:true}));
   const rule=file.replace(/\.csv$/,'');
   const key=await digest([rule,refs.map(o=>[o.label,o.class]),frames,semantic,evidence]);
   if(!seen.has(key)){seen.add(key);warnings.push({key,rule,frame,frames,objects:refs.map(o=>({...o})),details,checked:false});}
   if(++done%100===0)onProgress('hashing',70+Math.round(25*done/Math.max(1,total)));
  }
 }
 warnings.sort((a,b)=>a.frame-b.frame||a.rule.localeCompare(b.rule)||a.objects[0].label.localeCompare(b.objects[0].label,undefined,{numeric:true}));
 return {scope:source.scope,data_hash:source.data_hash,scene:source.scene,frame_count:source.frame_order.length,object_count:rows.length,warnings};
}
const api={scan,remap,stable,digest};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.QABridge=api;
})(globalThis);
