'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const projectRoot = path.resolve(__dirname, '..');
const editorSource = fs.readFileSync(path.join(projectRoot, 'static', 'editor.js'), 'utf8');
const appSource = fs.readFileSync(path.join(projectRoot, 'static', 'app.js'), 'utf8');
const qaUiSource = fs.readFileSync(path.join(projectRoot, 'static', 'qa-ui.js'), 'utf8');
const styleSource = fs.readFileSync(path.join(projectRoot, 'static', 'style.css'), 'utf8');
const processorStartMarker = '/* AUTO_YAW_PROCESSOR_BEGIN */';
const processorEndMarker = '/* AUTO_YAW_PROCESSOR_END */';
const processorStart = editorSource.indexOf(processorStartMarker);
const processorEnd = editorSource.indexOf(processorEndMarker);
assert.ok(processorStart >= 0 && processorEnd > processorStart, 'Auto yaw processor must be embedded in editor.js');
const browser = {};
vm.runInNewContext(
  `${editorSource.slice(processorStart + processorStartMarker.length, processorEnd)}\nglobalThis.testProcessor = annotationAutoYawLidarProcessor;`,
  browser
);
const lidar = browser.testProcessor;
const oneSideStartMarker = '/* ONE_SIDE_GEOMETRY_BEGIN */';
const oneSideEndMarker = '/* ONE_SIDE_GEOMETRY_END */';
const oneSideStart = editorSource.indexOf(oneSideStartMarker);
const oneSideEnd = editorSource.indexOf(oneSideEndMarker);
assert.ok(oneSideStart >= 0 && oneSideEnd > oneSideStart, 'One-side transform must be part of editor.js');
const oneSideContext = {};
vm.runInNewContext(
  `${editorSource.slice(oneSideStart + oneSideStartMarker.length, oneSideEnd)}\nglobalThis.testTransform = annotationOneSideGeometry;`,
  oneSideContext
);
const oneSideGeometry = oneSideContext.testTransform;
const trackSyncStartMarker = '/* TRACK_GEOMETRY_SYNC_BEGIN */';
const trackSyncEndMarker = '/* TRACK_GEOMETRY_SYNC_END */';
const trackSyncStart = editorSource.indexOf(trackSyncStartMarker);
const trackSyncEnd = editorSource.indexOf(trackSyncEndMarker);
assert.ok(trackSyncStart >= 0 && trackSyncEnd > trackSyncStart, 'Saved track geometry sync must be part of editor.js');
const trackSyncContext = {};
vm.runInNewContext(
  `${editorSource.slice(trackSyncStart + trackSyncStartMarker.length, trackSyncEnd)}\nglobalThis.testApply = annotationApplyTrackGeometryFrame;`,
  trackSyncContext
);
const applyTrackGeometry = trackSyncContext.testApply;
const saveBatchStartMarker = '/* ANNOTATION_SAVE_BATCH_BEGIN */';
const saveBatchEndMarker = '/* ANNOTATION_SAVE_BATCH_END */';
const saveBatchStart = editorSource.indexOf(saveBatchStartMarker);
const saveBatchEnd = editorSource.indexOf(saveBatchEndMarker);
assert.ok(saveBatchStart >= 0 && saveBatchEnd > saveBatchStart, 'Annotation save batching must be part of editor.js');
const saveBatchContext = {TextEncoder};
vm.runInNewContext(
  `${editorSource.slice(saveBatchStart + saveBatchStartMarker.length, saveBatchEnd)}\nglobalThis.testChunks = annotationSaveChunks;`,
  saveBatchContext
);
const annotationSaveChunks = saveBatchContext.testChunks;

function makeCloud(angle, dx, dy) {
  const positions = [];
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  for (let index = 0; index < 1800; index++) {
    const x = 6 + ((index * 37) % 360) / 10;
    const y = -18 + ((index * 71) % 360) / 10;
    const z = 0.55 + ((index * 29) % 40) / 10;
    positions.push(x * cosine - y * sine + dx, x * sine + y * cosine + dy, z);
  }
  return new Float32Array(positions);
}

test('estimates ground and relative yaw from two overlapping LiDAR scans', () => {
  const source = makeCloud(0, 0, 0);
  const target = makeCloud(0.08, 0.2, -0.12);
  const sourceCloud = lidar.sampleCloud(source, lidar.estimateGround(source));
  const targetCloud = lidar.sampleCloud(target, lidar.estimateGround(target));
  const fit = lidar.estimateRotation(sourceCloud, targetCloud);

  assert.ok(Math.abs(fit.angle - 0.08) < 0.002);
  assert.ok(Math.abs(fit.x - 0.2) < 0.04);
  assert.ok(Math.abs(fit.y + 0.12) < 0.04);
  assert.ok(fit.overlap >= 0.35);
});

test('rejects point clouds without enough usable ground-reference points', () => {
  assert.throws(() => lidar.estimateGround(new Float32Array(30)), /Quá ít điểm LiDAR/);
});

test('limits ground estimation and sampled points to the configured LiDAR range', () => {
  const positions = [];
  for (let index = 0; index < 120; index++) positions.push(10, 0, 1, 50, 0, -2);
  assert.equal(lidar.estimateGround(new Float32Array(positions)), 1);
  assert.equal(lidar.estimateGround(new Float32Array(positions), 60), -2);

  const cloudPositions = [];
  for (let index = 0; index < 120; index++) {
    cloudPositions.push(10 + (index % 10) / 10, (index % 12) / 10, 1);
    cloudPositions.push(50 + (index % 10) / 10, (index % 12) / 10, 1);
  }
  const cloud = lidar.sampleCloud(new Float32Array(cloudPositions), 0, 40);
  assert.ok(cloud.points.length > 0);
  assert.ok(cloud.points.every(point => Math.hypot(point.x, point.y) <= 40));
});

test('keeps the opposite local face fixed when changing one box dimension', () => {
  const geometry = {frame:1,center:[0,0,0],size:[4,2,2],rotation:[0,0,Math.PI/2]};
  const result = oneSideGeometry(geometry,[{field:'L',value:6,sign:1}]);

  assert.deepEqual(Array.from(result.size),[6,2,2]);
  assert.ok(Math.abs(result.center[0]) < 1e-6);
  assert.ok(Math.abs(result.center[1]-1) < 1e-6);
  assert.equal(result.frame,1);
});

test('refreshes current geometry from the saved track without reloading the point cloud', () => {
  const object = {center:[0,0,0],size:[1,1,1],rotation:[0,0,0],_dirty:true};
  const track = {samples:[{frame:12,center:[4,5,6],size:[7,8,9],rotation:[0.1,0.2,0.3]}]};

  assert.equal(applyTrackGeometry(object,track,12),true);
  assert.deepEqual(Array.from(object.center),[4,5,6]);
  assert.deepEqual(Array.from(object.size),[7,8,9]);
  assert.deepEqual(Array.from(object.rotation),[0.1,0.2,0.3]);
  assert.equal(object._dirty,false);
  assert.equal(applyTrackGeometry(object,track,13),false);
});

test('uses saved geometry before falling back to a full frame reload', () => {
  assert.match(editorSource, /applySavedTrackGeometryFrame\(id,result\.track,current\.frame\)/);
  assert.match(editorSource, /if \(currentFrameChanged && !updatedCurrent\) await reloadFrame\(\)/);
});

test('splits large annotation batches by UTF-8 request size without dropping frames', () => {
  const entries = Array.from({length: 4}, (_, index) => ({
    frame: index + 1,
    instances: [{label: '車', note: 'x'.repeat(24)}],
  }));
  const chunks = annotationSaveChunks(entries, 100);
  const flattened = chunks.flat();

  assert.equal(flattened.map(entry => entry.frame).join(','), '1,2,3,4');
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) {
    const changes = chunk.map(({frame, instances}) => ({frame, instances}));
    assert.ok(new TextEncoder().encode(JSON.stringify(changes)).byteLength <= 102);
  }
});

test('does not automatically scan scene warnings on load or after annotation edits', () => {
  assert.match(appSource, /QAU\.load\(\);/);
  assert.doesNotMatch(appSource, /QAU\.load\(\)\.then\(\(\)=>\{if\(manifest\?\.id===opened\)scheduleTimelineWarningScan\(\);\}\)/);
  assert.match(appSource, /if\(annotationMode\)\{\$\('warningScanStatus'\)\.textContent='Bấm Quét QA khi cần';return;\}/);
  assert.match(qaUiSource, /\$\('qaRun'\)\.onclick=runFromButton/);
  assert.match(qaUiSource, /async function runFromButton\(\)/);
});

test('highlights executing annotation and QA action buttons until completion', () => {
  assert.match(editorSource, /button\.classList\.add\('is-running'\)/);
  assert.match(editorSource, /btn\('Thực thi', \(\) => runWithButton\(r,run\)\)/);
  assert.match(qaUiSource, /button\.classList\.add\('is-running'\)/);
  assert.match(styleSource, /button\.is-running,button\.is-running:disabled/);
});

test('reports per-batch save progress and elapsed time instead of cumulative totals', () => {
  assert.match(editorSource, /completedFrames,completedKeys,startedAt/);
  assert.match(editorSource, /completedFrames\+=chunk\.length/);
  assert.match(editorSource, /completedKeys\+=group\.entries\.length/);
  assert.match(appSource, /completedFrames\|\|0/);
  assert.match(appSource, /Date\.now\(\)-saveProgressState\.startedAt/);
});

test('exposes the processor from the tool editor bundle', () => {
  assert.equal(typeof lidar.estimateRotation, 'function');
});

test('wires Auto yaw into Object Tracking immediately before ID', () => {
  const index = fs.readFileSync(path.join(projectRoot, 'static', 'index.html'), 'utf8');
  const server = fs.readFileSync(path.join(projectRoot, 'app', 'server.py'), 'utf8');

  assert.match(editorSource, /\['auto_yaw','Auto yaw'\],\['id','ID'\]/);
  assert.match(editorSource, /if \(k === 'r'.*trackingPanel\.hidden = !trackingPanel\.hidden/s);
  assert.match(editorSource, /const lidar = annotationAutoYawLidarProcessor/);
  assert.match(editorSource, /trackingAutoYawDistance','Phạm vi LiDAR \(m\)','40','number'/);
  assert.match(editorSource, /estimateGround\(positions,maxRange\)/);
  assert.match(editorSource, /sampleCloud\(positions,ground,maxRange\)/);
  assert.match(editorSource, /Đổi 1 phía \(theo Track\)/);
  assert.match(editorSource, /action:'restore_geometries',geometries:plan\.after/);
  assert.match(editorSource, /#workspace > footer/);
  assert.match(styleSource, /#annotationTrackingPanel\{[^}]*overflow:auto/);
  assert.doesNotMatch(editorSource, /autoLwhLidarHeading|auto-lwh-lidar-heading\.js/);
  assert.doesNotMatch(index, /auto-lwh-lidar-heading\.js/);
  assert.doesNotMatch(server, /auto-lwh-lidar-heading\.js/);
});
