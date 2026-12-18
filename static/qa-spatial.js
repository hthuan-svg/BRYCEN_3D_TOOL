/* The viewer's existing spatial warnings, promoted to persistent QA records.
   An absent/unreadable PCD is unknown, never evidence of zero points. */
(function(root){
'use strict';
async function byteHash(bytes){const hash=await root.crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');}
async function scan(source,features,engine,bridge,fetchPCD,onProgress=()=>{}){
 const warnings=[],diagnostics=[],prefs=source.spatial_preferences||{};let count=0;let duplicatedLabels=new Set();
 const add=async(o,frame,rule,details,evidence)=>{const objects=[{id:String(o.id),label:String(o.label),class:o.class}],key=await bridge.digest(['viewer-spatial-v1',rule,frame,o.label,o.class,duplicatedLabels.has(JSON.stringify([o.label,o.class]))?String(o.id):null,o.center,o.size,o.rotation,evidence]);warnings.push({key,rule,frame,frames:[frame],objects,details:{Class:o.class,...details},checked:false});};
 for(const entry of source.frames){
  const labels=new Map();for(const o of entry.objects){const label=JSON.stringify([o.label,o.class]);labels.set(label,(labels.get(label)||0)+1);}duplicatedLabels=new Set([...labels].filter(([,n])=>n>1).map(([label])=>label));
  const targets=entry.objects.filter(o=>features.emptyWarningEnabled(o,prefs));
  if(targets.length){
   if(!entry.pcd_url)diagnostics.push({frame:entry.frame,reason:'Missing PCD'});
   else{
    try{const response=await fetchPCD(entry.pcd_url);if(!response.ok)throw Error('Point cloud HTTP '+response.status);const bytes=await response.arrayBuffer(),has=features.scanPCDWarnings(bytes,targets,engine,entry.point_format||'pcd');
     const empty=targets.filter(o=>has[o.id]===false);
     if(empty.length){const fingerprint=await byteHash(bytes);for(const o of empty)await add(o,entry.frame,'invalid_p',{P_Value:0,Verification:'Verified from actual PCD points',PCD_SHA256:fingerprint,X:o.center[0],Y:o.center[1],Z:o.center[2],L:o.size[0],W:o.size[1],H:o.size[2]},fingerprint);}
    }catch(error){diagnostics.push({frame:entry.frame,reason:String(error.message||error)});}
   }
  }
  onProgress('spatial',Math.round(60+38*(++count)/Math.max(1,source.frames.length)));
 }
 return {warnings,diagnostics};
}
const api={scan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.QASpatial=api;
})(globalThis);
