/* A modal top-layer shade keeps only the real timer/resume button interactive. */
(function(root){
 'use strict';
 function create({timer,toggle,onPause}){
  const screen=document.createElement('dialog');screen.id='workPauseScreen';screen.setAttribute('aria-label','Pause');
  const anchor=document.createComment('work timer home');timer.parentNode.insertBefore(anchor,timer);document.body.append(screen);
  let paused=false;
  const block=event=>{
   if(!paused)return;
   const resume=event.target===toggle||toggle.contains(event.target);
   if(resume&&event.type==='click'&&event.detail===0){event.preventDefault();event.stopImmediatePropagation();return;}
   if(resume&&['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchend'].includes(event.type))return;
   event.preventDefault();event.stopImmediatePropagation();
  };
  for(const name of ['keydown','keyup','pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','click','dblclick','wheel','touchstart','touchmove','touchend','contextmenu','dragstart','drop'])root.addEventListener(name,block,{capture:true,passive:false});
  screen.addEventListener('cancel',event=>event.preventDefault());
  return {update(state){
   const next=Boolean(state&&!state.running&&['manual','idle','hidden'].includes(state.pauseReason));if(next===paused&&(!paused||screen.open))return;
   const entered=next&&!paused;paused=next;
   if(paused){if(entered)onPause();screen.append(timer);if(document.visibilityState==='hidden')return;try{screen.showModal();toggle.focus();}catch(error){/* pagehide must still persist the timer */}}
   else {screen.close();anchor.parentNode.insertBefore(timer,anchor.nextSibling);}
  },get paused(){return paused;}};
 }
 root.WorkPauseScreen={create};
})(window);
