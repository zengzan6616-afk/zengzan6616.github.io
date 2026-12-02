/* Own image gestures before mobile browsers start selection or native dragging. */
(function(root){
 'use strict';
 function attach(element,handlers){
  const doc=element.ownerDocument;let active=null;
  function sample(touch,event){
   const time=event.timeStamp||performance.now(),dt=Math.max(8,Math.min(80,time-active.time));
   if(event.type==='touchmove'){
    active.vx=active.vx*.35+(touch.clientX-active.x)/dt*.65;
    active.vy=active.vy*.35+(touch.clientY-active.y)/dt*.65;
    active.x=touch.clientX;active.y=touch.clientY;active.time=time;
   }
   return {target:active.target,isPrimary:true,button:0,pointerType:'touch',pointerId:active.id,clientX:touch.clientX,clientY:touch.clientY,
    velocityX:time-active.time>90?0:active.vx,velocityY:time-active.time>90?0:active.vy,
    preventDefault:()=>event.preventDefault(),cancelable:event.cancelable};
  }
  function cancel(){if(!active)return;active=null;handlers.cancel()}
  element.addEventListener('touchstart',event=>{
   if(event.touches.length!==1){cancel();return}
   if(!handlers.accepts(event.target))return;
   cancel();const touch=event.touches[0];active={id:touch.identifier,target:event.target,x:touch.clientX,y:touch.clientY,time:event.timeStamp||performance.now(),vx:0,vy:0};
   event.preventDefault();handlers.start(sample(touch,event));
  },{passive:false});
  doc.addEventListener('touchmove',event=>{
   if(!active)return;
   if(event.touches.length!==1){cancel();return}
   const touch=[...event.touches].find(value=>value.identifier===active.id);if(!touch)return;
   event.preventDefault();handlers.move(sample(touch,event));
  },{passive:false});
  doc.addEventListener('touchend',event=>{
   if(!active)return;
   const touch=[...event.changedTouches].find(value=>value.identifier===active.id);if(!touch)return;
   event.preventDefault();const pointer=sample(touch,event);active=null;handlers.end(pointer);
  },{passive:false});
  doc.addEventListener('touchcancel',cancel,{passive:true});
  element.addEventListener('selectstart',event=>{if(handlers.accepts(event.target))event.preventDefault()});
  element.addEventListener('contextmenu',event=>{if(handlers.accepts(event.target))event.preventDefault()});
  return {cancel};
 }
 root.PortfolioTouch=Object.freeze({attach});
})(globalThis);
