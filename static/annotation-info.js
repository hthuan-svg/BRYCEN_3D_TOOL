/* Read-only snapshot; show populated ontology classes for the selected scope. */
(function(root){
 'use strict';
 function create({api,getScene,getFrame,prepare=async()=>{},node,tr}){
  const host=node('section',undefined,'annotationInfoPanel');host.hidden=true;host.id='annotationInfoPanel';host.setAttribute('role','tabpanel');
  const name=node('p',undefined,'workInfoSince'),tabs=node('div',undefined,'workInfoTabs'),status=node('p',undefined,'annotationInfoStatus'),body=node('div',undefined,'annotationInfoGroups');
  const frame=node('button',tr('Frame hiện tại')),scene=node('button',tr('Toàn bộ Since'));
  tabs.setAttribute('role','tablist');for(const b of [frame,scene]){b.type='button';b.setAttribute('role','tab');}tabs.append(frame,scene);host.append(name,tabs,status,body);
  let data=null,scope='frame',epoch=0;
  function render(){
   if(!data)return;body.replaceChildren();
   for(const [b,active] of [[frame,scope==='frame'],[scene,scope==='scene']]){b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));}
   const counts=new Map(scope==='frame'?Object.entries(data.frame_classes[String(getFrame()?.frame)]||{}):data.classes.map(c=>[c.name,c.count]));
   const total=data.classes.reduce((n,c)=>n+(counts.get(c.name)||0),0);status.textContent=scope==='frame'?'Frame '+(getFrame()?.frame??'-'):'';status.hidden=scope!=='frame';
   for(const key of ['Vehicle (Winker)','Two/Three-wheel','Pedestrian','Sign','Light','OCC','Other']){
    const classes=data.classes.filter(c=>c.group===key&&(counts.get(c.name)||0)>0);if(!classes.length)continue;
    const section=node('section',undefined,'annotationInfoGroup'),heading=node('h3',tr(key==='Two/Three-wheel'?'Xe 2–3 bánh':key==='Other'?'Nhóm khác':key)),wrap=node('div',undefined,'annotationInfoTableWrap'),table=node('table'),head=node('tr'),row=node('tr');
    head.append(node('th','Class'));row.append(node('th','Tag'));for(const c of classes){const cell=node('th',c.name);cell.title=c.name;cell.dataset.noI18n='';head.append(cell);row.append(node('td',counts.get(c.name)?counts.get(c.name).toLocaleString():'-'));}
    const sum=classes.reduce((n,c)=>n+(counts.get(c.name)||0),0);
    heading.append(node('span',sum.toLocaleString()+' tag','annotationInfoBadge'));const width=56+classes.length*120;table.style.width=width+'px';section.style.width=(width+2)+'px';
    const thead=node('thead'),tbody=node('tbody');thead.append(head);tbody.append(row);table.append(thead,tbody);wrap.append(table);section.append(heading,wrap);body.append(section);
   }
   if(!total)body.append(node('p',tr('Không có tag trong phạm vi này'),'annotationInfoEmpty'));
  }
  frame.onclick=()=>{scope='frame';render();};scene.onclick=()=>{scope='scene';render();};
  async function open(){
   const selected=getScene(),request=++epoch;data=null;body.replaceChildren();status.hidden=false;status.textContent=tr('Đang tải…');name.textContent=selected?.since||selected?.name||selected?.id||'';name.dataset.noI18n='';if(!selected)return;
   try{await prepare();const value=await api('/api/annotation-summary?scene_id='+encodeURIComponent(selected.id));if(request!==epoch||getScene()?.id!==selected.id)return;data=value;render();}catch(error){if(request===epoch)status.textContent=error.message;}
  }
  return {host,open};
 }
 root.AnnotationInfoUI={create};
})(window);
