/* Target-following visual adapter. No damage, armor or combat state is changed.
 * Inputs are live target snapshots in one consistent coordinate space.
 * Seekable review scenes supply a pure readTargets(elapsedSeconds) callback.
 */
(function(root){
  'use strict';
  function create({speed=260,initialTargetId=null}={}){
    let time=0,position=null,targetId=null,initialized=false,transitions=[];
    let latest=[];
    const valid=u=>u&&u.id!=null&&Number.isFinite(u.x)&&Number.isFinite(u.y)
      &&u.alive!==false&&u.targetable!==false&&(u.hp==null||u.hp>0);
    function reset(){time=0;position=null;targetId=null;initialized=false;transitions=[];latest=[];}
    function advance(dt,units,now){
      latest=(Array.isArray(units)?units:[]).filter(valid);
      let target=latest.find(u=>u.id===targetId);
      if(!target){
        target=position?latest.reduce((best,u)=>!best||Math.hypot(u.x-position.x,u.y-position.y)<Math.hypot(best.x-position.x,best.y-position.y)?u:best,null)
          :latest.find(u=>u.id===initialTargetId)||latest[0];
        const nextId=target?.id??null;
        if(nextId!==targetId){transitions.push({time:now,from:targetId,to:nextId});targetId=nextId;}
      }
      if(target){
        if(!position)position={x:target.x,y:target.y};
        else{
          const dx=target.x-position.x,dy=target.y-position.y,d=Math.hypot(dx,dy);
          const step=Math.min(d,Math.max(0,dt)*Math.max(0,speed));
          if(d>0){position.x+=dx/d*step;position.y+=dy/d*step;}
        }
      }
      time=now;initialized=true;
    }
    function sample(elapsed,readTargets){
      const end=Math.max(0,Number.isFinite(elapsed)?elapsed:0);
      if(end<time-1e-8)reset();
      if(!initialized)advance(0,readTargets(0),0);
      // Small substeps keep following stable during seek and dropped frames.
      while(time<end-1e-8){const next=Math.min(end,time+1/120);advance(next-time,readTargets(next),next);}
      // Same-time updates handle a target dying while the review is paused.
      advance(0,readTargets(end),end);
      return {elapsed:time,position:position?{...position}:null,targetId,
        hasTarget:targetId!==null,targets:latest.map(u=>({...u})),transitions:transitions.map(v=>({...v}))};
    }
    return {sample,reset};
  }
  const api=Object.freeze({create});
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.S1WindFollow=api;
})(typeof window!=='undefined'?window:null);
