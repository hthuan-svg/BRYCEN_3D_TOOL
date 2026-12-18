/* Local-only background point checks; shares the viewer's decoder and bbox math. */
self.window=self;
importScripts('/engine.js','/qa-engine.js','/spatial-presence.js','/review-features.js','/point-codec.js');
self.onmessage=async event=>{
 const entry=event.data;
 try{const response=await fetch(entry.pcd_url);if(!response.ok)throw Error('Point cloud HTTP '+response.status);const bytes=await response.arrayBuffer();const spatial=ReviewFeatures.scanPCDSpatial(bytes,entry.objects,Engine,true,entry.point_format||'pcd'),has=Object.fromEntries(Object.entries(spatial).map(([id,value])=>[id,value.has]));self.postMessage({frame:entry.frame,has,spatial});}
 catch(error){self.postMessage({frame:entry.frame,error:String(error.message||error)});}
};
