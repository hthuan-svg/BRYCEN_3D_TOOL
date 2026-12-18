(function(root){
'use strict';
const words=s=>s.split(/\s+/);
const signs=words('Sign_speed_limit Sign_speed_limit_min Sign_RC_no_overtaking Sign_no_entry Sign_BLC_dedicated_road_car Sign_dia_road_works Sign_dia_school_zone Sign_dia_traffic_light Sign_emergency_parking Sign_emergency_parking_call Sign_wrong_way Sign_pedestrian_crossing Sign_yield Sign_stop Sign_unknown');
const occ=words('Pole Animal Other_class Traffic_cone Cushion_drum Cart Stroller Other_luggage Other_micromobility Vehicle_circumscribing Bar Other_dynamic_regulation');
const groups={Winker:words('Car Truck Trailer Bus Carrier_truck Other_vehicle Construction_vehicle School_bus Special_vehicle Police_Car Ambulance Fire_Engine Other_Emergency Pedestrian Cyclist Motorcycle Motorcyclist Police_Motorcycle Motorcycle_emergency'),Light:['Traffic_light'],OCC:[...occ,...signs]};
const rangeGroups={cyclist:{name:'Xe đạp',limit:70,classes:['Cyclist']},people:{name:'Người',limit:70,classes:['Pedestrian','Police']},occ:{name:'OCC',limit:70,classes:occ},vehicles:{name:'Xe',limit:100,classes:words('Car Truck Police_Car Ambulance Fire_Engine Other_Emergency')},motorcycles:{name:'Xe máy',limit:100,classes:words('Motorcyclist Police_Motorcycle Motorcycle_emergency')},lights:{name:'Đèn giao thông',limit:100,classes:['Traffic_light']},signs:{name:'Biển báo',limit:100,classes:signs}};
// Lengthen the shaft of small-object arrows; retain the existing arrowhead dimensions.
const longArrowClasses=new Set([...groups.Light,...groups.OCC,...words('Cyclist Bicycle_riderless Motorcyclist Motorcycle Motorcycle_riderless Rider Rider_undirected Police_Motorcycle Motorcycle_emergency Pedestrian Pedestrian_undirected Police')]);
function directionArrowLength(o){const length=o.size[0]*.7;return longArrowClasses.has(o.class)?Math.max(2,length+1):length;}
// [PHASE:P6] Direction arrows extend one quarter of the object's length,
// with a 0.5 m minimum and a 1.5 m maximum beyond the front face.
function directionArrowProtrusion(o){const length=Math.max(0,Number(o?.size?.[0])||0);return Math.min(1.5,Math.max(.5,length*.25));}
const smallDirectionArrowClasses=new Set([...occ,...signs,...groups.Light,...words('Pedestrian Pedestrian_undirected Police')]);
function directionArrowScale(o){return smallDirectionArrowClasses.has(o?.class) ? 0.75 : 1;}
function directionArrowDisplayLength(o){const length=Math.max(0,Number(o?.size?.[0])||0);return length*.5+directionArrowProtrusion(o)*directionArrowScale(o);}
// Keep the arrowhead compact for short objects and grow it gradually for long objects.
function directionArrowHeadLength(o){const protrusion=directionArrowProtrusion(o);return Math.min(.525,Math.max(.25,protrusion*.7));}
function directionArrowHeadWidth(o){const protrusion=directionArrowProtrusion(o);return Math.min(.27,Math.max(.14,protrusion*.36));}
function filteredTracks(tracks,group,hideChecked,hideSkipped,checked,skipped){return tracks.filter(t=>(!group||groups[group]?.includes(t.class))&&(!hideChecked||!checked.has(t.id))&&(!hideSkipped||!skipped.has(t.id)));}
const v36PositionGroups={occ:rangeGroups.occ,lights:rangeGroups.lights,signs:rangeGroups.signs};
const positionEngine=typeof module!=='undefined'&&module.exports?require('./qa-engine.js'):root.QAEngine;
function rangeLimit(o,pref){for(const key of [...(pref.range70_groups||[]),...(pref.range100_groups||[])]){const group=v36PositionGroups[key];if(group?.classes.includes(String(o.class).trim()))return group.limit;}return null;}
function rangeWarning(o,pref){const limit=rangeLimit(o,pref);if(limit===null)return null;const info=positionEngine.positionInfo(o);if(info&&info.distance>limit)return {...info,limit};return null;}
function emptyWarningEnabled(o,pref){return !!pref.warn_empty&&(pref.empty_groups??Object.keys(rangeGroups)).some(key=>rangeGroups[key]?.classes.includes(o.class));}
function frameIndex(order,value){const n=Number(value);return Number.isInteger(n)&&n>=1&&n<=order.length?n-1:-1;}
function trackEndpoint(order,track,last){if(!track?.frames.length)return -1;const frame=last?Math.max(...track.frames):Math.min(...track.frames);return order.indexOf(frame);}
// Use tool-frame ordinals, never filename gaps, as the time axis.
function interpolationTracks(tracks,order){
 const indices=new Map(order.map((f,i)=>[f,i]));
 return tracks.map(track=>({...track,samples:(track.samples||[]).filter(o=>indices.has(o.frame)&&['center','size','rotation'].every(k=>Array.isArray(o[k])&&o[k].length===3&&o[k].every(Number.isFinite))&&o.size.every(v=>v>0)).map(o=>({...o,index:indices.get(o.frame)})).sort((a,b)=>a.index-b.index)}));
}
// Least-squares velocity over up to five actual annotations, anchored at the
// endpoint so prediction is continuous with the original first/last box.
function fittedVelocity(rows,values){
 const mean=rows.reduce((v,r)=>v+r.index,0)/rows.length,den=rows.reduce((v,r)=>v+(r.index-mean)**2,0);
 return [0,1,2].map(axis=>den?rows.reduce((v,r,i)=>v+(r.index-mean)*values[i][axis],0)/den:0);
}
function rotationQuaternion(rotation,E){const object=new E.Object3D();object.rotation.set(...rotation,'XYZ');return object.quaternion.clone();}
function endpointBox(track,index,mode,E){
 const rows=mode==='before'?track.samples.slice(0,5):track.samples.slice(-5),anchor=mode==='before'?rows[0]:rows[rows.length-1],dt=index-anchor.index;
 const velocity=fittedVelocity(rows,rows.map(r=>r.center)),center=anchor.center.map((v,i)=>v+velocity[i]*dt);
 // Accumulate shortest world-space rotation increments rather than fitting
 // wrapped Euler angles (179 -> -179 must remain a two-degree turn).
 const turns=[[0,0,0]];let previous=rotationQuaternion(rows[0].rotation,E);
 for(let i=1;i<rows.length;i++){
  const next=rotationQuaternion(rows[i].rotation,E),delta=next.clone().multiply(previous.clone().invert()).normalize();
  if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
  const length=Math.hypot(delta.x,delta.y,delta.z),angle=2*Math.atan2(length,delta.w),vector=length>1e-12?[delta.x,delta.y,delta.z].map(v=>v/length*angle):[0,0,0];
  turns.push(turns[i-1].map((v,k)=>v+vector[k]));previous=next;
 }
 const omega=fittedVelocity(rows,turns),speed=Math.hypot(...omega),q=rotationQuaternion(anchor.rotation,E);
 if(speed>1e-12)q.premultiply(q.clone().setFromAxisAngle(new E.Vector3(...omega).multiplyScalar(1/speed),speed*dt)).normalize();
 const rotation=new E.Object3D().rotation.setFromQuaternion(q,'XYZ');
 return {id:track.id,label:track.label,class:track.class,color:'#00e5ff',center,size:[...anchor.size],rotation:[rotation.x,rotation.y,rotation.z],interpolated:true,mode,source_frames:rows.map(r=>r.frame)};
}
function interpolatedBox(track,index,E){
 const rows=track.samples;if(!rows||rows.length<2||!Number.isInteger(index)||index<0)return null;
 let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].index<index)lo=mid+1;else hi=mid;}
 if(rows[lo]?.index===index)return null;
 const mode=lo===0?'before':lo===rows.length?'after':'between';
 if(mode!=='between')return endpointBox(track,index,mode,E);
 const a=rows[lo-1],b=rows[lo];
 if(b.index<=a.index)return null;const t=(index-a.index)/(b.index-a.index),lerp=(x,y)=>x.map((v,i)=>v+(y[i]-v)*t);
 const first=new E.Object3D(),second=new E.Object3D();first.rotation.set(...a.rotation,'XYZ');second.rotation.set(...b.rotation,'XYZ');const qa=first.quaternion.clone(),qb=second.quaternion.clone();
 if(qa.dot(qb)<0)qb.set(-qb.x,-qb.y,-qb.z,-qb.w);
 const delta=qa.clone().invert().multiply(qb).normalize(),length=Math.hypot(delta.x,delta.y,delta.z);
 let q=qa;if(length>1e-12){const angle=2*Math.atan2(length,delta.w);q=qa.clone().multiply(qa.clone().setFromAxisAngle(new E.Vector3(delta.x/length,delta.y/length,delta.z/length),angle*t)).normalize();}
 const rotation=first.rotation.clone().setFromQuaternion(q,'XYZ');
 return {id:track.id,label:track.label,class:track.class,color:'#00e5ff',center:lerp(a.center,b.center),size:lerp(a.size,b.size),rotation:[rotation.x,rotation.y,rotation.z],interpolated:true,mode,source_frames:[a.frame,b.frame]};
}
function dashedBoxSegments(size){
 const positions=[];for(let axis=0;axis<3;axis++){const other=[0,1,2].filter(i=>i!==axis),half=size[axis]/2;
 for(const a of [-1,1])for(const b of [-1,1])for(let start=-half;start<half;start+=.35){const p=[0,0,0],q=[0,0,0];p[other[0]]=q[other[0]]=a*size[other[0]]/2;p[other[1]]=q[other[1]]=b*size[other[1]]/2;p[axis]=start;q[axis]=Math.min(half,start+.20);positions.push(...p,...q);}}
 return positions;
}
function pointGrid(source,cell=4){const cells=new Map();for(let i=0;i<source.count;i++){const key=[source.getX(i),source.getY(i),source.getZ(i)].map(v=>Math.floor(v/cell)).join(',');if(!cells.has(key))cells.set(key,[]);cells.get(key).push(i);}return {cells,cell};}
// Full oriented XYZ containment; radial annotation distance remains XY from LiDAR origin.
function boxPointInfo(source,grid,o,E,firstOnly=false){
 const box=new E.Object3D();box.position.set(...o.center);box.rotation.set(...o.rotation,'XYZ');box.updateMatrixWorld(true);const m=box.matrixWorld.clone().invert().elements,half=o.size.map(v=>v/2),low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){const p=new E.Vector3(x*half[0],y*half[1],z*half[2]).applyMatrix4(box.matrixWorld).toArray();p.forEach((v,i)=>{low[i]=Math.min(low[i],v);high[i]=Math.max(high[i],v);});}
 const eps=1e-6,a=low.map(v=>Math.floor((v-eps)/grid.cell)),b=high.map(v=>Math.floor((v+eps)/grid.cell));let count=0,minDistance=Infinity;
 const visit=i=>{const x=source.getX(i),y=source.getY(i),z=source.getZ(i);if(![x,y,z].every(Number.isFinite))return false;
  if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<=half[0]+eps&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<=half[1]+eps&&Math.abs(m[2]*x+m[6]*y+m[10]*z+m[14])<=half[2]+eps){count++;minDistance=Math.min(minDistance,Math.hypot(x,y));return firstOnly;}return false;};
 if((b[0]-a[0]+1)*(b[1]-a[1]+1)*(b[2]-a[2]+1)>grid.cells.size){for(let i=0;i<source.count;i++)if(visit(i))break;}
 else{search:for(let x=a[0];x<=b[0];x++)for(let y=a[1];y<=b[1];y++)for(let z=a[2];z<=b[2];z++)for(const i of grid.cells.get(`${x},${y},${z}`)||[])if(visit(i))break search;}
 return {has:count>0,count,minDistance:count?minDistance:null};
}
function hasBoxPoint(source,grid,o,E){return boxPointInfo(source,grid,o,E,true).has;}
function boxPresence(source,objects,E,stats){return (root.SpatialPresence||(typeof require==='function'?require('../core/spatial_presence.js'):null)).scan(source,objects,E,stats);}
function validatePCD(bytes){const text=new TextDecoder().decode(new Uint8Array(bytes,0,Math.min(bytes.byteLength,65536))),end=/^DATA\s+(\S+)\s*$/im.exec(text);if(!end)throw Error('PCD thiếu DATA header');const format=end[1].toLowerCase();if(!['ascii','binary','binary_compressed'].includes(format))throw Error('Định dạng PCD chưa hỗ trợ: '+format);const fields=/^FIELDS\s+(.+)$/im.exec(text)?.[1].trim().split(/\s+/)||[],sizes=/^SIZE\s+(.+)$/im.exec(text)?.[1].trim().split(/\s+/)||[],types=/^TYPE\s+(.+)$/im.exec(text)?.[1].trim().split(/\s+/)||[];for(const axis of ['x','y','z']){const i=fields.indexOf(axis);if(i<0)throw Error('Thiếu trường '+axis);if(format!=='ascii'&&(sizes[i]!=='4'||types[i]?.toUpperCase()!=='F'))throw Error('Binary PCD cần XYZ float32');}}

function scanPointPositions(source,objects,E,firstOnly){
 if(!source)throw Error('Point cloud thiếu XYZ');if(firstOnly)return boxPresence(source,objects,E);const valid=[];for(let i=0;i<source.count;i++)if([source.getX(i),source.getY(i),source.getZ(i)].every(Number.isFinite))valid.push(i);
 if(!valid.length)throw Error('PCD không có điểm hợp lệ');
 if(valid.length!==source.count){const positions=new Float32Array(valid.length*3);valid.forEach((old,i)=>positions.set([source.getX(old),source.getY(old),source.getZ(old)],i*3));source=new E.BufferAttribute(positions,3);}
 const grid=pointGrid(source);return Object.fromEntries(objects.map(o=>[o.id,boxPointInfo(source,grid,o,E,firstOnly)]));
}
function scanPCDSpatial(bytes,objects,E,firstOnly=false,format='pcd'){
 if(format==='bin'){
  if(!root.PointCodec)throw Error('BIN decoder is unavailable');
  const decoded=root.PointCodec.decode(bytes,E,api,'bin');
  return scanPointPositions(new E.BufferAttribute(decoded.attributes.position.array,3),objects,E,firstOnly);
 }
 if(format!=='pcd')throw Error('Định dạng point cloud không được hỗ trợ: '+format);
 validatePCD(bytes);const cloud=new E.PCDLoader().parse(bytes);
 try{return scanPointPositions(cloud.geometry.getAttribute('position'),objects,E,firstOnly);}
 finally{cloud.geometry.dispose();cloud.material.dispose();}
}
function scanPCDWarnings(bytes,objects,E,format='pcd'){return Object.fromEntries(Object.entries(scanPCDSpatial(bytes,objects,E,true,format)).map(([id,value])=>[id,value.has]));}
const api={directionArrowDisplayLength,directionArrowProtrusion,directionArrowHeadLength,directionArrowHeadWidth,v36PositionGroups,rangeLimit,boxPointInfo,boxPresence,scanPCDSpatial,directionArrowLength,interpolationTracks,interpolatedBox,dashedBoxSegments,groups,rangeGroups,filteredTracks,rangeWarning,emptyWarningEnabled,frameIndex,trackEndpoint,pointGrid,hasBoxPoint,scanPCDWarnings,validatePCD};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ReviewFeatures=api;
})(typeof window!=='undefined'?window:globalThis);
