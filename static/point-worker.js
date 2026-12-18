/* Offline decode lane. Transfer buffers instead of copying a point cloud as JSON. */
self.window=self;
importScripts('/engine.js','/qa-engine.js','/spatial-presence.js','/review-features.js','/point-codec.js');
self.onmessage=async({data})=>{
 try{
  const started=performance.now(),response=await fetch(data.url);if(!response.ok)throw Error('HTTP '+response.status);
  const bytes=await response.arrayBuffer(),read=performance.now(),result=PointCodec.decode(bytes,Engine,ReviewFeatures,data.format||'pcd');
  result.timing={read:read-started,decode:performance.now()-read};
  const buffers=new Set(Object.values(result.attributes).map(a=>a.array.buffer));if(result.originalColors)buffers.add(result.originalColors.buffer);
  self.postMessage({id:data.id,result},[...buffers]);
 }catch(error){self.postMessage({id:data.id,error:error.message||String(error)});}
};
