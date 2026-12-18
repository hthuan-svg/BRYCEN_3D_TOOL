'use strict';
self.window=self;
importScripts('/engine.js','/qa-engine.js','/spatial-presence.js','/review-features.js','/point-codec.js','/qa-bridge.js','/qa-spatial.js');
self.onmessage=async event=>{
 try{const source=event.data,progress=(phase,percent)=>self.postMessage({phase,percent}),report=await QABridge.scan(source,QAEngine,(phase,percent)=>progress(phase,Math.round(percent*.55)));
  const spatial=await QASpatial.scan(source,ReviewFeatures,Engine,QABridge,url=>fetch(url),progress);report.warnings.push(...spatial.warnings);report.warnings.sort((a,b)=>a.frame-b.frame||a.rule.localeCompare(b.rule)||a.objects[0].label.localeCompare(b.objects[0].label,undefined,{numeric:true}));report.spatial_version=3;report.spatial_diagnostics=spatial.diagnostics;self.postMessage({report});
 }catch(error){self.postMessage({error:String(error.message||error)});}
};
