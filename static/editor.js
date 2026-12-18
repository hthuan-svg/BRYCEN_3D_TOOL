'use strict';
/* Annotation editor v2 — nạp SAU app.js (dùng chung biến toàn cục của app.js).
   Tạo/sửa/xóa box, thuộc tính, đổi class cả track, xóa theo khoảng frame,
   kéo cạnh box trong 3 view phụ, phím G = trục kéo XYZ, undo/redo, tự lưu. */
/* AUTO_YAW_PROCESSOR_BEGIN */
const annotationAutoYawLidarProcessor = (() => {
 const radians = Math.PI / 180;
 const cellSize = 0.85;
 const cellKey = (x, y) => x * 4096 + y;
 const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

 function estimateGround(positions, maxRange = 40) {
  const heights = [];
  const maxRangeSquared = maxRange * maxRange;
  const step = Math.max(3, Math.ceil(positions.length / 300000) * 3);
  for (let i=0; i+2<positions.length; i+=step) {
   const x=positions[i], y=positions[i+1], z=positions[i+2], range=x*x+y*y;
   if (Number.isFinite(range) && range>=4 && range<=maxRangeSquared && Number.isFinite(z)) heights.push(z);
  }
  if (heights.length<90) throw new Error('Quá ít điểm LiDAR để ước lượng mặt đường.');
  heights.sort((a,b)=>a-b);
  return heights[Math.floor((heights.length-1)*0.02)];
 }

 function sampleCloud(positions, ground, maxRange = 40) {
  const voxels = new Map(), step = Math.ceil(positions.length/450000)*3;
  const maxRangeSquared = maxRange * maxRange;
  for (let i=0; i+2<positions.length; i+=step) {
   const x=positions[i], y=positions[i+1], z=positions[i+2]-ground, range=x*x+y*y;
   if (!Number.isFinite(range) || !Number.isFinite(z) || range<16 || range>maxRangeSquared || z<0.4 || z>5) continue;
   const key=cellKey(Math.floor(x/0.6),Math.floor(y/0.6))*16+Math.floor(z/0.65);
   if (!voxels.has(key)) voxels.set(key,{x,y,z});
  }
  const points=[...voxels.values()], cells=new Map();
  for (const point of points) {
   const key=cellKey(Math.floor(point.x/cellSize),Math.floor(point.y/cellSize));
   if (!cells.has(key)) cells.set(key,[]);
   cells.get(key).push(point);
  }
  const count=Math.min(points.length,1400);
  return {points:Array.from({length:count},(_,index)=>points[Math.floor(index*points.length/count)]),cells};
 }

 function match(source,target,pose,radius) {
  const result=[], cos=Math.cos(pose.angle), sin=Math.sin(pose.angle);
  for (const point of source.points) {
   const x=point.x*cos-point.y*sin+pose.x, y=point.x*sin+point.y*cos+pose.y;
   let nearest, distance=radius*radius;
   for (let cx=Math.floor((x-radius)/cellSize); cx<=Math.floor((x+radius)/cellSize); cx++) {
    for (let cy=Math.floor((y-radius)/cellSize); cy<=Math.floor((y+radius)/cellSize); cy++) {
     const points=target.cells.get(cellKey(cx,cy));
     if (!points) continue;
     for (const other of points) {
      const dz=other.z-point.z;
      if (Math.abs(dz)>0.75) continue;
      const score=(x-other.x)**2+(y-other.y)**2+dz*dz*0.35;
      if (score>=distance) continue;
      nearest=other;
      distance=score;
     }
    }
   }
   if (nearest) result.push({point,nearest,distance});
  }
  return result;
 }

 function fit(pairs) {
  const count=pairs.length;
  let sx=0, sy=0, tx=0, ty=0;
  for (const {point,nearest} of pairs) {
   sx+=point.x; sy+=point.y; tx+=nearest.x; ty+=nearest.y;
  }
  sx/=count; sy/=count; tx/=count; ty/=count;
  let dot=0, cross=0, xx=0, yy=0, xy=0;
  for (const {point,nearest} of pairs) {
   const x=point.x-sx, y=point.y-sy;
   dot+=x*(nearest.x-tx)+y*(nearest.y-ty);
   cross+=x*(nearest.y-ty)-y*(nearest.x-tx);
   xx+=x*x; yy+=y*y; xy+=x*y;
  }
  const angle=Math.atan2(cross,dot), cos=Math.cos(angle), sin=Math.sin(angle);
  const spread=(xx+yy-Math.hypot(xx-yy,2*xy))/(2*count);
  return {angle,x:tx-cos*sx+sin*sy,y:ty-sin*sx-cos*sy,spread};
 }

 function refine(source,target,start,radius,iterations) {
  let pose=start;
  for (let i=0; i<iterations; i++) {
   const pairs=match(source,target,pose,radius);
   if (pairs.length<45) break;
   pairs.sort((a,b)=>a.distance-b.distance);
   const fitted=fit(pairs.slice(0,Math.max(45,Math.floor(pairs.length*0.8))));
   const settled=Math.hypot(pose.x-fitted.x,pose.y-fitted.y)<0.015
    && Math.abs(wrap(pose.angle-fitted.angle))<0.0005;
   pose=fitted;
   if (settled) break;
  }
  const pairs=match(source,target,pose,radius), overlap=pairs.length/source.points.length;
  const rms=Math.sqrt(pairs.reduce((sum,pair)=>sum+pair.distance,0)/pairs.length);
  return {...pose,overlap,rms,count:pairs.length,score:overlap*(1-rms/radius)};
 }

 function invert(pose) {
  const cos=Math.cos(pose.angle), sin=Math.sin(pose.angle);
  return {angle:-pose.angle,x:-cos*pose.x-sin*pose.y,y:sin*pose.x-cos*pose.y};
 }

 function estimateRotation(source,target,prior) {
  if (Math.min(source.points.length,target.points.length)<90)
   throw new Error('Quá ít điểm LiDAR phía trên mặt đường.');
  const starts=[{x:0,y:0,angle:0},{x:-1.5,y:0,angle:0},{x:1.5,y:0,angle:0},
   {x:0,y:0,angle:10*radians},{x:0,y:0,angle:-10*radians}];
  if (prior) starts.unshift(prior);
  const candidates=starts.map(start=>refine(source,target,start,1.5,10))
   .filter(result=>Number.isFinite(result.score)).sort((a,b)=>b.score-a.score);
  const forward=candidates.slice(0,2).map(candidate=>refine(source,target,candidate,0.8,14))
   .sort((a,b)=>b.score-a.score);
  const best=forward[0];
  const usable=result=>result?.count>=75 && result.overlap>=0.35 && result.rms<=0.55 && result.spread>=2;
  if (!usable(best)) throw new Error('Hai frame có quá ít cấu trúc LiDAR trùng nhau.');
  const alternative=forward[1];
  if (usable(alternative) && alternative.score>0.93*best.score
   && Math.abs(wrap(alternative.angle-best.angle))>1.5*radians)
   throw new Error('Có nhiều góc căn LiDAR gần tương đương.');
  const reverse=refine(target,source,invert(best),0.8,14), reversed=invert(reverse);
  if (!usable(reverse) || Math.abs(wrap(reversed.angle-best.angle))>1.5*radians
   || Math.hypot(reversed.x-best.x,reversed.y-best.y)>0.8
   || Math.abs(best.angle)>25*radians || Math.hypot(best.x,best.y)>8)
   throw new Error('Góc căn LiDAR giữa hai frame chưa ổn định.');
  return {...best,angle:best.angle+wrap(reversed.angle-best.angle)/2,
   x:(best.x+reversed.x)/2,y:(best.y+reversed.y)/2};
 }

 return {estimateGround,sampleCloud,estimateRotation};
})();
/* AUTO_YAW_PROCESSOR_END */
/* ONE_SIDE_GEOMETRY_BEGIN */
function annotationOneSideGeometry(geometry, operations) {
 const [rx,ry,rz] = geometry.rotation;
 const cx=Math.cos(rx), sx=Math.sin(rx), cy=Math.cos(ry), sy=Math.sin(ry), cz=Math.cos(rz), sz=Math.sin(rz);
 const basis=[
  [cy*cz, -cy*sz, sy],
  [cx*sz+sx*sy*cz, cx*cz-sx*sy*sz, -sx*cy],
  [sx*sz-cx*sy*cz, sx*cz+cx*sy*sz, cx*cy],
 ];
 const center=geometry.center.slice(), size=geometry.size.slice();
 const axes={L:0,W:1,H:2};
 for (const operation of operations) {
  const index=axes[operation.field], value=Number(operation.value), sign=Number(operation.sign);
  if (index===undefined || !Number.isFinite(value) || value<0.01 || ![-1,1].includes(sign))
   throw new Error('Dữ liệu đổi một phía không hợp lệ.');
  const delta=value-size[index];
  if (Math.abs(delta)<1e-9) continue;
  for (let axis=0; axis<3; axis++) center[axis]+=basis[axis][index]*sign*delta/2;
  size[index]=value;
 }
 return {...geometry,center:center.map(value=>Math.round(value*1e6)/1e6),size};
}
/* ONE_SIDE_GEOMETRY_END */
/* TRACK_GEOMETRY_SYNC_BEGIN */
function annotationApplyTrackGeometryFrame(object, track, frame) {
 const sample=track?.samples?.find(item=>item.frame===frame);
 if (!object || !sample || ![sample.center,sample.size,sample.rotation].every(
  value=>Array.isArray(value)&&value.length===3,
 )) return false;
 object.center=sample.center.slice();
 object.size=sample.size.slice();
 object.rotation=sample.rotation.slice();
 object._dirty=false;
 return true;
}
/* TRACK_GEOMETRY_SYNC_END */
/* ANNOTATION_SAVE_BATCH_BEGIN */
function annotationSaveChunks(entries, maxBytes = 12 * 1024 * 1024) {
 const encoder=new TextEncoder(), chunks=[];
 let chunk=[], bytes=0;
 for (const entry of entries) {
  const change={frame:entry.frame,instances:entry.instances};
  const changeBytes=encoder.encode(JSON.stringify(change)).byteLength;
  if (chunk.length && bytes+1+changeBytes>maxBytes) {
   chunks.push(chunk);
   chunk=[];
   bytes=0;
  }
  bytes+=(chunk.length?1:0)+changeBytes;
  chunk.push(entry);
 }
 if (chunk.length) chunks.push(chunk);
 return chunks;
}
/* ANNOTATION_SAVE_BATCH_END */
(() => {
 const classLocked = value => globalThis.AnnotationClassLocks?.locked(value) === true;
 function geometryBlocked(value = activeObject() || trackOf(selected)) {
  if (!classLocked(value)) return false;
  status(globalThis.AnnotationClassLocks.warning, true); return true;
 }
 const FALLBACK_SIZE = {car:[4.5,1.9,1.6], truck:[8,2.5,3.2], bus:[11,2.5,3.2], pedestrian:[.7,.7,1.75], motorcyclist:[1.9,.8,1.7], cyclist:[1.9,.8,1.7], trailer:[8,2.5,3]};
 const AX_SCREEN = {subTop:{0:'v', 1:'h'}, subSide:{0:'h', 2:'v'}, subRear:{1:'h', 2:'v'}}; // trục nào chạy ngang/dọc trong từng view phụ
 const AXIS_COLORS = ['#ff3b3b', '#35d450', '#3b82ff'];
 const XYZ = ['x', 'y', 'z'];
 let editing = false, armed = false, dirty = false, version = 0, saveTimer = null, saving = Promise.resolve(), objectClipboard = null, pastePointer = null;
 let listStatusTimer = null;
 const pendingFrameEdits = new Map(), pendingKeyWrites = new Map(), autosaveStorageKey = 'annotation-autosave-minutes';
 let autosaveMinutes = Number(localStorage.getItem(autosaveStorageKey) || 5);
 if (![0, 5, 10].includes(autosaveMinutes)) autosaveMinutes = 5;
 let drawPoints = [], drawPointer = null, pendingFootprint = null, drawPreview = null;
 let gizmoOn = false, gizmoLocal = true, gizmoGroup = null, drag = null, ui = null;
 let keyFrameWrites = Promise.resolve(true);
 const undo = [], redo = [], historyLog = [], fixedUndoSnapshots = new WeakMap(), trackTransformUndoSnapshots = new WeakMap(), batchTrackingUndoSnapshots = new WeakMap(), frameUndoSnapshots = new WeakMap(), annotationHistory = new WeakMap();
 let historySequence = 0;
 let historyPreview = null, historyCommitBusy = false;
 const transformEditBaselines = new Map();
 let fixedHistoryBusy = false;
 let rotationLockSceneId = null, rotationLockPendingSceneId = null, pitchRollLocked = false, rotationLockBusy = false, rotationLockRequest = 0;

 const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); Object.assign(n, props); n.append(...kids); return n; };
 const rawEl = (tag, props = {}, ...kids) => { const n=el(tag,props,...kids); n.setAttribute('data-no-i18n',''); return n; };
 const confirm = text => { const native=[];const walk=value=>{if(!value||typeof value!=='object')return;if(typeof value.name==='string')native.push(value.name);if(typeof value.alias==='string')native.push(value.alias);for(const v of Object.values(value))if(v&&typeof v==='object')walk(v);};walk(ontology);return window.confirm(window.I18n?.translateProtected(text,native)||text); };
 const btn = (text, fn, title = '') => { const b = el('button', {textContent:text, title, onclick:fn}); b.style.cssText = 'background:#2b3242;color:#e6e9f0;border:1px solid #444c5e;border-radius:5px;padding:4px 6px;cursor:pointer;font:inherit;'; return b; };
 async function runWithButton(button, action) {
  if (button.dataset.running === 'true') return;
  const wasDisabled=button.disabled;
  button.dataset.running='true';
  button.classList.add('is-running');
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  try { return await action(); }
  finally {
   button.dataset.running='false';
   button.classList.remove('is-running');
   button.disabled=wasDisabled;
   button.removeAttribute('aria-busy');
  }
 }
 const iconButton = (name, text, fn, title = '') => { const b = btn('', fn, title), svg = el('svg', {className:'ic'}), use = el('use'), label = el('span', {textContent:text}); use.setAttribute('href', '#i-' + name); svg.append(use); label.className = 'lbl'; b.className = 'editorIconButton'; b.append(svg, label); return b; };
 const inputCss = 'width:100%;background:#1c212c;color:#e6e9f0;border:1px solid #444c5e;border-radius:4px;padding:2px 4px;box-sizing:border-box;';
 const sig = o => JSON.stringify([o.class, o.center, o.size, o.rotation, o.classValues]);
 const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;
 const normalizeAngle = radians => ((radians + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
 const status = (text, bad = false) => { if (ui) { ui.status.textContent = text; ui.status.style.color = bad ? '#ff7b7b' : '#8fd18f'; ui.listStatus.textContent = text; ui.listStatus.style.color = bad ? '#ff9da5' : '#9fd8b9'; ui.listStatus.hidden = false; clearTimeout(listStatusTimer); listStatusTimer = setTimeout(() => { ui.listStatus.textContent = ''; ui.listStatus.hidden = true; listStatusTimer = null; }, 3000); } };
 const classByName = name => allClasses().find(c => c.name === name);
 const ontoClass = name => (ontology?.classes || []).find(c => c.name === name);
 const toolNo = f => manifest.frame_order.indexOf(f) + 1;
 const trackOf = id => manifest.tracks.find(t => t.id === id);
 const attributeSignature = value => JSON.stringify(value, (key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]])) : item);
 function rebuildAttributeChanges(track) {
  const samples = track.attribute_samples || [], sampledFrames = new Set(samples.map(item => item.frame));
  const complete = !Array.isArray(track.frames) || track.frames.every(frame => sampledFrames.has(frame));
  const changes = new Set(complete ? [] : (track.attribute_changes || []).filter(frame => !track.frames || track.frames.includes(frame)));
  let previous = null;
  for (const item of samples) {
   const signature = attributeSignature(item.attributes);
   if (previous !== null && signature !== previous) changes.add(item.frame);
   previous = signature;
  }
  track.attribute_changes = [...changes].sort((a, b) => a - b);
 }
 function recordAttributeSample(track, o, frame) {
  const values = o.classValues ?? o.raw?.classValues;
  const attributes = Array.isArray(values)
   ? Object.fromEntries(values.filter(v => v && v.name && 'value' in v).map(v => [String(v.name), v.value]))
   : o.attributes || {};
  const samples = track.attribute_samples ||= [];
  const sample = {frame, attributes:structuredClone(attributes)};
  const existing = samples.findIndex(item => item.frame === frame);
  if (existing >= 0) samples[existing] = sample; else samples.push(sample);
  samples.sort((a, b) => a.frame - b.frame);
  rebuildAttributeChanges(track);
  let previous = null;
  for (const item of samples) {
   if (item.frame === frame) {
    if (previous) {
     const before = previous.attributes, changed = [...new Set([...Object.keys(before), ...Object.keys(item.attributes)])]
      .filter(name => !(name in before) || !(name in item.attributes) || attributeSignature(before[name]) !== attributeSignature(item.attributes[name]));
     if (changed.length) {
      o.changed_attributes = changed;
      o.removed_attributes = Object.fromEntries(changed.filter(name => !(name in item.attributes)).map(name => [name, before[name]]));
     } else { delete o.changed_attributes; delete o.removed_attributes; }
    }
   }
   previous = {attributes:item.attributes};
  }
 }

 // ---------- kích thước mặc định lấy từ ontology ----------
 function sizeFor(name) {
  const t = ontoClass(name)?.toolOptions || {};
  if (t.standardLength > 0 && t.standardWidth > 0 && t.standardHeight > 0) return [t.standardLength, t.standardWidth, t.standardHeight];
  const mid = (a, b) => (a > 0 && b > 0 ? (a + b) / 2 : null);
  const l = mid(t.constraintsLengthMin, t.constraintsLengthMax), w = mid(t.constraintsWidthMin, t.constraintsWidthMax), h = mid(t.constraintsHeightMin, t.constraintsHeightMax);
  if (l && w && h) return [l, w, h];
  return FALLBACK_SIZE[String(name).toLowerCase().split(/[^a-z]/)[0]] || [4, 2, 1.6];
 }

 // ---------- đồng bộ dữ liệu với app.js ----------
 function nextLabel() {
  const nums = [...manifest.tracks.map(t => t.label), ...current.objects.map(o => o.label)].filter(v => /^\d+$/.test(v)).map(Number);
  return String(Math.max(0, ...nums) + 1);
 }
 function ensureTrackFrame(o, frame) {
  let t = trackOf(o.id);
  if (!t) { t = {id:o.id, label:o.label, class:o.class, color:o.color, frames:[], centers:[], samples:[], attribute_samples:[], attribute_changes:[]}; manifest.tracks.push(t); }
  if (!t.frames.includes(frame)) { t.frames.push(frame); t.frames.sort((a, b) => a - b); }
  const put = (arr, v) => { const i = arr.findIndex(x => x.frame === frame); if (i >= 0) arr[i] = v; else { arr.push(v); arr.sort((a, b) => a.frame - b.frame); } };
  put(t.centers, {frame, center:o.center.slice()});
  put(t.samples, {frame, center:o.center.slice(), size:o.size.slice(), rotation:o.rotation.slice()});
  recordAttributeSample(t, o, frame);
 }
 function syncTracks() {
  const f = current.frame, here = new Set(current.objects.map(o => o.id));
  for (const o of current.objects) ensureTrackFrame(o, f);
  for (let i = manifest.tracks.length - 1; i >= 0; i--) {
   const t = manifest.tracks[i];
   if (here.has(t.id) || !t.frames.includes(f)) continue;
   t.frames = t.frames.filter(x => x !== f); t.centers = t.centers.filter(x => x.frame !== f); t.samples = t.samples.filter(x => x.frame !== f); t.attribute_samples = (t.attribute_samples || []).filter(x => x.frame !== f);
   rebuildAttributeChanges(t);
   if (!t.frames.length) manifest.tracks.splice(i, 1);
  }
  interpolationManifest = null;
  warningFrameCache.delete(f);
  timelineWarningIndex.set(f, {frame:f, pcd_url:current.pcd_url, objects:current.objects.map(o => ({id:o.id, label:o.label, class:o.class, center:o.center, size:o.size, rotation:o.rotation}))});
 }
 function refresh() {
  computeFrameWarnings(); updateTimeline(); drawBoxes(); updateSelectionPoints(); updateSubviews(); updateInfo(); buildClasses(); updatePanel();
 }
 function changed() { version++; dirty = true; syncTracks(); refresh(); scheduleSave(); }
 // [PHASE:P6] Persist per-ID frame Key and edit markers without changing exported annotations.
 function writeAnnotationKeys(body) {
  const request = keyFrameWrites.then(() => api('/api/annotation-keys', body, {keepalive:true}));
  keyFrameWrites = request.then(() => true, () => false);
  return request;
 }
 function persistKeyFrame(id, frame, key, {force = false, refreshList = true} = {}) {
  const keyId = annotationKeyId(id, frame), previous = annotationKeyFrames.get(keyId);
  if (!force && previous === key) return keyFrameWrites;
  const sceneId = manifest.id;
  annotationKeyFrames.set(keyId, key);
  if (refreshList) { buildClasses(); updateTimeline(); }
  return writeAnnotationKeys({scene_id:sceneId, track_id:id, frame, key}).catch(error => {
   if (manifest?.id === sceneId && annotationKeyFrames.get(keyId) === key) {
    if (previous === undefined) annotationKeyFrames.delete(keyId);
    else annotationKeyFrames.set(keyId, previous);
    if (refreshList) { buildClasses(); updateTimeline(); }
   }
   status(`Không lưu được Key ID ${trackOf(id)?.label || id}, frame ${frame}: ${error.message}`, true);
   return false;
  });
 }
 async function persistKeyFrames(id, frames, key) {
  const result = await writeAnnotationKeys({scene_id:manifest.id, track_id:id, frames, key});
  for (const frame of frames) annotationKeyFrames.set(annotationKeyId(id, frame), key);
  return result;
 }
 async function toggleTrackKeyFrames(id) {
  const track = trackOf(id);
  if (!track?.frames.length) { status('ID này không có frame để đổi Key', true); return; }
  const frames = [...track.frames];
  const enable = !frames.every(frame => annotationKeyValue(id,frame));
  const before = snap();
  try {
   await persistKeyFrames(id,frames,enable);
   buildClasses(); updateTimeline();
   recordHistoryEvent(`${enable?'Đặt Key':'Bỏ Key'} toàn bộ ID ${track.label || id}`, {
    before, after:snap(), frame:current?.frame, selectedId:id, counts:{add:0,edit:0,delete:0},
   });
   status(`${enable?'Đã bật':'Đã tắt'} Key cho toàn bộ ID ${track.label || id} (${frames.length} frame)`);
  } catch (error) {
   buildClasses(); updateTimeline();
   status(`Không cập nhật được Key toàn bộ ID ${track.label || id}: ${error.message}`, true);
  }
 }
 function mutate(fn, coalesceSnapshot = null) {
  cacheCurrentEdit();
  const sceneId = manifest.id, frame = current.frame;
  const beforeObjects = structuredClone(current.objects), before = new Map(current.objects.map(o => [o.id, sig(o)]));
  const beforePending = pendingFrameEdits.get(frameEditKey(sceneId, frame));
  const beforeTracks = structuredClone(manifest.tracks);
  const beforeKeyStates = new Map(captureFrameKeyStates(frame, beforeObjects.map(object => object.id))
   .map(item => [item.track_id, item.key]));
  const beforePendingKeys = new Map(beforeObjects.map(object => {
   const key = annotationKeyId(object.id, frame), entry = pendingKeyWrites.get(key);
   return [object.id, entry ? structuredClone(entry) : null];
  }));
  const selectedBefore = typeof selected==='undefined'?null:selected; fn();
  const blocked = globalThis.AnnotationClassLocks?.checkChange(beforeObjects, current.objects);
  if (blocked) { current.objects = beforeObjects; selected = selectedBefore; status(blocked, true); refresh(); return false; }
  const historySnapshot = coalesceSnapshot || pushUndo(beforeObjects);
  const frameHistory = frameUndoSnapshots.get(historySnapshot);
  if (frameHistory && !coalesceSnapshot) {
   frameHistory.staged = true;
   frameHistory.beforePending = beforePending ? structuredClone(beforePending) : null;
   frameHistory.beforeTracks = beforeTracks;
   frameHistory.beforePendingKeys = [...new Set([...beforePendingKeys.keys(), ...current.objects.map(object => object.id)])]
    .map(id => ({track_id:id, frame, entry:beforePendingKeys.get(id) || null}));
   frameHistory.beforeKeys = [...new Set([...beforeKeyStates.keys(), ...current.objects.map(object => object.id)])]
    .map(track_id => ({track_id, frame, key:beforeKeyStates.get(track_id) === true}));
  }
  const after = new Map(current.objects.map(o => [o.id, sig(o)]));
  completeUndo(historySnapshot);
  for (const o of current.objects) if (before.has(o.id) && before.get(o.id) !== after.get(o.id)) {
   pendingKeyWriteState(annotationKeyId(o.id, frame), sceneId, o.id, frame, true, annotationKeyValue(o.id, frame));
  }
  for (const id of before.keys()) if (!after.has(id)) {
   pendingKeyWriteState(annotationKeyId(id, frame), sceneId, id, frame, false, annotationKeyValue(id, frame));
  }
  changed();
  if (frameHistory) frameHistory.afterTracks = structuredClone(manifest.tracks);
  return historySnapshot;
 }
 async function applyFixedHistory(isUndo, from, to, snapshot, change) {
  if (fixedHistoryBusy) return;
  fixedHistoryBusy = true; updatePanel();
  const sceneId = manifest.id;
  try {
   if (hasUnsavedEdits()) {
    await flush();
    if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa thực hiện Undo/Redo.');
   }
   if (manifest?.id !== sceneId) return;
   const center = (isUndo ? change.beforeCenter : change.afterCenter).slice();
   const size = (isUndo ? change.beforeSize : change.afterSize).slice();
   const result = await api('/api/track', {
    scene_id:sceneId, track_id:change.id, action:'fixed_transform',
     frame:change.frame, center, size, force:true, frames:change.frames,
   });
   if (manifest?.id !== sceneId) return;
   carryHistoryEntry(to, snap(), snapshot); fixedUndoSnapshots.set(to[to.length - 1], change);
   from.pop();
   if (current.frame === change.frame) {
    current.objects = result.objects;
    for (const object of current.objects) object._dirty = false;
   }
   applyTrackResult(change.id, result);
   let keyError = null;
   try {
    const keyFramesToWrite=result.frames.filter(frame=>annotationKeyValue(change.id,frame)!==true);
    if(keyFramesToWrite.length)await persistKeyFrames(change.id,keyFramesToWrite,true);
   }
   catch (error) { keyError = error; }
   if (current.frame === change.frame) refresh();
   else await reloadFrame();
   if (keyError) status(`Undo/Redo đã cập nhật Fixed nhưng không lưu được Key: ${keyError.message}`, true);
   else status(isUndo ? 'Đã hoàn tác Fixed cho toàn bộ track ✓' : 'Đã làm lại Fixed cho toàn bộ track ✓');
  } catch (error) {
   status(`Undo/Redo Fixed thất bại: ${error.message}`, true);
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 async function applyBatchTrackingHistory(isUndo, from, to, snapshot, change) {
  if (fixedHistoryBusy) return;
  fixedHistoryBusy = true; updatePanel();
  const sceneId = change.sceneId;
  try {
   if (change.staged) {
    if (manifest?.id !== sceneId) throw new Error('Cảnh đã thay đổi; chưa thực hiện Undo/Redo.');
    const frameDrafts = isUndo ? change.beforeDraft : change.afterDraft;
    const pendingDrafts = isUndo ? change.beforePending : change.afterPending;
    const keyDrafts = isUndo ? change.beforePendingKeys : change.afterPendingKeys;
    if (change.beforeTracks && change.afterTracks)
     manifest.tracks = structuredClone(isUndo ? change.beforeTracks : change.afterTracks);
    if ('beforeSelected' in change) {
     const nextSelected=isUndo?change.beforeSelected:change.afterSelected;
     selected=nextSelected&&manifest.tracks.some(item=>item.id===nextSelected)?nextSelected:null;
    } else if (selected&&!manifest.tracks.some(item=>item.id===selected)) selected=null;
    for (const item of frameDrafts) {
     const key = frameEditKey(sceneId,item.frame);
     const pending = pendingDrafts.find(entry => entry.frame === item.frame)?.entry;
     if (pending) pendingFrameEdits.set(key,structuredClone(pending));
     else pendingFrameEdits.delete(key);
     if (current?.frame === item.frame) current.objects = structuredClone(item.objects);
    }
    const track = change.trackId ? trackOf(change.trackId) : null;
    if (track && change.beforeAttributeSamples && change.afterAttributeSamples) {
     track.attribute_samples = structuredClone(
      isUndo ? change.beforeAttributeSamples : change.afterAttributeSamples,
     );
     rebuildAttributeChanges(track);
    }
    for (const item of keyDrafts) {
     const trackId = item.track_id || change.trackId;
     const key = annotationKeyId(trackId,item.frame);
     if (item.entry) pendingKeyWrites.set(key,structuredClone(item.entry));
     else pendingKeyWrites.delete(key);
     const keyStates = isUndo ? change.beforeKeys : change.afterKeys;
     const state = keyStates.find(value =>
      value.frame === item.frame && (value.track_id || change.trackId) === trackId,
     );
     if (state) annotationKeyFrames.set(key,state.key);
    }
    const currentSnapshot = snap();
    carryHistoryEntry(to,currentSnapshot,snapshot);
    batchTrackingUndoSnapshots.set(currentSnapshot,change);
    from.pop();
    if (frameDrafts.some(item => item.frame === current?.frame)) {
     dirty = false; computeFrameWarnings(); refresh();
    }
    updateTimeline({indices:track
     ? (track.frames || []).map(frame => manifest.frame_order.indexOf(frame))
     : frameDrafts.map(item => manifest.frame_order.indexOf(item.frame))});
    updateInfo(); updatePanel();
    if (hasUnsavedEdits() && autosaveMinutes > 0) scheduleSave();
    status(isUndo ? `Đã hoàn tác ${change.historyLabel} ✓` : `Đã làm lại ${change.historyLabel} ✓`);
    return;
   }
   if (hasUnsavedEdits()) {
    await flush();
    if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa thực hiện Undo/Redo.');
   }
   if (manifest?.id !== sceneId) throw new Error('Cảnh đã thay đổi; chưa thực hiện Undo/Redo.');
   const frames = isUndo ? change.before : change.after;
   const keyStates = isUndo ? change.beforeKeys : change.afterKeys;
   const trackValuesOnly = change.trackAction === 'values';
   const payload = {
    scene_id:sceneId, changes:trackValuesOnly ? [] : frames,
    key_states:change.beforeKeyDocument || change.afterKeyDocument ? [] : keyStates,
    history_action:isUndo ? 'undo' : 'redo',
    include_tracks:false,
   };
   if (trackValuesOnly) payload.track_value_updates = frames.map(item => ({
    frame:item.frame, track_id:change.trackId,
    class_values:item.instances[0]?.classValues ?? [],
   }));
   if (change.beforeKeyDocument || change.afterKeyDocument)
    payload.key_document = isUndo ? change.beforeKeyDocument : change.afterKeyDocument;
   if (change.beforeFixedTracks || change.afterFixedTracks)
    payload.fixed_tracks = isUndo ? change.beforeFixedTracks : change.afterFixedTracks;
   if (change.beforeFixedRanges || change.afterFixedRanges)
    payload.fixed_ranges = isUndo ? change.beforeFixedRanges : change.afterFixedRanges;
   const result = await api('/api/annotation/batch', payload);
   if (manifest?.id !== sceneId) return;
   carryHistoryEntry(to, snap(), snapshot);
   batchTrackingUndoSnapshots.set(to[to.length - 1],change);
   from.pop();
   applyTrackBatchResult(result);
   if (payload.key_document) {
    annotationKeyFrames.clear();
    for (const [trackId,framesForTrack] of Object.entries(payload.key_document.keys))
     for (const [frame,key] of Object.entries(framesForTrack)) annotationKeyFrames.set(annotationKeyId(trackId,Number(frame)),key);
   } else {
    for (const item of keyStates) annotationKeyFrames.set(annotationKeyId(item.track_id,item.frame),item.key);
   }
   if (payload.fixed_tracks) {
    annotationFixedTracks.clear();
    for (const trackId of payload.fixed_tracks) annotationFixedTracks.add(trackId);
   }
   if (payload.fixed_ranges) {
    annotationFixedRanges.clear();
    for (const [trackId,ranges] of Object.entries(payload.fixed_ranges)) annotationFixedRanges.set(trackId,ranges);
   }
   if (selected && !manifest.tracks.some(track => track.id === selected)) selected = null;
   const nextSelected = isUndo ? change.beforeSelected : change.afterSelected;
   if (nextSelected && manifest.tracks.some(track => track.id === nextSelected)) selected = nextSelected;
   interpolationManifest = null;
   const currentAfter = result.frames.find(item => item.frame === current?.frame);
   if (currentAfter) {
    if (change.trackAction === 'values') {
     applySavedTrackValues(currentAfter);
     computeFrameWarnings();
    }
    else applySavedFrameObjects(currentAfter);
   }
   if (change.trackAction === 'values') {
    const track = trackOf(change.trackId);
    updateTimeline({indices:(track?.frames || []).map(frame => manifest.frame_order.indexOf(frame))});
    updateInfo(); updatePanel();
   } else {
    buildClasses(); updateTimeline();
    scheduleTimelineWarningScan();
   }
   const label = change.historyLabel || 'Tracking hàng loạt';
   status(isUndo ? `Đã hoàn tác ${label} ✓` : `Đã làm lại ${label} ✓`);
  } catch (error) {
   status(`Undo/Redo Tracking thất bại: ${error.message}`,true);
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 function captureFrameKeyStates(frame, objectIds = []) {
 const ids = new Set([
  ...manifest.tracks.map(track => track.id),
  ...objectIds,
  ...[...annotationKeyFrames.keys()]
   .filter(key => key.endsWith(`|${frame}`))
   .map(key => key.slice(0, -String(frame).length - 1)),
 ]);
 return [...ids].map(track_id => ({
  track_id, frame, key:annotationKeyValue(track_id, frame),
 }));
 }
 async function applyFrameHistory(isUndo, from, to, snapshot, change) {
 if (fixedHistoryBusy) return;
 fixedHistoryBusy = true; updatePanel();
 try {
  if (manifest?.id !== change.sceneId) throw new Error('Cảnh đã thay đổi; chưa thực hiện Undo/Redo.');
  if (!change.staged) {
   const pendingKey = frameEditKey(change.sceneId, change.frame);
   const pendingEdit = pendingFrameEdits.get(pendingKey);
   const currentFrame = current?.frame === change.frame;
   const historyVersion = version;
   const currentObjects = currentFrame
    ? structuredClone(current.objects)
    : pendingEdit
     ? structuredClone(pendingEdit.objects)
     : structuredClone((await api('/api/frame?id=' + encodeURIComponent(change.sceneId) + '&frame=' + change.frame)).objects || []);
   const currentKeys = captureFrameKeyStates(change.frame,[...currentObjects,...snapshot].map(object=>object.id));
   const desiredById = new Map(change.keys.map(item=>[item.track_id,item.key]));
   const ids = new Set([...currentKeys.map(item=>item.track_id),...change.keys.map(item=>item.track_id),...snapshot.map(object=>object.id)]);
   const keyStates = [...ids].map(track_id=>({
    track_id,frame:change.frame,key:desiredById.get(track_id)===true,
   }));
   const result = await api('/api/annotation/batch',{
    scene_id:change.sceneId,changes:[{frame:change.frame,instances:annotationItems(snapshot)}],
    key_states:keyStates,history_action:isUndo?'undo':'redo',include_tracks:false,
   });
   if (manifest?.id!==change.sceneId) return;
   if (pendingFrameEdits.get(pendingKey)===pendingEdit) pendingFrameEdits.delete(pendingKey);
   const currentSnapshot=structuredClone(currentObjects);
   carryHistoryEntry(to,currentSnapshot,snapshot);
   frameUndoSnapshots.set(currentSnapshot,{sceneId:change.sceneId,frame:change.frame,keys:currentKeys});
   from.pop();applyTrackBatchResult(result);
   for (const item of keyStates) annotationKeyFrames.set(annotationKeyId(item.track_id,item.frame),item.key);
   interpolationManifest=null;timelineWarningIndex.clear();timelineWarningIndexReady=false;warningFrameCache.clear();
   if (currentFrame) {
    if (version===historyVersion) {
     current.objects=result.frames[0].objects;
     for (const object of current.objects) object._dirty=false;
     dirty=false;
    }
    if (selected&&!current.objects.some(object=>object.id===selected))selected=null;
    refresh();
   } else {buildClasses();updateTimeline();updatePanel();scheduleTimelineWarningScan();}
   if (hasUnsavedEdits()&&autosaveMinutes>0)scheduleSave();
   status(isUndo?'Đã hoàn tác thao tác Annotation ✓':'Đã làm lại thao tác Annotation ✓');
   return;
  }
  const pendingKey = frameEditKey(change.sceneId, change.frame);
  if (current?.frame === change.frame && dirty) cacheCurrentEdit();
  const pendingEdit = pendingFrameEdits.get(pendingKey);
  const currentFrame = current?.frame === change.frame;
  const currentObjects = currentFrame
   ? structuredClone(current.objects)
   : pendingEdit
    ? structuredClone(pendingEdit.objects)
    : structuredClone((await api('/api/frame?id=' + encodeURIComponent(change.sceneId) + '&frame=' + change.frame)).objects || []);
  const allIds = [...new Set([...currentObjects, ...snapshot].map(object => object.id))];
  const currentKeys = captureFrameKeyStates(change.frame, allIds);
  if (isUndo && !Object.prototype.hasOwnProperty.call(change,'afterPending')) {
   change.afterPending = pendingEdit ? structuredClone(pendingEdit) : null;
   change.afterTracks ||= structuredClone(manifest.tracks);
   change.afterKeys = currentKeys;
   change.afterPendingKeys = currentKeys.map(item => {
    const entry = pendingKeyWrites.get(annotationKeyId(item.track_id,change.frame));
    return {track_id:item.track_id,entry:entry ? structuredClone(entry) : null};
   });
  }
  const desiredKeys = isUndo ? change.keys : change.afterKeys || [];
  const desiredById = new Map(desiredKeys.map(item => [item.track_id, item.key]));
  const ids = new Set([
   ...currentKeys.map(item => item.track_id),
   ...desiredKeys.map(item => item.track_id),
   ...snapshot.map(object => object.id),
  ]);
  const keyStates = [...ids].map(track_id => ({
   track_id, frame:change.frame, key:desiredById.get(track_id) === true,
  }));
  const targetPendingKeys = isUndo ? change.beforePendingKeys || [] : [];
  const restorePriorDraft = isUndo && pendingEdit && change.beforePending === null;
  if (isUndo && change.beforePending) {
   const entry = structuredClone(change.beforePending);
   entry.version = ++version;
   pendingFrameEdits.set(pendingKey,entry);
  } else if (restorePriorDraft) {
   pendingFrameEdits.delete(pendingKey);
   version++;
  } else {
   const entry = {
    key:pendingKey,sceneId:change.sceneId,frame:change.frame,version:++version,
    objects:structuredClone(snapshot),instances:snapshot.map(object=>toItem(object)),
   };
   pendingFrameEdits.set(pendingKey,entry);
  }
  for (const item of keyStates) {
   const key = annotationKeyId(item.track_id,item.frame);
   const prior = targetPendingKeys.find(value=>value.track_id===item.track_id)?.entry;
   if (isUndo && change.beforePending && prior) pendingKeyWrites.set(key,structuredClone(prior));
   else if (isUndo && change.beforePending && !prior) pendingKeyWrites.delete(key);
   else if (restorePriorDraft) {
    if (prior) pendingKeyWrites.set(key,structuredClone(prior));
    else pendingKeyWrites.delete(key);
   }
   else pendingKeyWriteState(key,change.sceneId,item.track_id,item.frame,item.key,annotationKeyValue(item.track_id,item.frame));
   annotationKeyFrames.set(key,item.key);
  }
  if (change.beforeTracks && change.afterTracks)
   manifest.tracks = structuredClone(isUndo ? change.beforeTracks : change.afterTracks);
  const currentSnapshot = structuredClone(currentObjects);
  carryHistoryEntry(to, currentSnapshot, snapshot);
  frameUndoSnapshots.set(currentSnapshot,change);
  from.pop();
  interpolationManifest = null;
  if (current?.frame === change.frame) {
   current.objects = structuredClone(snapshot);
   for (const object of current.objects) object._dirty = true;
   dirty = false;
   if (selected && !current.objects.some(object => object.id === selected)) selected = null;
   refresh();
  } else {
   buildClasses(); updateTimeline(); updatePanel(); scheduleTimelineWarningScan();
  }
  if (hasUnsavedEdits() && autosaveMinutes > 0) scheduleSave();
  status(isUndo ? 'Đã hoàn tác thao tác Annotation ✓' : 'Đã làm lại thao tác Annotation ✓');
 } catch (error) {
  status(`Undo/Redo thất bại: ${error.message}`, true);
 } finally {
  fixedHistoryBusy = false; updatePanel();
 }
 }

 async function applyTrackTransformHistory(isUndo, from, to, snapshot, change) {
  if (fixedHistoryBusy) return;
  fixedHistoryBusy = true; updatePanel();
  const sceneId = change.sceneId, geometries = isUndo ? change.before : change.after;
  try {
   if (hasUnsavedEdits()) {
    await flush();
    if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa thực hiện Undo/Redo.');
   }
   if (manifest?.id !== sceneId) return;
   const result = await api('/api/track', {
    scene_id:sceneId, track_id:change.id, action:'restore_geometries', geometries,
   });
   if (manifest?.id !== sceneId) return;
   carryHistoryEntry(to, snap(), snapshot);
   trackTransformUndoSnapshots.set(to[to.length - 1], change);
   from.pop();
   applyTrackResult(change.id,result);
   let keyError = null;
   try {
    const keyFramesToWrite=result.frames.filter(frame=>annotationKeyValue(change.id,frame)!==true);
    if(keyFramesToWrite.length)await persistKeyFrames(change.id,keyFramesToWrite,true);
   }
   catch (error) { keyError = error; }
   if (result.frames.includes(current?.frame)) await reloadFrame();
   else refresh();
   if (keyError) status(`Undo/Redo đã cập nhật Transform nhưng không lưu được Key: ${keyError.message}`,true);
   else status(isUndo ? 'Đã hoàn tác Transform cho các frame đã chọn ✓' : 'Đã làm lại Transform cho các frame đã chọn ✓');
  } catch (error) {
   status(`Undo/Redo Transform thất bại: ${error.message}`,true);
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 function liveBox(o) { // cập nhật nhanh 1 box trong view chính khi đang kéo
  const it = boxItems.find(i => i.o.id === o.id); if (!it) return;
  const baseSize = it.box.geometry.userData.boxSize;
  if (baseSize) it.box.scale.set(o.size[0] / baseSize[0], o.size[1] / baseSize[1], o.size[2] / baseSize[2]);
  it.box.position.set(...o.center); it.box.rotation.set(...o.rotation, 'XYZ'); it.box.updateMatrixWorld(true);
  window.annotationEditorActions?.previewBoxSelection();
 }

 // [PHASE:P6] Keep compact, counted action checkpoints available beside Undo/Redo.
 // ---------- undo / redo ----------
 const snap = () => structuredClone(current.objects);
 function describeFrameChange(before, after) {
  const beforeById = new Map(before.map(object => [object.id, object]));
  const afterById = new Map(after.map(object => [object.id, object]));
  const added = after.filter(object => !beforeById.has(object.id));
  const removed = before.filter(object => !afterById.has(object.id));
  const edited = after.filter(object => beforeById.has(object.id) && sig(beforeById.get(object.id)) !== sig(object));
  const describe = (verb, objects) => {
   if (objects.length === 1) return `${verb} ID ${objects[0].label || objects[0].id}`;
   if (objects.length > 1) return `${verb} ${objects.length} ID`;
   return null;
  };
  return describe('Thêm', added) || describe('Xóa', removed) || describe('Sửa', edited) || 'Thay đổi Annotation';
 }
 function countFrameChanges(before, after, counts) {
  const beforeById = new Map(before.map(object => [object.id, object]));
  const afterById = new Map(after.map(object => [object.id, object]));
  counts.add += after.filter(object => !beforeById.has(object.id)).length;
  counts.delete += before.filter(object => !afterById.has(object.id)).length;
  counts.edit += after.filter(object => beforeById.has(object.id) && sig(beforeById.get(object.id)) !== sig(object)).length;
 }
 function countHistoryChanges(snapshot, before, after) {
  const counts = {add:0, edit:0, delete:0};
  const batch = batchTrackingUndoSnapshots.get(snapshot);
  if (batch) {
   const beforeFrames = new Map(batch.before.map(item => [item.frame, item.instances]));
   for (const item of batch.after) countFrameChanges(beforeFrames.get(item.frame) || [], item.instances, counts);
  } else if (fixedUndoSnapshots.has(snapshot)) {
   counts.edit = 1;
  } else {
   countFrameChanges(before, after, counts);
  }
  return counts;
 }
 function completeUndo(snapshot, label, after = snap(), frame = current?.frame, selectedId = selected) {
  const record = annotationHistory.get(snapshot);
  if (!record) return;
  record.label = label || describeFrameChange(record.before, after);
  record.after = structuredClone(after);
  record.frame = frame;
  record.selected = selectedId;
  record.counts = countHistoryChanges(snapshot, record.before, after);
  record.createdAt = Date.now();
 }
 function addHistoryRecord(record) {
  historyLog.push(record);
  if (historyLog.length > 50) historyLog.shift();
  return record;
 }
 function recordHistoryEvent(label, {before = snap(), after = snap(), frame = current?.frame, selectedId = selected, counts} = {}) {
  const record = {
   id:++historySequence, sceneId:manifest?.id, frame, label,
   before:structuredClone(before), after:structuredClone(after), selected:selectedId,
   counts:counts || countHistoryChanges(null, before, after), createdAt:Date.now(), snapshot:null,
  };
  addHistoryRecord(record);
  if (ui) {
   ui.historyButton.disabled = orderedHistory().length === 0;
   if (!ui.historyPanel.hidden) renderHistory();
  }
  return record;
 }
 function pushUndo(pre = snap(), label = 'Thay đổi Annotation') {
  const record = {
   id:++historySequence, sceneId:manifest?.id, frame:current?.frame, label, before:structuredClone(pre),
   after:null, selected, createdAt:Date.now(), snapshot:pre,
  };
  annotationHistory.set(pre, record);
  addHistoryRecord(record);
  undo.push(pre);
  if (undo.length > 60) undo.shift();
  if (current && manifest) frameUndoSnapshots.set(pre, {
   sceneId:manifest.id, frame:current.frame,
   keys:captureFrameKeyStates(current.frame, pre.map(object => object.id)),
  });
  redo.length = 0;
  return pre;
 }
 function carryHistoryEntry(stack, snapshot, source) {
  const record = annotationHistory.get(source);
  if (record) { record.snapshot = snapshot; annotationHistory.set(snapshot, record); }
  stack.push(snapshot);
 }
 function orderedHistory() {
  return historyLog.filter(record => record.sceneId === manifest?.id).slice(-50).reverse().map(record => ({
   index:record.snapshot ? undo.indexOf(record.snapshot) : -1, record,
  }));
 }
 async function restoreHistoryPreview() {
  if (!historyPreview) return;
  const preview = historyPreview;
  if (manifest?.id !== preview.sceneId) throw new Error('Scene đã thay đổi; không thể khôi phục bản xem trước.');
  if (frameIndex !== preview.frameIndex) {
   const loaded = await window.loadFrame(preview.frameIndex);
   if (loaded === false) throw new Error('Không thể tải lại frame đang làm việc.');
  }
  if (current?.frame !== preview.frame) throw new Error('Không thể tải lại frame đang làm việc.');
  current.objects = structuredClone(preview.objects);
  current.frame = preview.frame;
  selected = preview.selected;
  dirty = preview.dirty;
  historyPreview = null;
  if (hasUnsavedEdits() && autosaveMinutes > 0) scheduleSave();
  refresh();
 }
 async function previewHistory(record) {
  if (fixedHistoryBusy || historyCommitBusy) return;
  try {
   if (!historyPreview) {
     clearTimeout(saveTimer);
     saveTimer = null;
     historyPreview = {
     sceneId:manifest.id, frame:current.frame, frameIndex, objects:structuredClone(current.objects),
       selected, dirty, actionId:null,
    };
   } else {
    const originalPreview = historyPreview;
    await restoreHistoryPreview();
    historyPreview = originalPreview;
   }
   if (!record || record.sceneId !== manifest.id) throw new Error('Thao tác này không còn trong lịch sử của scene hiện tại.');
   const targetIndex = manifest.frame_order.indexOf(record.frame);
   if (targetIndex < 0) throw new Error('Frame của thao tác này không còn trong scene hiện tại.');
   if (frameIndex !== targetIndex) {
    const loaded = await window.loadFrame(targetIndex);
    if (loaded === false) throw new Error('Không thể mở frame của thao tác này.');
   }
   if (current?.frame !== record.frame) throw new Error('Không thể mở frame của thao tác này.');
   const blocked = globalThis.AnnotationClassLocks?.checkChange(current.objects, record.after || record.before);
   if (blocked) throw new Error(blocked);
   current.objects = structuredClone(record.after || record.before);
   current.frame = record.frame;
   selected = record.selected && current.objects.some(object => object.id === record.selected) ? record.selected : null;
   dirty = false;
   historyPreview.actionId = record.id;
   refresh();
   ui.historyPreviewStatus.textContent = `Đang xem trước: ${record.label} · frame ${record.frame}. Dữ liệu chưa bị thay đổi.`;
   for (const row of ui.historyList.querySelectorAll('[data-history-id]'))
    row.classList.toggle('selected', Number(row.dataset.historyId) === record.id);
  } catch (error) {
   status(`Không thể xem lịch sử: ${error.message}`, true);
  }
 }
 async function confirmHistory(record) {
  if (historyCommitBusy) return;
  if (window.annotationReadOnly === true || !editing) { status('Chỉ có thể quay về mốc lịch sử trong chế độ Annotation có quyền chỉnh sửa.', true); return; }
  const index = record?.snapshot ? undo.indexOf(record.snapshot) : -1;
  if (index < 0) { status('Thao tác này chỉ có thể xem; không còn mốc Undo để tiếp tục từ đây.', true); return; }
  if (!historyPreview) await previewHistory(record);
  if (!historyPreview) return;
  const count = undo.length - index - 1;
  const message = count
   ? `Quay về sau bước “${record?.label || 'Thao tác'}” và bỏ ${count} thao tác mới hơn? Bạn có thể tiếp tục làm việc từ mốc này.`
   : `Tiếp tục làm việc từ bước “${record?.label || 'Thao tác'}”?`;
  if (!confirm(message)) return;
  historyCommitBusy = true;
  try {
   await restoreHistoryPreview();
   for (let remaining = count; remaining > 0; remaining--) {
    const previousLength = undo.length;
    await step(true);
    if (undo.length !== previousLength - 1)
     throw new Error('Dừng tại thao tác Undo thất bại; trạng thái hiện tại được giữ nguyên ở mốc gần nhất.');
   }
   redo.length = 0;
   ui.historyPanel.hidden = false;
   status(count ? `Đã quay về sau “${record?.label || 'thao tác'}”` : 'Đã tiếp tục từ thao tác mới nhất');
   updatePanel();
  } catch (error) {
   status(`Không thể quay về mốc lịch sử: ${error.message}`, true);
  } finally {
   historyCommitBusy = false;
   renderHistory();
  }
 }
 function formatHistoryTimestamp(value) {
  const date = new Date(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(date.getTime())) return '----/--/-- --:--';
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth()+1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
 }
 function renderHistory() {
  if (!ui) return;
  ui.historyList.replaceChildren();
  for (const {index, record} of orderedHistory()) {
   const row = el('div', {className:'annotationHistoryRow'});
   row.dataset.historyId = String(record.id);
   const view = btn('', () => previewHistory(record), `Xem trước frame ${record.frame}`);
   view.className = 'annotationHistoryView';
   const meta = el('span', {className:'annotationHistoryMeta'});
   meta.append(
    el('time', {className:'annotationHistoryTime', textContent:formatHistoryTimestamp(record.createdAt)}),
    el('span', {className:'annotationHistoryMode', textContent:'Manual'}),
   );
   const label = el('span', {className:'annotationHistoryLabel', textContent:`${record.label} · F${record.frame}`});
   const counts = record.counts || {add:0, edit:0, delete:0};
   const metrics = el('span', {className:'annotationHistoryMetrics'});
   metrics.append(
    el('span', {className:'annotationHistoryAdd', textContent:`+ ${counts.add}`}),
    el('span', {className:'annotationHistoryEdit', textContent:`✎ ${counts.edit}`}),
    el('span', {className:'annotationHistoryDelete', textContent:`− ${counts.delete}`}),
   );
   view.append(meta, label, metrics);
   const accept = btn('✓', () => confirmHistory(record), index >= 0 ? 'Xác nhận quay về mốc này' : 'Chỉ xem, không thể quay về mốc này');
   accept.className = 'annotationHistoryAccept';
   accept.setAttribute('aria-label', `Xác nhận mốc: ${record.label}`);
   accept.disabled = index < 0 || window.annotationReadOnly === true || !editing || historyCommitBusy;
   row.append(view, accept);
   ui.historyList.append(row);
  }
  ui.historyEmpty.hidden = ui.historyList.childElementCount > 0;
  ui.historyButton.disabled = orderedHistory().length === 0;
  ui.historyPreviewStatus.textContent = historyPreview ? ui.historyPreviewStatus.textContent : 'Chọn thao tác để xem trước; dấu tích xanh xác nhận quay về mốc đó.';
 }
 async function closeHistory() {
  try {
   await restoreHistoryPreview();
   ui.historyPanelDismissed = true;
   ui.historyPanel.hidden = true;
  } catch (error) { status(`Không thể đóng lịch sử: ${error.message}`, true); }
 }
 async function step(isUndo) {
  if (historyPreview) return;
  const from = isUndo ? undo : redo, to = isUndo ? redo : undo;
  if(window.ReviewHistory?.handles(isUndo))return window.ReviewHistory.step(isUndo);
  if (!editing || window.annotationReadOnly===true || !current || !from.length) return;
  const fixedSnapshot = from[from.length - 1], fixedChange = fixedUndoSnapshots.get(fixedSnapshot);
  if (fixedChange) return applyFixedHistory(isUndo, from, to, fixedSnapshot, fixedChange);
  const batchChange = batchTrackingUndoSnapshots.get(fixedSnapshot);
  if (batchChange) return applyBatchTrackingHistory(isUndo, from, to, fixedSnapshot, batchChange);
  const trackTransformChange = trackTransformUndoSnapshots.get(fixedSnapshot);
  if (trackTransformChange) return applyTrackTransformHistory(isUndo, from, to, fixedSnapshot, trackTransformChange);
  const frameChange = frameUndoSnapshots.get(fixedSnapshot);
  if (frameChange) {
   if (frameChange.staged) return applyFrameHistory(isUndo, from, to, fixedSnapshot, frameChange);
   try { await window.annotationEditorActions?.flushKeyFrameWrites?.(); }
   catch (error) { status(`Không thể đồng bộ trạng thái Key: ${error.message}`, true); return; }
   return applyFrameHistory(isUndo, from, to, fixedSnapshot, frameChange);
  }
  const blocked = globalThis.AnnotationClassLocks?.checkChange(current.objects, fixedSnapshot);
  if (blocked) { status(blocked,true); return; }
  carryHistoryEntry(to, snap(), fixedSnapshot);
  const before = new Map(current.objects.map(o => [o.id, sig(o)]));
  current.objects = from.pop();
  for (const o of current.objects) if (before.get(o.id) !== sig(o)) o._dirty = true;
  if (selected && !current.objects.some(o => o.id === selected)) selected = null;
  changed();
 }

 // ---------- lưu ----------
 function computePointN(o) {
  if (!cloud) return undefined;
  const box = makeBox(o), inverse = box.matrixWorld.clone().invert().elements;
  const n = R.boxPoints(cloud.geometry.getAttribute('position'), inverse, o.size).count;
  dispose(box); return n;
 }
 function toItem(o, withPoints = true) {
  const inst = o.raw;
  const it = {id:inst?.id, trackId:inst?.trackId || o.id, trackName:o.label, className:o.class, center:o.center, size:o.size, rotation:o.rotation.map(normalizeAngle)};
  if (o.classValues !== undefined || !inst) it.classValues = (o.classValues ?? []).map(v => ({name:v.name, value:v.value, ...(v.type ? {type:v.type} : {})}));
  if (withPoints && (o._dirty || !inst)) { const n = computePointN(o); if (n !== undefined) it.pointN = n; }
  return it;
 }
 function annotationItems(objects) {
  return objects.map(object => ({
   ...toItem(object,false),
   classValues:(object.classValues ?? object.raw?.classValues ?? []).map(value => ({...value})),
   pointN:object.raw?.contour?.pointN ?? 0,
  }));
 }
 function frameEditKey(sceneId, frame) { return `${sceneId}\u0000${frame}`; }
 function hasUnsavedEdits() { return dirty || pendingFrameEdits.size > 0 || pendingKeyWrites.size > 0; }
 function hasPendingUnloadChanges() {
  const ontologyDialog = document.querySelector('.ontologyDialog');
  return hasUnsavedEdits() || ontologyDialog?.hasUnsavedChanges?.() === true;
 }
 // [PHASE:P6] Install reload protection as soon as the editor loads, not after viewer startup.
 window.addEventListener('beforeunload', e => {
  if (!hasPendingUnloadChanges()) return;
  e.preventDefault();
  e.returnValue = ' ';
 });
 function discardUnsavedEdits(sceneId) {
  if (sceneId) {
   for (const [key, entry] of pendingFrameEdits) {
    if (entry.sceneId === sceneId) pendingFrameEdits.delete(key);
   }
  } else {
   pendingFrameEdits.clear();
  }
  for (const [key, entry] of pendingKeyWrites) {
   if (!sceneId || entry.sceneId === sceneId) {
    annotationKeyFrames.set(key, entry.savedValue);
    pendingKeyWrites.delete(key);
   }
  }
  dirty = false;
   clearTimeout(saveTimer);
  saveTimer = null;
  updatePanel();
 }
 function confirmDiscardUnsavedEdits(sceneId) {
  if (!hasUnsavedEdits()) return true;
  if (!confirm('Có thay đổi Annotation chưa lưu. Không lưu và tiếp tục?\n\nChọn OK để bỏ thay đổi; Chọn Cancel để ở lại.')) return false;
  discardUnsavedEdits(sceneId);
  return true;
 }
 function cacheCurrentEdit() {
  if (!dirty || !current || !manifest) return null;
  const sceneId = manifest.id, frame = current.frame, key = frameEditKey(sceneId, frame);
  const objects = structuredClone(current.objects);
  const entry = {key, sceneId, frame, version, objects, instances:current.objects.map(object => toItem(object))};
  pendingFrameEdits.set(key, entry);
  dirty = false;
  return entry;
 }
 // [PHASE:P6] Reload/leave never sends cached unsaved edits. This intentionally
 // differs from manual save and autosave, which use the normal annotation API.
 function restorePendingEdit(frame) {
  if (!manifest || !current) return false;
  const entry = pendingFrameEdits.get(frameEditKey(manifest.id, frame));
  if (!entry) return false;
  current.objects = structuredClone(entry.objects);
  version = Math.max(version + 1, entry.version);
  entry.version = version;
  dirty = true;
  syncTracks();
  refresh();
  return true;
 }
 function scheduleSave() {
  if (saveTimer !== null || autosaveMinutes === 0) return;
  saveTimer = setTimeout(() => { saveTimer = null; flush(); }, autosaveMinutes * 60 * 1000);
 }
 function setAutosaveInterval(minutes) {
  const value = Number(minutes);
  if (![0, 5, 10].includes(value)) throw new Error('Thời gian tự lưu không hợp lệ');
  autosaveMinutes = value;
  localStorage.setItem(autosaveStorageKey, String(value));
  clearTimeout(saveTimer);
  saveTimer = null;
  if (hasUnsavedEdits()) scheduleSave();
 }
 function flush(notifyProgress = false, startedAt = Date.now()) {
  clearTimeout(saveTimer);
  saveTimer = null;
  saving = saving.then(() => doSave(notifyProgress, startedAt), () => doSave(notifyProgress, startedAt));
  return saving;
 }
 async function doSave(notifyProgress = false, startedAt = Date.now()) {
  cacheCurrentEdit();
  if (!pendingFrameEdits.size && !pendingKeyWrites.size) {
   try { return await globalThis.saveReviewErrorXML?.() ?? true; }
   catch(error) { status('Lỗi lưu XML: '+error.message,true); return false; }
  }
  const entries = [...pendingFrameEdits.values()], errors = [];
  const totalFrames=entries.length,totalKeys=pendingKeyWrites.size;
  let completedFrames=0,completedKeys=0;
  const reportProgress=()=>{
   if(notifyProgress)window.dispatchEvent(new CustomEvent('annotation-save-progress',{detail:{
    frames:totalFrames,keys:totalKeys,completedFrames,completedKeys,startedAt,
   }}));
  };
  reportProgress();
  const frameGroups = new Map();
  for (const entry of entries) {
   if (!frameGroups.has(entry.sceneId)) frameGroups.set(entry.sceneId, []);
   frameGroups.get(entry.sceneId).push(entry);
  }
  let saved = 0;
  const finalizeFrameSave = (entry, objects) => {
   if (pendingFrameEdits.get(entry.key) === entry
       && manifest?.id === entry.sceneId && current?.frame === entry.frame
       && dirty && version !== entry.version) {
    cacheCurrentEdit();
   }
   if (pendingFrameEdits.get(entry.key) === entry) {
    const savedObjects = new Map((objects || []).map(object => [object.id, object]));
    for (const object of entry.objects) {
     const savedObject = savedObjects.get(object.id);
     if (savedObject) object.raw = savedObject.raw;
    }
    pendingFrameEdits.delete(entry.key);
    if (manifest?.id === entry.sceneId && current?.frame === entry.frame && version === entry.version) {
     for (const object of current.objects) {
      const savedObject = savedObjects.get(object.id);
      if (savedObject) object.raw = savedObject.raw;
      object._dirty = false;
      delete object.classValues;
     }
     dirty = false;
    }
   }
   saved++;
  };
  for (const [sceneId, group] of frameGroups) {
   const batchResults=[];
   let failedGroup=group;
   try {
    if (group.length > 1) {
     for (const chunk of annotationSaveChunks(group)) {
      failedGroup=chunk;
      const result = await api('/api/annotation/batch', {
       scene_id:sceneId,
       changes:chunk.map(entry => ({frame:entry.frame, instances:entry.instances})),
       include_tracks:false,
       include_objects:false,
      });
      const returnedFrames = new Set((result.frames || []).map(item => item.frame));
      if (chunk.some(entry => !returnedFrames.has(entry.frame))) {
       throw new Error('Phản hồi lưu lô thiếu frame');
      }
      batchResults.push(result);
      for (const entry of chunk) finalizeFrameSave(entry, null);
      completedFrames+=chunk.length;
      reportProgress();
     }
    } else {
     const entry = group[0];
     failedGroup=[entry];
     const result = await api('/api/annotation', {
      scene_id:entry.sceneId, frame:entry.frame, instances:entry.instances,
     });
     finalizeFrameSave(entry, result.objects);
     completedFrames++;
     reportProgress();
    }
   } catch (error) {
    errors.push(`${failedGroup.length} frame của scene ${sceneId}: ${error.message}`);
   }
   if (batchResults.length && manifest?.id === sceneId) {
    for (const result of batchResults) applyTrackBatchResult(result);
    buildClasses();
    updateTimeline();
   }
  }
  if (!errors.length) {
   const keyGroups = new Map();
   for (const [key, entry] of pendingKeyWrites) {
    const groupKey = JSON.stringify([entry.sceneId, entry.trackId, entry.key]);
    if (!keyGroups.has(groupKey)) {
     keyGroups.set(groupKey, {sceneId:entry.sceneId, trackId:entry.trackId, key:entry.key, entries:[]});
    }
    keyGroups.get(groupKey).entries.push([key, entry]);
   }
   for (const group of keyGroups.values()) {
    try {
     await writeAnnotationKeys({
      scene_id:group.sceneId, track_id:group.trackId,
      frames:group.entries.map(([, entry]) => entry.frame), key:group.key,
     });
     for (const [key, entry] of group.entries) {
      if (pendingKeyWrites.get(key) === entry) pendingKeyWrites.delete(key);
     }
     completedKeys+=group.entries.length;
     reportProgress();
    } catch (error) {
     errors.push(`Key ID ${group.trackId}: ${error.message}`);
    }
   }
  }
  if (!errors.length && !pendingFrameEdits.size && !pendingKeyWrites.size) {
   try { await globalThis.saveReviewErrorXML?.(); }
   catch(error) { errors.push('XML: '+error.message); }
  }
  if (errors.length) {
   status(`Lỗi lưu ${errors.join('; ')}`, true);
  } else if (pendingFrameEdits.size) {
   status(`Còn ${pendingFrameEdits.size} frame chưa lưu`, true);
  } else {
   status(`Đã lưu ${saved} frame ✓`);
  }
  if (hasUnsavedEdits() && autosaveMinutes > 0) scheduleSave();
  updatePanel();
  return errors.length === 0 && !hasUnsavedEdits();
 }
 async function saveFromShortcut() {
  const startedAt=Date.now();
  window.dispatchEvent(new CustomEvent('annotation-save-progress', {detail:{
   frames:pendingFrameEdits.size + (dirty ? 1 : 0), keys:pendingKeyWrites.size,
   completedFrames:0,completedKeys:0,startedAt,
  }}));
  try {
   const success = await flush(true,startedAt);
   window.dispatchEvent(new CustomEvent('annotation-save-notice', {detail:{success:success === true}}));
  } catch (error) {
   status(`Lỗi lưu: ${error.message}`, true);
   window.dispatchEvent(new CustomEvent('annotation-save-notice', {detail:{success:false}}));
  }
 }
 async function flushOk() { await flush(); return !hasUnsavedEdits() || confirm('Chưa lưu được thay đổi ở frame này. Vẫn tiếp tục (sẽ mất thay đổi)?'); }

 // ---------- thao tác theo cả track (gửi server) ----------
 function applyFixedState(state) {
  if (Array.isArray(state.fixed_tracks)) {
   annotationFixedTracks.clear();
   for (const trackId of state.fixed_tracks) annotationFixedTracks.add(trackId);
  }
  if (state.fixed_ranges && typeof state.fixed_ranges === 'object') {
   annotationFixedRanges.clear();
   for (const [trackId, ranges] of Object.entries(state.fixed_ranges)) annotationFixedRanges.set(trackId, ranges);
  }
 }
 function applyTrackResult(id, r) {
  applyFixedState(r);
  const i = manifest.tracks.findIndex(t => t.id === id);
  if (r.track) { if (i >= 0) manifest.tracks[i] = r.track; else manifest.tracks.push(r.track); } else if (i >= 0) manifest.tracks.splice(i, 1);
  if (!manifest.tracks.some(t => t.id === selected)) selected = null;
  interpolationManifest = null; timelineWarningIndex.clear(); timelineWarningIndexReady = false; warningFrameCache.clear();
 }
 function applyTrackBatchResult(result) {
  applyFixedState(result);
  if (Array.isArray(result.tracks)) {
   manifest.tracks = result.tracks;
   return;
  }
  if (!Array.isArray(result.track_updates)) return;
  const removed = new Set(result.removed_track_ids || []);
  const tracks = manifest.tracks.filter(track => !removed.has(track.id));
  for (const updated of result.track_updates) {
   const index = tracks.findIndex(track => track.id === updated.id);
   if (index < 0) tracks.push(updated);
   else tracks[index] = updated;
  }
  manifest.tracks = tracks;
 }
 async function reloadFrame() {
  if (manifest && current) pendingFrameEdits.delete(frameEditKey(manifest.id, current.frame));
  dirty = false;
  await window.loadFrame(frameIndex);
  refresh();
  scheduleTimelineWarningScan();
 }
 // [PHASE:P6] Apply a saved frame result without reloading its point cloud.
 function applySavedFrameObjects(frameResult) {
  if (!current || current.frame !== frameResult?.frame || !Array.isArray(frameResult.objects)) return false;
  const liveById = new Map(current.objects.map(object => [object.id, object]));
  current.objects = frameResult.objects.map(saved => {
   const object = liveById.get(saved.id) || {};
   Object.assign(object, structuredClone(saved), {
    classValues:structuredClone(saved.classValues ?? saved.raw?.classValues ?? []),
    _dirty:false,
   });
   return object;
  });
  if (selected && !current.objects.some(object => object.id === selected)) selected = null;
  refresh();
  return true;
 }
 function applySavedTrackValues(frameResult) {
  if (!current || current.frame !== frameResult?.frame || !Array.isArray(frameResult.objects)) return false;
  const liveById = new Map(current.objects.map(object => [object.id, object]));
  for (const saved of frameResult.objects) {
   const object = liveById.get(saved.id);
   if (!object) continue;
   object.classValues = structuredClone(saved.classValues ?? []);
   object.attributes = structuredClone(saved.attributes ?? {});
   object._dirty = false;
   if (object.raw) object.raw.classValues = structuredClone(object.classValues);
   for (const field of ['changed_attributes','removed_attributes']) {
    if (field in saved) object[field] = structuredClone(saved[field]);
    else delete object[field];
   }
  }
  return true;
 }
 function applySavedTrackGeometryFrame(id, track, frame) {
  if (!current || current.frame !== frame || !Array.isArray(track?.samples)) return false;
  const object = current.objects.find(item => item.id === id);
  return annotationApplyTrackGeometryFrame(object,track,frame);
 }
 function pendingKeyWriteState(key, sceneId, trackId, frame, value, savedValue) {
  const existing = pendingKeyWrites.get(key);
  const original = existing ? existing.savedValue : savedValue;
  if (value === original) pendingKeyWrites.delete(key);
  else pendingKeyWrites.set(key, {sceneId, trackId, frame, key:value, savedValue:original});
  annotationKeyFrames.set(key, value);
 }
  // [PHASE:P6] Stage new multi-frame objects until manual Save or autosave.
  function stageObjectFrameBatch(sceneId, trackId, frameChanges, historyLabel) {
   const pre = snap(), beforeTracks = structuredClone(manifest.tracks);
   const before = frameChanges.map(item => ({frame:item.frame,instances:annotationItems(item.objects)}));
   const beforeKeys = frameChanges.map(item => ({
    track_id:trackId,frame:item.frame,key:annotationKeyValue(trackId,item.frame),
   }));
   const beforePending = frameChanges.map(item => {
    const entry = pendingFrameEdits.get(frameEditKey(sceneId,item.frame));
    return {frame:item.frame,entry:entry ? structuredClone(entry) : null};
   });
   const beforePendingKeys = frameChanges.map(item => {
    const entry = pendingKeyWrites.get(annotationKeyId(trackId,item.frame));
    return {frame:item.frame,entry:entry ? structuredClone(entry) : null};
   });
   for (const item of frameChanges) {
    const key = frameEditKey(sceneId,item.frame), objects = structuredClone(item.objects);
    pendingFrameEdits.set(key,{
     key,sceneId,frame:item.frame,version:++version,objects,
     instances:objects.map(object=>toItem(object)),
    });
    const target = objects.find(object=>object.id===trackId);
    if (target) ensureTrackFrame(target,item.frame);
    if (current?.frame===item.frame) {
     current.objects=structuredClone(objects);
     dirty=false;
     computeFrameWarnings();
    }
    pendingKeyWriteState(
     annotationKeyId(trackId,item.frame),sceneId,trackId,item.frame,false,
     beforeKeys.find(state=>state.frame===item.frame)?.key===true,
    );
   }
   const after = frameChanges.map(item => ({
    frame:item.frame,instances:annotationItems(pendingFrameEdits.get(frameEditKey(sceneId,item.frame)).objects),
   }));
   const afterKeys = frameChanges.map(item => ({
    track_id:trackId,frame:item.frame,key:annotationKeyValue(trackId,item.frame),
   }));
   const afterPending = frameChanges.map(item => ({
    frame:item.frame,entry:structuredClone(pendingFrameEdits.get(frameEditKey(sceneId,item.frame))),
   }));
   const afterPendingKeys = frameChanges.map(item => {
    const entry = pendingKeyWrites.get(annotationKeyId(trackId,item.frame));
    return {frame:item.frame,entry:entry ? structuredClone(entry) : null};
   });
   const change = {
    sceneId,trackId,trackAction:'objects',historyLabel,staged:true,
    before,after,beforeKeys,afterKeys,
    beforeDraft:frameChanges.map(item=>({frame:item.frame,objects:structuredClone(item.beforeObjects)})),
    afterDraft:frameChanges.map(item=>({
     frame:item.frame,objects:structuredClone(pendingFrameEdits.get(frameEditKey(sceneId,item.frame)).objects),
    })),
    beforePending,afterPending,beforePendingKeys,afterPendingKeys,
    beforeTracks,afterTracks:structuredClone(manifest.tracks),
   };
   pushUndo(pre,historyLabel);
   batchTrackingUndoSnapshots.set(pre,change);
   interpolationManifest=null;
   buildClasses();updateTimeline();updatePanel();scheduleTimelineWarningScan();scheduleSave();
   completeUndo(pre,historyLabel);
   return change;
  }
  // [PHASE:P6] Keep bulk attribute operations in the unsaved frame buffer.
 async function stageTrackValues(id, extra, okMsg) {
  const sceneId = manifest.id, track = trackOf(id);
  const frames = (track?.frames || []).filter(frame =>
   (extra.start === undefined || frame >= extra.start) && (extra.end === undefined || frame <= extra.end),
  );
  if (!frames.length) { status('ID này không có frame trong phạm vi đã chọn', true); return false; }
  fixedHistoryBusy = true; updatePanel();
  try {
   cacheCurrentEdit();
   const beforePending = [], beforeDraft = [], afterDraft = [], prepared = [];
   for (const frame of frames) {
    const key = frameEditKey(sceneId, frame), pending = pendingFrameEdits.get(key);
    let objects;
    if (pending) objects = structuredClone(pending.objects);
    else if (current?.frame === frame) objects = structuredClone(current.objects);
    else {
     const result = await api('/api/frame?id=' + encodeURIComponent(sceneId) + '&frame=' + frame);
     objects = structuredClone(result.objects || []);
    }
    if (manifest?.id !== sceneId) throw new Error('Scene đã thay đổi; chưa áp dụng thuộc tính.');
    const target = objects.find(object => object.id === id);
    if (!target) continue;
    beforePending.push({frame, entry:pending ? structuredClone(pending) : null});
    beforeDraft.push({frame, objects:structuredClone(objects)});
    const incoming = new Map(extra.values.map(value => [value.name, value]));
    const removed = new Set(extra.values.filter(value => value.value == null || value.value === '' || (Array.isArray(value.value) && !value.value.length)).map(value => value.name));
    const replaced = new Set(extra.values.filter(value => !removed.has(value.name)).map(value => value.name));
    const existingValues = target.classValues ?? target.raw?.classValues ?? [];
    target.classValues = [
     ...existingValues.filter(value => !removed.has(value.name) && !replaced.has(value.name)).map(value => ({...value})),
     ...[...incoming.values()].filter(value => !removed.has(value.name)).map(value => ({
      name:value.name, ...(value.type ? {type:value.type} : {}), value:value.value,
     })),
    ];
    target.attributes = Object.fromEntries(target.classValues.map(value => [value.name, value.value]));
    target._dirty = true;
    if (target.raw) target.raw.classValues = structuredClone(target.classValues);
    afterDraft.push({frame, objects:structuredClone(objects)});
    prepared.push({key, frame, objects});
   }
   if (!prepared.length) throw new Error('Không tìm thấy đối tượng ở các frame được chọn.');
   if (manifest?.id !== sceneId) throw new Error('Scene đã thay đổi; chưa áp dụng thuộc tính.');
   const beforeKeys = prepared.map(item => ({
    track_id:id, frame:item.frame, key:annotationKeyValue(id,item.frame),
   }));
   const beforeAttributeSamples = structuredClone(track.attribute_samples || []);
   const beforePendingKeys = prepared.map(item => {
    const key = annotationKeyId(id,item.frame), entry = pendingKeyWrites.get(key);
    return {frame:item.frame, entry:entry ? structuredClone(entry) : null};
   });
   const before = beforeDraft.map(item => ({frame:item.frame, instances:annotationItems(item.objects)}));
   const after = afterDraft.map(item => ({frame:item.frame, instances:annotationItems(item.objects)}));
   const operationVersion = ++version;
   for (const item of prepared) {
    const entry = {
     key:item.key, sceneId, frame:item.frame, version:operationVersion,
     objects:item.objects, instances:annotationItems(item.objects),
    };
    pendingFrameEdits.set(item.key, entry);
    const changedObject = item.objects.find(object => object.id === id);
    if (changedObject) recordAttributeSample(track, changedObject, item.frame);
    pendingKeyWriteState(
     annotationKeyId(id,item.frame), sceneId, id, item.frame, true,
     beforeKeys.find(state => state.frame === item.frame)?.key === true,
    );
   }
   const afterKeys = prepared.map(item => ({
    track_id:id, frame:item.frame, key:annotationKeyValue(id,item.frame),
   }));
   const afterPendingKeys = prepared.map(item => {
    const key = annotationKeyId(id,item.frame), entry = pendingKeyWrites.get(key);
    return {frame:item.frame, entry:entry ? structuredClone(entry) : null};
   });
   const afterAttributeSamples = structuredClone(track.attribute_samples || []);
   const snapshot = snap(), label = 'Đổi thuộc tính hàng loạt';
   const change = {
    sceneId, before, after, beforeKeys, afterKeys, trackId:id, trackAction:'values',
    historyLabel:label, staged:true, beforeDraft, afterDraft, beforePending,
    afterPending:prepared.map(item => ({frame:item.frame, entry:structuredClone(pendingFrameEdits.get(item.key))})),
    beforePendingKeys, afterPendingKeys, beforeAttributeSamples, afterAttributeSamples,
    beforeSelected:selected, afterSelected:selected,
   };
   pushUndo(snapshot, label);
   batchTrackingUndoSnapshots.set(snapshot, change);
   if (prepared.some(item => item.frame === current?.frame)) {
    const currentEntry = pendingFrameEdits.get(frameEditKey(sceneId,current.frame));
    current.objects = structuredClone(currentEntry.objects);
    dirty = false;
    computeFrameWarnings();
   }
   updateTimeline({indices:frames.map(frame => manifest.frame_order.indexOf(frame))});
   updateInfo(); updatePanel(); scheduleSave();
   status(`${okMsg} (${prepared.length} frame · chưa lưu)`);
   completeUndo(snapshot, label, snap(), current?.frame, selected);
   return true;
  } catch (error) {
   status(`Lỗi áp dụng thuộc tính: ${error.message}`, true);
   return false;
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 async function trackAction(action, extra, okMsg) {
  const id = selected; if (!id) return false;
  if (globalThis.AnnotationClassLocks && action !== 'values' && geometryBlocked(trackOf(id))) return false;
  if (action === 'values') return stageTrackValues(id, extra, okMsg);
  if (!await flushOk()) return false;
  try {
   const track = trackOf(id);
   const start = extra.start, end = extra.end;
   const frames = (track?.frames || []).filter(frame =>
    (action !== 'values' && action !== 'delete' || start === undefined || frame >= start)
    && (action !== 'values' && action !== 'delete' || end === undefined || frame <= end),
   );
   if (!frames.length) { status('ID này không có frame trong phạm vi đã chọn', true); return false; }
   const beforeSnapshot = snap(), sceneId = manifest.id;
   const beforeKeys = frames.map(frame => ({
    track_id:id, frame, key:annotationKeyValue(id, frame),
   }));
   const beforeFixedTracks = [...annotationFixedTracks];
   const beforeFixedRanges = Object.fromEntries(annotationFixedRanges);
   status('Đang xử lý…');
   const r = await api('/api/track', {scene_id:sceneId, track_id:id, action, ...extra, include_history:true});
   if (!r.history || !Array.isArray(r.history.before) || !Array.isArray(r.history.after))
    throw new Error('Máy chủ chưa trả dữ liệu Undo cho thao tác này; hãy khởi động lại ứng dụng rồi thử lại.');
   if (r.frames.length) {
    if (action === 'delete') await persistKeyFrames(id, r.frames, false);
    else if (action === 'class' || action === 'values') await persistKeyFrames(id, r.frames, true);
   }
   if (action === 'delete' && !r.track) annotationFixedTracks.delete(id);
   applyFixedState(r);
   const before = r.history.before.map(item => ({frame:item.frame, instances:annotationItems(item.objects || [])}));
   const after = r.history.after.map(item => ({frame:item.frame, instances:annotationItems(item.objects || [])}));
   const afterKeys = frames.map(frame => ({
    track_id:id, frame, key:annotationKeyValue(id, frame),
   }));
   const change = {
    sceneId, before, after, beforeKeys, afterKeys, beforeFixedTracks, beforeFixedRanges,
    afterFixedTracks:[...annotationFixedTracks],
    afterFixedRanges:Object.fromEntries(annotationFixedRanges),
    beforeSelected:id, afterSelected:action === 'delete' && !r.track ? null : id,
    trackAction:action, trackId:id,
    historyLabel:action === 'delete' ? 'Xóa ID' : action === 'class' ? 'Đổi class hàng loạt' : 'Đổi thuộc tính hàng loạt',
   };
   pushUndo(beforeSnapshot, change.historyLabel);
   batchTrackingUndoSnapshots.set(beforeSnapshot, change);
   applyTrackResult(id, r);
   const currentAfter = r.history.after.find(item => item.frame === current?.frame);
   if (currentAfter) {
    if (action === 'values') {
     applySavedTrackValues(currentAfter);
     computeFrameWarnings();
    }
    else applySavedFrameObjects(currentAfter);
   }
   if (action === 'values') {
    const updatedTrack = trackOf(id);
    updateTimeline({indices:(updatedTrack?.frames || []).map(frame => manifest.frame_order.indexOf(frame))});
    updateInfo(); updatePanel();
   } else {
    buildClasses(); updateTimeline(); updatePanel(); scheduleTimelineWarningScan();
   }
   completeUndo(beforeSnapshot, change.historyLabel, snap(), current.frame, selected);
   status(`${okMsg} (${r.frames.length} frame) ✓`);
   if (action === 'class' && window.refreshFrameErrors) {
    try { await window.refreshFrameErrors(); }
    catch (error) { status(`Đã đổi class nhưng không thể làm mới cảnh báo frame: ${error.message}`, true); }
   }
   return true;
  } catch (e) { status('Lỗi: ' + e.message, true); updatePanel(); return false; }
 }
 function valuesForRange(startInput, endInput) {
  const a = parseInt(startInput.value, 10), b = parseInt(endInput.value, 10), n = manifest.frame_order.length;
  if (!(a >= 1 && b >= a && b <= n)) return null;
  return {a, b, start:manifest.frame_order[a - 1], end:manifest.frame_order[b - 1]};
 }
 function rangeValues() { return valuesForRange(ui.rangeA, ui.rangeB); }
 function bulkRangeValues() { return valuesForRange(ui.bulkRangeA, ui.bulkRangeB); }
 function trackFixedAtFrame(id, frame) {
  if (annotationFixedTracks.has(id)) return true;
  const index = manifest.frame_order.indexOf(frame);
  return index >= 0 && (annotationFixedRanges.get(id) || []).some(interval => {
   const start = manifest.frame_order.indexOf(interval.start), end = manifest.frame_order.indexOf(interval.end);
   return start >= 0 && end >= start && index >= start && index <= end;
  });
 }
 function trackFixedInRange(id, range) {
  if (annotationFixedTracks.has(id)) return true;
  const track = trackOf(id);
  if (!track || !range) return false;
  const first = manifest.frame_order.indexOf(range.start), last = manifest.frame_order.indexOf(range.end);
  const targets = track.frames.filter(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return index >= first && index <= last;
  });
  const intervals = annotationFixedRanges.get(id) || [];
  return targets.length > 0 && targets.every(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return intervals.some(interval =>
    index >= manifest.frame_order.indexOf(interval.start) && index <= manifest.frame_order.indexOf(interval.end),
   );
  });
 }
 async function deleteRange() {
  const t = trackOf(selected); if (!t) { status('Chọn một ID trước', true); return; }
  const rng = bulkRangeValues(); if (!rng) { status('Phạm vi frame không hợp lệ (1…' + manifest.frame_order.length + ')', true); return; }
  const first = manifest.frame_order.indexOf(rng.start), last = manifest.frame_order.indexOf(rng.end);
  const n = t.frames.filter(f => {
   const index = manifest.frame_order.indexOf(f);
   return index >= first && index <= last;
  }).length;
  if (!n) { status('ID này không có box trong phạm vi đó', true); return; }
  if (!confirm(`Xóa ID ${t.label} (${t.class}) ở ${n} frame, từ frame ${rng.a} đến ${rng.b}?`)) return;
  await trackAction('delete', {start:rng.start, end:rng.end}, `Đã xóa ID ${t.label}`);
 }
 async function deleteWholeTrack() {
  const t = trackOf(selected); if (!t) { status('Chọn một ID trước', true); return; }
  const rng = bulkRangeValues(); if (!rng) { status('Phạm vi frame không hợp lệ', true); return; }
  const first = manifest.frame_order.indexOf(rng.start), last = manifest.frame_order.indexOf(rng.end);
  const n = t.frames.filter(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return index >= first && index <= last;
  }).length;
  if (!n) { status('ID này không có box trong phạm vi đó', true); return; }
  if (!confirm(`Xóa toàn bộ ID ${t.label} (${t.class}) trong phạm vi ${rng.a}→${rng.b} (${n} frame)?`)) return;
  await trackAction('delete', {start:rng.start, end:rng.end}, `Đã xóa ID ${t.label} trong phạm vi ${rng.a}→${rng.b}`);
 }
 // [PHASE:P6] Let operators choose full-track or selected-range dimension sync.
 let fixedScopeDialog;
 function getFixedScopeDialog() {
  if (fixedScopeDialog) return fixedScopeDialog;
  const title = el('h2', {id:'fixedSyncScopeTitle', textContent:'Đồng bộ kích thước'});
  const close = el('button', {type:'submit', value:'cancel', textContent:'×', ariaLabel:'Đóng'});
  close.setAttribute('aria-label', 'Đóng');
  const heading = el('div', {className:'dialogTitle'}, title, close);
  const wholeRadio = el('input', {type:'radio', name:'fixedSyncScope', value:'whole'});
  const rangeRadio = el('input', {type:'radio', name:'fixedSyncScope', value:'range'});
  const wholeChoice = el('label', {className:'fixedSyncScopeOption'},
   wholeRadio, el('span', {textContent:'Toàn bộ folder'}),
   el('small', {textContent:'Đồng bộ kích thước ID ở tất cả frame có ID trong folder.'}));
  const rangeValue = el('small', {id:'fixedSyncScopeRangeLabel'});
  const rangeChoice = el('label', {className:'fixedSyncScopeOption'},
   rangeRadio, el('span', {textContent:'Trong phạm vi đang chọn'}), rangeValue);
  const form = el('form', {method:'dialog'},
   heading,
   el('p', {textContent:'Chọn phạm vi áp dụng đồng bộ kích thước cho ID này.'}),
   wholeChoice, rangeChoice,
   el('div', {className:'actions'},
    el('button', {type:'submit', value:'cancel', textContent:'Hủy'}),
    el('button', {type:'submit', value:'apply', className:'primary', textContent:'Áp dụng'})));
  fixedScopeDialog = el('dialog', {id:'fixedSyncScopeDialog'}, form);
  fixedScopeDialog.setAttribute('aria-labelledby', 'fixedSyncScopeTitle');
  document.body.append(fixedScopeDialog);
  fixedScopeDialog._rangeRadio = rangeRadio;
  fixedScopeDialog._rangeValue = rangeValue;
  return fixedScopeDialog;
 }
 function chooseFixedScope(range) {
  const dialog = getFixedScopeDialog();
  dialog._rangeValue.textContent = `Frame tool ${range.a}→${range.b}`;
  dialog._rangeRadio.checked = true;
  dialog.returnValue = '';
  return new Promise(resolve => {
   dialog.addEventListener('close', () => {
    resolve(dialog.returnValue === 'apply'
     ? document.querySelector('input[name="fixedSyncScope"]:checked')?.value || null
     : null);
   }, {once:true});
   dialog.showModal();
  });
 }
 async function toggleTrackFixed() {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject(), id = selected;
  if (!trackOf(id)) { status('Chọn một ID trước khi bật hoặc tắt Fixed', true); return; }
  const range = bulkRangeValues();
  if (!range) { status('Phạm vi frame không hợp lệ', true); return; }
  const trackFrames = trackOf(id)?.frames || [];
  const rangeTargets = trackFrames.filter(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return index >= manifest.frame_order.indexOf(range.start) && index <= manifest.frame_order.indexOf(range.end);
  }) || [];
  const enable = !trackFixedInRange(id, range);
  if (!enable && !rangeTargets.length) { status('ID này không có frame trong phạm vi đã chọn', true); return; }
  if (enable && !o) { status('Chọn ID có box ở frame hiện tại trước khi bật Fixed', true); return; }
  const scope = enable ? await chooseFixedScope(range) : 'range';
  if (enable && !scope) return;
  const fullTrack = scope === 'whole';
  const targets = fullTrack ? trackFrames : rangeTargets;
  if (enable && !targets.length) { status('ID này không có frame trong phạm vi đã chọn', true); return; }
  if (!await flushOk()) return;
  const sceneId = manifest.id, frame = current.frame, beforeObjects = snap(), beforeFixedTracks = [...annotationFixedTracks], beforeFixedRanges = Object.fromEntries(annotationFixedRanges);
  try {
   const request = fullTrack
    ? {scene_id:sceneId, track_id:id, action:'fixed', frame:current.frame, fixed:true}
    : {scene_id:sceneId, track_id:id, action:'fixed_range', frame:current.frame,
       start:range.start, end:range.end, fixed:enable};
   const result = await api('/api/track', request);
   if (manifest?.id !== sceneId) return;
   applyFixedState(result);
   applyTrackResult(id, result);
   let keyError = null;
   if (enable && result.frames.length) {
    try { await persistKeyFrames(id, result.frames, true); }
    catch (error) { keyError = error; }
   }
   await reloadFrame();
   const historyChange = {
    sceneId,
    before:result.history.before.map(item => ({frame:item.frame, instances:annotationItems(item.objects)})),
    after:result.history.after.map(item => ({frame:item.frame, instances:annotationItems(item.objects)})),
    beforeKeys:[], afterKeys:[], beforeFixedTracks, beforeFixedRanges,
    afterFixedTracks:result.fixed_tracks, afterFixedRanges:result.fixed_ranges,
    beforeSelected:id, afterSelected:id, trackAction:fullTrack ? 'fixed' : 'fixed_range', trackId:id,
    historyLabel:enable
     ? fullTrack ? 'Bật đồng bộ kích thước toàn folder' : 'Bật đồng bộ kích thước trong phạm vi'
     : 'Tắt đồng bộ kích thước trong phạm vi',
   };
   pushUndo(beforeObjects, historyChange.historyLabel);
   batchTrackingUndoSnapshots.set(beforeObjects, historyChange);
   completeUndo(beforeObjects, historyChange.historyLabel, snap(), current.frame, selected);
   recordHistoryEvent(
    enable ? `Bật Fixed ID ${trackOf(id)?.label || id}` : `Tắt Fixed ID ${trackOf(id)?.label || id}`,
    {before:beforeObjects, after:snap(), frame, selectedId:id, counts:{add:0,edit:0,delete:0}},
   );
   if (keyError) status(`Fixed đã bật nhưng không lưu được Key: ${keyError.message}`, true);
   else status(enable
    ? `Đồng bộ kích thước bật cho ID ${trackOf(id)?.label || id} (${result.frames.length} frame${fullTrack ? ' · toàn folder' : ` · ${range.a}→${range.b}`}) ✓`
    : `Đồng bộ kích thước tắt cho ID ${trackOf(id)?.label || id} ✓`);
  } catch (error) {
   status(`Không cập nhật được Fixed: ${error.message}`, true);
   updatePanel();
  }
 }
 async function changeClass(name) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked() || geometryBlocked(name))) { updatePanel(); return; }
  const o = activeObject(), track = trackOf(selected);
  if (!o) {
   if (!track || track.class === name) return;
   const n = track.frames.length;
   if (!confirm(`Đổi class của ID ${track.label}: ${track.class} → ${name} cho TOÀN BỘ ${n} frame?\nCác thuộc tính cùng tên và cùng loại được hỗ trợ ở class mới sẽ được giữ lại; thuộc tính không tương thích sẽ bị xóa.`)) { updatePanel(); return; }
   await trackAction('class', {class_name:name}, `Đã đổi class ID ${track.label} → ${name}`); return;
  }
  if (o.class === name) return;
  if (!o.raw) { // box mới chưa lưu: đổi ngay trong bộ nhớ
   mutate(() => { o.class = name; o.color = classByName(name)?.color || o.color; o.classValues = []; o.attributes = {}; o._dirty = true; const t = trackOf(o.id); if (t) { t.class = name; t.color = o.color; } });
   return;
  }
  const t = trackOf(o.id), n = t ? t.frames.length : 1;
  if (!confirm(`Đổi class của ID ${o.label}: ${o.class} → ${name} cho TOÀN BỘ ${n} frame?\nCác thuộc tính cùng tên và cùng loại được hỗ trợ ở class mới sẽ được giữ lại; thuộc tính không tương thích sẽ bị xóa.`)) { updatePanel(); return; }
  await trackAction('class', {class_name:name}, `Đã đổi class ID ${o.label} → ${name}`);
 }

 // ---------- thuộc tính (từ ontology) ----------
 function attrModel(o) {
  const cls = ontoClass(o.class);
  const list = o.classValues ?? o.raw?.classValues ?? [];
  const knownNames = new Set();
  const build = defs => (defs || []).map(a => {
   knownNames.add(a.name);
   const value = list.find(x => x.name === a.name)?.value ?? '';
   const selected = (a.options || []).find(option => option.name === value);
   return {
    name:a.name, type:a.type || 'RADIO',
    options:(a.options || []).map(x => x.name ?? x.alias).filter(Boolean),
    value, children:build(a.attributes), optionChildren:build(selected?.attributes),
   };
  });
  const defs = build(cls?.attributes);
  for (const v of list) if (v?.name && !knownNames.has(v.name)) defs.push({name:v.name, type:v.type || 'RADIO', options:[], extra:true});
  return defs;
 }
 function setAttr(o, m, value) {
  mutate(() => {
   const list = (o.classValues ?? o.raw?.classValues ?? []).map(x => ({...x})), i = list.findIndex(x => x.name === m.name);
   if (value === '' || value == null) { if (i >= 0) list.splice(i, 1); }
   else if (i >= 0) list[i] = {...list[i], value};
   else list.push({name:m.name, type:m.type, value});
   o.classValues = list; o.attributes = Object.fromEntries(list.map(x => [x.name, x.value])); o._dirty = true;
  });
 }
 function flattenAttrModel(models) {
  const flattened = new Map();
  const visit = items => {
   for (const item of items || []) {
    if (!flattened.has(item.name)) flattened.set(item.name, item);
    visit(item.children); visit(item.optionChildren);
   }
  };
  visit(models);
  return [...flattened.values()];
 }
 async function applyAllAttrs() {
  const o = activeObject(); if (!o) { status('Chọn box cần copy ở frame hiện tại', true); return; }
  const rng = rangeValues(); if (!rng) { status('Phạm vi frame không hợp lệ', true); return; }
  const values = flattenAttrModel(attrModel(o)).map(m => ({name:m.name, type:m.type, value:m.value === '' ? null : m.value}));
  if (!values.length) { status('Class này không có thuộc tính để copy', true); return; }
  const targets = trackOf(selected)?.frames.filter(frame => frame >= rng.start && frame <= rng.end) || [];
  if (!targets.length) { status('ID này không có frame trong phạm vi đã chọn', true); return; }
  if (!confirm(`Sao chép toàn bộ ${values.length} thuộc tính của ID ${o.label} cho ${targets.length} frame (${rng.a}→${rng.b})?\nThuộc tính ở các frame này sẽ bị ghi đè.`)) return;
  await trackAction('values', {values, start:rng.start, end:rng.end}, `Đã áp toàn bộ thuộc tính cho frame ${rng.a}→${rng.b}`);
 }
 async function applyOneAttr(o, m) {
  if (!o || !m?.name) { status('Chọn box cần copy ở frame hiện tại', true); return; }
  const rng = rangeValues(); if (!rng) { status('Phạm vi frame không hợp lệ', true); return; }
  const targets = trackOf(selected)?.frames.filter(frame => frame >= rng.start && frame <= rng.end) || [];
  if (!targets.length) { status('ID này không có frame trong phạm vi đã chọn', true); return; }
  if (!confirm(`Sao chép thuộc tính "${m.name}" của ID ${o.label} cho ${targets.length} frame (${rng.a}→${rng.b})?\nGiá trị thuộc tính ở các frame này sẽ bị ghi đè.`)) return;
  const value = m.value === '' ? null : m.value;
  await trackAction('values', {values:[{name:m.name, type:m.type, value}], start:rng.start, end:rng.end}, `Đã áp "${m.name}" cho frame ${rng.a}→${rng.b}`);
 }
 function renderAttrs() {
  const box = ui.attrBox; box.replaceChildren();
  box.append(el('div', {className:'annotationAttributeRangeTitle', textContent:'Phạm vi áp dụng (frame tool)'}), ui.rangeRow);
  const o = activeObject();
  if (!o) { box.append(el('div', {textContent:'(chọn một box để sửa thuộc tính)'})); return; }
  const model = attrModel(o);
  if (!model.length) { box.append(el('div', {textContent:'Class này không có thuộc tính.'})); return; }
  const copyAll = btn('Copy tất cả thuộc tính → phạm vi', applyAllAttrs, 'Áp tất cả thuộc tính của ID đang chọn cho các frame trong phạm vi bên dưới');
  copyAll.className = 'annotationCopyAttributes';
  box.append(copyAll);
  const renderAttribute = (m, host, depth = 0) => {
   const row = el('div'); row.style.cssText = 'display:flex;flex-direction:column;gap:2px;margin-bottom:4px;';
   row.className = 'ontologyAttributeValue'; row.style.setProperty('--attribute-depth', depth);
   const head = el('div'); head.style.cssText = 'display:flex;align-items:center;gap:4px;';
   const name = rawEl('span', {textContent:m.name}); name.style.cssText = 'word-break:break-all;';
   const copyOne = btn('→', () => applyOneAttr(o, m), `Sao chép thuộc tính ${m.name} từ frame hiện tại đến phạm vi đã chọn`);
   copyOne.className = 'annotationCopyAttribute';
   copyOne.setAttribute('aria-label', `Sao chép thuộc tính ${m.name} đến phạm vi frame`);
   head.append(name, copyOne);
   let ctl;
   if (m.options.length > 0 && m.type === 'RADIO') {
    ctl = el('div', {className:'annotationAttributeOptions'});
    const values = m.options.includes(m.value) || m.value === '' ? m.options : [...m.options, m.value];
    const options = [{value:'', label:'—'}, ...values.map(value => ({value, label:value}))];
    for (const option of options) {
     const radio = el('input', {type:'radio', name:'annotation-attribute-' + m.name, value:option.value, checked:m.value === option.value});
     radio.onchange = () => { if (radio.checked) setAttr(o, m, radio.value); };
     const label = el('label', {className:m.value === option.value ? 'selected' : ''}); label.append(radio, rawEl('span', {textContent:option.label})); ctl.append(label);
    }
   } else if (m.options.length) {
    ctl = el('select'); ctl.style.cssText = inputCss;
    const opts = m.options.includes(m.value) || m.value === '' ? m.options : [...m.options, m.value];
    ctl.append(el('option', {value:'', textContent:'—'}), ...opts.map(v => el('option', {value:v, textContent:v})));
    ctl.value = m.value; ctl.onchange = () => setAttr(o, m, ctl.value);
   } else { ctl = el('input', {value:String(m.value), disabled:true}); ctl.style.cssText = inputCss; }
   row.append(head, ctl);
   const nested = el('div', {className:'annotationAttributeChildren'});
   for (const child of m.children || []) renderAttribute(child, nested, depth + 1);
   for (const child of m.optionChildren || []) renderAttribute(child, nested, depth + 1);
   if (nested.childNodes.length) row.append(nested);
   host.append(row);
  };
  for (const m of model) renderAttribute(m, box);
 }

 // [PHASE:P6] Local ontology editor with safe save, import and export.
 function buildOntologyEditor() {
  const dialog = el('dialog', {className:'ontologyDialog'});
  const title = el('div', {className:'ontologyManagerTitle'}, el('strong', {textContent:'Quản lý Ontology'}));
  const statusLine = el('div', {className:'ontologyManagerStatus', textContent:'Thay đổi chưa được lưu.'});
  const content = el('div', {className:'ontologyManagerContent'});
  const classList = el('nav', {className:'ontologyClassList'});
  const editorPane = el('section', {className:'ontologyClassEditor'});
  const toolbar = el('div', {className:'ontologyToolbar'});
  const fileInput = el('input', {type:'file', accept:'application/json,.json'});
  fileInput.hidden = true;
  const close = btn('×', () => {
   if (!hasChanges || confirm('Đóng và bỏ các thay đổi ontology chưa lưu?')) dialog.close();
  }, 'Đóng');
  title.append(close);
  content.append(classList, editorPane);
  dialog.append(title, toolbar, content, statusLine, fileInput);
  document.body.append(dialog);
  let draft = structuredClone(ontology), activeId = draft.classes[0]?.id, hasChanges = false;
  dialog.hasUnsavedChanges = () => hasChanges;
  const selectedClass = () => draft.classes.find(cls => String(cls.id) === String(activeId));
  const markUnsaved = () => { hasChanges = true; statusLine.textContent = 'Có thay đổi chưa lưu. Box hiện có không bị đổi.'; };

  const addClass = btn('+ Class', () => {
   const ids = draft.classes.map(cls => Number(cls.id)).filter(Number.isSafeInteger);
   const cls = {id:Math.max(0, ...ids) + 1, name:'New_class', color:'#FFFFFF', toolType:'CUBOID', toolOptions:{}, attributes:[], tags:[]};
   draft.classes.push(cls); activeId = cls.id; markUnsaved(); render();
  });
  const importButton = btn('Nhập JSON', () => fileInput.click());
  const exportButton = btn('Xuất JSON', () => {
   const file = new Blob([JSON.stringify(draft, null, 2)], {type:'application/json'});
   const url = URL.createObjectURL(file), link = el('a', {href:url, download:'ontology.json'});
   document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  });
  const saveButton = btn('Lưu dùng chung', saveDraft, 'Lưu ontology trên máy này để dùng cho mọi scene');
  toolbar.append(addClass, importButton, exportButton, saveButton);

  function renderClassList() {
   classList.replaceChildren();
   for (const cls of draft.classes) {
    const item = btn('', () => { activeId = cls.id; render(); });
    item.className = 'ontologyClassChoice' + (String(cls.id) === String(activeId) ? ' selected' : '');
    const swatch = el('i'); swatch.style.backgroundColor = cls.color;
    item.append(swatch, rawEl('span', {textContent:cls.name})); classList.append(item);
   }
  }
  function newAttribute() {
   return {id:crypto.randomUUID(), name:'New_attribute', type:'RADIO', version:1, attributeType:'GENERAL', required:false, options:[], attributes:[]};
  }
  function addAttributeButton(attributes, host) {
   host.append(btn('+ Thuộc tính', () => { attributes.push(newAttribute()); markUnsaved(); render(); }));
  }
  function renderAttributes(attributes, host) {
   for (const attribute of attributes) {
    const card = el('div', {className:'ontologyAttributeCard'});
    const row = el('div', {className:'ontologyAttributeRow'});
    const name = el('input', {value:attribute.name});
    name.setAttribute('aria-label', 'Tên thuộc tính');
    name.oninput = () => { attribute.name = name.value; markUnsaved(); };
    const type = el('select');
    type.setAttribute('aria-label', 'Loại thuộc tính');
    const typeValue = attribute.type || 'RADIO';
    const typeOptions = [...new Set(['RADIO', 'LIST', ...(typeValue === 'DROPDOWN' ? ['DROPDOWN'] : [])])];
    type.append(...typeOptions.map(value => el('option', {value, textContent:value === 'RADIO' ? 'Radio' : 'List'})));
    type.value = typeValue;
    type.onchange = () => { attribute.type = type.value; markUnsaved(); };
    const remove = btn('Xóa', () => {
     if (!confirm(`Xóa thuộc tính "${attribute.name}" và các giá trị/con của nó?`)) return;
     attributes.splice(attributes.indexOf(attribute), 1); markUnsaved(); render();
    });
    row.append(name, type, remove); card.append(row);
    const options = attribute.options ||= [], defaultChecks = new Map();
    for (const option of options) {
     option.id ||= crypto.randomUUID();
     const optionRow = el('div', {className:'ontologyOptionRow'});
     const optionName = el('input', {value:option.name || option.alias || ''});
     optionName.setAttribute('aria-label', 'Giá trị thuộc tính');
     optionName.oninput = () => { option.name = optionName.value; option.alias = optionName.value; markUnsaved(); };
     const defaultLabel = el('label', {className:'ontologyDefaultValue'});
     const defaultCheck = el('input', {type:'checkbox', checked:!!option.checked});
     defaultChecks.set(option, defaultCheck);
     defaultCheck.onchange = () => {
      option.checked = defaultCheck.checked;
      if (option.checked) for (const sibling of options) if (sibling !== option) sibling.checked = false;
      for (const [sibling, control] of defaultChecks) control.checked = !!sibling.checked;
      markUnsaved();
     };
     defaultLabel.append(defaultCheck, document.createTextNode(' Default'));
     const removeOption = btn('×', () => { options.splice(options.indexOf(option), 1); markUnsaved(); render(); });
     optionRow.append(optionName, defaultLabel, removeOption); card.append(optionRow);
     const conditional = el('div', {className:'ontologyNestedAttributes'}), conditionalChildren = option.attributes ||= [];
     renderAttributes(conditionalChildren, conditional); addAttributeButton(conditionalChildren, conditional); card.append(conditional);
    }
    card.append(btn('+ Giá trị', () => {
     options.push({id:crypto.randomUUID(), name:'New_value', alias:'New_value', checked:false, attributes:[]});
     markUnsaved(); render();
    }));
    const children = attribute.attributes ||= [];
    if (children.length) {
     const nested = el('div', {className:'ontologyNestedAttributes'});
     renderAttributes(children, nested); card.append(nested);
    }
    addAttributeButton(children, card); host.append(card);
   }
  }
  function render() {
   renderClassList(); editorPane.replaceChildren();
   const cls = selectedClass();
   if (!cls) { editorPane.append(el('div', {textContent:'Chưa có class. Hãy thêm class mới.'})); return; }
   const name = el('input', {value:cls.name}); name.setAttribute('aria-label', 'Tên class');
   name.oninput = () => { cls.name = name.value; renderClassList(); markUnsaved(); };
   const color = el('input', {type:'color', value:cls.color}); color.setAttribute('aria-label', 'Màu class');
   color.oninput = () => { cls.color = color.value.toUpperCase(); renderClassList(); markUnsaved(); };
   const fields = el('div', {className:'ontologyClassFields'});
   fields.append(el('label', {textContent:'Class'}), name, el('label', {textContent:'Màu'}), color);
   const toggle = el('input', {type:'checkbox', checked:!!cls.attributes?.length});
   toggle.onchange = () => {
    if (!toggle.checked && cls.attributes?.length && !confirm('Tắt thuộc tính sẽ xóa toàn bộ thuộc tính của class này. Tiếp tục?')) {
     toggle.checked = true; return;
    }
    cls.attributes = toggle.checked ? (cls.attributes?.length ? cls.attributes : [newAttribute()]) : [];
    markUnsaved(); render();
   };
   const toggleLabel = el('label', {className:'ontologyAttributeToggle'});
   toggleLabel.append(toggle, document.createTextNode(' Class có thuộc tính'));
   const attrs = el('div', {className:'ontologyAttributeTree'});
   if (toggle.checked) { renderAttributes(cls.attributes ||= [], attrs); addAttributeButton(cls.attributes, attrs); }
   const removeClass = btn('Xóa class', () => {
    if (!confirm(`Xóa class "${cls.name}" khỏi ontology? Box đã lưu không bị xóa.`)) return;
    draft.classes.splice(draft.classes.indexOf(cls), 1); activeId = draft.classes[0]?.id; markUnsaved(); render();
   });
   editorPane.append(fields, toggleLabel, attrs, removeClass);
  }
  async function saveDraft() {
   try {
    const saved = await api('/api/ontology', {ontology:draft});
    draft = structuredClone(saved); activeId = draft.classes[0]?.id; hasChanges = false;
    ontology.classes = draft.classes;
    const colors = new Map(draft.classes.map(cls => [cls.name, cls.color]));
    for (const track of manifest?.tracks || []) if (colors.has(track.class)) track.color = colors.get(track.class);
    for (const object of current?.objects || []) if (colors.has(object.class)) object.color = colors.get(object.class);
    statusLine.textContent = 'Đã lưu ontology dùng chung trên máy này.';
    render(); ui.classSignature = ''; updatePanel(); buildClasses(); drawBoxes();
   } catch (error) { statusLine.textContent = 'Không lưu được: ' + error.message; }
  }
  fileInput.onchange = async () => {
   const file = fileInput.files?.[0]; if (!file) return;
   try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported?.classes) || !imported.classes.length) throw Error('File phải có danh sách classes');
    if (!confirm('Nạp file này thay cho bản ontology đang chỉnh? Hãy lưu để áp dụng.')) return;
    draft = imported; activeId = draft.classes[0]?.id; hasChanges = true;
    statusLine.textContent = `Đã nạp ${file.name}. Hãy kiểm tra rồi bấm Lưu dùng chung.`; render();
   } catch (error) { statusLine.textContent = 'Không đọc được ontology: ' + error.message; }
   finally { fileInput.value = ''; }
  };
  dialog.addEventListener('cancel', event => { if (hasChanges && !confirm('Đóng và bỏ các thay đổi ontology chưa lưu?')) event.preventDefault(); });
  dialog.addEventListener('close', () => {
   draft = structuredClone(ontology); activeId = draft.classes[0]?.id; hasChanges = false;
   statusLine.textContent = 'Thay đổi chưa được lưu.'; render();
  });
  render(); return dialog;
 }

 // ---------- thao tác box ----------
 function planePoint(e, z) {
  const r = renderer.domElement.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = -(e.clientY - r.top) / r.height * 2 + 1;
  const a = vec(x, y, -1).unproject(camera), b = vec(x, y, 1).unproject(camera), t = (z - a.z) / (b.z - a.z);
  if (!Number.isFinite(t) || t <= 0) return null;
  return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, z];
 }
 function groundZ() {
  const a = cloud?.geometry.getAttribute('position'); if (!a) return 0;
  const stride = Math.max(1, Math.floor(a.count / 5000)), zs = [];
  for (let i = 0; i < a.count; i += stride) zs.push(a.getZ(i));
  zs.sort((p, q) => p - q); return zs[Math.floor(zs.length * .02)] ?? 0;
 }
 function defaultClassValues(attributes, values = []) {
  for (const attribute of attributes || []) {
   const selectedOption = (attribute.options || []).find(option => option.checked);
   if (selectedOption) values.push({name:attribute.name, type:attribute.type || 'RADIO', value:selectedOption.name});
   defaultClassValues(attribute.attributes, values);
   if (selectedOption) defaultClassValues(selectedOption.attributes, values);
  }
  return values;
 }
 // [PHASE:P6] Build measured footprints and require a class before creating an annotation.
 function dragFootprint(start, end) {
  const dx = end[0] - start[0], dy = end[1] - start[1];
  return {center:[(start[0] + end[0]) / 2, (start[1] + end[1]) / 2], length:Math.abs(dx), width:Math.abs(dy), yaw:0, groundZ:start[2]};
 }
 function threePointFootprint(start, end, widthPoint) {
  const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < .1) return null;
  const nx = -dy / length, ny = dx / length, width = (widthPoint[0] - start[0]) * nx + (widthPoint[1] - start[1]) * ny;
  return {center:[(start[0] + end[0]) / 2 + nx * width / 2, (start[1] + end[1]) / 2 + ny * width / 2], length, width:Math.abs(width), yaw:Math.atan2(dy, dx), groundZ:start[2]};
 }
 function threePointPreviewSegments(points, cursor) {
  if (!points.length || !cursor) return [];
  if (points.length === 1) return [[points[0], cursor]];
  const start = points[0], end = points[1], dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
  if (length < .1) return [[start, end]];
  const nx = -dy / length, ny = dx / length, signedWidth = (cursor[0] - start[0]) * nx + (cursor[1] - start[1]) * ny;
  return [[start, end], [end, [end[0] + nx * signedWidth, end[1] + ny * signedWidth, end[2]]]];
 }
 function dragPreviewSegments(start, end) {
  const a = [start[0], start[1], start[2]], b = [end[0], start[1], start[2]], c = [end[0], end[1], start[2]], d = [start[0], end[1], start[2]];
  return [[a,b],[b,c],[c,d],[d,a]];
 }
 function updateDrawingPreview(segments) {
  if (!drawPreview) {
   drawPreview = new E.Group(); drawPreview.renderOrder = 20; world.add(drawPreview);
  }
  while (drawPreview.children.length > segments.length) {
   const line = drawPreview.children.at(-1); drawPreview.remove(line); line.geometry.dispose(); line.material.dispose();
  }
  segments.forEach((segment, index) => {
   let line = drawPreview.children[index];
   if (!line) {
    line = new E.LineSegments(new E.BufferGeometry(), new E.LineBasicMaterial({color:'#69e8ff',depthTest:false,depthWrite:false}));
    line.renderOrder = 20; drawPreview.add(line);
   }
   line.geometry.setFromPoints(segment.map(point => vec(...point)));
   line.geometry.computeBoundingSphere();
  });
 }
 function clearDrawingPreview() {
  if (!drawPreview) return;
  world.remove(drawPreview);
  for (const line of drawPreview.children) { line.geometry.dispose(); line.material.dispose(); }
  drawPreview.clear(); drawPreview = null;
 }
 function cancelPendingDrawing() {
  pendingFootprint = null; armed = false; drawPoints = []; drawPointer = null; clearDrawingPreview();
  ui.classPalette.classList.remove('pendingDrawing'); ui.cancelDrawing.hidden = true;
  status('Đã hủy vẽ.'); updatePanel();
 }
 function requestClassForFootprint(footprint) {
  if (![footprint.length, footprint.width].every(Number.isFinite) || footprint.length < .1 || footprint.width < .1) {
   status('Chiều dài và chiều rộng phải lớn hơn 0,1 m.', true); return;
  }
  const classes = allClasses().filter(cls => cls.name);
  if (!classes.length) { status('Chưa có class trong ontology. Hãy tạo class trước khi vẽ.', true); return; }
  pendingFootprint = {...footprint, frame:current.frame}; armed = false; drawPoints = []; drawPointer = null; clearDrawingPreview();
  ui.detailsVisible = true; ui.root.hidden = false; ui.cancelDrawing.hidden = false; ui.classPalette.classList.add('pendingDrawing');
  ui.hint.textContent = 'Chọn class trong bảng Annotation để hoàn tất tạo box. Nhấn Esc để hủy.';
  updatePanel();
  ui.classPalette.scrollIntoView({block:'nearest'});
 }
 function createAt(footprint, name) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked(name))) return;
  if (!current || current.frame !== footprint.frame) { status('Frame đã thay đổi; hãy vẽ lại box ở frame hiện tại.', true); return; }
  const cls = classByName(name), defaults = sizeFor(name);
  if (![footprint.length, footprint.width, defaults[2]].every(Number.isFinite) || footprint.length < .1 || footprint.width < .1) {
   status('Chiều dài và chiều rộng phải lớn hơn 0,1 m.', true); return;
  }
  const size = [round(footprint.length, 3), round(footprint.width, 3), defaults[2]];
  const classValues = defaultClassValues(ontoClass(name)?.attributes);
  const o = {id:crypto.randomUUID(), label:nextLabel(), frame:current.frame, class:name, color:cls?.color || '#ffffff', size, center:[footprint.center[0], footprint.center[1], footprint.groundZ + size[2] / 2], rotation:[0, 0, footprint.yaw], attributes:Object.fromEntries(classValues.map(value => [value.name, value.value])), classValues, raw:null, constraints:{}, _dirty:true};
  mutate(() => { current.objects.push(o); });
  selectTrack(o.id, false);
 }
 function deleteSelected() {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject(); if (!o) return;
  const hasOtherFrames = trackOf(o.id)?.frames.some(frame => frame !== current.frame);
  mutate(() => {
   current.objects = current.objects.filter(x => x.id !== o.id);
   if (!hasOtherFrames) selected = null;
  });
 }
 function deleteObjectsInCurrentFrame() {
  if (!editing || window.annotationReadOnly === true || !manifest || !current) return;
  const objects = current.objects.slice();
  if (!objects.length) {
   status(window.I18n?.translate('Khung vàng không có đối tượng để xóa') || 'Khung vàng không có đối tượng để xóa', true);
   return;
  }
  if (globalThis.AnnotationClassLocks) {
   for (const object of objects) if (geometryBlocked(trackOf(object.id))) return;
  }
  const message = window.I18n?.translate('Xóa toàn bộ đối tượng ở frame hiện tại') || 'Xóa toàn bộ đối tượng ở frame hiện tại';
  if (!window.confirm(`${message}? (${objects.length})`)) return;
  const ids = new Set(objects.map(object => object.id));
  const changedFrame = mutate(() => {
   current.objects = current.objects.filter(object => !ids.has(object.id));
   if (ids.has(selected)) selected = null;
  });
  if (changedFrame) status(`Đã xóa ${objects.length} đối tượng ở frame hiện tại ✓`);
 }
 async function deleteObjectsInFolder(className = null) {
  if (!editing || window.annotationReadOnly === true || !manifest) return;
  if (globalThis.AnnotationClassLocks) {
   const ids = className
    ? manifest.tracks.filter(track => track.class === className).map(track => track.id)
    : manifest.tracks.map(track => track.id);
   for (const id of ids) {
    if (geometryBlocked(trackOf(id))) return;
   }
  }
  const count = className
   ? manifest.tracks.filter(track => track.class === className).reduce((sum, track) => sum + (track.frames?.length || 0), 0)
   : manifest.tracks.reduce((sum, track) => sum + (track.frames?.length || 0), 0);
  const messageText = className
   ? `${window.I18n?.translate('Xóa toàn bộ class trong folder')||'Xóa toàn bộ class trong folder'}: ${className}?`
   : `${window.I18n?.translate('Xóa toàn bộ đối tượng trong folder')||'Xóa toàn bộ đối tượng trong folder'}?`;
  if (!window.confirm(messageText)) return;
  if (!await flushOk()) return;
  fixedHistoryBusy = true;
  updatePanel();
  try {
   const beforeSnapshot = snap();
   const result = await api('/api/annotation/bulk-delete', {
    scene_id:manifest.id,
    class_name:className,
   });
   if (manifest?.id !== result.scene_id) return;
   manifest.tracks = result.tracks || [];
   selected = null;
   interpolationManifest = null;
   await reloadFrame();
   completeUndo(beforeSnapshot, className ? 'Xóa toàn bộ class trong folder' : 'Xóa toàn bộ đối tượng trong folder');
   buildClasses();
   updateTimeline();
   status(className
    ? `Đã xóa class ${className} trong toàn bộ folder ✓`
    : 'Đã xóa toàn bộ đối tượng trong folder ✓');
  } catch (error) {
   status(`Không thể xóa trong folder: ${error.message}`, true);
  } finally {
   fixedHistoryBusy = false;
   updatePanel();
  }
 }
 function stageBulkDelete(sceneId, frameChanges, historyLabel) {
  const snapshot = snap(), beforeTracks = structuredClone(manifest.tracks);
  const keyPairs = new Map();
  for (const change of frameChanges) {
   for (const object of change.removedObjects) {
    const trackId = String(object.id);
    keyPairs.set(annotationKeyId(trackId,change.frame),{track_id:trackId,frame:change.frame});
   }
  }
  const beforeKeys = [...keyPairs.values()].map(item => ({
   ...item,key:annotationKeyValue(item.track_id,item.frame),
  }));
  const beforePendingKeys = [...keyPairs.values()].map(item => {
   const entry = pendingKeyWrites.get(annotationKeyId(item.track_id,item.frame));
   return {...item,entry:entry ? structuredClone(entry) : null};
  });
  const beforePending = frameChanges.map(item => {
   const entry = pendingFrameEdits.get(frameEditKey(sceneId,item.frame));
   return {frame:item.frame,entry:entry ? structuredClone(entry) : null};
  });
  const before = frameChanges.map(item => ({
   frame:item.frame,instances:annotationItems(item.beforeObjects),
  }));
  const operationVersion = ++version;
  for (const item of frameChanges) {
   const key = frameEditKey(sceneId,item.frame), objects = structuredClone(item.objects);
   pendingFrameEdits.set(key,{
    key,sceneId,frame:item.frame,version:operationVersion,objects,
    instances:annotationItems(objects),
   });
   for (const object of item.removedObjects) {
    const trackId = String(object.id);
    const savedKey = beforeKeys.find(state=>state.track_id===trackId&&state.frame===item.frame)?.key===true;
    pendingKeyWriteState(annotationKeyId(trackId,item.frame),sceneId,trackId,item.frame,false,savedKey);
   }
   if (current?.frame===item.frame) {
    current.objects=structuredClone(objects);
    dirty=false;
    computeFrameWarnings();
    refresh();
   }
  }
  const deletedFramesByTrack = new Map();
  for (const item of frameChanges) {
   for (const object of item.removedObjects) {
    const trackId = String(object.id);
    if (!deletedFramesByTrack.has(trackId)) deletedFramesByTrack.set(trackId,new Set());
    deletedFramesByTrack.get(trackId).add(item.frame);
   }
  }
  for (let index=manifest.tracks.length-1;index>=0;index--) {
   const track=manifest.tracks[index],deletedFrames=deletedFramesByTrack.get(String(track.id));
   if (!deletedFrames) continue;
   track.frames=(track.frames||[]).filter(frame=>!deletedFrames.has(frame));
   track.centers=(track.centers||[]).filter(item=>!deletedFrames.has(item.frame));
   track.samples=(track.samples||[]).filter(item=>!deletedFrames.has(item.frame));
   track.attribute_samples=(track.attribute_samples||[]).filter(item=>!deletedFrames.has(item.frame));
   rebuildAttributeChanges(track);
   if (!track.frames.length) manifest.tracks.splice(index,1);
  }
  const afterKeys = [...keyPairs.values()].map(item => ({
   ...item,key:annotationKeyValue(item.track_id,item.frame),
  }));
  const afterPendingKeys = [...keyPairs.values()].map(item => {
   const entry = pendingKeyWrites.get(annotationKeyId(item.track_id,item.frame));
   return {...item,entry:entry ? structuredClone(entry) : null};
  });
  const afterPending = frameChanges.map(item => ({
   frame:item.frame,entry:structuredClone(pendingFrameEdits.get(frameEditKey(sceneId,item.frame))),
  }));
  const after = frameChanges.map(item => ({
   frame:item.frame,instances:annotationItems(item.objects),
  }));
  const selectedWasRemovedHere = frameChanges.some(item =>
   item.frame===current?.frame&&item.removedObjects.some(object=>object.id===selected),
  );
  const beforeSelected=selected;
  if (selectedWasRemovedHere||selected&&!manifest.tracks.some(track=>track.id===selected)) selected=null;
  const change = {
   sceneId,trackAction:'objects',historyLabel,staged:true,
   before,after,beforeKeys,afterKeys,
   beforeDraft:frameChanges.map(item=>({frame:item.frame,objects:structuredClone(item.beforeObjects)})),
   afterDraft:frameChanges.map(item=>({frame:item.frame,objects:structuredClone(item.objects)})),
   beforePending,afterPending,beforePendingKeys,afterPendingKeys,
   beforeTracks,afterTracks:structuredClone(manifest.tracks),
   beforeSelected,afterSelected:selected,
  };
  pushUndo(snapshot,historyLabel);
  batchTrackingUndoSnapshots.set(snapshot,change);
  interpolationManifest=null;
  buildClasses();updateTimeline({indices:frameChanges.map(item=>manifest.frame_order.indexOf(item.frame))});
  updateInfo();updatePanel();scheduleTimelineWarningScan();scheduleSave();
  completeUndo(snapshot,historyLabel,snap(),current?.frame,selected);
  return frameChanges.reduce((total,item)=>total+item.removedObjects.length,0);
 }
 // [PHASE:P6] Buffer custom-range deletion and keep it undoable as one batch.
 async function deleteObjectsByScope({mode = 'all', scope = 'current', className = null, ids = [], start = null, end = null} = {}) {
  if (!editing || window.annotationReadOnly === true || !manifest || !current || fixedHistoryBusy) return false;
  if (!['all', 'class', 'id'].includes(mode) || !['current', 'custom'].includes(scope)) {
   status('Phạm vi xóa không hợp lệ', true); return false;
  }
  const selectedIds = new Set((Array.isArray(ids) ? ids : []).map(id => String(id).trim()).filter(Boolean));
  if (mode === 'class' && (typeof className !== 'string' || !className.trim())) {
   status('Vui lòng chọn class cần xóa', true); return false;
  }
  if (mode === 'id' && !selectedIds.size) {
   status('Nhập ít nhất một ID hợp lệ', true); return false;
  }
  const matches = object => mode === 'all'
   || (mode === 'class' && object.class === className)
   || (mode === 'id' && selectedIds.has(String(object.id)));
  if (scope === 'current') {
   const objects = current.objects.filter(matches);
   if (!objects.length) {
    status('Không có đối tượng phù hợp để xóa', true); return false;
   }
   if (globalThis.AnnotationClassLocks) {
    for (const object of objects) if (geometryBlocked(trackOf(object.id))) return false;
   }
   const description = mode === 'all' ? 'toàn bộ đối tượng'
    : mode === 'class' ? `class ${className}` : `${objects.length} ID`;
   const confirmText = window.I18n?.translate('Xác nhận xóa các đối tượng đã chọn?') || 'Xác nhận xóa các đối tượng đã chọn?';
   if (!window.confirm(`${confirmText}\n${description} · frame hiện tại (${objects.length})`)) return false;
   const idsToDelete = new Set(objects.map(object => object.id));
   const changedFrame = mutate(() => {
    current.objects = current.objects.filter(object => !idsToDelete.has(object.id));
    if (idsToDelete.has(selected)) selected = null;
   });
   if (changedFrame) status(`Đã xóa ${objects.length} đối tượng ở frame hiện tại ✓`);
   return changedFrame;
  }

  if (!Number.isInteger(start) || !Number.isInteger(end)
      || start < 1 || end < start || end > manifest.frame_order.length) {
   status('Khoảng frame cần xóa không hợp lệ', true); return false;
  }
  const frames = manifest.frame_order.slice(start - 1, end);
  const sceneId=manifest.id,startingVersion=version;
  fixedHistoryBusy = true; updatePanel();
  try {
   const frameChanges=[];
   for (const frame of frames) {
    let objects;
    if (current?.frame===frame) objects=structuredClone(current.objects);
    else {
     const pending=pendingFrameEdits.get(frameEditKey(sceneId,frame));
     if (pending) objects=structuredClone(pending.objects);
     else {
      const result=await api('/api/frame?id='+encodeURIComponent(sceneId)+'&frame='+encodeURIComponent(frame));
      objects=structuredClone(result.objects||[]);
     }
    }
    if (manifest?.id!==sceneId) throw new Error('Cảnh đã thay đổi; chưa xóa đối tượng.');
    const removedObjects=objects.filter(matches);
    if (removedObjects.length) {
     frameChanges.push({
      frame,beforeObjects:objects,removedObjects,
      objects:objects.filter(object=>!removedObjects.includes(object)),
     });
    }
   }
   if (version!==startingVersion) throw new Error('Dữ liệu vừa thay đổi; hãy thử lại thao tác xóa.');
   const count=frameChanges.reduce((total,item)=>total+item.removedObjects.length,0);
   if (!count) {
    status('Không có đối tượng phù hợp trong phạm vi frame đã chọn',true); return false;
   }
   if (globalThis.AnnotationClassLocks) {
    for (const item of frameChanges) {
     for (const object of item.removedObjects) {
      if (geometryBlocked(trackOf(object.id)||object)) return false;
     }
    }
   }
   const description=mode==='all'?'toàn bộ đối tượng'
    :mode==='class'?`class ${className}`:`${selectedIds.size} ID`;
   const confirmText=window.I18n?.translate('Xác nhận xóa các đối tượng trong khoảng frame?')||'Xác nhận xóa các đối tượng trong khoảng frame?';
   if (!window.confirm(`${confirmText}\n${description} · frame ${start}-${end} (${count} tag)`)) return false;
   cacheCurrentEdit();
   const removedCount=stageBulkDelete(sceneId,frameChanges,'Xóa đối tượng theo phạm vi');
   status(`Đã xóa ${removedCount} đối tượng trong ${frameChanges.length} frame · chưa lưu`);
   return true;
  } catch (error) {
   status(`Không thể xóa theo phạm vi: ${error.message}`, true);
   return false;
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 // [PHASE:P6] Resize each box-local axis around its independently selected anchor.
 const sizeAnchors = {L:0, W:0, H:0};
 function anchoredSizeGeometry(o, key, value, sizeIndex) {
  const delta = value - o.size[sizeIndex], localOffset = [0, 0, 0];
  localOffset[sizeIndex] = -sizeAnchors[key] * delta / 2;
  const worldOffset = trackingEulerOffset(o, localOffset);
  return {
   center:o.center.map((coordinate, index) => round(coordinate + worldOffset[index], 3)),
   size:o.size.map((dimension, index) => index === sizeIndex ? value : dimension),
  };
 }
 async function applyFixedGeometry(o, geometry, messages) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  if (fixedHistoryBusy) return false;
  const id = o.id, sceneId = manifest.id, frame = current.frame;
  fixedHistoryBusy = true; updatePanel();
  try {
   await flush();
   if (manifest?.id !== sceneId) return false;
   if (hasUnsavedEdits()) { status(messages.unsaved, true); return false; }
   const before = current.objects.find(object => object.id === id);
   if (!before || current.frame !== frame) throw new Error(messages.stale);
   const pre = snap(), beforeCenter = before.center.slice(), beforeSize = before.size.slice();
   const result = await api('/api/track', {
    scene_id:sceneId, track_id:id, action:'fixed_transform',
     frame, center:geometry.center, size:geometry.size,
   });
   if (manifest?.id !== sceneId) return false;
   fixedUndoSnapshots.set(pre, {
    id, frame, beforeCenter, beforeSize,
    afterCenter:geometry.center, afterSize:geometry.size, frames:result.frames,
   });
   pushUndo(pre, `Đồng bộ Fixed ID ${trackOf(id)?.label || id}`);
   dirty = false;
   if (current.frame === frame) {
    current.objects = result.objects;
    for (const object of current.objects) object._dirty = false;
   }
   applyTrackResult(id, result);
   let keyError = null;
   try { await persistKeyFrames(id, result.frames, true); }
   catch (error) { keyError = error; }
   if (current.frame === frame) refresh();
   else await reloadFrame();
   completeUndo(pre, `Đồng bộ Fixed ID ${trackOf(id)?.label || id}`);
   if (keyError) status(`${messages.keyFailure}: ${keyError.message}`, true);
   else status(`${messages.success} ID ${trackOf(id)?.label || id} ở ${result.frames.length} frame ✓`);
   return !keyError;
  } catch (error) {
   if (manifest?.id === sceneId) {
    try { await reloadFrame(); }
    catch (reloadError) { status(`${messages.failure}: ${error.message}; tải lại frame cũng thất bại: ${reloadError.message}`, true); return false; }
    status(`${messages.failure}: ${error.message}`, true);
   }
   return false;
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 async function applyFixedSizeField(o, key, geometry) {
  await applyFixedGeometry(o, geometry, {
   success:`Đã cập nhật ${key} Fixed`,
   unsaved:'Không lưu được thay đổi hiện tại; chưa áp dụng Fixed cho các frame khác.',
   stale:'Frame hoặc đối tượng đã thay đổi; hãy nhập lại kích thước.',
   failure:'Không cập nhật được kích thước Fixed',
   keyFailure:'Đã cập nhật kích thước Fixed nhưng không lưu được Key',
  });
 }
 function applyField(key, raw, {skipFixedPropagation = false} = {}) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) { updatePanel(); return false; }
  const o = activeObject(), v = parseFloat(raw);
  if (!o || !Number.isFinite(v)) { updatePanel(); return false; }
  if (['L', 'W', 'H'].includes(key) && v <= 0) { status('Kích thước phải > 0', true); updatePanel(); return false; }
  const sizeIndex = {L:0, W:1, H:2}[key];
  let geometry;
  if (sizeIndex !== undefined) {
   geometry = anchoredSizeGeometry(o, key, v, sizeIndex);
   if (trackFixedAtFrame(o.id, current.frame) && !skipFixedPropagation) {
    void applyFixedSizeField(o, key, geometry);
    return true;
   }
  }
  mutate(() => {
   const i = {x:0, y:1, z:2}[key];
   if (i !== undefined) o.center[i] = v;
   else if (key === 'yaw') o.rotation[2] = normalizeAngle(v * Math.PI / 180);
   else if (key === 'pitch') o.rotation[1] = normalizeAngle(v * Math.PI / 180);
   else if (key === 'roll') o.rotation[0] = normalizeAngle(v * Math.PI / 180);
   else {
    o.center = geometry.center;
    o.size = geometry.size;
   }
   o._dirty = true;
  });
  return true;
 }
 function rotateSelected(axis, direction, degrees = 1, coalesceSnapshot = null) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  if (pitchRollLocked && (axis === 0 || axis === 1)) {
   status('Xoay Pitch/Roll đang bị khóa trong cảnh này.', true);
   return;
  }
  const o = activeObject();
  if (!o) { status('Chọn một box trong frame trước khi xoay', true); return; }
  return mutate(() => { const angle = o.rotation[axis] + direction * degrees * Math.PI / 180; o.rotation[axis] = normalizeAngle(angle); o._dirty = true; },coalesceSnapshot);
 }
 // [PHASE:P6] Keep the Roll shortcut direction aligned with its rear-view control.
 function rotationShortcutDirection(key, shift) {
  return shift ? (key === 'z' ? -1 : 1) : (key === 'z' ? 1 : -1);
 }
 const ROTATION_CONTROLS = {
  subTop:{axis:2, name:'Yaw', orientation:'horizontal', x:1, y:0, direction:-1},
  subSide:{axis:1, name:'Pitch', orientation:'vertical', x:0, y:1, direction:1},
   subRear:{axis:0, name:'Roll', orientation:'horizontal', x:1, y:0, direction:1},
 };
 function rotationDelta(config, from, to, center) {
  if (config.orientation === 'circular') {
   const before = Math.atan2(from.y - center.y, from.x - center.x), after = Math.atan2(to.y - center.y, to.x - center.x);
   let delta = after - before;
   if (delta > Math.PI) delta -= 2 * Math.PI;
   else if (delta < -Math.PI) delta += 2 * Math.PI;
   return delta * config.direction;
  }
  return ((to.x - from.x) * config.x + (to.y - from.y) * config.y) * config.direction * Math.PI / 180;
 }
 function addRotationControls(s) {
  const config = ROTATION_CONTROLS[s.id], control = el('div', {className:`subRotationControls ${config.orientation}`});
  control.title = `Kéo chuột để xoay ${config.name} liên tục`;
  control.setAttribute('role', 'group'); control.setAttribute('aria-label', `Kéo để xoay ${config.name}`);
  const track = el('span', {className:'subRotationTrack'}), thumb = el('span', {className:'subRotationThumb'});
  track.append(thumb); control.append(track); control.rotationThumb=thumb; s.el.append(control);
  return control;
 }
 function syncRotationControls(o) {
  for (const [viewId,control] of ui?.rotationControls || []) {
   const config=ROTATION_CONTROLS[viewId],angle=o?normalizeAngle(o.rotation[config.axis])*180/Math.PI:0;
   const position=Number((50+config.direction*angle/180*42).toFixed(2));
   if(config.orientation==='horizontal') control.rotationThumb.style.left=`${position}%`;
   else if(config.orientation==='vertical') control.rotationThumb.style.top=`${position}%`;
   else {
    const radians=(angle-90)*Math.PI/180;
    control.rotationThumb.style.left=`${(50+Math.sin(radians)*42).toFixed(2)}%`;
    control.rotationThumb.style.top=`${(50-Math.cos(radians)*42).toFixed(2)}%`;
   }
   control.title=`Kéo chuột để xoay ${config.name} liên tục`;
   control.setAttribute('aria-label',`Kéo để xoay ${config.name}: ${angle.toFixed(1)} độ`);
  }
 }
 function addRotationLock(s) {
  if (s.id !== 'subSide' && s.id !== 'subRear') return null;
  const button = el('button', {type:'button',className:'subRotationLock'});
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg','use');
  svg.classList.add('ic');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('data-no-i18n','');
  use.setAttribute('data-no-i18n','');
  svg.setAttribute('aria-hidden','true');
  button.append(svg);
  use.setAttribute('href','#i-unlock');
  svg.append(use);
  button.setAttribute('aria-pressed','false');
  button.onclick = () => { void saveRotationLock(!pitchRollLocked); };
  s.el.append(button);
  return {button,use};
 }
 function syncRotationLockControls() {
  for (const control of ui?.rotationLocks?.values() || []) {
   const label = pitchRollLocked ? 'Mở khóa xoay Pitch/Roll' : 'Khóa xoay Pitch/Roll';
   control.use.setAttribute('href',pitchRollLocked ? '#i-lock' : '#i-unlock');
   control.button.setAttribute('aria-pressed',String(pitchRollLocked));
   control.button.setAttribute('aria-label',label);
   control.button.title = label;
   control.button.disabled = !editing || !manifest || rotationLockBusy || rotationLockPendingSceneId === manifest?.id;
   control.button.hidden = !editing;
  }
  for (const [viewId, control] of ui?.rotationControls || []) {
   const locked = pitchRollLocked && (viewId === 'subSide' || viewId === 'subRear');
   control.classList.toggle('locked',locked);
   control.setAttribute('aria-disabled',String(locked));
  }
 }
 async function loadRotationLock(sceneId) {
  if (!sceneId || rotationLockSceneId === sceneId || rotationLockPendingSceneId === sceneId) return;
  const request = ++rotationLockRequest;
  rotationLockPendingSceneId = sceneId;
  pitchRollLocked = false;
  syncRotationLockControls();
  try {
   const result = await api(`/api/annotation-rotation-lock?scene_id=${encodeURIComponent(sceneId)}`);
   if (request !== rotationLockRequest || manifest?.id !== sceneId) return;
   pitchRollLocked = result.pitchRollLocked;
   rotationLockSceneId = sceneId;
  } catch (error) {
   if (request === rotationLockRequest && manifest?.id === sceneId) {
    rotationLockSceneId = sceneId;
    status(`Không tải được cấu hình khóa Pitch/Roll: ${error.message}`,true);
   }
  } finally {
   if (request === rotationLockRequest) {
    rotationLockPendingSceneId = null;
    syncRotationLockControls();
   }
  }
 }
 async function saveRotationLock(locked) {
  const sceneId = manifest?.id;
  if (!editing || !sceneId || rotationLockBusy || rotationLockPendingSceneId === sceneId) {
   syncRotationLockControls();
   return;
  }
  const previous = pitchRollLocked;
  pitchRollLocked = locked;
  rotationLockBusy = true;
  syncRotationLockControls();
  try {
   const result = await api('/api/annotation-rotation-lock',{scene_id:sceneId,pitchRollLocked:locked});
   if (manifest?.id !== sceneId) return;
   pitchRollLocked = result.pitchRollLocked;
   rotationLockSceneId = sceneId;
   status(pitchRollLocked ? 'Đã khóa xoay Pitch/Roll trong cảnh này ✓' : 'Đã mở khóa xoay Pitch/Roll trong cảnh này ✓');
  } catch (error) {
   pitchRollLocked = previous;
   status(`Không lưu được cấu hình khóa Pitch/Roll: ${error.message}`,true);
  } finally {
   rotationLockBusy = false;
   syncRotationLockControls();
  }
 }
 function beginRotationDrag(s, control, e) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  if (pitchRollLocked && (s.id === 'subSide' || s.id === 'subRear')) return;
  const o = activeObject(), rect = control.getBoundingClientRect(), config = ROTATION_CONTROLS[s.id];
  const center = {x:rect.left + rect.width / 2, y:rect.top + rect.height / 2};
  if (config.orientation === 'circular' && Math.hypot(e.clientX - center.x, e.clientY - center.y) < rect.width * .28) return;
  drag = {kind:'rotation', s, o, config, pre:snap(), moved:false, rotation0:o.rotation[config.axis], delta:0, pointer:{x:e.clientX,y:e.clientY}, center};
 }
 function moveRotationDrag(e) {
  const d = drag, pointer = {x:e.clientX, y:e.clientY};
  if (pitchRollLocked && (d.s.id === 'subSide' || d.s.id === 'subRear')) return;
  d.delta += rotationDelta(d.config, d.pointer, pointer, d.center); d.pointer = pointer;
  if (!d.delta) return;
  const angle = d.rotation0 + d.delta;
  d.o.rotation[d.config.axis] = normalizeAngle(angle);
  d.moved = true; liveBox(d.o); window.annotationEditorActions?.previewRotation(d.config.axis,d.delta); buildGizmo(); updateFields();
 }
 function addSubviewShortcutHints() {
  for (const oldHints of document.querySelectorAll('.subviewShortcuts')) oldHints.remove();
  const hints = {
    subTop:[['Q/E'],['X/Z'],['Ctrl+']],
    subSide:[['A/D'],['Alt+X/Z'],['Ctrl+']],
    subRear:[['W/S'],['Shift+Z/X'],['Ctrl+']],
  };
  for (const [viewId, shortcuts] of Object.entries(hints)) {
   const hint = el('div', {className:'subviewShortcuts'});
   hint.setAttribute('aria-label', 'Phím tắt camera');
   for (const [key, label] of shortcuts) {
    const item = el('span');
     const k = el('kbd', {textContent:key});
     if (label) item.append(k, document.createTextNode(' ' + label));
     else item.append(k);
     hint.append(item);
    }
    document.getElementById(viewId)?.append(hint);
   }
 }
 // [PHASE:P6] Copy server-selected track attributes into generated interpolation boxes.
 function inheritedTrackClassValues(result, track, frame) {
  const sample = result?.frames?.[String(frame)];
  if (!sample) throw new Error(`Không tìm thấy thuộc tính kế thừa ID ${track.label} ở frame ${frame}`);
  return structuredClone(sample.class_values ?? []);
 }
 async function loadInheritedTrackClassValues(track, frame) {
  const result = await api('/api/annotation/track-attributes', {
   scene_id:manifest.id, track_id:track.id, frames:[frame],
  });
  return inheritedTrackClassValues(result, track, frame);
 }
 async function bakeInterpolated(id = selected) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked(trackOf(id)))) return;
  const track = F.interpolationTracks(manifest?.tracks || [], manifest?.frame_order || []).find(item => item.id === id);
  const sceneId = manifest?.id, targetFrame = current?.frame, targetIndex = frameIndex;
  const src = track && F.interpolatedBox(track, targetIndex, E);
  if (!src || activeObject()) { status(src ? 'ID này đã có box ở frame hiện tại' : 'Không có khung nội suy cho ID này ở frame hiện tại', true); return; }
  try {
   const classValues = await loadInheritedTrackClassValues(track, targetFrame);
   if (manifest?.id !== sceneId || current?.frame !== targetFrame) throw new Error('Scene hoặc frame đã thay đổi; hãy tạo lại box nội suy.');
   const o = {id:src.id, label:src.label, frame:targetFrame, class:src.class, color:src.color, size:src.size.slice(), center:src.center.slice(), rotation:src.rotation.slice(),
    attributes:Object.fromEntries(classValues.map(value => [value.name, value.value])), classValues, raw:null, constraints:{}, _dirty:true};
   mutate(() => { current.objects.push(o); });
   pendingKeyWriteState(annotationKeyId(o.id,targetFrame),sceneId,o.id,targetFrame,false,annotationKeyValue(o.id,targetFrame));
   status('Đã tạo box nội suy và kế thừa thuộc tính');
  } catch (error) {
   status(`Không thể tạo box nội suy: ${error.message}`, true);
  }
 }
 async function copyToAdjacentFrame(direction) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject(); if (!o) { status('Chọn box cần copy ở frame hiện tại', true); return; }
  const i = manifest.frame_order.indexOf(current.frame), destinationIndex = i + direction, nf = manifest.frame_order[destinationIndex];
  if (nf === undefined) { status(direction > 0 ? 'Đang ở frame cuối' : 'Đang ở frame đầu', true); return; }
  const sceneId = manifest.id, source = structuredClone(o);
  try {
   const loaded = await window.loadFrame(destinationIndex);
   if (!loaded || manifest?.id !== sceneId || current?.frame !== nf) throw new Error('Không thể tải frame đích để copy.');
   if (current.objects.some(object => object.id === source.id)) {
    status(`Frame ${nf} đã có ID này, không copy thêm`, true); return;
   }
   const classValues = source.classValues ?? source.raw?.classValues ?? [];
   const copied = {
    ...source,frame:nf,raw:null,_dirty:true,classValues:structuredClone(classValues),
    attributes:Object.fromEntries(classValues.map(value=>[value.name,value.value])),
   };
   mutate(() => { current.objects.push(copied); });
   pendingKeyWriteState(annotationKeyId(source.id,nf),sceneId,source.id,nf,false,annotationKeyValue(source.id,nf));
   selectTrack(source.id, false);
   status('Đã copy sang frame ' + nf + ' (kèm thuộc tính)');
  } catch (e) { status('Lỗi copy: ' + e.message, true); }
 }
 async function copyNext() { return copyToAdjacentFrame(1); }
 function copySelectedObject() {
  const o = activeObject();
  if (!o) { status('Chọn box cần copy ở frame hiện tại', true); return; }
  const classValues = o.classValues ?? o.raw?.classValues ?? Object.entries(o.attributes || {}).map(([name,value]) => ({name,value}));
  objectClipboard = {sceneId:manifest.id, class:o.class, color:o.color, center:o.center.slice(), size:o.size.slice(), rotation:o.rotation.slice(),
   attributes:structuredClone(o.attributes || {}), classValues:structuredClone(classValues), constraints:structuredClone(o.constraints || {})};
  status(`Đã copy ${o.class} ID ${o.label}. Chuyển frame rồi nhấn Ctrl+V để dán thành đối tượng mới.`);
 }
 function pasteObject() {
  if (globalThis.AnnotationClassLocks && (geometryBlocked(objectClipboard))) return;
  if (!objectClipboard) { status('Chưa copy box nào. Chọn box rồi nhấn Ctrl+C trước.', true); return; }
  if (!current || !manifest) { status('Chưa có frame để dán box', true); return; }
  if (objectClipboard.sceneId !== manifest.id) { status('Box đã copy thuộc scene khác; hãy copy lại trong scene hiện tại', true); return; }
  const source = objectClipboard, point = pastePointer && planePoint(pastePointer, source.center[2]);
  if (!point) { status('Di chuột vào khung 3D tại vị trí muốn dán rồi nhấn Ctrl+V.', true); return; }
  const o = {id:crypto.randomUUID(), label:nextLabel(), frame:current.frame, class:source.class, color:source.color,
   size:source.size.slice(), center:[point[0], point[1], source.center[2]], rotation:source.rotation.slice(), attributes:structuredClone(source.attributes),
   classValues:structuredClone(source.classValues), raw:null, constraints:structuredClone(source.constraints), _dirty:true};
  mutate(() => { current.objects.push(o); }); window.selectTrack(o.id, false);
  pendingKeyWriteState(annotationKeyId(o.id,current.frame),manifest.id,o.id,current.frame,false,annotationKeyValue(o.id,current.frame));
  status(`Đã dán thành đối tượng mới ID ${o.label} ở frame ${current.frame}`);
 }
 async function copyIntoCurrentFrame(id) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked(trackOf(id)))) return;
  if (!trackOf(id) || !current) return;
  if (current.objects.some(o => o.id === id)) { status('ID này đã có box ở frame hiện tại', true); return; }
  const frame = current.frame, track = trackOf(id), before = track.frames.filter(f => f < frame);
  const sourceFrame = before.length ? before[before.length - 1] : track.frames.find(f => f > frame);
  if (sourceFrame === undefined) { status('ID chưa có frame nguồn để copy', true); return; }
  const sceneId = manifest.id;
  try {
   const pendingSource = pendingFrameEdits.get(frameEditKey(sceneId,sourceFrame));
   const sourceData = pendingSource
    ? {objects:structuredClone(pendingSource.objects)}
    : await api('/api/frame?id=' + encodeURIComponent(sceneId) + '&frame=' + sourceFrame);
   if (manifest?.id !== sceneId) throw new Error('Scene đã thay đổi; chưa copy đối tượng.');
   const source = sourceData.objects.find(o => o.id === id);
   if (!source) { status('Không tìm thấy box nguồn để copy', true); return; }
   const classValues = source.classValues ?? source.raw?.classValues ?? [];
   const copied = {
    ...structuredClone(source),frame,raw:null,_dirty:true,classValues:structuredClone(classValues),
    attributes:Object.fromEntries(classValues.map(value=>[value.name,value.value])),
   };
   mutate(() => { current.objects.push(copied); });
   pendingKeyWriteState(annotationKeyId(id,frame),sceneId,id,frame,false,annotationKeyValue(id,frame));
   await window.selectTrack(id, false);
   status(`Đã copy ID ${source.label} vào frame ${frame} (chưa lưu)`);
  } catch (e) { status('Lỗi copy: ' + e.message, true); }
 }
 function objectTrackingTargetIndices(currentIndex, total, direction, count, start, end) {
  if (!Number.isInteger(currentIndex) || currentIndex < 0 || currentIndex >= total) throw new Error('Frame nguồn không hợp lệ');
  let first, last;
  if (direction === 'custom') {
   if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > total) throw new Error(`Khoảng frame không hợp lệ (1…${total})`);
   first = start - 1; last = end - 1;
  } else {
   if (!Number.isInteger(count) || count < 1) throw new Error('Số frame phải là số nguyên lớn hơn 0');
   if (direction === 'backward') { first = currentIndex - count; last = currentIndex - 1; }
   else if (direction === 'forward') { first = currentIndex + 1; last = currentIndex + count; }
   else throw new Error('Hướng frame không hợp lệ');
   if (first < 0 || last >= total) throw new Error(`Số frame vượt phạm vi cảnh (1…${total})`);
  }
  const targets = [];
  for (let index = first; index <= last; index++) if (index !== currentIndex) targets.push(index);
  if (!targets.length) throw new Error('Phạm vi không có frame đích ngoài frame nguồn');
  return targets;
 }
 // [PHASE:P6] Apply Copy or interpolation to a bounded Annotation frame range.
 async function runObjectTracking() {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const source = activeObject();
  if (!source || !current || !manifest) { status('Chọn ID có box ở frame nguồn trước', true); return; }
  cacheCurrentEdit();
  const sceneId = manifest.id, sourceFrame = current.frame;
  const method = document.getElementById('objectTrackingMethod').value;
  const direction = document.getElementById('objectTrackingDirection').value;
  const count = Number(document.getElementById('objectTrackingCount').value);
  const start = Number(document.getElementById('objectTrackingStart').value);
  const end = Number(document.getElementById('objectTrackingEnd').value);
  const overwrite = document.querySelector('input[name="objectTrackingOverwrite"]:checked')?.value === 'all';
  const sourceIndex = manifest.frame_order.indexOf(current.frame), track = trackOf(source.id);
  if (!track) { status('Không tìm thấy track của ID đang chọn', true); return; }
  let targetIndices;
  try { targetIndices = objectTrackingTargetIndices(sourceIndex, manifest.frame_order.length, direction, count, start, end); }
  catch (error) { status(error.message, true); return; }
  const prepared = [], skippedKeys = [], anchorIndices = new Set();
  const interpolatedTrack = method === 'tracking' ? F.interpolationTracks([track], manifest.frame_order)[0] : null;
  const clearAllTrackKeys = method === 'tracking' && overwrite;
  let trackingSamples;
  if (clearAllTrackKeys) {
   const firstTargetIndex = Math.min(...targetIndices), lastTargetIndex = Math.max(...targetIndices);
   const segmentIndices = new Set(targetIndices);
   if (direction !== 'custom' || (sourceIndex >= firstTargetIndex && sourceIndex <= lastTargetIndex))
    segmentIndices.add(sourceIndex);
   const keyAnchors = (interpolatedTrack?.samples || [])
    .filter(sample => segmentIndices.has(sample.index) && annotationKeyValue(source.id, sample.frame))
    .sort((a,b) => a.index-b.index);
   if (keyAnchors.length < 2) {
    status('Tracking cần ít nhất 2 Key trong đoạn frame đã chọn để nội suy; chưa thay đổi dữ liệu.', true);
    return;
   }
   const firstKey = keyAnchors[0], lastKey = keyAnchors[keyAnchors.length-1];
   trackingSamples = firstKey.index === lastKey.index ? [firstKey] : [firstKey,lastKey];
   anchorIndices.add(firstKey.index);
   anchorIndices.add(lastKey.index);
  } else {
   // Unkeyed boxes are outputs, not anchors; keep the selected source as an anchor even if it is unkeyed.
   trackingSamples = interpolatedTrack && !overwrite
    ? interpolatedTrack.samples.filter(sample => sample.index === sourceIndex || annotationKeyValue(source.id, sample.frame))
    : interpolatedTrack?.samples;
  }
  for (const index of targetIndices) {
   if (clearAllTrackKeys && anchorIndices.has(index)) continue;
   const frame = manifest.frame_order[index];
   if (!overwrite && annotationKeyValue(source.id, frame)) { skippedKeys.push(frame); continue; }
   let box = source;
   if (method === 'tracking') {
    const withoutTargetSample = {...interpolatedTrack, samples:trackingSamples.filter(sample => sample.index !== index)};
    box = F.interpolatedBox(withoutTargetSample, index, E);
    if (!box) {
     status(`Không thể nội suy frame ${frame}; cần ít nhất hai frame nguồn khác nhau`, true);
     return;
    }
   } else if (method !== 'copy') { status('Method không hợp lệ', true); return; }
   prepared.push({index, frame, box});
  }
  if (!prepared.length) { status(`Không có frame để ghi; đã bỏ qua ${skippedKeys.length} frame có Key`, true); return; }
  try {
   const targets = [];
   for (const target of prepared) {
    const pending = pendingFrameEdits.get(frameEditKey(sceneId,target.frame));
    const data = pending
     ? {objects:structuredClone(pending.objects)}
     : await api('/api/frame?id=' + encodeURIComponent(sceneId) + '&frame=' + target.frame);
    const existing = data.objects.find(o => o.id === source.id);
    targets.push({...target, data, existing, pending});
   }
   if (manifest?.id !== sceneId || current?.frame !== sourceFrame) throw new Error('Scene hoặc frame nguồn đã thay đổi; hãy áp dụng Tracking lại.');
   const overwritten = targets.filter(target => target.existing).length;
   const overwrittenKeys = targets.filter(target => target.existing && annotationKeyValue(source.id, target.frame)).length;
   if (overwrite && overwritten && !confirm(`Ghi đè ID ${source.label} tại ${overwritten} frame đã có box${overwrittenKeys ? `, gồm ${overwrittenKeys} frame Key` : ''}?`)) return;
   if (method === 'tracking') {
    const newTargets = targets.filter(target => !target.existing);
    const inherited = newTargets.length ? await api('/api/annotation/track-attributes', {
     scene_id:manifest.id, track_id:track.id, frames:newTargets.map(target => target.frame),
    }) : null;
    for (const target of targets) {
     const classValues = target.existing
      ? structuredClone(target.existing.classValues ?? target.existing.raw?.classValues ?? [])
      : inheritedTrackClassValues(inherited, track, target.frame);
     target.box.classValues = classValues;
     target.box.attributes = Object.fromEntries(classValues.map(value => [value.name, value.value]));
    }
   }
   const frames = targets.map(target => target.frame);
   const keyFrames = clearAllTrackKeys
    ? [...new Set([...track.frames,...frames])].sort((a,b)=>manifest.frame_order.indexOf(a)-manifest.frame_order.indexOf(b))
    : frames;
   const before = targets.map(target => ({frame:target.frame,instances:annotationItems(target.data.objects)}));
   const beforePending = targets.map(target => ({frame:target.frame,entry:target.pending ? structuredClone(target.pending) : null}));
   const beforeKeys = keyFrames.map(frame => ({track_id:source.id,frame,key:annotationKeyValue(source.id,frame)}));
   const beforePendingKeys = keyFrames.map(frame => {
    const entry = pendingKeyWrites.get(annotationKeyId(source.id,frame));
    return {frame,entry:entry ? structuredClone(entry) : null};
   });
   const beforeTracks = structuredClone(manifest.tracks);
   for (const target of targets) {
    const replacement = {
     ...structuredClone(target.box),id:source.id,label:source.label,frame:target.frame,
     classValues:structuredClone(target.box.classValues ?? target.box.raw?.classValues ?? []),
     raw:target.existing?.raw ? structuredClone(target.existing.raw) : null,_dirty:true,
    };
    if (replacement.raw) replacement.raw.classValues = structuredClone(replacement.classValues);
    replacement.attributes = Object.fromEntries(replacement.classValues.map(value => [value.name,value.value]));
    target.objects = [...target.data.objects.filter(object=>object.id!==source.id),replacement];
   }
   const after = targets.map(target => ({frame:target.frame,instances:annotationItems(target.objects)}));
   const historyLabel = `${method === 'copy' ? 'Copy' : 'Nội suy'} ID ${source.label}`;
   const pre = snap();
   for (const target of targets) {
    const key = frameEditKey(sceneId,target.frame), objects = structuredClone(target.objects);
    pendingFrameEdits.set(key,{
     key,sceneId,frame:target.frame,version:++version,objects,
     instances:objects.map(object=>toItem(object)),
    });
    ensureTrackFrame(objects.find(object=>object.id===source.id),target.frame);
    if (!clearAllTrackKeys) {
     pendingKeyWriteState(annotationKeyId(source.id,target.frame),sceneId,source.id,target.frame,false,
      beforeKeys.find(item=>item.frame===target.frame)?.key === true);
    }
   }
   if (clearAllTrackKeys) for (const frame of keyFrames) {
    pendingKeyWriteState(annotationKeyId(source.id,frame),sceneId,source.id,frame,false,
     beforeKeys.find(item=>item.frame===frame)?.key === true);
   }
   const afterKeys = keyFrames.map(frame => ({track_id:source.id,frame,key:annotationKeyValue(source.id,frame)}));
   const afterPending = targets.map(target => ({
    frame:target.frame,entry:structuredClone(pendingFrameEdits.get(frameEditKey(sceneId,target.frame))),
   }));
   const afterPendingKeys = keyFrames.map(frame => {
    const entry = pendingKeyWrites.get(annotationKeyId(source.id,frame));
    return {frame,entry:entry ? structuredClone(entry) : null};
   });
   const afterTracks = structuredClone(manifest.tracks);
   const change = {
    sceneId,trackId:source.id,trackAction:'objects',historyLabel,staged:true,
    before,after,beforeKeys,afterKeys,beforeDraft:targets.map(target=>({frame:target.frame,objects:structuredClone(target.data.objects)})),
    afterDraft:targets.map(target=>({frame:target.frame,objects:structuredClone(target.objects)})),
    beforePending,afterPending,beforePendingKeys,afterPendingKeys,beforeTracks,afterTracks,
   };
   pushUndo(pre, historyLabel);
   batchTrackingUndoSnapshots.set(pre,change);
   interpolationManifest = null;
   buildClasses(); updateTimeline(); updatePanel(); scheduleTimelineWarningScan();
   scheduleSave();
   completeUndo(pre, historyLabel);
   const skippedText = clearAllTrackKeys
    ? ' · đã bỏ Key toàn bộ ID'
    : skippedKeys.length ? ` · bỏ qua ${skippedKeys.length} frame Key` : '';
   status(`Đã ${method === 'copy' ? 'copy' : 'nội suy'} ID ${source.label} tới ${frames.length} frame (chưa lưu)${skippedText}`);
  } catch (error) {
   status(`Lỗi Object Tracking: ${error.message}`, true);
  }
 }
 function installObjectTrackingControls() {
  const tools = document.getElementById('objectTrackingTools'), settings = document.getElementById('objectTrackingSettings');
  const settingsButton = document.getElementById('objectTrackingSettingsButton');
  const direction = document.getElementById('objectTrackingDirection');
  const countRow = document.getElementById('objectTrackingCountRow'), customRow = document.getElementById('objectTrackingCustomRow');
  const syncDirection = () => { const custom = direction.value === 'custom'; countRow.hidden = custom; customRow.hidden = !custom; };
  settingsButton.onclick = event => {
   event.stopPropagation();
   settings.hidden = !settings.hidden;
   settingsButton.setAttribute('aria-expanded', String(!settings.hidden));
   if (!settings.hidden && manifest) {
    const total = manifest.frame_order.length;
    for (const id of ['objectTrackingCount', 'objectTrackingStart', 'objectTrackingEnd']) document.getElementById(id).max = String(total);
   }
  };
  direction.onchange = syncDirection;
  const runButton=document.getElementById('objectTrackingRun');
  runButton.onclick=()=>runWithButton(runButton,runObjectTracking);
  document.addEventListener('pointerdown', event => {
   if (!tools.contains(event.target) && !settings.hidden) {
    settings.hidden = true;
    settingsButton.setAttribute('aria-expanded', 'false');
   }
  });
  syncDirection();
 }
 // [PHASE:P6] Port offline Annotation tracking workflows from the extension.
 let trackingPanel, trackingTab = 'transform', alignBusy = false, autoYawBusy = false;
 let oneSidePreview = null;
 let autoYawBenchmark = null, autoYawCloudScan = null, autoYawUndoSnapshot = null;
 const trackingRelations = {sceneId:null, reference:null, reference2:null, target:null, relation:null};
 const alignSelection = {sceneId:null, frame:null, reference:null, target:null};
 let alignNotice = {text:'', bad:false};
 function trackingInput(id, label, value, type = 'text') {
  const input = el('input', {id, type, value});
  if (type === 'number') { input.step = '1'; input.min = '1'; }
  input.style.cssText = inputCss;
  const wrapper = el('label', {className:'annotationTrackingField'}, el('span', {textContent:label}), input);
  return {wrapper, input};
 }
 function trackingSelect(id, label, values) {
  const input = el('select', {id});
  for (const [value, text] of values) input.append(el('option', {value, textContent:text}));
  input.style.cssText = inputCss;
  return {wrapper:el('label', {className:'annotationTrackingField'}, el('span', {textContent:label}), input), input};
 }
 function buildTrackingPanel() {
  trackingPanel = el('section', {id:'annotationTrackingPanel', 'aria-label':'Object Tracking'}); trackingPanel.hidden = true;
  const title = el('div', {className:'annotationTrackingTitle'}, el('strong', {textContent:'Object Tracking'}));
  const close = btn('×', () => { trackingPanel.hidden = true; }, 'Đóng');
  close.setAttribute('aria-label', 'Đóng Object Tracking'); title.append(close);
  const tabs = el('div', {className:'annotationTrackingTabs', role:'tablist'});
  const panes = new Map();
  for (const [key, name] of [['transform','Transform'],['align','Align'],['rider','Rider'],['occ_xe','OCC_xe'],['occ','OCC'],['auto_yaw','Auto yaw'],['id','ID']]) {
   const tab = btn(name, () => setTrackingTab(key));
   tab.type = 'button'; tab.dataset.tab = key; tab.setAttribute('role','tab'); tabs.append(tab);
   const pane = el('div', {className:'annotationTrackingPane'}); pane.dataset.pane = key;
   panes.set(key, pane);
  }
  function setTrackingTab(key) {
   trackingTab = key;
   for (const tab of tabs.children) {
    const active = tab.dataset.tab === key;
    tab.setAttribute('aria-selected', String(active)); tab.classList.toggle('active', active);
   }
   for (const pane of panes.values()) pane.hidden = pane.dataset.pane !== key;
   if (key === 'occ_xe') updateOccPositionPreview();
   else clearTrackingPositionPreview();
   if (key === 'auto_yaw') updateAutoYawPanel();
  }
  const range = (prefix) => {
   const from = trackingInput(`${prefix}From`, 'Frame đầu (mặc định 1)', '', 'number');
   const to = trackingInput(`${prefix}To`, 'Frame cuối (mặc định hết)', '', 'number');
   return [from.wrapper, to.wrapper];
  };
  const addRange = (pane, prefix) => pane.append(...range(prefix));
  const actionRow = (preview, run) => {
   const row = el('div', {className:'annotationTrackingActions'});
   const p = btn('Xem trước', preview);
   const r = btn('Thực thi', () => runWithButton(r,run));
   p.className = 'preview'; r.className = 'run'; row.append(p, r); return row;
  };
  const transformInputs = {};
  const transformFields = {};
  const transformPane = panes.get('transform');
  const transformGrid = el('div', {className:'annotationTransformGrid'});
  for (const [key, label, step] of [
   ['x','X','0.01'], ['yaw','Yaw','0.1'],
   ['y','Y','0.01'], ['pitch','Pitch','0.1'],
   ['z','Z','0.01'], ['roll','Roll','0.1'],
   ['L','L','0.01'], ['W','W','0.01'], ['H','H','0.01'],
  ]) {
   const input = el('input', {type:'number', step});
   input.style.cssText = inputCss;
   input.setAttribute('aria-label', label);
   input.onchange = () => changeTransformField(key, input.value);
   transformInputs[key] = input;
   const field = el('label', {className:'annotationTransformField'}, el('span', {textContent:label}), input);
   field.dataset.transformGroup = ['L','W','H'].includes(key) ? 'size' : 'position';
   transformGrid.append(field);
  }
  const trackBox = el('div', {className:'annotationTransformTrack'});
  const trackHeading = el('div', {className:'annotationTransformTrackHeading'},
   el('strong', {textContent:'Áp dụng theo Track'}));
  const trackName = el('span', {textContent:'Track —', title:'Track đang chọn'});
  trackHeading.append(trackName);
  const trackRange = el('div', {className:'annotationTransformRange'});
  const trackStart = el('label', {}, el('span', {textContent:'Frame đầu'}));
  const trackEnd = el('label', {}, el('span', {textContent:'Frame cuối'}));
  const trackStartInput = el('input', {type:'number', step:'1', min:'1'});
  const trackEndInput = el('input', {type:'number', step:'1', min:'1'});
  trackStartInput.id = 'trackingTransformStart';
  trackEndInput.id = 'trackingTransformEnd';
  trackStartInput.setAttribute('aria-label','Frame đầu áp dụng Transform theo Track');
  trackEndInput.setAttribute('aria-label','Frame cuối áp dụng Transform theo Track');
  trackStart.append(trackStartInput); trackEnd.append(trackEndInput);
  trackRange.append(trackStart, trackEnd);
  const trackFieldsLabel = el('div', {className:'annotationTransformTrackLabel',textContent:'Trường áp dụng cho các frame:'});
  const trackFields = el('div', {className:'annotationTransformChecks'});
  for (const [key,label] of [['L','L'],['W','W'],['H','H'],['x','X'],['y','Y'],['z','Z'],['yaw','Yaw'],['pitch','Pitch'],['roll','Roll']]) {
   const checkbox = el('input', {type:'checkbox'});
   checkbox.id = `trackingTransformField${key.toUpperCase()}`;
   checkbox.checked = localStorage.getItem(`annotation-transform-track-${key}`) === 'true';
   checkbox.onchange = () => {
    localStorage.setItem(`annotation-transform-track-${key}`, String(checkbox.checked));
    updateTransformTrackPanel();
   };
   transformFields[key] = checkbox;
   trackFields.append(el('label', {}, checkbox, el('span', {textContent:label})));
  }
  const autoLabel = el('label', {className:'annotationTransformAuto'});
  const autoApply = el('input', {type:'checkbox'});
  autoApply.checked = localStorage.getItem('annotation-transform-track-auto') === 'true';
  autoApply.onchange = () => localStorage.setItem('annotation-transform-track-auto', String(autoApply.checked));
  autoLabel.append(autoApply, el('span', {textContent:'Tự động áp dụng khi sửa'}));
  const applyTrack = btn('Áp dụng cho Track', () => runWithButton(applyTrack,applyTransformToTrack));
  applyTrack.className = 'run';
  const trackStatus = el('div', {className:'annotationTrackingStatus'});
  trackBox.append(trackHeading, trackRange, trackFieldsLabel, trackFields, autoLabel, applyTrack, trackStatus);
  transformPane.append(transformGrid, trackBox);
  trackingPanel._transformInputs = transformInputs;
  trackingPanel._transform = {
   inputs:transformInputs, fields:transformFields, start:trackStartInput, end:trackEndInput,
   trackName, auto:autoApply, apply:applyTrack, status:trackStatus, rangeFor:null,
  };

  const oneSideBox = el('section',{className:'annotationOneSide'});
  const oneSideTitle = el('strong',{className:'annotationOneSideTitle',textContent:'Đổi 1 phía (theo Track)'});
  const oneSideRows = el('div',{className:'annotationOneSideRows'});
  const oneSideInputs = {}, oneSideDirections = {L:-1,W:1,H:1}, oneSideDirty = {L:false,W:false,H:false};
  const oneSideSideButtons = {};
  const sideLabels = {L:[['-1','◀ Đuôi'],['1','▶ Đầu']],H:[['1','▲ Trên'],['-1','▼ Dưới']],W:[['1','◀ Trái'],['-1','▶ Phải']]};
  for (const field of ['L','H','W']) {
   const row=el('div',{className:'annotationOneSideRow'});
   const label=el('span',{className:`annotationOneSideAxis axis${field}`,textContent:field});
   const input=el('input',{type:'number',step:'0.01',min:'0.01',placeholder:'—','aria-label':`Kích thước ${field} đổi một phía`});
   input.oninput=()=>{oneSideDirty[field]=true;input.classList.add('changed');};
   oneSideInputs[field]=input;
   const buttons=[];
   for (const [signText,text] of sideLabels[field]) {
    const sign=Number(signText), button=btn(text,()=>{
     if (oneSidePreview) { setOneSideStatus('Hoàn lại hoặc áp dụng bản xem thử trước khi đổi phía.',true); return; }
     oneSideDirections[field]=sign;
     for (const item of oneSideSideButtons[field] || []) item.classList.toggle('active',Number(item.dataset.sign)===sign);
    });
    button.dataset.sign=String(sign);
    button.className='annotationOneSideDirection';
    button.classList.toggle('active',oneSideDirections[field]===sign);
    buttons.push(button);
    row.append(button);
   }
   oneSideSideButtons[field]=buttons;
   row.prepend(label,input);
   oneSideRows.append(row);
  }
  const oneSideRange=el('div',{className:'annotationTransformRange'});
  const oneSideStart=el('label',{},el('span',{textContent:'Frame đầu'}));
  const oneSideEnd=el('label',{},el('span',{textContent:'Frame cuối'}));
  const oneSideStartInput=el('input',{type:'number',step:'1',min:'1','aria-label':'Frame đầu đổi một phía'});
  const oneSideEndInput=el('input',{type:'number',step:'1',min:'1','aria-label':'Frame cuối đổi một phía'});
  oneSideStart.append(oneSideStartInput); oneSideEnd.append(oneSideEndInput);
  oneSideRange.append(oneSideStart,oneSideEnd);
  const oneSideActions=el('div',{className:'annotationTrackingActions annotationOneSideActions'});
  const oneSidePreviewButton=btn('Xem thử',()=>previewOneSide());
  oneSidePreviewButton.className='preview';
  const oneSideRevertButton=btn('Hoàn lại',()=>revertOneSide());
  const oneSideApplyButton=btn('Áp dụng 1 phía',()=>runWithButton(oneSideApplyButton,applyOneSide));
  oneSideApplyButton.className='run';
  oneSideActions.append(oneSidePreviewButton,oneSideRevertButton);
  const oneSideStatus=el('div',{className:'annotationTrackingStatus annotationOneSideStatus'});
  oneSideBox.append(oneSideTitle,oneSideRows,oneSideRange,oneSideActions,oneSideApplyButton,oneSideStatus);
  trackBox.after(oneSideBox);
  trackingPanel._oneSide={inputs:oneSideInputs,directions:oneSideDirections,dirty:oneSideDirty,
   start:oneSideStartInput,end:oneSideEndInput,fieldFor:null,rangeFor:null,previewButton:oneSidePreviewButton,
   revertButton:oneSideRevertButton,applyButton:oneSideApplyButton,status:oneSideStatus,
   sideButtons:oneSideSideButtons};

  const alignPane = panes.get('align');
  alignPane.append(el('p', {className:'annotationTrackingHelp', textContent:'Chọn đối tượng chuẩn trước, sau đó chọn đối tượng cần chỉnh. Căn theo các trục local của box chuẩn; Align chỉ thay đổi vị trí box đích.'}));
  const alignCapture = el('div', {className:'annotationTrackingActions'});
  const captureReference = btn('Ghi đối tượng chuẩn', () => captureAlignment('reference'));
  const captureTarget = btn('Ghi đối tượng cần chỉnh', () => captureAlignment('target'));
  alignCapture.append(captureReference, captureTarget);
  const alignStatus = el('div', {className:'annotationTrackingStatus'});
  const alignRange = el('div', {className:'annotationTransformRange'});
  const alignStartLabel = el('label', {},el('span', {textContent:'Frame đầu Align'}));
  const alignEndLabel = el('label', {},el('span', {textContent:'Frame cuối Align'}));
  const alignStart = el('input', {type:'number',step:'1',min:'1',id:'trackingAlignStart'});
  const alignEnd = el('input', {type:'number',step:'1',min:'1',id:'trackingAlignEnd'});
  alignStart.setAttribute('aria-label','Frame đầu áp dụng Align');
  alignEnd.setAttribute('aria-label','Frame cuối áp dụng Align');
  alignStart.onchange = alignEnd.onchange = () => updateAlignmentStatus();
  alignStartLabel.append(alignStart); alignEndLabel.append(alignEnd);
  alignRange.append(alignStartLabel,alignEndLabel);
  const alignOptions = [
   ['Căn trùng mặt / tâm', [
    ['equal_front','Bằng phía trước','front'],['equal_back','Bằng phía sau','front'],['equal_center_front','Bằng giữa trước/sau','front'],
    ['equal_left','Bằng phía trái','left'],['equal_right','Bằng phía phải','left'],['equal_center_left','Bằng giữa trái/phải','left'],
    ['equal_top','Bằng phía trên','vertical'],['equal_bottom','Bằng phía dưới','vertical'],['equal_center_top','Bằng giữa trên/dưới','vertical'],
   ]],
   ['Đặt sát mặt', [['touch_top','Nằm trên','vertical'],['touch_bottom','Nằm dưới','vertical'],['touch_front','Nằm trước','front'],['touch_back','Nằm sau','front'],['touch_left','Nằm trái','left'],['touch_right','Nằm phải','left']]],
  ];
  const alignChecks = [], alignChoices = el('div', {className:'annotationAlignChoices'});
  alignChoices.append(el('div', {className:'annotationTrackingHelp',textContent:'Tích một hoặc nhiều hướng; mỗi trục chỉ dùng một điều kiện.'}));
  for (const [groupLabel, options] of alignOptions) {
   const group = el('fieldset', {className:'annotationAlignGroup'});
   group.append(el('legend', {textContent:groupLabel}));
   const grid = el('div', {className:'annotationAlignChecks'});
   for (const [value,text,axis] of options) {
    const checkbox = el('input', {type:'checkbox',id:`trackingAlign_${value}`});
    checkbox.setAttribute('aria-label',text);
    const option = {value,axis,checkbox};
    checkbox.onchange = () => {
     if (checkbox.checked) {
      for (const other of alignChecks) {
       if (other !== option && other.axis === axis) other.checkbox.checked = false;
      }
     }
    };
    alignChecks.push(option);
    grid.append(el('label', {className:'annotationAlignCheck'},checkbox,el('span', {textContent:text})));
   }
   group.append(grid);
   alignChoices.append(group);
  }
  const applyAlign = btn('Align đối tượng', () => runWithButton(applyAlign,runAlignment));
  applyAlign.className = 'run';
  alignPane.append(alignCapture, alignStatus, alignRange, alignChoices, applyAlign);
  trackingPanel._align = {
   status:alignStatus, options:alignChecks, start:alignStart, end:alignEnd, rangeFor:null,
   captureReference, captureTarget, apply:applyAlign,
  };

  const rider = panes.get('rider');
  const riderVehicles = trackingInput('trackingRiderVehicles','Lớp xe (phân cách bằng dấu phẩy)','Bicycle,Motorcycle,Cyclist,Motorcyclist');
  const riderClass = trackingSelect('trackingRiderClass','Class tạo ra',[['Rider','Rider']]);
  const riderLength = trackingInput('trackingRiderLength','Dài Rider (m)','0.7','number');
  riderLength.input.min = '0.01'; riderLength.input.step = '0.01';
  const riderPosition = trackingSelect('trackingRiderPosition','Vị trí dọc xe',[['center','Giữa'],['front','Trước'],['rear','Sau']]);
  const riderOffset = trackingInput('trackingRiderOffset','Tiến/Lùi (m)','0','number'); riderOffset.input.step = '0.01'; riderOffset.input.min = '-100';
  rider.append(riderVehicles.wrapper, riderClass.wrapper, riderLength.wrapper, riderPosition.wrapper, riderOffset.wrapper);
  addRange(rider, 'trackingRider'); const riderStatus = el('div',{className:'annotationTrackingStatus'});
  rider.append(actionRow(() => runTrackGeneration('rider', true), () => runTrackGeneration('rider', false)), riderStatus);

  const occVehicle = trackingInput('trackingOccVehicles','Lớp xe (phân cách bằng dấu phẩy)','Car,Truck,Bus,Police_Car,Ambulance,Fire_Engine');
  const occClass = trackingInput('trackingOccClass','Lớp đối tượng','Vehicle_circumscribing');
  const occLong = trackingSelect('trackingOccLong','L', [['auto','Auto'],['center','Giữa'],['rear','Sau'],['front','Trước']]);
  const occSide = trackingSelect('trackingOccSide','W', [['auto','Auto'],['center','Giữa'],['left','Trái'],['right','Phải']]);
  occClass.input.oninput = updateOccPositionPreview;
  const occLongOffset = trackingInput('trackingOccLongOffset','Tiến/Lùi (m)','0','number'); occLongOffset.input.step = '0.01'; occLongOffset.input.min = '-100';
  const occSideOffset = trackingInput('trackingOccSideOffset','Trái/Phải (m)','0','number'); occSideOffset.input.step = '0.01'; occSideOffset.input.min = '-100';
  for (const input of [occLongOffset.input,occSideOffset.input]) input.oninput = updateOccPositionPreview;
  for (const input of [occLong.input,occSide.input]) input.onchange = updateOccPositionPreview;
  const occ = panes.get('occ_xe');
  occ.append(occVehicle.wrapper, occClass.wrapper, occLong.wrapper, occSide.wrapper,
   occLongOffset.wrapper, occSideOffset.wrapper);
  addRange(occ, 'trackingOcc'); const occStatus = el('div',{className:'annotationTrackingStatus'});
  occ.append(actionRow(() => runTrackGeneration('occ_xe', true), () => runTrackGeneration('occ_xe', false)), occStatus);

  const relation = panes.get('occ');
  relation.append(el('p',{className:'annotationTrackingHelp',textContent:'Chọn đối tượng rồi ghi chuẩn, sau đó ghi box cần sinh. Tự động bám theo tiếp tuyến quỹ đạo của chuẩn; Hai chuẩn dùng hướng nối hai chuẩn.'}));
  const relCaptureRow = el('div',{className:'annotationTrackingActions'});
  const refButton = btn('Ghi chuẩn', () => captureTrackingRelation('reference'));
  const ref2Button = btn('Ghi chuẩn 2', () => captureTrackingRelation('reference2'));
  const targetButton = btn('Ghi đối tượng', () => captureTrackingRelation('target'));
  relCaptureRow.append(refButton, ref2Button, targetButton);
  const relationInfo = el('div',{id:'annotationTrackingRelationInfo',className:'annotationTrackingStatus',textContent:'Chưa ghi chuẩn.'});
  const relMode = trackingSelect('trackingRelMode','Cách tính vị trí',[['local','Theo hướng xe chuẩn'],['auto','Tự động (bám quỹ đạo)'],['two','Hai chuẩn'],['world','Trục thế giới']]);
  const overwrite = el('label',{className:'annotationTrackingCheck'},el('input',{type:'checkbox',id:'trackingRelOverwrite'}),el('span',{textContent:'Ghi đè box đã có'}));
  const onlyExisting = el('label',{className:'annotationTrackingCheck'},el('input',{type:'checkbox',id:'trackingRelOnlyExisting'}),el('span',{textContent:'Chỉ điều chỉnh box đã có'}));
  relation.append(relCaptureRow, relationInfo, relMode.wrapper, overwrite, onlyExisting);
  addRange(relation, 'trackingRel'); const relStatus = el('div',{className:'annotationTrackingStatus'});
  relation.append(actionRow(() => runTrackGeneration('occ', true), () => runTrackGeneration('occ', false)), relStatus);

  const autoYawPane = panes.get('auto_yaw');
  const autoYawHelp = el('p', {className:'annotationAutoYawHelp',textContent:'Chọn box 3D ở frame chuẩn rồi chốt yaw. Công cụ căn theo LiDAR; chỉ cập nhật yaw của ID đang chọn.'});
  const autoYawRange = el('div', {className:'annotationAutoYawRange'});
  const autoYawRangeHeading = el('div', {className:'annotationAutoYawRangeHeading'},
   el('strong',{textContent:'Khoảng quét'}),el('span',{textContent:'Tùy chọn'}));
  const autoYawDistance=trackingInput('trackingAutoYawDistance','Phạm vi LiDAR (m)','40','number');
  autoYawDistance.wrapper.classList.add('annotationAutoYawDistance');
  autoYawDistance.input.min='4'; autoYawDistance.input.max='500'; autoYawDistance.input.step='1';
  autoYawDistance.input.setAttribute('aria-label','Phạm vi LiDAR tính bằng mét');
  autoYawDistance.input.onchange=()=>{
   try {
    const distance=autoYawDistanceMeters();
    if (autoYawBenchmark && autoYawBenchmark.maxRange!==distance) {
     autoYawBenchmark=null;
     setAutoYawStatus('Phạm vi LiDAR đã đổi; hãy chốt lại yaw theo phạm vi mới.');
    }
   } catch (error) { setAutoYawStatus(error.message,true); }
   updateAutoYawPanel();
  };
  const autoYawFields = el('div', {className:'annotationAutoYawFields'});
  const autoYawStart = trackingInput('trackingAutoYawStart','Frame đầu','','number');
  const autoYawEnd = trackingInput('trackingAutoYawEnd','Frame cuối','','number');
  for (const [field,label] of [[autoYawStart,'Frame bắt đầu đo Auto yaw'],[autoYawEnd,'Frame kết thúc đo Auto yaw']]) {
   field.wrapper.classList.add('annotationAutoYawField');
   field.input.placeholder = 'Tự chọn';
   field.input.setAttribute('aria-label',label);
  }
  autoYawFields.append(autoYawStart.wrapper,autoYawEnd.wrapper);
  const autoYawRangeHint = el('span',{className:'annotationAutoYawRangeHint',textContent:'Để trống để tự lấy frame liền kề với frame hiện tại.'});
  autoYawStart.input.onchange = autoYawEnd.input.onchange = () => updateAutoYawPanel();
  autoYawRange.append(autoYawRangeHeading,autoYawDistance.wrapper,autoYawFields,autoYawRangeHint);
  const autoYawLock = btn('Chốt yaw theo LiDAR', () => runWithButton(autoYawLock,lockAutoYaw));
  autoYawLock.className = 'run';
  const autoYawPreview = btn('Xem trước yaw', () => { void previewAutoYaw(); });
  autoYawPreview.className = 'preview';
  const autoYawApply = btn('Áp dụng yaw', () => runWithButton(autoYawApply,applyAutoYaw));
  autoYawApply.className = 'run';
  const autoYawUndo = btn('Hoàn tác Auto yaw', () => { void undoAutoYaw(); });
  const autoYawActions = el('div', {className:'annotationTrackingActions annotationAutoYawActions'});
  autoYawActions.append(autoYawLock,autoYawPreview,autoYawApply,autoYawUndo);
  const autoYawStatus = el('div',{className:'annotationTrackingStatus annotationAutoYawStatus'});
  autoYawPane.append(autoYawHelp,autoYawRange,autoYawActions,autoYawStatus);
  trackingPanel._autoYaw = {
   start:autoYawStart.input,end:autoYawEnd.input,distance:autoYawDistance.input,lock:autoYawLock,
   preview:autoYawPreview,apply:autoYawApply,undo:autoYawUndo,status:autoYawStatus,
  };

  const idPane = panes.get('id');
  idPane.append(el('p',{className:'annotationTrackingHelp',textContent:'Đổi tên trackName và/hoặc trackId cho các frame trong phạm vi. ID đích đang được sử dụng sẽ bị từ chối để tránh gộp nhầm Key.'}));
  const newName = trackingInput('trackingNewName','trackName mới (để trống = giữ nguyên)','');
  const newId = trackingInput('trackingNewId','trackId mới (để trống = giữ nguyên)','');
  idPane.append(newName.wrapper, newId.wrapper); addRange(idPane, 'trackingId');
  const selectedTrackInfo=el('div',{className:'annotationTrackingSelectedInfo'});
  const selectedTrackTitle=el('strong',{textContent:'Đối tượng đang chọn'});
  const selectedTrackId=trackingInput('trackingSelectedTrackId','trackID','');
  const selectedTrackName=trackingInput('trackingSelectedTrackName','trackName','');
  selectedTrackId.input.readOnly=true;
  selectedTrackName.input.readOnly=true;
  selectedTrackInfo.append(selectedTrackTitle,selectedTrackId.wrapper,selectedTrackName.wrapper);
  idPane.append(selectedTrackInfo);
  const idStatus = el('div',{className:'annotationTrackingStatus'});
  idPane.append(actionRow(() => runTrackRename(true), () => runTrackRename(false)), idStatus);

  const objectTrackingSettings = document.getElementById('objectTrackingSettings');
  const objectTrackingRun = document.getElementById('objectTrackingRun');
  objectTrackingSettings.append(objectTrackingRun);
  trackingPanel.append(title, tabs, ...panes.values());
  const stage=document.getElementById('stage');
  stage.append(trackingPanel);
  const positionPanel=() => {
   const stageRect=stage.getBoundingClientRect();
   const left=12;
   const footerRect=document.querySelector('#workspace > footer')?.getBoundingClientRect();
   const bottom=Math.min(stageRect.bottom,footerRect?.top ?? stageRect.bottom);
   const infoRect=document.getElementById('objectInfo')?.getBoundingClientRect();
   let top=58;
   if (infoRect && left < infoRect.right-stageRect.left && top < infoRect.bottom-stageRect.top)
    top=infoRect.bottom-stageRect.top+8;
   top=Math.min(top,Math.max(8,bottom-stageRect.top-160));
   trackingPanel.style.top=`${top}px`;
   trackingPanel.style.left=`${left}px`;
   trackingPanel.style.width=`${Math.max(240,Math.min(320,stageRect.width-left-24))}px`;
   trackingPanel.style.maxHeight=`${Math.max(96,bottom-stageRect.top-top-8)}px`;
  };
  positionPanel();
  if (typeof ResizeObserver==='function') {
   const observer=new ResizeObserver(positionPanel);
   observer.observe(stage);
   const cameraPanel=document.getElementById('cameraPanel');
   if (cameraPanel) observer.observe(cameraPanel);
   const objectInfo=document.getElementById('objectInfo');
   if (objectInfo) observer.observe(objectInfo);
  }
  setTrackingTab(trackingTab);
  trackingPanel._status = {
   rider:riderStatus, occ_xe:occStatus, occ:relStatus, auto_yaw:autoYawStatus, id:idStatus, relation:relationInfo, align:alignStatus,
   selectedId:selectedTrackId.input, selectedName:selectedTrackName.input,
  };
  updateAutoYawPanel();
 }
 function trackingRange(prefix) {
  const count = manifest?.frame_order.length || 0;
  const read = suffix => document.getElementById(`${prefix}${suffix}`).value.trim();
  const from = Number(read('From') || 1), to = Number(read('To') || count);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > count) throw new Error(`Khoảng frame không hợp lệ (1…${count})`);
  return manifest.frame_order.slice(from - 1, to);
 }
 function trackingMessage(tab, text, bad = false) {
  const node = trackingPanel?._status?.[tab]; if (!node) return;
  node.textContent = text; node.classList.toggle('error', bad);
 }
 function updateAutoYawPanel() {
  const controls = trackingPanel?._autoYaw;
  if (!controls) return;
  if (autoYawBenchmark && autoYawBenchmark.sceneId !== manifest?.id) {
   autoYawBenchmark = null; autoYawCloudScan = null; autoYawUndoSnapshot = null;
  }
  const object = activeObject();
  const track = object && current?.objects.includes(object) ? trackOf(object.id) : null;
  const canLock = editing && !!track && Number.isFinite(object?.rotation?.[2]) && !fixedHistoryBusy
   && !globalThis.AnnotationClassLocks?.locked(track);
  const hasBenchmark = !!autoYawBenchmark && autoYawBenchmark.sceneId === manifest?.id;
  const benchmarkTrack = hasBenchmark ? trackOf(autoYawBenchmark.id) : null;
  controls.start.disabled = controls.end.disabled = autoYawBusy || !editing || !manifest || fixedHistoryBusy;
  controls.distance.disabled = autoYawBusy || !editing || !manifest || fixedHistoryBusy;
  controls.lock.disabled = autoYawBusy || !canLock;
  controls.preview.disabled = autoYawBusy || !hasBenchmark;
  controls.apply.disabled = autoYawBusy || !hasBenchmark || !editing || fixedHistoryBusy
   || !benchmarkTrack || !!globalThis.AnnotationClassLocks?.locked(benchmarkTrack);
  controls.undo.disabled = autoYawBusy || !autoYawUndoSnapshot || undo[undo.length - 1] !== autoYawUndoSnapshot;
 }
 function setAutoYawStatus(text, bad = false) {
  trackingMessage('auto_yaw',text,bad);
  updateAutoYawPanel();
 }
 function autoYawFrameRange() {
  if (!manifest || !current) throw new Error('Chưa mở scene/frame.');
  const controls = trackingPanel._autoYaw, count = manifest.frame_order.length;
  const startText = controls.start.value.trim(), endText = controls.end.value.trim();
  if (!startText && !endText) {
   const index = manifest.frame_order.indexOf(current.frame);
   if (index < 0) throw new Error('Không xác định được frame chuẩn trong scene.');
   return {from:Math.max(0,index-1),to:Math.min(count-1,index+1),automatic:true};
  }
  const from = Number(startText), to = Number(endText);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > count) {
   throw new Error(`Khoảng frame Auto yaw không hợp lệ (1…${count}); nhập cả hai đầu hoặc để trống cả hai.`);
  }
  return {from:from-1,to:to-1,automatic:false};
 }
 function autoYawSceneKey() {
  return manifest ? `${manifest.id}|${manifest.frame_order.join(',')}` : '';
 }
 function autoYawDistanceMeters() {
  const value=Number(trackingPanel?._autoYaw?.distance.value);
  if (!Number.isFinite(value) || value<4 || value>500)
   throw new Error('Phạm vi LiDAR phải nằm trong khoảng 4–500 m.');
  return value;
 }
 async function loadAutoYawCloud(frame,maxRange) {
  const lidar = annotationAutoYawLidarProcessor;
  if (typeof window.getAnnotationLidarPoints !== 'function') {
   throw new Error('Không truy cập được point cloud từ bộ đọc Annotation.');
  }
  const positions = await window.getAnnotationLidarPoints(frame);
  const ground = lidar.estimateGround(positions,maxRange);
  const cloud = lidar.sampleCloud(positions,ground,maxRange);
  if (cloud.points.length < 90) throw new Error('Quá ít điểm LiDAR phía trên mặt đường.');
  return cloud;
 }
 async function scanAutoYawClouds(sceneKey,from,to,sourceFrame,sourceId,sourceYaw,maxRange) {
  const lidar = annotationAutoYawLidarProcessor, entries = new Map(), failures = [];
  let previous, prior, matched = 0;
  for (let index=from; index<=to; index++) {
   const frame = manifest.frame_order[index];
   setAutoYawStatus(`Đang đo góc LiDAR F${index+1}/${to+1}…`);
   await new Promise(resolve => setTimeout(resolve,0));
   let cloud;
   try {
    cloud = await loadAutoYawCloud(frame,maxRange);
   } catch (error) {
    if (autoYawSceneKey() !== sceneKey || current?.frame !== sourceFrame || selected !== sourceId
        || activeObject()?.rotation?.[2] !== sourceYaw) {
     throw new Error('Scene, frame hoặc box đã thay đổi khi đo góc LiDAR.');
    }
    failures.push(`F${index+1}: ${error.message}`);
    previous = prior = undefined;
    continue;
   }
   if (autoYawSceneKey() !== sceneKey || current?.frame !== sourceFrame || selected !== sourceId
       || activeObject()?.rotation?.[2] !== sourceYaw) {
    throw new Error('Scene, frame, box hoặc yaw đã thay đổi khi đo góc LiDAR.');
   }
   let entry = {segment:String(frame),angle:0};
   if (previous) {
    try {
     prior = lidar.estimateRotation(previous.cloud,cloud,prior);
     entry = {segment:previous.entry.segment,angle:previous.entry.angle-prior.angle};
     matched++;
    } catch (error) {
     failures.push(`F${index} → F${index+1}: ${error.message}`);
     prior = undefined;
    }
   }
   entries.set(String(frame),entry);
   previous = {cloud,entry};
  }
  if (autoYawSceneKey() !== sceneKey) throw new Error('Scene đã thay đổi khi đo góc LiDAR.');
  return {sceneKey,from,to,maxRange,entries,matched,failures};
 }
 function getAutoYawEntry(frame) {
  return autoYawCloudScan?.sceneKey === autoYawSceneKey()
   ? autoYawCloudScan.entries.get(String(frame)) : undefined;
 }
 async function lockAutoYaw() {
  if (autoYawBusy || fixedHistoryBusy) return;
  const controls = trackingPanel?._autoYaw;
  let sceneKey, sourceFrame, sourceId, sourceYaw;
  try {
   if (!editing || !manifest || !current) throw new Error('Auto yaw chỉ dùng trong chế độ Annotation.');
   const object = activeObject();
   if (!object || !current.objects.includes(object) || !Number.isFinite(object.rotation?.[2])) {
    throw new Error('Chọn box 3D có yaw hợp lệ ở frame chuẩn.');
   }
   const targetRange = autoYawFrameRange();
   const maxRange=autoYawDistanceMeters();
   const sourceIndex = manifest.frame_order.indexOf(current.frame);
   if (sourceIndex < 0) throw new Error('Không xác định được frame chuẩn trong scene.');
   const scanFrom = Math.min(targetRange.from,sourceIndex), scanTo = Math.max(targetRange.to,sourceIndex);
   if (scanFrom === scanTo) throw new Error('Chọn khoảng có ít nhất một frame ngoài frame chuẩn.');
   sceneKey = autoYawSceneKey(); sourceFrame = current.frame; sourceId = object.id; sourceYaw = object.rotation[2];
   autoYawBusy = true; autoYawBenchmark = null; autoYawUndoSnapshot = null; updateAutoYawPanel();
   const cached = autoYawCloudScan?.sceneKey === sceneKey && autoYawCloudScan.maxRange===maxRange
    && autoYawCloudScan.from <= scanFrom && autoYawCloudScan.to >= scanTo;
   const cloudScan = cached ? autoYawCloudScan : await scanAutoYawClouds(sceneKey,scanFrom,scanTo,sourceFrame,sourceId,sourceYaw,maxRange);
   const latest = activeObject();
   if (autoYawSceneKey() !== sceneKey || current?.frame !== sourceFrame || selected !== sourceId
       || !latest || latest.rotation?.[2] !== sourceYaw) {
    throw new Error('Frame, box hoặc yaw đã thay đổi; chọn lại box rồi chốt yaw.');
   }
   const reference = cloudScan.entries.get(String(sourceFrame));
   const connected = manifest.frame_order.slice(targetRange.from,targetRange.to+1).some(frame =>
    frame !== sourceFrame && cloudScan.entries.get(String(frame))?.segment === reference?.segment);
   if (!reference || !connected) {
    throw new Error([`Không nối được F${toolNo(sourceFrame)} với frame đích bằng point cloud.`,...cloudScan.failures].join('\n'));
   }
   autoYawCloudScan = cloudScan;
   autoYawBenchmark = {sceneId:manifest.id,sceneKey,frame:sourceFrame,frameNo:toolNo(sourceFrame),
    id:sourceId,yaw:sourceYaw,from:targetRange.from,to:targetRange.to,maxRange};
   if (targetRange.automatic) {
    controls.start.value = String(targetRange.from+1);
    controls.end.value = String(targetRange.to+1);
   }
   setAutoYawStatus(`Đã chốt yaw ID ${trackOf(sourceId)?.label || sourceId} · chuẩn F${toolNo(sourceFrame)} · căn LiDAR ${cloudScan.matched}/${scanTo-scanFrom} cặp.${cloudScan.failures.length ? ` ${cloudScan.failures.length} frame/cặp bị bỏ qua.` : ''}`);
  } catch (error) {
   setAutoYawStatus(error.message,true);
  } finally {
   autoYawBusy = false; updateAutoYawPanel();
  }
 }
 function planAutoYaw() {
  if (!autoYawBenchmark || autoYawBenchmark.sceneId !== manifest?.id) throw new Error('Chọn box rồi chốt yaw ở frame chuẩn.');
  if (autoYawBenchmark.sceneKey !== autoYawSceneKey()) throw new Error('Chuẩn thuộc scene khác. Hãy chốt lại yaw trong scene này.');
  if (autoYawDistanceMeters()!==autoYawBenchmark.maxRange)
   throw new Error('Phạm vi LiDAR đã thay đổi; hãy chốt lại yaw theo phạm vi mới.');
  const targetRange = autoYawFrameRange(), track = trackOf(autoYawBenchmark.id);
  if (!track) throw new Error('Không tìm thấy track đã chốt.');
  const reference = getAutoYawEntry(autoYawBenchmark.frame);
  if (!reference) throw new Error('Frame chuẩn chưa có góc từ LiDAR. Chốt lại yaw.');
  const fromFrame = manifest.frame_order[targetRange.from], toFrame = manifest.frame_order[targetRange.to];
  const requested = new Set(track.frames.filter(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return index >= targetRange.from && index <= targetRange.to && frame !== autoYawBenchmark.frame;
  }));
  const sourceObject = current?.objects.find(object=>object.id===autoYawBenchmark.id);
  const before = transformGeometrySnapshot(track,requested,current?.frame,sourceObject), after = structuredClone(before);
  const updated = [], skipped = [];
  for (const geometry of after) {
   const frameIndex = manifest.frame_order.indexOf(geometry.frame), entry = getAutoYawEntry(geometry.frame);
   if (!entry || entry.segment !== reference.segment) {
    skipped.push(`F${frameIndex+1}: không nối được góc LiDAR với frame chuẩn.`);
    continue;
   }
   if (!Number.isFinite(geometry.rotation?.[2])) {
    skipped.push(`F${frameIndex+1}: box đích thiếu yaw hợp lệ.`);
    continue;
   }
   const angle = normalizeAngle(autoYawBenchmark.yaw + reference.angle - entry.angle);
   if (!Number.isFinite(angle)) {
    skipped.push(`F${frameIndex+1}: yaw tính được không hợp lệ.`);
    continue;
   }
   const previous = geometry.rotation[2];
   if (Math.abs(normalizeAngle(angle-previous)) <= 1e-10) continue;
   geometry.rotation[2] = angle;
   updated.push({frame:geometry.frame,frameNo:frameIndex+1,previous,yaw:angle});
  }
  const changedFrames = new Set(updated.map(item=>item.frame));
  const beforeChanged = before.filter(geometry=>changedFrames.has(geometry.frame));
  const afterChanged = after.filter(geometry=>changedFrames.has(geometry.frame));
  if (!updated.length && !skipped.length) {
   return {track,fromFrame,toFrame,before:[],after:[],updated,skipped,empty:true};
  }
  return {track,fromFrame,toFrame,before:beforeChanged,after:afterChanged,updated,skipped};
 }
 function autoYawPlanMessage(plan) {
  if (plan.empty) return 'Các frame trong khoảng đã có yaw phù hợp; không cần cập nhật.';
  const degrees = value => `${(value*180/Math.PI).toFixed(2)}°`;
  return [
   `Xem trước: ${plan.updated.length} frame sẽ đổi yaw · ${plan.skipped.length} frame bị bỏ qua.`,
   ...plan.updated.map(item=>`F${item.frameNo} · ${degrees(item.previous)} → ${degrees(item.yaw)}`),
   ...plan.skipped,
  ].join('\n');
 }
 async function previewAutoYaw() {
  if (autoYawBusy) return;
  try {
   const plan = planAutoYaw();
   setAutoYawStatus(autoYawPlanMessage(plan),plan.updated.length===0 && plan.skipped.length>0);
  } catch (error) { setAutoYawStatus(error.message,true); }
 }
 async function applyAutoYaw() {
  if (globalThis.AnnotationClassLocks && geometryBlocked()) return;
  if (autoYawBusy || fixedHistoryBusy) return;
  let sceneId, frame, id, historyBusy = false;
  try {
   if (!editing || !manifest || !current) throw new Error('Auto yaw chỉ dùng trong chế độ Annotation.');
   const benchmark=autoYawBenchmark;
   if (!benchmark || benchmark.sceneId!==manifest.id) throw new Error('Chọn box rồi chốt yaw ở frame chuẩn.');
   sceneId=manifest.id;frame=current.frame;id=benchmark.id;
   autoYawBusy=true;updateAutoYawPanel();
   await flush();
   if (manifest?.id!==sceneId || current?.frame!==frame) {
    throw new Error('Frame, scene hoặc đối tượng đã thay đổi; hãy xem trước lại Auto yaw.');
   }
   if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa áp dụng Auto yaw.');
   if (frame===benchmark.frame) {
    const reference=current.objects.find(object=>object.id===id);
    if (!reference || Math.abs(normalizeAngle(reference.rotation[2]-benchmark.yaw))>1e-10) {
     throw new Error('Yaw frame chuẩn đã thay đổi; hãy chốt lại yaw trước khi áp dụng.');
    }
   }
   const plan=planAutoYaw();
   if (!plan.updated.length) {
    setAutoYawStatus(autoYawPlanMessage(plan),plan.skipped.length>0);
    return;
   }
   fixedHistoryBusy=true;historyBusy=true;updatePanel();
   const pre=snap(), result=await api('/api/track',{
    scene_id:sceneId,track_id:id,action:'restore_geometries',geometries:plan.after,
   });
   if (manifest?.id!==sceneId) throw new Error('Scene đã thay đổi trong lúc áp dụng Auto yaw.');
   const after=transformGeometrySnapshot(result.track,result.frames);
   const beforeByFrame=new Map(plan.before.map(geometry=>[geometry.frame,geometry]));
   const before=result.frames.map(targetFrame=>beforeByFrame.get(targetFrame)).filter(Boolean);
   if (before.length!==result.frames.length) throw new Error('Không tạo đủ dữ liệu Undo cho các frame đã đổi yaw.');
   pushUndo(pre,`Auto yaw ID ${trackOf(id)?.label || id}`);
   trackTransformUndoSnapshots.set(pre,{id,sceneId,before,after});
   autoYawUndoSnapshot=pre;
   applyTrackResult(id,result);
   let keyError=null;
   try { await persistKeyFrames(id,result.frames,true); }
   catch(error) { keyError=error; }
   const currentFrameChanged = result.frames.includes(current?.frame);
   const updatedCurrent = currentFrameChanged
    && applySavedTrackGeometryFrame(change.id,result.track,current.frame);
   if (currentFrameChanged && !updatedCurrent) await reloadFrame();
   else {
    refresh();
    if (currentFrameChanged) scheduleTimelineWarningScan();
   }
   completeUndo(pre,`Auto yaw ID ${trackOf(id)?.label || id}`);
   const summary=`Đã cập nhật yaw cho ${result.frames.length} frame.`;
   setAutoYawStatus(keyError?`${summary} Không lưu được Key: ${keyError.message}`:`${summary} ✓${plan.skipped.length?` · Bỏ qua ${plan.skipped.length} frame` : ''}`,!!keyError);
   status(keyError?`${summary} Không lưu được Key: ${keyError.message}`:`${summary} ✓`,!!keyError);
  } catch(error) {
   setAutoYawStatus(error.message,true);
   status(`Auto yaw thất bại: ${error.message}`,true);
  } finally {
   if (historyBusy) fixedHistoryBusy=false;
   autoYawBusy=false;
   updateAutoYawPanel();
   if (historyBusy) updatePanel();
  }
 }
 async function undoAutoYaw() {
  if (!autoYawUndoSnapshot || undo[undo.length-1]!==autoYawUndoSnapshot || autoYawBusy || fixedHistoryBusy) return;
  await step(true);
  if (undo[undo.length-1]!==autoYawUndoSnapshot) {
   autoYawUndoSnapshot=null;
   setAutoYawStatus('Đã hoàn tác Auto yaw.');
  }
 }
 // [PHASE:P6] Apply selected Transform fields over a validated frame range.
 const TRANSFORM_TRACK_FIELDS = ['L','W','H','x','y','z','yaw','pitch','roll'];
 function updateTransformTrackPanel() {
  const controls = trackingPanel?._transform;
  if (!controls) return;
  const track = selected && manifest ? trackOf(selected) : null;
  const key = `${manifest?.id || ''}|${selected || ''}`;
  const baselineKey = `${manifest?.id || ''}|${current?.frame || ''}|${selected || ''}`;
  for (const savedKey of transformEditBaselines.keys()) {
   if (savedKey !== baselineKey) transformEditBaselines.delete(savedKey);
  }
  if (controls.rangeFor !== key) {
   controls.rangeFor = key;
   const count = manifest?.frame_order.length || 0;
   const first = track?.frames.length ? Math.min(...track.frames) : manifest?.frame_order[0];
   const last = track?.frames.length ? Math.max(...track.frames) : manifest?.frame_order.at(-1);
   controls.start.value = first === undefined ? '' : String(toolNo(first));
   controls.end.value = last === undefined ? '' : String(toolNo(last));
   controls.start.max = controls.end.max = String(count);
  }
  controls.trackName.textContent = track ? `Track ${track.label || track.id}` : 'Track —';
  controls.trackName.title = track ? `ID ${track.id} · ${track.class}` : 'Track đang chọn';
  for (const checkbox of Object.values(controls.fields)) checkbox.disabled = !editing || !track || fixedHistoryBusy;
  controls.start.disabled = controls.end.disabled = !editing || !track || fixedHistoryBusy;
  controls.auto.disabled = !editing || !track || fixedHistoryBusy;
  controls.apply.disabled = !editing || !track || !activeObject() ||
   fixedHistoryBusy || !TRANSFORM_TRACK_FIELDS.some(field => controls.fields[field].checked);
 }
 function transformTrackRange() {
  const count = manifest?.frame_order.length || 0, controls = trackingPanel?._transform;
  const start = Number(controls?.start.value), end = Number(controls?.end.value);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > count) {
   throw new Error(`Khoảng frame Transform không hợp lệ (1…${count})`);
  }
  return {start:manifest.frame_order[start - 1], end:manifest.frame_order[end - 1], startIndex:start, endIndex:end};
 }
 function transformGeometrySnapshot(track, frames, sourceFrame, sourceObject) {
  const selectedFrames = new Set(frames);
  const samples = (track?.samples || []).filter(sample => selectedFrames.has(sample.frame));
  if (samples.length !== selectedFrames.size) throw new Error('Thiếu geometry của một số frame; hãy tải lại scene rồi thử lại.');
  return samples.map(sample => ({
   frame:sample.frame,
   center:(sample.frame === sourceFrame ? sourceObject.center : sample.center).slice(),
   size:(sample.frame === sourceFrame ? sourceObject.size : sample.size).slice(),
   rotation:(sample.frame === sourceFrame ? sourceObject.rotation : sample.rotation).slice(),
  }));
 }
 function updateOneSidePanel() {
  const controls=trackingPanel?._oneSide;
  if (!controls) return;
  const object=activeObject(), track=selected && manifest ? trackOf(selected) : null;
  const key=`${manifest?.id || ''}|${current?.frame || ''}|${selected || ''}`;
  const rangeKey=`${manifest?.id || ''}|${selected || ''}`;
  if (oneSidePreview && (oneSidePreview.sceneId!==manifest?.id
      || oneSidePreview.frame!==current?.frame || oneSidePreview.id!==selected)) {
   const stale=oneSidePreview;
   oneSidePreview=null;
   if (stale.sceneId===manifest?.id && stale.frame===current?.frame
       && current?.objects.includes(stale.object)) {
    if (oneSideGeometryMatches(stale.object,stale.after)) {
     stale.object.center=stale.before.center.slice();
     stale.object.size=stale.before.size.slice();
     stale.object._dirty=stale.before.dirty;
     liveBox(stale.object);
    }
   }
  }
  if (controls.fieldFor!==key) {
   controls.fieldFor=key;
   for (const field of ['L','W','H']) {
    controls.dirty[field]=false;
    controls.inputs[field].classList.remove('changed');
    const index={L:0,W:1,H:2}[field];
    controls.inputs[field].value=object ? Number(object.size[index]).toFixed(2) : '';
   }
  }
  if (controls.rangeFor!==rangeKey) {
   controls.rangeFor=rangeKey;
   const count=manifest?.frame_order.length || 0;
   const first=track?.frames.length ? Math.min(...track.frames) : manifest?.frame_order[0];
   const last=track?.frames.length ? Math.max(...track.frames) : manifest?.frame_order.at(-1);
   controls.start.value=first===undefined?'':String(toolNo(first));
   controls.end.value=last===undefined?'':String(toolNo(last));
   controls.start.max=controls.end.max=String(count);
  }
  if (controls.fieldFor===key && object && !oneSidePreview) {
   for (const field of ['L','W','H']) {
    const input=controls.inputs[field], index={L:0,W:1,H:2}[field];
    if (!controls.dirty[field] && document.activeElement!==input)
     input.value=Number(object.size[index]).toFixed(2);
   }
  }
  const enabled=editing && !!track && !!object && !fixedHistoryBusy
   && !globalThis.AnnotationClassLocks?.locked(track);
  for (const field of ['L','W','H']) {
   controls.inputs[field].disabled=!enabled;
   for (const button of controls.sideButtons[field]) button.disabled=!enabled || !!oneSidePreview;
  }
  controls.start.disabled=controls.end.disabled=!enabled;
  controls.previewButton.disabled=!enabled || fixedHistoryBusy;
  controls.revertButton.disabled=!oneSidePreview;
  controls.applyButton.disabled=!enabled || fixedHistoryBusy;
 }
 function oneSideGeometryMatches(object,geometry) {
  return ['center','size'].every(key=>object[key].every((value,index)=>Math.abs(value-geometry[key][index])<1e-6));
 }
 function oneSideOperations() {
  const controls=trackingPanel?._oneSide, operations=[];
  if (!controls) throw new Error('Không tìm thấy bảng Đổi 1 phía.');
  for (const field of ['L','H','W']) {
   if (!controls.dirty[field]) continue;
   const raw=controls.inputs[field].value.trim();
   if (!raw) continue;
   const value=Number(raw);
   if (!Number.isFinite(value) || value<0.01)
    throw new Error(`Kích thước ${field} phải là số từ 0,01 m trở lên.`);
   operations.push({field,value,sign:controls.directions[field]});
  }
  if (!operations.length) throw new Error('Nhập kích thước mới cho ít nhất một phía L, H hoặc W.');
  return operations;
 }
 function oneSideFrameRange() {
  if (!manifest || !current) throw new Error('Chưa mở scene/frame.');
  const controls=trackingPanel._oneSide, count=manifest.frame_order.length;
  const start=Number(controls.start.value), end=Number(controls.end.value);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start<1 || end<start || end>count)
   throw new Error(`Khoảng frame Đổi 1 phía không hợp lệ (1…${count}).`);
  const selectedFrames=new Set(manifest.frame_order.slice(start-1,end));
  return {start,end,frames:trackOf(selected)?.frames.filter(frame=>selectedFrames.has(frame)) || []};
 }
 function oneSidePlan() {
  const object=activeObject(), track=selected && manifest ? trackOf(selected) : null;
  if (!editing || !manifest || !current) throw new Error('Đổi 1 phía chỉ dùng trong chế độ Annotation.');
  if (!object || !track || object.id!==selected) throw new Error('Chọn một ID có box ở frame hiện tại trước.');
  if (globalThis.AnnotationClassLocks?.locked(track)) throw new Error(globalThis.AnnotationClassLocks.warning);
  const operations=oneSideOperations(), range=oneSideFrameRange();
  if (!range.frames.length) throw new Error('ID không có box trong khoảng frame đã chọn.');
  const before=transformGeometrySnapshot(track,range.frames,current.frame,object);
  const after=before.map(geometry=>annotationOneSideGeometry(geometry,operations));
  const changedFrames=new Set(after.filter((geometry,index)=>
   !oneSideGeometryMatches({center:geometry.center,size:geometry.size},before[index]))
   .map(geometry=>geometry.frame));
  const changedBefore=before.filter(geometry=>changedFrames.has(geometry.frame));
  const changedAfter=after.filter(geometry=>changedFrames.has(geometry.frame));
  return {track,range,operations,before:changedBefore,after:changedAfter};
 }
 function setOneSideStatus(text,bad=false) {
  const node=trackingPanel?._oneSide?.status;
  if (!node) return;
  node.textContent=text;
  node.classList.toggle('error',bad);
 }
 function previewOneSide() {
  try {
   if (oneSidePreview) revertOneSide();
   const object=activeObject(), operations=oneSideOperations();
   if (!object) throw new Error('Chưa chọn đối tượng.');
   const after=annotationOneSideGeometry({
    frame:current.frame,center:object.center,size:object.size,rotation:object.rotation,
   },operations);
   if (oneSideGeometryMatches(object,after)) {
    setOneSideStatus('Kích thước đã đúng như giá trị nhập; không có gì thay đổi.');
    return;
   }
   oneSidePreview={sceneId:manifest.id,frame:current.frame,id:object.id,object,
    before:{center:object.center.slice(),size:object.size.slice(),dirty:object._dirty},
    after:{center:after.center.slice(),size:after.size.slice()}};
   object.center=after.center.slice(); object.size=after.size.slice();
   refresh();
   const description=operations.map(operation=>`${operation.field} ${operation.value.toFixed(2)} m`).join(', ');
   setOneSideStatus(`Đang xem thử ${description}. Hoàn lại để hủy, hoặc áp dụng để cập nhật track.`);
  } catch (error) { setOneSideStatus(error.message,true); }
 }
 function revertOneSide(redraw=true) {
  const preview=oneSidePreview;
  if (!preview) { setOneSideStatus('Không có bản xem thử để hoàn lại.'); return false; }
  oneSidePreview=null;
  if (preview.sceneId!==manifest?.id || preview.frame!==current?.frame
      || !current?.objects.includes(preview.object) || !oneSideGeometryMatches(preview.object,preview.after)) {
   setOneSideStatus('Bản xem thử đã thay đổi hoặc frame đã chuyển; không ghi đè lên chỉnh sửa mới.',true);
   updateOneSidePanel();
   if (redraw && preview.sceneId===manifest?.id && preview.frame===current?.frame) refresh();
   return false;
  }
  preview.object.center=preview.before.center.slice();
  preview.object.size=preview.before.size.slice();
  preview.object._dirty=preview.before.dirty;
  if (redraw) refresh();
  setOneSideStatus('Đã hoàn lại box như trước khi xem thử.');
  return true;
 }
 async function applyOneSide() {
  if (globalThis.AnnotationClassLocks && geometryBlocked()) return;
  if (fixedHistoryBusy) return;
  let sceneId,frame,id;
  try {
   const object=activeObject();
   if (!editing || !manifest || !current) throw new Error('Đổi 1 phía chỉ dùng trong chế độ Annotation.');
   if (!object || object.id!==selected) throw new Error('Chọn một ID có box ở frame hiện tại trước.');
   sceneId=manifest.id; frame=current.frame; id=selected;
   if (oneSidePreview) revertOneSide();
   await flush();
   if (manifest?.id!==sceneId || current?.frame!==frame || selected!==id)
    throw new Error('Frame, scene hoặc đối tượng đã thay đổi; hãy áp dụng lại.');
   if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa áp dụng Đổi 1 phía.');
   const plan=oneSidePlan();
   if (!plan.after.length) {
    setOneSideStatus('Kích thước đã đúng như giá trị nhập; không có frame nào cần cập nhật.');
    return;
   }
   fixedHistoryBusy=true; updatePanel();
   const pre=snap(), result=await api('/api/track',{
    scene_id:sceneId,track_id:id,action:'restore_geometries',geometries:plan.after,
   });
   if (manifest?.id!==sceneId) throw new Error('Scene đã thay đổi trong lúc áp dụng Đổi 1 phía.');
   const after=transformGeometrySnapshot(result.track,result.frames);
   const beforeByFrame=new Map(plan.before.map(geometry=>[geometry.frame,geometry]));
   const before=result.frames.map(targetFrame=>beforeByFrame.get(targetFrame)).filter(Boolean);
   if (before.length!==result.frames.length) throw new Error('Không tạo đủ dữ liệu Undo cho các frame đã đổi.');
   pushUndo(pre,`Đổi 1 phía ID ${trackOf(id)?.label || id}`);
   trackTransformUndoSnapshots.set(pre,{id,sceneId,before,after});
   applyTrackResult(id,result);
   let keyError=null;
   try { await persistKeyFrames(id,result.frames,true); }
   catch (error) { keyError=error; }
   const currentFrameChanged=result.frames.includes(current?.frame);
   const updatedCurrent=currentFrameChanged
    && applySavedTrackGeometryFrame(id,result.track,current.frame);
   if (currentFrameChanged && !updatedCurrent) await reloadFrame();
   else {
    refresh();
    if (currentFrameChanged) scheduleTimelineWarningScan();
   }
   completeUndo(pre,`Đổi 1 phía ID ${trackOf(id)?.label || id}`);
   setOneSideStatus(keyError
    ? `Đã cập nhật ${result.frames.length} frame nhưng không lưu được Key: ${keyError.message}`
    : `Đã cập nhật ${result.frames.length} frame · ${plan.operations.map(operation=>operation.field).join('/')} ✓`,!!keyError);
  } catch (error) {
   setOneSideStatus(error.message,true);
   status(`Đổi 1 phía thất bại: ${error.message}`,true);
  } finally {
   fixedHistoryBusy=false;
   updatePanel();
  }
 }
 function changeTransformField(key, raw) {
  const controls = trackingPanel?._transform, object = activeObject();
  const selectedForTrack = !!controls?.fields[key]?.checked, auto = !!controls?.auto.checked;
  const baselineKey = `${manifest?.id || ''}|${current?.frame || ''}|${object?.id || ''}`;
  if (object && !transformEditBaselines.has(baselineKey)) {
   transformEditBaselines.set(baselineKey, {
    center:object.center.slice(), size:object.size.slice(), rotation:object.rotation.slice(),
   });
  }
  const fixedField = !!object && trackFixedAtFrame(object.id, current.frame) && ['L','W','H'].includes(key);
  if (auto && fixedField && !selectedForTrack) {
   status(`Đánh dấu ${key} trong “Trường áp dụng cho các frame” trước khi sửa Fixed.`, true);
   updatePanel();
   return;
  }
  const applied = applyField(key, raw, {skipFixedPropagation:fixedField && selectedForTrack});
  if (applied && auto && selectedForTrack) void applyTransformToTrack([key], true);
 }
 let scopedGeometryPending = null;
 function applyScopedGeometryField(key, raw) {
  const object = activeObject();
  if (!object) {
   status('Chọn một box để chỉnh sửa hình học', true);
   updatePanel();
   return false;
  }
  if (globalThis.AnnotationClassLocks && geometryBlocked(object)) return false;
  const baselineKey = `${manifest.id}|${current.frame}|${object.id}`;
  if (!transformEditBaselines.has(baselineKey)) {
   transformEditBaselines.set(baselineKey, {
    center:object.center.slice(), size:object.size.slice(), rotation:object.rotation.slice(),
   });
  }
  if (!applyField(key, raw, {skipFixedPropagation:true})) return false;
  if (scopedGeometryPending?.key !== baselineKey) {
   scopedGeometryPending = {key:baselineKey, fields:new Set(), beforeSourceObject:transformEditBaselines.get(baselineKey)};
  }
  scopedGeometryPending.fields.add(key);
  updatePanel();
  return true;
 }
 async function applyScopedGeometry() {
  const pending = scopedGeometryPending, object = activeObject(), range = bulkRangeValues();
  if (!pending || !object || pending.key !== `${manifest.id}|${current.frame}|${object.id}`) {
   status('Nhập giá trị trong frame hiện tại trước khi áp dụng theo phạm vi', true);
   updatePanel();
   return false;
  }
  if (!range) {
   status('Phạm vi frame không hợp lệ', true);
   updatePanel();
   return false;
  }
  const sourceIndex = manifest.frame_order.indexOf(current.frame);
  if (sourceIndex < manifest.frame_order.indexOf(range.start)
      || sourceIndex > manifest.frame_order.indexOf(range.end)) {
   status('Phạm vi áp dụng cần bao gồm frame hiện tại', true);
   updatePanel();
   return false;
  }
  const applied = await applyTransformToTrack([...pending.fields], false, {
   explicit:true, range, rangeScoped:true,
   beforeSourceObject:pending.beforeSourceObject,
   pendingScopedGeometry:pending,
  });
  updatePanel();
  return applied;
 }
 async function applyTransformToTrack(fields, automatic = false, options = {}) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const controls = trackingPanel?._transform;
  if (fixedHistoryBusy || !controls) return false;
  const id = selected, object = activeObject(), track = id && trackOf(id);
  let busyScene;
  try {
   if (!editing || !manifest || !current) throw new Error('Transform theo Track chỉ dùng trong chế độ Annotation.');
   if (!object || !track || object.id !== id) throw new Error('Chọn một ID có box ở frame hiện tại trước.');
   const selectedFields = fields || TRANSFORM_TRACK_FIELDS.filter(field => controls.fields[field].checked);
   if (!selectedFields.length) throw new Error('Tick ít nhất một trường Transform cần áp dụng.');
   if (selectedFields.some(field => !TRANSFORM_TRACK_FIELDS.includes(field)
       || (!options.explicit && !controls.fields[field].checked))) {
    throw new Error('Trường tự động áp dụng chưa được chọn.');
   }
   const range = options.range || transformTrackRange(), sceneId = manifest.id, sourceFrame = current.frame;
   const baselineKey = `${sceneId}|${sourceFrame}|${id}`;
   const baseline = transformEditBaselines.get(baselineKey);
   const fixedRange = !options.rangeScoped && annotationFixedTracks.has(id)
    && selectedFields.some(field => ['L','W','H'].includes(field));
   const firstIndex = manifest.frame_order.indexOf(range.start), lastIndex = manifest.frame_order.indexOf(range.end);
   const targetFrames = fixedRange ? track.frames.slice() : track.frames.filter(frame => {
    const index = manifest.frame_order.indexOf(frame);
    return index >= firstIndex && index <= lastIndex;
   });
   if (!targetFrames.length) throw new Error('ID không có box trong khoảng frame đã chọn.');
   const before = transformGeometrySnapshot(
    track, targetFrames, sourceFrame, options.beforeSourceObject || object,
   );
   fixedHistoryBusy = true; busyScene = sceneId; updateTransformTrackPanel(); updatePanel();
   controls.status.textContent = automatic ? 'Đang tự động áp dụng Transform…' : 'Đang áp dụng Transform…';
   controls.status.classList.remove('error');
   await flush();
   if (manifest?.id !== sceneId || current?.frame !== sourceFrame || selected !== id) {
    throw new Error('Frame hoặc đối tượng đã thay đổi; hãy áp dụng Transform lại.');
   }
   if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa áp dụng Transform theo Track.');
   const pre = snap();
   const result = await api('/api/track', {
    scene_id:sceneId, track_id:id, action:'transform_fields',
    source_frame:sourceFrame, source_before_center:baseline?.center || object.center.slice(),
    start:range.start, end:range.end, fields:selectedFields,
    range_scoped:options.rangeScoped === true,
   });
   if (manifest?.id !== sceneId) return false;
   const after = transformGeometrySnapshot(result.track, result.frames);
   pushUndo(pre, `Transform theo Track ID ${trackOf(id)?.label || id}`);
   trackTransformUndoSnapshots.set(pre,{id,sceneId,before,after});
   transformEditBaselines.delete(baselineKey);
   if (options.pendingScopedGeometry === scopedGeometryPending) scopedGeometryPending = null;
   applyTrackResult(id,result);
   let keyError = null;
   try { await persistKeyFrames(id,result.frames,true); }
   catch (error) { keyError = error; }
   const currentFrameChanged=result.frames.includes(current?.frame);
   const updatedCurrent=currentFrameChanged
    && applySavedTrackGeometryFrame(id,result.track,current.frame);
   if (currentFrameChanged && !updatedCurrent) await reloadFrame();
   else {
    refresh();
    if (currentFrameChanged) scheduleTimelineWarningScan();
   }
   completeUndo(pre, `Transform theo Track ID ${trackOf(id)?.label || id}`);
   const fixedNote = result.fixed_range ? ' · Fixed: đồng bộ kích thước toàn bộ ID' : '';
   if (keyError) {
    controls.status.textContent = `Đã áp dụng ${result.frames.length} frame${fixedNote}, nhưng không lưu được Key: ${keyError.message}`;
    controls.status.classList.add('error');
    status(`Transform đã cập nhật nhưng không lưu được Key: ${keyError.message}`,true);
   } else {
    controls.status.textContent = `Đã áp dụng ${result.frames.length} frame${fixedNote} ✓`;
    controls.status.classList.remove('error');
    status(`Đã áp dụng Transform cho ID ${trackOf(id)?.label || id} ở ${result.frames.length} frame${fixedNote} ✓`);
   }
   return !keyError;
  } catch (error) {
   if (!busyScene || manifest?.id === busyScene) {
    controls.status.textContent = error.message;
    controls.status.classList.add('error');
    status(`Transform theo Track thất bại: ${error.message}`,true);
   }
   return false;
  } finally {
   fixedHistoryBusy = false;
   updateTransformTrackPanel();
   updatePanel();
  }
 }
 function trackingNewId() {
  return globalThis.crypto?.randomUUID?.() || `track-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
 }
 function trackingEulerOffset(object, offset) {
  const rotation = new E.Object3D().rotation.set(...object.rotation, 'XYZ');
  return new E.Vector3(...offset).applyEuler(rotation).toArray();
 }
 function trackingLocalOffset(object, vehicle) {
  const yaw = vehicle.rotation[2], dx = object.center[0] - vehicle.center[0], dy = object.center[1] - vehicle.center[1];
  return [dx * Math.cos(yaw) + dy * Math.sin(yaw), -dx * Math.sin(yaw) + dy * Math.cos(yaw), object.center[2] - vehicle.center[2]];
 }
 function trackingLinkedObject(objects, vehicle, className) {
  const yaw = vehicle.rotation[2];
  return objects.filter(object => object.class === className && object.id !== vehicle.id).map(object => {
   const [x,y] = trackingLocalOffset(object, vehicle);
   return {object, distance:Math.hypot(x,y), x, y};
  }).filter(item => Math.abs(item.x) <= (vehicle.size[0] + item.object.size[0]) / 2 &&
    Math.abs(item.y) <= (vehicle.size[1] + item.object.size[1]) / 2)
   .sort((a,b) => a.distance - b.distance)[0]?.object || null;
 }
 function trackingGeometry(vehicle, kind, cfg, template, offset) {
  if (kind === 'rider') {
   const length = Math.min(cfg.length, vehicle.size[0]), height = template?.size[2] || vehicle.size[2];
   const slack = (vehicle.size[0] - length) / 2;
   const along = offset ? offset[0] : Math.max(-slack, Math.min(slack,
    (cfg.position === 'front' ? slack : cfg.position === 'rear' ? -slack : 0) + cfg.offset));
   const delta = trackingEulerOffset(vehicle, [along, 0, vehicle.size[2] / 2 - height / 2]);
   return {center:vehicle.center.map((value,index) => value + delta[index]), size:[length,vehicle.size[1],height], rotation:vehicle.rotation.slice()};
  }
  const size = template?.size || [2,1,1], dx = (vehicle.size[0]-size[0])/2, dy = (vehicle.size[1]-size[1])/2;
  const baseX = cfg.long === 'auto' ? (offset ? offset[0] : 0) : cfg.long === 'front' ? dx : cfg.long === 'rear' ? -dx : 0;
  const baseY = cfg.side === 'auto' ? (offset ? offset[1] : 0) : cfg.side === 'left' ? dy : cfg.side === 'right' ? -dy : 0;
  const localX = baseX + cfg.longOffset, localY = baseY + cfg.sideOffset;
  const localZ = offset && cfg.long === 'auto' && cfg.side === 'auto' ? offset[2] : (size[2]-vehicle.size[2])/2;
  const yaw = vehicle.rotation[2], delta = [localX*Math.cos(yaw)-localY*Math.sin(yaw),localX*Math.sin(yaw)+localY*Math.cos(yaw),localZ];
  return {center:vehicle.center.map((value,index) => value + delta[index]), size:size.slice(), rotation:vehicle.rotation.slice()};
 }
 function trackingPreviewBox(vehicle, objects, targetClass, cfg) {
  const linked = trackingLinkedObject(objects,vehicle,targetClass);
  const template = linked || {
   id:'tracking-preview',label:'Preview',class:targetClass,color:'#ffad33',size:[2,1,1],
   rotation:vehicle.rotation.slice(),classValues:[],
  };
  const geometry = trackingGeometry(vehicle,'occ_xe',cfg,template,linked ? trackingLocalOffset(linked,vehicle) : null);
  return {...template,...geometry,_trackingPreview:true};
 }
 function clearTrackingPositionPreview() {
  if (!window.annotationTrackingPreview) return;
  window.annotationTrackingPreview = null;
  window.dispatchEvent(new Event('annotation-tracking-preview'));
 }
 function updateOccPositionPreview() {
  const vehicle = editing && activeObject();
  const classes = document.getElementById('trackingOccVehicles').value.split(',').map(value=>value.trim()).filter(Boolean);
  const targetClass = document.getElementById('trackingOccClass').value.trim();
  const longOffset = Number(document.getElementById('trackingOccLongOffset').value);
  const sideOffset = Number(document.getElementById('trackingOccSideOffset').value);
  if (!vehicle || !manifest || !current || trackingPanel?.hidden || trackingTab !== 'occ_xe' ||
      !classes.includes(vehicle.class) || !classByName(targetClass) ||
      !Number.isFinite(longOffset) || !Number.isFinite(sideOffset)) {
   clearTrackingPositionPreview();
   return;
  }
  const object = trackingPreviewBox(vehicle,current.objects,targetClass,{
   long:document.getElementById('trackingOccLong').value,
   side:document.getElementById('trackingOccSide').value,
   longOffset,sideOffset,
  });
  window.annotationTrackingPreview = {sceneId:manifest.id,frame:current.frame,object};
  window.dispatchEvent(new Event('annotation-tracking-preview'));
 }
 async function trackingFrame(frame) {
  const sceneId = manifest.id, pending = pendingFrameEdits.get(frameEditKey(sceneId,frame));
  if (pending) return structuredClone(pending.objects);
  if (current?.frame===frame) return structuredClone(current.objects);
  const data = await api('/api/frame?id='+encodeURIComponent(manifest.id)+'&frame='+frame);
  return data.objects;
 }
 function trackingTrajectory(track, frameOrder) {
  const frameIndex = new Map(frameOrder.map((frame,index) => [frame,index]));
  const samples = (track?.samples || []).map(sample => ({
   frame:sample.frame,index:frameIndex.get(sample.frame),center:sample.center,
  })).filter(sample => Number.isInteger(sample.index) && Array.isArray(sample.center) &&
   Number.isFinite(sample.center[0]) && Number.isFinite(sample.center[1])).sort((a,b) => a.index-b.index);
  const sampleIndex = new Map(samples.map((sample,index) => [sample.frame,index]));
  return {
   yaw(frame, fallback) {
    const index = sampleIndex.get(frame);
    if (index === undefined) return fallback;
    // Fit a local tangent from nearby annotated centers; stopped or sparse tracks use box yaw.
    const points = samples.slice(Math.max(0,index-2),Math.min(samples.length,index+3));
    if (points.length < 2) return fallback;
    const origin = samples[index].index;
    let st=0,stt=0,sx=0,sy=0,stx=0,sty=0;
    for (const point of points) {
     const t=point.index-origin,x=point.center[0],y=point.center[1];
     st+=t;stt+=t*t;sx+=x;sy+=y;stx+=t*x;sty+=t*y;
    }
    const denominator=points.length*stt-st*st;
    if (denominator<=0 || Math.hypot(points[points.length-1].center[0]-points[0].center[0],
        points[points.length-1].center[1]-points[0].center[1])<0.05) return fallback;
    const xSlope=(points.length*stx-st*sx)/denominator;
    const ySlope=(points.length*sty-st*sy)/denominator;
    if (Math.hypot(xSlope,ySlope)<1e-4) return fallback;
    let yaw=Math.atan2(ySlope,xSlope);
    if (Number.isFinite(fallback)) yaw+=Math.round((fallback-yaw)/Math.PI)*Math.PI;
    return normalizeAngle(yaw);
   },
  };
 }
 function trackingTrajectoryGeometry(ref, relation, trajectory, frame) {
  const yaw=trajectory.yaw(frame,ref.rotation[2]);
  const captureYaw=trajectory.yaw(relation.recordFrame,relation.referenceYaw);
  // Rebase the captured offset so the recorded target stays fixed at its source frame.
  const offsetYaw=relation.referenceYaw-captureYaw,c=Math.cos(offsetYaw),s=Math.sin(offsetYaw);
  const x=relation.local[0]*c-relation.local[1]*s,y=relation.local[0]*s+relation.local[1]*c;
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  return {
   center:[ref.center[0]+x*cy-y*sy,ref.center[1]+x*sy+y*cy,ref.center[2]+relation.local[2]],
   yaw:normalizeAngle(yaw+relation.yaw+offsetYaw),
  };
 }
 function trackingRelationMode(mode) {
  return mode === 'auto' ? 'trajectory' : mode;
 }
 async function runTrackGeneration(kind, preview) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const tab = kind === 'rider' ? 'rider' : kind === 'occ_xe' ? 'occ_xe' : 'occ';
  let savedFrames = [], keyTrackId = null;
  try {
   if (!editing || !manifest) throw new Error('Object Tracking chỉ dùng trong chế độ Annotation.');
   const source = activeObject();
   if (!source) throw new Error('Chọn một đối tượng nguồn trước.');
   cacheCurrentEdit();
   const sceneId = manifest.id, sourceFrame = current.frame;
   const frames = trackingRange(kind === 'rider' ? 'trackingRider' : kind === 'occ_xe' ? 'trackingOcc' : 'trackingRel');
   let targetClass, vehicleClasses, cfg, sourceId;
   if (kind === 'rider' || kind === 'occ_xe') {
    const rider = kind === 'rider';
    const vehicleField = document.getElementById(rider ? 'trackingRiderVehicles' : 'trackingOccVehicles').value;
    vehicleClasses = vehicleField.split(',').map(value => value.trim()).filter(Boolean);
    if (!vehicleClasses.includes(source.class)) throw new Error(`Đối tượng đang chọn là "${source.class}", cần một trong: ${vehicleClasses.join(', ')}`);
    targetClass = rider ? 'Rider' : document.getElementById('trackingOccClass').value.trim();
    if (!classByName(targetClass)) throw new Error(`Không tìm thấy class "${targetClass}" trong ontology.`);
    cfg = rider ? {
     length:Number(document.getElementById('trackingRiderLength').value),
     position:document.getElementById('trackingRiderPosition').value,
     offset:Number(document.getElementById('trackingRiderOffset').value),
    } : {
     long:document.getElementById('trackingOccLong').value, side:document.getElementById('trackingOccSide').value,
     longOffset:Number(document.getElementById('trackingOccLongOffset').value),
     sideOffset:Number(document.getElementById('trackingOccSideOffset').value),
    };
    if (rider && (!(cfg.length > 0) || !Number.isFinite(cfg.offset))) throw new Error('Kích thước/độ lệch Rider không hợp lệ.');
    if (!rider && ![cfg.longOffset,cfg.sideOffset].every(Number.isFinite)) throw new Error('Độ lệch OCC không hợp lệ.');
    sourceId = source.id;
   } else {
    const {reference,reference2,target,relation} = trackingRelations;
    if (trackingRelations.sceneId !== manifest.id || !reference || !target || !relation) throw new Error('Ghi lại chuẩn và đối tượng trong scene hiện tại trước khi chạy.');
    if (source.id !== target.id) await window.selectTrack(target.id, false);
    targetClass = target.class; sourceId = target.id;
    cfg = {reference,reference2,target,relation,mode:document.getElementById('trackingRelMode').value,
     overwrite:document.getElementById('trackingRelOverwrite').checked,
     onlyExisting:document.getElementById('trackingRelOnlyExisting').checked};
   }
   const prepared = [], frameObjects = new Map();
   let template = null, templateOffset = null, existingCount = 0, missingVehicle = 0;
   const calcMode = kind === 'occ' ? trackingRelationMode(cfg.mode) : null;
   const trajectory = calcMode === 'trajectory'
    ? trackingTrajectory(manifest.tracks.find(track => track.id === cfg.reference.id),manifest.frame_order)
    : null;
   if (kind !== 'occ') {
    for (const frame of frames) {
     const objects = await trackingFrame(frame); frameObjects.set(frame,objects);
     const vehicle = objects.find(object => object.id === sourceId && vehicleClasses.includes(object.class));
     if (!vehicle) continue;
     const linked = trackingLinkedObject(objects,vehicle,targetClass);
     if (linked) { template = linked; templateOffset = trackingLocalOffset(linked,vehicle); break; }
    }
   }
   for (const frame of frames) {
    const objects = frameObjects.get(frame) || await trackingFrame(frame);
    if (kind === 'occ') {
     const ref = objects.find(object => object.id === cfg.reference.id);
     const ref2 = cfg.reference2 && objects.find(object => object.id === cfg.reference2.id);
     if (!ref || (cfg.reference2 && !ref2)) { missingVehicle++; continue; }
     let existing = objects.find(object => object.id === cfg.target.id);
     if ((!existing && cfg.onlyExisting) || (existing && !cfg.overwrite && !cfg.onlyExisting)) { existingCount++; continue; }
     const relation = cfg.relation;
     let center, yaw;
     if (calcMode === 'trajectory') {
      const geometry=trackingTrajectoryGeometry(ref,relation,trajectory,frame);
      center=geometry.center;yaw=geometry.yaw;
     } else if (calcMode === 'two') {
      if (!ref2 || !relation.two) throw new Error('Cần chuẩn 2 và quan hệ hai chuẩn.');
      const baseYaw = Math.atan2(ref2.center[1]-ref.center[1],ref2.center[0]-ref.center[0]);
      center = [ref.center[0]+relation.two.u*Math.cos(baseYaw)-relation.two.v*Math.sin(baseYaw),
       ref.center[1]+relation.two.u*Math.sin(baseYaw)+relation.two.v*Math.cos(baseYaw),
       ref.center[2]+relation.two.z];
      yaw = baseYaw + relation.two.yaw;
     } else if (calcMode === 'world') {
      center = ref.center.map((value,index) => value + relation.world[index]); yaw = ref.rotation[2] + relation.yaw;
     } else {
      const a = ref.rotation[2], c = Math.cos(a), s = Math.sin(a);
      center = [ref.center[0]+relation.local[0]*c-relation.local[1]*s,
       ref.center[1]+relation.local[0]*s+relation.local[1]*c,ref.center[2]+relation.local[2]];
      yaw = a + relation.yaw;
     }
     const base = existing || cfg.target;
     const box = {...base, center, size:(existing || cfg.target).size.slice(),
      rotation:[base.rotation[0],base.rotation[1],normalizeAngle(yaw)], _dirty:true};
     prepared.push({frame,objects,box,existing});
     continue;
    }
    const vehicle = objects.find(object => object.id === sourceId && vehicleClasses.includes(object.class));
    if (!vehicle) { missingVehicle++; continue; }
    let linked = objects.find(object => template && object.id === template.id) || trackingLinkedObject(objects,vehicle,targetClass);
    if (linked && !template) { template = linked; templateOffset = trackingLocalOffset(linked,vehicle); }
    if (linked && kind === 'rider') { existingCount++; continue; }
    if (linked && kind === 'occ_xe' && cfg.long === 'auto' && cfg.side === 'auto') { existingCount++; continue; }
    if (!template) {
     template = {id:trackingNewId(), label:nextLabel(), class:targetClass, color:classByName(targetClass)?.color || '#ffffff',
      size:kind === 'occ_xe' ? [2,1,1] : [Math.min(cfg.length,vehicle.size[0]),vehicle.size[1],vehicle.size[2]],
      rotation:vehicle.rotation.slice(),classValues:[],attributes:{}};
     templateOffset = null;
    }
    if (linked) existingCount++;
    const base=linked || template;
    const geometry = trackingGeometry(vehicle,kind,cfg,base,linked ? trackingLocalOffset(linked,vehicle) : templateOffset);
    const classValues=base.classValues ?? base.raw?.classValues ?? [];
    const box = {...base, ...geometry, classValues, _dirty:true};
    prepared.push({frame,objects,box,existing:linked});
   }
   if (!prepared.length) throw new Error(`Không có frame để ${preview ? 'xem trước' : 'ghi'} (thiếu xe ${missingVehicle}, đã có ${existingCount}).`);
   if (preview) {
    trackingMessage(tab,`Xem trước: ${prepared.length} frame có thể tạo/cập nhật · thiếu xe ${missingVehicle} · đã có ${existingCount}. Chưa ghi dữ liệu.`);
    return;
   }
   const updates = prepared.filter(item => item.existing);
   if (updates.length && !confirm(`Cập nhật ${updates.length} box đã có?`)) return;
   keyTrackId=template?.id || sourceId;
   if (manifest?.id!==sceneId || current?.frame!==sourceFrame) throw new Error('Scene hoặc frame nguồn đã thay đổi; hãy chạy lại Object Tracking.');
   const frameChanges=prepared.map(({frame,objects,box,existing})=>{
    const replacement={
     ...structuredClone(box),frame,raw:existing?.raw?structuredClone(existing.raw):null,_dirty:true,
    };
    const nextObjects=[...objects.filter(object=>object.id!==replacement.id),replacement];
    return {frame,beforeObjects:objects,objects:nextObjects};
   });
   savedFrames=frameChanges.map(item=>item.frame);
   const historyLabel = `${kind === 'occ_xe' ? 'OCC_xe' : kind === 'occ' ? 'OCC' : tab} · ${savedFrames.length} frame`;
   stageObjectFrameBatch(sceneId,keyTrackId,frameChanges,historyLabel);
   if(kind==='occ_xe')clearTrackingPositionPreview();
   trackingMessage(tab,`Hoàn tất, chưa lưu: ${savedFrames.length} frame · thiếu xe ${missingVehicle} · đã có/bỏ qua ${existingCount}.`);
  } catch (error) {
   let message=error.message;
   trackingMessage(tab,message,true); status(`Object Tracking: ${message}`,true);
  }
 }
 function alignmentLabel(id) {
  const track = id && manifest ? trackOf(id) : null;
  return track?.label ? `ID ${track.label}` : id || 'chưa ghi';
 }
 function updateAlignmentStatus() {
  const controls = trackingPanel?._align;
  if (!controls) return;
  const currentContext = alignSelection.sceneId === manifest?.id && alignSelection.frame === current?.frame;
  const referenceId = currentContext ? alignSelection.reference?.id : null;
  const targetId = currentContext ? alignSelection.target?.id : null;
  const targetTrack = targetId && manifest ? trackOf(targetId) : null;
  const rangeKey = `${manifest?.id || ''}|${targetId || ''}`;
  if (controls.rangeFor !== rangeKey) {
   controls.rangeFor = rangeKey;
   const count = manifest?.frame_order.length || 0;
   const first = targetTrack?.frames.length ? Math.min(...targetTrack.frames) : manifest?.frame_order[0];
   const last = targetTrack?.frames.length ? Math.max(...targetTrack.frames) : manifest?.frame_order.at(-1);
   controls.start.value = first === undefined ? '' : String(toolNo(first));
   controls.end.value = last === undefined ? '' : String(toolNo(last));
   controls.start.max = controls.end.max = String(count);
  }
  const frameLabel = currentContext ? `Frame ${toolNo(current.frame)}` : 'Chưa ghi object';
  controls.status.textContent = `${frameLabel} · Chuẩn: ${alignmentLabel(referenceId)} · Đích: ${alignmentLabel(targetId)}${alignNotice.text ? ` · ${alignNotice.text}` : ''}`;
  controls.status.classList.toggle('error', alignNotice.bad);
  const target = activeObject();
  const validPair = currentContext && referenceId && targetId && targetTrack && referenceId !== targetId &&
   target?.id === targetId && current.objects.some(object => object.id === referenceId) &&
   current.objects.some(object => object.id === targetId);
  controls.captureReference.disabled = !editing || !target || alignBusy || fixedHistoryBusy;
  controls.captureTarget.disabled = !editing || !target || alignBusy || fixedHistoryBusy;
  controls.start.disabled = controls.end.disabled = !editing || !validPair || alignBusy || fixedHistoryBusy;
  controls.apply.disabled = !editing || !validPair || alignBusy || fixedHistoryBusy;
 }
 function setAlignmentNotice(text, bad = false) {
  alignNotice = {text, bad};
  updateAlignmentStatus();
 }
 function captureAlignment(role) {
  const selectedObject = activeObject();
  const object = selectedObject && current?.objects.find(item => item.id === selectedObject.id);
  if (!object) { setAlignmentNotice('Chọn box có annotation trong frame hiện tại.', true); return; }
  if (role === 'reference') {
   alignSelection.sceneId = manifest.id;
   alignSelection.frame = current.frame;
   alignSelection.reference = {id:object.id};
   alignSelection.target = null;
   setAlignmentNotice('Đã ghi đối tượng chuẩn.');
   return;
  }
  if (alignSelection.sceneId !== manifest.id || alignSelection.frame !== current.frame || !alignSelection.reference) {
   setAlignmentNotice('Ghi đối tượng chuẩn trước trong cùng frame.', true);
   return;
  }
  if (object.id === alignSelection.reference.id) {
   setAlignmentNotice('Đối tượng cần chỉnh phải khác đối tượng chuẩn.', true);
   return;
  }
  alignSelection.target = {id:object.id};
  setAlignmentNotice('Đã ghi đối tượng cần chỉnh.');
 }
 async function runAlignment() {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  if (alignBusy || fixedHistoryBusy) return;
  let target;
  try {
   if (!editing || !manifest || !current) throw new Error('Align chỉ dùng trong chế độ Annotation.');
   if (alignSelection.sceneId !== manifest.id || alignSelection.frame !== current.frame ||
       !alignSelection.reference || !alignSelection.target) {
    throw new Error('Ghi đối tượng chuẩn và đối tượng cần chỉnh trong cùng frame trước.');
   }
   target = activeObject();
   const reference = current.objects.find(object => object.id === alignSelection.reference.id);
   if (!target || !current.objects.includes(target) || target.id !== alignSelection.target.id) {
    throw new Error('Hãy chọn lại đối tượng cần chỉnh đã ghi.');
   }
   if (!reference || reference.id === target.id) throw new Error('Không tìm thấy đối tượng chuẩn trong frame hiện tại.');
   const sceneId = manifest.id, frame = current.frame, targetId = target.id, referenceId = reference.id;
   const referenceGeometry = {center:reference.center.slice(), size:reference.size.slice(), rotation:reference.rotation.slice()};
   const targetGeometry = {center:target.center.slice(), size:target.size.slice(), rotation:target.rotation.slice()};
   const alignments = trackingPanel._align.options
    .filter(option => option.checkbox.checked).map(option => option.value);
   if (!alignments.length) throw new Error('Chọn ít nhất một điều kiện Align.');
   const count = manifest.frame_order.length;
   const first = Number(trackingPanel._align.start.value), last = Number(trackingPanel._align.end.value);
   if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > count) {
    throw new Error(`Khoảng frame Align không hợp lệ (1…${count})`);
   }
   const startFrame = manifest.frame_order[first - 1], endFrame = manifest.frame_order[last - 1];
   const targetTrack = trackOf(targetId);
   if (!targetTrack) throw new Error('Không tìm thấy track của đối tượng đích.');
   const requestedFrames = new Set(manifest.frame_order.slice(first - 1,last));
   const beforeFrames = targetTrack.frames.filter(value => requestedFrames.has(value));
   if (!beforeFrames.length) throw new Error('ID đích không có box trong khoảng frame đã chọn.');
   const before = transformGeometrySnapshot(targetTrack,beforeFrames,frame,target);
   alignBusy = true; updateAlignmentStatus();
   await flush();
   if (hasUnsavedEdits()) throw new Error('Không lưu được thay đổi hiện tại; chưa áp dụng Align nhiều frame.');
   if (manifest?.id !== sceneId || current?.frame !== frame || selected !== targetId) {
    throw new Error('Frame hoặc đối tượng đã thay đổi; hãy ghi lại hai đối tượng.');
   }
   const pre = snap();
   const result = await api('/api/track', {
    scene_id:sceneId, track_id:targetId, action:'align_track',
    reference_track_id:referenceId, start:startFrame, end:endFrame, alignments,
   });
   if (manifest?.id !== sceneId || current?.frame !== frame || selected !== targetId) {
    throw new Error('Frame hoặc đối tượng đã thay đổi trong lúc Align; hãy ghi lại hai đối tượng.');
   }
   const latestReference = current.objects.find(object => object.id === reference.id);
   const latestTarget = current.objects.find(object => object.id === targetId);
   const signature = object => JSON.stringify([object.center, object.size, object.rotation]);
   if (!latestReference || !latestTarget ||
       signature(latestReference) !== JSON.stringify([referenceGeometry.center, referenceGeometry.size, referenceGeometry.rotation]) ||
       signature(latestTarget) !== JSON.stringify([targetGeometry.center, targetGeometry.size, targetGeometry.rotation])) {
    throw new Error('Geometry đã thay đổi trong lúc Align; hãy thử lại.');
   }
   const after = transformGeometrySnapshot(result.track,result.frames);
   pushUndo(pre, `Align ID ${alignmentLabel(targetId)}`);
   trackTransformUndoSnapshots.set(pre,{id:targetId,sceneId,before,after});
   applyTrackResult(targetId,result);
   let keyError = null;
   try { await persistKeyFrames(targetId,result.frames,true); }
   catch (error) { keyError = error; }
   if (result.frames.includes(current?.frame)) await reloadFrame();
   else refresh();
   completeUndo(pre, `Align ID ${alignmentLabel(targetId)}`);
   const skipped = result.skipped_frames?.length || 0;
   const fixedNote = result.fixed_range ? ' · Fixed: toàn bộ ID' : '';
   const summary = `Đã Align ${result.frames.length} frame${fixedNote}${skipped ? ` · Bỏ qua ${skipped} frame thiếu box` : ''}`;
   setAlignmentNotice(keyError ? `${summary}, nhưng không lưu được Key: ${keyError.message}` : `${summary} ✓`,!!keyError);
   status(keyError ? `${summary}, nhưng không lưu được Key: ${keyError.message}` : `${summary} ✓`,!!keyError);
  } catch (error) {
   setAlignmentNotice(error.message, true);
   status(`Align thất bại: ${error.message}`, true);
  } finally {
   alignBusy = false;
   updateAlignmentStatus();
  }
 }
 function captureTrackingRelation(role) {
  const object = activeObject();
  if (!object) { trackingMessage('occ','Chọn đối tượng trước.',true); return; }
  if (trackingRelations.sceneId && trackingRelations.sceneId !== manifest.id) {
   trackingRelations.reference=null; trackingRelations.reference2=null; trackingRelations.target=null; trackingRelations.relation=null;
  }
  trackingRelations.sceneId=manifest.id;
  if (role === 'reference') {
   trackingRelations.reference = {id:object.id,class:object.class};
   trackingRelations.reference2 = null; trackingRelations.target = null; trackingRelations.relation = null;
  } else if (role === 'reference2') {
   if (!trackingRelations.reference || object.id === trackingRelations.reference.id) { trackingMessage('occ','Ghi chuẩn 1 trước; chuẩn 2 phải khác chuẩn 1.',true); return; }
   trackingRelations.reference2 = {id:object.id,class:object.class}; trackingRelations.relation = null;
  } else {
   if (!trackingRelations.reference || object.id === trackingRelations.reference.id || object.id === trackingRelations.reference2?.id) {
    trackingMessage('occ','Ghi chuẩn trước; đối tượng đích phải khác chuẩn.',true); return;
   }
   const ref = current.objects.find(item => item.id === trackingRelations.reference.id);
   const ref2 = trackingRelations.reference2 && current.objects.find(item => item.id === trackingRelations.reference2.id);
   if (!ref || (trackingRelations.reference2 && !ref2)) { trackingMessage('occ','Frame hiện tại thiếu chuẩn đã ghi.',true); return; }
   const local = trackingLocalOffset(object,ref), world = object.center.map((value,index) => value-ref.center[index]);
   let two = null;
   if (ref2) {
    const axis = Math.atan2(ref2.center[1]-ref.center[1],ref2.center[0]-ref.center[0]), dx=object.center[0]-ref.center[0], dy=object.center[1]-ref.center[1];
    two = {u:dx*Math.cos(axis)+dy*Math.sin(axis),v:-dx*Math.sin(axis)+dy*Math.cos(axis),z:world[2],yaw:normalizeAngle(object.rotation[2]-axis)};
   }
   trackingRelations.target = {id:object.id,class:object.class,label:object.label,size:object.size.slice(),rotation:object.rotation.slice(),color:object.color,classValues:object.classValues || object.raw?.classValues || []};
   trackingRelations.relation = {
    local,world,yaw:normalizeAngle(object.rotation[2]-ref.rotation[2]),two,
    recordFrame:current.frame,referenceYaw:ref.rotation[2],
   };
  }
  const {reference,reference2,target} = trackingRelations;
  trackingMessage('relation',`Chuẩn: ${reference?.id || '—'}${reference2 ? ` · chuẩn 2: ${reference2.id}` : ''} · đích: ${target?.id || 'chưa ghi'}`);
  trackingMessage('occ','Đã ghi quan hệ. Xem trước để kiểm tra, sau đó thực thi.');
 }
 async function runTrackRename(preview) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  try {
   if (!editing || !manifest) throw new Error('ID Tracking chỉ dùng trong chế độ Annotation.');
   if (!await flushOk()) return;
   const source=activeObject(); if (!source) throw new Error('Chọn track cần đổi trước.');
   const frames=trackingRange('trackingId');
   const newName=document.getElementById('trackingNewName').value.trim();
   const newId=document.getElementById('trackingNewId').value.trim() || source.id;
   if (!newName && newId===source.id) throw new Error('Nhập trackName mới và/hoặc trackId mới.');
   const targets=trackOf(source.id)?.frames.filter(frame=>frames.includes(frame)) || [];
   if (!targets.length) throw new Error('Track không có annotation trong phạm vi đã chọn.');
   if (preview) { trackingMessage('id',`Xem trước: sẽ đổi ID ${source.id} ở ${targets.length} frame (${frames[0]}–${frames[frames.length-1]}). Chưa ghi dữ liệu.`); return; }
   if (!confirm(`Đổi track ${source.id} ở ${targets.length} frame? Key của các frame này sẽ được chuyển sang ID mới.`)) return;
   const beforeObjects = snap(), historyFrame = current.frame;
   const result=await api('/api/track/rename',{scene_id:manifest.id,track_id:source.id,new_track_id:newId,new_track_name:newName,start:frames[0],end:frames[frames.length-1]});
   applyFixedState(result);
   const keepSelected = selected===source.id;
   if (result.tracks) {
    manifest.tracks = manifest.tracks.filter(track => track.id!==source.id && track.id!==newId).concat(result.tracks);
    interpolationManifest = null; timelineWarningIndex.clear(); timelineWarningIndexReady = false; warningFrameCache.clear();
   } else applyTrackResult(source.id,result);
   if (keepSelected) selected=result.frames.includes(current.frame) ? newId : source.id;
   annotationKeyFrames.forEach((value,key) => {
    const [id,frame]=key.split('|');
    if (id===source.id && result.frames.includes(Number(frame))) {
     annotationKeyFrames.delete(key); annotationKeyFrames.set(annotationKeyId(newId,Number(frame)),value);
    }
   });
   await reloadFrame();
   recordHistoryEvent(`Đổi tên ID ${source.label}`, {
    before:beforeObjects, after:snap(), frame:historyFrame, selectedId:selected,
    counts:{add:0,edit:result.frames.length,delete:0},
   });
   trackingMessage('id',`Đã đổi track ở ${result.frames.length} frame; Key đã được chuyển.`);
  } catch(error) { trackingMessage('id',error.message,true); status(`Đổi ID thất bại: ${error.message}`,true); }
 }
 async function exportZip() {
  if (!await flushOk()) return;
  try { const r = await api('/api/export', {scene_id:manifest.id}); status(`Đã xuất ${r.edited}/${r.frames} frame đã sửa → ${r.path}`); } catch (e) { status('Lỗi xuất: ' + e.message, true); }
 }

 // ---------- kéo thả ----------
 function endDrag() {
  const d = drag; drag = null; if (!d) return;
  if (d.moved && d.fixed && d.kind === 'sub' && d.mode === 'resize') { finishFixedDrag(d); return; }
  if (d.moved) {
   const historySnapshot = pushUndo(d.pre);
   d.o._dirty = true; persistKeyFrame(d.o.id, current.frame, true, {refreshList:false});
   completeUndo(historySnapshot, describeFrameChange(d.pre, current.objects));
   changed();
  } else updatePanel();
 }
 async function finishFixedDrag(d) {
  const id = d.o.id, sceneId = manifest.id, frame = current.frame;
  const center = d.o.center.slice(), size = d.o.size.slice();
  try {
   await flush();
   if(hasUnsavedEdits()) { status('Không lưu được thay đổi hiện tại; chưa áp dụng Fixed cho các frame khác.', true); refresh(); return; }
   const payload = {scene_id:sceneId, track_id:id, action:'fixed_transform', frame, center, size};
   if (d.mode === 'resize') payload.resize_anchor = {axis:d.axis, sign:d.sign};
   const result = await api('/api/track', payload);
   if (manifest?.id !== sceneId) return;
   const before = d.pre.find(object => object.id === id);
   fixedUndoSnapshots.set(d.pre, {
    id, frame, beforeCenter:before.center.slice(), beforeSize:before.size.slice(),
    afterCenter:center, afterSize:size, frames:result.frames,
   });
   pushUndo(d.pre, `Di chuyển Fixed ID ${trackOf(id)?.label || id}`);
   dirty = false;
   current.objects = result.objects;
   for (const object of current.objects) object._dirty = false;
   applyTrackResult(id, result);
   let keyError = null;
   try { await persistKeyFrames(id, result.frames, true); }
   catch (error) { keyError = error; }
   completeUndo(d.pre, `Di chuyển Fixed ID ${trackOf(id)?.label || id}`);
   refresh();
   if (keyError) status(`Đã cập nhật geometry Fixed nhưng không lưu được Key: ${keyError.message}`, true);
   else status(`Đã cập nhật Fixed ID ${trackOf(id)?.label || id} ở ${result.frames.length} frame ✓`);
  } catch (error) {
   if (manifest?.id === sceneId) {
    try { await reloadFrame(); }
    catch (reloadError) { status(`Fixed thất bại: ${error.message}; tải lại frame cũng thất bại: ${reloadError.message}`, true); return; }
    status(`Không cập nhật được Fixed: ${error.message}`, true);
   }
  }
 }
 // -- trục kéo XYZ (phím G) trong view chính
 const gizmoLen = o => Math.max(2, Math.max(...o.size) * .7 + 1);
 function axesOf(o) {
  const unit = [vec(1, 0, 0), vec(0, 1, 0), vec(0, 0, 1)];
  if (!gizmoLocal) return unit;
  const b = makeBox(o), q = b.quaternion.clone(); dispose(b);
  return unit.map(v => v.applyQuaternion(q));
 }
 function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
 }
 const projector = r => p => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; };
 function buildGizmo() {
  if (!gizmoGroup && typeof world !== 'undefined' && world) { gizmoGroup = new E.Group(); world.add(gizmoGroup); }
  if (!gizmoGroup) return;
  clearGroup(gizmoGroup);
  const o = activeObject(); if (!editing || !gizmoOn || !o || globalThis.AnnotationClassLocks?.locked(o) || !objectVisible(o)) return;
  const L = gizmoLen(o), c = vec(...o.center);
  axesOf(o).forEach((a, i) => {
   const h = new E.ArrowHelper(a, c, L, AXIS_COLORS[i], L * .18, L * .09);
   h.traverse(n => { n.renderOrder = 20; if (n.material) { n.material.depthTest = false; n.material.transparent = true; } });
   gizmoGroup.add(h);
  });
  const g = new E.BufferGeometry(); g.setAttribute('position', new E.BufferAttribute(new Float32Array(o.center), 3));
  const p = new E.Points(g, new E.PointsMaterial({color:'#ffdc32', size:12, sizeAttenuation:false, depthTest:false, depthWrite:false}));
  p.renderOrder = 21; gizmoGroup.add(p);
 }
 function toggleGizmo() {
  gizmoOn = !gizmoOn;
  if (gizmoOn && !activeObject()) status('Chọn một box rồi trục kéo sẽ hiện ra (G để tắt)');
  updatePanel();
 }
 function gizmoHit(e) {
  const o = activeObject(); if (!editing || !gizmoOn || !o || globalThis.AnnotationClassLocks?.locked(o)) return null;
  const r = renderer.domElement.getBoundingClientRect(), pt = [e.clientX - r.left, e.clientY - r.top], proj = projector(r);
  const c = vec(...o.center), L = gizmoLen(o), c0 = proj(c), dc = Math.hypot(pt[0] - c0[0], pt[1] - c0[1]);
  if (dc < 7) return {mode:'plane'}; // sát tâm: kéo trên mặt phẳng ngang
  let best = null;
  axesOf(o).forEach((a, i) => { const d = segDist(pt, c0, proj(c.clone().add(a.clone().multiplyScalar(L)))); if (d < 10 && (!best || d < best.d)) best = {mode:'axis', i, d}; });
  return best || (dc < 12 ? {mode:'plane'} : null);
 }
 function beginGizmoDrag(hit, e) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject(), r = renderer.domElement.getBoundingClientRect(), proj = projector(r);
  const c = vec(...o.center), L = gizmoLen(o), axes = axesOf(o), c0 = proj(c);
  const box = makeBox(o), q = box.quaternion.clone(); dispose(box);
  drag = {kind:'gizmo', mode:hit.mode, i:hit.i, o, pre:snap(), moved:false, fixed:annotationFixedTracks.has(o.id), L, axes, q, center0:o.center.slice(), p0:[e.clientX - r.left, e.clientY - r.top]};
  if (hit.mode === 'axis') { const e1 = proj(c.clone().add(axes[hit.i].clone().multiplyScalar(L))); drag.v = [e1[0] - c0[0], e1[1] - c0[1]]; }
  else drag.plane0 = planePoint(e, o.center[2]);
 }
 function moveGizmoDrag(e) {
  const d = drag, o = d.o, r = renderer.domElement.getBoundingClientRect();
  if (d.mode === 'axis') {
   const den = d.v[0] ** 2 + d.v[1] ** 2; if (den < 1) return;
   const t = ((e.clientX - r.left - d.p0[0]) * d.v[0] + (e.clientY - r.top - d.p0[1]) * d.v[1]) / den * d.L, a = d.axes[d.i];
   o.center = [d.center0[0] + a.x * t, d.center0[1] + a.y * t, d.center0[2] + a.z * t];
  } else {
   const p = planePoint(e, d.center0[2]); if (!p || !d.plane0) return;
   o.center = [d.center0[0] + p[0] - d.plane0[0], d.center0[1] + p[1] - d.plane0[1], d.center0[2]];
  }
  o.center = o.center.map(v => round(v, 4)); d.moved = true; liveBox(o); liveSubviewBox(d); if (gizmoOn) buildGizmo(); updateFields();
 }
 // -- kéo cạnh box trong 3 view phụ (Overhead / Side / Rear)
 function subLocal(s, e) {
  const r = s.r.domElement.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1, ny = -(e.clientY - r.top) / r.height * 2 + 1;
  s.c.updateMatrixWorld(); const p = vec(nx, ny, 0).unproject(s.c); return [p.x, p.y, p.z];
 }
 function subHit(s, e) {
  const o = activeObject(); if (!editing || !o || globalThis.AnnotationClassLocks?.locked(o)) return null;
  const p = subLocal(s, e), dims = s.dims, h = dims.map(k => o.size[k] / 2);
  const thr = 9 * (s.c.right - s.c.left) / (s.c.zoom || 1) / (s.r.domElement.clientWidth || 1);
  if (e.ctrlKey) return dims.every((axis, i) => Math.abs(p[axis]) <= h[i] + thr) ? {mode:'constrainedMove'} : null;
  let best = null;
  for (let k = 0; k < 2; k++) {
   const j = 1 - k;
   if (Math.abs(p[dims[j]]) > h[j] + thr) continue;
   for (const sign of [1, -1]) { const dist = Math.abs(p[dims[k]] - sign * h[k]); if (dist < thr && (!best || dist < best.dist)) best = {axis:dims[k], sign, dist}; }
  }
  if (best) return {...best, mode:'resize'};
  if (dims.every((axis, i) => Math.abs(p[axis]) <= h[i])) return {mode:'move'};
  return null;
 }
 function constrainedSubviewAxis(s, dx, dy) {
  const direction = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
  return Number(Object.entries(AX_SCREEN[s.id]).find(([, screenDirection]) => screenDirection === direction)[0]);
 }
 function beginSubDrag(s, hit, e) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject(), center0 = o.center.slice(), pre = snap(), screen0 = [e.clientX,e.clientY];
  const b = makeBox(o), q = b.quaternion.clone(); dispose(b);
  if (hit.mode === 'move') { drag = {kind:'sub', mode:'move', s, o, center0, pointer0:subLocal(s, e), screen0, q, pre, fixed:annotationFixedTracks.has(o.id), moved:false}; return; }
  if (hit.mode === 'constrainedMove') {
   drag = {kind:'sub', mode:'constrainedMove', s, o, center0, pointer0:subLocal(s, e), screen0, axis:null, q, pre, fixed:annotationFixedTracks.has(o.id), moved:false};
   return;
  }
  drag = {kind:'sub', mode:'resize', s, o, axis:hit.axis, sign:hit.sign, size0:o.size.slice(), center0, screen0, q, pre, fixed:trackFixedAtFrame(o.id,current.frame), moved:false};
 }
 // [PHASE:P6] Keep the small-camera box responsive without rebuilding point slices.
 function liveSubviewBox(d) {
  if (!subbox) return;
  const baseSize = subbox.geometry.userData.boxSize;
  if (baseSize) subbox.scale.set(d.o.size[0] / baseSize[0], d.o.size[1] / baseSize[1], d.o.size[2] / baseSize[2]);
  const offset = d.previewOffset || vec(d.o.center[0] - d.center0[0], d.o.center[1] - d.center0[1], d.o.center[2] - d.center0[2]).applyQuaternion(d.q.clone().invert());
  subbox.position.set(offset.x, offset.y, offset.z);
  subbox.updateMatrixWorld(true);
 }
 function moveSubDrag(e) {
  const d = drag;
  if (!d.moved && Math.hypot(e.clientX - d.screen0[0], e.clientY - d.screen0[1]) < 3) return;
  if (d.mode === 'move') {
   const p = subLocal(d.s, e);
   const offset = vec(0, 0, 0);
   for (const axis of d.s.dims) offset[XYZ[axis]] = p[axis] - d.pointer0[axis];
   d.previewOffset = offset.clone();
   const delta = offset.clone();
   delta.applyQuaternion(d.q);
   d.o.center = [d.center0[0] + delta.x, d.center0[1] + delta.y, d.center0[2] + delta.z].map(v => round(v, 4));
  } else if (d.mode === 'constrainedMove') {
   const dx=e.clientX-d.screen0[0],dy=e.clientY-d.screen0[1];
   if (d.axis === null && Math.hypot(dx,dy)<2) return;
   if (d.axis === null) d.axis=constrainedSubviewAxis(d.s,dx,dy);
   // [PHASE:P6] Keep Ctrl-drag aligned to the selected box-local axis.
   const p=subLocal(d.s,e),localOffset=vec(0,0,0),movement=p[d.axis]-d.pointer0[d.axis];
   localOffset[XYZ[d.axis]]=movement;
   const worldOffset=localOffset.clone().applyQuaternion(d.q);
   d.previewOffset=localOffset;
   d.o.center=d.center0.map((value,index)=>round(value+worldOffset[XYZ[index]],4));
  } else {
   const h0 = d.size0[d.axis] / 2; let pa = subLocal(d.s, e)[d.axis], size, shift;
   if (d.sign > 0) { pa = Math.max(pa, -h0 + .05); size = pa + h0; shift = (pa - h0) / 2; }
   else { pa = Math.min(pa, h0 - .05); size = h0 - pa; shift = (pa + h0) / 2; }
   const localShift = vec(0, 0, 0); localShift[XYZ[d.axis]] = shift;
   d.previewOffset = localShift;
   const dir = localShift.clone().applyQuaternion(d.q);
   d.o.size[d.axis] = round(size, 3);
   d.o.center = [d.center0[0] + dir.x, d.center0[1] + dir.y, d.center0[2] + dir.z].map(v => round(v, 4));
  }
  d.moved = true; liveBox(d.o); liveSubviewBox(d); if (gizmoOn) buildGizmo(); updateFields();
  d.s.c.updateMatrixWorld(true);
  d.s.r.render(subworld, d.s.c);
  $('dimTop').textContent = `L:${d.o.size[0].toFixed(2)} W:${d.o.size[1].toFixed(2)}`;
  $('dimSide').textContent = `L:${d.o.size[0].toFixed(2)} H:${d.o.size[2].toFixed(2)}`;
  $('dimRear').textContent = `W:${d.o.size[1].toFixed(2)} H:${d.o.size[2].toFixed(2)}`;
  // Rebuild point slices once on drag end; doing it here repeatedly stalls large scans.
 }
 let subviewMoveFrame = null, pendingSubviewMove = null;
 function processSubviewMove(s, e) {
  if (drag?.kind === 'sub' && drag.s === s) moveSubDrag(e);
  else if (drag?.kind === 'rotation' && drag.s === s) moveRotationDrag(e);
 }
 function queueSubviewMove(s, e) {
  pendingSubviewMove = {s, e};
  if (subviewMoveFrame !== null) return;
  subviewMoveFrame = requestAnimationFrame(() => {
   subviewMoveFrame = null;
   const pending = pendingSubviewMove; pendingSubviewMove = null;
   if (pending) processSubviewMove(pending.s, pending.e);
  });
 }
 function flushSubviewMove(s, e) {
  if (subviewMoveFrame !== null) cancelAnimationFrame(subviewMoveFrame);
  subviewMoveFrame = null;
  const pending = pendingSubviewMove; pendingSubviewMove = null;
  if (pending) processSubviewMove(pending.s, pending.e);
  processSubviewMove(s, e);
 }
 // ---------- giao diện ----------
 const POSITION_FIELDS = [['x', 'X'], ['y', 'Y'], ['z', 'Z']];
 const SIZE_FIELDS = [['L', 'Dài L', ['Trước', 'Giữa', 'Sau']], ['W', 'Rộng W', ['Trái', 'Giữa', 'Phải']], ['H', 'Cao H', ['Dưới', 'Giữa', 'Trên']]];
 const ROTATION_FIELDS = [['yaw', 'Yaw'], ['pitch', 'Pitch'], ['roll', 'Roll']];
 function buildUI() {
  const panel = document.getElementById('instances'), content = document.getElementById('instanceContent') || panel, classList = document.getElementById('classList');
   const reviewPanel = el('div', {id:'reviewPanel'}), annotationPanel = el('div', {id:'annotationPanel'});
   while (content.firstChild) reviewPanel.append(content.firstChild);
  const annotationList = el('div', {id:'annotationTrackList'});
    const annotationToolbar = el('div', {className:'annotationToolbar'}), listStatus = el('span', {id:'annotationListStatus', className:'annotationToolbarStatus', hidden:true});
    const annotationSearch = el('input', {id:'annotationSearch', type:'search', placeholder:'Tìm class hoặc ID…'});
    annotationSearch.setAttribute('aria-label', 'Tìm class hoặc ID');
    annotationSearch.oninput = () => buildClasses();
    const annotationSearchBox=el('div',{className:'searchBox annotationSearchBox'});
    annotationSearchBox.append(ic('search'),annotationSearch);
    const annotationSceneTotals=el('div',{id:'annotationSceneTotals',className:'sceneTotals'});
    annotationSceneTotals.setAttribute('aria-live','polite');
    annotationToolbar.append(annotationSearchBox,annotationSceneTotals,listStatus); annotationList.append(annotationToolbar, classList);
   const tabs = el('div', {id:'instanceTabs', className:'annotationModeTabs group', role:'tablist', 'aria-label':'Chế độ làm việc'});
  const tab = (name, label) => { const b = el('button', {type:'button', textContent:label}); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false'); b.onclick = () => { if (!b.disabled) activateTab(name); }; tabs.append(b); return b; };
   const reviewTab = tab('review', 'Review'), annotationTab = tab('annotation', 'Annotation');
   const undoRedo = el('div', {className:'annotationUndoRedo'}), b = {
    un:btn('↶ Undo', () => step(true), 'Ctrl+Z'), re:btn('↷ Redo', () => step(false), 'Ctrl+Y'),
   };
   const historyButton = btn('Lịch sử', () => {
    if (historyPanel.hidden) { ui.historyPanelDismissed = false; historyPanel.hidden = false; renderHistory(); }
    else closeHistory();
   }, 'Hiện/ẩn 50 thao tác gần nhất');
   historyButton.className = 'annotationHistoryButton';
   const historyPanel = el('aside', {className:'annotationHistoryPanel', 'aria-label':'Lịch sử thao tác'});
   const historyHeading = el('div', {className:'annotationHistoryHeading'});
   historyHeading.append(el('strong', {textContent:'Lịch sử thao tác'}), btn('×', closeHistory, 'Đóng lịch sử'));
   const historyPreviewStatus = el('p', {className:'annotationHistoryPreviewStatus', textContent:'Chọn thao tác để xem trước; dấu tích xanh xác nhận quay về mốc đó.'});
   const historyList = el('div', {className:'annotationHistoryList'});
   const historyEmpty = el('p', {className:'annotationHistoryEmpty', textContent:'Chưa có thao tác nào trong lịch sử.'});
   historyPanel.append(historyHeading, historyPreviewStatus, historyList, historyEmpty);
   historyPanel.hidden = true;
   undoRedo.append(b.un, b.re, historyButton); tabs.append(undoRedo);
   content.append(reviewPanel, annotationPanel);
  const toolbarSpacer = document.querySelector('header .spacer');
  if (toolbarSpacer?.parentElement) toolbarSpacer.parentElement.insertBefore(tabs, toolbarSpacer);
  const shortcutBody = null; // Shortcut tables are shared, explicitly split by mode.
  window.ShortcutHelp?.render();
  const root = el('aside', {id:'annotationEditor'}); root.hidden = true;
  const dialogTitle = el('div', {className:'annotationDialogTitle'}), dialogHeading = el('span', {textContent:'Thuộc tính đối tượng'}), dialogClose = btn('×', () => { ui.detailsVisible = false; root.hidden = true; }, 'Đóng');
  dialogTitle.append(dialogHeading, dialogClose);
  const body = el('div', {className:'annotationInspectorBody'});
  const classPalette = el('div', {className:'annotationClassPalette'});
  const classSearch = el('input', {type:'search', className:'annotationClassSearch', placeholder:'Lọc class…'});
  classSearch.setAttribute('aria-label', 'Lọc class trong bảng Annotation');
  const classEmpty = el('div', {className:'annotationClassEmpty', textContent:'Không tìm thấy class.'}); classEmpty.hidden = true;
  classSearch.oninput = () => updateClassPaletteFilter();
  const cancelDrawing = btn('Hủy tạo mới', cancelPendingDrawing); cancelDrawing.id = 'cancelDrawing'; cancelDrawing.hidden = true;
  const cls = el('select'); cls.hidden = true; cls.onchange = () => (activeObject() ? changeClass(cls.value) : undefined);
  const advanced = el('details', {className:'annotationAdvanced'}), advancedSummary = el('summary', {textContent:'Advanced'});
  const advancedBody = el('div', {className:'annotationAdvancedBody'});
   const wholeDelete = iconButton('trash', 'Xóa cả ID', deleteWholeTrack, 'Xóa object đã chọn ở mọi frame của scene đang mở');
   wholeDelete.classList.add('annotationWholeDelete');
  wholeDelete.style.removeProperty('background');
  wholeDelete.style.removeProperty('color');
  wholeDelete.style.removeProperty('border');
  wholeDelete.disabled = true;
  const fixedToggle = btn('Đồng bộ kích thước', toggleTrackFixed, 'Đồng bộ kích thước của ID qua mọi frame; giữ nguyên vị trí từng frame');
  fixedToggle.className = 'annotationFixedToggle';
  fixedToggle.style.removeProperty('background');
  fixedToggle.style.removeProperty('color');
  fixedToggle.style.removeProperty('border');
  fixedToggle.setAttribute('aria-pressed', 'false');
  fixedToggle.disabled = true;
  const wholeDeleteRow = el('div', {className:'annotationDanger'}, wholeDelete, fixedToggle);
   const topActions = el('div', {id:'annotationActions', className:'group'});
  const autosaveLabel = el('label', {className:'annotationAutosaveControl', title:'Tự động lưu thay đổi theo chu kỳ'});
  const autosaveSelect = el('select', {ariaLabel:'Chu kỳ tự lưu annotation'});
  autosaveSelect.setAttribute('aria-label', 'Chu kỳ tự lưu annotation');
  for (const [value, label] of [['5','5 phút'],['10','10 phút'],['0','Thủ công']]) {
   const option = el('option', {value, textContent:label});
   option.selected = Number(value) === autosaveMinutes;
   autosaveSelect.append(option);
  }
  autosaveSelect.onchange = () => setAutosaveInterval(autosaveSelect.value);
  autosaveLabel.append(el('span', {textContent:'Tự lưu'}), autosaveSelect);
  topActions.append(autosaveLabel, iconButton('save', 'Lưu', saveFromShortcut, 'Lưu dữ liệu và XML Error (Ctrl+S)'), iconButton('download', 'Xuất ZIP', exportZip, 'Xuất dữ liệu đã sửa'));
  for(const button of topActions.querySelectorAll('button')){const href=button.querySelector('use')?.getAttribute('href')||'#i-save',svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),use=document.createElementNS('http://www.w3.org/2000/svg','use');svg.classList.add('ic');svg.setAttribute('viewBox','0 0 24 24');use.setAttribute('href',href);svg.append(use);button.replaceChildren(svg);button.classList.add('iconBtn');button.setAttribute('aria-label',button.title);}
   const rail = document.getElementById('leftToolRail'), header = document.querySelector('header');
   const headerAnchor = header.querySelector('.spacer');
   for (const node of [

    rail.querySelector('.brand'),
   ]) if (node) header.insertBefore(node, tabs);
   for (const node of [
    rail.querySelector('.separator'),
    document.getElementById('scenePicker'),
    document.getElementById('sceneInfoButton'),
    document.getElementById('sceneLockBadge'),
    document.getElementById('sceneSelect'),
   ]) if (node) header.insertBefore(node, headerAnchor);
   const ontologyDialog = buildOntologyEditor(), ontologyButton = btn('Ontology', () => ontologyDialog.showModal(), 'Quản lý, nhập và xuất file ontology');
   ontologyButton.id = 'manageOntology'; ontologyButton.className = 'railIconButton';
   ontologyButton.setAttribute('aria-label', 'Ontology'); ontologyButton.textContent = '';
   const ontologyIcon = document.createElementNS('http://www.w3.org/2000/svg','svg');
   const ontologyUse = document.createElementNS('http://www.w3.org/2000/svg','use');
   ontologyIcon.classList.add('ic');
   ontologyIcon.setAttribute('viewBox', '0 0 24 24');
   ontologyUse.setAttribute('href', '#i-tag'); ontologyIcon.append(ontologyUse);
   ontologyButton.prepend(ontologyIcon); rail.insertBefore(ontologyButton, rail.querySelector('.headerControls'));
   header.insertBefore(topActions, document.getElementById('importOpen'));
   const settingsDock=el('div',{id:'settingsDock'});settingsDock.append(document.getElementById('openSettings'));document.getElementById('leftToolRail').append(settingsDock);
   const accountSettingsButton=document.getElementById('operatorAccountButton');accountSettingsButton.className='';accountSettingsButton.append(el('span',{textContent:'Thêm / sửa Account'}));document.getElementById('accountSettingsHost').append(accountSettingsButton); 
  const gizmoSpace = btn('Trục: theo Box', () => { gizmoLocal = !gizmoLocal; updatePanel(); }, 'Đổi hướng trục kéo giữa theo Box và theo World');
  gizmoSpace.className = 'annotationGizmoSpace';
  document.getElementById('stage').append(gizmoSpace);
  const rotationControls = new Map(subviews.map(s => [s.id, addRotationControls(s)]));
  const rotationLocks = new Map(subviews.map(s => [s.id, addRotationLock(s)]).filter(([,control]) => control));
  addSubviewShortcutHints();
  const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:50px 1fr;gap:3px 6px;align-items:center;';
  const sizeGrid = el('div', {className:'annotationSizeGrid'});
  const rotationGrid = el('div', {className:'annotationRotationGrid'});
  const inputs = {}, sizeAnchorButtons = {};
  const scopedGeometryApply = btn('Áp dụng theo phạm vi', () => runWithButton(scopedGeometryApply,applyScopedGeometry));
  scopedGeometryApply.className = 'annotationScopedGeometryApply';
  scopedGeometryApply.setAttribute('aria-label', 'Áp dụng hình học theo phạm vi frame đã chọn');
  const addNumberField = (target, key, label, step) => {
   const input = el('input', {type:'number', step}); input.style.cssText = inputCss;
   if (target === rotationGrid) {
    input.setAttribute('aria-label', `${label} (độ, −180° đến 180°)`);
    input.title = `${label}: −180° đến 180°`;
   }
   input.onchange = () => applyScopedGeometryField(key, input.value); inputs[key] = input;
   target.append(el('span', {textContent:label}), input);
  };
  for (const [key, label] of POSITION_FIELDS) addNumberField(grid, key, label, '0.05');
  for (const [key, label, choices] of SIZE_FIELDS) {
   const input = el('input', {type:'number', step:'0.05'}); input.style.cssText = inputCss;
   input.onchange = () => applyScopedGeometryField(key, input.value); inputs[key] = input;
   const group = el('div', {className:'annotationSizeAnchorGroup'});
   group.setAttribute('role', 'radiogroup');
   group.setAttribute('aria-label', `${label} — điểm neo`);
   sizeAnchorButtons[key] = [];
   for (let index = 0; index < choices.length; index++) {
    const anchor = index - 1, choice = el('button', {type:'button', textContent:choices[index], title:`Giữ ${choices[index].toLocaleLowerCase()} làm chuẩn khi đổi ${label.toLocaleLowerCase()}`});
    choice.className = 'annotationSizeAnchor';
    choice.setAttribute('role', 'radio');
    choice.setAttribute('aria-checked', String(anchor === sizeAnchors[key]));
    choice.setAttribute('tabindex', anchor === sizeAnchors[key] ? '0' : '-1');
    choice.setAttribute('aria-label', `${label}: ${choices[index]}`);
    choice.onclick = () => {
     sizeAnchors[key] = anchor;
     for (const [buttonIndex, button] of sizeAnchorButtons[key].entries()) {
      const active = buttonIndex - 1 === anchor;
      button.setAttribute('aria-checked', String(active));
      button.setAttribute('tabindex', active ? '0' : '-1');
     }
    };
    choice.onkeydown = event => {
     if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
     event.preventDefault();
     const next = Math.max(0, Math.min(choices.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
     sizeAnchorButtons[key][next].click();
     sizeAnchorButtons[key][next].focus();
    };
    sizeAnchorButtons[key].push(choice); group.append(choice);
   }
   sizeGrid.append(el('span', {textContent:label}), input, group);
  }
  for (const [key, label] of ROTATION_FIELDS) addNumberField(rotationGrid, key, label, '1');
  const attrBox = el('div');
  const rangeA = el('input', {type:'number', min:'1'}), rangeB = el('input', {type:'number', min:'1'}); rangeA.style.cssText = rangeB.style.cssText = inputCss;
  const rangeRow = el('div'); rangeRow.className = 'annotationAttributeRange'; rangeRow.style.cssText = 'display:grid;grid-template-columns:74px 1fr 74px 1fr;gap:4px;align-items:center;';
  rangeA.setAttribute('aria-label', 'Frame bắt đầu áp dụng thuộc tính');
  rangeB.setAttribute('aria-label', 'Frame kết thúc áp dụng thuộc tính');
  rangeRow.append(el('span', {textContent:'Bắt đầu'}), rangeA, el('span', {textContent:'Kết thúc'}), rangeB);
  const bulkRangeA = el('input', {type:'number', min:'1'}), bulkRangeB = el('input', {type:'number', min:'1'});
  bulkRangeA.style.cssText = bulkRangeB.style.cssText = inputCss;
  const bulkRangeRow = el('div', {className:'annotationAttributeRange'});
  bulkRangeRow.style.cssText = 'display:grid;grid-template-columns:74px 1fr 74px 1fr;gap:4px;align-items:center;';
  bulkRangeA.setAttribute('aria-label', 'Frame bắt đầu cho tab Chỉnh sửa toàn bộ');
  bulkRangeB.setAttribute('aria-label', 'Frame kết thúc cho tab Chỉnh sửa toàn bộ');
  bulkRangeRow.append(el('span', {textContent:'Bắt đầu'}), bulkRangeA, el('span', {textContent:'Kết thúc'}), bulkRangeB);
  bulkRangeA.onchange = bulkRangeB.onchange = () => updatePanel();
  const rangeBtns = el('div', {className:'annotationRangeActions'});
  const head = t => { const h = el('div', {textContent:t}); h.style.cssText = 'font-weight:600;border-top:1px solid #3a4150;padding-top:6px;'; return h; };
  const classLabel = head('Class'), attributesLabel = head('Thuộc tính');
  const editAllShortcut = btn('Chỉnh sửa toàn bộ', () => setBulkEditorVisible(!ui.bulkOpen));
  editAllShortcut.className = 'annotationInspectorQuickLink';
  editAllShortcut.setAttribute('aria-expanded', 'false');
  editAllShortcut.setAttribute('aria-controls', 'annotationBulkEditor');
  const bulkHeading = head('Chỉnh sửa toàn bộ');
  bulkHeading.className = 'annotationBulkHeading';
  const bulkClose = btn('×', () => setBulkEditorVisible(false), 'Đóng chỉnh sửa toàn bộ');
  bulkClose.className = 'annotationInspectorBulkClose';
  bulkHeading.append(bulkClose);
  const frameSummary = el('div', {className:'annotationFrameSummary'});
  const hint = el('div'); hint.style.cssText = 'color:#9aa3b5;';
  const st = el('div', {textContent:'Sẵn sàng'}); st.style.cssText = 'color:#8fd18f;min-height:16px;word-break:break-word;';
  const delRange = btn('🗑 Xóa ID trong phạm vi', deleteRange);
  const allRange = btn('Chọn cả ID', () => { setBulkRangeToTrack(); updatePanel(); });
  wholeDelete.textContent = 'Xóa toàn bộ ID';
  wholeDelete.title = 'Xóa ID đã chọn trong phạm vi áp dụng';
  fixedToggle.title = 'Chọn đồng bộ kích thước toàn folder hoặc trong phạm vi frame đã chọn';
  rangeBtns.append(delRange, allRange, wholeDeleteRow);
  const attributesPanel = el('section', {className:'annotationInspectorView'});
  const bulkPanel = el('section', {id:'annotationBulkEditor', className:'annotationInspectorView annotationInspectorBulkPane'});
  attributesPanel.setAttribute('aria-label', 'Thuộc tính');
  bulkPanel.setAttribute('aria-label', 'Chỉnh sửa toàn bộ');
  attributesPanel.append(classLabel, classSearch, classEmpty, classPalette, cancelDrawing, cls, editAllShortcut, attributesLabel, attrBox, frameSummary);
  bulkPanel.append(
   bulkHeading,
   el('div', {className:'annotationAttributeRangeTitle', textContent:'Phạm vi áp dụng (frame tool)'}),
   bulkRangeRow, rangeBtns, advanced,
  );
  attributesPanel.hidden = false; bulkPanel.hidden = true;
  advancedBody.append(head('Vị trí'), grid, head('Kích thước · chọn điểm neo'), sizeGrid, head('Góc xoay (°)'), rotationGrid, hint, scopedGeometryApply, st);
  advanced.append(advancedSummary, advancedBody);
  body.append(attributesPanel, bulkPanel);
  root.append(dialogTitle, body); annotationPanel.append(annotationList); document.getElementById('stage').append(root);
  buildTrackingPanel();
  document.body.append(historyPanel);
  ui = {root, body, cls, classPalette, classSearch, classEmpty, classSignature:'', cancelDrawing, frameSummary, inputs, sizeAnchorButtons, hint, status:st, listStatus, buttons:b, gizmoSpace, rotationControls, rotationLocks, attrBox, rangeA, rangeB, rangeRow, rangeBtns, bulkRangeA, bulkRangeB, bulkRangeRow, bulkDeleteRange:delRange, bulkSelectAll:allRange, rangeFor:null, bulkRangeFor:null, editAllShortcut, scopedGeometryApply, attributesPanel, bulkPanel, bulkOpen:false, wholeDelete, fixedToggle, topActions, classList, annotationList, detailsVisible:false, reviewTab, annotationTab, reviewPanel, annotationPanel, historyButton, historyPanel, historyList, historyEmpty, historyPreviewStatus, historyPanelDismissed:true};
  setBulkEditorVisible(false);
   ui.dialogHeading = dialogHeading;
   function syncModeAccess() {
    const available = window.operatorModeAvailable;
    if (typeof available !== 'function') return;
    for (const [mode, button] of [['review', reviewTab], ['annotation', annotationTab]]) {
     button.disabled = !available(mode);
     button.setAttribute('aria-disabled', String(button.disabled));
     button.title = button.disabled ? (window.operatorModeUnavailableMessage?.(mode) || '') : '';
    }
   }
   syncModeAccess();
   window.addEventListener('operator-account-change', syncModeAccess);
   function activateTab(mode) {
    const annotationMode = mode === 'annotation';
    const interpolation = document.getElementById('interpolation');
    const interpolationKey = interpolation?.querySelector('kbd');
    const interpolationShortcut = annotationMode ? 'Alt+H' : 'G';
    const interpolationTitle = `Ẩn/hiện khung nội suy (${interpolationShortcut})`;
    if (interpolationKey) interpolationKey.textContent = interpolationShortcut;
    if (interpolation) interpolation.title = window.I18n?.translate?.(interpolationTitle) || interpolationTitle;
    editing = annotationMode && window.annotationReadOnly !== true; armed = false;
    document.getElementById('scenePicker').dataset.mode = mode;
    if (annotationMode) annotationList.replaceChildren(annotationToolbar, classList); else reviewPanel.append(classList);
    if (pendingFootprint) cancelPendingDrawing();
    else { drawPoints = []; drawPointer = null; clearDrawingPreview(); }
     if (!editing) { ui.detailsVisible = false; root.hidden = true; closeTrackOperationPanels(); }
    if (!editing) { trackingPanel.hidden = true; clearTrackingPositionPreview(); }
     document.getElementById('objectTrackingTools').hidden = !editing;
     if (!editing) {
      document.getElementById('objectTrackingSettings').hidden = true;
      document.getElementById('objectTrackingSettingsButton').setAttribute('aria-expanded', 'false');
     }
    reviewPanel.hidden = annotationMode; annotationPanel.hidden = !annotationMode;
    historyPanel.hidden = !annotationMode || ui.historyPanelDismissed;
    reviewTab.setAttribute('aria-selected', String(!annotationMode)); annotationTab.setAttribute('aria-selected', String(annotationMode));
    panel.dataset.panelMode = mode; window.dispatchEvent(new Event('annotation-mode-change')); updatePanel(); buildClasses(); updateTimeline(); drawBoxes(); updateSelectionPoints(); updateSubviews(); updateInfo();
    if (editing) for (const node of [...annotationList.childNodes]) if (node.nodeType === Node.TEXT_NODE) node.remove();
   }
   ui.activateTab = activateTab;
  document.getElementById('qaTab')?.addEventListener('click', () => { ui.detailsVisible = false; ui.root.hidden = true; }, true);
   activateTab(window.annotationRequestedMode || 'review');
 }
 function setRangeToTrack() {
  const t = trackOf(selected), n = manifest.frame_order.length;
  ui.rangeA.value = t ? toolNo(Math.min(...t.frames)) : 1; ui.rangeB.value = t ? toolNo(Math.max(...t.frames)) : n;
 }
 function setBulkRangeToTrack() {
  const t = trackOf(selected), n = manifest.frame_order.length;
  ui.bulkRangeA.value = t ? toolNo(Math.min(...t.frames)) : 1;
  ui.bulkRangeB.value = t ? toolNo(Math.max(...t.frames)) : n;
 }
 function setBulkEditorVisible(visible) {
  ui.bulkPanel.hidden = !visible;
  ui.root.classList.toggle('withBulkEditor', visible);
  ui.bulkOpen = visible;
  ui.editAllShortcut.setAttribute('aria-expanded', String(visible));
  ui.editAllShortcut.classList.toggle('active', visible);
 }
 function toggleInspector() {
  const opening = !ui.detailsVisible;
  if (opening) setBulkEditorVisible(false);
  ui.detailsVisible = opening;
  ui.root.hidden = !opening;
  updatePanel();
  if (opening && !selected) status('Nhấn F để vẽ box mới, sau đó chọn class.');
 }
 function updateFields() {
  if (!ui) return;
  const o = activeObject();
  syncRotationControls(o);
  for (const [key, input] of Object.entries(ui.inputs)) {
   input.disabled = !o || globalThis.AnnotationClassLocks?.locked(o) || fixedHistoryBusy;
   if (!o) { input.value = ''; continue; }
   const rotationIndex = {roll:0, pitch:1, yaw:2}[key];
   const angle = rotationIndex !== undefined ? normalizeAngle(o.rotation[rotationIndex]) * 180 / Math.PI : undefined;
   const v = rotationIndex !== undefined ? angle : {x:o.center[0], y:o.center[1], z:o.center[2], L:o.size[0], W:o.size[1], H:o.size[2]}[key];
   if (document.activeElement !== input) input.value = Number(v).toFixed(rotationIndex !== undefined ? 2 : 3);
  }
  for (const buttons of Object.values(ui.sizeAnchorButtons)) for (const button of buttons) button.disabled = !o || globalThis.AnnotationClassLocks?.locked(o) || fixedHistoryBusy;
  for (const [key, input] of Object.entries(trackingPanel?._transformInputs || {})) {
   input.disabled = !o || globalThis.AnnotationClassLocks?.locked(o) || fixedHistoryBusy;
   if (!o) { input.value = ''; continue; }
   const rotationIndex = {roll:0, pitch:1, yaw:2}[key];
   const value = rotationIndex !== undefined
    ? normalizeAngle(o.rotation[rotationIndex]) * 180 / Math.PI
    : {x:o.center[0], y:o.center[1], z:o.center[2], L:o.size[0], W:o.size[1], H:o.size[2]}[key];
   if (document.activeElement !== input) input.value = Number(value).toFixed(rotationIndex !== undefined ? 2 : 3);
  }
 }
 function updateClassPaletteFilter() {
  if (!ui) return;
  const query = ui.classSearch.value.trim().toLocaleLowerCase();
  let visible = 0;
  for (const chip of ui.classPalette.children) {
   chip.hidden = !!query && !chip.lastElementChild.textContent.toLocaleLowerCase().includes(query);
   if (!chip.hidden) visible++;
  }
  ui.classEmpty.hidden = !query || visible > 0;
 }
 function updatePanel() {
  if (!ui) return;
  if (manifest && rotationLockSceneId !== manifest.id) void loadRotationLock(manifest.id);
  syncRotationLockControls();
  updateAlignmentStatus();
  updateTransformTrackPanel();
  updateAutoYawPanel();
  updateOneSidePanel();
  const selectedObject=activeObject(), selectedTrack=selected && trackOf(selected);
  const selectedId=selectedObject?.raw?.trackId || selectedObject?.id || selectedTrack?.id || '';
  const selectedName=selectedObject?.raw?.trackName || selectedObject?.label || selectedTrack?.label || '';
  ui.historyButton.disabled = undo.length === 0;
  if (!ui.historyPanel.hidden) renderHistory();
  if (trackingPanel?._status) {
   trackingPanel._status.selectedId.value=selectedId;
   trackingPanel._status.selectedName.value=selectedName;
  }
   ui.topActions.hidden = !manifest;
  ui.gizmoSpace.hidden = !editing || !manifest;
  for (const controls of ui.rotationControls.values()) controls.hidden = !editing || !activeObject() || globalThis.AnnotationClassLocks?.locked(activeObject());
   const trackOperationTools = document.getElementById('trackOperationTools');
   trackOperationTools.hidden = !editing || !manifest;
   document.getElementById('mergeTrackOpen').disabled = !activeObject() || fixedHistoryBusy;
   document.getElementById('splitTrackOpen').disabled = !activeObject() || fixedHistoryBusy;
    const reviewHandlesUndo=window.ReviewHistory?.handles(true),reviewHandlesRedo=window.ReviewHistory?.handles(false);
    ui.buttons.un.disabled = window.annotationReadOnly===true || fixedHistoryBusy || (reviewHandlesUndo?!window.ReviewHistory.available(true):!undo.length);
   ui.buttons.re.disabled = window.annotationReadOnly===true || fixedHistoryBusy || (reviewHandlesRedo?!window.ReviewHistory.available(false):!redo.length);
   if (!editing || !manifest) { ui.wholeDelete.disabled = true; ui.fixedToggle.disabled = true; ui.scopedGeometryApply.disabled = true; renderer.domElement.style.cursor = ''; buildGizmo(); return; }
  const names = allClasses().map(c => c.name);
  if (ui.cls.options.length !== names.length) ui.cls.replaceChildren(...names.map(n => rawEl('option', {value:n, textContent:n})));
  const classSignature = names.join('\u0000');
  if (ui.classSignature !== classSignature) {
   ui.classSignature = classSignature;
   ui.classPalette.replaceChildren(...allClasses().map(c => {
    const chip = rawEl('button', {type:'button', className:'annotationClassChip', title:c.name});
    chip.style.setProperty('--class-color', c.color || '#8490a6');
    chip.append(el('span', {className:'annotationClassDot'}), rawEl('span', {textContent:c.name}));
    chip.onclick = () => {
     if (pendingFootprint) {
      const footprint = pendingFootprint; pendingFootprint = null; ui.cancelDrawing.hidden = true; ui.classPalette.classList.remove('pendingDrawing');
      createAt(footprint, c.name); return;
     }
     ui.cls.value = c.name; if (selected) changeClass(c.name); else updatePanel();
    };
    return chip;
   }));
  }
  updateClassPaletteFilter();
  const o = activeObject(), t = trackOf(selected), b = ui.buttons;
  if (ui.rangeFor !== selected) {
   ui.rangeFor = selected; ui.bulkRangeFor = selected;
   setRangeToTrack(); setBulkRangeToTrack();
  }
  if(t)ui.dialogHeading.replaceChildren(el('span',{textContent:'Thuộc tính'}),document.createTextNode(' · '),rawEl('span',{textContent:`${t.class} · ID ${t.label}`}));else ui.dialogHeading.textContent='Thuộc tính đối tượng';
  if (o) ui.cls.value = o.class; else if (t) ui.cls.value = t.class;
  for (const chip of ui.classPalette.children) chip.classList.toggle('selected', chip.lastElementChild.textContent === (t?.class || ui.cls.value));
  ui.frameSummary.textContent = current ? `Frame ${toolNo(current.frame)} Object` : 'Frame Object';
   updateFields();
    ui.wholeDelete.disabled = !trackOf(selected);
  const bulkRange = bulkRangeValues();
  const fixed = !!selected && trackFixedInRange(selected, bulkRange);
  const hasBulkFrames = !!trackOf(selected)?.frames.some(frame => {
   const index = manifest.frame_order.indexOf(frame);
   return !!bulkRange && index >= manifest.frame_order.indexOf(bulkRange.start)
    && index <= manifest.frame_order.indexOf(bulkRange.end);
  });
  ui.fixedToggle.disabled = !trackOf(selected) || !hasBulkFrames || (!fixed && !activeObject()) || fixedHistoryBusy;
  ui.fixedToggle.classList.toggle('active', fixed);
  ui.fixedToggle.setAttribute('aria-pressed', String(fixed));
  ui.fixedToggle.title = fixed ? 'Đồng bộ kích thước đang bật trong phạm vi · nhấn để tắt' : 'Chọn đồng bộ kích thước toàn folder hoặc trong phạm vi frame đã chọn';
  ui.gizmoSpace.textContent = 'Trục: theo ' + (gizmoLocal ? 'Box' : 'World');
  ui.bulkRangeA.disabled = ui.bulkRangeB.disabled = !trackOf(selected) || fixedHistoryBusy;
  ui.bulkDeleteRange.disabled = ui.bulkSelectAll.disabled = !trackOf(selected) || fixedHistoryBusy;
  ui.scopedGeometryApply.disabled = !o || !scopedGeometryPending
   || scopedGeometryPending.key !== `${manifest.id}|${current.frame}|${o.id}`
   || fixedHistoryBusy || !!globalThis.AnnotationClassLocks?.locked(o);
  ui.hint.textContent = pendingFootprint ? 'Chọn class trong bảng Annotation để hoàn tất tạo box. Nhấn Esc để hủy.' : armed ? 'Kéo giữ chuột trái/giữa để tạo khung, hoặc nhấp 3 điểm: đầu/cuối chiều dài rồi chiều rộng.' : (o ? `ID ${o.label} · pointN ${selectionPoints ? selectionPoints.count : '—'} · kéo cạnh box trong view Overhead/Side/Rear để đổi kích thước` : 'Nhấn F rồi kéo giữ chuột trái/giữa hoặc nhấp 3 điểm; tiếp theo chọn class.');
  renderAttrs(); buildGizmo();
  renderer.domElement.style.cursor = armed ? 'crosshair' : '';
  const lockedClass = globalThis.AnnotationClassLocks?.locked(activeObject() || trackOf(selected));
  ui.cls.disabled = lockedClass;
  for (const chip of ui.classPalette.children) chip.disabled = lockedClass || globalThis.AnnotationClassLocks?.locked(chip.title);
  if (lockedClass) {
   ui.wholeDelete.disabled = true; ui.fixedToggle.disabled = true;
   document.getElementById('mergeTrackOpen').disabled = true; document.getElementById('splitTrackOpen').disabled = true;
  }

 }

 // ---------- gắn vào app.js ----------
 function installMain() {
  const dom = renderer.domElement; let start = null;
  dom.addEventListener('pointermove', e => { pastePointer = {clientX:e.clientX, clientY:e.clientY}; }, true);
  dom.addEventListener('pointerleave', () => { pastePointer = null; }, true);
  dom.addEventListener('pointerdown', e => {
   start = [e.clientX, e.clientY];
    if (!editing) return;
    if (armed && (e.button === 0 || e.button === 1)) {
     const point = current && planePoint(e, groundZ());
     e.preventDefault(); e.stopImmediatePropagation();
     if (!point) { status('Không đặt được điểm ở đây', true); return; }
     dom.setPointerCapture?.(e.pointerId); drawPointer = {id:e.pointerId, button:e.button, screenStart:[e.clientX,e.clientY], start:point, end:point, moved:false}; return;
    }
    if (e.button !== 0) return;
    const hit = gizmoHit(e); if (!hit) return;
    e.stopImmediatePropagation(); e.preventDefault(); dom.setPointerCapture?.(e.pointerId); beginGizmoDrag(hit, e);
   }, true);
   dom.addEventListener('pointermove', e => {
    if (drawPointer?.id === e.pointerId) {
     e.preventDefault(); e.stopImmediatePropagation();
     const point = current && planePoint(e, drawPointer.start[2]);
     if (point) {
      drawPointer.end = point;
      drawPointer.moved ||= Math.hypot(e.clientX-drawPointer.screenStart[0], e.clientY-drawPointer.screenStart[1]) > 4;
      if (drawPointer.moved) updateDrawingPreview(dragPreviewSegments(drawPointer.start, point));
      else if (drawPoints.length) updateDrawingPreview(threePointPreviewSegments(drawPoints, point));
     }
    }
    else if (editing && armed && drawPoints.length && e.target === dom) {
     const point = current && planePoint(e, drawPoints[0][2]);
     if (point) updateDrawingPreview(threePointPreviewSegments(drawPoints, point));
    }
    else if (drag?.kind === 'gizmo') { e.stopImmediatePropagation(); moveGizmoDrag(e); }
    else if (editing && gizmoOn && !drag) dom.style.cursor = gizmoHit(e) ? 'grab' : (armed ? 'crosshair' : '');
   }, true);
   dom.addEventListener('pointerup', e => {
    if (drag?.kind === 'gizmo') { e.stopImmediatePropagation(); try { dom.releasePointerCapture(e.pointerId); } catch {} endDrag(); return; }
    if (drawPointer?.id === e.pointerId) {
     e.preventDefault(); e.stopImmediatePropagation(); try { dom.releasePointerCapture(e.pointerId); } catch {}
     const points = drawPointer; drawPointer = null;
     if (points.moved) { requestClassForFootprint(dragFootprint(points.start, points.end)); return; }
     clearDrawingPreview();
     if (points.button === 1) return;
     drawPoints.push(points.start);
     if (drawPoints.length === 1) status('Điểm 1/3: chọn đầu còn lại của chiều dài.');
     else if (drawPoints.length === 2) {
      if (Math.hypot(drawPoints[1][0] - drawPoints[0][0], drawPoints[1][1] - drawPoints[0][1]) < .1) {
       drawPoints.pop(); status('Chiều dài quá ngắn; hãy chọn lại điểm thứ hai.', true); return;
      }
      status('Điểm 2/3: chọn điểm xác định chiều rộng.');
     } else {
      const footprint = threePointFootprint(drawPoints[0], drawPoints[1], drawPoints[2]);
      if (!footprint || footprint.width < .1) { drawPoints.pop(); status('Chiều rộng quá ngắn; hãy chọn lại điểm thứ ba.', true); return; }
      requestClassForFootprint(footprint);
     }
     return;
    }
    if (!editing || !armed || e.button !== 0 || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const p = current && planePoint(e, groundZ());
    if (!p) { status('Không đặt được điểm ở đây', true); return; }
    drawPoints.push(p);
    if (drawPoints.length === 1) status('Điểm 1/3: chọn đầu còn lại của chiều dài.');
    else if (drawPoints.length === 2) {
     if (Math.hypot(drawPoints[1][0] - drawPoints[0][0], drawPoints[1][1] - drawPoints[0][1]) < .1) {
      drawPoints.pop(); status('Chiều dài quá ngắn; hãy chọn lại điểm thứ hai.', true); return;
     }
     status('Điểm 2/3: chọn điểm xác định chiều rộng.');
    } else {
     const footprint = threePointFootprint(drawPoints[0], drawPoints[1], drawPoints[2]);
     if (!footprint || footprint.width < .1) { drawPoints.pop(); status('Chiều rộng quá ngắn; hãy chọn lại điểm thứ ba.', true); return; }
     requestClassForFootprint(footprint);
    }
   }, true);
   dom.addEventListener('pointercancel', e => {
    if (drawPointer?.id !== e.pointerId) return;
    drawPointer = null; start = null; clearDrawingPreview();
    status('Đã hủy thao tác vẽ.', true);
   }, true);
 }
 function installSub() {
  for (const s of subviews) {
  const host = s.el;
   host.tabIndex = 0;
   host.addEventListener('pointerdown', e => {
    const rotationControl = e.target.closest?.('.subRotationControls');
    if (rotationControl) {
     if (!editing || e.button !== 0 || !activeObject()) return;
     e.preventDefault(); e.stopPropagation(); host.setPointerCapture?.(e.pointerId); beginRotationDrag(s, rotationControl, e); return;
    }
    host.focus({preventScroll:true});
    if (!editing || e.button !== 0) return;
    const hit = subHit(s, e); if (!hit) return;
   e.stopPropagation(); e.preventDefault(); host.setPointerCapture?.(e.pointerId); beginSubDrag(s, hit, e);
   }, true);
   host.addEventListener('pointermove', e => {
   if ((drag?.kind === 'sub' || drag?.kind === 'rotation') && drag.s === s) { e.stopPropagation(); queueSubviewMove(s, e); }
   else if (!drag) { const h = editing ? subHit(s, e) : null; s.r.domElement.style.cursor = h?.mode === 'move' ? 'move' : h ? (AX_SCREEN[s.id][h.axis] === 'h' ? 'ew-resize' : 'ns-resize') : 'grab'; }
   }, true);
   host.addEventListener('pointerup', e => {
   if ((drag?.kind === 'sub' || drag?.kind === 'rotation') && drag.s === s) { e.stopPropagation(); flushSubviewMove(s, e); try { host.releasePointerCapture(e.pointerId); } catch {} endDrag(); }
   }, true);
  }
 }
 function nudgeSubviewObject(s, horizontal, vertical) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked())) return;
  const o = activeObject();
  if (!o) { status('Chọn một box trong frame trước khi dịch chuyển', true); return; }
  let axis, delta, dx = 0, dy = 0;
  const yaw = o.rotation?.[2] || 0;
  if (s.id === 'subSide') {
   delta = horizontal * .01;
   dx = delta * Math.cos(yaw);
   dy = delta * Math.sin(yaw);
  } else if (s.id === 'subRear') {
   axis = 2;
   delta = vertical * .01;
  } else {
   delta = horizontal * .01;
   dx = delta * Math.sin(yaw);
   dy = -delta * Math.cos(yaw);
  }
  if (!delta) return;
  mutate(() => {
   if (s.id === 'subRear') o.center[axis] = round(o.center[axis] + delta, 4);
   else {
    o.center[0] = round(o.center[0] + dx, 4);
    o.center[1] = round(o.center[1] + dy, 4);
   }
   o._dirty = true;
  });
 }
 function installKeys() {
  let rotationKey=null;
  window.addEventListener('keyup',e=>{
   if(rotationKey?.key===e.key.toLowerCase())rotationKey=null;
  },true);
  window.addEventListener('blur',()=>{rotationKey=null;});
  window.addEventListener('keydown', e => {
   const k = e.key.toLowerCase(), openDialog = document.querySelector('dialog[open]'), focused = document.activeElement;
   if (editing && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 's') {
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) saveFromShortcut();
    return;
   }
   const textInput = ['TEXTAREA', 'SELECT'].includes(focused?.tagName) || (focused?.tagName === 'INPUT' && !['checkbox', 'range', 'radio'].includes(focused.type));
    if (k === 't' && !e.ctrlKey && !e.metaKey && !e.altKey) {
     if (!editing || openDialog || textInput || focused?.isContentEditable) return;
     e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
     toggleInspector();
     return;
    }
    if (k === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
     if (!editing || openDialog || textInput || focused?.isContentEditable) return;
     e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
     trackingPanel.hidden = !trackingPanel.hidden;
     updateAutoYawPanel();
     return;
    }
    if (openDialog) return;
   if (k === 'escape') {
    e.preventDefault(); e.stopImmediatePropagation();
    if (drawPointer) { drawPointer = null; try { renderer.domElement.releasePointerCapture?.(e.pointerId); } catch {} }
    if (pendingFootprint) cancelPendingDrawing();
    else if (!trackingPanel.hidden) trackingPanel.hidden = true;
    else if (armed) { armed = false; drawPoints = []; clearDrawingPreview(); updatePanel(); }
    else if (selected) { ui.detailsVisible = false; ui.root.hidden = true; window.selectTrack(null, false); }
    else if (ui.detailsVisible) { ui.detailsVisible = false; ui.root.hidden = true; updatePanel(); }
    return;
   }
   if (textInput || focused?.isContentEditable) return;
   if (editing && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (k === 'c' || k === 'v')) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) (k === 'c' ? copySelectedObject : pasteObject)();
    return;
   }
   if (editing && e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) window.annotationEditorActions?.copyAdjacentFrame(selected, e.key === 'ArrowRight' ? 1 : -1);
    return;
   }
   if (editing && k === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) rotateSelected(2, 1, e.shiftKey ? 180 : 90);
    return;
   }
   if (editing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const nudge = {
     q:['subTop', -1, 0], e:['subTop', 1, 0],
     a:['subSide', -1, 0], d:['subSide', 1, 0],
     w:['subRear', 0, 1], s:['subRear', 0, -1],
    }[k];
    if (nudge) {
     e.preventDefault(); e.stopImmediatePropagation();
     const view = subviews.find(item => item.id === nudge[0]);
     if (view) nudgeSubviewObject(view, nudge[1], nudge[2]);
     return;
    }
   }
   if (editing && (k === 'z' || k === 'x') && !e.ctrlKey && !e.metaKey && !(e.altKey && e.shiftKey)) {
    e.preventDefault(); e.stopImmediatePropagation();
    const axis=e.altKey?1:e.shiftKey?0:2,direction=rotationShortcutDirection(k,e.shiftKey);
    if(!e.repeat){
     const snapshot=rotateSelected(axis,direction);
     rotationKey=snapshot?{key:k,axis,direction,snapshot}:null;
    }else if(rotationKey?.key===k&&rotationKey.axis===axis&&rotationKey.direction===direction){
     if(!rotateSelected(axis,direction,1,rotationKey.snapshot))rotationKey=null;
    }
    return;
   }
    if (editing && k === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
     e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
      const objectsTab = document.getElementById('objectsTab'); if (objectsTab?.getAttribute('aria-pressed') === 'false') objectsTab.click();
     armed = !armed; drawPoints = []; drawPointer = null; clearDrawingPreview(); updatePanel(); return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'y') &&
        (document.getElementById('qaContent')?.hidden !== false || window.annotationEditorActions?.hasLocalHistory(k === 'z' && !e.shiftKey))) {
     e.preventDefault(); e.stopImmediatePropagation();
     step(k === 'y' || (k === 'z' && e.shiftKey) ? false : true);
     return;
    }
    if (!editing) return;
    if (k === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) toggleGizmo(); }
   else if (e.key === 'Delete') { e.preventDefault(); deleteSelected(); }
  }, true);
 }
 // [PHASE:P6] Show and commit lock-protected Merge/Split operations with grouped history.
 function clearTrackOperationPreview() {
  window.annotationTrackOperationPreview = null;
  window.dispatchEvent(new Event('annotation-track-operation-preview'));
 }
 function closeTrackOperationPanels() {
  const mergePanel = document.getElementById('mergeTrackPanel');
  const splitPanel = document.getElementById('splitTrackPanel');
  if (mergePanel) mergePanel.hidden = true;
  if (splitPanel) splitPanel.hidden = true;
  clearTrackOperationPreview();
 }
 function refreshMergeTrackPreview() {
  const targetId = document.getElementById('mergeTrackTarget').value;
  const selectedTrack = trackOf(selected), targetTrack = trackOf(targetId);
  const selectedFrames = selectedTrack?.frames || [], targetFrames = targetTrack?.frames || [];
  const targetSet = new Set(targetFrames);
  const overlapFrames = selectedFrames.filter(frame => targetSet.has(frame));
  window.annotationTrackOperationPreview = {
   type:'merge', selectedFrames, targetFrames, overlapFrames,
  };
  window.dispatchEvent(new Event('annotation-track-operation-preview'));
  const confirmButton = document.getElementById('mergeTrackConfirm');
  confirmButton.disabled = !targetTrack || overlapFrames.length > 0 || fixedHistoryBusy;
  confirmButton.title = overlapFrames.length
   ? `Không thể Merge: hai ID cùng có object tại ${overlapFrames.length} frame`
   : '';
 }
 function refreshMergeTrackOptions() {
  const search = document.getElementById('mergeTrackSearch').value.trim().toLocaleLowerCase();
  const select = document.getElementById('mergeTrackTarget');
  const previousId = select.value;
  const candidates = manifest.tracks.filter(track => track.id !== selected);
  const matches = candidates.filter(track => !search ||
   String(track.label).toLocaleLowerCase().includes(search) ||
   String(track.id).toLocaleLowerCase().includes(search));
  const options = matches.map(track => rawEl('option', {
   value:track.id, textContent:`${track.class} · ID ${track.label} (${track.id})`,
  }));
  if (!options.length) options.push(rawEl('option', {
   value:'', disabled:true, textContent:'Không tìm thấy ID cần Merge',
  }));
  select.replaceChildren(...options);
  const exactMatches = matches.filter(track =>
   String(track.label).trim().toLocaleLowerCase() === search ||
   String(track.id).trim().toLocaleLowerCase() === search);
  select.value = exactMatches.length === 1 ? exactMatches[0].id
   : matches.length === 1 ? matches[0].id
   : !search && matches.some(track => track.id === previousId) ? previousId
   : !search ? matches[0]?.id || '' : '';
  refreshMergeTrackPreview();
 }
 function refreshSplitTrackPreview() {
  const track = trackOf(selected), boundaryIndex = manifest?.frame_order.indexOf(current?.frame) ?? -1;
  window.annotationTrackOperationPreview = {type:'split', boundaryIndex};
  window.dispatchEvent(new Event('annotation-track-operation-preview'));
  document.getElementById('splitTrackDescription').textContent =
   `Frame tool ${boundaryIndex + 1} · ảnh ${current?.frame}: frame này và các frame sau có box sẽ chuyển sang ID mới.`;
  document.getElementById('splitTrackConfirm').disabled =
   !track || !activeObject() || fixedHistoryBusy || !track.frames.some(frame => frame >= current.frame);
 }
 function openMergeTrackPanel() {
  if (!editing || !activeObject() || !manifest) return;
  const panel = document.getElementById('mergeTrackPanel');
  const search = document.getElementById('mergeTrackSearch');
  search.value = '';
  document.getElementById('splitTrackPanel').hidden = true;
  panel.hidden = false;
  refreshMergeTrackOptions();
  search.focus();
 }
 async function runTrackIdentityOperation(action, details, nextSelected, successText) {
  if (globalThis.AnnotationClassLocks && (geometryBlocked(trackOf(details.track_id || details.source_id)) || geometryBlocked(trackOf(details.target_id)))) return;
  if (fixedHistoryBusy) return;
  if (!await flushOk()) return;
  if (fixedHistoryBusy) return;
  const sceneId = manifest.id, previousSelected = selected, beforeSnapshot = snap();
  fixedHistoryBusy = true; updatePanel();
  try {
   const result = await api('/api/track', {scene_id:sceneId, action, ...details});
   if (manifest?.id !== sceneId) return;
   const change = {
    sceneId, before:result.before, after:result.after,
    beforeKeyDocument:result.before_keys, afterKeyDocument:result.after_keys,
    beforeFixedTracks:result.before_fixed, afterFixedTracks:result.after_fixed,
    beforeFixedRanges:result.before_fixed_ranges, afterFixedRanges:result.after_fixed_ranges,
    beforeSelected:previousSelected, afterSelected:nextSelected, historyLabel:action === 'merge' ? 'Merge' : 'Split',
   };
   pushUndo(beforeSnapshot, change.historyLabel);
   batchTrackingUndoSnapshots.set(beforeSnapshot, change);
   manifest.tracks = result.tracks || manifest.tracks;
   annotationKeyFrames.clear();
   for (const [trackId,framesForTrack] of Object.entries(result.keys?.keys || {}))
    for (const [frame,key] of Object.entries(framesForTrack))
     annotationKeyFrames.set(annotationKeyId(trackId,Number(frame)),key);
   annotationFixedTracks.clear();
   for (const trackId of result.fixed_tracks || []) annotationFixedTracks.add(trackId);
   annotationFixedRanges.clear();
   for (const [trackId,ranges] of Object.entries(result.fixed_ranges || {})) annotationFixedRanges.set(trackId,ranges);
   selected = nextSelected;
   interpolationManifest = null;
   closeTrackOperationPanels();
   await reloadFrame();
   completeUndo(beforeSnapshot, change.historyLabel);
   buildClasses(); updateTimeline();
   status(successText);
  } catch (error) {
   status(`${action === 'merge' ? 'Merge' : 'Split'} thất bại: ${error.message}`, true);
  } finally {
   fixedHistoryBusy = false; updatePanel();
  }
 }
 function confirmMergeTrack() {
  const targetId = document.getElementById('mergeTrackTarget').value;
  const direction = document.querySelector('input[name="mergeDirection"]:checked')?.value;
  if (!targetId || !selected || (direction !== 'to' && direction !== 'from')) return;
  const sourceId = direction === 'to' ? selected : targetId;
  const otherId = direction === 'to' ? targetId : selected;
  const survivorId = direction === 'to' ? targetId : selected;
  const survivor = trackOf(survivorId), sourceTrack = trackOf(sourceId);
  void runTrackIdentityOperation(
   'merge', {source_id:sourceId, target_id:otherId, survivor_id:survivorId, frames:sourceTrack?.frames || []},
   survivorId, `Đã Merge vào ID ${survivor?.label ?? survivorId} · ${sourceTrack?.frames.length ?? 0} frame ✓`,
  );
 }
 function confirmSplitTrack() {
  const track = trackOf(selected);
  if (!track || !activeObject() || !current) return;
  const newId = crypto.randomUUID(), newName = nextLabel();
  void runTrackIdentityOperation(
   'split', {
    track_id:selected, new_track_id:newId, new_track_name:newName, start_frame:current.frame,
    frames:track.frames.filter(frame => frame >= current.frame),
   }, newId, `Đã Split thành ID ${newName} từ frame ${toolNo(current.frame)} ✓`,
  );
 }
 function installTrackOperationControls() {
  document.getElementById('mergeTrackOpen').onclick = openMergeTrackPanel;
  document.getElementById('splitTrackOpen').onclick = () => {
   if (!editing || !activeObject() || !manifest) return;
   document.getElementById('mergeTrackPanel').hidden = true;
   document.getElementById('splitTrackPanel').hidden = false;
   refreshSplitTrackPreview();
  };
  document.getElementById('mergeTrackSearch').oninput = refreshMergeTrackOptions;
  document.getElementById('mergeTrackTarget').onchange = refreshMergeTrackPreview;
  for (const radio of document.querySelectorAll('input[name="mergeDirection"]'))
   radio.onchange = refreshMergeTrackPreview;
  document.getElementById('mergeTrackCancel').onclick = closeTrackOperationPanels;
  document.getElementById('splitTrackCancel').onclick = closeTrackOperationPanels;
  document.getElementById('mergeTrackConfirm').onclick = confirmMergeTrack;
  document.getElementById('splitTrackConfirm').onclick = confirmSplitTrack;
 }
 function installWrappers() {
  const origLoad = window.loadFrame, origOpen = window.openScene, origSelect = window.selectTrack;
  window.loadFrame = async (index, opts) => {
    cacheCurrentEdit();
   const ok = await origLoad(index, opts);
   if (ok) {
    if (!restorePendingEdit(current?.frame)) dirty = false;
    updatePanel();
   } else if (current) {
    restorePendingEdit(current.frame);
   }
   return ok;
  };
  window.openScene = async (id, opts) => {
   const previousSceneId = manifest?.id;
    if (!confirmDiscardUnsavedEdits(previousSceneId)) return;
   closeTrackOperationPanels(); dirty = false; undo.length = 0; redo.length = 0;
   return origOpen(id, opts);
  };
  window.selectTrack = async (...a) => { const r = await origSelect(...a); updateOccPositionPreview(); updatePanel(); return r; };
 }
 const wait = setInterval(() => {
  if (window.Engine && Array.isArray(ontology?.classes) && typeof renderer !== 'undefined' && renderer?.domElement && typeof subviews !== 'undefined' && subviews.length) {
  clearInterval(wait); buildUI(); installTrackOperationControls(); installObjectTrackingControls(); installMain(); installSub(); installKeys(); installWrappers();window.addEventListener('review-history-change',updatePanel);
  window.annotationEditorActions = {
   hasUnsavedEdits,
   hasLocalHistory(isUndo) { return editing && window.annotationReadOnly!==true && Boolean((isUndo ? undo : redo).length); },
   async flushPending() { const saved=await flush(); return saved!==false&&!hasUnsavedEdits(); },
   setMode(mode) {
    if (mode !== 'review' && mode !== 'annotation') throw new Error('Chế độ làm việc không hợp lệ');
    window.annotationRequestedMode = mode;
    if (ui) ui.activateTab(mode);
   },
   setReadOnly() { if (ui) ui.activateTab(document.getElementById('instances').dataset.panelMode || 'review'); },
   previewRotation(axis,delta) { if (Number.isInteger(axis) && axis >= 0 && axis < 3) window.dispatchEvent(new CustomEvent('annotation-preview-rotation',{detail:{axis,delta}})); },
   previewBoxSelection: previewSelectionPoints,
   deleteCurrentFrame(id) { if (!current?.objects.some(o => o.id === id)) return; selected = id; deleteSelected(); },
   deleteObjectsInCurrentFrame,
   deleteObjectsInFolder,
   deleteObjectsByScope,
  copySelectedObject,
  pasteObject,
  async copyToNextFrame(id) { if (!current?.objects.some(o => o.id === id)) return; if (selected !== id) await window.selectTrack(id, false); return copyNext(); },
  copyIntoCurrentFrame,
  runObjectTracking,
  visibilityChanged() { buildGizmo(); },
  async addInterpolated(id) {
   if (current?.objects.some(o => o.id === id)) return;
   if (selected !== id) await window.selectTrack(id, false);
   await bakeInterpolated(id);
  },
  async toggleKeyFrame(id) {
   if (!current || !trackOf(id)) return;
   const frame=current.frame, previous=annotationKeyValue(id,frame), before=snap();
   const saved=await persistKeyFrame(id,frame,!previous,{force:true});
   if(saved===false)return;
   recordHistoryEvent(`${previous?'Bỏ Key':'Đặt Key'} ID ${trackOf(id)?.label || id}`, {
    before, after:before, frame, selectedId:id, counts:{add:0,edit:0,delete:0},
   });
  },
  toggleKeyFrames:toggleTrackKeyFrames,
  flushKeyFrameWrites() { return keyFrameWrites; },
  async copyAdjacentFrame(id, direction) {
   if (!id || !current?.objects.some(o => o.id === id)) { status('Chọn ID có box ở frame hiện tại trước khi copy', true); return; }
   if (selected !== id) await window.selectTrack(id, false);
   return copyToAdjacentFrame(direction < 0 ? -1 : 1);
  }
  };
  window.addEventListener('annotation-class-lock-change',()=>{drag=null;armed=false;drawPointer=null;pendingFootprint=null;clearDrawingPreview();controls.enabled=true;updatePanel();});
  updatePanel();
  }
 }, 200);
})();
