/* Attribute-only Annotation classes; authoritative validation also runs on save. */
(function(root){
 'use strict';
 const warning='ID hoặc class đang khóa Annotation; chỉ được thay đổi thuộc tính. Hãy mở khóa trước.';
 let ctx=null,sceneClasses=null,lockedIDs=new Set();
 const names=()=>sceneClasses||ctx?.preferences()?.annotation_locked_classes||[];
 const locked=value=>names().includes(typeof value==='string'?value:value?.class)||(typeof value==='object'&&lockedIDs.has(String(value?.id)));
 function checkChange(before,after){
  const old=new Map(before.map(o=>[o.id,o])),next=new Map(after.map(o=>[o.id,o]));
  for(const o of [...before,...after]){
   if(!locked(o))continue;const a=old.get(o.id),b=next.get(o.id);
   if(!a||!b||a.class!==b.class||a.label!==b.label)return warning;
   for(const key of ['center','size','rotation'])for(let i=0;i<3;i++){
    const delta=key==='rotation'?((a[key][i]-b[key][i]+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI:a[key][i]-b[key][i];
    if(!Number.isFinite(delta)||Math.abs(delta)>.000101)return warning;
   }
  }
  return '';
 }
 function refresh(){renderSettings();root.dispatchEvent(new Event('annotation-class-lock-change'));}
 function renderSettings(){
  const field=document.getElementById('annotationClassLockSettings'),list=document.getElementById('annotationClassLockList');if(!field||!list)return;
  field.hidden=document.getElementById('instances')?.dataset.panelMode!=='annotation';list.replaceChildren();
  for(const name of ctx?.classes()||[]){const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');input.type='checkbox';input.checked=locked(name);input.dataset.initialLocked=String(input.checked);input.onchange=()=>{input.dataset.changed='true';};input.indeterminate=!input.checked&&(ctx?.scene?.()?.tracks||[]).some(t=>t.class===name&&locked(t));input.value=name;input.setAttribute('aria-label',name);text.textContent=name;text.dataset.noI18n='';label.append(input,text);list.append(label);}
 }
 async function beforeSave(){if(root.annotationEditorActions?.hasUnsavedEdits?.()&&await root.annotationEditorActions.flushPending()===false)throw Error('Không thể lưu Annotation trước khi đổi khóa class.');}
 async function change(action,target,value){const adding=action==='settings'?value.some(name=>!names().includes(name)):value===true;if(adding)await beforeSave();const scene=ctx.scene?.();if(!scene){if(action==='id')throw Error('Chưa mở dữ liệu');const values=action==='settings'?value:value?[...new Set([...names(),target])]:names().filter(n=>n!==target);const result=await ctx.api('/api/preferences',{annotation_locked_classes:values});ctx.preferences().annotation_locked_classes=result.annotation_locked_classes;sceneClasses=null;lockedIDs=new Set();refresh();ctx.changed();return;}const result=await ctx.api('/api/annotation-locks',{scene_id:scene.id,action,target,value});ctx.preferences().annotation_locked_classes=result.annotation_locked_classes;setScene(result);ctx.changed();}
 function setScene(result){sceneClasses=result.locked_classes||result.annotation_locked_classes||[];lockedIDs=new Set(result.locked_ids||[]);refresh();}
 async function save(value){await change('settings',null,value);}
 async function applySettings(){const changes=[...document.getElementById('annotationClassLockList').querySelectorAll('input')].filter(n=>n.dataset.changed==='true'||String(n.checked)!==n.dataset.initialLocked).map(n=>({name:n.value,locked:n.checked}));for(const item of changes)await change('class',item.name,item.locked);}
 function idButton(track){const active=locked(track),b=document.createElement('button');b.type='button';b.className='annotationIDLock'+(active?' locked':' unlocked');b.title=active?'Mở khóa ID':'Khóa ID';b.setAttribute('aria-label',b.title+' '+track.label);b.setAttribute('aria-pressed',String(active));b.append(ctx.icon(active?'lock':'unlock'));b.disabled=ctx.canChangeLocks?ctx.canChangeLocks()!==true:root.annotationReadOnly===true;b.onclick=async event=>{event.preventDefault();event.stopPropagation();b.disabled=true;try{await change('id',track.id,!locked(track));}catch(e){ctx.message(e.message);}finally{b.disabled=false;}};return b;}
 function button(name){
  const isLocked=locked(name),b=document.createElement('button');b.type='button';b.className='annotationClassLock'+(isLocked?' locked':' unlocked');b.title=isLocked?'Mở khóa Annotation cho class':'Khóa Annotation cho class';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(isLocked));b.append(ctx.icon(isLocked?'lock':'unlock'));b.disabled=ctx.canChangeLocks?ctx.canChangeLocks()!==true:false;
  b.onclick=async event=>{event.preventDefault();event.stopPropagation();b.disabled=true;try{await change('class',name,!locked(name));}catch(error){ctx.message(error.message);}finally{b.disabled=false;}};return b;
 }
 root.AnnotationClassLocks={configure(value){ctx=value;},locked,checkChange,button,idButton,setScene,applySettings,refresh,renderSettings,beforeSave,warning};
})(window);
