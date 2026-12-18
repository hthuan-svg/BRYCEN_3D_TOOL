/* Pure presentation grouping: preserve records, statuses and existing temporal buckets. */
(function(root){
 'use strict';
 function mergeFrameBuckets(buckets){
  const parent=buckets.map((_,i)=>i),seen=new Map();
  function find(i){let root=i;while(parent[root]!==root)root=parent[root];while(parent[i]!==i){const next=parent[i];parent[i]=root;i=next;}return root;}
  buckets.forEach((bucket,i)=>{for(const w of bucket){const o=w.objects[0],key=JSON.stringify([o.id,o.class,w.frame]);if(seen.has(key)){const a=find(i),b=find(seen.get(key));if(a!==b)parent[Math.max(a,b)]=Math.min(a,b);}else seen.set(key,i);}});
  const out=new Map();buckets.forEach((bucket,i)=>{const key=find(i);if(!out.has(key))out.set(key,[]);out.get(key).push(...bucket);});return [...out.values()];
 }
 const api={mergeFrameBuckets};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WarningGroups=api;
})(globalThis);
