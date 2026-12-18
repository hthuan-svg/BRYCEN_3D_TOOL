/* Bounded LRU decoded clouds, foreground-first queue, one speculative lane. */
(function(root){
 'use strict';
 const cancelled=()=>Object.assign(Error('Cancelled'),{name:'AbortError'});
 class PointCache{
  constructor({decode,maxBytes=128*1024*1024,maxEntries=8,background=true}={}){
   this.decode=decode;this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.background=background;this.cache=new Map();this.tasks=new Map();this.queue=[];this.running=0;this.backgroundRunning=0;this.bytes=0;this.epoch=0;this.stats={hits:0,misses:0};
  }
  get(url,{signal,background=false,format='pcd'}={}){
   if(signal?.aborted)return Promise.reject(cancelled());
   let promise,requested=null;
   if(this.cache.has(url)){const value=this.cache.get(url);this.cache.delete(url);this.cache.set(url,value);this.stats.hits++;promise=Promise.resolve(value);}
   else{
    let task=this.tasks.get(url);
    if(task){if(!background)task.background=false;else task.speculative=true;}
    else{
     this.stats.misses++;task={url,format,background,speculative:background,refs:0,done:false,epoch:this.epoch,controller:new AbortController()};task.promise=new Promise((resolve,reject)=>Object.assign(task,{resolve,reject}));this.tasks.set(url,task);this.queue.push(task);
    }
    if(!background){requested=task;task.refs++;}promise=task.promise;this.pump();
   }
   let released=false;const release=()=>{if(released)return;released=true;if(requested){requested.refs--;if(!requested.refs&&!requested.speculative&&!requested.done)this.cancel(requested);}};
   if(!signal)return promise.finally(release);
   return new Promise((resolve,reject)=>{const stop=()=>{release();reject(cancelled());};signal.addEventListener('abort',stop,{once:true});promise.then(resolve,reject).finally(()=>{signal.removeEventListener('abort',stop);release();});});
  }
  cancel(task){
   task.controller.abort();this.queue=this.queue.filter(t=>t!==task);if(this.tasks.get(task.url)===task)this.tasks.delete(task.url);task.reject(cancelled());
  }
  prefetch(urls,formats={}){
   if(!this.background)return;const desired=new Map(urls.filter(Boolean).map(url=>[url,formats[url]||'pcd']));
   for(const task of [...this.tasks.values()]){task.speculative=desired.has(task.url);if(!task.speculative&&!task.refs)this.cancel(task);}
   for(const [url,format] of desired)this.get(url,{background:true,format}).catch(()=>{});
  }
  pump(){
   while(this.running<2){
    let index=this.queue.findIndex(t=>!t.background);
    if(index<0){if(this.backgroundRunning)break;index=this.queue.findIndex(t=>t.background);}
    if(index<0)break;const task=this.queue.splice(index,1)[0],wasBackground=task.background;this.running++;if(wasBackground)this.backgroundRunning++;
    Promise.resolve().then(()=>this.decode(task.url,{signal:task.controller.signal,background:wasBackground,format:task.format})).then(value=>{
     if(task.epoch!==this.epoch||task.controller.signal.aborted)throw cancelled();task.done=true;
     if(value.byteLength<=this.maxBytes){this.cache.set(task.url,value);this.bytes+=value.byteLength;
      while(this.cache.size>this.maxEntries||this.bytes>this.maxBytes){const key=this.cache.keys().next().value;this.bytes-=this.cache.get(key).byteLength;this.cache.delete(key);}}
     task.resolve(value);
    }).catch(task.reject).finally(()=>{if(this.tasks.get(task.url)===task)this.tasks.delete(task.url);this.running--;if(wasBackground)this.backgroundRunning--;this.pump();});
   }
  }
  reset(){
   this.epoch++;this.cache.clear();this.bytes=0;this.queue=[];
   for(const task of this.tasks.values()){task.controller.abort();task.reject(cancelled());}this.tasks.clear();
  }
 }
 function createDecoder(E,F){
  const slots=[null,null];let serial=0,disabled=typeof root.Worker!=='function';
  function workerDecode(url,{signal,background,format='pcd'}){
   return new Promise((resolve,reject)=>{
    const lane=background?1:0;let slot=slots[lane];
    // Foreground can occupy both lanes during rapid navigation.
    const index=slot?.busy?(slots[1-lane]?.busy?-1:1-lane):lane;
    if(index<0){reject(Error('Point decoder busy'));return;}
    if(!slots[index]){try{slots[index]={worker:new root.Worker('/point-worker.js'),busy:false};}catch(error){disabled=true;reject(error);return;}}slot=slots[index];slot.busy=true;const id=++serial;
    const finish=(error,result)=>{signal?.removeEventListener('abort',stop);slot.busy=false;slot.worker.onmessage=null;slot.worker.onerror=null;error?reject(error):resolve(result);};
    const stop=()=>{slot.worker.terminate();slots[index]=null;finish(cancelled());};
    slot.worker.onmessage=({data})=>{if(data.id===id)finish(data.error?Error(data.error):null,data.result);};
    slot.worker.onerror=event=>{disabled=true;slot.worker.terminate();slots[index]=null;finish(Error(event.message||'Point worker unavailable'));};
    signal?.addEventListener('abort',stop,{once:true});slot.worker.postMessage({id,url,format});
   });
  }
  return async(url,options)=>{
   if(options.signal?.aborted)throw cancelled();
   if(!disabled){try{return await workerDecode(url,options);}catch(error){if(error.name==='AbortError'||!disabled)throw error;}}
   if(options.background)throw cancelled();
   const response=await fetch(url,{signal:options.signal});if(!response.ok)throw Error('HTTP '+response.status);return root.PointCodec.decode(await response.arrayBuffer(),E,F,options.format||'pcd');
  };
 }
 root.PointCache=PointCache;root.createPointDecoder=createDecoder;
})(typeof self!=='undefined'?self:window);
