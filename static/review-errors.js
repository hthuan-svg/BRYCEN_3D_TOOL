/* Manual Review comments v1. No annotation or QA progress is modified. */
(function(root){
 'use strict';
 const RED='#ff3d4f',GREEN='#29d97c',WHITE='#ffffff',HIGHLIGHT='#ffe66d';
 const PENCIL_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>';
 const COMMENT_CURSOR='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><path d="M2 2v24l6-6 5 11 5-2-5-10h9Z" fill="white" stroke="#111827" stroke-width="1.6" stroke-linejoin="round"/><path d="M19 12h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-5 4v-4h-2a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3Z" fill="#fff" stroke="#1369a9" stroke-width="1.8"/><path d="M20 17h10M20 21h7" stroke="#1369a9" stroke-width="1.6"/></svg>')+'") 2 2, default';
 function create(ctx){
  const {$,E,api,getState,navigate,selectTrack,drawBoxes,pausePlay,message,dispose}=ctx;
  const isReferenceMode=()=>ctx.isReferenceMode?.()===true;
  const canWriteReviewData=()=>ctx.canWriteReviewData?.()!==false;
  const ACTION_LOCATIONS=new Set(['VN_C','VN_SC','SP','JP','PL']);
  let doc={revision:0,issues:[]},sceneId=null,ready=false,busy=false,armed=false,tool='object',shown=true,showComments=true,listMode='all',showAllFixed=true,showAllApproved=true;
  let overlay=null,gesture=null,draft=null,editing=null,loadedCloud=null,renderKey='',epoch=0;
  let panel,dialog,settingsButton,settingsPanel,modebar,selectionRect,labelHost;
  let boxLabels=[],navigationEpoch=0,editMode=false,pendingStatus=null;
  let hoveredIssueId=null,selectedIssueId=null,quickChoice=null,overlayChoice=null,issueVisuals=new Map(),issueRows=new Map(),approvedPreviewIds=new Set(),fixedPreviewIds=new Set();
  let sceneManifest=null,sessionId=root.crypto.randomUUID();
  let errorTypes=[],defaultErrorType='';
  const dom=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const click=(text,fn,parent)=>{const n=dom('button',text);n.type='button';n.onclick=fn;if(parent)parent.append(n);return n;};
  const field=(text,input,parent)=>{const label=dom('label',undefined,'er-field');label.append(dom('span',text),input);parent.append(label);return input;};
  const review=()=>document.getElementById('instances')?.dataset.panelMode!=='annotation';
  const commentOnlyMode=()=>review()&&!isReferenceMode()&&!canWriteReviewData();
  const state=()=>getState();
  const number=f=>{const i=state().manifest?.frame_order.indexOf(f);return i>=0?String(i+1):'?';};
  const frameCaption=f=>'Frame '+number(f)+' (ảnh '+f+')';
  const title=i=>i.target.kind==='object'?'ID '+i.target.label:'Vùng point';
  const addClass=i=>i.type==='Add'&&i.target.kind==='region'?i.target.class||'':'';
  function scopeCaption(i){if(i.scope==='all')return 'All';if(i.frames.length===1)return '';return number(i.frames[0])+'–'+number(i.frames.at(-1));}
  function scopeLine(i){return (i.scope==='all'?'ALL · ':'')+frameListLine(i.frames);}
  function frameListLine(frames){const values=frames.map(f=>Number(number(f))).filter(Number.isFinite).sort((a,b)=>a-b),parts=[];for(let j=0;j<values.length;){let end=j;while(end+1<values.length&&values[end+1]===values[end]+1)end++;parts.push(end===j?String(values[j]):values[j]+'~'+values[end]);j=end+1;}return parts.join(', ');}
  const ui=text=>root.I18n?.translate(text)||text;
  function line(i){return [i.target.kind==='object'?title(i):ui(title(i)),scopeCaption(i),i.type,addClass(i)].filter(Boolean).join(' · ');}
  function issueCaption(i,tag='span',cls,separator=' · '){
   const heading=dom(tag,undefined,cls),name=dom('span',title(i)),type=dom('span',i.type),className=addClass(i);if(i.target.kind==='object')name.dataset.noI18n='';type.dataset.noI18n='';heading.append(name,document.createTextNode(separator),type);if(className){const value=dom('span',className,'er-add-class-name');value.dataset.noI18n='';heading.append(document.createTextNode(separator),value);}return heading;
  }
  function frameState(i,f){return (i.approved||[]).includes(f)?'approved':i.fixed.includes(f)?'fixed':'open';}
  function overallState(i){const states=i.frames.map(f=>frameState(i,f));return states.every(v=>v==='approved')?'approved':states.every(v=>v!=='open')?'fixed':'open';}
  function stateColor(value){return value==='approved'?WHITE:value==='fixed'?GREEN:RED;}
  function stateLabel(value){return value==='approved'?'Approve':value==='fixed'?'Fixed':'Error';}
  function statusSticker(value,cls){
   const node=dom('span',value==='open'?'×':value==='approved'?'✓':'',cls);
   if(value==='fixed')node.innerHTML='<svg class="er-wrench" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
   return node;
  }
  function searchText(i){return [title(i),addClass(i),...i.comments.map(c=>c.text)].filter(Boolean).join(' ').toLowerCase();}
  function modeFrames(i){return listMode==='reject'?i.frames.filter(f=>frameState(i,f)==='open'):listMode==='fixed'?i.fixed:listMode==='approved'?(i.approved||[]):i.frames;}
  function modeShowsState(value){return listMode==='reject'?value==='open':listMode==='fixed'?value==='fixed':listMode==='approved'?value==='approved':value==='open'||value==='fixed'&&showAllFixed||value==='approved'&&showAllApproved;}
  function activeIssueId(){return hoveredIssueId||selectedIssueId;}
  function applyIssueHighlight(){
   const active=activeIssueId();
   const reset=new Set();for(const visuals of issueVisuals.values())for(const visual of visuals){if(!reset.has(visual.box)){visual.box.material.color.set(visual.color);visual.box.material.opacity=visual.opacity;visual.box.material.linewidth=visual.linewidth;visual.box.material.depthTest=visual.depthTest;visual.box.scale.setScalar(1);visual.box.renderOrder=visual.renderOrder;reset.add(visual.box);}visual.badge.classList.remove('er-highlight');}
   ctx.applyWarningHighlights?.();
   for(const visual of issueVisuals.get(active)||[]){visual.box.material.color.set(HIGHLIGHT);visual.box.material.opacity=1;visual.box.material.linewidth=5;visual.box.material.depthTest=false;visual.box.scale.setScalar(visual.owned?1.045:1);visual.box.renderOrder=25;visual.badge.classList.add('er-highlight');}
   for(const [id,row] of issueRows)row.classList.toggle('er-highlight',id===active);
  }
  function hoverIssue(id){hoveredIssueId=id;applyIssueHighlight();}
  function clearSelectedIssue(){if(!selectedIssueId&&!hoveredIssueId)return;selectedIssueId=null;hoveredIssueId=null;render();renderOverlay(true);}
  function closeIssueDialog(){dialog.close();state().renderer?.domElement.focus({preventScroll:true});}
  function setInfo(text,error=false){$('er-dialog-status').textContent=text;$('er-dialog-status').classList.toggle('er-fail',error);}
  function setArmed(value){
   releaseGesture();armed=Boolean(value&&review()&&!isReferenceMode()&&ready&&state().current);selectionRect.hidden=true;
   modebar.hidden=!armed;$('er-comment-toggle').setAttribute('aria-pressed',String(armed));
   const s=state();if(s.renderer)s.renderer.domElement.style.cursor=armed?(tool==='region'?'crosshair':COMMENT_CURSOR):'';for(const view of s.subviews||[])view.r.domElement.style.cursor=armed&&tool==='region'?'crosshair':'';
   modebar.querySelectorAll('[data-tool]').forEach(n=>{n.classList.toggle('active',n.dataset.tool===tool);n.setAttribute('aria-pressed',String(n.dataset.tool===tool));});
  }
  async function load(){
   const id=state().manifest?.id;if(!id)return;
   const request=++epoch;ready=false;render();
   try{const value=await api('/api/review-errors?scene='+encodeURIComponent(id)+'&session='+encodeURIComponent(sessionId));if(request!==epoch||id!==state().manifest?.id)return;errorTypes=value.error_config.types;defaultErrorType=value.error_config.default;doc=value;selectErrorType(defaultErrorType);ready=true;render();renderOverlay(true);}catch(e){if(request===epoch)message('Error: '+e.message);}
  }
  async function write(body){
   if(busy||!ready)throw Error('Đang tải/lưu Error, hãy thử lại sau');
   if(body.action==='edit-comment'){
    const issue=doc.issues.find(item=>item.id===body.id),comment=issue?.comments.find(item=>item.id===body.comment_id);
    if(!canManageComment(issue,comment))throw Error('Chỉ account cùng vị trí comment hoặc PL/SP mới được sửa comment.');
   }else if(body.action==='delete-comment'){
    const issue=doc.issues.find(item=>item.id===body.id),comment=issue?.comments.find(item=>item.id===body.comment_id);
    if(!canManageComment(issue,comment))throw Error('Chỉ account cùng vị trí comment hoặc PL/SP mới được xóa comment.');
   }else if(body.action==='comment'&&body.first_comment===true){
    const issue=doc.issues.find(item=>item.id===body.id);
    if(issue&&!commentOnlyMode()&&!issue.comments.length&&!canManageComment(issue,creatorComment(issue)))throw Error('Chỉ account cùng vị trí người tạo lỗi hoặc PL/SP mới được thêm comment đầu tiên.');
   }else if(body.action==='edit'||body.action==='status'||body.action==='delete'){
    const issue=doc.issues.find(item=>item.id===body.id);
    const permitted=body.action==='status'?canSetIssueStatus(issue,body.state):canManageIssue(issue);
    if(!permitted)throw Error(body.action==='status'&&operatorLocation()==='VN_A'?'VN_A chỉ được chuyển trạng thái Error hoặc Fixed.':'Chỉ account cùng vị trí người comment mới được thao tác Error.');
   }
   if(!review()&&body.action!=='status'&&body.action!=='save')throw Error('Annotation chỉ cho phép đổi trạng thái lỗi.');
   if(!review()&&body.action==='status'&&body.state==='approved')throw Error('Annotation không có quyền Approve Error.');
   if(commentOnlyMode()){
    if(body.action==='status'){
     body={...body,read_only_status:true};delete body.comment;
    }else{
     const hasComment=typeof body.comment==='string'&&Boolean(body.comment.trim());
     if(!['comment','create'].includes(body.action)||(body.action==='comment'&&!hasComment)||(body.action==='create'&&body.status_change!=null))
      throw Error('Cảnh đang ở chế độ chỉ xem; chỉ có thể cập nhật trạng thái hoặc lưu comment trong Review.');
     body={...body,read_only_comment:true};
    }
   }
   body={...body};if(!review())delete body.comment;
   const id=sceneId,session=sessionId,revision=doc.revision;busy=true;render();
   try{
    const requestBody=body.action==='status'?{...body,mode:review()?'review':'annotation'}:body;
    const result=await api('/api/review-errors',{scene_id:id,session:sessionId,revision,actor:root.OperatorAccount?.actor()||'',...requestBody});
    if(id!==sceneId||session!==sessionId)throw Error('Scene đã thay đổi');
    doc=result;if(body.action==='status'){approvedPreviewIds.delete(body.id);fixedPreviewIds.delete(body.id);}if(body.action==='import'){selectedIssueId=null;hoveredIssueId=null;quickChoice=null;overlayChoice=null;approvedPreviewIds.clear();fixedPreviewIds.clear();editing=null;draft=null;editMode=false;pendingStatus=null;$('er-comment').value='';if(dialog.open)dialog.close();}renderOverlay(true);return result;
   }catch(e){if(id===sceneId&&session===sessionId)await load();throw e;}
   finally{busy=false;render();}
  }
  function targetObject(i){
   const objects=state().current?.objects||[];
   return objects.find(o=>o.id===i.target.id)||(()=>{const matches=objects.filter(o=>String(o.label)===i.target.label);return matches.length===1?matches[0]:null;})();
  }
  function visible(){return shown&&ready;}
  // [PHASE:P6] Toggle Error comment visibility and approved-issue previews.
  function visibleComment(issue){
   if(!showComments)return null;
   const currentState=frameState(issue,state().current?.frame);
   if(!review()&&currentState==='approved'&&!approvedPreviewIds.has(issue.id))return null;
   if(!review()&&currentState==='fixed'&&!fixedPreviewIds.has(issue.id))return null;
   return issue.comments.at(-1)||creatorComment(issue);
  }
  function creatorComment(issue){
   if(issue?.comments.length)return null;
   const creator=issue?.history.find(event=>event.action==='create'&&event.actor);
   return creator?{text:'',actor:creator.actor,creatorPlaceholder:true}:null;
  }
  function commentLocation(issue,comment=issue?.comments.at(-1)){
   const creator=issue.history.find(event=>event.action==='create'&&event.actor);
   const actor=comment?.actor||creator?.actor||'';
   return String(actor).match(/^(VN_A|VN_C|VN_SC|SP|JP|PL)\s+·/)?.[1]||'';
  }
  function operatorLocation(){return ctx.getOperatorAccount?.()?.location||root.OperatorAccount?.read?.()?.location||'';}
  function canManageComment(issue,comment){
   if(!issue||!comment)return false;
   const creatorPlaceholder=comment.creatorPlaceholder===true&&!comment.id&&!issue.comments.length;
   if(!comment.id&&!creatorPlaceholder)return false;
   const location=operatorLocation();
   const authorLocation=commentLocation(issue,comment);
   return ACTION_LOCATIONS.has(location)&&(location==='PL'||location==='SP'||authorLocation===location);
  }
  function canManageIssue(issue){
   if(!issue)return false;
   const location=operatorLocation();
   return ACTION_LOCATIONS.has(location)&&(location==='PL'||location==='SP'||commentLocation(issue)===location);
  }
  function canSetIssueStatus(issue,value){
   if(!issue)return false;
   if(operatorLocation()==='VN_A')return value===undefined||value==='open'||value==='fixed';
   return canManageIssue(issue);
  }
  function toggleComments(){showComments=!showComments;if(!showComments)overlayChoice=null;render();renderOverlay(true);return showComments;}
  function syncAccountPermissions(){syncPermissions();render();renderOverlay(true);}
  function toggleApprovedPreview(issue){if(approvedPreviewIds.has(issue.id))approvedPreviewIds.delete(issue.id);else approvedPreviewIds.add(issue.id);overlayChoice=null;render();renderOverlay(true);}
  function toggleFixedPreview(issue){if(fixedPreviewIds.has(issue.id))fixedPreviewIds.delete(issue.id);else fixedPreviewIds.add(issue.id);overlayChoice=null;render();renderOverlay(true);}
  function addPreviewEyeButton(parent,showing,showTitle,hideTitle,toggle,className){
   const button=click('',toggle,parent);
   button.className='er-quick-sticker '+className;button.title=showing?hideTitle:showTitle;
   button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(showing));
   button.innerHTML='<svg class="ic" aria-hidden="true"><use href="#'+(showing?'i-eye':'i-eye-off')+'"></use></svg>';
  }
  function addApprovedEyeButton(issue,parent){const showing=approvedPreviewIds.has(issue.id);addPreviewEyeButton(parent,showing,'Xem lại lỗi đã Approve','Ẩn lỗi đã Approve',()=>toggleApprovedPreview(issue),'er-approved-eye');}
  function addFixedEyeButton(issue,parent){const showing=fixedPreviewIds.has(issue.id);addPreviewEyeButton(parent,showing,'Xem nội dung lỗi Fixed','Ẩn nội dung lỗi Fixed',()=>toggleFixedPreview(issue),'er-fixed-eye');}
  function handleCommentShortcut(event){
   if(event.key.toLowerCase()!=='l'||event.shiftKey)return false;
   event.preventDefault();event.stopImmediatePropagation();toggleComments();return true;
  }
  function syncPermissions(){
   const locked=!review(),reference=isReferenceMode(),commentOnly=commentOnlyMode(),writeBlocked=locked||reference||commentOnly;
   const issue=editing&&doc.issues.find(i=>i.id===editing),manageIssue=!!issue&&canManageIssue(issue),statusIssue=!!issue&&canSetIssueStatus(issue);
   const issueApproved=!!issue&&frameState(issue,state().current?.frame)==='approved';
   $('er-edit').hidden=writeBlocked||!manageIssue||editMode;
   $('er-add-comment').hidden=locked||reference||!editing||editMode;
   $('er-delete').hidden=writeBlocked||!manageIssue;
   $('er-comment').disabled=locked||reference||busy;$('er-comment').closest('.er-comment-field').hidden=locked||reference;
   $('er-import').disabled=writeBlocked||busy||!ready;
   $('er-comment-toggle').hidden=locked||reference||!ready;
   $('er-comment-toggle').disabled=busy||!ready;
   $('er-actions').disabled=reference||busy;
   $('er-actions').hidden=true;
   $('er-reject').hidden=!statusIssue||issueApproved;$('er-fixed').hidden=!statusIssue||issueApproved;
   $('er-reject-all').hidden=!statusIssue||issueApproved;$('er-fixed-all').hidden=!statusIssue||issueApproved;
   $('er-approve').hidden=locked||reference||!manageIssue;
   $('er-save').disabled=busy||reference||commentOnly&&Boolean(editing);
   if(locked||reference){$('er-create-fields').hidden=true;$('er-save').hidden=true;}
  }
  function objectColor(){
   return null;
  }
  function clearOverlay(){boxLabels=[];issueVisuals=new Map();labelHost?.replaceChildren();if(!overlay)return;for(const item of [...overlay.children]){overlay.remove(item);dispose(item);}}
  function updateLabels(){
   const s=state();if(!s.camera||!labelHost)return;
   const width=$('view').clientWidth,height=$('view').clientHeight;
   for(const label of boxLabels){
    const p=label.position.clone().project(s.camera),viewPosition=label.position.clone().applyMatrix4(s.camera.matrixWorldInverse);
    // Half the v1.26 label size at the same camera position and zoom.
    const scale=height*s.camera.projectionMatrix.elements[5]/(s.camera.isPerspectiveCamera?-120*viewPosition.z:120);
    label.node.hidden=!showComments||!visible()||p.z<=-1||p.z>=1||Math.abs(p.x)>1||Math.abs(p.y)>1||!Number.isFinite(scale)||scale<=0;
    label.node.style.left=(p.x+1)*width/2+'px';label.node.style.top=(1-p.y)*height/2+'px';
    if(Number.isFinite(scale)&&scale>0)label.node.style.transform='translate(-50%,-100%) scale('+scale+')';
    const cameraPanel=$('cameraPanel'),stage=$('stage'),view=$('view');
    if(!label.node.hidden&&!stage?.classList?.contains('noCamera')&&cameraPanel?.getBoundingClientRect&&view?.getBoundingClientRect){
     const offset=labelOffsetOutsidePanel(label.node.getBoundingClientRect(),cameraPanel.getBoundingClientRect(),view.getBoundingClientRect());
     if(offset){label.node.style.left=(parseFloat(label.node.style.left)+offset.x)+'px';label.node.style.top=(parseFloat(label.node.style.top)+offset.y)+'px';}
     else label.node.hidden=true;
    }
   }
  }
  function labelOffsetOutsidePanel(label,panel,view,gap=8){
   const overlaps=label.left<panel.right&&label.right>panel.left&&label.top<panel.bottom&&label.bottom>panel.top;
   if(!overlaps)return{x:0,y:0};
   const candidates=[
    {x:panel.right+gap-label.left,y:0},
    {x:panel.left-gap-label.right,y:0},
    {x:0,y:panel.top-gap-label.bottom},
    {x:0,y:panel.bottom+gap-label.top},
   ];
   return candidates.find(offset=>label.left+offset.x>=view.left&&label.right+offset.x<=view.right&&label.top+offset.y>=view.top&&label.bottom+offset.y<=view.bottom)||null;
  }
  function overlayStatusChoice(issue,value){
   if(!canSetIssueStatus(issue,value))return;
   overlayChoice=overlayChoice?.id===issue.id&&overlayChoice.state===value?null:{id:issue.id,state:value};renderOverlay(true);
  }
  function allFramesHaveState(issue,value){return issue.frames.length>0&&issue.frames.every(frame=>frameState(issue,frame)===value);}
  function overlayReject(issue){if(issue.frames.length===1)return quickStatus(issue,'open','frame');overlayStatusChoice(issue,'open');}
  function overlayFixed(issue){if(issue.frames.length===1)return quickStatus(issue,'fixed','frame');overlayStatusChoice(issue,'fixed');}
  function addCommentEditButton(issue,parent){
   const comment=issue.comments.at(-1)||creatorComment(issue);
   if(!review()||isReferenceMode()||commentOnlyMode()||!comment||!canManageComment(issue,comment))return null;
   const title=comment.id?ui('Sửa comment'):ui('Thêm comment');
   const edit=click('',()=>openCommentEditor(issue,comment),parent);edit.className='er-quick-sticker er-quick-edit-comment';edit.title=title;edit.setAttribute('aria-label',edit.title);
   edit.disabled=busy;edit.innerHTML=PENCIL_ICON;return edit;
  }
  async function openCommentEditor(issue,comment){
   const firstComment=comment?.creatorPlaceholder===true&&!comment.id;
   if(busy||(!comment?.id&&!firstComment)||!canManageComment(issue,comment))return;
   try{
    await openIssue(issue,{firstFrame:false});
    const currentIssue=doc.issues.find(value=>value.id===issue.id),currentComment=currentIssue?.comments.find(value=>value.id===comment.id);
    if(dialog.open&&firstComment&&!currentIssue?.comments.length)startFirstComment(currentIssue);
    else if(dialog.open&&currentComment)startCommentEdit(currentIssue,currentComment);
   }catch(error){message(error.message);}
  }
  // [PHASE:P6] Keep viewport status and delete controls aligned with Review permissions.
  function renderOverlayActions(issue,parent){
   const actions=dom('span',undefined,'er-box-actions'),currentState=frameState(issue,state().current?.frame);
   if(!review()&&currentState==='approved')addApprovedEyeButton(issue,actions);
   else{
    if(!review()&&currentState==='fixed')addFixedEyeButton(issue,actions);
    if(canSetIssueStatus(issue)){
     if(currentState!=='approved'){
      const reject=click('×',()=>overlayReject(issue),actions),fixed=click('',()=>overlayFixed(issue),actions);
      reject.className='er-quick-sticker er-quick-reject';reject.title='Reject';reject.setAttribute('aria-label','Reject');
      fixed.className='er-quick-sticker er-quick-fixed';fixed.title='Fixed';fixed.setAttribute('aria-label','Fixed');fixed.append(statusSticker('fixed','er-quick-icon'));
      reject.disabled=isReferenceMode()||busy||allFramesHaveState(issue,'open');
      fixed.disabled=isReferenceMode()||busy||allFramesHaveState(issue,'fixed');
      if(overlayChoice?.id===issue.id){
       const chooser=dom('span',undefined,'er-box-quick-menu');
       const one=click('1 frame',()=>quickStatus(issue,overlayChoice.state,'frame'),chooser),all=click('All',()=>quickStatus(issue,overlayChoice.state,'all'),chooser),frame=actionFrame(issue);
       one.disabled=frameState(issue,frame)===overlayChoice.state;all.disabled=allFramesHaveState(issue,overlayChoice.state);one.title='Áp dụng frame đang xem';all.title='Áp dụng toàn bộ frame';actions.append(chooser);
      }
     }
    }
    if(review()){
     if(canManageIssue(issue)){
      const approve=click('✓',()=>quickStatus(issue,'approved','all'),actions);
      approve.className='er-quick-sticker er-quick-approve';approve.title='Approve all frames';approve.setAttribute('aria-label',approve.title);
      approve.disabled=isReferenceMode()||busy||allFramesHaveState(issue,'approved');
     }
     addCommentEditButton(issue,actions);
     if(canManageIssue(issue)){
      const remove=click('',()=>deleteIssue(issue),actions);
      remove.className='er-quick-sticker er-quick-delete';remove.title='Xóa lỗi này';remove.setAttribute('aria-label',remove.title);
      remove.disabled=isReferenceMode()||commentOnlyMode()||busy;
      remove.innerHTML='<svg class="er-quick-delete-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v7m4-7v7"/></svg>';
     }
    }
   }
   parent.append(actions);
  }
  function renderOverlay(force=false){
   const s=state();if(!overlay)return;
   const key=[sceneId,s.current?.frame,doc.revision,shown,showComments,listMode,showAllFixed,showAllApproved,review(),JSON.stringify(overlayChoice),JSON.stringify([...approvedPreviewIds].sort()),JSON.stringify([...fixedPreviewIds].sort()),JSON.stringify(s.current?.objects.map(o=>[o.id,o.center,o.size,o.rotation]))].join('|');
   if(!force&&key===renderKey&&loadedCloud===s.cloud)return;renderKey=key;loadedCloud=s.cloud;clearOverlay();
   drawBoxes();
   if(!visible()||!s.current){applyIssueHighlight();return;}
   const regions=[],groups=new Map();
   for(const issue of doc.issues){
    const f=s.current.frame,issueState=frameState(issue,f),approvedPreview=issueState==='approved'&&!review()&&approvedPreviewIds.has(issue.id);if(!issue.frames.includes(f)||issueState==='approved'&&!approvedPreview||!approvedPreview&&!modeShowsState(issueState))continue;
    let color=stateColor(issueState),owned=false;
    const object=issue.target.kind==='object'?targetObject(issue):null;
    const shape=object||issue.target;
    let box;if(object){const existing=s.boxItems.find(item=>item.o.id===object.id);if(!existing)continue;box=existing.box;color=objectColor(object)||color;}else{const base=new E.BoxGeometry(...shape.size),edges=new E.EdgesGeometry(base);base.dispose();box=new E.LineSegments(edges,new E.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.95}));box.position.set(...shape.center);box.rotation.set(...shape.rotation,'XYZ');box.renderOrder=20;overlay.add(box);owned=true;}
    const groupKey=issue.target.kind==='object'?'object:'+(object?.id||issue.target.id):'region:'+issue.id;
    let group=groups.get(groupKey);
    if(!group){const node=dom('div',undefined,'er-box-label');labelHost.append(node);group={node,position:new E.Vector3(0,0,shape.size[2]/2+.45).applyQuaternion(box.quaternion).add(new E.Vector3(...shape.center))};groups.set(groupKey,group);boxLabels.push(group);}
    const badge=dom('div',undefined,'er-box-badge er-box-'+issueState);badge.title=line(issue)+' · '+stateLabel(issueState);badge.dataset.i18nRawTitle='';badge.setAttribute('role','group');badge.setAttribute('aria-label',title(issue)+' · '+stateLabel(issueState));group.node.append(badge);
    const copy=dom('span',undefined,'er-box-copy');copy.append(issueCaption(issue,'strong','er-box-type',' - '));const scope=scopeLine(issue);if(scope)copy.append(dom('span','Frame: '+scope,'er-box-frame'));const comment=visibleComment(issue);if(comment){const raw=dom('span',undefined,'er-box-comment');raw.dataset.noI18n='';if(comment.text)raw.textContent=comment.text;else raw.textContent=comment.actor||'Thành viên';copy.append(raw);}else badge.classList.add('er-no-comment');
    badge.append(statusSticker(issueState,'er-sticker-x'),copy);renderOverlayActions(issue,badge);badge.tabIndex=0;badge.onclick=event=>{if(event.target?.closest?.('button,a,input,select,textarea'))return;void focusIssue(issue,f).catch(error=>message(error.message));};badge.onkeydown=event=>{if(event.target!==badge||event.key!=='Enter')return;event.preventDefault();void focusIssue(issue,f).catch(error=>message(error.message));};badge.addEventListener('mouseenter',()=>hoverIssue(issue.id));badge.addEventListener('mouseleave',()=>hoverIssue(null));
    if(!issueVisuals.has(issue.id))issueVisuals.set(issue.id,[]);issueVisuals.get(issue.id).push({box,badge,color:box.material.color.clone(),opacity:box.material.opacity??1,linewidth:box.material.linewidth??1,depthTest:box.material.depthTest,renderOrder:box.renderOrder,owned});
    if(issue.target.kind==='region')regions.push({target:issue.target,color});
   }
   updateLabels();applyIssueHighlight();
   if(regions.length&&s.cloud){
    const positions=s.cloud.geometry.getAttribute('position'),red=[],green=[],white=[];
    for(let j=0;j<positions.count;j++){
     const x=positions.getX(j),y=positions.getY(j),z=positions.getZ(j);let color=null;
     for(const r of regions){const c=r.target.center,h=r.target.size;if(Math.abs(x-c[0])<=h[0]/2+1e-6&&Math.abs(y-c[1])<=h[1]/2+1e-6&&Math.abs(z-c[2])<=h[2]/2+1e-6){color=r.color;if(color===RED)break;}}
     if(color)(color===RED?red:color===GREEN?green:white).push(x,y,z);
    }
    for(const [values,color] of [[red,RED],[green,GREEN],[white,WHITE]])if(values.length){const g=new E.BufferGeometry();g.setAttribute('position',new E.BufferAttribute(new Float32Array(values),3));const p=new E.Points(g,new E.PointsMaterial({color,size:Number($('pointSize').value)+1,sizeAttenuation:false,depthTest:false}));p.renderOrder=21;overlay.add(p);}
   }
  }
  function render(){
   if(!panel)return;
   const list=$('er-list');list.hidden=false;list.replaceChildren();issueRows=new Map();
   for(const id of approvedPreviewIds){const issue=doc.issues.find(item=>item.id===id);if(!issue||overallState(issue)!=='approved')approvedPreviewIds.delete(id);}
   const f=state().current?.frame,only=listMode==='all'&&$('er-current-only').checked,q=$('er-search').value.trim().toLowerCase();
   const total=doc.issues.length;
   const count=$('er-count');count.hidden=ready;count.textContent=ready?'':'Đang tải Error…';
   const counts={all:total,reject:doc.issues.filter(i=>i.frames.some(frame=>frameState(i,frame)==='open')).length,fixed:doc.issues.filter(i=>i.fixed.length>0).length,approved:doc.issues.filter(i=>(i.approved||[]).length>0).length};
   panel.querySelectorAll('[data-error-mode]').forEach(n=>{const mode=n.dataset.errorMode,active=mode===listMode,label={all:'All',reject:'Reject',fixed:'Fixed',approved:'Approve'}[mode];n.replaceChildren(dom('span',label),dom('b','('+counts[mode]+')','er-tab-count'));n.classList.toggle('active',active);n.setAttribute('aria-selected',String(active));});for(const id of ['er-current-option','er-show-fixed-option','er-show-approved-option'])$(id).hidden=listMode!=='all';
   for(const i of doc.issues){
    if(only&&!i.frames.includes(f))continue;const filteredFrames=modeFrames(i);if(!filteredFrames.length)continue;const itemState=listMode==='fixed'?'fixed':listMode==='approved'?'approved':only?frameState(i,f):overallState(i);if(listMode==='all'&&!modeShowsState(itemState)||q&&!searchText(i).includes(q))continue;
    const row=dom('div',undefined,'er-row er-'+itemState);
    const openButton=click(line(i),()=>focusIssue(i),row),sticker=statusSticker(itemState,'er-list-sticker er-sticker-'+itemState),content=dom('span',undefined,'er-row-content');content.append(issueCaption(i,'span','er-row-caption'));const scope=listMode==='all'?scopeLine(i):frameListLine(filteredFrames);if(scope)content.append(dom('span','Frame: '+scope,'er-row-frame'));const comment=visibleComment(i);if(comment){const raw=dom('span',undefined,'er-row-comment'),account=dom('span',comment.actor||'Thành viên','er-row-comment-account');account.dataset.noI18n='';raw.append(account);if(comment.text){raw.append(document.createTextNode(' · '));const text=dom('span',comment.text);text.dataset.noI18n='';raw.append(text);}content.append(raw);}openButton.replaceChildren(sticker,content);openButton.dataset.i18nRawTitle='';openButton.className='er-row-title';openButton.title=ui('Đến đối tượng lỗi · ')+line(i);
    row.addEventListener('mouseenter',()=>hoverIssue(i.id));row.addEventListener('mouseleave',()=>hoverIssue(null));issueRows.set(i.id,row);
    const footer=dom('div',undefined,'er-row-footer'),meta=dom('small',`${i.fixed.length} Fixed · ${(i.approved||[]).length} Approve / ${i.frames.length} frame`),actions=dom('div',undefined,'er-quick-actions');
    const annotationApprovedFrame=!review()&&frameState(i,f)==='approved',annotationFixedFrame=!review()&&frameState(i,f)==='fixed',annotationApproved=annotationApprovedFrame&&overallState(i)==='approved',statusApproved=itemState==='approved'||frameState(i,f)==='approved',canManage=canManageIssue(i),canSetStatus=canSetIssueStatus(i);
    if(annotationApproved)addApprovedEyeButton(i,actions);
    else{
     if(annotationApprovedFrame)addApprovedEyeButton(i,actions);
     if(annotationFixedFrame)addFixedEyeButton(i,actions);
     if(canSetStatus){
      if(!statusApproved){
       const reject=click('×',()=>quickReject(i),actions),fixed=click('',()=>quickFixed(i),actions);reject.className='er-quick-sticker er-quick-reject';reject.title='Reject';fixed.className='er-quick-sticker er-quick-fixed';fixed.title='Fixed';reject.disabled=isReferenceMode()||busy||allFramesHaveState(i,'open');fixed.disabled=isReferenceMode()||busy||allFramesHaveState(i,'fixed');fixed.append(statusSticker('fixed','er-quick-icon'));
       if(quickChoice?.id===i.id){const chooser=dom('div',undefined,'er-quick-menu'),one=click('1 frame',()=>quickStatus(i,quickChoice.state,'frame'),chooser),all=click('All',()=>quickStatus(i,quickChoice.state,'all'),chooser),frame=actionFrame(i);one.title='Áp dụng frame đang xem';all.title='Áp dụng toàn bộ frame';one.disabled=frameState(i,frame)===quickChoice.state;all.disabled=allFramesHaveState(i,quickChoice.state);actions.append(chooser);}
      }
      if(canManage){
       const approve=click('✓',()=>quickStatus(i,'approved','all'),actions);approve.className='er-quick-sticker er-quick-approve';approve.title='Approve all frames';approve.hidden=!review();approve.disabled=isReferenceMode()||busy;
      }
     }
    }
    if(review())addCommentEditButton(i,actions);
    const remove=click('',()=>deleteIssue(i));remove.className='er-delete-row';remove.title='Xóa lỗi này';remove.setAttribute('aria-label',remove.title);remove.innerHTML='<svg class="er-delete-row-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v7m4-7v7"/></svg>';remove.hidden=!review()||!canManage;footer.append(meta,actions,remove);row.append(footer);list.append(row);
   }
   if(!list.children.length)list.append(dom('p',ready?`Không có lỗi phù hợp.${review()?' Nhấn F để thêm lỗi.':''}`:'Đang tải…','er-empty'));
   applyIssueHighlight();
   $('er-import').disabled=busy||!ready;$('er-export').disabled=busy||!ready;$('er-comment-toggle').disabled=!ready;
   syncPermissions();
  }
  function frameScope(){return $('er-all').checked?'all':Number($('er-from').value)===Number($('er-to').value)?'single':'range';}
  function updateFrameFields(){for(const id of ['er-from','er-to'])$(id).disabled=$('er-all').checked;}
  function getFrames(target){
   const {manifest}=state(),order=manifest.frame_order,scope=frameScope();
   const from=Number($('er-from').value),to=Number($('er-to').value);
   if(scope!=='all'&&(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>order.length||from>to))throw Error('Khoảng frame không hợp lệ');
   const original=editing?doc.issues.find(i=>i.id===editing):null;
   if(original&&scope===original.scope&&(scope==='all'||(from===order.indexOf(original.frames[0])+1&&to===order.indexOf(original.frames.at(-1))+1)))return original.frames.slice();
   let frames=scope==='all'?order.slice():order.slice(from-1,to);
   if(target.kind==='object'&&!editing){const t=manifest.tracks.find(t=>t.id===target.id);frames=frames.filter(f=>t?.frames.includes(f));}
   if(!frames.length)throw Error('Không có frame phù hợp với đối tượng');return frames;
  }
  function fillFrameFields(issue){
   const order=state().manifest.frame_order,index=order.indexOf(state().current.frame)+1;
   $('er-from').value=issue?order.indexOf(issue.frames[0])+1:index;$('er-to').value=issue?order.indexOf(issue.frames.at(-1))+1:index;
   $('er-from').max=order.length;$('er-to').max=order.length;$('er-all').checked=issue?.scope==='all';updateFrameFields();
  }
  function statusButtons(){
   const original=editing?doc.issues.find(i=>i.id===editing):null;
   let frames=original?.frames||[];
   if(editMode||!editing){try{frames=getFrames(original?.target||draft?.target);}catch(e){frames=[];}}
   const fixed=new Set((original?.fixed||[]).filter(f=>frames.includes(f))),approved=new Set((original?.approved||[]).filter(f=>frames.includes(f)));
   if(pendingStatus){const affected=pendingStatus.scope==='all'?frames:[pendingStatus.frame];for(const f of affected){fixed.delete(f);approved.delete(f);if(pendingStatus.state==='fixed')fixed.add(f);else if(pendingStatus.state==='approved')approved.add(f);}}
   const current=state().current?.frame;
   $('er-fixed').setAttribute('aria-pressed',String(frames.includes(current)&&fixed.has(current)));
   $('er-fixed-all').setAttribute('aria-pressed',String(frames.length>0&&frames.every(f=>fixed.has(f))));
   $('er-reject').setAttribute('aria-pressed',String(frames.includes(current)&&!fixed.has(current)&&!approved.has(current)));
   $('er-reject-all').setAttribute('aria-pressed',String(frames.length>0&&frames.every(f=>!fixed.has(f)&&!approved.has(f))));
   $('er-approve').setAttribute('aria-pressed',String(frames.includes(current)&&approved.has(current)));
  }
  function pickStatus(value,scope){
   if(editing&&!canSetIssueStatus(doc.issues.find(i=>i.id===editing),value))return;
   if(editing&&!editMode){changeStatus(value,scope);return;}
   pendingStatus={scope,state:value,frame:state().current.frame};statusButtons();
  }
  function renderAddClassPicker(){
   const picker=$('er-add-class-picker'),grid=$('er-add-class-grid'),show=Boolean(draft?.target.kind==='region'&&$('er-type').value==='Add');
   picker.hidden=!show;if(draft)$('er-actions').hidden=true;grid.replaceChildren();if(!show)return;
   const names=[...new Set((ctx.getClasses?.()||[]).map(name=>typeof name==='string'?name:name?.name).filter(name=>typeof name==='string'&&name.trim()))];
   if(!names.length){grid.append(dom('p',ui('Chưa có class để chọn.'),'er-add-class-empty'));return;}
   for(const name of names){const choice=click(name,()=>{draft.target.class=name;renderAddClassPicker();},grid);choice.dataset.noI18n='';choice.setAttribute('aria-pressed',String(draft.target.class===name));}
  }
  function prepareCommentTool(){if(!armed){const s=state();tool=s.selected&&s.current?.objects?.some(o=>o.id===s.selected)?'object':'region';}}
  function toggleCommentTool(){prepareCommentTool();setArmed(!armed);}
  function selectErrorType(type){$('er-type').value=type;const grid=$('er-type-grid');grid.replaceChildren();const types=errorTypes.includes(type)?errorTypes:[...errorTypes,...(type?[type]:[])];for(const name of types){const choice=click(name,()=>selectErrorType(name),grid);choice.dataset.errorType=name;choice.dataset.noI18n='';choice.setAttribute('aria-pressed',String(name===type));}if(draft?.target.kind==='region'&&type!=='Add')delete draft.target.class;renderAddClassPicker();}
  function startEdit(){
   if(!review()||isReferenceMode()||commentOnlyMode())return;
   const issue=doc.issues.find(i=>i.id===editing);if(!issue||!canManageIssue(issue))return;editMode=true;pendingStatus=null;
   $('er-create-fields').hidden=false;$('er-save').hidden=false;$('er-edit').hidden=true;$('er-add-comment').hidden=true;
   selectErrorType(issue.type);$('er-comment').value=issue.comments.at(-1)?.text||'';fillFrameFields(issue);statusButtons();setInfo('Chỉnh loại lỗi, Frame hoặc Comment rồi nhấn Save.');
  }
  function prepareDialog(){
   pausePlay();pendingStatus=null;editMode=false;$('er-comment').value='';setInfo('');$('er-history').replaceChildren();$('er-comments').replaceChildren();$('er-create-fields').hidden=true;$('er-actions').hidden=true;$('er-add-class-picker').hidden=true;$('er-save').hidden=true;$('er-add-comment').hidden=true;$('er-edit').hidden=true;$('er-delete').hidden=true;
  }
  function newIssue(target){
   if(!review()||isReferenceMode()||!ready)return;setArmed(false);draft={target,scene:sceneId,frame:state().current.frame};editing=null;prepareDialog();
   const heading=dom('span',target.kind==='object'?'ID '+target.label:'Vùng point');if(target.kind==='object')heading.dataset.noI18n='';$('er-dialog-title').replaceChildren(heading,document.createTextNode(' · Thêm lỗi'));
   $('er-create-fields').hidden=false;$('er-save').hidden=false;
   selectErrorType(target.kind==='region'&&errorTypes.includes('Add')?'Add':defaultErrorType);fillFrameFields();statusButtons();
   $('er-frame-label').textContent=frameCaption(state().current.frame);dialog.showModal();$('er-type-grid').querySelector('[aria-pressed="true"]').focus();
  }
  async function openIssue(issue,{firstFrame=true}={}){
   if(busy)return;pausePlay();
   const current=state().current?.frame,first=state().manifest.frame_order.find(f=>issue.frames.includes(f)),f=!firstFrame&&issue.frames.includes(current)?current:first;
   const sid=sceneId,request=++navigationEpoch;if(state().current?.frame!==f)await navigate(f);if(request!==navigationEpoch||sid!==sceneId||state().current?.frame!==f)return;
   const object=issue.target.kind==='object'?targetObject(issue):null;if(object)await selectTrack(object.id,true);else ctx.focusTarget?.(issue.target);
   if(request!==navigationEpoch||sid!==sceneId||state().current?.frame!==f)return;
   editing=issue.id;draft=null;setArmed(false);prepareDialog();fillIssue(issue);dialog.showModal();
  }
  async function focusIssue(issue,preferredFrame=null){
   if(busy)return;pausePlay();selectedIssueId=issue.id;applyIssueHighlight();
   const candidates=preferredFrame===null?modeFrames(issue):[preferredFrame],current=state().current?.frame,first=state().manifest.frame_order.find(f=>candidates.includes(f)),f=candidates.includes(current)?current:first;
   const sid=sceneId,request=++navigationEpoch;if(state().current?.frame!==f)await navigate(f);if(request!==navigationEpoch||sid!==sceneId||state().current?.frame!==f)return;
   const object=issue.target.kind==='object'?targetObject(issue):null;if(object)await selectTrack(object.id,true);else ctx.focusTarget?.(issue.target);
   if(request!==navigationEpoch||sid!==sceneId)return;renderOverlay(true);applyIssueHighlight();issueRows.get(issue.id)?.scrollIntoView({block:'nearest'});
  }
  async function stepOpenIssue(direction,global=false){
   if(busy||(!global&&panel.hidden))return;if(!ready){if(!global)return;await showErrorTab();if(!ready)return;}
   const s=state(),order=s.manifest?.frame_order||[],current=s.current?.frame,index=order.indexOf(current);if(index<0)return;
   const openAt=frame=>doc.issues.filter(i=>i.frames.includes(frame)&&frameState(i,frame)==='open');
   const here=openAt(current),selected=here.findIndex(i=>i.id===selectedIssueId);let target=null,targetFrame=current;
   if(selectedIssueId===null||selected<0)target=direction>0?here[0]:here.at(-1);
   else target=here[selected+direction];
   if(!target){const seen=new Set(here.map(i=>i.id));for(let j=index+direction;j>=0&&j<order.length;j+=direction){const candidates=openAt(order[j]).filter(i=>global||!seen.has(i.id));if(candidates.length){target=direction>0?candidates[0]:candidates.at(-1);targetFrame=order[j];break;}}}
   if(!target){message(direction>0?'Không còn lỗi chưa sửa ở frame phía sau.':'Không còn lỗi chưa sửa ở frame phía trước.');return;}
   if(global){await showErrorTab();$('er-search').value='';}listMode=global?'reject':'all';render();await focusIssue(target,targetFrame);
  }
  function actionFrame(issue){const current=state().current?.frame,candidates=modeFrames(issue);if(candidates.includes(current))return current;return state().manifest.frame_order.find(f=>candidates.includes(f))??issue.frames[0];}
  function toggleQuickChoice(issue,value){quickChoice=quickChoice?.id===issue.id&&quickChoice.state===value?null:{id:issue.id,state:value};render();}
  function quickReject(issue){if(!canSetIssueStatus(issue,'open'))return;if(issue.frames.length===1)return quickStatus(issue,'open','frame');toggleQuickChoice(issue,'open');}
  function quickFixed(issue){if(!canSetIssueStatus(issue,'fixed'))return;if(issue.frames.length===1)return quickStatus(issue,'fixed','frame');toggleQuickChoice(issue,'fixed');}
  async function quickStatus(issue,value,scope){
   if(busy||isReferenceMode()||!canSetIssueStatus(issue,value))return;const frame=actionFrame(issue);quickChoice=null;overlayChoice=null;
   try{await write({action:'status',id:issue.id,state:value,scope,frame});render();renderOverlay(true);message('Đã chuyển '+title(issue)+' sang '+(value==='open'?'Reject':stateLabel(value))+(scope==='all'?' toàn bộ frame':` tại Frame ${number(frame)}`)+'.');}catch(e){message(e.message);}
  }
  async function deleteIssue(issue){
   if(!review()||isReferenceMode()||commentOnlyMode()||busy||!issue||!canManageIssue(issue)||!root.confirm(ui('Xóa lỗi ')+line(issue)+'?\n'+ui('Thao tác này sẽ xóa lỗi khỏi danh sách và file XML xuất sau đó.')))return;
   try{await write({action:'delete',id:issue.id});if(selectedIssueId===issue.id)selectedIssueId=null;if(editing===issue.id){editing=null;if(dialog.open)closeIssueDialog();}render();renderOverlay(true);message('Đã xóa lỗi.');}catch(e){message(e.message);}
  }
  async function deleteComment(issue,comment){
   if(!review()||isReferenceMode()||commentOnlyMode()||busy||!canManageComment(issue,comment)||!root.confirm(ui('Xóa comment')+'?'))return;
   try{
    await write({action:'delete-comment',id:issue.id,comment_id:comment.id});
    const currentIssue=doc.issues.find(value=>value.id===issue.id);
    if(editing===issue.id&&dialog.open&&currentIssue)fillIssue(currentIssue);
    render();renderOverlay(true);message(ui('Đã xóa comment.'));
   }catch(error){message(error.message);}
  }
  function fillIssue(issue){
   $('er-dialog-title').replaceChildren(issueCaption(issue));if(scopeCaption(issue))$('er-dialog-title').append(document.createTextNode(' · '+scopeCaption(issue)));
   const f=state().current.frame;$('er-frame-label').textContent=frameCaption(f)+' · '+stateLabel(frameState(issue,f))+` · ${issue.fixed.length} Fixed · ${(issue.approved||[]).length} Approve / ${issue.frames.length} frame`;
   $('er-actions').hidden=true;$('er-add-comment').hidden=false;$('er-edit').hidden=!canManageIssue(issue);$('er-delete').hidden=!canManageIssue(issue);statusButtons();
   for(const [id,text] of [['er-comments',''],['er-history','']])$(id).replaceChildren();
   for(const c of issue.comments){
    const item=dom('div',undefined,'er-note'),meta=dom('small'),actor=dom('span',c.actor||'Thành viên'),body=dom('p',c.text);
    if(c.id)item.dataset.commentId=c.id;
    if(c.actor)actor.dataset.noI18n='';body.dataset.noI18n='';meta.append(actor,document.createTextNode(' · '+new Date(c.at).toLocaleString()));item.append(meta,body);
    if(c.id&&review()&&!isReferenceMode()&&!commentOnlyMode()&&canManageComment(issue,c)){
     item.classList.add('er-note-editable');
     const edit=click('',()=>startCommentEdit(issue,c),item);edit.className='er-note-edit';edit.title=ui('Sửa comment');edit.setAttribute('aria-label',edit.title);
     edit.innerHTML=PENCIL_ICON;
     const actions=dom('div',undefined,'er-note-actions'),remove=click(ui('Xóa comment'),()=>deleteComment(issue,c),actions);
     remove.className='er-note-delete';remove.title=ui('Xóa comment');remove.setAttribute('aria-label',remove.title);item.append(actions);
    }
    $('er-comments').append(item);
   }
   const creatorPlaceholder=review()?creatorComment(issue):null;
   if(creatorPlaceholder){
    const item=dom('div',undefined,'er-note');item.dataset.creatorPlaceholder='true';
    const meta=dom('small'),actor=dom('span',creatorPlaceholder.actor||'Thành viên');
    actor.dataset.noI18n='';meta.append(actor);item.append(meta);
    if(review()&&!isReferenceMode()&&!commentOnlyMode()&&canManageComment(issue,creatorPlaceholder)){
     item.classList.add('er-note-editable');
     const edit=click('',()=>startFirstComment(issue),item);edit.className='er-note-edit';edit.title=ui('Thêm comment');edit.setAttribute('aria-label',edit.title);edit.innerHTML=PENCIL_ICON;
    }
    $('er-comments').append(item);
   }
   for(const event of issue.history){const status=event.state||(event.fixed===true?'fixed':event.fixed===false&&event.action==='status'?'open':null),text=event.action==='status'?(status==='approved'?'Approve':status==='fixed'?'Fixed':'Reject')+' · '+event.frames.length+' frame':event.action==='create'?'Tạo lỗi':event.action==='edit'?'Edit lỗi':event.action==='edit-comment'?'Sửa comment':event.action==='delete-comment'?'Xóa comment':'Thêm comment';const row=dom('div'),actor=dom('span',event.actor||'Thành viên');if(event.actor)actor.dataset.noI18n='';row.append(document.createTextNode(text+' · '),actor,document.createTextNode(' · '+new Date(event.at).toLocaleString()));$('er-history').append(row);}
   syncPermissions();
  }
  function startCommentEdit(issue,comment){
   if(!review()||isReferenceMode()||commentOnlyMode()||busy||!canManageComment(issue,comment))return;
   const item=[...$('er-comments').children].find(node=>node.dataset.commentId===comment.id);
   if(!item)return;
   const meta=item.children[0],editor=dom('div',undefined,'er-note-editor'),textarea=dom('textarea');
   textarea.rows=3;textarea.maxLength=10000;textarea.value=comment.text||'';textarea.setAttribute('aria-label',ui('Sửa comment'));editor.append(textarea);
   const actions=dom('div',undefined,'er-note-actions');
   click(ui('Lưu'),()=>dialogAction(async()=>{
    await write({action:'edit-comment',id:issue.id,comment_id:comment.id,comment:textarea.value});
    fillIssue(doc.issues.find(value=>value.id===issue.id));setInfo(ui('Đã cập nhật comment.'));
   }),actions);
   click(ui('Hủy'),()=>{fillIssue(doc.issues.find(value=>value.id===issue.id));setInfo('');},actions);
   item.replaceChildren(meta,editor,actions);textarea.focus();
  }
  function startFirstComment(issue){
   const placeholder=creatorComment(issue);
   if(!review()||isReferenceMode()||commentOnlyMode()||busy||!placeholder||!canManageComment(issue,placeholder))return;
   const item=[...$('er-comments').children].find(node=>node.dataset.creatorPlaceholder==='true');
   if(!item)return;
   const meta=item.children[0],editor=dom('div',undefined,'er-note-editor'),textarea=dom('textarea');
   textarea.rows=3;textarea.maxLength=10000;textarea.setAttribute('aria-label',ui('Thêm comment'));editor.append(textarea);
   const actions=dom('div',undefined,'er-note-actions');
   click(ui('Lưu'),()=>dialogAction(async()=>{
    if(!textarea.value.trim())throw Error('Hãy nhập comment');
    await write({action:'comment',first_comment:true,id:issue.id,comment:textarea.value});
    closeIssueDialog();message(ui('Đã lưu comment.'));
   }),actions);
   click(ui('Hủy'),()=>{fillIssue(doc.issues.find(value=>value.id===issue.id));setInfo('');},actions);
   item.replaceChildren(meta,editor,actions);textarea.focus();
  }
  async function changeStatus(value,scope){
   if(!canSetIssueStatus(doc.issues.find(i=>i.id===editing),value))return;
   const includeComment=review()&&!commentOnlyMode();
   await dialogAction(async()=>{await write({action:'status',id:editing,state:value,scope,frame:state().current.frame,...(includeComment?{comment:$('er-comment').value}:{})});if(includeComment)$('er-comment').value='';pendingStatus=null;fillIssue(doc.issues.find(i=>i.id===editing));setInfo('Đã lưu trạng thái '+(value==='open'?'Reject':stateLabel(value))+'.');});
  }
  async function addCommentFromDialog(){
   await dialogAction(async()=>{
    await write({action:'comment',id:editing,comment:$('er-comment').value});
    $('er-comment').value='';pendingStatus=null;closeIssueDialog();message(ui('Đã lưu comment.'));
   });
  }
  async function dialogAction(fn){
   dialog.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=true);
   try{await fn();}catch(e){statusButtons();setInfo(e.message,true);}finally{dialog.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=false);if(!dialog.querySelector('#er-create-fields').hidden)updateFrameFields();syncPermissions();}
  }
  function pointer(event,canvas){const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(rect.width,event.clientX-rect.left)),Math.max(0,Math.min(rect.height,event.clientY-rect.top))];}
  function releaseGesture(){if(gesture?.controls)gesture.controls.enabled=gesture.controlsEnabled;gesture=null;selectionRect.hidden=true;$('view').append(selectionRect);}
  function selectRegion(g,s){
   const source=s.cloud?.geometry.getAttribute('position');if(!source){message('Frame chưa có PCD để đánh dấu.');return;}
   let projected=source,indices=null;
   if(g.surface.id){const entry=(s.subpointViews||[]).find(item=>item.id===g.surface.id);if(!entry){message(g.surface.name+' chưa có point đồng bộ để quét. Hãy chọn một ID trước.');return;}projected=entry.points.geometry.getAttribute('position');indices=entry.indices;}
   if(!projected){message('Khung nhìn chưa có point để quét.');return;}
   const a=g.start,b=g.end,rect=g.canvas.getBoundingClientRect(),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let count=0;
   g.surface.camera.updateMatrixWorld();
   for(let j=0;j<projected.count;j++){const p=new E.Vector3(projected.getX(j),projected.getY(j),projected.getZ(j)),ndc=p.clone().project(g.surface.camera),x=(ndc.x+1)*rect.width/2,y=(1-ndc.y)*rect.height/2;if(ndc.z< -1||ndc.z>1||x<Math.min(a[0],b[0])||x>Math.max(a[0],b[0])||y<Math.min(a[1],b[1])||y>Math.max(a[1],b[1]))continue;const index=indices?indices[j]:j,world=new E.Vector3(source.getX(index),source.getY(index),source.getZ(index));count++;for(let k=0;k<3;k++){min[k]=Math.min(min[k],world.getComponent(k));max[k]=Math.max(max[k],world.getComponent(k));}}
   if(!count){message('Vùng chọn không có point.');return;}
   newIssue({kind:'region',center:min.map((v,j)=>(v+max[j])/2),size:min.map((v,j)=>Math.max(.04,max[j]-v)),rotation:[0,0,0]});
   setInfo(`Đã chọn ${count.toLocaleString()} point từ ${g.surface.name}. Vùng 3D dùng đúng các point đồng bộ và được giữ cố định khi áp dụng nhiều frame.`);
  }
  function bindPointer(surface,allowObject){
   const canvas=surface.canvas;canvas.tabIndex=0;
   canvas.addEventListener('pointerdown',e=>{
    if(!armed||!review()||e.button!==0||(!allowObject&&tool!=='region'))return;
    pausePlay();const s=state();if(!s.current)return;
    e.preventDefault();e.stopImmediatePropagation();const xy=pointer(e,canvas),controls=surface.controls;gesture={start:xy,end:xy,id:e.pointerId,frame:s.current.frame,scene:sceneId,controls,controlsEnabled:controls?.enabled!==false,canvas,surface,tool};if(controls)controls.enabled=false;canvas.setPointerCapture(e.pointerId);
    if(tool==='region'){surface.host.append(selectionRect);selectionRect.hidden=false;selectionRect.style.left=xy[0]+'px';selectionRect.style.top=xy[1]+'px';selectionRect.style.width='0';selectionRect.style.height='0';}
   },true);
   canvas.addEventListener('pointermove',e=>{if(!gesture||gesture.canvas!==canvas)return;e.preventDefault();e.stopImmediatePropagation();gesture.end=pointer(e,canvas);const a=gesture.start,b=gesture.end;selectionRect.style.left=Math.min(a[0],b[0])+'px';selectionRect.style.top=Math.min(a[1],b[1])+'px';selectionRect.style.width=Math.abs(a[0]-b[0])+'px';selectionRect.style.height=Math.abs(a[1]-b[1])+'px';},true);
   canvas.addEventListener('pointerup',e=>{
    if(!gesture||gesture.canvas!==canvas)return;e.preventDefault();e.stopImmediatePropagation();const g=gesture;g.end=pointer(e,canvas);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);releaseGesture();
    const s=state();if(g.scene!==sceneId||g.frame!==s.current?.frame)return;
    if(g.tool==='region'){selectRegion(g,s);return;}
    if(Math.hypot(g.end[0]-g.start[0],g.end[1]-g.start[1])>5)return;
    const rect=canvas.getBoundingClientRect(),x=g.end[0]/rect.width*2-1,y=-g.end[1]/rect.height*2+1,a=new E.Vector3(x,y,-1).unproject(s.camera),b=new E.Vector3(x,y,1).unproject(s.camera);let best=null,bestT=Infinity;
    for(const {o,box} of s.boxItems){box.updateMatrixWorld(true);const p=box.worldToLocal(a.clone()),d=box.worldToLocal(b.clone()).sub(p);let lo=0,hi=1;for(let j=0;j<3;j++){const axis=['x','y','z'][j],half=o.size[j]/2;if(Math.abs(d[axis])<1e-12){if(Math.abs(p[axis])>half){hi=-1;break;}}else{let t1=(-half-p[axis])/d[axis],t2=(half-p[axis])/d[axis];if(t1>t2)[t1,t2]=[t2,t1];lo=Math.max(lo,t1);hi=Math.min(hi,t2);if(lo>hi)break;}}if(lo<=hi&&hi>=0&&lo<bestT){best=o;bestT=lo;}}
    if(best){selectTrack(best.id,false);newIssue({kind:'object',id:best.id,label:String(best.label),class:best.class,center:[...best.center],size:[...best.size],rotation:[...best.rotation]});}else message('Chọn một đối tượng hoặc chuyển sang Vùng point.');
   },true);
   canvas.addEventListener('pointercancel',releaseGesture,true);canvas.addEventListener('lostpointercapture',releaseGesture,true);
  }
  function installPointer(){
   const s=state();bindPointer({canvas:s.renderer.domElement,camera:s.camera,controls:s.controls,host:$('view'),name:'3D'},true);
   for(const view of s.subviews||[])bindPointer({id:view.id,canvas:view.r.domElement,camera:view.c,controls:view.ct,host:view.el,name:{subTop:'Overhead',subSide:'Side',subRear:'Rear'}[view.id]||view.id},false);
   root.addEventListener('blur',releaseGesture);
  }
  function setSettings(show){settingsPanel.hidden=!show;settingsButton.setAttribute('aria-expanded',String(!settingsPanel.hidden));}
  async function showErrorTab(){
   $('instanceContent').hidden=true;$('qaContent').hidden=true;panel.hidden=false;
   for(const [id,on] of [['objectsTab',false],['qaTab',false],['errorTab',true]]){$(id).classList.toggle('active',on);$(id).setAttribute('aria-pressed',String(on));}
   if(!ready)await load();render();
  }
  function init(){
   panel=$('errorContent');panel.classList.add('er-panel');panel.setAttribute('aria-label','Danh sách lỗi Review');
   panel.innerHTML='<div class="er-view-row"><div class="er-view-tabs" role="tablist" aria-label="Chế độ hiển thị Error"><button type="button" data-error-mode="all" role="tab" aria-selected="true">All</button><button type="button" data-error-mode="reject" role="tab" aria-selected="false">Reject</button><button type="button" data-error-mode="fixed" role="tab" aria-selected="false">Fixed</button><button type="button" data-error-mode="approved" role="tab" aria-selected="false">Approve</button></div></div><section id="er-settings-panel" class="er-settings-panel" aria-label="Cài đặt Error" hidden><label id="er-current-option"><input id="er-current-only" type="checkbox"> Chỉ frame hiện tại</label><label id="er-show-fixed-option"><input id="er-show-fixed" type="checkbox" checked> Show/Hide Fixed</label><label id="er-show-approved-option"><input id="er-show-approved" type="checkbox" checked> Show/Hide Approve</label><label><input id="er-shown" type="checkbox" checked> Show/Hide Error</label><div class="er-toolbar" hidden aria-hidden="true"><button id="er-import" type="button">Import XML</button><button id="er-export" type="button">Export XML</button><input id="er-file" type="file" accept=".xml,application/xml,text/xml" hidden></div><button id="er-comment-toggle" type="button" hidden>Comment</button></section><div class="er-search-row"><input id="er-search" aria-label="Lọc theo ID hoặc Comment" placeholder="Lọc ID hoặc Comment…"><button id="er-settings-button" class="er-settings-button" type="button" aria-label="Cài đặt Error" aria-haspopup="true" aria-expanded="false" aria-controls="er-settings-panel">⚙</button><button id="er-load" class="er-settings-button" type="button" title="Load XML" aria-label="Load XML"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 8a7 7 0 0 1 11-3l3 3M4 16l3 3a7 7 0 0 0 11-3"/></svg></button></div><small id="er-count" role="status"></small><div id="er-list"></div>';
   settingsButton=$('er-settings-button');settingsPanel=$('er-settings-panel');settingsButton.onclick=()=>setSettings(settingsPanel.hidden);
   labelHost=dom('div',undefined,'er-box-labels');labelHost.id='erBoxLabels';$('view').append(labelHost);
   modebar=dom('div',undefined,'er-modebar');modebar.hidden=true;modebar.innerHTML='<strong>Error</strong><button type="button" data-tool="object">Đối tượng <kbd>1</kbd></button><button type="button" data-tool="region">Vùng point <kbd>2</kbd></button><span>Vùng point: kéo trên 3D / Overhead / Side / Rear · Esc: thoát</span>';$('view').append(modebar);
   selectionRect=dom('div',undefined,'er-selection');selectionRect.hidden=true;$('view').append(selectionRect);
   dialog=dom('dialog',undefined,'er-dialog');dialog.id='reviewErrorDialog';dialog.innerHTML='<div class="er-heading"><h3 id="er-dialog-title"></h3><button id="er-dialog-close" type="button" aria-label="Đóng">×</button></div><p id="er-frame-label"></p><div id="er-create-fields"><fieldset class="er-type-fields"><legend>Loại lỗi</legend><input id="er-type" type="hidden"><div id="er-type-grid" class="er-type-grid" role="group" aria-label="Loại lỗi"></div></fieldset><fieldset class="er-frame-fields"><legend>Frame</legend><div class="er-frame-inputs"><label>Từ <input id="er-from" type="number" min="1" step="1"></label><label>Đến <input id="er-to" type="number" min="1" step="1"></label><label class="er-all-label"><input id="er-all" type="checkbox"> ALL</label></div><small>Số frame trên thanh công cụ (bắt đầu từ 1).</small></fieldset></div><div id="er-comments"></div><label class="er-field er-comment-field"><span>Comment (không bắt buộc)</span><textarea id="er-comment" rows="3" maxlength="10000" placeholder="Có thể để trống, ví dụ lỗi Add/Delete…"></textarea></label><fieldset id="er-actions"><legend>Trạng thái</legend><div class="er-status-grid"><button id="er-reject" class="er-status-button er-state-reject" type="button" aria-pressed="false">Reject</button><button id="er-fixed" class="er-status-button er-state-fixed" type="button" aria-pressed="false">Fixed</button><button id="er-approve" class="er-status-button er-state-approve" type="button" aria-pressed="false">Approve</button><button id="er-reject-all" class="er-status-button er-state-reject" type="button" aria-pressed="false">Reject All Frame</button><button id="er-fixed-all" class="er-status-button er-state-fixed" type="button" aria-pressed="false">Fixed all Frame</button></div></fieldset><div class="er-toolbar"><button id="er-edit" type="button">Edit</button><button id="er-save" type="button">Save</button><button id="er-add-comment" type="button">Thêm comment</button><button id="er-delete" class="danger" type="button">Xóa lỗi</button></div><p id="er-dialog-status" role="status"></p><details><summary>Lịch sử</summary><div id="er-history"></div></details>';
   const addClassPicker=dom('fieldset',undefined,'er-add-class-picker');addClassPicker.id='er-add-class-picker';addClassPicker.hidden=true;const addClassGrid=dom('div',undefined,'er-add-class-grid');addClassGrid.id='er-add-class-grid';addClassPicker.append(dom('legend','Class cần thêm'),addClassGrid);dialog.insertBefore(addClassPicker,$('er-actions'));
   document.body.append(dialog);dialog.addEventListener('close',()=>state().renderer?.domElement.focus({preventScroll:true}));
   $('errorTab').onclick=showErrorTab;$('er-dialog-close').onclick=closeIssueDialog;
   $('er-load').onclick=async()=>{if(busy)return;hoveredIssueId=null;selectedIssueId=null;quickChoice=null;overlayChoice=null;await load();};
   $('er-comment-toggle').onclick=()=>setArmed(!armed);
   modebar.querySelectorAll('[data-tool]').forEach(n=>n.onclick=()=>{tool=n.dataset.tool;releaseGesture();setArmed(true);});
   panel.querySelectorAll('[data-error-mode]').forEach(n=>n.onclick=()=>{listMode=n.dataset.errorMode;selectedIssueId=null;hoveredIssueId=null;quickChoice=null;overlayChoice=null;render();renderOverlay(true);});$('er-shown').onchange=e=>{shown=e.target.checked;if(!shown)overlayChoice=null;render();renderOverlay(true);};$('er-show-fixed').onchange=e=>{showAllFixed=e.target.checked;render();renderOverlay(true);};$('er-show-approved').onchange=e=>{showAllApproved=e.target.checked;render();renderOverlay(true);};$('er-current-only').onchange=render;$('er-search').oninput=render;
   $('er-all').onchange=()=>{updateFrameFields();statusButtons();};for(const id of ['er-from','er-to'])$(id).oninput=statusButtons;$('er-edit').onclick=startEdit;
   $('er-save').onclick=()=>dialogAction(async()=>{
    const existing=editing?doc.issues.find(i=>i.id===editing):null;
    if(!existing&&(!draft||draft.scene!==sceneId||draft.frame!==state().current.frame))throw Error('Frame đã thay đổi, hãy chọn lại đối tượng/vùng point.');
    const comment=$('er-comment').value;
    const target=existing?.target||draft.target;
    if(!existing&&target.kind==='region'&&$('er-type').value==='Add'&&!target.class)throw Error(ui('Hãy chọn class cần thêm.'));
    await write({action:existing?'edit':'create',...(existing?{id:existing.id}:{target}),type:$('er-type').value,scope:frameScope(),frames:getFrames(target),comment,status_change:commentOnlyMode()?null:pendingStatus});
    editMode=false;pendingStatus=null;closeIssueDialog();render();
   });
   $('er-add-comment').onclick=addCommentFromDialog;$('er-delete').onclick=()=>deleteIssue(doc.issues.find(i=>i.id===editing));
   $('er-fixed').onclick=()=>pickStatus('fixed','frame');$('er-fixed-all').onclick=()=>pickStatus('fixed','all');$('er-reject').onclick=()=>pickStatus('open','frame');$('er-reject-all').onclick=()=>pickStatus('open','all');$('er-approve').onclick=()=>pickStatus('approved','frame');
   $('er-import').onclick=()=>$('er-file').click();$('er-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>16*1024*1024)throw Error('XML tối đa 16 MiB');const xml=await file.text();await write({action:'import',xml,filename:file.name});message('Đã import XML Error.');}catch(err){message(err.message);}};
   $('er-export').onclick=async()=>{try{const result=await api('/api/review-errors',{scene_id:sceneId,session:sessionId,action:'export'}),blob=new Blob([result.xml],{type:'application/xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=dom('a');a.href=url;a.download=result.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message);}};
   root.addEventListener('annotation-mode-change',()=>{editMode=false;pendingStatus=null;quickChoice=null;overlayChoice=null;approvedPreviewIds.clear();fixedPreviewIds.clear();if(dialog.open)dialog.close();sync();});
   root.addEventListener('scene-lock-change',()=>{syncPermissions();render();});
   root.addEventListener('operator-account-change',syncAccountPermissions);
   root.addEventListener('keydown',e=>{
    if(e.key==='Escape'){releaseGesture();setArmed(false);quickChoice=null;overlayChoice=null;clearSelectedIssue();render();renderOverlay(true);if(!settingsPanel.hidden){setSettings(false);settingsButton.focus();}return;}
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]')||document.activeElement?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
    if(handleCommentShortcut(e))return;
    const key=e.key.toLowerCase();if(e.shiftKey&&(key==='u'||key==='i')){e.preventDefault();e.stopImmediatePropagation();void stepOpenIssue(key==='i'?1:-1,true).catch(error=>message(error.message));return;}if(!review())return;if(armed&&!e.shiftKey&&(key==='1'||key==='2')){e.preventDefault();e.stopImmediatePropagation();tool=key==='1'?'object':'region';setArmed(true);return;}
    if(key!=='f')return;e.preventDefault();e.stopImmediatePropagation();toggleCommentTool();
   },true);
   overlay=new E.Group();state().world.add(overlay);installPointer();
   $('pointSize').addEventListener('input',()=>renderOverlay(true));
   document.addEventListener('click',e=>{if(!settingsPanel.hidden&&!settingsPanel.contains(e.target)&&!settingsButton.contains(e.target))setSettings(false);if(quickChoice&&!e.target.closest('.er-quick-actions')){quickChoice=null;render();}if(overlayChoice&&!e.target.closest('.er-box-actions')){overlayChoice=null;renderOverlay(true);}if(e.button===0&&selectedIssueId&&!e.target.closest('.er-row,.er-box-badge,#reviewErrorDialog,#errorContent'))clearSelectedIssue();});
   ctx.setOverlayUpdate?.(updateLabels);ctx.setHighlightUpdate?.(applyIssueHighlight);
   root.addEventListener('brycen-language-change',()=>{render();renderOverlay(true);if(editing&&dialog.open){const issue=doc.issues.find(i=>i.id===editing);if(issue){$('er-dialog-title').replaceChildren(issueCaption(issue));if(scopeCaption(issue))$('er-dialog-title').append(document.createTextNode(' · '+scopeCaption(issue)));}}});
   sync();
  }
  function sync(){
   const s=state(),id=s.manifest?.id||null;
   if(sceneId!==id||sceneManifest!==s.manifest){sceneId=id;sceneManifest=s.manifest;sessionId=root.crypto.randomUUID();doc={revision:0,issues:[]};ready=false;epoch++;hoveredIssueId=null;selectedIssueId=null;quickChoice=null;overlayChoice=null;approvedPreviewIds.clear();fixedPreviewIds.clear();releaseGesture();setArmed(false);if(dialog.open)dialog.close();renderKey='';if(id)load();}
   if(gesture&&gesture.frame!==s.current?.frame)releaseGesture();
   if(!review()){releaseGesture();setArmed(false);if($('errorTab').getAttribute('aria-pressed')!=='true')panel.hidden=true;}
   render();renderOverlay();
  }
  function applyHistory(value){
   doc=value;quickChoice=null;overlayChoice=null;approvedPreviewIds.clear();fixedPreviewIds.clear();pendingStatus=null;editMode=false;draft=null;$('er-comment').value='';
   if(!doc.issues.some(i=>i.id===selectedIssueId))selectedIssueId=null;
   if(!doc.issues.some(i=>i.id===hoveredIssueId))hoveredIssueId=null;
   if(dialog.open){const issue=doc.issues.find(i=>i.id===editing);if(issue)fillIssue(issue);else{editing=null;dialog.close();}}
   render();renderOverlay(true);
  }
  async function saveXML(){if(!sceneId||isReferenceMode()||!canWriteReviewData())return true;await write({action:'save'});return true;}
  function toggleShown(){shown=!shown;$('er-shown').checked=shown;overlayChoice=null;renderOverlay(true);return shown;}
  return {init,sync,isMarking:()=>review()&&armed,toggleShown,objectColor,renderOverlay,updateLabels,getDocument:()=>doc,applyHistory,saveXML};
 }
 root.AppReviewErrors={create};
})(window);
