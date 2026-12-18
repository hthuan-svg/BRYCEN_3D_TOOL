'use strict';
const R=window.ReviewUtils,F=window.ReviewFeatures;
const E=window.Engine, $=id=>document.getElementById(id), vec=(...a)=>new E.Vector3(...a);
function createOperatorAccount(storage){
 // [PHASE:P6] Persist the local operator identity used to attribute Error actions.
 const STORAGE_KEY='brycen-bpo3d-operator-account';
 const locations=Object.freeze(['VN_A','VN_C','VN_SC','SP','JP','PL']);
 function read(){
  const raw=storage.getItem(STORAGE_KEY);
  if(!raw)return null;
  let value;
  try{value=JSON.parse(raw);}catch{return null;}
  if(!value||!locations.includes(value.location)||typeof value.name!=='string')return null;
  const name=value.name.trim();
  return name&&name.length<=80?{location:value.location,name}:null;
 }
 function save(value){
  const location=String(value?.location||'');
  const name=String(value?.name||'').trim();
  if(!locations.includes(location))throw Error('Vui lòng chọn vị trí hợp lệ.');
  if(!name)throw Error('Tên không được để trống.');
  if(name.length>80)throw Error('Tên tối đa 80 ký tự.');
  const profile={location,name};
  remember([profile]);storage.setItem(STORAGE_KEY,JSON.stringify(profile));
  return profile;
 }
 function history(){
  let values;try{values=JSON.parse(storage.getItem('brycen-bpo3d-operator-accounts')||'[]');}catch{values=[];}
  const current=read(),seen=new Set(),out=[];
  for(const p of [...(current?[current]:[]),...(Array.isArray(values)?values:[])]){if(!p||!locations.includes(p.location)||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>80)continue;const key=JSON.stringify([p.location,p.name.trim()]);if(!seen.has(key)){seen.add(key);out.push({location:p.location,name:p.name.trim()});}}
  return out;
 }
 function remember(profiles){const seen=new Set(),out=[];for(const p of [...profiles,...history()]){if(!p||!locations.includes(p.location)||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>80)continue;const value={location:p.location,name:p.name.trim()},key=JSON.stringify(value);if(!seen.has(key)){seen.add(key);out.push(value);}}storage.setItem('brycen-bpo3d-operator-accounts',JSON.stringify(out));}
 function display(profile=read()){return profile?profile.location.replaceAll('_','')+'_'+profile.name:'';}
 function actor(){
  const profile=read();
  return profile?`${profile.location} · ${profile.name}`:'';
 }
 return Object.freeze({locations,read,save,actor,history,remember,display});
}
window.OperatorAccount=createOperatorAccount(localStorage);
const normalizeRotationRadians=r=>((r+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
const QAU=window.QAReview;
const pointCache=new window.PointCache({decode:window.createPointDecoder(E,F),maxBytes:(navigator.deviceMemory&&navigator.deviceMemory<=4?128:256)*1024*1024,maxEntries:24,background:typeof Worker==='function'});
window.getAnnotationLidarPoints=async(frame)=>{
 const scene=manifest,key=String(frame),url=scene?.point_urls?.[key];
 if(!scene||!url)throw Error(`Không tìm thấy point cloud của frame ${frame}.`);
 const data=await pointCache.get(url,{format:scene.point_formats?.[key]||'pcd'});
 if(manifest!==scene)throw Error('Scene đã thay đổi khi tải point cloud.');
 const positions=data.attributes?.position?.array;
 if(!positions?.length)throw Error(`Point cloud frame ${frame} không có điểm XYZ.`);
 return positions;
};
let timelineCursor=-1;
const annotationKeyFrames=new Map();
let sceneLock={sceneId:null,token:null,editable:false,owner:'',reason:'',timer:null,heartbeatBusy:false};
// [PHASE:P6] Preserve this tab's lock identity across reloads.
const SCENE_LOCK_TOKEN_PREFIX='brycen-bpo3D-scene-lock-token:';
const LEGACY_SCENE_LOCK_TOKEN_PREFIX='basicai-scene-lock-token:';
function sceneLockToken(id){
 const key=SCENE_LOCK_TOKEN_PREFIX+id;let token=sessionStorage.getItem(key);
 if(!token){const legacyKey=LEGACY_SCENE_LOCK_TOKEN_PREFIX+id;token=sessionStorage.getItem(legacyKey)||crypto.randomUUID();sessionStorage.setItem(key,token);sessionStorage.removeItem(legacyKey);}
 return token;
}
window.annotationReadOnly=false;
window.annotationRequestedMode='review';
let referenceMode=false;
let requestedMode='review';
const REFERENCE_BLOCKED_PATHS=new Set([
 '/api/work-info/admin/table','/api/work-info/admin','/api/annotation','/api/annotation/batch','/api/annotation/bulk-delete','/api/annotation-keys','/api/annotation-fixed',
 '/api/annotation-rotation-lock','/api/track','/api/track/rename','/api/ontology',
 '/api/review','/api/review/tag-percent','/api/review-errors','/api/qa/scan',
 '/api/qa/mark','/api/qa/bulk','/api/qa/import','/api/review-history','/api/preferences',
 '/api/settings','/api/connect','/api/login','/api/download',
]);
const ACCOUNT_ACTIVITY_PATHS=new Set(['/api/annotation','/api/annotation/batch','/api/annotation/track-attributes','/api/annotation-keys','/api/track','/api/track/rename']);
// [PHASE:P4] Keep the selected mode separate from whether this scene is editable.
function startupPanelMode(editable,reference=referenceMode){return reference?'review':requestedMode==='annotation'&&editable?'annotation':'review';}
// [PHASE:P6] Scene-local track state for Annotation's Fixed geometry mode.
const annotationFixedTracks=new Set();
const annotationFixedRanges=new Map();
const annotationKeyId=(id,frame)=>`${id}|${frame}`;
function annotationKeyValue(id,frame){
 const key=annotationKeyId(id,frame);
 return annotationKeyFrames.get(key)===true;
}
const SVG_NS='http://www.w3.org/2000/svg';
function ic(name,cls='ic'){const s=document.createElementNS(SVG_NS,'svg'),u=document.createElementNS(SVG_NS,'use');s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');if(name==='warning-mark')s.setAttribute('viewBox','0 0 24 24');u.setAttribute('href','#i-'+name);s.append(u);return s;}
function okStatus(id,text){$(id).textContent=text;$(id).className='statusOk';}
let manifest=null,current=null,frameIndex=-1,selected=null,labelMode=0,classLabelMode=0,cloud=null,labels=[],generation=0,abort=null,playing=false,playEpoch=0,ontology=null,scenes=[],loading=false;
let bulkIds=[];
let listVisibleIds=null;
let reviewStatusDetails={};
let tagPercent=100,tagPercentBusy=false,tagIgnoreAI=false;
const hiddenClasses=new Set(),hiddenTrackIds=new Set(),boxItems=[],cameraTransforms=[{scale:1,x:0,y:0},{scale:1,x:0,y:0}];
let originAxes=null;
let renderer,world,camera,controls,boxes,subworld,subpoints,subbox,trackingPreviewGroup,trackingPreviewSubGroup;
const subviews=[],subpointViews=[];
let reviewErrors=null,reviewOverlayUpdate=null,workTimer=null,warningHighlightUpdate=null;
let qaHighlight={hovered:null,selected:null};
let workTimerPaused=false;
let workTimerModeChange=Promise.resolve(true);
let modeSwitchBusy=false;
let ensureOperatorAccount=()=>Promise.resolve();
function initReviewComments(){
 reviewErrors=window.AppReviewErrors.create({
  $,E,api,getState:()=>({manifest,current,selected,renderer,world,camera,controls,cloud,boxItems,subviews,subpointViews}),
  navigate:async frame=>{if(frame!==current?.frame)await loadFrame(manifest.frame_order.indexOf(frame));},
  selectTrack,drawBoxes:drawSceneBoxes,pausePlay,message,dispose,
   isReferenceMode:()=>referenceMode,canWriteReviewData:()=>sceneLock.editable,getOperatorAccount:()=>window.OperatorAccount.read(),
  focusTarget:focusReviewTarget,getClasses:()=>allClasses().map(c=>c.name),
  setOverlayUpdate:fn=>{reviewOverlayUpdate=fn;},applyWarningHighlights,setHighlightUpdate:fn=>{warningHighlightUpdate=fn;}
 });reviewErrors.init();
}
async function saveReviewErrorXML(){
 if(!reviewErrors)return true;
 await reviewErrors.saveXML();return true;
}
let selectionPoints=null,selectionPreviewFrame=null,trajectoryGroup,showTrajectory=false,edgeExtensionGroup,showEdgeExtension=false,subEdgeExtensionGroup=null;
let interpolationIndex=[],interpolationManifest=null;
let hideOthers=false,hideSelected=false,frameWarningItems=[];
let warningPanelCollapsed=false;
const warningFrameCache=new Map(),timelineWarningIndex=new Map();let timelineWarningIndexReady=false,timelineScanJob=null;
const skippedIds=new Set();
const checkedIds=new Set(),changedIds=new Set(),reviewPending=new Set();
let rangeGroup,preferencesState={language:"vi",show_range:false},startupSession=null,sessionTimer;
async function api(path,body,options={}){
 if(referenceMode&&REFERENCE_BLOCKED_PATHS.has(path))throw new Error('Phiên Tham khảo chỉ cho phép xem; hãy chuyển sang Annotation hoặc Review để thao tác.');
 const history=window.ReviewHistory?.begin(path,body);
 const requestBody=body===undefined?undefined:{...body,...(history||{}),...(ACCOUNT_ACTIVITY_PATHS.has(path)?{account:window.OperatorAccount?.actor()||''}:{}),...(path!=='/api/scene-lock'&&body.scene_id===sceneLock.sceneId&&sceneLock.token?{_scene_lock_token:sceneLock.token}:{})};
 try{
  for(let attempt=0;;attempt++){
   const headers={...(requestBody===undefined?{}:{'Content-Type':'application/json'}),...window.BrycenAuth?.authHeaders?.()};
   const r=await fetch(path,{headers,...(requestBody===undefined?{}:{method:'POST',body:JSON.stringify(requestBody)}),...(options.keepalive?{keepalive:true}:{}),...(options.signal?{signal:options.signal}:{})});
   const d=await r.json().catch(()=>null);
   if(!r.ok){
    if(attempt===0&&r.status===401&&d?.code==='AUTH_REQUIRED'&&path!=='/api/auth/login'&&window.BrycenAuth){await window.BrycenAuth.recover();continue;}
    throw Error(d?.error||`HTTP ${r.status}`);
   }
   if(d&&typeof d==='object'&&d.activity_log_error)console.error('Operation completed but activity log could not be written:',d.activity_log_error);
   window.ReviewHistory?.observe(r.headers?.get?.('X-Review-History'));
   return d;
  }
 }
 finally{if(history)window.ReviewHistory.end();}
}
async function refreshHistory(kind,value){
 if(kind.startsWith('error.'))reviewErrors.applyHistory(value);
 else if(kind.startsWith('review.')){
  checkedIds.clear();skippedIds.clear();changedIds.clear();for(const id of value.checked)checkedIds.add(id);for(const id of value.skipped)skippedIds.add(id);for(const id of value.changed)changedIds.add(id);
  reviewStatusDetails=value.status_details||{};tagPercent=value.tag_sampling?.percent||100;tagIgnoreAI=value.tag_sampling?.ignore_ai===true;$('tagPercent').value=String(tagPercent);$('tagIgnoreAI').checked=tagIgnoreAI;buildClasses();updateReviewed();
 }else if(kind==='preferences'){
  preferencesState=value;window.AnnotationClassLocks?.refresh();window.I18n.setLanguage(value.language);rebuildRangeRings();showRanges(value.show_range);QAU.configure(value);updateColorControls();loadFeaturePreferences();applyPointColors();updateSubviewColors();await QAU.load();computeFrameWarnings();drawBoxes();buildClasses();updateTimeline();
 }else if(kind.startsWith('qa.')){await QAU.load();computeFrameWarnings();drawBoxes();buildClasses();updateTimeline();}
}
let noticeTimer=null;
function message(text){
 const notice=$('notice');
 notice.textContent=text;
 notice.hidden=!text;
 if(noticeTimer!==null)window.clearTimeout(noticeTimer);
 noticeTimer=null;
 if(text)noticeTimer=window.setTimeout(()=>{notice.hidden=true;noticeTimer=null;},10000);
}
window.refreshFrameErrors=async function(){
 if(!manifest||!current)return false;
 const sceneId=manifest.id,frame=current.frame,requestGeneration=generation;
 const data=await api('/api/frame?id='+encodeURIComponent(sceneId)+'&frame='+encodeURIComponent(frame));
 if(requestGeneration!==generation||manifest?.id!==sceneId||current?.frame!==frame)return false;
 if(!Array.isArray(data.errors))throw Error('Thiếu danh sách lỗi của frame');
 current.errors=data.errors;
 message(data.errors.join('\n'));
 return true;
};
function updateSceneLockBadge(){
 const badge=$('sceneLockBadge');if(!badge)return;
 const actor=sceneLock.editable&&!referenceMode?window.OperatorAccount?.actor?.()||'':'';
 const text=referenceMode?'Tham khảo · Chỉ xem':sceneLock.editable?window.I18n.translate('Đang chỉnh sửa')+(actor?' · '+actor:''):window.I18n.translate('Chỉ xem')+(sceneLock.owner?' · '+sceneLock.owner:'');
 badge.hidden=!sceneLock.sceneId&&!referenceMode;
 badge.classList.toggle('readOnly',referenceMode||!sceneLock.editable);
 badge.textContent=text;
 badge.title=sceneLock.reason||(!sceneLock.editable&&sceneLock.owner)||text;
}
function setSceneReadOnly(value){
 const readOnly=value||workTimerPaused||referenceMode;
 updateSceneLockBadge();
 if(window.annotationReadOnly===readOnly)return;
 window.annotationReadOnly=readOnly;
 window.annotationEditorActions?.setReadOnly?.(readOnly);
 if(manifest)buildClasses();
 window.dispatchEvent(new Event('scene-lock-change'));
}
function setWorkTimerPauseLock(paused){
 if(workTimerPaused===paused)return;
 workTimerPaused=paused;
 setSceneReadOnly(!sceneLock.editable||loading);
}
async function releaseSceneLock({preserveReadOnly=false}={}){
 const old=sceneLock;
 if(old.timer)clearInterval(old.timer);
 sceneLock={sceneId:null,token:null,editable:false,owner:'',reason:'',timer:null,heartbeatBusy:false};
 setSceneReadOnly(preserveReadOnly);
 if(!old.sceneId||!old.token)return;
 try{
  const result=await api('/api/scene-lock',{action:'release',scene_id:old.sceneId,token:old.token});
  if(result.released&&sessionStorage.getItem(SCENE_LOCK_TOKEN_PREFIX+old.sceneId)===old.token)
   sessionStorage.removeItem(SCENE_LOCK_TOKEN_PREFIX+old.sceneId);
 }
 catch(error){console.warn('Could not release scene lock:',error);}
}
function releaseSceneLockOnPageHide(event){
 if(event?.persisted)return;
 if(window.annotationEditorActions?.hasUnsavedEdits?.())return;
 const old=sceneLock;if(old.timer)clearInterval(old.timer);
 if(old.sceneId&&old.token){
  const body=JSON.stringify({action:'release',scene_id:old.sceneId,token:old.token});
  fetch('/api/scene-lock',{method:'POST',headers:{'Content-Type':'application/json',...window.BrycenAuth?.authHeaders?.()},body,keepalive:true}).catch(()=>{});
 }
}
async function heartbeatSceneLock(){
 if(!sceneLock.sceneId||!sceneLock.token||sceneLock.heartbeatBusy)return;
 sceneLock.heartbeatBusy=true;const active=sceneLock;
 try{
  try{await api('/api/scene-lock',{action:'heartbeat',scene_id:active.sceneId,token:active.token});active.editable=true;active.reason='';}
  catch(heartbeatError){
   if(sceneLock!==active)return;
   const result=await api('/api/scene-lock',{action:'acquire',scene_id:active.sceneId,token:active.token,owner:window.OperatorAccount?.actor()||''});
   if(sceneLock!==active)return;
   active.editable=result.editable===true;active.owner=result.owner||active.owner;
   active.reason=result.reason||(!active.editable?heartbeatError.message:'');
  }
  if(sceneLock!==active)return;
  setSceneReadOnly(!active.editable||loading);
  if(active.editable){
   if($('notice').textContent.startsWith('Mất quyền chỉnh sửa cảnh;'))message('');
  }else message(`Mất quyền chỉnh sửa cảnh; đã chuyển sang chế độ chỉ xem. ${active.reason}${active.owner?' ('+active.owner+')':''}`);
 }
 catch(error){
  if(sceneLock!==active)return;
  active.editable=false;active.reason=error.message;active.owner=active.owner||'Người dùng khác';
  setSceneReadOnly(true);message('Mất quyền chỉnh sửa cảnh; đã chuyển sang chế độ chỉ xem. '+error.message);
 }finally{active.heartbeatBusy=false;}
}
async function acquireSceneLock(id){
 if(!id)return null;
 const token=sceneLockToken(id),result=await api('/api/scene-lock',{action:'acquire',scene_id:id,token,owner:window.OperatorAccount?.actor()||''});
 sceneLock={sceneId:id,token,editable:result.editable===true,owner:result.owner||'',reason:result.reason||'',timer:null,heartbeatBusy:false};
 setSceneReadOnly(!sceneLock.editable||loading);
 if(sceneLock.editable)sceneLock.timer=setInterval(heartbeatSceneLock,5000);
 else message(`Cảnh đang ở chế độ chỉ xem${sceneLock.owner?' — '+sceneLock.owner+' đang giữ quyền chỉnh sửa':''}${sceneLock.reason?': '+sceneLock.reason:''}.`);
 return token;
}
window.addEventListener('pagehide',releaseSceneLockOnPageHide);
function dispose(o){o?.traverse(n=>{n.geometry?.dispose();if(n.material)for(const m of(Array.isArray(n.material)?n.material:[n.material]))m.dispose();});}
function clearGroup(g){while(g.children.length){const o=g.children[0];g.remove(o);dispose(o);}}
function init3D(){
 E.Object3D.DEFAULT_UP.set(0,0,1);
 world=new E.Scene();world.background=new E.Color('#050609');boxes=new E.Group();world.add(boxes);trackingPreviewGroup=new E.Group();world.add(trackingPreviewGroup);originAxes=new E.AxesHelper(3);for(const material of (Array.isArray(originAxes.material)?originAxes.material:[originAxes.material])){material.transparent=true;material.depthWrite=false;}world.add(originAxes);trajectoryGroup=new E.Group();world.add(trajectoryGroup);edgeExtensionGroup=new E.Group();world.add(edgeExtensionGroup);initRanges();
 renderer=new E.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));$('view').append(renderer.domElement);
 camera=new E.PerspectiveCamera(55,1,.05,10000);camera.position.set(25,-40,28);controls=new E.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;window.activeViewPresets=window.ViewPresets.bind({$,camera,controls,blocked:()=>workTimerPaused,getObject:()=>viewObject(),keyboardBlocked:()=>reviewErrors?.isMarking()===true});
 const resize=()=>{const w=Math.max(1,$('view').clientWidth),h=Math.max(1,$('view').clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe($('view'));resize();
 subworld=new E.Scene();subworld.background=new E.Color('#080a0e');trackingPreviewSubGroup=new E.Group();subworld.add(trackingPreviewSubGroup);
 for(const [id,position,up,dims] of [['subTop',[0,0,30],[1,0,0],[1,0]],['subSide',[0,-30,0],[0,0,1],[0,2]],['subRear',[-30,0,0],[0,0,1],[1,2]]]){
  const el=$(id),r=new E.WebGLRenderer({antialias:true});r.setPixelRatio(Math.min(devicePixelRatio,2));el.append(r.domElement);const c=new E.OrthographicCamera(-5,5,5,-5,.01,1000);c.position.set(...position);c.up.set(...up);c.lookAt(0,0,0);const ct=new E.OrbitControls(c,r.domElement);ct.enableRotate=false;ct.enableDamping=true;
  c.layers.enable({subTop:1,subSide:2,subRear:3}[id]);const entry={id,el,r,c,ct,dims};subviews.push(entry);el.title='Nhấp đúp để đặt lại góc nhìn này';el.addEventListener('dblclick',()=>resetSubviewCamera(entry));new ResizeObserver(()=>resizeSub(entry)).observe(el);
 }
 renderer.setAnimationLoop(()=>{if(workTimerPaused)return;window.activeViewPresets?.sync();controls.update();updateOriginAxesFade();updateDirectionArrowFade();camera.updateMatrixWorld();for(const l of labels){const p=l.position.clone().project(camera);const visible=p.z>-1&&p.z<1&&p.x>-1&&p.x<1&&p.y>-1&&p.y<1;l.node.hidden=!visible;l.node.style.left=(p.x+1)*$('view').clientWidth/2+'px';l.node.style.top=(-p.y+1)*$('view').clientHeight/2+'px';}updateRangeLabels();reviewOverlayUpdate?.();renderer.render(world,camera);if(!$('workspace').classList.contains('noSub'))for(const s of subviews){s.ct.update();s.r.render(subworld,s.c);}});
 let start;renderer.domElement.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY]});renderer.domElement.addEventListener('pointerup',e=>{if(e.button!==0||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return;pick(e);});
}
function updateDirectionArrowFade(){
 const id=window.activeViewPresets?.driverObjectId()??null;
 for(const arrow of boxes.children){if(!Object.hasOwn(arrow.userData,'directionTrackId'))continue;const faded=id!==null&&arrow.userData.directionTrackId===id;arrow.traverse(node=>{if(!node.material)return;const materials=Array.isArray(node.material)?node.material:[node.material];for(const material of materials){if(material.transparent!==faded){material.transparent=faded;material.needsUpdate=true;}material.opacity=faded?.08:1;material.depthWrite=!faded;}});}
}
function updateOriginAxesFade(){
 if(!originAxes||!camera)return;
 const opacity=window.ViewPresets.axesOpacity(camera.position.length());
 for(const material of (Array.isArray(originAxes.material)?originAxes.material:[originAxes.material]))material.opacity=opacity;
 originAxes.visible=opacity>.005;
}
function initRanges(){
 rangeGroup=new E.Group();rangeGroup.visible=false;
 world.add(rangeGroup);rebuildRangeRings();
}
function rebuildRangeRings(){
 clearGroup(rangeGroup);$('rangeLabels').replaceChildren();
 for(const radius of preferencesState.range_radii||[70,100]){
  const values=[];for(let i=0;i<512;i++){const a=i/512*Math.PI*2,b=(i+1)/512*Math.PI*2;values.push(radius*Math.cos(a),radius*Math.sin(a),0,radius*Math.cos(b),radius*Math.sin(b),0);}
  const g=new E.BufferGeometry();g.setAttribute('position',new E.BufferAttribute(new Float32Array(values),3));rangeGroup.add(new E.LineSegments(g,new E.LineBasicMaterial({color:'#ffdc32',depthTest:false,transparent:true,opacity:.85})));
  const label=document.createElement('span');label.dataset.radius=String(radius);label.textContent=radius+' m';$('rangeLabels').append(label);
 }
 updateRangeLabels();
}
function setupRangeSettings(){
 const list=$('rangeSettingsList'),dialog=$('rangeSettingsDialog');
 const add=radius=>{
  const row=document.createElement('div'),input=document.createElement('input'),unit=document.createElement('span'),remove=document.createElement('button');
  row.className='rangeSettingsRow';input.type='number';input.min='0.01';input.max='100000';input.step='any';input.value=String(radius);input.setAttribute('aria-label','Bán kính (m)');unit.textContent='m';remove.type='button';remove.textContent='Xóa';remove.title='Xóa vòng';remove.onclick=()=>row.remove();row.append(input,unit,remove);list.append(row);
 };
 $('rangeSettingsButton').onclick=()=>{list.replaceChildren();for(const radius of preferencesState.range_radii||[70,100])add(radius);$('rangeSettingsStatus').textContent='';window.AnnotationClassLocks?.renderSettings();dialog.showModal();};
 $('rangeSettingsAdd').onclick=()=>{const values=[...list.querySelectorAll('input')].map(n=>Number(n.value));add(Math.max(0,...values)+10);};
 $('rangeSettingsSave').onclick=async()=>{
  const button=$('rangeSettingsSave');button.disabled=true;
  try{if($('instances').dataset.panelMode==='annotation')await window.AnnotationClassLocks?.applySettings();const payload={range_radii:[...list.querySelectorAll('input')].map(n=>Number(n.value))};if($('instances').dataset.panelMode==='annotation')payload.annotation_locked_classes=[...$('annotationClassLockList').querySelectorAll('input:checked')].map(n=>n.value);const result=await api('/api/preferences',payload);preferencesState.range_radii=result.range_radii;preferencesState.annotation_locked_classes=result.annotation_locked_classes;window.AnnotationClassLocks?.refresh();buildClasses();rebuildRangeRings();dialog.close();}
  catch(e){$('rangeSettingsStatus').textContent=e.message;}
  finally{button.disabled=false;}
 };
}
function updateRangeLabels(){
 if(!rangeGroup?.visible)return;
 for(const node of $('rangeLabels').children){const p=vec(Number(node.dataset.radius),0,0).project(camera);node.hidden=p.z< -1||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1;node.style.left=(p.x+1)*$('view').clientWidth/2+'px';node.style.top=(-p.y+1)*$('view').clientHeight/2+'px';}
}
function showRanges(show){rangeGroup.visible=show;$('rangeLabels').hidden=!show;$('toggleRange').classList.toggle('active',show);$('toggleRange').setAttribute('aria-pressed',String(show));}
function sessionPayload(){return manifest&&current?{scene_id:manifest.id,frame:current.frame,selected}:null;}
function rememberSession(){if(sessionTimer)return;sessionTimer=setTimeout(()=>{sessionTimer=null;const data=sessionPayload();if(data)api('/api/session',data).catch(()=>{});},250);}
function flushSession(){const data=sessionPayload();if(data)fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json',...window.BrycenAuth?.authHeaders?.()},body:JSON.stringify(data),keepalive:true}).catch(()=>{});}
function resizeSub(s){
 const w=Math.max(1,s.el.clientWidth),h=Math.max(1,s.el.clientHeight);if(s.viewportWidth!==w||s.viewportHeight!==h){s.r.setSize(w,h);s.viewportWidth=w;s.viewportHeight=h;}
 const size=s.fitSize||viewObject()?.size||[8,5,4],halfY=Math.max(size[s.dims[1]]/2+.5,(size[s.dims[0]]/2+.5)/(w/h));s.c.left=-halfY*w/h;s.c.right=halfY*w/h;s.c.top=halfY;s.c.bottom=-halfY;s.c.updateProjectionMatrix();
}
function resetSubviewCamera(s,o=viewObject()){
 s.fitSize=o?o.size.slice():null;s.c.zoom=1;s.ct.target.set(0,0,0);s.c.position.set(...{subTop:[0,0,30],subSide:[0,-30,0],subRear:[-30,0,0]}[s.id]);s.ct.update();resizeSub(s);
}
function activeObject(){return current?.objects.find(o=>o.id===selected);}
function viewObject(){return activeObject()||interpolationObjects().find(o=>o.id===selected);}
function focusReviewTarget(o){
 if(!o)return;
 const target=vec(...o.center),direction=vec(1,-1.6,.8).normalize(),right=vec(0,0,1).cross(direction).normalize(),up=direction.clone().cross(right).normalize(),pose=new E.Object3D();
 pose.rotation.set(...(o.rotation||[0,0,0]),'XYZ');camera.updateProjectionMatrix();
 const fill=.65,px=camera.projectionMatrix.elements[0],py=camera.projectionMatrix.elements[5];let distance=.8;
 for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
  const corner=vec(o.size[0]*x,o.size[1]*y,o.size[2]*z).applyQuaternion(pose.quaternion),depth=corner.dot(direction);
  distance=Math.max(distance,depth+Math.max(Math.abs(corner.dot(right))*px/fill,Math.abs(corner.dot(up))*py/fill,(camera.near||.05)*2));
 }
 camera.up.set(0,0,1);controls.target.copy(target);camera.position.copy(target).addScaledVector(direction,distance);controls.update();
}
function focusObject(){focusReviewTarget(viewObject());}
function fit(){let center=vec(0,0,0),radius=40;if(cloud){cloud.geometry.computeBoundingBox();const b=cloud.geometry.boundingBox;center=b.getCenter(vec());radius=Math.max(10,b.getSize(vec()).length()*.55);}else if(current?.objects.length){center=vec(...current.objects[0].center);}radius*=Math.max(1,1/camera.aspect);controls.target.copy(center);camera.up.set(0,0,1);camera.position.copy(center).add(vec(radius,-radius,radius*.8));controls.update();}
function makeBox(o,active=false,local=false){const base=new E.BoxGeometry(...o.size),edges=new E.EdgesGeometry(base);base.dispose();edges.userData.boxSize=o.size.slice();const box=new E.LineSegments(edges,new E.LineBasicMaterial({color:local?'#ffffff':active?'#ff0000':o.color,depthTest:!active}));if(!local){box.position.set(...o.center);box.rotation.set(...o.rotation,'XYZ');}box.renderOrder=active?10:1;box.updateMatrixWorld(true);return box;}
function drawTrackingPositionPreview(){
 clearGroup(trackingPreviewGroup);clearGroup(trackingPreviewSubGroup);
 const preview=window.annotationTrackingPreview;
 if(!preview)return;
 if(preview.sceneId!==manifest?.id||preview.frame!==current?.frame||window.annotationReadOnly===true){window.annotationTrackingPreview=null;return;}
 const object={...preview.object,color:'#ffad33'};
 const box=makeBox(object,false);box.material.color.set('#ffad33');box.renderOrder=12;trackingPreviewGroup.add(box);
 const source=activeObject();if(!source)return;
 const sourcePose=new E.Object3D(),targetPose=new E.Object3D();
 sourcePose.rotation.set(...source.rotation,'XYZ');targetPose.rotation.set(...object.rotation,'XYZ');
 const inverse=sourcePose.quaternion.clone().invert();
 const relativePosition=new E.Vector3(...object.center).sub(new E.Vector3(...source.center)).applyQuaternion(inverse);
 const relativeRotation=inverse.multiply(targetPose.quaternion);
 const relativeEuler=new E.Object3D();relativeEuler.quaternion.copy(relativeRotation);
 relativeEuler.rotation.setFromQuaternion(relativeRotation,'XYZ');
 const subBox=makeBox(object,false,true);subBox.material.color.set('#ffad33');
 subBox.position.copy(relativePosition);subBox.rotation.copy(relativeEuler.rotation);subBox.renderOrder=12;
 trackingPreviewSubGroup.add(subBox);
}
function drawTrajectory(){
 clearGroup(trajectoryGroup);
 if(!showTrajectory||!manifest||!selected)return;
 const track=manifest.tracks.find(t=>t.id===selected);if(!track||!objectVisible(track))return;
 const positions=R.trajectorySegments(track.centers);
 if(positions.length){
  const geometry=new E.BufferGeometry();geometry.setAttribute('position',new E.BufferAttribute(new Float32Array(positions),3));
  const line=new E.LineSegments(geometry,new E.LineBasicMaterial({color:'#ff69b4',depthTest:false}));line.renderOrder=9;trajectoryGroup.add(line);
 }
 const centers=(track.centers||[]).filter(v=>Number.isFinite(v.frame)&&Array.isArray(v.center)&&v.center.length===3&&v.center.every(Number.isFinite));
 if(centers.length){
  const geometry=new E.BufferGeometry();geometry.setAttribute('position',new E.BufferAttribute(new Float32Array(centers.flatMap(v=>v.center)),3));
  const material=new E.PointsMaterial({color:'#ffdc32',size:8,sizeAttenuation:false,depthTest:false,depthWrite:false});
  // Circular screen-space markers retain their size while orbiting or zooming.
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif (distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;');};
  const keys=new E.Points(geometry,material);keys.renderOrder=11;trajectoryGroup.add(keys);
 }
}
function toggleTrajectory(){showTrajectory=!showTrajectory;drawTrajectory();$('trajectory').classList.toggle('active',showTrajectory);$('trajectory').setAttribute('aria-pressed',String(showTrajectory));}
function interpolationObjects(){
 if(!manifest||!current||!selected||preferencesState.show_interpolation===false)return [];
 if(interpolationManifest!==manifest){interpolationManifest=manifest;interpolationIndex=F.interpolationTracks(manifest.tracks,manifest.frame_order);}
 const present=new Set(current.objects.map(o=>o.id)),index=manifest.frame_order.indexOf(current.frame);
 return interpolationIndex.filter(track=>
  track.id===selected&&!present.has(track.id)&&(!listVisibleIds||listVisibleIds.has(track.id))&&track.samples?.length&&
  !track.samples.some(sample=>sample.frame===current.frame)
 ).map(track=>F.interpolatedBox(track,index,E)).filter(Boolean);
}
function makeInterpolationBox(o,local=false){
 const geometry=new E.BufferGeometry();geometry.setAttribute('position',new E.BufferAttribute(new Float32Array(F.dashedBoxSegments(o.size)),3));
 const box=new E.LineSegments(geometry,new E.LineBasicMaterial({color:local?'#ffffff':o.id===selected?'#ff0000':o.color,depthTest:false}));
 if(!local){box.position.set(...o.center);box.rotation.set(...o.rotation,'XYZ');}box.renderOrder=7;box.updateMatrixWorld(true);return box;
}
function drawInterpolation(){
 for(const o of interpolationObjects()){
  if(!objectVisible(o))continue;const box=makeInterpolationBox(o);box.userData.warningBase={color:box.material.color.clone(),opacity:box.material.opacity,linewidth:box.material.linewidth,depthTest:box.material.depthTest,renderOrder:box.renderOrder};boxes.add(box);boxItems.push({o,box});
  const node=document.createElement('button');node.className='interpolationLabel';const kind=o.mode==='between'?'Nội suy':'Dự đoán';node.textContent=kind+' · ID '+o.label;node.title=o.class+' · '+kind+' · '+o.source_frames.join(' → ');node.onclick=()=>{node.blur();selectTrack(o.id,false);};node.classList.toggle('selected',o.id===selected);$('labels').append(node);labels.push({node,position:vec(0,0,o.size[2]/2+.3).applyQuaternion(box.quaternion).add(vec(...o.center))});
 }
}
function syncInterpolationButton(){const show=preferencesState.show_interpolation!==false;$('interpolation').classList.toggle('active',show);$('interpolation').setAttribute('aria-pressed',String(show));}
function toggleInterpolation(){preferencesState.show_interpolation=preferencesState.show_interpolation===false;syncInterpolationButton();drawBoxes();updateSelectionPoints();updateSubviews();updateInfo();saveDisplayPreferences({show_interpolation:preferencesState.show_interpolation});}
function warningLabelText(object,warnings){
 const lines=[...new Set(warnings.map(w=>String(w.content||w.text||'').replace(/^ID\s+[^:]+:\s*(?:Box|Error)\s*-\s*/i,'')))];
 return lines.map((line,index)=>(index?'    - ':'ID '+object.label+' - ')+line).join('\n');
}
function applyWarningHighlights(){
 const target=qaHighlight.hovered||qaHighlight.selected,active=target&&current&&target.frame===current.frame?target.id:null;
 for(const {o,box} of boxItems){const base=box.userData.warningBase;if(!base)continue;box.material.color.copy(base.color);box.material.opacity=base.opacity;box.material.linewidth=base.linewidth;box.material.depthTest=base.depthTest;box.renderOrder=base.renderOrder;
  if(o.id===active){box.material.color.set('#ffe66d');box.material.opacity=1;box.material.linewidth=5;box.material.depthTest=false;box.renderOrder=25;}
 }
 for(const badge of document.querySelectorAll('.boxWarning[data-qa-id],#warningPanel [data-qa-id]'))badge.classList.toggle('qa-highlight',badge.dataset.qaId===active);
}
function drawBoxes(){if(reviewErrors)reviewErrors.renderOverlay(true);else drawSceneBoxes();}
function drawSceneBoxes(){
 drawTrajectory();drawEdgeExtension();
 clearGroup(boxes);boxItems.length=0;for(const l of labels)l.node.remove();labels=[];
 if(!current)return;
 for(const o of current.objects){if(!objectVisible(o))continue;const box=makeBox(o,o.id===selected),reviewColor=reviewErrors?.objectColor(o);if(reviewColor)box.material.color.set(reviewColor);boxes.add(box);boxItems.push({o,box});
  const direction=vec(1,0,0).applyQuaternion(box.quaternion),arrowLength=F.directionArrowDisplayLength(o),headLength=F.directionArrowHeadLength(o),headWidth=F.directionArrowHeadWidth(o);const arrow=new E.ArrowHelper(direction,vec(...o.center),arrowLength,o.id===selected?'#ff0000':o.color,headLength,headWidth);arrow.userData.directionTrackId=o.id;boxes.add(arrow);
  const warnings=frameWarningItems.filter(w=>w.id===o.id||w.ids?.includes(o.id));
  let warningStack=null;
  if(warnings.length&&QAU.isShown()){warningStack=document.createElement('div');warningStack.className='objectLabelStack';const n=document.createElement('button');n.className='boxWarning'+(warnings.every(w=>w.qa&&w.checked)?' qaReviewed':'');n.title=warnings.map(w=>w.text).join('\n');n.setAttribute('aria-label',n.title);n.append(ic('warning-mark','warningMark'));const text=document.createElement('span');text.className='boxWarningText';text.textContent=warningLabelText(o,warnings);n.dataset.qaId=o.id;n.onmouseenter=()=>QAU.hoverObject(o.id,current.frame);n.onmouseleave=()=>QAU.hoverObject(null);n.append(text);n.onclick=()=>{n.blur();selectTrack(o.id,true);QAU.revealObject(o.id,current.frame,warnings.find(w=>!w.checked)||warnings[0]);};warningStack.append(n);$('labels').append(warningStack);labels.push({node:warningStack,position:vec(0,0,o.size[2]/2+.6).applyQuaternion(box.quaternion).add(vec(...o.center))});}
  const showAttributes=labelMode===2||(labelMode===1&&o.id===selected);
  const showClassLabel=showAttributes||classLabelMode===2||(classLabelMode===1&&o.id===selected);
  if(showClassLabel){
   const n=document.createElement('div');n.className='annotationLabel';n.style.borderColor=o.color;
   const caption=document.createElement('span');caption.className='classNameLabel';caption.dataset.noI18n='';caption.textContent=`${o.class} · ID ${o.label}`;n.append(caption);
   if(showAttributes)appendAttributes(n,o);
   if(warningStack)warningStack.append(n);else{$('labels').append(n);labels.push({node:n,position:vec(0,0,o.size[2]/2+.3).applyQuaternion(box.quaternion).add(vec(...o.center))});}
  }
 }
 drawInterpolation();
 $('attributesLabel').textContent=['Thuộc tính: ẩn','Thuộc tính: ID chọn','Thuộc tính: tất cả'][labelMode];$('attributes').dataset.mode=String(labelMode);
}
function pick(event){
 if(!current)return;const rect=renderer.domElement.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width*2-1,y=-(event.clientY-rect.top)/rect.height*2+1;
 const a=vec(x,y,-1).unproject(camera),b=vec(x,y,1).unproject(camera);let best=null,bestT=Infinity;
 // Slab intersection in each oriented box's local coordinates, including pitch/roll.
 for(const item of boxItems){item.box.updateMatrixWorld(true);const p=item.box.worldToLocal(a.clone()),q=item.box.worldToLocal(b.clone()),d=q.sub(p);let lo=0,hi=1;
  for(let i=0;i<3;i++){const axis=['x','y','z'][i],half=item.o.size[i]/2,origin=p[axis],dir=d[axis];if(Math.abs(dir)<1e-12){if(origin< -half||origin>half){hi=-1;break;}}else{let t1=(-half-origin)/dir,t2=(half-origin)/dir;if(t1>t2)[t1,t2]=[t2,t1];lo=Math.max(lo,t1);hi=Math.min(hi,t2);if(lo>hi)break;}}
  if(lo<=hi&&hi>=0&&lo<bestT){best=item.o;bestT=lo;}
 }
 if(best){const objectWarnings=frameWarningItems.filter(w=>w.id===best.id||w.ids?.includes(best.id)),warning=objectWarnings.find(w=>!w.checked)||objectWarnings[0];selectTrack(best.id,false);if(warning)QAU.revealObject(best.id,current.frame,warning);}
}
function updateSelectionPoints(){
 if(selectionPreviewFrame!==null){cancelAnimationFrame(selectionPreviewFrame);selectionPreviewFrame=null;}
 selectionPoints=null;if(!cloud)return;
 const o=viewObject();if(o){const transform=makeBox(o),inverse=transform.matrixWorld.clone().invert().elements;selectionPoints=R.boxPoints(cloud.geometry.getAttribute('position'),inverse,o.size);dispose(transform);}
 applyPointColors();
}
function intensityRange(attribute){
 if(!attribute)return null;
 let min=Infinity,max=-Infinity;
 for(let i=0;i<attribute.count;i++){const value=attribute.getX(i);if(!Number.isFinite(value))continue;min=Math.min(min,value);max=Math.max(max,value);}
 return Number.isFinite(min)?{min,max}:null;
}
function intensityColor(value,range,baseColor){
 if(!Number.isFinite(value)||!range)return [0,0,0];
 const t=Math.max(0,Math.min(1,range.max>range.min?(value-range.min)/(range.max-range.min):range.max>0?1:0));
 if(t<=.5)return baseColor.map(channel=>channel*t*2);
 const high=(t-.5)*2;return baseColor.map(channel=>channel*(1-high)+high);
}
function brightnessFactor(){
 const value=Number(preferencesState.brightness??100);
 return Number.isFinite(value)?Math.max(0,Math.min(200,value))/100:1;
}
function pointColor(index,position,rgb,mode,intensity,range,single,threshold,brightness){
 let base=mode==='rgb'&&rgb?[rgb[index*3],rgb[index*3+1],rgb[index*3+2]]
  :mode==='height'?R.heightColor(position.getZ(index),threshold,[0,0,1],[0,1,0]):single;
 if(preferencesState.intensity_mode===true&&intensity)base=intensityColor(intensity.getX(index),range,base);
 return base.map(channel=>Math.max(0,Math.min(1,channel*brightness)));
}
// [PHASE:P6] Preview point membership without rebuilding the camera point slices on every drag.
function applySelectionPointDiff(previous,next){
 if(!cloud)return;
 const attribute=cloud.geometry.getAttribute('color'),position=cloud.geometry.getAttribute('position'),rgb=cloud.userData.originalColors,intensity=cloud.geometry.getAttribute('intensity');
 if(!attribute)return;
 const mode=preferencesState.color_mode||'single',range=preferencesState.intensity_mode===true&&intensity?intensityRange(intensity):null,singleColor=new E.Color(preferencesState.single_color||'#586bff'),single=[singleColor.r,singleColor.g,singleColor.b],threshold=preferencesState.height_threshold??0,brightness=brightnessFactor();
 const restore=index=>pointColor(index,position,rgb,mode,intensity,range,single,threshold,brightness);
 const before=new Set(previous),after=new Set(next);
 for(const index of before)if(!after.has(index)){const color=restore(index);attribute.setXYZ(index,color[0],color[1],color[2]);}
 const selectedColor=preferencesState.intensity_mode===true&&intensity?[0,1,1]:[1,0,0];
 for(const index of after)if(!before.has(index))attribute.setXYZ(index,selectedColor[0],selectedColor[1],selectedColor[2]);
 attribute.needsUpdate=true;
 const custom=preferencesState.subview_color_mode==='single',customColor=custom?new E.Color(preferencesState.subview_point_color||'#00ff00'):null;
 for(const entry of subpointViews){
  const colors=entry.points.geometry.getAttribute('color');if(!colors)continue;let updated=false;
  for(let i=0;i<entry.indices.length;i++){
   const index=entry.indices[i],was=before.has(index),inside=after.has(index);if(was===inside)continue;
   if(custom&&inside)colors.setXYZ(i,customColor.r,customColor.g,customColor.b);
   else colors.setXYZ(i,attribute.getX(index),attribute.getY(index),attribute.getZ(index));
   updated=true;
  }
  if(updated)colors.needsUpdate=true;
 }
}
function previewSelectionPoints(){
 if(!cloud||selectionPreviewFrame!==null)return;
 selectionPreviewFrame=requestAnimationFrame(()=>{
  selectionPreviewFrame=null;
  const o=viewObject();if(!cloud||!o)return;
  const transform=makeBox(o),inverse=transform.matrixWorld.clone().invert().elements;
  const membership=R.boxPointMembership(cloud.geometry.getAttribute('position'),inverse,o.size);
  dispose(transform);
  applySelectionPointDiff(selectionPoints?.inside||[],membership.inside);
  selectionPoints={...selectionPoints,...membership};
 });
}
function applyPointColors(){
 if(!cloud){updateColorControls();return;}
 const position=cloud.geometry.getAttribute('position'),rgb=cloud.userData.originalColors,intensity=cloud.geometry.getAttribute('intensity'),n=position.count,values=new Float32Array(n*3),mode=preferencesState.color_mode||'single',range=preferencesState.intensity_mode===true&&intensity?intensityRange(intensity):null;
 const base=new E.Color(preferencesState.single_color||'#586bff'),threshold=preferencesState.height_threshold??0,brightness=brightnessFactor();
 const single=[base.r,base.g,base.b];
 const intensityEnabled=preferencesState.intensity_mode===true&&!!intensity,fallbackSingle=mode==='single'||mode==='rgb'&&!rgb;
 if(!intensityEnabled&&fallbackSingle){
  const color=single.map(channel=>Math.max(0,Math.min(1,channel*brightness)));
  for(let i=0;i<n;i++)values.set(color,i*3);
 }else if(!intensityEnabled&&mode==='rgb'&&rgb){
  for(let i=0;i<rgb.length;i++)values[i]=Math.max(0,Math.min(1,rgb[i]*brightness));
 }else for(let i=0;i<n;i++){const color=pointColor(i,position,rgb,mode,intensity,range,single,threshold,brightness),offset=i*3;values[offset]=color[0];values[offset+1]=color[1];values[offset+2]=color[2];}
 const selectedColor=preferencesState.intensity_mode===true&&intensity?[0,1,1]:[1,0,0];
 for(const i of selectionPoints?.inside||[])values.set(selectedColor,i*3);
 cloud.geometry.setAttribute('color',new E.BufferAttribute(values,3));cloud.material.vertexColors=true;cloud.material.color.set('#ffffff');cloud.material.needsUpdate=true;updateColorControls();
}
function updatePointSize(){const size=Number($('pointSize').value);$('pointSizeValue').value=String(size);if(cloud)cloud.material.size=size;for(const entry of subpointViews)entry.points.material.size=size;}
function updateSubviewColors(){
 if(!cloud)return;
 const custom=preferencesState.subview_color_mode==='single',source=cloud.geometry.getAttribute('color'),color=custom?new E.Color(preferencesState.subview_point_color||'#00ff00'):null,inside=custom?new Set(selectionPoints?.inside||[]):null,brightness=brightnessFactor();
 if(!source)return;
 for(const entry of subpointViews){const values=new Float32Array(entry.indices.length*3);entry.indices.forEach((index,i)=>values.set(custom&&inside.has(index)?[color.r,color.g,color.b].map(channel=>Math.max(0,Math.min(1,channel*brightness))):[source.getX(index),source.getY(index),source.getZ(index)],i*3));entry.points.geometry.setAttribute('color',new E.BufferAttribute(values,3));}
}
function updateColorControls(){
 const mode=preferencesState.color_mode||'single',linked=preferencesState.subview_color_mode!=='single';
 $('subviewFollow3D').checked=linked;$('subviewPointColor').value=preferencesState.subview_point_color||'#00ff00';$('subviewPointColor').disabled=linked;for(const button of document.querySelectorAll('#subviewPalette button'))button.disabled=linked;
 for(const button of document.querySelectorAll('[data-color-mode]')){const active=button.dataset.colorMode===mode;button.classList.toggle('active',active);button.setAttribute('aria-checked',String(active));}
 $('heightControls').hidden=mode!=='height';$('singleControls').hidden=mode!=='single';$('singleColor').value=preferencesState.single_color||'#586bff';
 const threshold=preferencesState.height_threshold??0;$('heightThreshold').value=threshold;$('heightThresholdValue').textContent=Number(threshold).toFixed(1)+' m';
 const brightness=Number(preferencesState.brightness??100);$('brightness').value=String(Number.isFinite(brightness)?Math.max(0,Math.min(200,brightness)):100);$('brightnessValue').textContent=$('brightness').value+'%';
 const intensityEnabled=preferencesState.intensity_mode===true,intensityAvailable=!!cloud?.geometry.getAttribute('intensity'),intensityButton=$('intensityModeButton');
 intensityButton.classList.toggle('active',intensityEnabled);intensityButton.setAttribute('aria-pressed',String(intensityEnabled));intensityButton.disabled=!intensityEnabled&&!intensityAvailable;
 const intensityTitle=intensityEnabled?'Tắt chế độ Intensity':intensityAvailable?'Bật chế độ Intensity':'PCD không có trường intensity';
 intensityButton.title=window.I18n?.translate(intensityTitle)||intensityTitle;intensityButton.setAttribute('aria-label',intensityButton.title);
 $('colorHint').textContent=intensityEnabled&&!intensityAvailable?(window.I18n?.translate('PCD không có trường intensity; đang dùng màu hiện tại.')||'PCD không có trường intensity; đang dùng màu hiện tại.'):mode==='rgb'&&cloud&&!cloud.userData.originalColors?'PCD không có RGB; đang hiển thị Single.':'';
}
let displaySave=Promise.resolve();
function saveDisplayPreferences(data){displaySave=displaySave.catch(()=>{}).then(()=>api('/api/preferences',data)).catch(e=>message('Không lưu được thiết lập hiển thị: '+e.message));return displaySave;}
function setColorMode(mode){preferencesState.color_mode=mode;preferencesState.intensity_mode=false;applyPointColors();updateSubviewColors();updateColorControls();saveDisplayPreferences({color_mode:mode,intensity_mode:false});}
function toggleIntensityMode(){
 const enabled=!preferencesState.intensity_mode;
 if(enabled&&!cloud?.geometry.getAttribute('intensity')){message(window.I18n?.translate('PCD không có trường intensity')||'PCD không có trường intensity');return;}
 preferencesState.intensity_mode=enabled;applyPointColors();updateSubviewColors();updateColorControls();saveDisplayPreferences({intensity_mode:enabled});
}
function changeHeight(){preferencesState.height_threshold=Number($('heightThreshold').value);applyPointColors();updateSubviewColors();updateColorControls();}
function changeBrightness(){preferencesState.brightness=Number($('brightness').value);applyPointColors();updateSubviewColors();updateColorControls();}
function setSubviewColorMode(linked){preferencesState.subview_color_mode=linked?'linked':'single';updateSubviewColors();updateColorControls();return saveDisplayPreferences({subview_color_mode:preferencesState.subview_color_mode});}
function changeSubviewPointColor(){preferencesState.subview_point_color=$('subviewPointColor').value;updateSubviewColors();}
function wireSubviewColorControls(){
 $('subviewFollow3D').onchange=()=>setSubviewColorMode($('subviewFollow3D').checked);
 $('subviewPointColor').oninput=changeSubviewPointColor;$('subviewPointColor').onchange=()=>saveDisplayPreferences({subview_point_color:preferencesState.subview_point_color});
 for(const color of ['#00ff00','#ffffff','#ffdc32','#00ffff','#ff69b4','#ff0000','#586bff']){const b=document.createElement('button');b.style.background=color;b.title=color;b.setAttribute('aria-label','Màu point đối tượng chọn '+color);b.onclick=()=>{$('subviewPointColor').value=color;changeSubviewPointColor();$('subviewPointColor').onchange();};$('subviewPalette').append(b);}
 updateColorControls();
}
function makeEdgeExtension(o,local=false){
 const span=Math.max(200,...(local?o.size:o.size.slice(0,2)).map(v=>v*3)),geometry=new E.BufferGeometry();geometry.setAttribute('position',new E.BufferAttribute(new Float32Array(R.edgeExtensionSegments(o.size,span,local)),3));
 const lines=new E.LineSegments(geometry,new E.LineBasicMaterial({color:'#ffdc32',depthTest:false,transparent:true,opacity:.9}));if(!local){lines.position.set(...o.center);lines.rotation.set(...o.rotation,'XYZ');}lines.renderOrder=8;return lines;
}
function updateSubEdgeExtension(){
 if(subEdgeExtensionGroup){subworld.remove(subEdgeExtensionGroup);dispose(subEdgeExtensionGroup);subEdgeExtensionGroup=null;}
 const o=viewObject();if(showEdgeExtension&&o&&!hideSelected&&objectVisible(o)){subEdgeExtensionGroup=makeEdgeExtension(o,true);subworld.add(subEdgeExtensionGroup);}
}
function drawEdgeExtension(){
 clearGroup(edgeExtensionGroup);updateSubEdgeExtension();const o=activeObject();if(!showEdgeExtension||!o||!objectVisible(o))return;edgeExtensionGroup.add(makeEdgeExtension(o));
}
function toggleEdgeExtension(){showEdgeExtension=!showEdgeExtension;$('edgeExtension').classList.toggle('active',showEdgeExtension);$('edgeExtension').setAttribute('aria-pressed',String(showEdgeExtension));drawEdgeExtension();}
function updateSubviews(){
 clearGroup(subworld);subpointViews.length=0;subEdgeExtensionGroup=null;subpoints=null;subbox=null;const o=viewObject();
 for(const s of subviews){if(s.selectionId!==selected){s.selectionId=selected;resetSubviewCamera(s,o);}else{if(o&&!s.fitSize)s.fitSize=o.size.slice();resizeSub(s);}}
 if(!o){$('dimTop').textContent='L × W';$('dimSide').textContent='L × H';$('dimRear').textContent='W × H';return;}
 subbox=o.interpolated?makeInterpolationBox(o,true):makeBox(o,true,true);subbox.visible=!hideSelected&&objectVisible(o);subworld.add(subbox);updateSubEdgeExtension();
 if(cloud&&selectionPoints){
  for(const [id,axis,layer] of [['subTop',2,1],['subSide',1,2],['subRear',0,3]]){
   const slice=R.subviewSlice(selectionPoints,o.size,axis),g=new cloud.geometry.constructor();g.setAttribute('position',new E.BufferAttribute(new Float32Array(slice.positions),3));g.setAttribute('color',new E.BufferAttribute(new Float32Array(slice.colors),3));g.computeBoundingSphere();
   const material=cloud.material.clone();material.vertexColors=true;material.color.set('#ffffff');const points=new cloud.constructor(g,material);points.layers.set(layer);subworld.add(points);subpointViews.push({id,points,indices:slice.indices});if(!subpoints)subpoints=points;
  }
  updateSubviewColors();
 }
 $('dimTop').textContent=`L:${o.size[0].toFixed(2)} W:${o.size[1].toFixed(2)}`;$('dimSide').textContent=`L:${o.size[0].toFixed(2)} H:${o.size[2].toFixed(2)}`;$('dimRear').textContent=`W:${o.size[1].toFixed(2)} H:${o.size[2].toFixed(2)}`;
}
function previewSubviewRotation(axis,delta){
 if(!subbox||!Number.isInteger(axis)||axis<0||axis>2||!Number.isFinite(delta))return;
 const rotation=[0,0,0];rotation[axis]=delta;subbox.rotation.set(...rotation,'XYZ');subbox.updateMatrixWorld(true);
}
function updateInfo(){
 const o=activeObject(),track=manifest?.tracks.find(t=>t.id===selected),el=$('objectInfo');el.replaceChildren();el.hidden=!track;$('stage').classList.toggle('hasSelection',!!track);if(!track)return;
 el.style.setProperty('--objColor',track.color||'');
 const head=document.createElement('div'),dot=document.createElement('i'),cname=document.createElement('span'),badge=document.createElement('span');head.className='infoHead';dot.className='colorDot';dot.style.background=track.color||'';cname.className='infoClass className';cname.textContent=track.class;cname.title=track.class;cname.dataset.i18nRawTitle='';badge.className='idBadge';badge.textContent='ID '+track.label;head.append(dot,cname,badge);el.append(head);
 if(!o){const p=document.createElement('div'),t=document.createElement('span');p.className='infoEmpty';t.textContent='ID không có annotation ở frame này.';p.append(ic('alert'),t);el.append(p);return;}
 const dl=document.createElement('dl');dl.className='infoGrid';
 const rows=[['ruler','L/W/H',o.size.map(x=>x.toFixed(3)).join(' / ')+' m',''],['move','XYZ',o.center.map(x=>x.toFixed(3)).join(' / '),''],['reset','Rotation XYZ (°)',o.rotation.map(x=>(normalizeRotationRadians(x)*180/Math.PI).toFixed(2)).join(' / '),''],['points','Số điểm pointN',selectionPoints?selectionPoints.count.toLocaleString():'— (chưa có PCD)',selectionPoints?'pointCount':'pointNone']];
 for(const [icon,label,value,cls] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd'),t=document.createElement('span');t.textContent=label;dt.append(ic(icon),t);dd.textContent=value;if(cls)dd.className=cls;dl.append(dt,dd);}
 el.append(dl);
 const more=document.createElement('button');more.className='objectMore';more.append(ic('info'));more.title='Thuộc tính và instance gốc';more.onclick=()=>{
  const body=$('objectDetails');body.replaceChildren();
  for(const [name,value] of [['Thuộc tính',o.attributes],['Instance gốc',o.raw],['Định nghĩa class',ontology.classes.find(c=>c.name===o.class)]]){const h=document.createElement('h3'),pre=document.createElement('pre');h.textContent=name;if(name==='Thuộc tính'){const attrs=document.createElement('div');appendAttributes(attrs,o);body.append(h,attrs);}else{pre.textContent=JSON.stringify(value,null,2);body.append(h,pre);}}
  $('objectDetailsDialog').showModal();
 };el.append(more);
}
function allClasses(){
 const classes=[...(ontology?.classes||[])];for(const t of manifest?.tracks||[])if(!classes.some(c=>c.name===t.class))classes.push({name:t.class,color:t.color,attributes:[]});return classes;
}
function updateSceneTotals(){
 const tracks=manifest?.tracks||[];
 const ids=new Set(tracks.map(track=>track.id).filter(id=>id!=null)).size;
 const tags=tracks.reduce((total,track)=>total+new Set(Array.isArray(track.frames)?track.frames:[]).size,0);
 const text=`Tổng ID: ${ids.toLocaleString()} · Tổng tag: ${tags.toLocaleString()}`;
 for(const id of ['sceneTotals','annotationSceneTotals']){
  const element=$(id);if(!element)continue;
  let label=element.querySelector('.sceneTotalsText');
  if(!label){label=document.createElement('span');label.className='sceneTotalsText';element.prepend(label);}
  label.textContent=text;
  element.title='Tổng số ID và box/tag trên các frame trong folder đang mở';
 }
}
// [PHASE:P6] Configure current-frame and custom-range bulk deletion controls.
function openAnnotationDeleteOptions(){
 const dialog=$('annotationDeleteOptionsDialog'),mode=dialog.querySelector('#annotationDeleteMode'),scope=dialog.querySelector('#annotationDeleteScope');
 mode.value='all';mode.dispatchEvent(new Event('change'));
 scope.value='current';scope.dispatchEvent(new Event('change'));
 dialog.querySelector('#annotationDeleteClass').value='';
 dialog.querySelector('#annotationDeleteIds').value='';
 const position=Math.max(1,frameIndex+1);
 dialog.querySelector('#annotationDeleteStart').value=String(position);
 dialog.querySelector('#annotationDeleteEnd').value=String(position);
 dialog.showModal();
}
function ensureAnnotationDeleteControls(annotation){
 let dialog=$('annotationDeleteOptionsDialog');
 if(annotation&&!dialog){
  dialog=document.createElement('dialog');
  dialog.id='annotationDeleteOptionsDialog';
  dialog.className='annotationDeleteDialog';
  dialog.setAttribute('aria-labelledby','annotationDeleteOptionsTitle');
  const title=document.createElement('h2');
  title.id='annotationDeleteOptionsTitle';
  title.textContent=window.I18n?.translate('Xóa đối tượng')||'Xóa đối tượng';
  const form=document.createElement('form');
  form.className='annotationDeleteForm';
  const makeSelect=(id,options)=>{
   const select=document.createElement('select');select.id=id;
   for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}
   return select;
  };
  const makeField=(text,control)=>{
   const label=document.createElement('label');label.className='annotationDeleteField';
   const caption=document.createElement('span');caption.textContent=text;label.append(caption,control);return label;
  };
  const modeSelect=makeSelect('annotationDeleteMode',[
   ['all',window.I18n?.translate('Tất cả')||'Tất cả'],
   ['class',window.I18n?.translate('Class')||'Class'],
   ['id','ID'],
  ]);
  const classSelect=makeSelect('annotationDeleteClass',[]);
  const classField=makeField(window.I18n?.translate('Class cần xóa')||'Class cần xóa',classSelect);
  const idsInput=document.createElement('textarea');
  idsInput.id='annotationDeleteIds';idsInput.rows=4;
  idsInput.placeholder=window.I18n?.translate('Nhập ID, cách nhau bằng dấu phẩy hoặc xuống dòng')||'Nhập ID, cách nhau bằng dấu phẩy hoặc xuống dòng';
  const idsField=makeField(window.I18n?.translate('Danh sách ID')||'Danh sách ID',idsInput);
  const scopeSelect=makeSelect('annotationDeleteScope',[
   ['current',window.I18n?.translate('Frame hiện tại')||'Frame hiện tại'],
   ['custom',window.I18n?.translate('Tùy chỉnh frame')||'Tùy chỉnh frame'],
  ]);
  const scopeField=makeField(window.I18n?.translate('Phạm vi')||'Phạm vi',scopeSelect);
  const frameRange=document.createElement('div');frameRange.className='annotationDeleteRange';
  const startInput=document.createElement('input');startInput.id='annotationDeleteStart';startInput.type='number';startInput.min='1';startInput.step='1';
  const endInput=document.createElement('input');endInput.id='annotationDeleteEnd';endInput.type='number';endInput.min='1';endInput.step='1';
  frameRange.append(
   makeField(window.I18n?.translate('Frame đầu')||'Frame đầu',startInput),
   makeField(window.I18n?.translate('Frame cuối')||'Frame cuối',endInput),
  );
  const modeField=makeField(window.I18n?.translate('Loại')||'Loại',modeSelect);
  const updateFields=()=>{
   classField.hidden=modeSelect.value!=='class';
   idsField.hidden=modeSelect.value!=='id';
   frameRange.hidden=scopeSelect.value!=='custom';
   startInput.required=endInput.required=scopeSelect.value==='custom';
   classSelect.required=modeSelect.value==='class';
   idsInput.required=modeSelect.value==='id';
  };
  modeSelect.onchange=updateFields;scopeSelect.onchange=updateFields;
  form.append(modeField,classField,idsField,scopeField,frameRange);
  const actions=document.createElement('div');actions.className='annotationDeleteActions';
  const submit=document.createElement('button');submit.type='submit';submit.className='annotationDeleteConfirm';
  submit.textContent=window.I18n?.translate('Xóa')||'Xóa';
  const cancel=document.createElement('button');
  cancel.type='button';
  cancel.className='annotationDeleteCancel';
  cancel.textContent=window.I18n?.translate('Hủy')||'Hủy';
  cancel.onclick=()=>dialog.close();
  actions.append(submit,cancel);form.append(actions);
  form.onsubmit=event=>{
   event.preventDefault();
   const mode=modeSelect.value,scope=scopeSelect.value;
   const ids=idsInput.value.split(/[,;\r\n]+/).map(value=>value.trim()).filter(Boolean);
   const start=Number(startInput.value),end=Number(endInput.value);
   if(scope==='custom'&&(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>(manifest?.frame_order?.length||0))){
    message(window.I18n?.translate('Khoảng frame cần xóa không hợp lệ')||'Khoảng frame cần xóa không hợp lệ');return;
   }
   dialog.close();
   window.annotationEditorActions?.deleteObjectsByScope({
    mode,scope,className:classSelect.value,ids,start,end,
   });
  };
  updateFields();
  dialog.append(title,form);
  document.body.append(dialog);
 }
 if(dialog){
  const classSelect=dialog.querySelector('#annotationDeleteClass');
  if(classSelect){
   const previous=classSelect.value;
   const classes=[...new Set((manifest?.tracks||[]).map(track=>track.class).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
   classSelect.replaceChildren(...classes.map(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;return option;}));
   if(classes.includes(previous))classSelect.value=previous;
  }
  const count=manifest?.frame_order?.length||0;
  const startInput=dialog.querySelector('#annotationDeleteStart'),endInput=dialog.querySelector('#annotationDeleteEnd');
  if(startInput&&endInput){
   startInput.max=String(count);endInput.max=String(count);
   if(!startInput.value||Number(startInput.value)>count)startInput.value=count?'1':'';
   if(!endInput.value||Number(endInput.value)>count)endInput.value=String(count);
  }
  const submit=dialog.querySelector('.annotationDeleteConfirm');
  if(submit)submit.disabled=window.annotationReadOnly===true||!(manifest?.tracks?.length);
 }
 const legend=document.querySelector('footer .legend');
 if(!legend)return;
 let button=$('annotationBulkDelete');
 if(!button){
  button=document.createElement('button');
  button.id='annotationBulkDelete';
  button.type='button';
  button.className='annotationBulkDelete';
  button.title=window.I18n?.translate('Tùy chọn xóa đối tượng')||'Tùy chọn xóa đối tượng';
  button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  button.onclick=openAnnotationDeleteOptions;
 }
 const firstLegend=legend.querySelector('.lg');
 if(firstLegend&&button.nextElementSibling!==firstLegend)legend.insertBefore(button,firstLegend);
 else if(!firstLegend&&button.parentElement!==legend)legend.append(button);
 button.hidden=!annotation;
 button.disabled=window.annotationReadOnly===true||!manifest?.tracks?.length;
}
function buildClasses(){
 const annotation=$('instances').dataset.panelMode==='annotation';
 updateSceneTotals();ensureAnnotationDeleteControls(annotation);
 const list=$('classList'),queryInput=annotation?$('annotationSearch'):$('search'),query=queryInput?.value.trim()||'',open=new Set([...list.querySelectorAll('details[open]')].map(d=>d.dataset.name));list.replaceChildren();if(!manifest)return;
 const present=new Set(current?.objects.map(o=>o.id)||[]);
 updateBulkIdStatus();const idTracks=!annotation&&bulkIds.length?R.matchIdList(manifest.tracks,bulkIds):manifest.tracks;
 const groups=R.classGroups(allClasses(),annotation?idTracks:F.filteredTracks(idTracks,$('classGroupFilter').value,$('hideChecked').checked,$('hideSkipped').checked,checkedIds,skippedIds),query);
 listVisibleIds=new Set(groups.flatMap(g=>g.filtered.map(t=>t.id)));
 for(const {cls,tracks,filtered} of groups){
  const d=document.createElement('details');d.className='classGroup'+(!tracks.length?' classEmpty':'');d.dataset.name=cls.name;d.open=open.has(cls.name)||filtered.some(t=>t.id===selected)||!!query||!!bulkIds.length;
  const summary=document.createElement('summary'),color=document.createElement('i'),name=document.createElement('span'),count=document.createElement('span'),eye=document.createElement('button');color.className='colorDot';color.style.background=cls.color;name.className='className';name.textContent=cls.name;name.title=cls.name;name.dataset.i18nRawTitle='';count.className='count';const hereCount=tracks.filter(t=>present.has(t.id)).length;count.textContent=`${hereCount} / ${tracks.length}`;if(hereCount>0)count.classList.add('hot');
  const classOff=hiddenClasses.has(cls.name);eye.className='eye'+(classOff?' off':'');eye.append(ic(classOff?'eye-off':'eye'));eye.title='Ẩn/hiện class';d.classList.toggle('classHidden',classOff);eye.onclick=e=>{e.preventDefault();e.stopPropagation();hiddenClasses.has(cls.name)?hiddenClasses.delete(cls.name):hiddenClasses.add(cls.name);drawBoxes();buildClasses();};summary.append(color,name,count);{const lock=window.AnnotationClassLocks?.button(cls.name);if(lock)summary.append(lock);}summary.append(eye);
  if(annotation){
   const deleteClass=document.createElement('button');
   deleteClass.type='button';
   deleteClass.className='annotationClassDelete';
   deleteClass.innerHTML='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
   deleteClass.title=(window.I18n?.translate('Xóa toàn bộ class trong folder')||'Xóa toàn bộ class trong folder')+': '+cls.name;
   deleteClass.setAttribute('aria-label',deleteClass.title);
   deleteClass.disabled=window.annotationReadOnly===true||!tracks.length;
   deleteClass.onclick=e=>{
    e.preventDefault();
    e.stopPropagation();
    window.annotationEditorActions?.deleteObjectsInFolder(cls.name);
   };
   summary.append(deleteClass);
  }
  d.append(summary);
  for(const t of filtered){
   const row=document.createElement('div');row.className='trackRow'+(t.id===selected?' selected':'');row.dataset.id=t.id;if(!annotation&&changedIds.has(t.id)){row.classList.add('needsReview');row.title='Annotation đã thay đổi, cần kiểm tra lại';}
   const b=document.createElement('button');b.className='track';const a=document.createElement('span'),meta=document.createElement('small');a.dataset.noI18n='';a.textContent='ID '+t.label;if(!annotation&&changedIds.has(t.id))a.append(ic('refresh','ic warnIc'));meta.textContent=present.has(t.id)?'●':`${t.frames.length} frame`;if(present.has(t.id)){meta.className='present';meta.title='Có nhãn ở frame này';}b.append(a,meta);b.dataset.i18nRawTitle='';b.title=`ID ${t.label}`;b.onclick=()=>{b.blur();selectTrack(t.id,false);};
   const warning=frameWarningItems.filter(w=>w.id===t.id||w.ids?.includes(t.id));if(warning.length){row.classList.add('hasWarning');if(warning.every(w=>w.qa&&w.checked))row.classList.add('qaReviewed');b.title+=' · '+warning.map(w=>w.text).join(' · ');const flag=document.createElement('span');flag.className='warningBadge';flag.title=warning.map(w=>w.text).join('\n');flag.setAttribute('role','img');flag.setAttribute('aria-label',flag.title);flag.append(ic('warning-mark','warningMark'));a.append(flag);}
   if(!annotation){
    const check=document.createElement('input'),skip=document.createElement('input');
    check.type='checkbox';check.className='checkTick';check.checked=checkedIds.has(t.id);check.disabled=window.annotationReadOnly===true||tagPercentBusy||reviewPending.has(manifest.id+'|'+t.id);check.setAttribute('aria-label',`Đã kiểm tra ${cls.name} ID ${t.label}`);check.onchange=()=>setReviewed(t.id,check.checked);
    skip.type='checkbox';skip.className='skipTick';skip.checked=skippedIds.has(t.id);skip.disabled=check.disabled;skip.setAttribute('aria-label',`Skip ${cls.name} ID ${t.label}`);skip.onchange=()=>setStatus(t.id,skip.checked?'skipped':'unmarked');
    for(const input of [check,skip]){const label=document.createElement('label');label.className='trackStatus';label.title=input.getAttribute('aria-label');label.append(input);row.append(label);}
   }
   row.append(b);const idLock=window.AnnotationClassLocks?.idButton(t);if(idLock)row.append(idLock);
   if(document.getElementById('instances').dataset.panelMode==='annotation'){
    const isKey=annotationKeyValue(t.id,current?.frame),keyButton=document.createElement('button');keyButton.type='button';keyButton.className='annotationKeyToggle'+(isKey?' key':'');keyButton.dataset.noI18n='';keyButton.title=isKey?'Key xanh · nhấn để bỏ Key':present.has(t.id)?'Chưa là Key · nhấn để đánh dấu Key':'Frame hiện tại chưa có box cho ID này';keyButton.disabled=window.annotationReadOnly===true||window.AnnotationClassLocks?.locked(t)||!present.has(t.id);keyButton.setAttribute('aria-label',`${isKey?'Bỏ Key':'Đánh dấu Key'} ${cls.name} ID ${t.label}`);keyButton.setAttribute('aria-pressed',String(isKey));
    const brain=document.createElementNS(SVG_NS,'svg'),brainPath=document.createElementNS(SVG_NS,'path');brain.setAttribute('class','ic');brain.setAttribute('viewBox','0 0 24 24');brainPath.setAttribute('d','M12 4.1a3.1 3.1 0 0 0-5.8 1.5 3.2 3.2 0 0 0-1.6 5.3 3.3 3.3 0 0 0 1.5 5.4 3.1 3.1 0 0 0 5.9 1.4V4.1Zm0 0a3.1 3.1 0 0 1 5.8 1.5 3.2 3.2 0 0 1 1.6 5.3 3.3 3.3 0 0 1-1.5 5.4 3.1 3.1 0 0 1-5.9 1.4V4.1ZM8 8.5c1.4 0 2.2 1 2.2 2.1M7.5 14.2c1.5-.2 2.7.7 2.7 2M16 8.5c-1.4 0-2.2 1-2.2 2.1m2.7 3.6c-1.5-.2-2.7.7-2.7 2');brain.setAttribute('fill','none');brain.setAttribute('stroke','currentColor');brain.setAttribute('stroke-width','1.7');brain.setAttribute('stroke-linecap','round');brain.setAttribute('stroke-linejoin','round');brain.append(brainPath);keyButton.append(brain);keyButton.onclick=e=>{e.preventDefault();e.stopPropagation();if(present.has(t.id))window.annotationEditorActions?.toggleKeyFrame(t.id);};row.insertBefore(keyButton,b);
    const action=document.createElement('button');action.type='button';action.className='trackFrameAction';action.dataset.noI18n='';action.disabled=window.annotationReadOnly===true||window.AnnotationClassLocks?.locked(t);
    if(present.has(t.id)){action.classList.add('delete');action.title=`Xóa ID ${t.label} tại frame hiện tại`;action.setAttribute('aria-label',action.title);const svg=document.createElementNS(SVG_NS,'svg'),path=document.createElementNS(SVG_NS,'path');svg.setAttribute('class','ic');svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d','M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);action.append(svg);action.onclick=e=>{e.preventDefault();e.stopPropagation();window.annotationEditorActions?.deleteCurrentFrame(t.id);};}
    else{action.classList.add('add');action.textContent='+';const singleFrame=t.frames.length<2;action.title=singleFrame?`Copy ID ${t.label} vào frame hiện tại`:`Tạo box nội suy cho ID ${t.label} tại frame hiện tại`;action.setAttribute('aria-label',action.title);action.onclick=e=>{e.preventDefault();e.stopPropagation();if(singleFrame)window.annotationEditorActions?.copyIntoCurrentFrame(t.id);else window.annotationEditorActions?.addInterpolated(t.id);};}
    const visibility=document.createElement('button');visibility.type='button';visibility.className='trackVisibility'+(hiddenTrackIds.has(t.id)?' off':'');visibility.dataset.noI18n='';visibility.title=(hiddenTrackIds.has(t.id)?'Hiện':'Ẩn')+` ID ${t.label}`;visibility.setAttribute('aria-label',visibility.title);visibility.setAttribute('aria-pressed',String(!hiddenTrackIds.has(t.id)));visibility.append(ic(hiddenTrackIds.has(t.id)?'eye-off':'eye'));visibility.onclick=e=>{e.preventDefault();e.stopPropagation();if(hiddenTrackIds.has(t.id))hiddenTrackIds.delete(t.id);else hiddenTrackIds.add(t.id);drawBoxes();updateSubviews();window.annotationEditorActions?.visibilityChanged();buildClasses();};row.append(visibility,action);
   }
   if(document.getElementById('instances').dataset.panelMode==='annotation'){
    const allKeys=t.frames.length>0&&t.frames.every(frame=>annotationKeyValue(t.id,frame));
    const hasAnyKey=t.frames.some(frame=>annotationKeyValue(t.id,frame));
    const allKeyButton=document.createElement('button'),frameKeyButton=row.querySelector('.annotationKeyToggle');
    allKeyButton.type='button';allKeyButton.className='annotationKeyToggle annotationAllKeyToggle'+(allKeys?' key':hasAnyKey?' partial':'');allKeyButton.dataset.noI18n='';
    allKeyButton.title=(allKeys?'Bỏ':'Đánh dấu')+` Key ở tất cả frame của ID ${t.label}`;
    allKeyButton.disabled=window.annotationReadOnly===true||window.AnnotationClassLocks?.locked(t)||!t.frames.length;
    allKeyButton.setAttribute('aria-label',allKeyButton.title);allKeyButton.setAttribute('aria-pressed',allKeys?'true':hasAnyKey?'mixed':'false');allKeyButton.append(ic('layers'));
    allKeyButton.onclick=e=>{e.preventDefault();e.stopPropagation();window.annotationEditorActions?.toggleKeyFrames(t.id);};
    if(frameKeyButton)row.insertBefore(allKeyButton,frameKeyButton);
   }
   d.append(row);
  }
  list.append(d);
 }
 $('objectCount').hidden=!annotation;$('objectCount').textContent=annotation?`${current?.objects.length||0} bbox · ${manifest.tracks.length} tracks`:'';
 if(arguments[0]?.draw!==false)drawBoxes();if(subbox){const o=viewObject();subbox.visible=!!o&&objectVisible(o);}updateSubEdgeExtension();
}
async function copyStatusIds(input,button){
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(input.value);
  else{input.focus();input.select();if(!document.execCommand('copy'))return;}
  button.textContent='Đã copy ID';
 }catch(e){input.focus();input.select();}
}
function renderStatusSummary(el,ids){
 const summary=R.checkedSummary(allClasses(),manifest?.tracks||[],ids);el.replaceChildren();
 const overview=document.createElement('section');overview.className='reviewTotal';overview.textContent=`Tổng: ${summary.tracks.length} ID · ${summary.tags.toLocaleString()} tag`;el.append(overview);
 if(!summary.tracks.length){const empty=document.createElement('div');empty.textContent='Chưa có ID được đánh dấu.';el.append(empty);return summary;}
 const totalIds=document.createElement('textarea'),copy=document.createElement('button');
 totalIds.className='reviewTotalIds';totalIds.readOnly=true;totalIds.rows=2;totalIds.value=summary.tracks.map(t=>t.label).join(', ');totalIds.dataset.noI18n='';totalIds.setAttribute('aria-label','Danh sách ID');
 copy.type='button';copy.className='reviewCopyIds';copy.textContent='Copy ID';copy.onclick=()=>copyStatusIds(totalIds,copy);overview.append(totalIds,copy);
 const days=new Map();for(const track of summary.tracks){const day=reviewStatusDetails[track.id]?.day||'';if(!days.has(day))days.set(day,[]);days.get(day).push(track);}
 for(const day of [...days.keys()].sort().reverse()){
  const tracks=days.get(day),dated=R.checkedSummary(allClasses(),tracks,new Set(tracks.map(t=>t.id))),container=document.createElement('details'),heading=document.createElement('summary');
  container.className='reviewDay';container.open=false;heading.textContent=(day||'Không rõ ngày')+' · '+tracks.length+' ID · '+dated.tags.toLocaleString()+' tag';container.append(heading);
  for(const group of dated.groups){
   const section=document.createElement('section'),name=document.createElement('strong'),values=document.createElement('div'),tags=document.createElement('div');name.dataset.noI18n='';name.textContent=group.name+':';values.className='reviewIds';
   group.tracks.forEach((t,i)=>{if(i)values.append(document.createTextNode(', '));const b=document.createElement('button');b.textContent=t.label;b.dataset.noI18n='';const stamp=reviewStatusDetails[t.id]?.changed_at;if(stamp){b.title=new Date(stamp).toLocaleString();b.dataset.i18nRawTitle='';}b.onclick=()=>{b.blur();selectTrack(t.id,false);};values.append(b);});
   tags.textContent=`Số tag: ${group.tags.toLocaleString()} tag`;section.append(name,values,tags);container.append(section);
  }
  el.append(container);
 }
 return summary;
}
function updateReviewed(){const totalIds=manifest?.tracks.length||0,summary=renderStatusSummary($('reviewSummary'),checkedIds),skips=renderStatusSummary($('skipSummary'),skippedIds);$('reviewedCount').textContent=summary.tracks.length+' / '+totalIds;$('skippedCount').textContent=skips.tracks.length+' / '+totalIds;$('reviewProgress').style.setProperty('--p',totalIds?Math.round(summary.tracks.length/totalIds*100):0);$('reviewChanged').hidden=!changedIds.size;$('reviewChangedText').textContent=changedIds.size+' ID thay đổi cần kiểm tra lại';}
function setObjectFilterOpen(open){
 $('objectFilterPanel').hidden=!open;$('objectFilterButton').setAttribute('aria-expanded',String(open));
}
function setupObjectFilterPanel(){
 const button=$('objectFilterButton'),panel=$('objectFilterPanel');
 const close=()=>setObjectFilterOpen(false);
 button.onclick=()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));};
 document.addEventListener('click',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target)&&!e.target.closest('#bulkIdDialog'))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&!$('bulkIdDialog').open){e.preventDefault();close();button.focus();}});
}
async function setReviewed(id,checked){return setStatus(id,checked?'checked':'unmarked');}
async function setStatus(id,status){
 if(!manifest||$('instances').dataset.panelMode==='annotation'||tagPercentBusy)return;
 const sceneId=manifest.id,key=sceneId+'|'+id;if(reviewPending.has(key))return;reviewPending.add(key);$('reviewSaveState').textContent='Đang lưu dấu kiểm…';buildClasses();
 try{const result=await api('/api/review',{scene_id:sceneId,id,status});if(manifest?.id===sceneId){reviewStatusDetails=result.status_details||{};checkedIds.delete(id);skippedIds.delete(id);changedIds.delete(id);if(status==='checked')checkedIds.add(id);if(status==='skipped')skippedIds.add(id);$('reviewSaveState').textContent='Đã lưu trên máy';}}
 catch(e){if(manifest?.id===sceneId){$('reviewSaveState').textContent='Chưa lưu được dấu kiểm';message('Chưa lưu được dấu kiểm: '+e.message);}}
 finally{reviewPending.delete(key);if(manifest?.id===sceneId){buildClasses();updateReviewed();}}
}
async function applyTagPercentage(percent){
 if(!manifest||$('instances').dataset.panelMode==='annotation'||tagPercentBusy)return;
 if(reviewPending.size){message('Đang lưu trạng thái ID, vui lòng bấm Áp dụng sau khi lưu xong.');return;}
 const target=manifest,ignoreAI=$('tagIgnoreAI').checked,ids=bulkIds.length?R.matchIdList(target.tracks,bulkIds).map(t=>t.id):null;tagPercentBusy=true;$('tagApply').disabled=true;$('tagPercent').disabled=true;$('tagIgnoreAI').disabled=true;buildClasses();$('reviewSaveState').textContent='Đang lưu dấu kiểm…';
 try{
  const result=await api('/api/review/tag-percent',{scene_id:target.id,percent,ignore_ai:ignoreAI,ids});
  if(manifest!==target)return;
  checkedIds.clear();skippedIds.clear();changedIds.clear();
  for(const id of result.checked)checkedIds.add(id);for(const id of result.skipped)skippedIds.add(id);for(const id of result.changed)changedIds.add(id);
  reviewStatusDetails=result.status_details||{};tagPercent=result.tag_sampling.percent;tagIgnoreAI=result.tag_sampling.ignore_ai===true;$('tagPercent').value=String(tagPercent);$('tagIgnoreAI').checked=tagIgnoreAI;
  const s=result.tag_sampling;$('tagPercent').title=s.kept_tags+' / '+s.total_tags+' tags · '+s.kept_ids+' / '+s.total_ids+' IDs';
  $('reviewSaveState').textContent='Đã lưu trên máy';buildClasses();updateReviewed();setObjectFilterOpen(false);
 }catch(e){if(manifest===target){$('tagPercent').value=String(tagPercent);$('tagIgnoreAI').checked=tagIgnoreAI;$('reviewSaveState').textContent='Chưa lưu được dấu kiểm';message(e.message);}}
 finally{tagPercentBusy=false;$('tagApply').disabled=!manifest;$('tagPercent').disabled=!manifest;$('tagIgnoreAI').disabled=!manifest;if(manifest)buildClasses();}
}
function setupTagSamplingControls(){
 for(let p=5;p<=100;p+=5)$('tagPercent').append(new Option(p+'%',String(p)));
 $('tagPercent').value='100';
 $('tagApply').onclick=()=>applyTagPercentage(Number($('tagPercent').value));
}
function buildTimeline(){
 const el=$('timeline');el.replaceChildren();if(!manifest)return;manifest.frame_order.forEach((frame,i)=>{const b=document.createElement('button');b.className='frameCell'+((i+1)%5===0?' tick':'');b.dataset.label=String(i+1);b.dataset.real=String(frame);b.title=`Frame tool ${i+1} · Frame ảnh ${frame}`;b.setAttribute('aria-label',b.title);b.onclick=()=>{pausePlay();loadFrame(i);};el.append(b);});updateTimeline();
}
function updateTimeline(){
 const option=arguments[0],indices=option===true?[timelineCursor,frameIndex]:option?.indices;
 const track=manifest?.tracks.find(t=>t.id===selected),presence=new Set(track?.frames||[]),changes=new Set(track?.attribute_changes||[]),children=$('timeline').children;
 const operationPreview=window.annotationTrackOperationPreview;
 const previewSelected=operationPreview?.type==='merge'?new Set(operationPreview.selectedFrames||[]):null;
 const previewTarget=operationPreview?.type==='merge'?new Set(operationPreview.targetFrames||[]):null;
 const previewOverlap=operationPreview?.type==='merge'?new Set(operationPreview.overlapFrames||[]):null;
 const rows=indices?[...new Set(indices)].filter(i=>i>=0&&children[i]).map(i=>[children[i],i]):Array.from(children,(b,i)=>[b,i]);
 for(const [b,i] of rows){const f=manifest.frame_order[i],annotation=$('instances').dataset.panelMode==='annotation',key=annotation&&!!track&&presence.has(f)&&annotationKeyValue(track.id,f);b.classList.toggle('marked',presence.has(f));b.classList.toggle('current',i===frameIndex);b.classList.toggle('attributeChanged',presence.has(f)&&changes.has(f));b.classList.toggle('keyFrame',key);const selectedFrame=previewSelected?.has(f)||false,targetFrame=previewTarget?.has(f)||false,overlapFrame=previewOverlap?.has(f)||false,splitBefore=operationPreview?.type==='split'&&i<operationPreview.boundaryIndex,splitAfter=operationPreview?.type==='split'&&i>=operationPreview.boundaryIndex;b.classList.toggle('mergeSelectedFrame',selectedFrame);b.classList.toggle('mergeTargetFrame',targetFrame);b.classList.toggle('mergeOverlapFrame',overlapFrame);b.classList.toggle('splitBeforeFrame',!!splitBefore);b.classList.toggle('splitAfterFrame',!!splitAfter);b.classList.toggle('splitBoundary',operationPreview?.type==='split'&&i===operationPreview.boundaryIndex);const warnings=timelineWarningsFor(f);let icon=b.querySelector('.timelineWarning');if(warnings.length&&!icon){icon=ic('warning-frame','timelineWarning');icon.setAttribute('viewBox','0 0 24 24');b.append(icon);}else if(!warnings.length&&icon)icon.remove();b.title=`Frame tool ${i+1} · Frame ảnh ${f}`+(selectedFrame?'\nID đang chọn':'')+(targetFrame?'\nID Target':'')+(overlapFrame?'\nTrùng frame':'')+(splitBefore?'\nGiữ ID hiện tại':'')+(splitAfter?'\nChuyển sang ID mới':'')+(key?'\nKey':'')+(warnings.length?'\n'+warnings.join('\n'):'');b.setAttribute('aria-label',b.title);}
 QAU.decorateTimeline($('timeline'),indices);timelineCursor=frameIndex;$('trackName').toggleAttribute('data-no-i18n',!!track);$('trackName').textContent=track?`${track.class} · ID ${track.label}`:'All objects';
}
function nav(){const n=manifest?.frame_order.length||0;$('frameNumber').value=frameIndex>=0?frameIndex+1:'';$('frameCount').textContent=`/ ${n}`;$('actualFrame').textContent='';$('frameSourceInfo').textContent=frameIndex>=0?'Frame '+(frameIndex+1)+' / '+String(manifest.frame_order[frameIndex]).padStart(10,'0')+'.json':'';$('frameNumber').min='1';$('frameNumber').max=String(n);$('prev').disabled=loading||frameIndex<=0;$('next').disabled=loading||frameIndex>=n-1||!n;$('play').disabled=loading&&!playing||!n;$('focus').disabled=!selected;$('frameNumber').disabled=!n;}
async function loadFrame(index,{fitView=false}={}){
 if(!manifest||index<0||index>=manifest.frame_order.length)return false;
 const started=performance.now(),timing={},epoch=++generation;
 abort?.abort();abort=new AbortController();loading=true;nav();
 $('loading').hidden=false;$('loading').textContent='Đang đọc frame '+(index+1)+' · ảnh '+manifest.frame_order[index]+'…';
 let points=null;
 try{
  const d=await api('/api/frame?id='+manifest.id+'&frame='+manifest.frame_order[index]);
  if(epoch!==generation)return false;
  timing.metadata=performance.now()-started;
  const warnings=[...d.errors];
  if(d.pcd_url){
   try{
    const loadingText=manifest.raw_external?'Đang đọc dữ liệu LiDAR từ máy/NAS…':'Đang đọc dữ liệu LiDAR…';$('loading').textContent=window.I18n?.translate(loadingText)||loadingText;
    const loadStart=performance.now(),hit=pointCache.cache.has(d.pcd_url),pcdAbort=new AbortController();
    let pcdTimedOut=false;
    const cancelPcd=()=>pcdAbort.abort();
    abort.signal.addEventListener('abort',cancelPcd,{once:true});
    const pcdTimeout=setTimeout(()=>{pcdTimedOut=true;pcdAbort.abort();},60000);
    let data;
    try{data=await pointCache.get(d.pcd_url,{signal:pcdAbort.signal,format:d.point_format||'pcd'});}
    catch(error){
     if(pcdTimedOut){const timeoutText='Đọc dữ liệu LiDAR quá 60 giây; hãy kiểm tra ổ đĩa/NAS và thử tải lại frame.';throw Error(window.I18n?.translate(timeoutText)||timeoutText);}
     throw error;
    }finally{
     clearTimeout(pcdTimeout);abort.signal.removeEventListener('abort',cancelPcd);
    }
    if(epoch!==generation)return false;
    timing.pcdWait=performance.now()-loadStart;
    timing.pcdRead=hit?0:data.timing?.read??null;
    timing.pcdDecode=hit?0:data.timing?.decode??null;
    $('loading').textContent='Đang dựng point cloud…';
    const unpackStart=performance.now();
    points=window.PointCodec.unpack(data,E,Number($('pointSize').value));
    timing.pointUnpack=performance.now()-unpackStart;
    timing.points=performance.now()-loadStart;
    timing.cacheHit=hit;
    timing.worker=data.timing;
   }catch(error){
    if(error.name==='AbortError')throw error;
    dispose(points);points=null;const errorText='Không đọc được dữ liệu LiDAR';warnings.push((window.I18n?.translate(errorText)||errorText)+': '+error.message);
   }
  }
  if(epoch!==generation){dispose(points);return false;}
  if(cloud){world.remove(cloud);dispose(cloud);}
  cloud=points;if(cloud)world.add(cloud);current=d;frameIndex=index;reviewErrors?.sync();
  const displayStart=performance.now();
  computeFrameWarnings();updateSelectionPoints();updateSubviews();updateInfo();buildClasses();updateTimeline(true);updateCameras(d);nav();message(warnings.join('\n'));
  timing.display=performance.now()-displayStart;
  rememberSession();if(fitView)fit();
  $('timeline').children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
  const total=performance.now()-started;
  window.__REVIEW_TEST__={frame:d.frame,objects:d.objects.length,points:cloud?.geometry.getAttribute('position').count||0,selected,labelMode,boxes:boxItems.length};
  window.__REVIEW_PERF__={...timing,total,frame:d.frame,cacheBytes:pointCache.bytes,pointCount:cloud?.geometry.getAttribute('position').count||0};
  if(total>=1000)console.warn('[Frame load performance]',window.__REVIEW_PERF__);
  drawTrackingPositionPreview();
  const neighborFrames=[index+1,index-1,index+2].map(i=>manifest.frame_order[i]).filter(frame=>frame!==undefined),prefetchFormats={};
  const prefetchUrls=neighborFrames.map(frame=>{const key=String(frame),url=manifest.point_urls?.[key];if(url)prefetchFormats[url]=manifest.point_formats?.[key]||'pcd';return url;}).filter(Boolean);
  pointCache.prefetch(prefetchUrls,prefetchFormats);
  return true;
 }catch(error){
  dispose(points);
  if(epoch===generation&&error.name!=='AbortError'){message(error.message);pausePlay();}
  return false;
 }finally{
  if(epoch===generation){loading=false;$('loading').hidden=true;nav();}
 }
}
function validatePCD(bytes){return F.validatePCD(bytes);}
function cleanPoints(p){window.PointCodec.clean(p,E);p.material.size=Number($('pointSize').value);p.material.sizeAttenuation=false;p.material.vertexColors=false;p.material.color.set('#586bff');}
async function selectTrack(id,focus){if(selected!==id)hideSelected=false;selected=id;QAU.selectionChanged?.(id);const track=manifest.tracks.find(t=>t.id===id);if(track)hiddenClasses.delete(track.class);drawBoxes();updateSelectionPoints();updateSubviews();updateInfo();buildClasses();updateTimeline();nav();if(focus)await focusSelected();rememberSession();if(window.__REVIEW_TEST__)window.__REVIEW_TEST__.selected=id;}
async function focusSelected(){if(!selected||!manifest)return;pausePlay();if(!activeObject()&&!interpolationObjects().some(o=>o.id===selected)){const t=manifest.tracks.find(t=>t.id===selected),frame=current?.frame??manifest.frame_order[0];const nearest=t?.frames.reduce((a,b)=>Math.abs(b-frame)<Math.abs(a-frame)?b:a);if(nearest!==undefined){const ok=await loadFrame(manifest.frame_order.indexOf(nearest));if(!ok)return;}}focusObject();}
function cycleAttributes(){labelMode=(labelMode+1)%3;drawBoxes();if(window.__REVIEW_TEST__)window.__REVIEW_TEST__.labelMode=labelMode;}
function cycleClassLabels(){classLabelMode=(classLabelMode+1)%3;drawBoxes();if(window.__REVIEW_TEST__)window.__REVIEW_TEST__.classLabelMode=classLabelMode;}
function setPlayState(on){$('play').classList.toggle('playing',on);$('play').querySelector('use').setAttribute('href',on?'#i-pause':'#i-play');}
function pausePlay(){playing=false;playEpoch++;setPlayState(false);}
async function play(){if(playing){pausePlay();return;}if(!manifest||loading)return;playing=true;const epoch=++playEpoch;setPlayState(true);while(playing&&epoch===playEpoch&&frameIndex<manifest.frame_order.length-1){const start=performance.now();if(!await loadFrame(frameIndex+1))break;await new Promise(r=>setTimeout(r,Math.max(0,1000/Number($('fps').value)-(performance.now()-start))));}if(epoch===playEpoch)pausePlay();}
function setupPlaybackShortcut(){
 let consumed=false;
 const space=e=>e.code==='Space'||e.key===' '||e.key==='Spacebar';
 window.addEventListener('keydown',e=>{
  if(!space(e)||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.isComposing)return;
  const focused=document.activeElement,typing=focused?.isContentEditable||['TEXTAREA','SELECT'].includes(focused?.tagName)||(focused?.tagName==='INPUT'&&!['checkbox','range','radio','button','submit','reset'].includes(focused.type));
  if(typing||document.querySelector('dialog[open]')||!manifest?.frame_order.length)return;
  e.preventDefault();e.stopImmediatePropagation();consumed=true;if(!e.repeat)play();
 },true);
 window.addEventListener('keyup',e=>{if(space(e)&&consumed){consumed=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('blur',()=>{consumed=false;});
}
function applyCameraTransform(i){const t=cameraTransforms[i];$('camera'+i).querySelector('img').style.transform=`translate(${t.x}px,${t.y}px) scale(${t.scale})`;}
let expandedCamera=0;
function setupPanelToggles(){
 const stage=$('stage'),workspace=$('workspace'),cameraPanel=$('cameraPanel'),subviews=$('subviews');
 const cameraButton=$('toggleCamera'),subButton=$('toggleSub');
 const update=()=>{
  const stageRect=stage.getBoundingClientRect(),workspaceRect=workspace.getBoundingClientRect();
  const panelRect=cameraPanel.getBoundingClientRect(),subRect=subviews.getBoundingClientRect();
  const cameraVisible=!stage.classList.contains('noCamera'),subVisible=!workspace.classList.contains('noSub');
  cameraButton.style.left=`${cameraVisible?panelRect.right-stageRect.left:12}px`;
  const cameraTop=cameraVisible&&panelRect.height?panelRect.top-stageRect.top:12;
  cameraButton.style.top=`${cameraTop+19}px`;
  subButton.style.left=`${subRect.left-workspaceRect.left}px`;
  subButton.style.top=`${subRect.top-workspaceRect.top+subRect.height/2}px`;
  cameraButton.setAttribute('aria-expanded',String(cameraVisible));
  cameraButton.setAttribute('aria-label',`${cameraVisible?'Ẩn':'Hiện'} panel Camera`);
  cameraButton.title=`${cameraVisible?'Ẩn':'Hiện'} panel Camera`;
  subButton.setAttribute('aria-expanded',String(subVisible));
  subButton.setAttribute('aria-label',`${subVisible?'Ẩn':'Hiện'} Overhead, Side và Rear`);
  subButton.title=`${subVisible?'Ẩn':'Hiện'} Overhead, Side và Rear`;
 };
 cameraButton.onclick=()=>{stage.classList.toggle('noCamera');update();};
 subButton.onclick=()=>{workspace.classList.toggle('noSub');update();};
 const observer=new ResizeObserver(update);
 for(const element of [stage,workspace,$('objectInfo'),cameraPanel,subviews])observer.observe(element);
 window.addEventListener('resize',update);
 update();
}
function setupCameraResize(){
 const handle=$('cameraHalfWidth'),panel=$('cameraPanel');let drag=null,suppressClick=false;
 handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();suppressClick=false;drag={id:e.pointerId,x:e.clientX,width:panel.getBoundingClientRect().width,moved:false};handle.setPointerCapture?.(e.pointerId);};
 handle.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const delta=e.clientX-drag.x;if(Math.abs(delta)>3)drag.moved=true;if(!drag.moved)return;e.preventDefault();e.stopPropagation();const limit=Math.max(190,($('stage').clientWidth||1000)-24);panel.style.width=Math.max(190,Math.min(limit,drag.width+delta))+'px';};
 handle.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();suppressClick=drag.moved;drag=null;if(handle.hasPointerCapture?.(e.pointerId))handle.releasePointerCapture(e.pointerId);};
 handle.onpointercancel=handle.onlostpointercapture=()=>{if(drag?.moved)suppressClick=true;drag=null;};
 handle.onclick=e=>{e?.preventDefault();e?.stopPropagation();if(suppressClick){suppressClick=false;return;}panel.style.width='';panel.style.height='';setCameraExpanded(false);};
}
function setCameraExpanded(expanded,index=expandedCamera){
 expandedCamera=index;
 const panel=$('cameraPanel');panel.classList.toggle('expanded',expanded);
 $('cameraTabs').hidden=!expanded;
 $('cameraSize').setAttribute('aria-pressed',String(expanded));
 for(let i=0;i<2;i++){
  const article=$('camera'+i).closest('.camera');article.hidden=expanded&&i!==index;
  const tab=$('cameraTab'+i);tab.classList.toggle('active',i===index);tab.setAttribute('aria-pressed',String(i===index));
  document.querySelector(`[data-full="${i}"]`).setAttribute('aria-pressed',String(expanded&&i===index));
 }
}
function resetCameraTransform(i){cameraTransforms[i]={scale:1,x:0,y:0};applyCameraTransform(i);}
function setupCameras(){for(let i=0;i<2;i++)$('cameraTab'+i).onclick=()=>setCameraExpanded(true,i);for(let i=0;i<2;i++){const el=$('camera'+i);let drag=null;el.addEventListener('wheel',e=>{e.preventDefault();const t=cameraTransforms[i],rect=el.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2,next=Math.min(30,Math.max(.25,t.scale*Math.exp(-e.deltaY*.0015))),ratio=next/t.scale;t.x=x-(x-t.x)*ratio;t.y=y-(y-t.y)*ratio;t.scale=next;applyCameraTransform(i);},{passive:false});el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,cameraTransforms[i].x,cameraTransforms[i].y];};el.onpointermove=e=>{if(!drag)return;cameraTransforms[i].x=drag[2]+e.clientX-drag[0];cameraTransforms[i].y=drag[3]+e.clientY-drag[1];applyCameraTransform(i);};el.onpointerup=e=>{e.preventDefault();drag=null;if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);};el.onpointercancel=()=>drag=null;el.onlostpointercapture=()=>drag=null;el.ondblclick=e=>{e.preventDefault();e.stopPropagation();const transform=cameraTransforms[i];if(transform.scale!==1||transform.x!==0||transform.y!==0)resetCameraTransform(i);else setCameraExpanded(!($('cameraPanel').classList.contains('expanded')&&expandedCamera===i),i);};document.querySelector(`[data-reset="${i}"]`).onclick=()=>resetCameraTransform(i);document.querySelector(`[data-full="${i}"]`).onclick=()=>setCameraExpanded(!($('cameraPanel').classList.contains('expanded')&&expandedCamera===i),i);}}
let cameraFrameEpoch=0,cameraFrameRequest=null;const cameraFrameShown=[null,null];
function cancelCameraFrameRequest(){if(cameraFrameRequest)for(const stage of cameraFrameRequest.stages)stage.cancel();}
function clearCameraFrame(i,text){const el=$('camera'+i),img=el.querySelector('img'),hint=el.querySelector('span');img.hidden=true;img.onload=img.onerror=null;img.removeAttribute('src');hint.classList.remove('cameraPending');hint.textContent=text;hint.hidden=false;cameraFrameShown[i]=null;}
function resetCameraFrames(){cameraFrameEpoch++;cancelCameraFrameRequest();cameraFrameRequest=null;for(let i=0;i<2;i++)clearCameraFrame(i,'Chưa có ảnh');}
function prepareCameraImage(url,request){
 let image=new Image(),cancelled=false,started=false;image.decoding='async';image.draggable=false;
 return new Promise(resolve=>{
  request.stages.push({cancel(){cancelled=true;image.onload=image.onerror=null;image.removeAttribute('src');resolve({cancelled:true});}});
  const loaded=async()=>{if(started||cancelled)return;started=true;try{if(typeof image.decode==='function')await image.decode();if(!cancelled)resolve({image});}catch(e){resolve({error:true});}};
  image.onload=loaded;image.onerror=()=>resolve({error:true});image.src=url;if(image.complete&&image.naturalWidth>0)loaded();
 });
}
function updateCameras(d){
 const scene=manifest?.id,urls=[d.camera_urls['0'],d.camera_urls['1']],key=JSON.stringify([scene,d.frame,...urls]);
 if(cameraFrameRequest?.key===key)return cameraFrameRequest.promise;
 const epoch=++cameraFrameEpoch;cancelCameraFrameRequest();const request={key,epoch,stages:[],promise:null};cameraFrameRequest=request;
 const pending=urls.map((url,i)=>{
  const el=$('camera'+i),hint=el.querySelector('span'),old=cameraFrameShown[i];
  if(!url){clearCameraFrame(i,'Camera '+i+': không có ảnh đúng frame');return Promise.resolve({missing:true});}
  hint.hidden=true;hint.textContent='';hint.classList.remove('cameraPending');
  if(old?.scene===scene&&old.url===url)return Promise.resolve({reuse:true});
  return prepareCameraImage(url,request);
 });
 request.promise=Promise.all(pending).then(results=>{
  if(epoch!==cameraFrameEpoch||cameraFrameRequest!==request||manifest?.id!==scene||current?.frame!==d.frame)return;
  // Both cameras are decoded before a synchronous pair swap; no blank inter-frame state.
  for(let i=0;i<2;i++){
   const result=results[i],el=$('camera'+i),hint=el.querySelector('span');
   if(result.missing)continue;
   if(result.error||result.cancelled){clearCameraFrame(i,'Không đọc được ảnh camera '+i);continue;}
   if(result.image){const image=result.image,t=cameraTransforms[i];image.onload=image.onerror=null;image.hidden=false;image.alt='Camera '+i;image.dataset.frame=String(d.frame);image.style.transform=`translate(${t.x}px,${t.y}px) scale(${t.scale})`;el.querySelector('img').replaceWith(image);}
   el.querySelector('img').dataset.frame=String(d.frame);cameraFrameShown[i]={scene,frame:d.frame,url:urls[i]};hint.classList.remove('cameraPending');hint.hidden=true;
  }
  request.stages=[];
 });
 return request.promise;
}
function sceneTitle(s){return s?.date&&s?.task?`${s.date} · ${s.task}/${s.since||R.sceneName(s.name)}`:R.sceneName(s?.name||'');}
function sceneLocationTitle(s){const title=sceneTitle(s);return s?.root?`${title}\nThư mục: ${s.root}`:title;}
function workTimerFolder(s){return String(s?.root||'').split(/[\\/]+/).filter(Boolean).pop()||sceneTitle(s);}
function formatWorkDuration(milliseconds){const total=Math.floor(milliseconds/1000),hours=String(Math.floor(total/3600)).padStart(2,'0'),minutes=String(Math.floor(total%3600/60)).padStart(2,'0'),seconds=String(total%60).padStart(2,'0');return `${hours}:${minutes}:${seconds}`;}
function initWorkTimer(){
 const control=$('workTimer'),text=$('workTimerText'),toggle=$('workTimerToggle');
 const pauseScreen=window.WorkPauseScreen.create({timer:control,toggle,onPause:pausePlay});
 workTimer=new window.WorkTimer({
  save:payload=>api('/api/work-time',payload,{keepalive:true}),
  onUpdate:state=>{
   setWorkTimerPauseLock(!state?.running&&['manual','idle','hidden'].includes(state?.pauseReason));
   pauseScreen.update(state);
   control.hidden=!state;
   if(!state)return;
   const duration=formatWorkDuration(state.elapsedMs);
   text.textContent=`Tổng ${duration}`;
   control.classList.toggle('paused',!state.running);
   control.classList.toggle('error',!!state.error);
   toggle.textContent=state.running?'Ⅱ':'▶';
   toggle.setAttribute('aria-label',state.running?'Tạm dừng thời gian làm việc':'Tiếp tục tính thời gian làm việc');
   toggle.title=state.running?'Tạm dừng thời gian làm việc':'Tiếp tục tính thời gian làm việc';
   control.title=`Folder: ${state.folder}\nAccount: ${state.account||'Đang xác định'} · Chế độ: ${state.mode}${state.firstDate?`\nNgày đầu tiên: ${state.firstDate}`:''}\nTổng thời gian được cộng dồn theo folder qua các ngày, account và chế độ.\nTự tạm dừng sau 2 phút không thao tác.\nKhi tạm dừng, công cụ bị khóa; nhấn nút này để tiếp tục.\nThời gian và tag lưu tại thư mục cảnh: bpo3d_work_info.json / bpo3d_work_info.txt${state.error?`\nLỗi: ${state.error}`:''}`;
  },
 });
 window.addEventListener('annotation-mode-change',()=>{
  const mode=$('instances').dataset.panelMode==='annotation'?'Annotation':'Review';
  workTimerModeChange=workTimer.setMode(mode).then(saved=>{
   if(saved===false)message('Không lưu được phần thời gian trước khi đổi chế độ; kiểm tra kết nối tới ứng dụng local. Bộ đếm vẫn giữ chế độ cũ.');
   return saved;
  }).catch(error=>{message('Không lưu được phần thời gian trước khi đổi chế độ: '+error.message);return false;});
 });
 toggle.onclick=()=>workTimer.toggle();
 const activity=event=>{if(event.target?.closest?.('#workTimer'))return;workTimer.activity();};
 for(const name of ['pointerdown','pointermove','keydown','wheel','touchstart','click','input','change'])
  document.addEventListener(name,activity,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){workTimer.tick();workTimer.activity();void heartbeatSceneLock();}});
 window.addEventListener('pagehide',()=>workTimer.pageHide());
}
function updateModeSwitch(){
 const button=$('modeSwitch');if(!button)return;
 const label=window.I18n.translate(referenceMode?'Tham khảo':requestedMode==='annotation'?'Annotation':'Review');
 button.title=`${window.I18n.translate('Đổi chế độ')} · ${label}`;
 button.setAttribute('aria-label',`${window.I18n.translate('Đổi chế độ')} · ${label}`);
}
// [PHASE:P6] Restrict work modes by the operator's location.
function operatorModeAvailable(mode,location=window.OperatorAccount?.read()?.location){
 if(mode==='reference')return true;
 if(location==='VN_A')return mode==='annotation';
 if(location==='JP')return mode==='review';
 return ['VN_C','VN_SC','SP','PL'].includes(location)&&['annotation','review'].includes(mode);
}
function defaultOperatorWorkMode(location=window.OperatorAccount?.read()?.location){
 return location==='VN_A'?'annotation':'review';
}
function operatorModeUnavailableMessage(mode){
 const location=window.OperatorAccount?.read()?.location||'Account';
 return `${location} không được sử dụng chế độ ${mode==='annotation'?'Annotation':'Review'}.`;
}
window.operatorModeAvailable=operatorModeAvailable;
window.operatorModeUnavailableMessage=operatorModeUnavailableMessage;
function setupOperatorAccount(){
 const dialog=$('operatorAccountDialog'),button=$('operatorAccountButton'),location=$('operatorLocation'),name=$('operatorName'),status=$('operatorAccountStatus'),save=$('operatorAccountSave'),close=$('operatorAccountClose'),cancel=$('operatorAccountCancel'),current=$('accountCurrent'),saved=$('accountSavedSelect'),settingsStatus=$('accountSettingsStatus');
 let required=false,resolveSetup=null,switching=false;
 function updateButton(){
  const profile=window.OperatorAccount.read(),label=window.I18n.translate('Đổi tài khoản người làm');
  button.title=profile?`${label}: ${window.OperatorAccount.display(profile)}`:label;button.setAttribute('aria-label',button.title);
  current.textContent=window.OperatorAccount.display(profile)||'-';saved.replaceChildren();const profiles=window.OperatorAccount.history();
  for(const item of profiles){const option=document.createElement('option');option.value=JSON.stringify(item);option.textContent=window.OperatorAccount.display(item);option.dataset.noI18n='';option.selected=item.location===profile?.location&&item.name===profile?.name;saved.append(option);}
  saved.disabled=switching||!profiles.length;
 }
 window.addEventListener('storage',event=>{if(event.key==='brycen-bpo3d-operator-account'||event.key==='brycen-bpo3d-operator-accounts'){updateButton();if(event.key==='brycen-bpo3d-operator-account')window.dispatchEvent(new Event('operator-account-change'));}});
 async function fetchSaved(){try{const value=await api('/api/operator-accounts');window.OperatorAccount.remember(value.profiles||[]);updateButton();}catch(error){settingsStatus.textContent=error.message;}}
 function open(isRequired){if(dialog.open)return;required=isRequired;const profile=window.OperatorAccount.read();location.value=profile?.location||'';name.value=profile?.name||'V\u0103n_Anh';status.textContent='';close.hidden=cancel.hidden=required;dialog.showModal();(profile?name:location).focus();}
 async function activate(value){
  if(switching)return;switching=true;save.disabled=true;saved.disabled=true;settingsStatus.textContent='';
  try{
   if(window.operatorIdentityUpdate)await window.operatorIdentityUpdate;
   if(window.annotationEditorActions?.hasUnsavedEdits?.()&&await window.annotationEditorActions.flushPending()===false)throw Error('Không lưu được dữ liệu');
   const previousActor=window.OperatorAccount.actor(),configured=await api('/api/operator-account',value),profile=window.OperatorAccount.save(configured);
   required=false;if(dialog.open)dialog.close();updateButton();
   if(window.OperatorAccount.actor()!==previousActor)window.dispatchEvent(new Event('operator-account-change'));
   if(window.operatorIdentityUpdate)await window.operatorIdentityUpdate;
   if(resolveSetup){resolveSetup(profile);resolveSetup=null;}return profile;
  }catch(error){status.textContent=settingsStatus.textContent=error.message;}
  finally{switching=false;save.disabled=false;updateButton();}
 }
 function dismiss(){if(!required)dialog.close();}
 button.onclick=()=>open(false);close.onclick=dismiss;cancel.onclick=dismiss;dialog.oncancel=event=>{if(required)event.preventDefault();};
 save.onclick=()=>activate({location:location.value,name:name.value});saved.onchange=()=>{if(saved.value)return activate(JSON.parse(saved.value));};
 window.addEventListener('brycen-language-change',updateButton);updateButton();
 return async()=>{
  const accountConfig=await api('/api/operator-account'),configured=accountConfig?.profile;
  if(configured){const profile=window.OperatorAccount.save(configured);await fetchSaved();updateButton();return profile;}
  const profile=window.OperatorAccount.read();
  if(profile){const migrated=await api('/api/operator-account',profile),saved=window.OperatorAccount.save(migrated);await fetchSaved();updateButton();return saved;}
  return new Promise(resolve=>{resolveSetup=resolve;open(true);});
 };
}

function showModePicker(required=false){
 const dialog=$('startupModeDialog');
 return new Promise(resolve=>{
  let settled=false;
  const choose=mode=>{settled=true;dialog.close();resolve(mode);};
  for(const [id,mode] of [['startupReference','reference'],['startupAnnotation','annotation'],['startupReview','review']]){
   const button=$(id),active=mode===(referenceMode?'reference':requestedMode),available=operatorModeAvailable(mode);
   button.disabled=!available;button.setAttribute('aria-disabled',String(!available));button.title=available?'':operatorModeUnavailableMessage(mode);
   button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));button.onclick=()=>{if(available)choose(mode);};
  }
  dialog.oncancel=event=>{if(required)event.preventDefault();else{settled=true;resolve(null);}};
  dialog.onclose=()=>{if(!settled)resolve(null);};
  dialog.showModal();
 });
}
async function chooseStartupMode(){
 await ensureOperatorAccount();
 requestedMode=defaultOperatorWorkMode();
 const mode=await showModePicker(true);
 referenceMode=mode==='reference';requestedMode=mode==='annotation'?'annotation':'review';
 window.annotationRequestedMode='review';setSceneReadOnly(referenceMode);updateModeSwitch();
}
function showSceneLockModeNotice(annotationRequested){
 const owner=sceneLock.owner||window.I18n.translate('người dùng khác');
 message(annotationRequested
  ?`${window.I18n.translate('Cảnh đang bị khóa bởi')} ${owner}. ${window.I18n.translate('Đã chuyển sang Review chỉ xem.')}`
  :`${window.I18n.translate('Cảnh đang bị khóa bởi')} ${owner}. ${window.I18n.translate('Review hiện ở chế độ chỉ xem.')}`);
}
async function applyUsageMode(mode){
 if(!operatorModeAvailable(mode)){message(operatorModeUnavailableMessage(mode));return false;}
 if(!referenceMode){
  const editsSaved=await window.annotationEditorActions?.flushPending?.();
  if(editsSaved===false){message('Không thể đổi chế độ vì thay đổi Annotation chưa lưu được. Hãy lưu rồi thử lại.');return false;}
 }
 if(mode==='reference'){
  if(await workTimer?.stop()===false){message('Không lưu được thời gian làm việc; chưa đổi chế độ. Hãy thử lại.');return false;}
  referenceMode=true;requestedMode='review';window.annotationRequestedMode='review';
  setSceneReadOnly(true);window.annotationEditorActions?.setMode?.('review');updateModeSwitch();message('');
  return true;
 }
 if(!['annotation','review'].includes(mode))return false;
 const wasReference=referenceMode;
 referenceMode=false;
 try{
  if(manifest&&(sceneLock.sceneId!==manifest.id||!sceneLock.editable))await acquireSceneLock(manifest.id);
 }catch(error){referenceMode=wasReference;setSceneReadOnly(true);message(error.message);updateModeSwitch();return false;}
 const selectedMode=mode==='annotation'&&manifest&&!sceneLock.editable?'review':mode;
 requestedMode=selectedMode;window.annotationRequestedMode=selectedMode;
 setSceneReadOnly(!sceneLock.editable||loading);window.annotationEditorActions?.setMode?.(selectedMode);updateModeSwitch();
 if(mode==='annotation'&&selectedMode==='review')showSceneLockModeNotice(true);
 else if(manifest&&!sceneLock.editable)showSceneLockModeNotice(false);
 else message('');
 if(manifest&&frameIndex>=0){
  if(workTimer?.state){
   await workTimerModeChange;
  }else await startWorkTimerForScene(manifest,selectedMode);
 }
 return true;
}
async function startWorkTimerForScene(scene,mode){
 const folder=workTimerFolder(scene),label=mode==='annotation'?'Annotation':'Review';
 const account=window.OperatorAccount.actor(),controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),60000);
 const isCurrent=()=>manifest===scene&&window.OperatorAccount.actor()===account;
 try{
  const config=await api('/api/work-config',undefined,{signal:controller.signal});if(!isCurrent())return;workTimer.boundaryMinutes=config.boundary_minutes;
  const summary=await api(`/api/work-time?scene_id=${encodeURIComponent(scene.id)}&mode=${label}&account=${encodeURIComponent(account)}`,undefined,{signal:controller.signal});
  if(!isCurrent())return;
  if(!Number.isSafeInteger(summary.total_seconds)||summary.total_seconds<0||typeof summary.account!=='string')throw new Error('Dữ liệu tổng thời gian không hợp lệ');
  if(summary.account!==account)throw new Error('Backend chưa nhận Account mới; hãy khởi động lại ứng dụng local.');
  workTimer.start(scene.id,folder,{initialElapsedMs:summary.total_seconds*1000,mode:label,account,firstDate:summary.first_date||''});
 }catch(error){
  if(!isCurrent())return;
  const notice='Không nạp được thời gian đã cộng dồn: '+(controller.signal.aborted?'Timeout (60 s)':error.message);
  workTimer.start(scene.id,folder,{mode:label,account,error:notice});
  message(notice);
 }finally{clearTimeout(timeout);}
}
async function syncOperatorIdentity(){
 const account=window.OperatorAccount.actor(),activeLock=sceneLock;
 let modeRestrictionMessage='';
 if(!referenceMode&&!operatorModeAvailable(requestedMode)){
  const previousMode=requestedMode,fallback=defaultOperatorWorkMode();
  if(await applyUsageMode(fallback))modeRestrictionMessage=`Đã chuyển từ ${previousMode==='annotation'?'Annotation':'Review'} sang ${fallback==='annotation'?'Annotation':'Review'} theo vị trí ${window.OperatorAccount.read().location}.`;
  else{setSceneReadOnly(true);modeRestrictionMessage=`${operatorModeUnavailableMessage(previousMode)} Không thể chuyển chế độ an toàn vì còn thay đổi chưa lưu; cảnh đã chuyển chỉ xem.`;}
 }
 if(activeLock.sceneId&&activeLock.token&&activeLock.editable){
  try{
   const result=await api('/api/scene-lock',{action:'update-owner',scene_id:activeLock.sceneId,token:activeLock.token,owner:account});
   if(sceneLock===activeLock){activeLock.owner=result.owner||account;updateSceneLockBadge();}
  }catch(error){message('Không cập nhật được account đang giữ khóa: '+error.message);}
 }
 const activeTimer=workTimer?.state;
 if(activeTimer&&activeTimer.account!==account){
  const mode=activeTimer.mode;
  if(await workTimer.stop()===false){message('Không lưu được thời gian cũ; account mới chưa được áp dụng cho bộ đếm. '+(workTimer.state?.error||''));return;}
  if(manifest&&!referenceMode&&operatorModeAvailable(requestedMode))await startWorkTimerForScene(manifest,mode);
 }
 if(modeRestrictionMessage)message(modeRestrictionMessage);
}
function updateSceneCaption(){const s=scenes.find(s=>s.id===manifest?.id);$('sceneCaption').toggleAttribute('data-no-i18n',!!s);$('scenePicker').toggleAttribute('data-i18n-raw-title',!!s);$('sceneCaption').textContent=s?sceneTitle(s):'Chọn cảnh';$('scenePicker').title=s?sceneLocationTitle(s):'Chọn cảnh';$('emptyState').hidden=!!manifest;}
function scenesForPicker(items,mode,currentId){return mode==='annotation'?items.filter(s=>s.id===currentId):items;}
function buildSceneTree(){
 const tree=$('sceneTree'),expanded=new Set([...tree.querySelectorAll('details[open]')].map(d=>d.dataset.date));tree.replaceChildren();
 const choices=scenesForPicker(scenes,$('scenePicker').dataset.mode,manifest?.id),groups=new Map();for(const s of choices){const day=s.date||'Dữ liệu cũ';if(!groups.has(day))groups.set(day,[]);groups.get(day).push(s);}
 if(!groups.size){tree.textContent=$('scenePicker').dataset.mode==='annotation'?'Annotation chỉ cho phép cảnh hiện tại.':'Chưa có cảnh trong Data_Result';return;}
 for(const [day,items] of [...groups].sort((a,b)=>b[0].localeCompare(a[0]))){
  const d=document.createElement('details');d.dataset.date=day;d.className='treeDate';d.open=expanded.has(day)||items.some(s=>s.id===manifest?.id)||!expanded.size;
  const head=document.createElement('summary');head.textContent=day;head.setAttribute('role','treeitem');d.append(head);
  for(const s of items.sort((a,b)=>String(a.task||'').localeCompare(String(b.task||''),undefined,{numeric:true})||R.sceneName(a.name).localeCompare(R.sceneName(b.name)))){
   const button=document.createElement('button');button.className='treeLeaf';button.dataset.scene=s.id;button.setAttribute('role','treeitem');button.setAttribute('aria-selected',String(s.id===manifest?.id));button.textContent=s.task?`${s.task}/${s.since||R.sceneName(s.name)}`:R.sceneName(s.name);button.title=sceneLocationTitle(s);button.onclick=()=>busy($('scenePicker'),async()=>{closeSceneTree();await openScene(s.id,{refresh:true});$('sceneSelect').value=s.id;});d.append(button);
  }
  tree.append(d);
 }
}
function closeSceneTree(){$('sceneTree').hidden=true;$('scenePicker').setAttribute('aria-expanded','false');}
async function toggleSceneTree(){
 if(!$('sceneTree').hidden){closeSceneTree();return;}
 const rect=$('scenePicker').getBoundingClientRect();$('sceneTree').style.left=Math.max(8,Math.min(rect.left,innerWidth-Math.min(540,innerWidth-16)-8))+'px';$('sceneTree').hidden=false;$('scenePicker').setAttribute('aria-expanded','true');$('sceneTree').textContent='Quét danh sách cảnh…';
 try{await refreshScenes(false,null,{refresh:true});}catch(e){$('sceneTree').textContent=e.message;}
}
async function refreshScenes(openFirst=false,targetId=null,{refresh=false,onReady}={}){scenes=await api('/api/catalog'+(refresh?'?refresh=1':''));const select=$('sceneSelect'),previous=select.value;select.replaceChildren();for(const s of scenes){const o=document.createElement('option');o.value=s.id;o.textContent=sceneTitle(s);select.append(o);}if(scenes.some(s=>s.id===(targetId||previous)))select.value=targetId||previous;buildSceneTree();if(scenes.length&&(openFirst||!manifest))await openScene(select.value,{onReady});else onReady?.();updateSceneCaption();}
async function openScene(id,{refresh=false,onReady}={}){
 if(!id){onReady?.();return;}
 const keyWritesSaved=await window.annotationEditorActions?.flushKeyFrameWrites?.();if(keyWritesSaved===false){message('Không thể đổi scene vì trạng thái Key chưa lưu được. Kiểm tra thông báo lỗi rồi thử lại.');return;}
 if(await workTimer?.stop()===false){message('Không lưu được thời gian làm việc; chưa chuyển cảnh. Hãy kiểm tra kết nối tới ứng dụng local rồi thử lại.');return;}
 pausePlay();const token=++generation;abort?.abort();resetCameraFrames();loading=true;nav();$('loading').hidden=false;$('loading').textContent='Đang mở danh sách frame và nhãn…';
 let acquiredLockToken=null;
 try{
  await releaseSceneLock({preserveReadOnly:true});
  if(!referenceMode){
   acquiredLockToken=await acquireSceneLock(id);
  }else{
   sceneLock={sceneId:null,token:null,editable:false,owner:'',reason:'Phiên Tham khảo',timer:null,heartbeatBusy:false};
   setSceneReadOnly(true);
  }
  const next=await api('/api/scene?id='+encodeURIComponent(id)+(refresh?'&refresh=1':''));
  if(token!==generation){if(sceneLock.token===acquiredLockToken)await releaseSceneLock({preserveReadOnly:true});return;}
  const [review,keyState,fixedState,annotationLocks]=await Promise.all([api('/api/review?scene='+encodeURIComponent(id)),api('/api/annotation-keys?scene_id='+encodeURIComponent(id)),api('/api/annotation-fixed?scene_id='+encodeURIComponent(id)),api('/api/annotation-locks?scene_id='+encodeURIComponent(id))]);if(token!==generation){if(sceneLock.token===acquiredLockToken)await releaseSceneLock({preserveReadOnly:true});return;}
  for(const s of subviews)s.selectionId=undefined;
  QAU.reset();cancelTimelineWarningScan();warningFrameCache.clear();timelineWarningIndex.clear();timelineWarningIndexReady=false;manifest=next;updateSceneCaption();window.AnnotationClassLocks?.setScene(annotationLocks);annotationKeyFrames.clear();for(const [trackId,frames] of Object.entries(keyState.keys||{}))for(const [frame,key] of Object.entries(frames))annotationKeyFrames.set(annotationKeyId(trackId,Number(frame)),key);annotationFixedTracks.clear();for(const trackId of fixedState.tracks||[])annotationFixedTracks.add(trackId);annotationFixedRanges.clear();for(const [trackId,ranges] of Object.entries(fixedState.ranges||{}))annotationFixedRanges.set(trackId,ranges);pointCache.reset();timelineCursor=-1;window.ReviewHistory?.reset();for(const track of manifest.tracks)for(const center of track.samples||track.centers||[]){if(!timelineWarningIndex.has(center.frame))timelineWarningIndex.set(center.frame,{frame:center.frame,objects:[]});timelineWarningIndex.get(center.frame).objects.push({id:track.id,label:track.label,class:track.class,center:center.center,size:center.size,rotation:center.rotation});}current=null;selected=null;frameIndex=-1;hiddenClasses.clear();hiddenTrackIds.clear();checkedIds.clear();skippedIds.clear();changedIds.clear();hideOthers=false;hideSelected=false;frameWarningItems=[];renderWarnings();reviewErrors?.sync();
  if(cloud){world.remove(cloud);dispose(cloud);cloud=null;}selectionPoints=null;drawBoxes();updateInfo();updateSubviews();
  $('tagApply').disabled=tagPercentBusy;reviewStatusDetails=review.status_details||{};tagIgnoreAI=review.tag_sampling?.ignore_ai===true;$('tagIgnoreAI').checked=tagIgnoreAI;$('tagIgnoreAI').disabled=tagPercentBusy;tagPercent=review.tag_sampling?.percent||100;$('tagPercent').value=String(tagPercent);$('tagPercent').disabled=tagPercentBusy;$('tagPercent').title=review.tag_sampling?.total_tags!==undefined?review.tag_sampling.kept_tags+' / '+review.tag_sampling.total_tags+' tags':'% Tag';for(const checked of review.checked)checkedIds.add(checked);for(const skipped of review.skipped||[])skippedIds.add(skipped);for(const changed of review.changed||[])changedIds.add(changed);updateReviewed();
  cameraTransforms.forEach((_,i)=>{cameraTransforms[i]={scale:1,x:0,y:0};applyCameraTransform(i);});buildClasses();buildTimeline();
  let initial=0;if(startupSession?.scene_id===id){const i=manifest.frame_order.indexOf(startupSession.frame);if(i>=0)initial=i;if(manifest.tracks.some(t=>t.id===startupSession.selected))selected=startupSession.selected;}startupSession=null;
  let loaded=false;
  if(!manifest.frame_order.length){loading=false;$('loading').hidden=true;nav();message('Không có frame trong cảnh');}
  else loaded=await loadFrame(initial,{fitView:true});
  setSceneReadOnly(referenceMode||!sceneLock.editable);
  const openedMode=startupPanelMode(sceneLock.editable);
  if(!referenceMode&&requestedMode==='annotation'&&openedMode!=='annotation'){requestedMode='review';showSceneLockModeNotice(true);}
  else if(!referenceMode&&!sceneLock.editable&&requestedMode==='review')showSceneLockModeNotice(false);
  window.annotationRequestedMode=openedMode;updateModeSwitch();window.annotationEditorActions?.setMode?.(openedMode);
  // Commit the scene UI before secondary work-time/QA requests can delay opening.
  updateSceneCaption();buildSceneTree();
  onReady?.();
  if(loaded&&manifest?.id===id&&!referenceMode)await startWorkTimerForScene(manifest,window.annotationRequestedMode);
  QAU.load();
 }catch(e){if(acquiredLockToken&&sceneLock.sceneId===id&&sceneLock.token===acquiredLockToken)await releaseSceneLock({preserveReadOnly:true});else setSceneReadOnly(true);if(token===generation){loading=false;$('loading').hidden=true;nav();}if(!referenceMode&&manifest&&current&&!workTimer?.state)void startWorkTimerForScene(manifest,$('instances').dataset.panelMode);throw e;}
}
function objectVisible(o){return (!listVisibleIds||listVisibleIds.has(o.id))&&!hiddenClasses.has(o.class)&&!($('instances').dataset.panelMode==='annotation'&&hiddenTrackIds.has(o.id))&&!(selected&&hideOthers&&o.id!==selected)&&!(hideSelected&&o.id===selected);}
function appendAttributes(el,o){
 const changed=new Set(o.changed_attributes||[]),attributes=o.attributes||{},removed=o.removed_attributes||{};
 const entries=[...Object.entries(attributes),...Object.keys(removed).map(k=>[k,'(đã xóa)'])];
 if(!entries.length){const row=document.createElement('div');row.textContent='No attribute';el.append(row);}
 for(const [name,value] of entries){const row=document.createElement('div'),key=document.createElement('span'),val=document.createElement('span');key.dataset.noI18n='';key.textContent=name+' : ';val.textContent=typeof value==='object'?JSON.stringify(value):String(value??'');if(!Object.hasOwn(removed,name))val.dataset.noI18n='';row.append(key,val);if(changed.has(name))row.className='changedAttribute';el.append(row);}
}
function handleReviewShortcut(e){
 if(e.ctrlKey||e.metaKey||e.altKey)return false;const key=e.key.toLowerCase();let index=-1;
 if(key==='m'&&!e.repeat){e.preventDefault();cycleClassLabels();return true;}
 if(key==='home')index=0;else if(key==='end')index=(manifest?.frame_order.length||0)-1;
 else if(key==='pageup'||key==='pagedown')index=F.trackEndpoint(manifest?.frame_order||[],manifest?.tracks.find(t=>t.id===selected),key==='pagedown');
 else if((key==='b'||key==='v')&&!e.repeat){e.preventDefault();if(selected){if(key==='b')hideOthers=!hideOthers;else hideSelected=!hideSelected;drawBoxes();if(key==='v'&&subbox)subbox.visible=!hideSelected;}return true;}
 else return false;
 e.preventDefault();if(index>=0){pausePlay();loadFrame(index);}return true;
}
function computeFrameWarnings(){
 frameWarningItems=[];
 if(current&&!QAU.spatialIntegrated()){
  const has={},spatial={};let source,grid;if(cloud&&current.objects.some(o=>!QAU.spatialExcluded(o)&&F.emptyWarningEnabled(o,preferencesState))){source=cloud.geometry.getAttribute('position');if(source?.count)grid=cloud.userData.pointGrid||(cloud.userData.pointGrid=F.pointGrid(source));}
  for(const o of current.objects){if(QAU.spatialExcluded(o))continue;if(!F.emptyWarningEnabled(o,preferencesState)&&F.rangeLimit(o,preferencesState)===null)continue;
   if(grid&&F.emptyWarningEnabled(o,preferencesState)){const cached=cloud.userData.boxPointInfo||(cloud.userData.boxPointInfo={});spatial[o.id]=cached[o.id]||(cached[o.id]={has:F.hasBoxPoint(source,grid,o,E)});has[o.id]=spatial[o.id].has;}
   const range=F.rangeWarning(o,preferencesState);if(range)frameWarningItems.push({rule:range.limit===70?'invalid_position_70m':'invalid_position_100m',id:o.id,text:`ID ${o.label}: Box - "Min_Corner_Distance": ${Number(range.displayDistance)} m > ${range.limit} m`});
   if(has[o.id]===false&&F.emptyWarningEnabled(o,preferencesState))frameWarningItems.push({rule:'invalid_p',id:o.id,text:`ID ${o.label}: Box - "P_Value": 0`});
  }
  if(grid)warningFrameCache.set(current.frame,{has,spatial});else warningFrameCache.set(current.frame,{error:'Thiếu dữ liệu LiDAR'});
 }
 frameWarningItems.push(...QAU.frameWarnings(current?.frame));renderWarnings();
}
function timelineObjects(frame){
 if(current?.frame===frame)return current.objects;
 if(timelineWarningIndex.has(frame))return timelineWarningIndex.get(frame).objects;
 return (manifest?.tracks||[]).flatMap(t=>(t.samples||t.centers||[]).filter(c=>c.frame===frame).map(c=>({id:t.id,label:t.label,class:t.class,center:c.center,size:c.size,rotation:c.rotation})));
}
function timelineWarningsFor(frame){if(QAU.spatialIntegrated())return QAU.timelineMessages(frame,selected);const objects=timelineObjects(frame).filter(o=>!selected||o.id===selected),cache=warningFrameCache.get(frame),warnings=[];
 for(const o of objects){const range=QAU.spatialExcluded(o)?null:F.rangeWarning(o,preferencesState);if(range)warnings.push(`ID ${o.label}: Box - "Min_Corner_Distance": ${Number(range.displayDistance)} m > ${range.limit} m`);if((!QAU.spatialExcluded(o)&&F.emptyWarningEnabled(o,preferencesState))&&cache?.has?.[o.id]===false)warnings.push(`ID ${o.label}: Box - "P_Value": 0`);}return [...warnings,...QAU.timelineMessages(frame,selected)];
}
function cancelTimelineWarningScan(){if(timelineScanJob){timelineScanJob.cancel?.();timelineScanJob.worker?.terminate();timelineScanJob=null;}}
async function scheduleTimelineWarningScan(){
 if(!manifest||QAU.spatialIntegrated())return;
 const annotationMode=$('instances').dataset.panelMode==='annotation';
 if(annotationMode){$('warningScanStatus').textContent='Bấm Quét QA khi cần';return;}
 cancelTimelineWarningScan();
 if(manifest.raw_external){$('warningScanStatus').textContent='Point toàn cảnh: bấm Quét QA khi cần';return;}const job={scene:manifest.id,worker:null,cancel:null};timelineScanJob=job;const active=()=>timelineScanJob===job&&manifest?.id===job.scene;const status=$('warningScanStatus');status.textContent='Đang quét cảnh báo…';status.title='';
 try{
  if(!timelineWarningIndexReady){const data=await api('/api/warning-index?id='+encodeURIComponent(job.scene));if(!active())return;if(!Array.isArray(data.frames))throw Error('Thiếu dữ liệu cảnh báo');for(const entry of data.frames)timelineWarningIndex.set(entry.frame,entry);timelineWarningIndexReady=true;updateTimeline();}
  const entries=manifest.frame_order.map(frame=>timelineWarningIndex.get(frame)).filter(Boolean);let done=0,unavailable=0;
  if(typeof Worker==='function')job.worker=new Worker('/warning-worker.js');
  for(const entry of entries){while(active()&&(loading||playing||pointCache.running>0))await new Promise(resolve=>setTimeout(resolve,40));if(!active())return;const targets=entry.objects.filter(o=>!QAU.spatialExcluded(o)&&F.emptyWarningEnabled(o,preferencesState)),needsPCD=targets.length>0,cached=warningFrameCache.get(entry.frame);
   if(needsPCD&&(!cached||(!cached.error&&targets.some(o=>!cached.spatial?.[o.id])))){
    let result;
    if(!entry.pcd_url)result={error:'Thiếu dữ liệu LiDAR'};
    else if(job.worker)result=await new Promise((resolve,reject)=>{job.cancel=()=>reject(Error('Scan cancelled'));job.worker.onmessage=event=>resolve(event.data);job.worker.onerror=event=>reject(Error(event.message||'Worker error'));job.worker.postMessage(entry);}).finally(()=>{job.cancel=null;});
    else {try{const response=await fetch(entry.pcd_url);if(!response.ok)throw Error('Point cloud HTTP '+response.status);const spatial=F.scanPCDSpatial(await response.arrayBuffer(),entry.objects,E,true,entry.point_format||'pcd');result={spatial,has:Object.fromEntries(Object.entries(spatial).map(([id,value])=>[id,value.has]))};}catch(e){result={error:e.message};}}
    if(!active())return;warningFrameCache.set(entry.frame,result);
   }
   done++;if(needsPCD&&warningFrameCache.get(entry.frame)?.error)unavailable++;status.textContent=`Quét cảnh báo: ${done}/${entries.length}`;updateTimeline({indices:[manifest.frame_order.indexOf(entry.frame)]});await new Promise(resolve=>setTimeout(resolve,0));
  }
  if(active()){status.textContent=unavailable?`Cảnh báo: ${unavailable} frame thiếu/lỗi dữ liệu LiDAR`:'Đã quét cảnh báo';status.title=unavailable?'Không kết luận pointN = 0 cho các frame thiếu hoặc lỗi dữ liệu LiDAR.':'';}
 }catch(e){if(active()){status.textContent='Lỗi quét cảnh báo';status.title=e.message;}}
 finally{job.worker?.terminate();if(timelineScanJob===job)timelineScanJob=null;}
}
function renderWarnings(){
 const panel=$('warningPanel');panel.replaceChildren();panel.hidden=!QAU.isShown()||!frameWarningItems.length;if(!frameWarningItems.length)return;
 panel.classList.toggle('collapsed',warningPanelCollapsed);
 const header=document.createElement('div');header.className='warningPanelHeader';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='warningPanelToggle';toggle.textContent=warningPanelCollapsed?'›':'‹';toggle.title=warningPanelCollapsed?'Hiện cảnh báo tại góc màn hình':'Thu gọn cảnh báo tại góc màn hình';toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-expanded',String(!warningPanelCollapsed));toggle.setAttribute('aria-controls','warningPanelBody');toggle.onclick=()=>{warningPanelCollapsed=!warningPanelCollapsed;renderWarnings();};
 const title=document.createElement('strong');title.textContent=warningPanelCollapsed?String(frameWarningItems.length):`Cảnh báo frame ${frameIndex+1} · ảnh ${current.frame} (${frameWarningItems.length})`;
 header.append(toggle,title);
 if(!warningPanelCollapsed){const close=document.createElement('button');close.type='button';close.className='warningPanelClose';close.textContent='×';close.title='Đóng cảnh báo tại góc màn hình';close.setAttribute('aria-label',close.title);close.onclick=()=>{warningPanelCollapsed=true;renderWarnings();};header.append(close);}
 panel.append(header);const body=document.createElement('div');body.id='warningPanelBody';body.hidden=warningPanelCollapsed;
 if(!warningPanelCollapsed){const groups=new Map();for(const warning of frameWarningItems){const key=warning.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(warning);}for(const [id,items] of groups){const warning=items.find(w=>!w.checked)||items[0],b=document.createElement('button');b.className=items.every(w=>w.qa&&w.checked)?'qaReviewed':'qaPending';b.dataset.qaId=id;b.textContent=warningLabelText({label:manifest?.tracks.find(t=>t.id===id)?.label||id},items);b.onmouseenter=()=>QAU.hoverObject?.(id,current.frame);b.onmouseleave=()=>QAU.hoverObject?.(null);b.onclick=()=>{b.blur();selectTrack(id,true);QAU.revealObject(id,current.frame,warning);};body.append(b);}}panel.append(body);
}
function loadFeaturePreferences(){
 syncInterpolationButton();
 $('singleColor').value=preferencesState.single_color||'#586bff';
 for(const [key,g] of Object.entries(F.v36PositionGroups))$('warn_'+key).checked=(preferencesState[g.limit===70?'range70_groups':'range100_groups']||[]).includes(key);
 $('warnEmpty').checked=preferencesState.warn_empty!==false;for(const key of Object.keys(F.rangeGroups)){$('empty_'+key).checked=(preferencesState.empty_groups??Object.keys(F.rangeGroups)).includes(key);$('empty_'+key).disabled=!$('warnEmpty').checked;}
}
function bulkIdPreview(){
 const ids=R.parseIdList($('bulkIdInput').value),tracks=manifest?.tracks||[],matches=R.matchIdList(tracks,ids),missing=R.missingIdList(tracks,ids);
 $('bulkIdPreview').textContent=ids.length?`${ids.length} ID · ${matches.length} tracks khớp trong cảnh hiện tại`+(missing.length?' · Không tìm thấy: '+missing.join(', '):''):'Chưa nhập ID. Áp dụng để bỏ lọc danh sách ID.';
}
function updateBulkIdStatus(){
 const active=bulkIds.length>0;$('bulkIdOpen').classList.toggle('active',active);$('bulkIdClear').hidden=!active;$('bulkIdStatus').hidden=!active;
 if(active){const matches=R.matchIdList(manifest?.tracks||[],bulkIds),missing=R.missingIdList(manifest?.tracks||[],bulkIds);$('bulkIdStatus').textContent=`${bulkIds.length} ID · ${matches.length} tracks khớp`+(missing.length?` · ${missing.length} ID không có trong cảnh`:'');$('bulkIdStatus').title=missing.join(', ');}
}
function clearBulkIds(){bulkIds=[];$('bulkIdInput').value='';updateBulkIdStatus();buildClasses();}
function setupToolSettings(){
 const dialog=$('settingsDialog'),opener=$('openSettings');let active='shortcuts';
 const tabs={shortcuts:$('settingsShortcutsTab'),account:$('settingsAccountTab'),warnings:$('settingsWarningsTab')};
 const panels={warnings:$('reviewSettingsDialog'),shortcuts:$('shortcutPanel'),account:$('settingsAccountPanel')};
 function select(mode,focus=false){
  active=mode;
  if(mode==='shortcuts')window.ShortcutHelp?.render();
  for(const [key,tab] of Object.entries(tabs)){const on=key===mode;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;panels[key].hidden=!on;}
  if(focus)tabs[mode].focus();
 }
 for(const [mode,tab] of Object.entries(tabs)){
  tab.onclick=()=>select(mode);
  tab.onkeydown=event=>{let next;if(event.key==='ArrowLeft'||event.key==='ArrowRight')next=Object.keys(tabs)[(Object.keys(tabs).indexOf(mode)+(event.key==='ArrowRight'?1:2))%3];else if(event.key==='Home')next='shortcuts';else if(event.key==='End')next='warnings';else return;event.preventDefault();event.stopPropagation();select(next,true);};
 }
 opener.onclick=()=>{select(active);dialog.showModal();tabs[active].focus();};
 dialog.addEventListener('close',()=>opener.focus());
 select(active);
}
function wireFeatureUI(){
 $('bulkIdOpen').onclick=()=>{$('bulkIdInput').value=bulkIds.join('\n');bulkIdPreview();$('bulkIdDialog').showModal();$('bulkIdInput').focus();};
 $('bulkIdInput').oninput=bulkIdPreview;
 $('bulkIdApply').onclick=()=>{bulkIds=R.parseIdList($('bulkIdInput').value);updateBulkIdStatus();buildClasses();$('bulkIdDialog').close();setObjectFilterOpen(true);$('tagPercent').focus();};
 $('bulkIdClear').onclick=clearBulkIds;
 $('bulkIdRemove').onclick=()=>{clearBulkIds();$('bulkIdDialog').close();};
 $('bulkIdCancel').onclick=()=>$('bulkIdDialog').close();
 $('interpolation').onclick=toggleInterpolation;
 wireSubviewColorControls();
 $('singleColor').oninput=()=>{preferencesState.single_color=$('singleColor').value;applyPointColors();updateSubviewColors();};$('singleColor').onchange=()=>saveDisplayPreferences({single_color:preferencesState.single_color});
 for(const color of ['#586bff','#ffffff','#ffdc32','#00ff00','#00ffff','#ff69b4']){const b=document.createElement('button');b.style.background=color;b.title=color;b.onclick=()=>{$('singleColor').value=color;$('singleColor').oninput();$('singleColor').onchange();};$('singlePalette').append(b);}
 for(const id of ['classGroupFilter','hideChecked','hideSkipped'])$(id).onchange=buildClasses;
 $('showSkipped').onchange=()=>{$('skipSummary').hidden=!$('showSkipped').checked;updateReviewed();};
 const saveWarnings=()=>{preferencesState.range70_groups=Object.entries(F.v36PositionGroups).filter(([key,g])=>g.limit===70&&$('warn_'+key).checked).map(([key])=>key);preferencesState.range100_groups=Object.entries(F.v36PositionGroups).filter(([key,g])=>g.limit===100&&$('warn_'+key).checked).map(([key])=>key);preferencesState.warn_empty=$('warnEmpty').checked;preferencesState.empty_groups=Object.keys(F.rangeGroups).filter(key=>$('empty_'+key).checked);for(const key of Object.keys(F.rangeGroups))$('empty_'+key).disabled=!preferencesState.warn_empty;saveDisplayPreferences({range70_groups:preferencesState.range70_groups,range100_groups:preferencesState.range100_groups,warn_empty:preferencesState.warn_empty,empty_groups:preferencesState.empty_groups}).then(()=>QAU.load());computeFrameWarnings();drawBoxes();buildClasses();updateTimeline();};
 for(const [key,g] of Object.entries(F.v36PositionGroups)){const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span'),classes=document.createElement('small');input.type='checkbox';input.id='warn_'+key;input.onchange=saveWarnings;name.textContent=g.name;classes.textContent=g.classes.join(', ');label.append(input,name,classes);$(g.limit===70?'warning70Groups':'warning100Groups').append(label);}
 for(const [key,g] of Object.entries(F.rangeGroups)){const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span'),classes=document.createElement('small');input.type='checkbox';input.id='empty_'+key;input.onchange=saveWarnings;name.textContent=g.name;classes.textContent=g.classes.join(', ');label.append(input,name,classes);$('warningEmptyGroups').append(label);}
 $('warnEmpty').onchange=saveWarnings;
}
async function busy(button,fn,status){button.disabled=true;if(status)$(status).className='';try{return await fn();}catch(e){if(status){$(status).textContent=e.message;$(status).className='statusErr';}else message(e.message);}finally{button.disabled=false;}}
function wireUI(){
 window.WorkInfoUI.init({api,getScene:()=>manifest,getFrame:()=>current,getAccount:()=>window.OperatorAccount.read(),flush:async()=>{if(window.annotationEditorActions?.hasUnsavedEdits()&&await window.annotationEditorActions.flushPending()===false)throw Error('Không lưu được dữ liệu');if(workTimer?.state&&await workTimer.persist(true)===false)throw Error('Không lưu được thời gian làm việc');}});

 window.AnnotationClassLocks?.configure({api,preferences:()=>preferencesState,classes:()=>allClasses().map(c=>c.name),scene:()=>manifest,canChangeLocks:()=>sceneLock.editable&&!referenceMode,icon:ic,changed:buildClasses,message});
 ensureOperatorAccount=setupOperatorAccount();
 window.operatorIdentityUpdate=Promise.resolve();
 window.addEventListener('operator-account-change',()=>{window.operatorIdentityUpdate=window.operatorIdentityUpdate.then(()=>syncOperatorIdentity()).catch(error=>message(error.message));});
 initWorkTimer();
 const sceneTotals=document.createElement('div');sceneTotals.id='sceneTotals';sceneTotals.className='sceneTotals';sceneTotals.setAttribute('aria-live','polite');$('search').closest('.searchBox').after(sceneTotals);
 window.addEventListener('annotation-preview-rotation',event=>previewSubviewRotation(event.detail?.axis,event.detail?.delta));
 window.addEventListener('annotation-tracking-preview',drawTrackingPositionPreview);
 window.addEventListener('annotation-track-operation-preview',updateTimeline);
 setupPlaybackShortcut();
 window.ReviewHistory?.configure({api,getScene:()=>manifest,refresh:refreshHistory,message,blocked:()=>loading||tagPercentBusy||reviewPending.size>0||QAU.historyBlocked?.()});
 QAU.init({api,savePreferences:saveDisplayPreferences,getScene:()=>manifest,getFrame:()=>current?.frame,getSelected:()=>selected,navigate:async(frame,id)=>{const scene=manifest?.id;if(!scene)return;if(current?.frame!==frame)await loadFrame(manifest.frame_order.indexOf(frame));if(manifest?.id===scene&&current?.frame===frame)await selectTrack(id,true);},visibilityChanged:()=>{renderWarnings();drawBoxes();},highlight:value=>{qaHighlight=value;if(warningHighlightUpdate)warningHighlightUpdate();else applyWarningHighlights();},onScanStart:cancelTimelineWarningScan,changed:()=>{if(QAU.spatialIntegrated()){cancelTimelineWarningScan();$('warningScanStatus').textContent='';}computeFrameWarnings();drawBoxes();buildClasses();updateTimeline();},message});
 window.addEventListener('annotation-mode-change',buildSceneTree);
 let saveToastTimer=null,saveToastHideTimer=null,saveProgressState=null;
 const renderSaveProgress=()=>{
  if(!saveProgressState)return;
  const toast=$('saveToast'),counts=[],elapsed=Math.max(0,Math.floor((Date.now()-saveProgressState.startedAt)/1000));
  if(saveProgressState.frames)counts.push(`${Number(saveProgressState.completedFrames||0).toLocaleString()}/${Number(saveProgressState.frames).toLocaleString()} frame`);
  if(saveProgressState.keys)counts.push(`${Number(saveProgressState.completedKeys||0).toLocaleString()}/${Number(saveProgressState.keys).toLocaleString()} Key`);
  const progress=window.I18n.translate('Đang lưu dữ liệu…');
  toast.textContent=`${progress}${counts.length?` (${counts.join(', ')})`:''} · ${elapsed}s`;
 };
 window.addEventListener('annotation-save-progress',event=>{
  const toast=$('saveToast');
  if(saveToastHideTimer!==null){clearTimeout(saveToastHideTimer);saveToastHideTimer=null;}
  saveProgressState=event.detail;
  renderSaveProgress();
  toast.classList.remove('error');toast.hidden=false;
  if(saveToastTimer===null)saveToastTimer=setInterval(renderSaveProgress,1000);
 });
 window.addEventListener('annotation-save-notice',event=>{
  const toast=$('saveToast'),success=event.detail?.success===true;
  if(saveToastTimer!==null){clearInterval(saveToastTimer);saveToastTimer=null;}
  if(saveToastHideTimer!==null)clearTimeout(saveToastHideTimer);
  saveProgressState=null;
  toast.textContent=window.I18n.translate(success?'Đã lưu thành công':'Không lưu được. Kiểm tra thông báo lỗi trong bảng Annotation.');
  toast.classList.toggle('error',!success);toast.hidden=false;
  saveToastHideTimer=setTimeout(()=>{toast.hidden=true;saveToastHideTimer=null;},3000);
 });
 window.SubviewLayout.init(saveDisplayPreferences);
 setupTagSamplingControls();setupCameraResize();setupPanelToggles();setupObjectFilterPanel();setupToolSettings();wireFeatureUI();$('importOpen').onclick=()=>$('importDialog').showModal();$('scenePicker').onclick=toggleSceneTree;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('sceneTree').hidden){e.preventDefault();closeSceneTree();$('scenePicker').focus();}});document.addEventListener('click',e=>{if(!e.target.closest('#sceneTree,#scenePicker'))closeSceneTree();});$('sceneTree').onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();closeSceneTree();$('scenePicker').focus();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const visible=[...$('sceneTree').querySelectorAll('summary,.treeLeaf')].filter(el=>el.offsetParent!==null),i=visible.indexOf(document.activeElement),next=visible[i+(e.key==='ArrowDown'?1:-1)];next?.focus();}else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const d=e.target.closest('details');if(d){d.open=e.key==='ArrowRight';if(!d.open)d.querySelector('summary').focus();}}};$('sceneSelect').onchange=()=>busy($('sceneSelect'),()=>openScene($('sceneSelect').value,{refresh:true}));$('search').oninput=buildClasses;$('showReviewed').onchange=()=>{$('reviewSummary').hidden=!$('showReviewed').checked;updateReviewed();};
 for(const area of [$('stage'),$('subviews')]){area.addEventListener('contextmenu',e=>e.preventDefault());area.addEventListener('dragstart',e=>e.preventDefault());area.addEventListener('auxclick',e=>e.preventDefault());}
 $('toggleRange').onclick=async()=>{const previous=preferencesState.show_range,show=!rangeGroup.visible;showRanges(show);try{await api('/api/preferences',{show_range:show});preferencesState.show_range=show;}catch(e){showRanges(previous);message(e.message);}};
 $('modeSwitch').onclick=async()=>{
  if(loading||modeSwitchBusy)return;
  modeSwitchBusy=true;$('modeSwitch').disabled=true;
  try{const mode=await showModePicker(false);if(mode)await applyUsageMode(mode);}
  catch(error){message('Không thể đổi chế độ: '+error.message);}
  finally{modeSwitchBusy=false;$('modeSwitch').disabled=false;}
 };
 updateModeSwitch();
 $('colorButton').onclick=()=>{$('colorMenu').style.left=Math.max(8,Math.min(innerWidth-288,$('colorButton').getBoundingClientRect().left))+'px';const show=$('colorMenu').hidden;$('colorMenu').hidden=!show;$('colorButton').setAttribute('aria-expanded',String(show));};
 $('intensityModeButton').onclick=toggleIntensityMode;
 for(const button of document.querySelectorAll('[data-color-mode]'))button.onclick=()=>setColorMode(button.dataset.colorMode);
 $('brightness').oninput=changeBrightness;$('brightness').onchange=()=>saveDisplayPreferences({brightness:preferencesState.brightness});
 $('heightThreshold').oninput=changeHeight;$('heightThreshold').onchange=()=>saveDisplayPreferences({height_threshold:preferencesState.height_threshold??0});
 document.addEventListener('click',e=>{if(!e.target.closest('#colorMenu,#colorButton')){$('colorMenu').hidden=true;$('colorButton').setAttribute('aria-expanded','false');}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('colorMenu').hidden){e.preventDefault();$('colorMenu').hidden=true;$('colorButton').setAttribute('aria-expanded','false');}});
 $('edgeExtension').onclick=toggleEdgeExtension;
 $('languageButton').onclick=()=>{const show=$('languageMenu').hidden;$('languageMenu').hidden=!show;$('languageButton').setAttribute('aria-expanded',String(show));};
 for(const button of document.querySelectorAll('[data-language]'))button.onclick=async()=>{const lang=button.dataset.language;try{await api('/api/preferences',{language:lang});preferencesState.language=lang;window.I18n.setLanguage(lang);$('languageMenu').hidden=true;$('languageButton').setAttribute('aria-expanded','false');}catch(e){message(e.message);}};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('languageMenu').hidden){e.preventDefault();$('languageMenu').hidden=true;$('languageButton').setAttribute('aria-expanded','false');}});
 document.addEventListener('click',e=>{if(!e.target.closest('#languageMenu,#languageButton')){$('languageMenu').hidden=true;$('languageButton').setAttribute('aria-expanded','false');}});
 window.addEventListener('pagehide',flushSession);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushSession();});
 $('trajectory').onclick=toggleTrajectory;$('emptyOpen').onclick=()=>$('importDialog').showModal();$('cameraSize').onclick=()=>setCameraExpanded(!$('cameraPanel').classList.contains('expanded'));$('fit').onclick=fit;$('focus').onclick=focusSelected;$('attributes').onclick=cycleAttributes;$('pointSize').oninput=updatePointSize;
 const pointSizeToggle=$('pointSizeToggle'),pointSizePanel=$('pointSizePanel');
 function setPointSizePanel(open){pointSizePanel.hidden=!open;pointSizeToggle.setAttribute('aria-expanded',String(open));if(open){const rect=pointSizeToggle.getBoundingClientRect();pointSizePanel.style.top=Math.max(56,Math.min(innerHeight-48,rect.top+rect.height/2-22))+'px';}}
 pointSizeToggle.onclick=()=>setPointSizePanel(pointSizePanel.hidden);
 document.addEventListener('click',e=>{if(!e.target.closest('#pointSizeToggle,#pointSizePanel'))setPointSizePanel(false);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pointSizePanel.hidden){e.preventDefault();setPointSizePanel(false);pointSizeToggle.focus();}});
 $('prev').onclick=()=>{pausePlay();loadFrame(frameIndex-1);};$('next').onclick=()=>{pausePlay();loadFrame(frameIndex+1);};$('play').onclick=play;$('frameNumber').onkeydown=e=>{if(e.key==='Enter'){const index=F.frameIndex(manifest?.frame_order||[],e.target.value);if(index>=0){pausePlay();loadFrame(index);}else message('Không có frame '+e.target.value+' của tool');}};
 document.addEventListener('keydown',e=>{const focused=document.activeElement;if(focused?.isContentEditable)return;if((['TEXTAREA','SELECT'].includes(focused?.tagName)||(focused?.tagName==='INPUT'&&!['checkbox','range'].includes(focused.type)))||document.querySelector('dialog[open]'))return;if(e.defaultPrevented)return;if(e.key==='Escape'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(manifest&&selected!==null){e.preventDefault();selectTrack(null,false);}return;}const annotationMode=$('instances').dataset.panelMode==='annotation';if(e.key.toLowerCase()==='h'&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.repeat){e.preventDefault();toggleInterpolation();return;}if(e.key.toLowerCase()==='h'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(e.shiftKey)reviewErrors?.toggleShown();else QAU.toggleShown();return;}if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='j'){e.preventDefault();toggleEdgeExtension();return;}if(QAU.handleShortcut(e))return;if(handleReviewShortcut(e))return;if(!annotationMode&&e.key.toLowerCase()==='g'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();toggleInterpolation();return;}if(e.key.toLowerCase()==='p'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();toggleTrajectory();}if(e.key===','){e.preventDefault();cycleAttributes();}if(e.key.toLowerCase()==='y'){e.preventDefault();focusSelected();}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pausePlay();loadFrame(frameIndex+(e.key==='ArrowLeft'?-1:1));}});window.addEventListener('blur',pausePlay);
 $('browseImport').onclick=()=>busy($('browseImport'),async()=>{const path=$('importPathInput').value||'/data';const d=await api('/api/browse',{path});const select=$('directoryList');select.innerHTML='<option value="">Chọn thư mục con...</option>';if(d.directories&&d.directories.length){d.directories.forEach(dir=>{const opt=document.createElement('option');opt.value=dir.path;opt.textContent=dir.name;select.appendChild(opt);});select.hidden=false;}else{select.hidden=true;message('Không tìm thấy thư mục con');}},'importStatus');
 $('importData').onclick=()=>busy($('importData'),async()=>{const selectedPath=$('directoryList').value||$('importPathInput').value;if(!selectedPath){message('Vui lòng chọn thư mục hoặc nhập đường dẫn');return;}$('importStatus').textContent='Quét danh sách cảnh…';const imported=await api('/api/import',{path:selectedPath,read_only:referenceMode});await refreshScenes(true,imported[0]?.id,{onReady:()=>{$('importDialog').close();$('importStatus').textContent='';}});},'importStatus');
}
(window.BrycenAuth?window.BrycenAuth.ensure().catch(()=>{}):Promise.resolve()).then(()=>{(async()=>{wireUI();try{init3D();initReviewComments();setupCameras();const [o,p,saved]=await Promise.all([api('/api/ontology'),api('/api/preferences'),api('/api/session')]);ontology=o;preferencesState=p;rebuildRangeRings();window.SubviewLayout.apply(p);QAU.configure(p);startupSession=saved;window.I18n.setLanguage(p.language);showRanges(p.show_range);updateColorControls();loadFeaturePreferences();nav();await chooseStartupMode();await refreshScenes(false,saved.scene_id);}catch(e){const probe=document.createElement('canvas'),webglAvailable=!!probe.getContext('webgl2');message(webglAvailable?'Không thể khởi tạo ứng dụng: '+e.message:'Không mở được môi trường 3D: '+e.message+'\nCần Chrome/Edge hỗ trợ WebGL 2.');}})();});
 setupRangeSettings();
