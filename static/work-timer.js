/* [PHASE:P6] Track active scene work, auto-pause idle sessions and persist cumulative time. */
(function(root){
 'use strict';
 function workDay(timestamp,boundary=900){const d=new Date(timestamp);if(d.getHours()*60+d.getMinutes()>=boundary)d.setDate(d.getDate()+1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
 function splitWorkDays(days,start,delta,boundary=900){let cursor=start,end=start+Math.max(0,delta);while(cursor<end){const d=new Date(cursor),next=new Date(d.getFullYear(),d.getMonth(),d.getDate(),Math.floor(boundary/60),boundary%60);if(next.getTime()<=cursor)next.setDate(next.getDate()+1);const until=Math.min(end,next.getTime()),key=workDay(cursor,boundary);days[key]=(days[key]||0)+(until-cursor);cursor=until;}return days;}

 class WorkTimer{
  constructor({save,onUpdate,now=()=>performance.now(),wallNow=()=>Date.now(),idleMs=120000,persistEveryMs=30000,setIntervalFn=(fn,delay)=>root.setInterval(fn,delay),clearIntervalFn=id=>root.clearInterval(id)}){
   this.boundaryMinutes=900;this.save=save;this.onUpdate=onUpdate;this.now=now;this.wallNow=wallNow;this.idleMs=idleMs;this.persistEveryMs=persistEveryMs;this.setIntervalFn=setIntervalFn;this.clearIntervalFn=clearIntervalFn;
   this.state=null;this.interval=null;
  }
  start(sceneId,folder,{initialElapsedMs=0,mode='Annotation',account='',firstDate='',error=''}={}){
   if(this.interval!==null)this.clearIntervalFn(this.interval);
   this.state={sceneId,folder,sessionId:root.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`,
    elapsedMs:0,segmentElapsedMs:0,baseElapsedMs:Math.max(0,Number(initialElapsedMs)||0),mode,account,firstDate,
    startedAt:this.now(),lastActivity:this.now(),lastPersistedSeconds:0,revision:0,retryAt:0,
    running:true,pauseReason:'',error,workDays:{},wallStarted:this.wallNow(),lastWorkDay:workDay(this.wallNow(),this.boundaryMinutes)};
   this.interval=this.setIntervalFn(()=>this.tick(),1000);
   this.render();
  }
  elapsed(){
   if(!this.state)return 0;
   return this.state.baseElapsedMs+this.state.elapsedMs+(this.state.running?Math.max(0,this.now()-this.state.startedAt):0);
  }
  segmentElapsed(){
   if(!this.state)return 0;
   return this.state.segmentElapsedMs+(this.state.running?Math.max(0,this.now()-this.state.startedAt):0);
  }
  activity(){
   const state=this.state;if(state?.running)state.lastActivity=this.now();
  }
  toggle(){
   if(!this.state)return;
   if(this.state.running)this.pause('manual');
   else this.resume();
  }
  resume(){
   const state=this.state;if(!state||state.running)return;
   state.startedAt=this.now();state.wallStarted=this.wallNow();state.lastActivity=state.startedAt;state.running=true;state.pauseReason='';this.render();
  }
  async setMode(mode){
   const state=this.state;if(!state||!['Review','Annotation'].includes(mode)||state.mode===mode)return true;
   if(state.modeChanging)return state.modeChanging;
   state.modeChanging=(async()=>{
    if(state.running){
     const now=this.now(),delta=Math.max(0,now-state.startedAt);
     splitWorkDays(state.workDays,state.wallStarted,delta,this.boundaryMinutes);state.wallStarted=this.wallNow();state.elapsedMs+=delta;state.segmentElapsedMs+=delta;state.startedAt=now;state.lastActivity=now;
    }
    if(!await this.persist(true))return false;
    if(this.state!==state)return false;
    state.mode=mode;state.sessionId=root.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
    state.segmentElapsedMs=0;state.workDays={};state.lastPersistedSeconds=0;state.revision=0;state.retryAt=0;state.error='';
    this.render();return true;
   })();
   try{return await state.modeChanging;}finally{state.modeChanging=null;}
  }
  pause(reason='manual'){
   const state=this.state;if(!state)return Promise.resolve(false);
   if(!state.running&&state.pauseReason==='manual'&&reason!=='manual')return this.persist(true);
   if(state.running){const now=this.now(),endedAt=reason==='idle'?Math.min(now,state.lastActivity+this.idleMs):now,delta=Math.max(0,endedAt-state.startedAt);splitWorkDays(state.workDays,state.wallStarted,delta,this.boundaryMinutes);state.elapsedMs+=delta;state.segmentElapsedMs+=delta;state.running=false;}
   state.pauseReason=reason;this.render();return this.persist(true);
  }
  tick(){
   const state=this.state;if(!state)return;
   if(state.modeChanging)return;
   const now=this.now();
   if(state.running&&now-state.lastActivity>=this.idleMs){this.pause('idle');return;}
   if(workDay(this.wallNow(),this.boundaryMinutes)!==state.lastWorkDay){state.lastWorkDay=workDay(this.wallNow(),this.boundaryMinutes);void this.persist(true);}
   const seconds=Math.floor(this.segmentElapsed()/1000);
   if(seconds>state.lastPersistedSeconds&&now>=state.retryAt&&(state.error||seconds*1000-state.lastPersistedSeconds*1000>=this.persistEveryMs))this.persist(Boolean(state.error));
   this.render();
  }
  async persist(force){
   const state=this.state;if(!state)return false;
   const seconds=Math.floor(this.segmentElapsed()/1000);
   if(seconds<=state.lastPersistedSeconds)return true;
   if(!force&&seconds*1000-state.lastPersistedSeconds*1000<this.persistEveryMs)return true;
   if(state.persisting){
    const saved=await state.persisting;
    return this.state===state?this.persist(force):saved;
   }
   const revision=++state.revision;
   state.persisting=(async()=>{
    try{
     const days={...state.workDays};if(state.running)splitWorkDays(days,state.wallStarted,Math.max(0,this.now()-state.startedAt),this.boundaryMinutes);for(const key of Object.keys(days))days[key]=Math.floor(days[key]);
     await this.save({work_days:days,scene_id:state.sceneId,session_id:state.sessionId,seconds,revision,mode:state.mode,account:state.account});
     if(this.state!==state)return true;
     state.lastPersistedSeconds=Math.max(state.lastPersistedSeconds,seconds);state.error='';state.retryAt=0;this.render();return true;
    }catch(error){
     if(this.state===state){state.error=error.message||String(error);state.retryAt=this.now()+5000;this.render();}
     return false;
    }finally{state.persisting=null;}
   })();
   return state.persisting;
  }
  async stop(){
   const state=this.state;if(!state)return true;
   if(state.running){const delta=Math.max(0,this.now()-state.startedAt);splitWorkDays(state.workDays,state.wallStarted,delta,this.boundaryMinutes);state.elapsedMs+=delta;state.segmentElapsedMs+=delta;state.running=false;}
   state.pauseReason='scene';this.render();
   const saved=await this.persist(true);
   if(!saved)return false;
   if(this.interval!==null)this.clearIntervalFn(this.interval);
   this.interval=null;this.state=null;this.render();return saved;
  }
  pageHide(){
   const state=this.state;if(!state)return;
   if(state.running){const delta=Math.max(0,this.now()-state.startedAt);splitWorkDays(state.workDays,state.wallStarted,delta,this.boundaryMinutes);state.elapsedMs+=delta;state.segmentElapsedMs+=delta;state.running=false;}
   state.pauseReason='hidden';this.render();this.persist(true);
  }
  render(){
   this.onUpdate?.(this.state?{
    sceneId:this.state.sceneId,folder:this.state.folder,mode:this.state.mode,account:this.state.account,firstDate:this.state.firstDate,running:this.state.running,
    pauseReason:this.state.pauseReason,elapsedMs:this.elapsed(),error:this.state.error,
   }:null);
  }
 }
 root.WorkTimer=WorkTimer;root.WorkDaySlices={workDay,splitWorkDays};
})(typeof self!=='undefined'?self:window);
