/* Paper atlas compositing for the S1 review stage. All time reads are seekable. */
(() => {
  'use strict';

  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => 1 - (1-clamp(n)) ** 3;
  const lerp = (a,b,t) => a+(b-a)*t;
  const mix = (a,b,t) => ({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
  const span = (time,start,end,fadeIn,fadeOut) => clamp((time-start)/fadeIn)*clamp((end-time)/fadeOut);
  const reviveTiming = {riseStart:.41, standing:.64, health:.62, wardStart:.68, wardFill:.11};

  window.S1PaperFX = {reviveTiming, draw({family,g,p,seconds,w,h,art,ctx,back,sprite,number,contactTimes,summonedUnit,unitPaperSilhouette}) {
    const {source:s,target:t,targets,unit:u,params} = g;
    const time = p*seconds;
    const hits = contactTimes(family,params,seconds);
    const shownSide = t.x<s.x?-1:1;
    const center = {x:t.x,y:t.y+u*.47};
    const sourceChest = {x:s.x,y:s.y-u*.28};
    const head = {x:s.x,y:s.y-u*.66};
    const enemyHead = {x:t.x,y:t.y-u*.40};
    const reference = params.referenceLook;
    const groundContact = reference?'earth-contact':'soil-chips';
    const tableContact = reference?'table-contact':'land-dust';
    const wind = reference?'wind-cut':'wind-paper';
    const effectContact = reference?'paper-contact':'light-flecks';
    const archerLightning = family==='lightning-chain'||(family==='lightning'&&params.firesArrow);

    function ink(key, pt, size, alpha=1, angle=0, layer=ctx, mirror=false) {
      if (art[key] && alpha>0) sprite(layer,art[key],pt.x,pt.y,u*size,{alpha,angle,mirror});
    }

    function flash(key,pt,at,size=1,life=.24) {
      const age=time-at;
      if (age<0 || age>=life) return;
      ink(key,pt,size*(.72+.28*ease(age/.11)),1-age/life);
    }

    function travel(key,from,to,start,end,width,lift=0) {
      if(time<start||time>=end)return;
      const q=clamp((time-start)/(end-start)), a=mix(from,to,q);
      a.y-=Math.sin(q*Math.PI)*u*lift;
      ink(key,a,width,span(time,start,end,.045,.055),Math.atan2(to.y-from.y,to.x-from.x));
    }

    function connect(key,from,to,at,life=.21,alpha=1,extension=Math.min(life*.40,.075)) {
      const age=time-at;
      if(age<0||age>=life)return;
      const q=ease(age/extension), end=mix(from,to,Math.max(.08,q));
      ink(key,mix(from,end,.5),Math.hypot(from.x-end.x,from.y-end.y)/u*1.04,alpha*clamp((life-age)/.09),Math.atan2(to.y-from.y,to.x-from.x));
    }

    function lightningStrike(key,from,to,at,strength) {
      const age=time-at, asset=art[key];
      const life=archerLightning?.152:.092;
      const fade=archerLightning?.096:.065;
      flash(effectContact,to,at,.49*strength,.135);
      if(age<-.027||age>=life||!asset)return;
      const angle=Math.atan2(to.y-from.y,to.x-from.x);
      const pt=mix(from,to,.50), length=Math.hypot(to.x-from.x,to.y-from.y);
      if(!length)return;
      const [, , assetWidth, assetHeight]=asset.rect;
      const fork=key==='fork-electro';
      const maxThickness=archerLightning?(fork?.60:.63):(fork?.33:.38);
      const thickness=Math.min(length*(archerLightning?.49:.30),u*maxThickness);
      const alpha=strength*clamp((age+.027)/.021)*clamp((life-age)/fade);
      sprite(ctx,asset,pt.x,pt.y,length,{alpha,angle,heightScale:thickness*assetWidth/(length*assetHeight)});
    }

    function lightning(pt,at,strength=1) {
      if(reference||archerLightning){
        const reach=archerLightning?2.23:1.36;
        const ceiling=h*(archerLightning?.075:.13);
        const origin={x:pt.x-u*.20,y:Math.max(ceiling,pt.y-u*reach)};
        lightningStrike('bolt-electro',origin,pt,at,strength);
        return;
      }
      const origin={x:pt.x-u*.29,y:Math.max(h*.14,pt.y-u*2.0)};
      connect('bolt-electro',origin,pt,at-.07,.16,strength);
      flash('light-flecks',pt,at,.83*strength,.21);
    }

    function stamp(key,pt,start=.24,end=seconds,size=.57) {
      const age=time-start;
      if(age<0) return;
      const q=ease(age/.12);
      ink(key,{x:pt.x,y:pt.y-u*.10*q},size*(.78+.22*q),span(time,start,end,.075,.23));
      if(reference && ['armor-up','guard-down','resistance-charm','armor-split','slow-chevron','stun-stars','ward-white','ward-magic','summon-up'].includes(key)){
        flash('status-corner',{x:pt.x+u*.20,y:pt.y-u*.09},start,.32,.135);
      }
    }

    function piece(image,pt,width,alpha=1,angle=0,flat=1) {
      if(!image||alpha<=0)return;
      const height=width*image.height/image.width*flat;
      ctx.save();
      ctx.globalAlpha*=alpha;
      ctx.translate(pt.x,pt.y);
      ctx.rotate(angle);
      ctx.drawImage(image,-width/2,-height/2,width,height);
      ctx.restore();
    }

    function returnSoul() {
      const {unitImage:image, unitWidth:width, unitHeight:height, reviveTiming:timing} = params;
      const {riseStart,standing,wardStart,wardFill} = timing;
      const ground = {x:t.x,y:t.y+height*.45};
      const rising = clamp((p-riseStart)/(standing-riseStart));
      const lift = rising*rising*(3-2*rising);
      const fall = -shownSide*1.28*(1-lift);
      const bodyY = lerp(ground.y-height*.23,t.y,lift);
      const returnAt = riseStart-.025;
      const spiritTint = 'grayscale(1) sepia(1) hue-rotate(128deg) saturate(2.6) brightness(1.62)';

      // The print and its shadow share the same ground position through the entire rise.
      back.save();
      back.fillStyle = 'rgba(32,22,22,.34)';
      back.beginPath();
      back.ellipse(ground.x,ground.y,width*lerp(.51,.43,lift),u*.075,0,0,Math.PI*2);
      back.fill();
      back.restore();
      const dust = ease((p-.035)/.35);
      back.save();
      back.filter = 'brightness(.62) saturate(.66)';
      ink('revive-dust',{x:t.x,y:ground.y-u*.20},lerp(1.56,2.28,dust),
        span(p,.035,standing+.045,.12,.245),0,back);
      back.restore();
      ink('revive-ground',{x:t.x,y:ground.y-u*.09},lerp(1.0,1.87,ease((p-returnAt)/.20)),
        span(p,returnAt-.035,standing+.11,.055,.17),0,back);

      const ward = ease((p-wardStart)/wardFill);
      ink('ward-magic',{x:t.x,y:t.y-u*.19},1.54,
        ward*(.50+.43*span(p,wardStart,wardStart+.22,.08,.10)),0,back);

      ctx.save();
      ctx.translate(t.x,bodyY);
      ctx.scale(1,lerp(.55,1,lift));
      ctx.rotate(fall);
      if(lift<1){
        ctx.save();
        ctx.globalAlpha *= lerp(.78,1,lift);
        ctx.filter = `grayscale(${1-lift}) brightness(${lerp(.76,1,lift)})`;
        ctx.drawImage(image,-width*.5,-height*.55,width,height);
        ctx.restore();
      }
      unitPaperSilhouette({x:0,y:0},u,params,ease((p-riseStart)/.18));
      const bodyPulse = span(p,.47,.71,.07,.12);
      if(bodyPulse){
        ctx.filter = spiritTint;
        ctx.globalAlpha *= .82*bodyPulse;
        ctx.drawImage(image,-width*.5,-height*.55,width,height);
      }
      ctx.restore();

      // An identifiable spirit pauses above its own body, then streams down into it.
      const descend = ease((p-.22)/(returnAt-.22));
      const soul = {x:t.x+shownSide*u*.15*Math.sin(descend*Math.PI),y:lerp(t.y-height*.66,bodyY,descend)};
      const soulAlpha = span(p,.09,riseStart,.13,.065);
      if(soulAlpha){
        ctx.save();
        ctx.filter = spiritTint;
        const spiritWidth = width*lerp(.76,.40,descend);
        piece(image,soul,spiritWidth,.80*soulAlpha,0,lerp(1,.63,descend));
        ctx.restore();
        ink('revive-soul',{x:soul.x+shownSide*u*.42,y:soul.y+u*.21},lerp(.64,.41,descend),
          .94*soulAlpha,-shownSide*.14,ctx,shownSide<0);
      }
      const wake = ease((p-returnAt)/.24);
      ink('revive-soul',{x:t.x+shownSide*u*.28,y:ground.y-u*lerp(.24,1.24,wake)},lerp(.92,.40,wake),
        .96*span(p,returnAt,standing+.08,.038,.15),shownSide*.24,ctx,shownSide>0);
    }

    const fort = (image,pt,alpha=1,scale=1) => {
      ink('soil-tile',pt,1.68,alpha,0,back);
      piece(image,{x:pt.x,y:pt.y-u*.33*scale},u*1.32*scale,alpha);
    };

    function terrain(size,alpha=1) {
      const key={farmland:'wheat-tile',granary:'cache-tile',soil:'soil-tile'}[params.resourceType]||'soil-tile';
      if(key!=='soil-tile')ink('soil-tile',center,1.74,1,0,back);
      ink(key,{x:center.x,y:center.y-(key==='soil-tile'?0:u*.25)},size,alpha,0,back);
    }

    function galeCut({key,y,width,period,offset,strength},alpha) {
      const phase=(time/period+offset)%1;
      const x=t.x+shownSide*(phase-.5)*u*3.45;
      const opacity=clamp(phase/.15)*clamp((1-phase)/.22);
      sprite(back,art[key],x,y,u*width,{
        alpha:alpha*strength*opacity,mirror:shownSide<0,heightScale:.75
      });
    }

    function lowGale() {
      const life=params.castDuration||seconds;
      const alpha=span(time,0,life+.07,.13,.27);
      if(!alpha)return;
      const following=typeof params.followTargets==='function';
      const far=following?t.y-u*.45:Math.min(...targets.map(dst=>dst.y));
      const near=following?t.y+u*.45:Math.max(...targets.map(dst=>dst.y));
      const lanes=[
        {key:'gust-streak',y:far+u*.10,width:3.38,period:.72,offset:.38,strength:.93},
        {key:'gust-sweep',y:lerp(far,near,.56)+u*.15,width:3.52,period:.72,offset:.16,strength:1},
        {key:'gust-streak',y:near+u*.25,width:2.89,period:.72,offset:.68,strength:.89},
      ];
      lanes.forEach(lane=>galeCut(lane,alpha));
      hits.forEach(hit=>{
        const age=time-hit*seconds;
        if(age<0||age>=.26)return;
        const push=ease(age/.26);
        targets.forEach(dst=>{
          sprite(back,art['gust-dust'],dst.x+shownSide*u*(.16+.42*push),dst.y+u*.14,u*(1.10+push*.47),{
            alpha:1-clamp((age-.06)/.20),mirror:shownSide<0
          });
        });
      });
    }

    function windAndThunder() {
      const life=params.stormWind?.castDuration||seconds;
      const alpha=span(time,0,life+.06,.16,.29);
      if(!alpha)return;
      const scale=.52+.48*ease(time/.56), axis={x:t.x,y:t.y+u*.10};
      const strikeLead=.042;
      const strikeAge=hits.map(hit=>time-hit*seconds).find(age=>age>=-strikeLead&&age<.26);
      const height=Math.min(axis.y-h*.145,u*2.59);
      const funnel=window.S1StormRotor?.frame(art['storm-funnel'],time,true)||art['storm-funnel'];
      const width=height*funnel.rect[2]/funnel.rect[3];
      sprite(back,funnel,axis.x,axis.y,width*scale,{alpha,anchorY:1});
      if(strikeAge===undefined)return;
      if(strikeAge<.158){
        const bolt=art['storm-fork'];
        const [,,sw,sh]=bolt.rect;
        const foot=axis.y-height*.16;
        const top=Math.max(h*.07,axis.y-height-u*.46);
        const boltHeight=foot-top;
        const boltWidth=boltHeight*sw/sh;
        const boltX=axis.x-u*.11;
        const descent=clamp(1+strikeAge/strikeLead);
        const brightness=clamp(descent*1.8)*clamp((.158-strikeAge)/.097);
        const trailFade=clamp((.11-strikeAge)/.11);
        const smear=trailFade*boltHeight*.12;

        back.save();
        if(descent<1){
          back.beginPath();
          back.rect(boltX-boltWidth,top,boltWidth*2,boltHeight*descent);
          back.clip();
        }
        if(trailFade>0){
          for(let sample=8;sample>=1;sample--){
            const weight=sample/8, travel=smear*weight;
            sprite(back,bolt,boltX+travel*.34,foot-travel,boltWidth,{
              alpha:brightness*trailFade*.20*(1.125-weight)**2,anchorX:.362,anchorY:.996,
            });
          }
        }
        sprite(back,bolt,boltX,foot,boltWidth,{alpha:brightness,anchorX:.362,anchorY:.996});
        back.restore();
      }
      if(strikeAge>=0){
        sprite(back,art['storm-impact'],axis.x,axis.y+u*.24,u*(1.19+ease(strikeAge/.26)*.19),{
          alpha:1-clamp((strikeAge-.044)/.216),anchorY:.91
        });
      }
    }

    function windSweep(combined) {
      const life=params.castDuration||seconds;
      const alpha=span(time,0,life,.22,.28);
      const footY=t.y+u*.30;
      const gather=ease(time/.60);
      const radius=combined?lerp(.59,.24,gather):.70;
      const speed=combined?7.3:4.8;
      const heights=combined?[.08,.68,1.29]:[0,.31];
      heights.forEach((height,i)=>{
        const turn=time*speed+i*2.3;
        const front=Math.sin(turn)>0;
        const width=combined?lerp(2.88,1.54+height*.70,gather):2.92-i*.25;
        const x=t.x+Math.cos(turn)*u*radius;
        const y=footY-u*height+Math.sin(turn)*u*(combined?.19:.26);
        const surface=front?ctx:back;
        const edge=Math.max(.12,Math.abs(Math.sin(turn)));
        const sweepWidth=Math.min(u*width*(.75+.25*edge),Math.min(x,w-x)*1.96);
        sprite(surface,art['sweep-cut'],x,y,sweepWidth,{
          alpha:alpha*(front?.98:.74), angle:Math.cos(turn)*(combined?.22:.13),
          heightScale:combined?.60:.44, mirror:!front
        });
      });
    }

    function areaStrike(dst,at,combined) {
      const age=time-at;
      if(age<-.095||age>=.34)return;
      const landing={x:dst.x,y:dst.y+u*(combined?.28:.17)};
      const bolt=art['tall-strike'];
      const length=Math.min(landing.y-8,u*(combined?2.80:2.42));
      if(age<0){
        ink('strike-splash',{x:landing.x,y:landing.y-length+u*.13},.38,span(time,at-.095,at,.04,.02));
      }else if(age<.145&&length>0){
        const [, , width,height]=bolt.rect;
        const size=u*(combined?1.10:.97);
        sprite(ctx,bolt,landing.x,landing.y,size,{
          alpha:1-clamp((age-.048)/.097), anchorX:.424, anchorY:1,
          heightScale:length*width/(size*height)
        });
      }
      if(age>=0){
        const phase=ease(age/.24);
        sprite(ctx,art['strike-splash'],landing.x,landing.y+u*.17,u*((combined?1.35:1.06)+phase*.34),{
          alpha:1-clamp((age-.055)/.285), heightScale:.59, anchorY:.80
        });
      }
    }

    function quakePulse(at,index) {
      const age=time-at;
      if(age<0||age>.68)return;
      const ripple=(offset,size,strength)=>{
        if(age<offset)return;
        const q=clamp((age-offset)/.56);
        sprite(back,art['seismic-ring'],center.x,center.y,u*lerp(.78,size,ease(q)),{
          alpha:strength*clamp((1-q)*2.65),heightScale:.62,mirror:index%2===1
        });
      };
      ripple(0,3.58,1);
      ripple(.10,2.69,.76);
      const lift=Math.sin(clamp(age/.52)*Math.PI);
      ink('fault-chips',{x:center.x,y:center.y-lift*u*.48},1.06+age*1.20,
        clamp(age/.05)*clamp((.54-age)/.23),index%2===0?.13:-.13);
    }

    function openFault(at) {
      const start={x:s.x,y:s.y+u*.43};
      const end={x:Math.max(u*.35,Math.min(w-u*.35,center.x+(center.x-s.x)*.13)),
        y:Math.max(u*.35,Math.min(h-u*.35,center.y+(center.y-s.y)*.13))};
      const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
      if(length<1)return;
      const onset=at-.37;
      const q=ease((time-onset)/.46);
      const alpha=span(time,onset,seconds,.085,.30);
      if(alpha<=0)return;
      const angle=Math.atan2(dy,dx);
      back.save();
      back.translate(start.x,start.y);
      back.rotate(angle);
      back.beginPath();
      back.rect(-1,-u,length*q+2,2*u);
      back.clip();
      const gap=art['open-fault'];
      const [, , width,height]=gap.rect;
      sprite(back,gap,length*.50,0,length,{alpha,heightScale:u*.80*width/(length*height)});
      back.restore();
      const tip=mix(start,end,q);
      const advance=span(time,onset,at+.17,.09,.23);
      ink('fault-chips',{x:tip.x,y:tip.y-u*.21},.66,advance,angle*.28,ctx,dx<0);
      [0.23,0.52,0.81].forEach((mark,i)=>{
        const chipAt=onset+.46*(1-(1-mark)**(1/3));
        const age=time-chipAt;
        if(age<0||age>.32)return;
        const pt=mix(start,end,mark);
        ink('fault-chips',{x:pt.x,y:pt.y-u*(.15+Math.sin(age/.32*Math.PI)*.29)},
          .44+age*.43,1-age/.32,(i-1)*.32,ctx,i%2===1);
      });
    }

    function advancingFissure() {
      const {start,end}=params.fissureSweep;
      const phase=clamp((p-start)/(end-start));
      const alpha=span(time,start*seconds,seconds,.070,.27);
      const length=Math.hypot(t.x-s.x,t.y-s.y);
      if(phase<=0||alpha<=0||length<1)return;
      const angle=Math.atan2(t.y-s.y,t.x-s.x), width=params.fissureStripWidth;
      const gap=art['fissure-rift'], [,,sw,sh]=gap.rect;
      back.save();
      back.translate(s.x,s.y);
      back.rotate(angle);
      back.beginPath();
      back.rect(0,-width*.55,length*phase,width*1.10);
      back.clip();
      sprite(back,gap,length/2,0,length,{alpha,heightScale:width*sw/(length*sh)});
      back.restore();
      const tip=mix(s,t,phase);
      const tipAlpha=alpha*clamp((end*seconds+.13-time)/.13);
      sprite(ctx,art['fissure-tip'],tip.x,tip.y,width*1.27,{alpha:tipAlpha,angle,anchorX:.63,heightScale:.77});
      hits.forEach((hit,i)=>{
        const age=time-hit*seconds;
        if(age<0||age>.28)return;
        const dst=targets[i];
        ink('fissure-chips',{x:dst.x,y:dst.y-u*(.11+ease(age/.19)*.35)},.66+age*.94,1-age/.28,0,ctx,i%2===1);
        flash('fissure-contact',{x:dst.x,y:dst.y-u*.12},hit*seconds,.31,.15);
      });
    }

    switch(family) {
      case 'lightning':
      case 'lightning-chain': {
        if(params.firesArrow)travel('arrow',sourceChest,t,.28*seconds,.425*seconds,.86);
        hits.forEach((hit,n)=>{
          const dst=family==='lightning'?t:targets[n];
          if(n===0)lightning(dst,hit*seconds);
          else lightningStrike('fork-electro',targets[n-1],dst,hit*seconds,.95);
        });
        break;
      }
      case 'magic-projectile':
        travel('spell-dart',g.releaseTip||sourceChest,t,(g.staff?.release??.17)*seconds,hits[0]*seconds,.87*(params.combatHit?.scale??1),.20);
        if(!params.combatHit)flash(effectContact,t,hits[0]*seconds,reference?.54:.75,reference?.145:.24);
        break;
      case 'thunderstorm':
      case 'tornado':
      case 'storm-vortex': {
        if(family==='tornado'&&art['gust-sweep']){
          lowGale();
          break;
        }
        if(family==='storm-vortex'&&art['storm-funnel']&&art['storm-fork']&&art['storm-impact']){
          windAndThunder();
          break;
        }
        if(reference&&art['sweep-cut']){
          const windOnly=family==='tornado', combined=family==='storm-vortex';
          if(windOnly||combined)windSweep(combined);
          hits.forEach((hit,i)=>{
            const at=hit*seconds;
            if(windOnly){
              const dst={x:t.x+Math.sin(i*2.4)*u*.43,y:t.y+u*.38};
              flash('sweep-cut',dst,at,1.09,.23);
              return;
            }
            const dst=combined?t:targets[i%targets.length];
            areaStrike(dst,at,combined);
            if(!combined)stamp('stun-stars',{x:dst.x,y:dst.y-u*.55},at,at+(params.stun||.26),.61);
          });
          if(windOnly||combined){
            const life=params.castDuration||seconds;
            stamp('armor-split',{x:t.x+u*.48,y:t.y-u*.72},Math.min(1,life*.35),life,.47);
          }
          break;
        }
        const windy=family!=='thunderstorm';
        const life=params.castDuration||seconds, a=span(time,0,life,.24,.20);
        if(windy) {
          for(let i=0;i<3;i++){
            const turn=time*3.5+i*Math.PI*2/3;
            const x=center.x+Math.cos(turn)*u*.46, y=center.y-u*(i*.38+.15)+Math.sin(turn)*u*.14;
            ink(wind,{x,y},1.75+i*.17,a*(i===0?.64:.82),Math.sin(turn)*.14,i===0?ctx:back,i===1);
          }
        }else{
          ink('storm-wisp',{x:t.x,y:Math.max(h*.19,t.y-u*1.9)},2.65,a*.81,0,back);
        }
        hits.forEach((hit,i)=>{
          const at=hit*seconds, dst=windy?{x:t.x,y:t.y+u*.08}:targets[i%targets.length];
          if(family==='tornado')flash(wind,dst,at,reference?.96:1.16,.20);
          else lightning(dst,at);
          if(family==='thunderstorm')stamp('stun-stars',{x:dst.x,y:dst.y-u*.70},at,at+(params.stun||.26),.61);
        });
        if(windy)stamp('armor-split',{x:t.x+u*.48,y:t.y-u*.72},Math.min(1,life*.35),life,.47);
        break;
      }
      case 'armor':
        stamp('armor-up',{x:s.x+shownSide*u*.78,y:head.y-u*.12},.20);
        break;
      case 'physical-reduction':
        stamp('guard-down',{x:s.x+shownSide*u*.78,y:head.y-u*.12},.20);
        break;
      case 'magic-resistance':
        stamp('resistance-charm',{x:s.x+shownSide*u*.78,y:head.y-u*.12},.20);
        break;
      case 'armor-break': {
        const at=Math.min(params.firstTickDelay||.42,seconds-.25);
        ink(wind,t,reference?1.04:1.48,span(time,.1,at+.14,.16,.18),-.11,back);
        stamp('armor-split',{x:t.x-shownSide*u*.52,y:enemyHead.y-u*.27},at,seconds,.56);
        break;
      }
      case 'slow':
        stamp('slow-chevron',{x:t.x-shownSide*u*.52,y:enemyHead.y-u*.27},.19,seconds,.57);
        break;
      case 'stun': {
        const at=hits[0]*seconds;
        lightning(t,at);
        stamp('stun-stars',{x:t.x,y:enemyHead.y-u*.38},at,at+(params.stun||.26),.70);
        break;
      }
      case 'lightning-shield':
      case 'physical-shield': {
        const physical=family==='physical-shield';
        const key=physical?'ward-white':'ward-magic';
        const alpha=span(time,.12,seconds,.12,.22);
        const pts=params.wardAlly?targets:[s];
        pts.forEach(pt=>{
          if(params.referenceLook){
            const brace=span(time,.12,.42,.07,.14);
            ink(key,{x:pt.x,y:pt.y-u*.17},1.12,brace*.78,0,back);
            stamp(key,{x:pt.x+shownSide*u*.38,y:pt.y-u*.56},.19,seconds,.42);
            return;
          }
          ink(key,{x:pt.x,y:pt.y-u*.20},1.44,alpha*.68,0,back);
          stamp(key,{x:pt.x-shownSide*u*.60,y:pt.y-u*.70},.19,seconds,.54);
        });
        break;
      }
      case 'reflect': {
        const pt={x:s.x+shownSide*u*.38,y:s.y-u*.17};
        ink('ward-magic',sourceChest,1.55,span(time,0,seconds,.14,.35)*.70,0,back);
        travel('crescent',t,pt,.17*seconds,.39*seconds,.76);
        flash(reference?effectContact:'flecks',pt,.39*seconds,params.combatHit?.96:.67,.17);
        if(params.combatHit){
          const reboundStart=.46*seconds, extension=hits[0]*seconds-reboundStart;
          connect('rebound',pt,t,reboundStart,extension+.11,1,extension);
        }else{
          connect('rebound',pt,t,.46*seconds,.21);
          flash(effectContact,t,hits[0]*seconds,.72,.19);
        }
        break;
      }
      case 'quake': {
        if(reference&&art['seismic-ring']){
          const first=hits[0]*seconds;
          quakePulse(Math.max(.12,first-.36),0);
          for(let at=first,i=1;at<seconds-.27;at+=1,i++)quakePulse(at,i);
          stamp('slow-chevron',{x:t.x-shownSide*u*.54,y:enemyHead.y-u*.23},first,seconds,.54);
          break;
        }
        const a=span(time,.12,seconds,.14,.27);
        ink('earth-branch',center,2.56,a*.94,-.11,back);
        ink(groundContact,{x:t.x,y:center.y+Math.sin(time*21)*u*.055},2.55,a*(.45+Math.abs(Math.sin(time*9))*.4)*(reference?span(time,.15,.78,.10,.24):1),0,back);
        stamp('slow-chevron',{x:t.x-shownSide*u*.54,y:enemyHead.y-u*.23},.29,seconds,.54);
        break;
      }
      case 'fissure': {
        if(params.fissureSweep&&art['fissure-rift']){
          advancingFissure();
          break;
        }
        if(reference&&art['open-fault']){
          openFault(hits[0]*seconds);
          break;
        }
        const a={x:s.x+shownSide*u*.13,y:s.y+u*.46};
        const angle=Math.atan2(center.y-a.y,center.x-a.x);
        const amount=ease((p-.11)/.36);
        const end=mix(a,center,amount);
        ink('earth-split',mix(a,end,.5),Math.hypot(end.x-a.x,end.y-a.y)/u,span(time,.12,seconds,.19,.32),angle,back);
        flash(groundContact,center,hits[0]*seconds,1.45,reference?.23:.35);
        break;
      }
      case 'summon': {
        const count=Math.max(1,Math.min(3,Number(params.count)||1));
        const gap=params.summonGap||u*.89;
        const cx=Math.max(gap*count/2+4,Math.min(w-gap*count/2-4,t.x));
        const ground=Math.min(h*.84,t.y+u*.62);
        for(let i=0;i<count;i++){
          const x=cx+(i-(count-1)/2)*gap, pt={x,y:ground-u*.06};
          const start=(g.staff?.release??.19)+i*.08, local=p-start+(g.staff?0:.11);
          if(String(params.summonType).startsWith('skeleton')) {
            ink('fallen-paper',pt,1.03,span(p,0,start+.16,.08,.14),0,back);
          }
          if(reference){
            ink('pop-folds',{x,y:pt.y-u*.11},.73,span(p,start-.08,start+.21,.06,.10),0,back);
          } else ink('summon-ring',pt,1.37,span(p,start-.09,start+.44,.09,.24),0,back);
          summonedUnit(x,ground,u,params.summonType,params.summonImage,params,Math.min(.88,local));
        }
        break;
      }
      case 'summon-buff':
        stamp('summon-up',{x:t.x-shownSide*u*.55,y:enemyHead.y-u*.20},.24,seconds,.63);
        break;
      case 'revive': {
        if(params.reviveTiming&&art['revive-soul']&&params.unitImage){
          returnSoul();
          break;
        }
        ink('fallen-paper',center,1.28,span(p,0,.36,.055,.13),0,back);
        if(reference)ink('pop-folds',{x:t.x,y:t.y+u*.26},.91,span(p,.18,.50,.15,.09),0,back);
        else ink('revive-paper',{x:t.x,y:t.y-u*.12},1.78,span(p,.14,.54,.17,.16));
        if(p>=.30)unitPaperSilhouette(t,u,params,ease((p-.30)/.11));
        ink('ward-magic',{x:t.x,y:t.y-u*.19},1.54,span(p,.36,1,.085,.14),0,back);
        break;
      }
      case 'vampire': {
        const at=hits[0]*seconds, land=(params.lifestealPreview?.landing||.61)*seconds;
        if(reference){
          const from={x:t.x,y:t.y-u*.16},to={x:s.x,y:s.y-u*.46};
          flash('absorb-hit',from,at,.65,.145);
          travel('absorb-strip',from,to,at+.075,land,1.00,.05);
          flash('absorb-close',to,land,.41,.165);
        } else {
          flash('crescent',t,at,1.0,.21);
          travel('blood-ribbon',enemyHead,head,at+.07,land,1.13);
          flash('blood-ribbon',head,land,.77,.24);
        }
        break;
      }
      case 'camp-deploy': {
        const merge=params.mode==='merge';
        const input={x:Math.max(u*.80,Math.min(w-u*.80,s.x+shownSide*u*.47)),y:s.y+u*.32};
        const q=ease(p/.42), moving=mix(input,center,q);
        moving.y-=u*.48*Math.sin(Math.PI*q);
        const lift=1+Math.sin(clamp((p-.43)/.22)*Math.PI)*.14;
        if(merge&&p<.43) {
          fort(params.campImage,center,1);
          number(center.x,center.y-u*.98,'Lv.1','#efd7ab',1);
        }
        if(p<.43){
          if(merge)fort(params.campImage,moving,1,.92);
          else {
            ink('card-back',moving,1.27,1,-shownSide*.14*(1-q));
            piece(params.cardImage,{x:moving.x,y:moving.y-u*.04},u*.83,1,-shownSide*.14*(1-q),1-q*.38);
          }
        }
        if(p>=.42){
          const a=ease((p-.42)/.16);
          fort(params.campImage,center,a,lift);
          piece(params.campBadge,{x:center.x+u*.46,y:center.y-u*.36},u*.44,a);
          number(center.x,center.y-u*1.04,merge?'Lv.2':'Lv.1','#efd7ab',a);
        }
        flash(tableContact,center,.42*seconds,reference?1.18:1.65,reference?.21:.34);
        break;
      }
      case 'resource-place': {
        if(params.referenceLook&&params.cardImage){
          const groundKey={farmland:'wheat-tile',granary:'cache-tile',soil:'soil-tile'}[params.resourceType]||'soil-tile';
          if(p<.42){
            const q=clamp(p/.42), moving=mix(sourceChest,center,ease(q));
            moving.y-=Math.sin(q*Math.PI)*u*.34;
            const tilt=.08*Math.sin(q*Math.PI), flat=1-.41*q*q;
            ink('soil-tile',center,1.74,.82,0,back);
            if(art['card-back'])sprite(ctx,art['card-back'],moving.x,moving.y,u*1.07,{angle:tilt,heightScale:flat});
            piece(params.cardImage,moving,u*.74,1,tilt,flat);
          }else{
            const settle=Math.sin(clamp((p-.42)/.10)*Math.PI)*.055;
            terrain(1.85+settle);
          }
          flash(tableContact,{x:center.x,y:center.y+u*.10},.42*seconds,groundKey==='soil-tile'?.68:1.02,.18);
          break;
        }
        if(p<.42){
          const q=ease(p/.42), moving=mix(sourceChest,center,q);
          moving.y-=Math.sin(q*Math.PI)*u*.54;
          if(params.resourceType!=='soil')ink('soil-tile',center,1.74,1,0,back);
          ink('card-back',moving,1.06,1,.13*(1-q));
          piece(params.cardImage,moving,u*.76,1,.13*(1-q),1-q*.34);
        }else terrain(1.68+.19*ease((p-.42)/.18),ease((p-.42)/.12));
        flash('land-dust',center,.42*seconds,1.60,.28);
        break;
      }
      case 'harvest': {
        const gather=.27*seconds, ui={x:w*.83,y:h*.15};
        terrain(1.85,1-ease((p-.24)/.19));
        if(params.resourceType!=='granary')flash('crescent',{x:t.x,y:t.y+u*.03},.15*seconds,1.32,.27);
        flash(tableContact,center,gather,reference?1.02:1.38,reference?.21:.31);
        for(let i=0;i<4;i++){
          const start=gather+i*.075;
          travel('cash-coin',{x:center.x+(i-1.5)*u*.13,y:center.y-u*.28},ui,start,start+.49,.38,.48);
        }
        ink('cash-coin',ui,.50+Math.sin(clamp((time-gather-.49)/.22)*Math.PI)*.12,1);
        if(time>=gather+.49)number(ui.x-u*.49,ui.y,params.payoutRange?'+'+params.payoutRange.join('–'):'入账','#ffdb8b',1);
        break;
      }
      case 'seed-draw': {
        const a=mix(sourceChest,{x:t.x,y:t.y-u*.22},ease(p/.33));
        const q=ease((p-.26)/.27), width=1.24;
        ink('card-back',a,width*(1-q*.90),span(p,.07,.44,.09,.09),-.08*(1-q));
        piece(params.cardImage,a,u*.78*(1-q*.90),span(p,.07,.44,.09,.09));
        if(p>.38){
          const reveal=ease((p-.38)/.17);
          ink('card-back',a,width*reveal,1);
          piece(params.seedHero,a,u*.84*reveal,1);
          if(reference)flash('table-contact',{x:a.x,y:a.y+u*.61},.47*seconds,.76,.16);
          number(a.x,a.y+u*.81,params.seedHeroName||'关联英雄','#efd7ab',reveal);
        }
        break;
      }
    }
  }};
})();
