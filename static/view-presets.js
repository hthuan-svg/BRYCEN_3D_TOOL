/* [PHASE:P6] LiDAR +X forward/+Y left/+Z up; selected Box uses its local XYZ axes. */
(function(root){
 'use strict';
 const views=[['top','top','Nhìn từ trên xuống'],['viewLeft','left','Nhìn từ trái sang phải'],['viewRight','right','Nhìn từ phải sang trái'],['viewRear','rear','Nhìn từ sau tới trước'],['viewFront','front','Nhìn từ trước tới sau'],['viewDriver','driver','Nhìn từ mặt trước Box / tâm cảnh']];
 function rotate(v,[x=0,y=0,z=0]=[]){
  const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z),[i,j,k]=v;
  return [c*e*i-c*f*j+d*k,(a*f+b*d*e)*i+(a*e-b*d*f)*j-b*c*k,(b*f-a*d*e)*i+(b*e+a*d*f)*j+a*c*k];
 }
 function pose(name,target,distance,rotation=[0,0,0],size=null){
  if(!views.some(v=>v[1]===name))throw Error('Unknown view');
  const center=target.slice(),d=Math.max(.1,Number(distance)||10),add=v=>rotate(v,rotation).map((n,i)=>n+center[i]);
  if(name==='driver'){const front=size?Math.max(0,Number(size[0])||0)/2:0;return {position:add([front,0,0]),target:add([front+20,0,0]),up:rotate([0,0,1],rotation)};}
  const offsets={top:[0,-.001,d],left:[0,d,0],right:[0,-d,0],rear:[-d,0,0],front:[d,0,0]};
  return {position:add(offsets[name]),target:center,up:rotate(name==='top'?[0,1,0]:[0,0,1],rotation)};
 }
 function axesOpacity(distance){const t=Math.max(0,Math.min(1,(distance-1)/7));return t*t*(3-2*t);}
 function bind({$,camera,controls,blocked=()=>false,keyboardBlocked=()=>false,getObject=()=>null,keyboardTarget=root,document=root.document}){
  let applied=null,active=null,anchorKey='',anchorId=null,updating=false;
  const coordinates=()=>[camera.position.x,camera.position.y,camera.position.z,camera.up.x,camera.up.y,camera.up.z,controls.target.x,controls.target.y,controls.target.z];
  const buttons=views.map(([id,name,label],index)=>({button:$(id),name,label,key:String(index+1)}));
  const anchor=()=>{const o=getObject();return o?{id:o.id,center:o.center,rotation:o.rotation||[0,0,0],size:o.size}: {id:null,center:[0,0,0],rotation:[0,0,0]}};
  const signature=o=>JSON.stringify([o.id,o.center,o.rotation,o.size]);
  function apply(name){
   if(blocked())return;
   const o=anchor(),changedTarget=o.id!==anchorId||!active;
   let distance=camera.position.distanceTo(controls.target);
   if(o.id!==null&&changedTarget)distance=Math.max(2,...(o.size||[4]).map(n=>Number(n)*2.5))*Math.max(1,1/(camera.aspect||1));
   if(name==='top'&&o.id===null)distance=Math.max(10,distance);
   const next=pose(name,o.center,distance,o.rotation,o.id!==null?o.size:null);
   updating=true;
   try{
    const damping=controls.enableDamping;controls.enableDamping=false;controls.update();
    camera.position.set(...next.position);camera.up.set(...next.up);controls.target.set(...next.target);controls.update();controls.enableDamping=damping;
    active=name;anchorId=o.id;anchorKey=signature(o);applied=coordinates();
    for(const item of buttons)item.button.setAttribute('aria-pressed',String(item.name===name));
   }finally{updating=false;}
  }
  for(const {button,name,label,key} of buttons){button.setAttribute('aria-label',label);button.setAttribute('aria-keyshortcuts',key);button.setAttribute('aria-pressed','false');button.onclick=()=>apply(name);}
  const clear=()=>{if(updating)return;active=null;applied=null;for(const item of buttons)item.button.setAttribute('aria-pressed','false');};
  controls.addEventListener?.('start',clear);
  controls.addEventListener?.('change',()=>{if(!updating&&applied&&coordinates().some((value,i)=>Math.abs(value-applied[i])>1e-5))clear();});
  keyboardTarget.addEventListener?.('keydown',event=>{
   if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||blocked()||keyboardBlocked())return;
   if(document?.querySelector('dialog[open]'))return;
   if([document?.activeElement,event.target].some(el=>el?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el?.tagName)))return;
   const item=buttons.find(b=>b.key===event.key);if(!item)return;
   event.preventDefault();event.stopImmediatePropagation();apply(item.name);
  },true);
  const sync=()=>{if(active&&!blocked()&&signature(anchor())!==anchorKey)apply(active);};
  return {clear,sync,driverObjectId:()=>active==='driver'?anchorId:null};
 }
 const api={views,pose,axesOpacity,bind};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ViewPresets=api;
})(typeof window==='undefined'?globalThis:window);
