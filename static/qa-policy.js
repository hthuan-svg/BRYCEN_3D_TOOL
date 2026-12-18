/* v36 display/count exclusions and same-ID review buckets. */
(function(root){
'use strict';
const aiClasses=new Set(['Car','Truck','Police_Car','Ambulance','Fire_Engine','Other_Emergency','Motorcyclist','Police_Motorcycle','Motorcycle_emergency','Cyclist','Pedestrian','Police']);
const aiRules=new Set(['invalid_p','invalid_position_70m','invalid_position_100m','overlap_boxes_warning']);
function aiExcluded(w,enabled){return !!enabled&&aiClasses.has(w.details?.Class||w.objects[0].class)&&aiRules.has(w.rule.toLowerCase().replace(/\.csv$/,''));}
function spatialExcluded(object,enabled){return !!enabled&&aiClasses.has(object.class);}
function groupKey(w){
 const fields=Object.entries(w.details).filter(([key])=>/^(Attribute|Attribute_Name|Type_Group|Traffic_Light_Group|Orientation|Missing_Attributes|From_Value.*|To_Value.*)$/i.test(key)).sort(([a],[b])=>a.localeCompare(b));
 // Pair identities must stay separate even when the primary ID is the same.
 return JSON.stringify([w.rule,w.details.Class||w.objects[0].class,w.objects.map(o=>[o.id,o.class]),fields,w.checked]);
}
function buckets(warnings,frameOrder,compact){
 if(!compact)return warnings.map(w=>[w]);
 const positions=new Map(frameOrder.map((f,i)=>[f,i])),groups=new Map();
 for(const w of warnings){const key=groupKey(w);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(w);}
 const out=[];
 for(const group of groups.values()){
  group.sort((a,b)=>(positions.get(a.frame)??a.frame)-(positions.get(b.frame)??b.frame));let bucket=[];
  for(const w of group){const previous=bucket.at(-1),at=positions.get(w.frame),before=previous?positions.get(previous.frame):undefined;
   if(previous&&(at===undefined||before===undefined||at>before+1)){out.push(bucket);bucket=[];}bucket.push(w);
  }if(bucket.length)out.push(bucket);
 }
 const order=new Map(warnings.map((w,i)=>[w.key,i]));return out.sort((a,b)=>order.get(a[0].key)-order.get(b[0].key));
}
function objectFrameBuckets(warnings,frameOrder,compact){const policy=root.WarningGroups||(typeof require==='function'?require('../core/warning_groups.js'):null);return policy.mergeFrameBuckets(buckets(warnings,frameOrder,compact));}
const api={objectFrameBuckets,aiClasses,aiExcluded,spatialExcluded,buckets,groupKey};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.QAPolicy=api;
})(globalThis);
