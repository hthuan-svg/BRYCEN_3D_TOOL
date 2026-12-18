/* [PHASE:P6] Admin edits the report table itself; the backend validates every allocation. */
(function(root){
 'use strict';
 function init({api,getScene,flush,edit,history,saved,editorHost,editingChanged}){
  const tr=s=>root.I18n?.translate(s)||s,node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const user=a=>root.WorkInfoUI.userLabel(a),cols=['adds','deletes','edits','checked','skip','ms'],labels=['Vẽ mới','Xóa','Sửa','Tags Checked','Tags Skip','Thời gian (Phút)'];
  const makeDialog=title=>{const d=node('dialog',undefined,'workAdminDialog'),h=node('div',undefined,'dialogTitle'),name=node('h2',tr(title)),close=node('button','×');close.type='button';close.setAttribute('aria-label',tr('Đóng'));close.onclick=()=>d.close();h.append(name,close);d.append(h);document.body.append(d);return d;};
  const login=makeDialog('Đăng nhập Admin'),form=node('form'),username=node('input'),password=node('input'),loginStatus=node('p'),loginButton=node('button',tr('Đăng nhập'));
  login.className+=' workAdminLogin';username.autocomplete='username';username.required=true;password.type='password';password.autocomplete='current-password';password.required=true;loginButton.type='submit';loginStatus.setAttribute('role','status');
  for(const [text,input] of [['Tài khoản',username],['Mật khẩu',password]]){const label=node('label',tr(text));label.append(input);form.append(label);}form.append(loginStatus,loginButton);login.append(form);
  const auditDialog=makeDialog('Lịch sử chỉnh sửa'),auditBody=node('div');auditDialog.append(auditBody);
  let token=null,sceneId=null,busy=false,active=false,epoch=0,models=[],snapshot=null,controls=[],saveButton,previewButton,message,result,tableHost,balance,baseline=[],deletedUsers=new Set();
  const checkScene=()=>{if(getScene()?.id!==sceneId)throw Error(tr('Cảnh đã thay đổi; hãy mở lại bảng thông tin'));};
  const fmt=(col,value)=>Number(value)?(col==='ms'?(Number(value)/60000).toFixed(2):String(value)):'-';
  const markSave=()=>{if(saveButton){saveButton.disabled=busy||!snapshot;saveButton.classList.toggle('workEditSaveReady',Boolean(snapshot)&&!busy);}};
  const errorMessage=text=>{message.textContent=tr(text);message.className='workEditError';};
  const invalidate=()=>{snapshot=null;markSave();if(result)result.replaceChildren();if(message&&!busy){message.textContent='';message.className='';}};
  const cancel=(restore=true)=>{epoch++;active=false;token=null;snapshot=null;editingChanged(false);if(restore)saved(null);};
  const setBusy=value=>{busy=value;for(const input of controls)input.disabled=value||input.dataset.deleted==='true';previewButton.disabled=value;markSave();};
  function renderGrid(){
   tableHost.replaceChildren();const table=node('table',undefined,'workEditTable'),head=node('thead'),hr=node('tr'),body=node('tbody'),foot=node('tfoot'),total=node('tr');
   for(const label of ['User','Ngày công',...labels.slice(0,5),'Sản lượng',labels[5],''])hr.append(node('th',tr(label)));head.append(hr);
   const running=new Map();controls=[];
   const firstUsers=new Set();
   for(const model of models){const line=node('tr'),who=node('td',user(model.account)),date=node('td',model.day.replaceAll('-','/'));who.dataset.noI18n='';line.dataset.deleted=String(Boolean(model.deleted));line.append(who,date);model.inputs={};
    for(const col of cols.slice(0,5)){const cell=node('td'),input=node('input');input.type='number';input.min='0';input.step='1';input.value=model[col]?String(model[col]):'';input.placeholder='-';input.className=({adds:'workAdd',deletes:'workDelete',edits:'workEdit'})[col]||'';input.disabled=Boolean(model.deleted);input.dataset.deleted=String(Boolean(model.deleted));input.onblur=()=>{if(!Number(input.value))input.value='';};input.setAttribute('aria-label',user(model.account)+' '+model.day+' '+tr(labels[cols.indexOf(col)]));input.oninput=()=>{model[col]=Number(input.value);invalidate();recompute();};model.inputs[col]=input;controls.push(input);cell.append(input);line.append(cell);}
    model.production=node('td');line.append(model.production);const cell=node('td'),input=node('input');input.type='number';input.min='0';input.step='.01';input.value=model.ms?(model.ms/60000).toFixed(2):'';input.placeholder='-';input.disabled=Boolean(model.deleted);input.dataset.deleted=String(Boolean(model.deleted));input.onblur=()=>{if(!Number(input.value))input.value='';};input.setAttribute('aria-label',user(model.account)+' '+model.day+' '+tr(labels[5]));input.oninput=()=>{model.ms=Math.round(Number(input.value)*60000);model.msEdited=true;invalidate();recompute();};controls.push(input);cell.append(input);line.append(cell);
    const tools=node('td',undefined,'workEditRowActions'),remove=node('button',model.deleted?'↶':'×');remove.type='button';remove.className=model.deleted?'workEditRestore':'';remove.title=tr(model.deleted?'Khôi phục ngày công':'Xóa ngày công');remove.setAttribute('aria-label',remove.title);controls.push(remove);
    remove.onclick=()=>{if(busy)return;if(!baseline.some(r=>r.account===model.account&&r.day===model.day)){models=models.filter(m=>m!==model);}else{model.deleted=!model.deleted;deletedUsers.delete(model.account);}invalidate();renderGrid();};tools.append(remove);
    if(!firstUsers.has(model.account)){firstUsers.add(model.account);const removeUser=node('button',deletedUsers.has(model.account)?'↶ User':'× User');removeUser.type='button';removeUser.className=deletedUsers.has(model.account)?'workEditRestore':'';removeUser.title=tr(deletedUsers.has(model.account)?'Khôi phục công User':'Xóa toàn bộ công User');removeUser.setAttribute('aria-label',removeUser.title);controls.push(removeUser);removeUser.onclick=()=>{if(busy)return;const deleted=!deletedUsers.has(model.account);if(deleted)deletedUsers.add(model.account);else deletedUsers.delete(model.account);for(const row of models)if(row.account===model.account)row.deleted=deleted;invalidate();renderGrid();};tools.append(removeUser);}
    line.append(tools);body.append(line);
   }
   table.append(head,body,foot);tableHost.append(table);
   function recompute(){running.clear();const totals={adds:0,deletes:0,edits:0,checked:0,skip:0,ms:0};let production=0;
    for(const m of models){if(m.deleted){m.production.textContent='-';continue;}for(const col of cols)totals[col]+=m[col];const vna=m.account.startsWith('VN_A · '),delta=vna?m.adds-m.deletes:m.checked+m.skip;running.set(m.account,(running.get(m.account)||0)+delta);m.production.textContent=fmt('production',vna?delta:running.get(m.account));production+=delta;}
    total.replaceChildren();[tr('Tổng:'),'',...cols.slice(0,5).map(c=>fmt(c,totals[c])),fmt('production',production),fmt('ms',totals.ms),''].forEach((value,i)=>total.append(node('th',String(value),({2:'workAdd',3:'workDelete',4:'workEdit'})[i]||'')));foot.replaceChildren(total);
    balance.replaceChildren();let mismatch=false;
    const days=[...new Set([...baseline,...models].map(r=>r.day))].sort();
    for(const day of days){const line=node('div',undefined,'workEditBalanceDay');line.append(node('strong',day.replaceAll('-','/')));let changed=false;
     for(const col of cols.slice(0,5)){const before=baseline.filter(r=>r.day===day).reduce((n,r)=>n+r[col],0),after=models.filter(r=>r.day===day&&!r.deleted).reduce((n,r)=>n+r[col],0),diff=after-before;if(diff){mismatch=changed=true;line.append(node('span',tr(labels[cols.indexOf(col)])+': '+tr(diff>0?'Thừa':'Thiếu')+' '+Math.abs(diff),'workEditError'));}}
     if(!changed)line.append(node('span',tr('Cân bằng'),'workEditBalanced'));balance.append(line);
    }
    if(mismatch){errorMessage('Tổng tag phải giữ nguyên; hãy cân đối số liệu giữa các User');message.dataset.balanceError='true';}else if(message.dataset.balanceError==='true'){message.textContent='';message.className='';message.dataset.balanceError='false';}

   }
   recompute();
  }
  function showEditor(data){
   active=true;epoch++;editingChanged(true);baseline=(data.admin_edit_rows||[]).map(r=>({...r}));deletedUsers=new Set();models=baseline.map(r=>({...r,msEdited:false,deleted:false}));editorHost.replaceChildren();
   const actions=node('div',undefined,'workEditActions'),cancelButton=node('button',tr('Hủy'));previewButton=node('button',tr('Xem trước'));saveButton=node('button',tr('Lưu chỉnh sửa'));saveButton.disabled=true;for(const b of [previewButton,saveButton,cancelButton])b.type='button';actions.append(node('strong','Admin · '+tr('Toàn cảnh')),previewButton,saveButton,cancelButton);message=node('p');message.setAttribute('role','alert');balance=node('div',undefined,'workEditBalance');balance.setAttribute('aria-live','polite');result=node('div',undefined,'workAdminPreview');tableHost=node('div',undefined,'workEditScroll');
   const add=node('details',undefined,'workEditNewUser'),summary=node('summary',tr('Thêm User')),loc=node('select'),name=node('input'),day=node('input'),button=node('button','+');name.placeholder=tr('Tên người dùng');day.type='date';day.value=data.work_day||'';button.type='button';button.setAttribute('aria-label',tr('Thêm User'));
   for(const location of ['VN_A','VN_C','VN_SC','SP','JP','PL']){const o=node('option',location);o.value=location;loc.append(o);}loc.value='VN_A';add.append(summary,loc,name,day,button);
   button.onclick=()=>{if(busy)return;const account=loc.value+' · '+name.value.trim();if(!name.value.trim()||!day.value||models.some(r=>r.account===account&&r.day===day.value)){errorMessage('User hoặc ngày công không hợp lệ');return;}models.push({account,day:day.value,adds:0,deletes:0,edits:0,checked:0,skip:0,ms:0,msEdited:false});models.sort((a,b)=>a.account.localeCompare(b.account)||a.day.localeCompare(b.day));invalidate();renderGrid();};
   editorHost.append(actions,message,balance,tableHost,add,result);renderGrid();cancelButton.onclick=()=>cancel();
   const payload=()=>({scene_id:sceneId,admin_token:token,deleted_users:[...deletedUsers].filter(a=>baseline.some(r=>r.account===a)),deleted_rows:models.filter(m=>m.deleted&&baseline.some(r=>r.account===m.account&&r.day===m.day)).map(m=>({account:m.account,day:m.day})),rows:models.filter(m=>!m.deleted).map(m=>({account:m.account,day:m.day,...Object.fromEntries(cols.slice(0,5).map(c=>[c,m[c]])),...(m.msEdited?{ms:m.ms}:{})}))});
   previewButton.onclick=async()=>{if(busy)return;invalidate();setBusy(true);const requestEpoch=epoch;message.textContent=tr('Đang tải…');message.className='';
    try{checkScene();await flush();const request=payload(),value=await api('/api/work-info/admin/table',{...request,action:'preview'});checkScene();if(!active||epoch!==requestEpoch)return;snapshot={...request,revision:value.revision};result.append(node('strong',tr('Tổng tag giữ nguyên')+' · '+tr('Tag hiện tại')+': '+value.scene_tags));
     for(const row of value.changes){const old=value.rows_before.find(r=>r.account===row.account&&r.day===row.day)||{},p=node('p',user(row.account)+' · '+row.day);p.dataset.noI18n='';result.append(p);for(const col of cols)if((row[col]||0)!==(old[col]||0))result.append(node('div',tr(labels[cols.indexOf(col)])+': '+fmt(col,old[col])+' → '+fmt(col,row[col])));}
     for(const row of value.deleted_rows||[])result.append(node('p',tr('Xóa ngày công')+': '+user(row.account)+' · '+row.day,'workEditError'));
     for(const account of value.deleted_users||[])result.append(node('p',tr('Xóa toàn bộ công User')+': '+user(account),'workEditError'));
     message.textContent='';message.className='';
    }catch(error){snapshot=null;result.replaceChildren();errorMessage(error.message);}finally{setBusy(false);}
   };
   saveButton.onclick=async()=>{if(busy||!snapshot)return;setBusy(true);try{checkScene();await flush();const value=await api('/api/work-info/admin/table',{...snapshot,action:'save'});checkScene();cancel(false);await saved(value);}catch(error){errorMessage(error.message);invalidate();}finally{setBusy(false);}};
  }
  edit.onclick=()=>{if(!getScene()||busy)return;sceneId=getScene().id;token=null;username.value=password.value='';loginStatus.textContent='';login.showModal();username.focus();};
  login.addEventListener('close',()=>{password.value='';});
  form.onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;loginButton.disabled=true;
   try{checkScene();const value=await api('/api/work-info/admin-login',{scene_id:sceneId,username:username.value,password:password.value});checkScene();if(!login.open)return;token=value.admin_token;await flush();const data=await api('/api/work-info?scene_id='+encodeURIComponent(sceneId));checkScene();if(!login.open)return;login.close();showEditor(data);}
   catch(error){loginStatus.textContent=tr(error.message);password.value='';password.focus();}finally{busy=false;loginButton.disabled=false;}
  };
  history.onclick=async()=>{const scene=getScene();if(!scene)return;auditBody.replaceChildren(node('p',tr('Đang tải…')));auditDialog.showModal();
   try{await flush();const data=await api('/api/work-info?scene_id='+encodeURIComponent(scene.id));if(getScene()?.id!==scene.id)return;auditBody.replaceChildren();const records=[...(data.admin_history||[])].reverse();if(!records.length)auditBody.append(node('p',tr('Chưa có chỉnh sửa')));
    for(const record of records){const details=node('details',undefined,'workAdminAudit'),summary=node('summary',record.at+' · Admin · '+(record.action==='table-edit'?'Edit':user(record.from_account)+' → '+user(record.to_account)));summary.dataset.noI18n='';details.append(summary);
     if(record.action==='table-edit'){for(const row of record.deleted_rows||[])details.append(node('p',tr('Xóa ngày công')+': '+user(row.account)+' · '+row.day,'workEditError'));for(const account of record.deleted_users||[])details.append(node('p',tr('Xóa toàn bộ công User')+': '+user(account),'workEditError'));for(const row of record.changes){const old=record.rows_before.find(r=>r.account===row.account&&r.day===row.day)||{},who=node('strong',user(row.account)+' · '+row.day);who.dataset.noI18n='';details.append(who);for(const col of cols)if((row[col]||0)!==(old[col]||0))details.append(node('p',tr(labels[cols.indexOf(col)])+': '+fmt(col,old[col])+' → '+fmt(col,row[col])));}}
     else {const note=node('p',record.note||'');note.dataset.noI18n='';details.append(note);}
     if(record.tags?.length){const raw=node('textarea');raw.readOnly=true;raw.rows=4;raw.value=record.tags.map(r=>'ID '+r.label+' · Frame '+(r.tool_frame??r.frame)+' / '+r.frame+'.json · '+r.class).join('\n');details.append(raw);}auditBody.append(details);}
   }catch(error){auditBody.replaceChildren(node('p',tr(error.message)));}
  };
  return {cancel:()=>{if(active)cancel(false);}};
 }
 root.WorkInfoAdmin={init};
})(window);
