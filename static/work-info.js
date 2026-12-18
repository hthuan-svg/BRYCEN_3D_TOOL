/* [PHASE:P6] Read the current portable scene ledger; never infer per-ID time. */
(function(root){
 'use strict';
 const locations=['VN_A','VN_C','VN_SC','SP','JP','PL'];
 const identity=account=>{const parts=account.split(' · ');return parts.length>1?{location:parts.shift(),name:parts.join(' · ')}:{location:'Other',name:account};};
 const userLabel=account=>{const value=identity(account);return value.location==='Other'?value.name:value.location.replaceAll('_','')+'_'+value.name;};
 function summarize(data,accounts,ids=[],classes=[]){
  const selected=new Set(Array.isArray(accounts)?accounts:[accounts]),rows=new Map(),wanted=new Set(ids),types=new Set(classes),pass=r=>(!wanted.size||wanted.has(r.label))&&(!types.size||types.has(r.class));
  const row=day=>{if(!rows.has(day))rows.set(day,{day,ms:0,tags:new Set(),ids:new Set(),skip:new Set(),skipIds:new Set(),adds:new Set(),deletes:new Set(),edits:new Set(),checked:new Set(),vnaAdds:new Set(),vnaDeletes:new Set()});return rows.get(day);};
  for(const r of Object.values(data.sessions))if(selected.has(r.account))for(const [day,ms] of Object.entries(r.days))row(day).ms+=ms;
  for(const r of Object.values(data.tags))if(selected.has(r.account)&&pass(r)){const dest=row(r.date),key=JSON.stringify([r.frame,r.id]);if(r.action!=='delete'){dest.tags.add(key);dest.ids.add(r.label);}if(r.added??r.action==='add'){dest.adds.add(key);if(identity(r.account).location==='VN_A')dest.vnaAdds.add(key);}if(r.deleted??r.action==='delete'){dest.deletes.add(key);if(identity(r.account).location==='VN_A')dest.vnaDeletes.add(key);}if(r.edited??r.action==='edit')dest.edits.add(key);}
  for(const r of Object.values(data.review))if(selected.has(r.account)&&pass(r)&&r.status!=='unmarked'){
   const dest=row(r.date),skip=r.status==='skipped';for(const frame of r.frames){const key=JSON.stringify([frame,r.id]);(skip?dest.skip:dest.tags).add(key);if(!skip)dest.checked.add(key);}(skip?dest.skipIds:dest.ids).add(r.label);
  }
  return [...rows.values()].sort((a,b)=>a.day.localeCompare(b.day));
 }
 function initialTags(data,accounts,ids=[],classes=[]){const users=new Set(accounts),wanted=new Set(ids),types=new Set(classes);return Object.values(data.objects||{}).filter(r=>(r.initial||r.present)&&!users.has(r.creator)&&(!wanted.size||wanted.has(r.label))&&(!types.size||types.has(r.class))).length;}
 function init({api,getScene,getAccount,flush,getFrame=()=>null}){
  const $=id=>document.getElementById(id),tr=text=>root.I18n?.translate(text)||text;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const dialog=node('dialog',undefined,'workInfoDialog');dialog.id='workInfoDialog';
  const heading=node('div',undefined,'dialogTitle'),title=node('h2','Thông tin công việc'),close=node('button','×');close.type='button';close.setAttribute('aria-label',tr('Đóng'));close.onclick=()=>dialog.close();const toolbar=node('div',undefined,'workInfoActions'),edit=node('button','✎'),history=node('button','!');edit.type=history.type='button';edit.title='Edit';edit.setAttribute('aria-label','Edit');history.title=tr('Lịch sử chỉnh sửa');history.setAttribute('aria-label',tr('Lịch sử chỉnh sửa'));history.className='workHistoryIcon';edit.disabled=history.disabled=true;toolbar.append(edit,history);heading.append(title,toolbar,close);
  const status=node('p',undefined,'workInfoSince'),tabs=node('div',undefined,'workInfoTabs'),people=node('div',undefined,'workInfoTabs workInfoPeople'),layout=node('div',undefined,'workInfoLayout'),content=node('div'),filter=node('aside',undefined,'workInfoFilter');
  tabs.setAttribute('role','tablist');people.setAttribute('role','tablist');
  const filterTitle=node('strong','Filter infor Tags'),typeLabel=node('label','Lọc theo class'),type=node('select'),idsLabel=node('label','Lọc theo ID'),ids=node('textarea'),apply=node('button','Áp dụng'),reset=node('button','Bỏ lọc ID'),stats=node('p',undefined,'workInfoStats'),dayScope=node('p',undefined,'workInfoDayScope'),copy=node('button','Copy ID'),raw=node('textarea'),skipRaw=node('textarea'),skipCopy=node('button','Copy ID Skip');
  type.multiple=false;type.size=1;ids.rows=4;ids.placeholder='1, 3, 5, 106';raw.rows=5;raw.readOnly=true;raw.className='workInfoIds';skipRaw.rows=3;skipRaw.readOnly=true;skipRaw.className='workInfoIds workInfoSkipIds';skipRaw.setAttribute('aria-label','ID Skip');raw.setAttribute('aria-label','ID');typeLabel.append(type);idsLabel.append(ids);filter.append(filterTitle,typeLabel,idsLabel,apply,reset,dayScope,stats,raw,copy,skipRaw,skipCopy);
  const boundary=node('p','Giờ chốt ngày');boundary.className='muted';
  const legacy=node('details'),legacyTitle=node('summary','Dữ liệu tổng cũ'),legacyText=node('pre');legacy.append(legacyTitle,legacyText);
  const locationKey=node('strong','Vị trí'),userKey=node('strong','User'),left=node('section',undefined,'workInfoMain');left.append(status,locationKey,tabs,userKey,people,boundary,content);layout.append(left,filter);const workPanel=node('section'),infoTabs=node('div',undefined,'workInfoTabs workInfoSections'),workTab=node('button',tr('Thông tin công việc')),annotationTab=node('button',tr('Thông tin chú thích'));
  let prepared=null;
  const annotationInfo=root.AnnotationInfoUI?.create({api,getScene,getFrame,prepare:()=>prepared||Promise.resolve(),node,tr});
  workPanel.setAttribute('role','tabpanel');workPanel.id='workInfoPanel';workPanel.append(layout,legacy);
  const selectInfo=mode=>{const work=mode==='work';workPanel.hidden=!work;toolbar.hidden=!work;title.textContent=tr(work?'Thông tin công việc':'Thông tin chú thích');if(annotationInfo)annotationInfo.host.hidden=work;for(const [b,active] of [[workTab,work],[annotationTab,!work]]){b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));}if(!work)void annotationInfo?.open();};
  infoTabs.setAttribute('role','tablist');for(const b of [workTab,annotationTab]){b.type='button';b.setAttribute('role','tab');}workTab.onclick=()=>selectInfo('work');annotationTab.onclick=()=>selectInfo('annotation');infoTabs.append(workTab,annotationTab);annotationTab.hidden=!annotationInfo;
  dialog.append(heading,infoTabs,workPanel);if(annotationInfo)dialog.append(annotationInfo.host);document.body.append(dialog);selectInfo('work');
  let data=null,location='',account='',selectedAccounts=new Set(),selectedDay=null,epoch=0;
  const allAccounts=()=>[...new Set([...Object.values(data.sessions),...Object.values(data.tags),...Object.values(data.review),...(data.legacy||[])].map(r=>r.account).filter(Boolean))].sort();
  const duration=ms=>(ms/60000).toFixed(2);
  const button=(host,label,selected,click)=>{const b=node('button',label);b.dataset.noI18n='';b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(selected));b.classList.toggle('active',selected);b.onclick=click;host.append(b);return b;};
  function render(){
   if(!data)return;tabs.replaceChildren();people.replaceChildren();const accounts=allAccounts();
   for(const loc of [...locations,...(accounts.some(a=>identity(a).location==='Other')?['Other']:[]),'All'])button(tabs,loc,loc===location,()=>{location=loc;if(loc!=='All'){account=accounts.find(a=>identity(a).location===loc)||'';selectedAccounts=new Set(account?[account]:[]);}render();});
   const names=accounts.filter(a=>location==='All'||identity(a).location===location);for(const name of names){const userButton=button(people,userLabel(name),selectedAccounts.has(name),()=>{if(selectedAccounts.has(name))selectedAccounts.delete(name);else selectedAccounts.add(name);account=[...selectedAccounts][0]||'';renderTable();renderPeople();});userButton.dataset.account=name;}
   renderTable();
  }
  function renderPeople(){for(const b of people.children){const selected=selectedAccounts.has(b.dataset.account);b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));}}
  function renderTable(){
   if(!data)return;
   content.replaceChildren();dayScope.textContent='';skipRaw.hidden=skipCopy.hidden=location==='VN_A';const selectedIds=ids.value.trim().split(/[\s,;]+/).filter(Boolean),selectedClasses=[...type.selectedOptions].map(o=>o.value).filter(Boolean),rows=summarize(data,[...selectedAccounts],selectedIds,selectedClasses),skip=location!=='VN_A';
   legacy.hidden=!(data.legacy||[]).length;legacyText.textContent=JSON.stringify(data.legacy||[],null,2);legacyText.dataset.noI18n='';if(!account){content.append(node('p',tr('Số tag ban đầu')+': '+initialTags(data,[],selectedIds,selectedClasses),'workInitialTags'),node('p','Chưa có dữ liệu'));raw.value='';skipRaw.value='';stats.textContent='';return;}
   if(selectedDay&&!rows.some(r=>r.day===selectedDay))selectedDay=null;
   const personTitle=node('h3',[...selectedAccounts].map(a=>userLabel(a)).join(' + '));personTitle.dataset.noI18n='';content.append(personTitle,...(Number.isInteger(data.current_tags)?[node('p',tr('Tag hiện tại')+': '+data.current_tags,'workInfoInventory')]:[]),node('p',tr('Số tag ban đầu')+': '+initialTags(data,[...selectedAccounts],selectedIds,selectedClasses),'workInitialTags'));const table=node('table'),head=node('thead'),hr=node('tr'),body=node('tbody'),foot=node('tfoot');
   for(const label of ['Ngày công','Vẽ mới','Xóa','Sửa',...(skip?['Tags Checked','Tags Skip']:[]),'Sản lượng','Thời gian (Phút)'])hr.append(node('th',tr(label)));head.append(hr);
   const totals={ms:0,tags:0,skip:0,checked:0,adds:0,deletes:0,edits:0,production:0,ids:new Set(),skipIds:new Set()};let runningProduction=0;
   for(const r of rows){const line=node('tr'),delta=r.vnaAdds.size-r.vnaDeletes.size+r.checked.size+r.skip.size;runningProduction+=delta;const production=skip?runningProduction:r.adds.size-r.deletes.size;
    const values=[r.day.replaceAll('-','/'),r.adds.size||'-',r.deletes.size||'-',r.edits.size||'-',...(skip?[r.checked.size||'-',r.skip.size||'-']:[]),production,duration(r.ms)];
    line.dataset.selected=String(r.day===selectedDay);
    values.forEach((text,i)=>{const cell=node('td',i?String(text):undefined,['','workAdd','workDelete','workEdit'][i]||'');if(!i){const pick=node('button',String(text),'workInfoDay');pick.type='button';pick.setAttribute('aria-pressed',String(r.day===selectedDay));pick.onclick=()=>{selectedDay=r.day;renderTable();};cell.append(pick);}line.append(cell);});body.append(line);totals.ms+=r.ms;totals.tags+=r.tags.size;totals.skip+=r.skip.size;totals.checked+=r.checked.size;totals.adds+=r.adds.size;totals.deletes+=r.deletes.size;totals.edits+=r.edits.size;totals.production+=skip?delta:r.adds.size-r.deletes.size;for(const id of r.ids)totals.ids.add(id);for(const id of r.skipIds)totals.skipIds.add(id);
   }
   const total=node('tr');[tr('Tổng:'),totals.adds||'-',totals.deletes||'-',totals.edits||'-',...(skip?[totals.checked||'-',totals.skip||'-']:[]),totals.production,duration(totals.ms)].forEach((text,i)=>{const cell=node('th',i?String(text):undefined,['','workAdd','workDelete','workEdit'][i]||'');if(!i){const all=node('button',String(text),'workInfoDay');all.type='button';all.setAttribute('aria-pressed',String(selectedDay===null));all.onclick=()=>{selectedDay=null;renderTable();};cell.append(all);}total.append(cell);});foot.append(total);table.append(head,body,foot);content.append(table);
   const daily=rows.find(r=>r.day===selectedDay),scope=daily?{tags:daily.tags.size,ids:daily.ids,skip:daily.skip.size,skipIds:daily.skipIds}:totals;
   dayScope.textContent=selectedDay?tr('Ngày công')+': '+selectedDay.replaceAll('-','/'):tr('Tổng:');
   stats.textContent=`${tr('Tổng:')} ${scope.tags} tag · ${scope.ids.size} ID${skip?' · '+scope.skip+' Tag Skip · '+scope.skipIds.size+' ID Skip':''}`;
   raw.value=[...scope.ids].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).join(', ');skipRaw.value=[...scope.skipIds].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).join(', ');
   legacy.hidden=!(data.legacy||[]).length;legacyText.textContent=JSON.stringify(data.legacy||[],null,2);legacyText.dataset.noI18n='';
  }
  type.onchange=renderTable;apply.onclick=renderTable;reset.onclick=()=>{ids.value='';type.value='';renderTable();};const copyField=async field=>{try{await navigator.clipboard.writeText(field.value);}catch{field.focus();field.select();document.execCommand('copy');}};copy.onclick=()=>copyField(raw);skipCopy.onclick=()=>copyField(skipRaw);
  const admin=root.WorkInfoAdmin?.init({api,getScene,getData:()=>data,flush,edit,history,editorHost:content,
   editingChanged:value=>{infoTabs.hidden=value;for(const el of [tabs,people,locationKey,userKey,boundary,filter])el.hidden=value;layout.classList.toggle('workInfoEditing',value);edit.disabled=value;},
   getSelection:()=>({account:[...selectedAccounts][0]||account,day:selectedDay,ids:ids.value,className:type.value}),
   saved:async result=>{const scene=getScene();if(!scene)return;if(!result){render();return;}try{data=await api('/api/work-info?scene_id='+encodeURIComponent(scene.id));if(getScene()?.id!==scene.id)return;const accounts=allAccounts();selectedAccounts=new Set([...selectedAccounts].filter(a=>accounts.includes(a)));if(!selectedAccounts.size){const next=accounts.find(a=>location==='All'||identity(a).location===location)||accounts[0];if(next){selectedAccounts.add(next);if(location!=='All')location=identity(next).location;}}account=[...selectedAccounts][0]||'';render();}catch(error){status.textContent=tr(error.message);}}
  });
  dialog.addEventListener('close',()=>admin?.cancel());
  $('sceneInfoButton').onclick=async()=>{
   const scene=getScene();if(!scene)return;const request=++epoch;data=null;edit.disabled=history.disabled=true;selectedDay=null;raw.value='';skipRaw.value='';stats.textContent='';dayScope.textContent='';tabs.replaceChildren();people.replaceChildren();content.replaceChildren();status.textContent=tr('Đang tải…');selectInfo('work');prepared=Promise.resolve().then(()=>flush());dialog.showModal();
   try{await prepared;const value=await api('/api/work-info?scene_id='+encodeURIComponent(scene.id));if(request!==epoch||getScene()?.id!==scene.id)return;data=value;edit.disabled=history.disabled=false;status.textContent=scene.since||scene.name||scene.id;status.dataset.noI18n='';
    const classes=[...new Set([...Object.values(data.tags),...Object.values(data.review),...Object.values(data.objects||{})].map(r=>r.class).filter(Boolean))].sort();type.replaceChildren();const allTypes=node('option','Tất cả Class');allTypes.value='';type.append(allTypes);for(const name of classes){const o=node('option',name);o.dataset.noI18n='';o.value=name;type.append(o);}ids.value='';location=getAccount()?.location||'VN_A';const accounts=allAccounts();account=accounts.find(a=>identity(a).location===location)||'';selectedAccounts=new Set(account?[account]:[]);boundary.textContent=tr('Giờ chốt ngày')+': '+data.day_boundary;render();
   }catch(error){status.textContent=error.message;}
  };
 }
 root.WorkInfoUI={init,summarize,identity,initialTags,userLabel};
})(window);
