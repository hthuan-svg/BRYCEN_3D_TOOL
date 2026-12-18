/* Review data history is kept by the local server; native input undo stays native. */
(function(root){
 'use strict';
 const paths=new Set(['/api/review-errors','/api/review','/api/review/tag-percent','/api/qa/scan','/api/qa/mark','/api/qa/bulk','/api/qa/import','/api/preferences']);
 let ctx=null,scene=null,session=null,pending=0,acting=false,info={undo:0,redo:0,sequence:-1};
 const mode=()=>document.getElementById('instances')?.dataset.panelMode||'review';
 function handles(undo){
  if(mode()!=='annotation')return true;
  if(typeof undo==='boolean'&&root.annotationEditorActions?.hasLocalHistory?.(undo))return false;
  return document.getElementById('errorContent')?.hidden===false||document.getElementById('reviewErrorDialog')?.open===true||document.getElementById('qaContent')?.hidden===false;
 }
 function notify(){root.dispatchEvent(new Event('review-history-change'));}
 function reset(){scene=ctx?.getScene()?.id||null;session=root.crypto.randomUUID();info={undo:0,redo:0,sequence:-1};notify();}
 function ensure(){const id=ctx?.getScene()?.id||null;if(id!==scene)reset();return id;}
 function available(undo){return !pending&&!acting&&!ctx?.blocked?.()&&Boolean(info[undo?'undo':'redo'])&&(mode()!=='annotation'||info[undo?'undo_annotation':'redo_annotation']===true);}
 function begin(path,body){
  if(!ctx||!paths.has(path)||!body||body.read_only_comment===true||path==='/api/review-errors'&&body.action==='export'||!ensure()||body.scene_id&&body.scene_id!==scene)return null;
  pending++;notify();return {history_session:session,history_scene:scene};
 }
 function observe(value){
  if(!value)return;
  try{const next=typeof value==='string'?JSON.parse(value):value;if(next.session===session&&next.scene===scene&&next.sequence>=info.sequence){info=next;notify();}}catch(e){}
 }
 function end(){pending=Math.max(0,pending-1);notify();}
 async function step(undo){
  ensure();if(!available(undo))return;
  acting=true;notify();const target=scene,sid=session;
  try{const result=await ctx.api('/api/review-history',{direction:undo?'undo':'redo',scene_id:target,history_session:sid,mode:mode()});
   if(target!==ctx.getScene()?.id||sid!==session)return;observe(result.history);await ctx.refresh(result.kind,result.value);
  }catch(e){ctx.message(e.message);}finally{acting=false;notify();}
 }
 function configure(value){
  ctx=value;reset();
  root.addEventListener('keydown',event=>{
   if(event.defaultPrevented||event.repeat||!(event.ctrlKey||event.metaKey)||event.altKey)return;
   const key=event.key.toLowerCase();if(!['z','y'].includes(key))return;
   const undo=!(key==='y'||event.shiftKey);if(!handles(undo))return;
   const focused=document.activeElement;if(focused?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(focused?.tagName))return;
   const dialog=document.querySelector('dialog[open]');if(dialog&&dialog.id!=='reviewErrorDialog')return;
   event.preventDefault();event.stopImmediatePropagation();step(undo);
  },true);
  document.addEventListener('click',event=>{if(event.target.closest('#objectsTab,#errorTab,#qaTab,.annotationModeTabs'))queueMicrotask(notify);});
 }
 root.ReviewHistory={configure,reset,begin,end,observe,available,handles,step,get info(){return info;}};
})(window);
