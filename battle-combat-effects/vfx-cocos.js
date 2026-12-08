/* S1 visual-review effects. Generated sprite layers and procedural baselines.
 * No combat, collision, damage calculation, or gameplay state is executed here.
 * Coordinates may be normalized (0..1) or CSS pixels. Duration <= 60 is seconds;
 * larger duration values are milliseconds. All seek positions are deterministic.
 * play(spec) restarts; play()/resume() continue; seek() preserves paused state.
 * Summons accept count(1..3), summonType, summonImage and summonWidth/Height.
 * showNumber:false suppresses signed demonstration values, retaining phase labels.
 */
(function () {
  'use strict';
  const INK = '#302322';
  const PAPER = '#efd7ab';
  const PALETTE = {
    slash: '#d6b985', thrust: '#d6d0b8', arrow: '#bb9764',
    'horse-charge': '#b69463', smash: '#9b8d75', heal: '#92aa78',
    summon: '#9684a1', vampire: '#ad5d53', armor: '#b4a58a',
    'physical-shield': '#f0eeeb', 'lightning-chain': '#849fa2',
    tornado: '#839b9a', 'summon-buff': '#d8ad67', 'soul-guard': '#9a8aa5',
    quake: '#b08d64', fissure: '#9d7052', 'lightning-shield': '#ae88cf',
    thunderstorm: '#a99cbd', 'talisman-burst': '#d4a65b', 'bone-host': '#d6c8aa',
    revive: '#9db28f', reflect: '#7d9ca8', 'storm-vortex': '#879aa9',
    'rock-prison': '#a28f76', 'resource-place': '#b7a073', harvest: '#d6ac58',
    'camp-deploy': '#b58260', 'seed-draw': '#d4b788', 'physical-reduction': '#bfa679',
    'armor-break': '#aa7053', slow: '#899c99', stun: '#d4b36c',
    'magic-projectile': '#9d91aa', 'magic-resistance': '#d3b16c', lightning: '#a8b2ac'
  };
  const FAMILIES = Object.keys(PALETTE);
  const ALIASES = {
    attack: 'slash', hit: 'slash', physical: 'slash', melee: 'slash', blade: 'slash',
    spear: 'thrust', bow: 'arrow', archer: 'arrow', cavalry: 'horse-charge',
    horse: 'horse-charge', heavy: 'smash', healing: 'heal', recovery: 'heal',
    lifesteal: 'vampire', vamp: 'vampire', buff: 'armor', defense: 'armor',
    shield: 'lightning-shield', 'shield-physical': 'physical-shield', 'magic-shield': 'lightning-shield',
    'armor-buff': 'armor', 'rune-explosion': 'talisman-burst',
    thunder: 'thunderstorm', wind: 'tornado',
    soul: 'soul-guard', earthquake: 'quake', earth: 'quake', crack: 'fissure',
    talisman: 'talisman-burst', skeleton: 'bone-host', resurrection: 'revive',
    reflection: 'reflect', vortex: 'storm-vortex', prison: 'rock-prison'
  };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = v => 1 - Math.pow(1 - clamp(v), 3);
  const lerp = (a, b, p) => a + (b - a) * p;
  const rand = n => { const a = Math.sin(n * 78.233 + 19.423) * 43758.5453; return a - Math.floor(a); };
  const HEAL_LANDING = .43;
  const pulse = (p, start, end) => {
    if (p < start || p > end) return 0;
    return Math.sin((p - start) / (end - start) * Math.PI);
  };
  function normalize(name) {
    name = String(name || 'slash').toLowerCase().replace(/_/g, '-');
    return FAMILIES.includes(name) ? name : ALIASES[name] || 'slash';
  }
  // The contact frame drives both the ink drawing and the actors in the review stage.
  function contactTimes(name, params = {}, seconds = 1.6) {
    const f=normalize(name);
    if(f==='fissure'&&params.fissureSweep){
      const {start,end,contacts}=params.fissureSweep;
      return contacts.map(stop=>start+(end-start)*stop);
    }
    if(params.artRevision==='v015'){
      if(f==='lightning-chain')return [.45,.59,.73].slice(0,Math.min(3,1+(params.jumpTargets??2)));
      if(f==='lightning')return [params.firesArrow?.45:.36];
      if(f==='stun')return [.40];
    }
    if(f==='tornado'){
      const period=params.tickPeriod||1,first=params.firstTickDelay||period;
      return Array.from({length:params.tickCount||Math.floor(seconds/period)},(_,i)=>(first+i*period)/seconds).filter(t=>t<1);
    }
    if(f==='lightning-chain')return [.18,.34,.50].slice(0,Math.min(3,params.targets?.length||3));
    if(f==='storm-vortex')return Array.from({length:Math.min(7,Math.max(1,+params.strikes||3))},(_,i)=>(i+1)*(+params.strikeInterval||.78)/seconds).filter(t=>t<1);
    if(f==='thunderstorm'){const period=+params.strikeInterval||.78;return Array.from({length:Math.ceil(seconds/period)},(_,i)=>(i+1)*period/seconds).filter(t=>t<1-1e-8);}
    if(f==='talisman-burst')return [clamp((+params.delayMs||(+params.delay||1)*1000)/(seconds*1000),.3,.8)];
    const times={slash:.30,thrust:.32,arrow:.44,'horse-charge':.36,smash:.33,'magic-projectile':.42,lightning:.27,reflect:.57,quake:.28,fissure:.48,vampire:.20};
    return times[f]===undefined?[]:[times[f]];
  }
  const STAFF_RELEASES = Object.freeze({'magic-projectile':.28, heal:.25, summon:.24, 'bone-host':.24, revive:.22});
  function staffMotion(family, p, seconds) {
    const release = STAFF_RELEASES[family];
    if (release === undefined) return null;
    const lift = .075, elapsed = (p-release)*seconds;
    const pose = p<lift ? 'idle' : p<release ? 'attack_windup'
      : elapsed<.15 ? 'attack' : elapsed<.34 ? 'return_idle' : 'idle';
    const pull = ease((p-lift)/(release-lift));
    const reach = (1-ease((elapsed-.045)/.27));
    const offset = elapsed<0 ? -.36*pull : reach;
    return {pose, release, lift, offset};
  }
  const ARROW_RELEASE=.28, ARROW_FLIGHT=.325;
  function cues(name,p,params={},seconds=1.6) {
    const times=contactTimes(name,params,seconds),hit=times[0]??.26;
    const response=times.reduce((a,t)=>Math.max(a,reaction((p-t)*seconds)),0);
    const flash=times.some(t=>p>=t&&(p-t)*seconds<.045)?1:0;
    const elapsed=(p-hit)*seconds;
    const bow=(name==='arrow'&&params.generatedSprites)||params.firesArrow;
    const mounted=name==='horse-charge'&&params.combatHit;
    const pose=name==='reflect'&&params.combatHit ? 'idle' : bow
      ? (p<.11?'idle':p<ARROW_RELEASE?'attack_windup':p<ARROW_FLIGHT?'attack':elapsed<.24?'return_idle':'idle')
      : (elapsed<(mounted?-.33:-.23)?'idle':elapsed<(mounted?-.11:-.035)?'attack_windup':elapsed<(mounted?.13:.095)?'attack':elapsed<.40?'return_idle':'idle');
    const staff = params.staffCast ? staffMotion(name,p,seconds) : null;
    return {times,pose:staff?.pose||pose,staff,response,flash,hasContact:times.length>0};
  }
  // Fixed seconds: long spells must not turn a contact flash into a long white mask.
  function reaction(seconds){return seconds>=0&&seconds<.36?Math.exp(-seconds*11)*Math.sin(Math.min(1,seconds/.05)*Math.PI*.5):0;}
  function create(canvas, backCanvas, manual = false) {
    if (!canvas || !canvas.getContext) throw new TypeError('S1FX.create requires a canvas');
    const ctx = canvas.getContext('2d');
    const back = backCanvas?.getContext('2d');
    if (!ctx) throw new TypeError('S1FX.create requires a 2D canvas context');
    let w = 600, h = 360, dpr = 1, raf = 0, previous = null, progress = 0;
    let speed = 1, paused = true, active = false, configured = false, destroyed = false, spec = {};
    let family = 'slash', color = PALETTE.slash, duration = 1500;
    let tintSurface = null, tintSource = null, windFollower = null, windTracking = null;
    canvas.style.pointerEvents = 'none';
    const point = (v, fallback) => {
      if (!v || !Number.isFinite(+v.x) || !Number.isFinite(+v.y)) return fallback;
      return { x: +v.x >= 0 && +v.x <= 1 ? +v.x * w : +v.x,
        y: +v.y >= 0 && +v.y <= 1 ? +v.y * h : +v.y };
    };
    function geometry() {
      const p = spec.params || {};
      const source = point(p.source, {x: w * .24, y: h * .58});
      let target = point(p.target, {x: w * .70, y: h * .58});
      const defaults = [target, {x: w * .80, y: h * .35}, {x: w * .86, y: h * .73}];
      let targets = Array.isArray(p.targets) && p.targets.length ? p.targets.map((v, i) => point(v, defaults[i % 3])) : defaults;
      if(windFollower&&typeof p.followTargets==='function'){
        const state=windFollower.sample(progress*duration/1000,elapsed=>(p.followTargets(elapsed)||[]).map(u=>({...u,...point(u,target)})));
        if(state.position)target=state.position;
        targets=state.targets;
        windTracking={...state,position:state.position?{x:state.position.x/w,y:state.position.y/h}:null,
          targets:state.targets.map(u=>({...u,x:u.x/w,y:u.y/h}))};
      }
      const staff = p.staffCast && staffMotion(family,progress,duration/1000);
      if(!staff)return {source, target, targets, unit: Math.max(24, Math.min(w / 9, h / 4.9)), params: p};
      const {charge, tip, travel} = p.staffCast;
      const onStaff = (anchor, offset) => ({x:(anchor.x+travel.x*offset)*w,y:(anchor.y+travel.y*offset)*h});
      return {source, target, targets, unit: Math.max(24, Math.min(w / 9, h / 4.9)), params: p,
        staff, chargeTip:onStaff(charge,staff.offset), releaseTip:onStaff(tip,1)};
    }
    function sprite(surface, asset, x, y, width, {alpha=1, angle=0, mirror=false, anchorX=.5, anchorY=.5, heightScale=1}={}) {
      if (alpha <= 0 || width <= 0) return;
      const [sx,sy,sw,sh] = asset.rect;
      const height = width * sh / sw * heightScale;
      surface.save();
      surface.globalAlpha *= alpha;
      surface.translate(x,y);
      surface.rotate(angle);
      if (mirror) surface.scale(-1,1);
      surface.drawImage(asset.image,sx,sy,sw,sh,-width*anchorX,-height*anchorY,width,height);
      surface.restore();
    }
    function drawRockPrison(g, seconds, assets) {
      const time = progress * seconds;
      if (time <= 0 || time >= seconds) return;
      const {target,unit:u,params} = g;
      const radius = +params.radiusPixels || u * 1.29;
      const ground = target.y + u * .23;
      const stones = Array.from({length:12},(_,i)=>{
        const angle=(i+.12)*Math.PI/6;
        return {i,x:target.x+Math.cos(angle)*radius,y:ground+Math.sin(angle)*radius*.44};
      }).sort((a,b)=>a.y-b.y);
      const variants=['stone-slant','stone-low','stone-tall','stone-low','stone-slant','stone-low'];
      const sink = ease((time-seconds+.34)/.34);
      for (const {i,x,y} of stones) {
        const isBack=y<ground, surface=isBack?back:ctx;
        if (!surface) continue;
        const delay=(i%4)*.037;
        const rise=ease((time-.09-delay)/.28)*(1-sink);
        const dustTime=(time-.14-delay)/.44;
        const angle=Math.atan2((y-ground)*2.27,x-target.x)+Math.PI*.5;
        sprite(surface,assets.crack,x,y,u*.63,{alpha:.66*ease((time-delay)/.11)*(1-sink),angle:Math.atan2(Math.sin(angle)*.44,Math.cos(angle))});
        if (rise>0) {
          const stone=assets[variants[i%variants.length]];
          const width=u*(isBack?.71:.63)*(.90+rand(i)*.20);
          const height=width*stone.rect[3]/stone.rect[2];
          surface.save();
          surface.beginPath();surface.rect(x-width,y-height,width*2,height+1);surface.clip();
          sprite(surface,stone,x,y+(1-rise)*height,width,{anchorY:1,mirror:i%2===0});
          surface.restore();
        }
        if (dustTime>0 && dustTime<1) {
          const dust=params.referenceLook?assets['earth-contact']:assets.dust;
          sprite(surface,dust,x,y-dustTime*u*.13,u*(.40+dustTime*.32),{alpha:pulse(dustTime,0,1)*.85,anchorY:.74,mirror:i%2===0});
        }
        if (sink>0) sprite(surface,assets.rubble,x,y,u*.47,{alpha:pulse(sink,0,1)*.75,anchorY:.84});
      }
    }
    function drawThrustTrace(source, target, unit, progress, hit, lead, tail, span) {
      const age=progress-hit;
      if (age < -lead || age >= tail) return;
      const angle=Math.atan2(target.y-source.y,target.x-source.x);
      const advance=ease((age+lead)/lead), gap=unit*.54*(1-advance), length=unit*span;
      ctx.save();
      ctx.globalAlpha*=advance*(1-clamp(age/tail));
      ctx.translate(target.x-Math.cos(angle)*gap,target.y-Math.sin(angle)*gap);
      ctx.rotate(angle);
      poly([[-length,0],[-unit*.24,-unit*.082],[0,0],[-unit*.21,unit*.072]],PAPER,INK,1.2);
      ctx.restore();
    }
    function drawGeneratedContact(g, seconds, assets) {
      const {source:s,target:t,unit:u} = g;
      const hit = contactTimes(family,g.params,seconds)[0];
      const age = (progress-hit)*seconds, angle=Math.atan2(t.y-s.y,t.x-s.x);
      const mirror=t.x<s.x, stronger=!!g.params.combatHit;
      const effectUnit=u*(g.params.combatHit?.scale??1);
      if (family==='arrow' && progress>=ARROW_FLIGHT && age<0) {
        const q=(progress-ARROW_FLIGHT)/(hit-ARROW_FLIGHT);
        const start=Math.min(u*1.12,Math.hypot(t.x-s.x,t.y-s.y)*.48);
        sprite(ctx,assets.arrow,lerp(s.x+Math.cos(angle)*start,t.x,q),lerp(s.y+Math.sin(angle)*start,t.y,q),effectUnit*.86,{angle,anchorX:1});
      }
      if (family==='slash' && age>=-.06 && age<.12) {
        sprite(ctx,assets.crescent,t.x,t.y,effectUnit*(stronger?1.02:.89),{mirror,angle:Math.abs(Math.sin(angle))*.46,alpha:1-clamp((age-.022)/.10)});
      }
      if (family==='thrust' && age>=-.045 && age<.118) {
        const advance=ease((age+.045)/.045);
        const gap=u*.34*(1-advance);
        sprite(ctx,assets.spear,t.x-Math.cos(angle)*gap,t.y-Math.sin(angle)*gap,
          effectUnit*(.64+.37*advance),{angle,anchorX:.95,heightScale:.45,alpha:advance*(1-clamp((age-.025)/.093))});
      }
      if (family==='horse-charge') {
        const dx=Math.cos(angle),dy=Math.sin(angle);
        if (age>=-.12 && age<.15) {
          const advance=ease((age+.12)/.12), gap=u*.93*(1-advance);
          const x=t.x-dx*gap, y=t.y-dy*gap;
          const alpha=ease((age+.12)/.06)*(1-clamp((age-.035)/.115));
          sprite(ctx,assets.spear,x+dy*u*.15,y-dx*u*.15,effectUnit*1.10,{angle,anchorX:1,heightScale:.32,alpha:alpha*.78});
          sprite(ctx,assets.spear,x,y,effectUnit*(1.18+.31*advance),{angle,anchorX:.98,heightScale:.52,alpha});
        }
        // Dust is left behind the horse's hooves along the actual charge direction.
        if (assets.dust && age>=-.105 && age<.31) {
          const travel=Math.hypot(t.x-s.x,t.y-s.y);
          const hoof=Math.min(u*.22,travel*.12);
          const dustAge=(age+.105)/.415;
          const ground=point(g.params.combatHit?.ground,{x:s.x-dx*u*.24,y:s.y-dy*u*.24+u*.22});
          const trail=hoof-u*.48*dustAge;
          sprite(back||ctx,assets.dust,ground.x+dx*trail,ground.y+dy*trail,
            effectUnit*(.76+.38*ease(dustAge)),{anchorX:.5,anchorY:.5,angle,alpha:pulse(dustAge,0,1)*.93});
        }
      }
      if (!stronger && age>=0 && age<.18) {
        const isHeavy=family==='smash', isArrow=family==='arrow';
        const hitArt=g.params.referenceLook?assets['paper-contact']:(isHeavy?assets.heavy:isArrow?assets.flecks:assets.ticks);
        const width=u*(isHeavy?.84:isArrow?.55:.41)*(1+.12*ease(age/.1));
        const offset=isHeavy?0:u*.21;
        const life=g.params.referenceLook?.105:.144;
        sprite(ctx,hitArt,t.x+Math.cos(angle)*offset,t.y+Math.sin(angle)*offset-u*.12,width,{mirror,alpha:1-clamp((age-.036)/life)});
      }
    }
    function drawCombatHit(g, seconds, art) {
      const {source:s,target:t,unit:u,params} = g;
      const hit = contactTimes(family,params,seconds)[0];
      const age = (progress-hit)*seconds;
      if (age < 0) return;

      const angle = Math.atan2(t.y-s.y,t.x-s.x);
      const heavy = family==='smash', arrow = family==='arrow';
      const lance = family==='thrust'||family==='horse-charge';
      const mounted = family==='horse-charge';
      const magic = family==='magic-projectile'||family==='reflect';
      const effectUnit = u*(params.combatHit.scale??1);
      const center = {x:t.x-Math.cos(angle)*u*.18,y:t.y-Math.sin(angle)*u*.18};
      if (age < .22) {
        const mark = (heavy && art.heavy) || (magic && art['light-flecks']) || (lance && art.ticks) ||
          (arrow && art.flecks) || art['paper-contact'] || art.ticks;
        const spread = ease(age/.14);
        const alpha = 1-clamp((age-.044)/.168);
        const width = effectUnit*(heavy?1.22:magic?1.19:mounted?.94:lance?.73:1.09)*(.90+.34*spread);
        if (mark) sprite(ctx,mark,center.x,center.y,width,{angle,alpha,anchorX:heavy||magic?.5:.36,heightScale:lance?.67:1});
        // Brief cream ink marks open beyond the silhouette as the paper fragments leave the hit.
        if (age < .19) {
          ctx.save();
          ctx.translate(t.x+Math.cos(angle)*u*.23,t.y+Math.sin(angle)*u*.23);
          ctx.rotate(angle);
          ctx.globalAlpha*=1-clamp((age-.066)/.124);
          const fan=mounted
            ? [[-.50,.76,.25],[-.24,.96,.36],[.39,.87,.29]]
            : lance ? [[-.74,.55,.18],[.11,.71,.22],[.67,.50,.17]]
            : [[-1.42,.63,.23],[-.66,.79,.27],[.06,.84,.17],[.81,.75,.27],[-2.05,.58,.19]];
          for (const [heading,gap,length] of fan) {
            const radius=effectUnit*(gap+.16*spread);
            const start=radius-effectUnit*length/2;
            ctx.save();
            ctx.rotate(heading);
            poly([[start,0],[start+effectUnit*.04,-effectUnit*.034],[start+effectUnit*length,-effectUnit*.011],[start+effectUnit*(length-.046),effectUnit*.021],[start+effectUnit*.04,effectUnit*.041]],
              magic?'#eee6ff':'#fff5de',INK,Math.max(1,effectUnit*.014));
            ctx.restore();
          }
          ctx.restore();
        }
      }

      const {amount,anchor} = params.combatHit;
      const life = Math.min(.72,(1-hit)*seconds);
      if (!Number.isFinite(amount) || age >= life) return;
      const origin = point(anchor,{x:t.x,y:t.y-u*.72});
      const side = t.x<s.x ? -1 : 1;
      const stacked = Math.abs(t.x-s.x)<u*.30;
      const flight = clamp(age/life);
      const pop = ease(age/.093);
      const scale = .64 + .75*pop - .39*ease((age-.08)/.16);
      const size = clamp(u*.43,15,28)*scale;
      const x = clamp(origin.x+(stacked?1:side)*u*((stacked?1.28:.32)+.69*ease(flight)),size*1.35,w-size*1.35);
      const y = Math.max(size*.70,origin.y-u*.29*ease(age/.16)+u*.79*flight**2);
      const alpha = clamp(age/.025)*(1-clamp((flight-.64)/.36));
      number(x,y,'−'+amount,'#fff3dc',alpha,size,true);
    }
    function drawReferenceHeal(g, assets) {
      const {target:t,unit:u} = g, s=g.releaseTip||g.source;
      const p=progress, landing=HEAL_LANDING, release=g.staff?.release??.10;
      if(p>=release&&p<landing){
        const q=(p-release)/(landing-release);
        const x=lerp(s.x,t.x,q),y=lerp(s.y,t.y,q)-Math.sin(q*Math.PI)*u*.42;
        sprite(ctx,assets['heal-voucher'],x,y,u*.25,{angle:.23*Math.sin(q*Math.PI)-.08,alpha:ease(q/.15)});
      }
      if(p<landing)return;
      const q=(p-landing)/(1-landing),sign=t.x<s.x?-1:1;
      sprite(ctx,assets['heal-print'],t.x+sign*u*.34,t.y-u*.23-u*.25*ease(q),
        u*(.38+.14*ease(q/.19)),{alpha:1-clamp((q-.09)/.33)});
      const drift=ease((q-.10)/.59);
      sprite(ctx,assets['heal-motes'],t.x+sign*u*.44,t.y-u*.15-u*.44*drift,u*.19,
        {alpha:pulse(q,.10,.70),angle:sign*.13});
    }
    function drawGeneratedHeal(g, assets) {
      if(g.params.referenceLook){drawReferenceHeal(g, assets);return;}
      const {target:t,unit:u} = g, s=g.releaseTip||g.source;
      const p=progress, release=g.staff?.release??.10;
      if (p>=release && p<HEAL_LANDING) {
        const q=clamp((p-release)/(HEAL_LANDING-release));
        const x=lerp(s.x,t.x,q),y=lerp(s.y,t.y,q)-Math.sin(q*Math.PI)*u*.63;
        sprite(ctx,assets.charm,x,y,u*.27,{angle:Math.sin(q*Math.PI)*.42-.19,alpha:ease(q/.15)});
      }
      if (p<HEAL_LANDING) return;
      const q=(p-HEAL_LANDING)/(1-HEAL_LANDING);
      sprite(ctx,assets['recovery-stroke'],t.x-u*.38,t.y+u*.28-u*.67*ease(q),u*.45,{alpha:pulse(q,0,.74),mirror:true});
      sprite(ctx,assets['recovery-stroke'],t.x+u*.36,t.y+u*.42-u*.73*ease(q),u*.43,{alpha:pulse(q,.07,.80)});
      sprite(ctx,assets.cross,t.x+u*.1,t.y-u*.69*ease(q),u*.46,{alpha:ease(q/.08)*(1-clamp((q-.50)/.37))});
      for(let i=0;i<3;i++){
        const drift=clamp((q-i*.08)/.77);
        sprite(ctx,assets.leaf,t.x+(i-1)*u*(.28+drift*.24),t.y+u*.24-drift*u*.89,u*(.19-i*.017),{alpha:pulse(drift,0,1),angle:(i-1)*.32,mirror:i===0});
      }
      sprite(ctx,assets.glints,t.x+u*.35,t.y-u*.53-q*u*.65,u*.28,{alpha:pulse(q,.12,.89)});
    }
    function poly(points, fill = color, stroke = INK, width = 2) {
      ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.closePath(); if (fill) {ctx.fillStyle = fill; ctx.fill();}
      if (stroke) {ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();}
    }
    function line(points, stroke = INK, width = 2) {
      ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
    }
    function arc(x, y, r, stroke = color, width = 3, sy = 1) {
      ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, r), Math.max(0, r * sy), 0, 0, Math.PI * 2);
      ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
    }
    function ring(x, y, r, alpha = 1, stroke = color) {
      // Broken brush arcs, never the old double-outline neon hoop.
      ctx.save();ctx.globalAlpha*=alpha;
      for(let i=0;i<3;i++){
        ctx.beginPath();ctx.ellipse(x,y,Math.max(0,r),Math.max(0,r*.28),-.035,i*2.1+.17,i*2.1+1.5);
        ctx.strokeStyle=stroke;ctx.lineWidth=2.6-i*.45;ctx.stroke();
      }ctx.restore();
    }
    function number(x, y, text, tone, alpha, size = null, combat = false) {
      if (alpha <= 0) return;
      // Hide demonstration damage/healing values, while retaining phase/status labels and stack counts.
      if (spec.params?.showNumber === false && /^[+−-]\s*\d/.test(String(text))) return;
      ctx.save(); ctx.globalAlpha *= alpha;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = combat ? `800 ${size}px "Trebuchet MS", system-ui, sans-serif`
        : `bold ${size || Math.max(16, Math.min(25, w * .043))}px Georgia, serif`;
      ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = combat ? 3 : 4; ctx.strokeText(text, x, y);
      ctx.fillStyle = tone || PAPER; ctx.fillText(text, x, y); ctx.restore();
    }
    function feedback(target, p, value, tone, start = .29) {
      const t = clamp((p - start) / .65);
      if (p < start) return;
      number(target.x, target.y - Math.min(75, h * .24) - t * 22, value, tone, Math.min(1, t * 6) * (1 - t));
    }
    function shards(x, y, u, p, count = 9, tint = color, spread = 1) {
      if(p<=0||p>=1)return;
      for (let i = 0; i < count; i++) {
        const a=rand(i+2)*Math.PI*2,t=1-Math.pow(1-p,4),d=u*(.18+rand(i+5)*.65)*t*spread;
        const size=u*(.035+rand(i+1)*.045)*(1-p*.6);
        const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d*.75+p*p*u*.22;
        ctx.save();ctx.globalAlpha*=Math.min(1,(1-p)*2);ctx.translate(px,py);ctx.rotate(a+p*(i%2?-2:2));
        poly([[-size,0],[size*.5,-size*.42],[size*.85,size*.24],[-size*.6,size*.36]],i%3===0?PAPER:tint,null);
        if(i%3===1)line([[-size*.7,0],[size*.35,-size*.1]],INK,.7);
        ctx.restore();
      }
    }
    function star(x, y, u, p, tint = PAPER) {
      if(p<0||p>=1)return;
      const q=Math.floor(p*6)/6,r=u*(.15+q*.27);
      ctx.save();ctx.translate(x,y);ctx.rotate(-.18);ctx.globalAlpha*=p<.25?1:Math.pow((1-p)/.75,1.7);
      // Original gameplay: detached cream ticks, with the coloured face still visible.
      for(let i=0;i<5;i++){
        const a=i*1.19+.15,rr=r*(.9+rand(i)*.3),len=u*(.10+rand(i+4)*.10)*(1-q*.5);
        const xx=Math.cos(a)*rr,yy=Math.sin(a)*rr;
        line([[xx,yy],[xx+Math.cos(a)*len,yy+Math.sin(a)*len]],i===2?tint:PAPER,1.6);
      }ctx.restore();
    }
    function bolt(from, to, strength = 1, seed = 1, tint = color) {
      const dx=to.x-from.x,dy=to.y-from.y,len=Math.max(1,Math.hypot(dx,dy)),nx=-dy/len,ny=dx/len;
      const pts=[[from.x,from.y]];
      for(let i=1;i<7;i++){const t=i/7,j=(rand(seed+i*3)-.5)*Math.min(24,len*.2)*strength;pts.push([lerp(from.x,to.x,t)+nx*j,lerp(from.y,to.y,t)+ny*j]);}
      pts.push([to.x,to.y]);
      const width=Math.max(3,Math.min(7,len*.035))*strength;
      // Opaque torn paper, with tapered tips and an offset ink edge.
      const edge=pts.map((p,i)=>[p[0]+nx*width*(i===0?.2:i===pts.length-1?0:.65+rand(i+seed)*.5),p[1]+ny*width*(i===0?.2:i===pts.length-1?0:.65+rand(i+seed)*.5)]);
      poly([...pts,...edge.reverse()],tint,INK,1.1);
      line(pts,PAPER,Math.max(1,width*.25));
      if(len>60){const mid=pts[3];line([mid,[mid[0]+nx*width*2-dx*.12,mid[1]+ny*width*2-dy*.12]],tint,1.5);}
    }
    function slashMark(x,y,u,q,angle=-.78,tint=PAPER) {
      if(q<0||q>=1)return;
      const frame=Math.floor(q*8)/8,extent=.68+.32*ease(frame);
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(extent,1);ctx.globalAlpha*=q<.55?1:Math.pow((1-q)/.45,2);
      ctx.beginPath();ctx.moveTo(-u*.82,u*.13);ctx.bezierCurveTo(-u*.42,-u*.07,u*.15,-u*.16,u*.78,-u*.11);ctx.bezierCurveTo(u*.30,-u*.055,-u*.17,u*.015,-u*.72,u*.20);ctx.closePath();ctx.fillStyle=tint;ctx.fill();
      ctx.restore();
    }
    function puff(x,y,u,q,tint='#baaa89') {
      if(q<0||q>=1)return;
      const frame=Math.floor(q*8)/8,r=u*(.12+.36*ease(frame));
      ctx.save();ctx.globalAlpha*=Math.pow(1-q,1.5);ctx.translate(x,y-q*u*.16);ctx.rotate(q*.2);
      ctx.beginPath();ctx.moveTo(-r,r*.27);ctx.quadraticCurveTo(-r*1.35,-r*.35,-r*.53,-r*.44);ctx.quadraticCurveTo(-r*.41,-r*1.13,r*.2,-r*.6);ctx.quadraticCurveTo(r*1.1,-r*.64,r*.77,-r*.05);ctx.quadraticCurveTo(r*1.4,r*.47,0,r*.52);ctx.quadraticCurveTo(-r*.5,r*.61,-r,r*.27);ctx.closePath();ctx.fillStyle=tint;ctx.fill();
      ctx.strokeStyle=INK;ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }
    function wisp(from,to,u,q,tint,offset=0) {
      if(q<0||q>=1)return;
      const len=Math.max(1,Math.hypot(to.x-from.x,to.y-from.y)),nx=-(to.y-from.y)/len,ny=(to.x-from.x)/len;
      const path=t=>{const bend=Math.sin(t*Math.PI)*(offset+u*.3);return [lerp(from.x,to.x,t)+nx*bend,lerp(from.y,to.y,t)+ny*bend];};
      const pts=[];for(let i=0;i<12;i++){const a=clamp(q-i*.016),v=path(a),width=u*.045*(1-i/12);pts.push([v[0]+nx*width,v[1]+ny*width]);}
      for(let i=11;i>=0;i--){const a=clamp(q-i*.016),v=path(a),width=u*.045*(1-i/12);pts.push([v[0]-nx*width,v[1]-ny*width]);}
      ctx.save();ctx.globalAlpha*=Math.min(1,q*10,(1-q)*8);poly(pts,tint,null);ctx.restore();
    }
    function leaf(x,y,size,angle,tint=color) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      poly([[-size,0],[-size*.4,-size*.65],[size,0],[size*.35,size*.65]],tint,INK,1.5);
      line([[-size*.55,0],[size*.6,0]],PAPER,1);ctx.restore();
    }
    function card(x,y,u,angle=0,tint=PAPER,mark='') {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      poly([[-u*.46,-u*.62],[u*.43,-u*.62],[u*.46,u*.58],[-u*.43,u*.62]],tint,INK,2);
      poly([[-u*.37,-u*.52],[u*.34,-u*.52],[u*.36,u*.47],[-u*.35,u*.5]],null,'#8d755b',1.4);
      if(mark){ctx.fillStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${u*.35}px Georgia,serif`;ctx.fillText(mark,0,0);}
      ctx.restore();
    }
    function coin(x,y,u,alpha=1) {
      ctx.save();ctx.globalAlpha*=alpha;ctx.fillStyle='#d9ad59';ctx.strokeStyle=INK;ctx.lineWidth=1.8;
      ctx.beginPath();ctx.ellipse(x,y,u*.20,u*.20,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      poly([[x-u*.06,y-u*.06],[x+u*.06,y-u*.06],[x+u*.06,y+u*.06],[x-u*.06,y+u*.06]],INK,null);
      ctx.restore();
    }
    function wheat(x,y,u,growth=1) {
      ctx.save();ctx.translate(x,y);ctx.scale(1,Math.max(.02,growth));
      line([[0,0],[u*.05,-u*.8]],INK,2.4);
      for(let i=0;i<4;i++){const yy=-u*(.18+i*.14);leaf(-u*.045,yy,u*.11,-.7,'#d4ad58');leaf(u*.11,yy-u*.04,u*.11,.7,'#e0bb6a');}
      ctx.restore();
    }
    function rune(x,y,u,tint='#ddba77') {
      poly([[x-u*.17,y-u*.35],[x+u*.17,y-u*.35],[x+u*.15,y+u*.35],[x-u*.15,y+u*.35]],tint,INK,1.8);
      line([[x-u*.08,y-u*.2],[x+u*.08,y-u*.2],[x,y-u*.04],[x+u*.08,y+u*.08],[x-u*.06,y+u*.22]],'#934e3f',2);
    }
    // Huangtian talisman: matte cut paper and cinnabar strokes, kept separate
    // from the existing small rune markers used by other skill families.
    function talismanPaper(x,y,u,charge=0) {
      ctx.save();ctx.translate(x,y);ctx.scale(u,u);ctx.lineJoin='round';ctx.lineCap='round';
      const shape=[[-.177,-.395],[.103,-.397],[.172,-.329],[.166,.172],[.144,.393],[.016,.381],[-.025,.395],[-.166,.385],[-.181,.139]];
      ctx.save();ctx.translate(.023,.027);poly(shape,'#493632',null);ctx.restore();
      poly(shape,'#dcbc81',INK,.024);
      // An opaque narrow paper edge, a light face, and one turned corner.
      poly([[.151,-.316],[.166,-.327],[.160,.174],[.140,.380],[.125,.374]],'#af895b',null);
      poly([[-.156,-.368],[.099,-.373],[.144,-.325],[.129,.166],[.113,.350],[-.143,.357]],'#e6c990',null);
      poly([[.103,-.397],[.099,-.318],[.172,-.329]],'#f0d8a5',INK,.013);
      line([[-.147,.127],[-.053,.132],[.032,.126],[.137,.139]],'#b69970',.008);
      line([[-.14,.143],[.016,.143],[.128,.151]],'#eddaa9',.008);
      // A sparse fibre pattern remains legible at the actual 24–30 px width.
      [[-.135,-.29],[-.124,.24],[.12,-.15],[.086,.306]].forEach(([xx,yy],i)=>line([[xx,yy],[xx+.022,yy-.007-i*.002]],'#b49365',.008));
      const ink='#954c3e';
      // Three-stroke crown, central staff, paired branches, and a small seal.
      poly([[-.108,-.285],[-.063,-.265],[-.009,-.308],[.008,-.279],[.077,-.288],[.111,-.265],[.020,-.246],[-.055,-.248]],ink,null);
      line([[0,-.250],[-.014,-.145],[.023,-.099],[.007,.043],[-.027,.118],[.002,.219]],ink,.027);
      line([[-.092,-.178],[.078,-.173],[.056,-.137]],ink,.024);
      line([[-.079,-.096],[-.112,-.052],[-.032,-.031],[.087,-.071],[.102,-.020],[.045,.014]],ink,.022);
      line([[-.017,.056],[-.096,.108],[-.063,.161],[-.112,.204]],ink,.021);
      line([[.009,.062],[.095,.093],[.070,.157],[.106,.183]],ink,.021);
      poly([[-.069,.245],[.063,.244],[.061,.320],[-.073,.318]],null,ink,.016);
      line([[-.028,.263],[-.031,.300],[.030,.300],[.031,.269],[.007,.268],[.006,.291]],ink,.012);
      if(charge>0){
        // The ink catches a short warm highlight; no luminous outline or halo.
        ctx.globalAlpha*=Math.min(.82,charge);
        line([[-.005,-.236],[-.014,-.145],[.023,-.099],[.007,.043],[-.027,.118],[.002,.211]],'#f4dfb4',.012);
        line([[-.086,-.177],[.070,-.173]],'#f4dfb4',.009);
        line([[-.020,.273],[-.021,.291],[.022,.291]],'#f4dfb4',.008);
      }
      ctx.restore();
    }
    function talismanSplit(x,y,u,q,angle) {
      if(q<0||q>=1)return;
      const spread=ease(clamp(q/.75));
      // Two recognisable halves follow the same torn seam, instead of a cloud.
      for(let side=0;side<2;side++){
        ctx.save();ctx.globalAlpha*=Math.pow(1-q,1.25);ctx.translate(x+(side?1:-1)*u*.16*spread,y+(side?1:-1)*u*.15*spread+q*q*u*.10);ctx.rotate(angle+(side?1:-1)*spread*.38);
        ctx.beginPath();
        const seam=[[-.23,.025],[-.09,.007],[-.03,.046],[.039,.013],[.103,.039],[.23,.016]];
        const clip=side?[...seam,[.23,.46],[-.23,.46]]:[[-.23,-.46],[.23,-.46],...seam.slice().reverse()];
        clip.forEach(([xx,yy],i)=>i?ctx.lineTo(xx*u,yy*u):ctx.moveTo(xx*u,yy*u));ctx.closePath();ctx.clip();
        talismanPaper(0,0,u,1-q);ctx.restore();
      }
    }
    function unitPaperSilhouette(t,u,params,alpha) {
      ctx.save();ctx.globalAlpha*=alpha;
      const image=params.unitImage,ww=+params.unitWidth||u*1.12,hh=+params.unitHeight||u*1.15;
      if(image && typeof document!=='undefined'){
        if(tintSource!==image){
          tintSource=image;tintSurface=document.createElement('canvas');
          const iw=+(image.naturalWidth||image.videoWidth||image.width)||256,ih=+(image.naturalHeight||image.videoHeight||image.height)||256;
          tintSurface.width=Math.max(1,Math.min(512,iw));tintSurface.height=Math.max(1,Math.round(tintSurface.width*ih/iw));
          const tc=tintSurface.getContext('2d');
          try{tc.drawImage(image,0,0,tintSurface.width,tintSurface.height);tc.globalCompositeOperation='source-atop';tc.globalAlpha=.38;tc.fillStyle='#ae4f43';tc.fillRect(0,0,tintSurface.width,tintSurface.height);}catch(_){tintSurface=null;}
        }
        if(tintSurface){ctx.drawImage(tintSurface,t.x-ww*.5,t.y-hh*.55,ww,hh);ctx.restore();return;}
      }
      // Fallback is an anonymous original-unit silhouette, never a new zombie model.
      poly([[t.x-u*.48,t.y+u*.28],[t.x-u*.43,t.y-u*.2],[t.x-u*.28,t.y-u*.5],[t.x+u*.25,t.y-u*.5],[t.x+u*.44,t.y-u*.22],[t.x+u*.47,t.y+u*.28],[t.x+u*.20,t.y+u*.45],[t.x-u*.22,t.y+u*.45]],'#a95448',INK,2.5);
      line([[t.x-u*.3,t.y-u*.23],[t.x+u*.31,t.y-u*.23]],'#e4b29c',1.5);
      ctx.restore();
    }
    function legacyShield(t, u, p, magic = false) {
      const a=Math.min(1,p/.10)*(1-clamp((p-.84)/.16)),r=u*.38*(1+.12*Math.sin(clamp(p/.18)*Math.PI));
      ctx.save();ctx.globalAlpha*=a;
      const x=t.x+u*.58,y=t.y-u*.52;
      poly([[x-r*.65,y-r*.7],[x,y-r],[x+r*.65,y-r*.7],[x+r*.55,y+r*.27],[x,y+r*.8],[x-r*.55,y+r*.27]],magic?'#759ba9':PAPER,INK,3);
      poly([[x-r*.49,y-r*.57],[x,y-r*.78],[x+r*.49,y-r*.57],[x+r*.4,y+r*.18],[x,y+r*.55],[x-r*.4,y+r*.18]],null,magic?'#dfecdf':'#9b8a70',2);
      if(magic){bolt({x:x+r*.15,y:y-r*.5},{x:x-r*.14,y:y+r*.35},.45,8,'#e4e0c7');}
      else {line([[x,y-r*.45],[x,y+r*.3]],'#9b8a70',3);line([[x-r*.26,y-r*.06],[x+r*.26,y-r*.06]],'#9b8a70',3);}
      ctx.restore();
      if(p<.25)star(x,y,u*.43,clamp((p-.04)/.21),magic?'#bfd0c8':PAPER);
      ctx.save();ctx.globalAlpha*=a;
      const by=t.y-Math.min(70,h*.23),bw=u*1.1,bx=t.x;
      poly([[bx-bw*.5,by],[bx+bw*.5,by],[bx+bw*.5,by+7],[bx-bw*.5,by+7]],INK,null);
      const fill=ease(clamp(p/.22));
      poly([[bx-bw*.5+1.5,by+1.5],[bx-bw*.5+1.5+(bw-3)*fill,by+1.5],[bx-bw*.5+1.5+(bw-3)*fill,by+5.5],[bx-bw*.5+1.5,by+5.5]],magic?'#7ca8bb':PAPER,null);
      ctx.restore();
    }
    function shield(t,u,p,magic=false){
      if(spec.params?.statusBarsManaged)return;
      const bw=u*1.1,bx=t.x-bw*.5,by=t.y-Math.min(82,h*.25),q=ease(clamp(p/.22));
      ctx.save();ctx.globalAlpha*=Math.min(1,p/.1);
      ctx.fillStyle=INK;ctx.fillRect(bx,by,bw,9);
      ctx.fillStyle=magic?'#ae88cf':'#f0eeeb';ctx.fillRect(bx+2,by+2,(bw-4)*q,5);
      ctx.restore();
    }
    function skull(x,y,u,p) {
      const a=pulse(p,.03,.98);ctx.save();ctx.globalAlpha*=a;
      const y2=y-(1-ease(p))*u*.65;
      // Same soft paper-mask grammar as the revised raster troops. No anatomy.
      ctx.beginPath();ctx.moveTo(x-u*.32,y2+u*.18);
      ctx.bezierCurveTo(x-u*.54,y2+u*.08,x-u*.48,y2-u*.43,x,y2-u*.43);
      ctx.bezierCurveTo(x+u*.48,y2-u*.43,x+u*.54,y2+u*.08,x+u*.32,y2+u*.18);
      ctx.quadraticCurveTo(x+u*.27,y2+u*.38,x+u*.13,y2+u*.24);
      ctx.quadraticCurveTo(x,y2+u*.41,x-u*.13,y2+u*.24);
      ctx.quadraticCurveTo(x-u*.27,y2+u*.38,x-u*.32,y2+u*.18);
      ctx.closePath();ctx.fillStyle=PAPER;ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle=INK;
      for(const side of [-1,1]){ctx.beginPath();ctx.arc(x+side*u*.16,y2-u*.04,u*.036,0,Math.PI*2);ctx.fill();}
      ctx.beginPath();ctx.moveTo(x-u*.08,y2+u*.07);ctx.quadraticCurveTo(x,y2+u*.2,x+u*.08,y2+u*.07);ctx.strokeStyle=INK;ctx.lineWidth=1.5;ctx.stroke();
      ctx.restore();
    }
    function summonFallback(x,ground,u,type,local) {
      const rise=ease(clamp(local/.44)),lift=local<.44?u*.15*rise:u*.15*(1-ease(clamp((local-.44)/.20)));
      const yy=ground+u*.76-u*1.42*rise-lift;
      if(type==='soul-general'){
        // Armoured dao spirit: helmet, face and a broad curved blade, distinct from bare bones.
        poly([[x-u*.37,yy+u*.48],[x-u*.31,yy-u*.24],[x+u*.30,yy-u*.24],[x+u*.37,yy+u*.48],[x+u*.11,yy+u*.34],[x-u*.05,yy+u*.51],[x-u*.19,yy+u*.35]],'#8c8b9b',INK,2);
        poly([[x-u*.32,yy-u*.19],[x-u*.40,yy-u*.32],[x-u*.24,yy-u*.58],[x+u*.24,yy-u*.58],[x+u*.4,yy-u*.32],[x+u*.31,yy-u*.19]],'#698b8c',INK,2);
        poly([[x-u*.15,yy-u*.59],[x-u*.1,yy-u*.75],[x+u*.11,yy-u*.75],[x+u*.17,yy-u*.59]],'#c4ac7c',INK,1.5);
        line([[x-u*.2,yy-u*.04],[x-u*.03,yy-u*.02]],INK,2);line([[x+u*.03,yy-u*.02],[x+u*.19,yy-u*.04]],INK,2);
        poly([[x-u*.12,yy+u*.13],[x,yy+u*.35],[x+u*.13,yy+u*.13]],'#4b4144',INK,1.4);
        line([[x+u*.40,yy+u*.42],[x+u*.53,yy-u*.20]],'#a47b56',4);
        poly([[x+u*.53,yy-u*.21],[x+u*.71,yy-u*.58],[x+u*.72,yy-u*.16],[x+u*.61,yy+u*.07],[x+u*.49,yy+u*.07]],'#d0d0b9',INK,1.8);
      }else{
        skull(x,yy-u*.18,u*.73,.5);
        const mitten=(mx,my)=>{ctx.beginPath();ctx.ellipse(mx,my,u*.105,u*.095,-.2,0,Math.PI*2);ctx.fillStyle=PAPER;ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.5;ctx.stroke();};
        mitten(x-u*.24,yy+u*.25);mitten(x+u*.25,yy+u*.22);
        if(type==='skeleton-archer'){
          ctx.beginPath();ctx.moveTo(x+u*.45,yy-u*.42);ctx.quadraticCurveTo(x+u*.78,yy+u*.05,x+u*.45,yy+u*.5);ctx.strokeStyle=INK;ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#bfa174';ctx.lineWidth=2.5;ctx.stroke();
          line([[x+u*.45,yy-u*.42],[x+u*.45,yy+u*.5]],'#c5b795',1.4);
          mitten(x+u*.48,yy+u*.06);
          line([[x+u*.2,yy+u*.02],[x+u*.73,yy+u*.02]],INK,2);poly([[x+u*.85,yy+u*.02],[x+u*.68,yy-u*.06],[x+u*.68,yy+u*.09]],PAPER,INK,1);
        }else{
          line([[x+u*.28,yy+u*.37],[x+u*.37,yy-u*.21]],'#a78058',3);
          poly([[x+u*.37,yy-u*.21],[x+u*.43,yy-u*.47],[x+u*.49,yy-u*.17],[x+u*.40,yy+u*.10]],PAPER,INK,1.5);
        }
      }
    }
    function summonedUnit(x,ground,u,type,image,params,local) {
      const a=Math.min(1,local/.08)*(1-clamp((local-.93)/.07));
      if(a<=0)return;
      ctx.save();ctx.globalAlpha*=a;
      ctx.beginPath();ctx.rect(0,0,w,ground+1);ctx.clip();
      let imageDrawn=false;
      if(image){
        const iw=+(image.naturalWidth||image.videoWidth||image.width),ih=+(image.naturalHeight||image.videoHeight||image.height);
        if(iw>0&&ih>0){
          const scale=Math.min((+params.summonWidth||u*1.15)/iw,(+params.summonHeight||u*1.45)/ih),ww=iw*scale,hh=ih*scale;
          const flip=ease(clamp((local-.08)/.23)),sx=Math.max(.04,flip),pop=1+Math.sin(clamp((local-.27)/.18)*Math.PI)*.055;
          const lift=local<.32?Math.sin(flip*Math.PI)*u*.13:0;
          try{ctx.save();ctx.translate(x,ground-lift);ctx.scale(sx*pop,pop);ctx.drawImage(image,-ww*.5,-hh,ww,hh);ctx.restore();imageDrawn=true;}catch(_){}
        }
      }
      if(!imageDrawn)summonFallback(x,ground,u,type,local);
      ctx.restore();
    }
    function cracked(x,y,u,p,radial=true) {
      const a=pulse(p,.01,1);ctx.save();ctx.globalAlpha*=a;
      const n=radial?5:2;
      for(let i=0;i<n;i++){
        const angle=radial?i*Math.PI*2/n+.2:(i?Math.PI:0), end=u*(.5+ease(p)*1.3);
        const points=[[x,y]];
        for(let j=1;j<=5;j++){const d=j*end/5,off=(rand(i*13+j)-.5)*u*.4;points.push([x+Math.cos(angle)*d-Math.sin(angle)*off,y+Math.sin(angle)*d*.5+Math.cos(angle)*off*.4]);}
        line(points,INK,5);line(points,'#77533e',2);
        const mid=points[3];line([mid,[mid[0]+Math.cos(angle+.6)*u*.35,mid[1]+Math.sin(angle+.6)*u*.25]],INK,2);
      }
      ctx.restore();
    }
    function ribbons(t,u,p,strong=false) {
      const a=Math.min(1,p/.06)*(1-clamp((p-.90)/.10)),height=u*(strong?2.1:1.7),phase=Math.floor(p*48)/48*Math.PI*7;
      ctx.save();ctx.globalAlpha*=a;
      // A winding strip has a back and front face. Broken, tapered strips avoid stacked oval hoops.
      const runs=[];let run=[],side=null;
      for(let j=0;j<=132;j++){
        const q=j/132,angle=q*Math.PI*6+phase,front=Math.cos(angle)>0,rr=u*(.17+q*.65);
        const pt={x:t.x+Math.sin(angle)*rr,y:t.y+u*.38-q*height,angle,q,j};
        if(side!==null&&front!==side){run.push(pt);runs.push({points:run,front:side});run=[pt];}else run.push(pt);
        side=front;
      }
      if(run.length>1)runs.push({points:run,front:side});
      for(const front of [false,true])for(const r of runs.filter(r=>r.front===front)){
        const left=[],right=[],n=r.points.length;
        r.points.forEach((pt,k)=>{const before=r.points[Math.max(0,k-1)],after=r.points[Math.min(n-1,k+1)],dx=after.x-before.x,dy=after.y-before.y,len=Math.max(1,Math.hypot(dx,dy)),taper=Math.sin((k+.5)/n*Math.PI),width=u*(front?.105:.033)*taper*(.7+pt.q*.45)*(1+(rand(pt.j)-.5)*.19);left.push([pt.x-dy/len*width,pt.y+dx/len*width]);right.unshift([pt.x+dy/len*width,pt.y-dx/len*width]);});
        ctx.save();ctx.globalAlpha*=front?1:.55;poly([...left,...right],front?(Math.floor(r.points[0].q*6)%2?'#bec0a6':'#829b94'):'#84928a',INK,front?1.4:.6);ctx.restore();
      }
      for(let i=0;i<5;i++){const angle=phase+i*1.7,q=rand(i+3),rr=u*(.55+q*.46);leaf(t.x+Math.cos(angle)*rr,t.y+u*.28-q*height,u*.055,angle,'#bcb38e');}
      for(let i=0;i<4;i++){const ang=p*14+i*1.7,rr=u*(.7+rand(i)*.4);line([[t.x+Math.cos(ang)*rr,t.y-u*.6+Math.sin(ang)*u*.3],[t.x+Math.cos(ang+.18)*rr,t.y-u*.6+Math.sin(ang+.18)*u*.3]],'#a9b5a2',1.5);}
      ctx.restore();
    }
    function clearLayers() {
      for(const surface of [ctx,back]){
        if(!surface)continue;
        surface.setTransform(dpr,0,0,dpr,0,0);
        surface.clearRect(0,0,w,h);
      }
    }
    function drawStaffCast(g) {
      const {staff,unit:u,params} = g;
      if(!staff || progress<staff.lift)return;
      const charging = progress<staff.release;
      const elapsed = (progress-staff.release)*duration/1000;
      if(!charging && elapsed>=.125)return;
      const q=charging ? ease((progress-staff.lift)/(staff.release-staff.lift)) : clamp(elapsed/.125);
      const {x,y}=charging ? g.chargeTip : g.releaseTip;
      const tone=family==='heal'?'#c0cf93':family==='revive'?'#b4d3d6':params.staffCast.tone;
      const r=u*(charging?.045+.115*q:.20+.075*q);
      ctx.save();
      ctx.globalAlpha=charging?clamp(q*2):1-q;
      poly([[x-r,y],[x-r*.29,y-r*.27],[x,y-r*1.19],[x+r*.27,y-r*.27],[x+r,y],
        [x+r*.25,y+r*.27],[x,y+r*1.14],[x-r*.27,y+r*.23]],tone,INK,1.15);
      poly([[x-r*.42,y],[x,y-r*.67],[x+r*.22,y],[x,y+r*.32]],'#f5e6c2',null);
      for(let i=0;i<3;i++){
        const a=i*2.13-.65+q*.7, distance=u*(charging?.30-q*.15:.17+.28*q);
        const dx=x+Math.cos(a)*distance, dy=y+Math.sin(a)*distance, size=u*(.026+.012*(i%2));
        poly([[dx-size,dy],[dx,dy-size],[dx+size,dy],[dx,dy+size]],i===1?'#f5e6c2':tone,null);
      }
      ctx.restore();
    }
    function draw() {
      clearLayers();
      if(!active)return;
      const p=progress,g=geometry(),s=g.source,t=g.target,u=g.unit,targets=g.targets;
      if(windTracking&&!windTracking.hasTarget)return;
      drawStaffCast(g);
      const damage = String(g.params.damage ?? g.params.value ?? 24);
      const art=g.params.generatedSprites;
      if(art){
        if(g.params.artRevision==='v015'){
          window.S1PaperFX.draw({family,g,p,seconds:duration/1000,w,h,art,ctx,back:back||ctx,sprite,number,contactTimes,summonedUnit,unitPaperSilhouette});
          if(g.params.combatHit)drawCombatHit(g,duration/1000,art);
          return;
        }
        if(family==='rock-prison')drawRockPrison(g,duration/1000,art);
        else if(family==='heal')drawGeneratedHeal(g,art);
        else {
          drawGeneratedContact(g,duration/1000,art);
          if(g.params.combatHit)drawCombatHit(g,duration/1000,art);
          else feedback(t,p,'−'+damage,PAPER,contactTimes(family,g.params,duration/1000)[0]);
        }
        return;
      }
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
      switch(family){
        case 'resource-place': {
          const landing=ease(clamp(p/.43)),unfold=ease(clamp((p-.31)/.42));
          const x=lerp(s.x,t.x,landing),y=lerp(s.y-u*.7,t.y,landing)-Math.sin(landing*Math.PI)*u*.4;
          const half=u*(.18+unfold*.82),depth=u*(.12+unfold*.35),a=pulse(p,0,1);
          ctx.save();ctx.globalAlpha=a;
          poly([[x-half,y],[x,y-depth],[x+half,y],[x,y+depth]],'#c4b18a',INK,2);
          poly([[x-half,y],[x,y+depth],[x+half,y],[x+half,y+u*.08],[x,y+depth+u*.08],[x-half,y+u*.08]],'#92714f',INK,1.5);
          line([[x-half*.7,y],[x,y+depth*.65],[x+half*.7,y]],'#8f7958',1.3);
          if(unfold>.1){
            const kind=String(g.params.resourceType||g.params.resource||'farmland');
            if(kind==='farmland'){for(let i=0;i<5;i++)wheat(x+(i-2)*u*.27,y+u*.12,u*.36,unfold);}
            else if(kind==='granary'){
              poly([[x-u*.34,y],[x-u*.34,y-u*.38*unfold],[x+u*.34,y-u*.38*unfold],[x+u*.34,y+u*.12],[x,y+u*.2]],'#b29166',INK,1.7);
              poly([[x-u*.43,y-u*.3*unfold],[x,y-u*.64*unfold],[x+u*.42,y-u*.3*unfold],[x,y-u*.15*unfold]],'#d1ab64',INK,1.7);
              line([[x-u*.12,y+u*.12],[x-u*.12,y-u*.18*unfold],[x+u*.1,y-u*.18*unfold],[x+u*.1,y+u*.14]],INK,1.5);
            }else for(let i=0;i<3;i++)line([[x-u*.5+i*u*.3,y-u*.08],[x-u*.25+i*u*.3,y+u*.08]],'#8b7152',1.8);
          }
          ctx.restore();if(p>.3)ring(t.x,t.y+u*.14,u*(.35+unfold*.9),pulse(p,.28,.85)*.65,'#c2b18b');
          feedback(t,p,'放置',PAPER,.49);break;
        }
        case 'harvest': {
          const field=point(g.params.harvestSource,s),ui=point(g.params.coinUI,{x:w*.86,y:h*.16});
          const cut=clamp((p-.08)/.26);
          if(p<.4){ctx.save();ctx.globalAlpha=1-cut;for(let i=0;i<4;i++)wheat(field.x+(i-1.5)*u*.28,field.y+u*.3,u*.62);ctx.restore();}
          if(p>.08&&p<.38){const q=(p-.08)/.3;ctx.save();ctx.globalAlpha=Math.sin(q*Math.PI);line([[field.x-u*.8+q*u*.4,field.y+u*.1],[field.x+u*.55+q*u*.2,field.y-u*.1]],INK,5);line([[field.x-u*.8+q*u*.4,field.y+u*.1],[field.x+u*.55+q*u*.2,field.y-u*.1]],PAPER,2);ctx.restore();}
          if(p>.18&&p<.56)shards(field.x,field.y,u,clamp((p-.18)/.38),8,'#d8b565',.8);
          for(let i=0;i<6;i++){const start=.28+i*.045,end=start+.36,q=clamp((p-start)/.36);if(p<start||p>end)continue;
            const xx=lerp(field.x+(rand(i+4)-.5)*u,ui.x,ease(q)),yy=lerp(field.y,ui.y,ease(q))-Math.sin(q*Math.PI)*u*.85;coin(xx,yy,u*.65,1-q*.25);}
          if(p>.89){const q=clamp((p-.89)/.11);ring(ui.x,ui.y,u*(.25+q*.36),1-q,'#e0bd77');number(ui.x,Math.max(20,ui.y-u*.5),`+${g.params.amount??g.params.coins??g.params.value??'金币'}`,PAPER,Math.sin(q*Math.PI));}
          break;
        }
        case 'camp-deploy': {
          const merge=g.params.mode!=='deploy',q=ease(clamp(p/.45)),a=pulse(p,0,1);
          ctx.save();ctx.globalAlpha=a;
          if(p<.48){
            card(lerp(s.x,t.x,q),lerp(s.y-u*.4,t.y,q),u*.65,-.15*(1-q),'#c6aa82','营');
            if(merge)card(lerp(t.x+u*1.45,t.x,q),t.y-u*.25*(1-q),u*.65,.15*(1-q),'#c6aa82','营');
          }
          if(p>.35){const fold=ease(clamp((p-.35)/.32)),ww=u*(.35+fold*.63),dd=u*(.18+fold*.25);
            poly([[t.x-ww,t.y],[t.x,t.y-dd],[t.x+ww,t.y],[t.x,t.y+dd]],'#bc9266',INK,2.4);
            poly([[t.x-ww,t.y],[t.x,t.y+dd],[t.x+ww,t.y],[t.x+ww,t.y+u*.1],[t.x,t.y+dd+u*.1],[t.x-ww,t.y+u*.1]],'#8a5b42',INK,1.4);
            line([[t.x,t.y+u*.04],[t.x,t.y-u*.95*fold]],INK,3);
            poly([[t.x,t.y-u*.95*fold],[t.x+u*.65*fold,t.y-u*.86*fold],[t.x+u*.48*fold,t.y-u*.56*fold],[t.x,t.y-u*.6*fold]],'#a15f4f',INK,1.7);
            if(merge)poly([[t.x-ww*.86,t.y],[t.x,t.y-dd*.82],[t.x+ww*.86,t.y],[t.x,t.y+dd*.82]],null,'#dbbb79',2.2);
          }ctx.restore();
          if(p>.42)shards(t.x,t.y,u,clamp((p-.42)/.58),6,'#c7b17f',.9);
          feedback(t,p,g.params.level?`Lv.${g.params.level}`:merge?'合并升级':'部署兵营',PAPER,.51);break;
        }
        case 'seed-draw': {
          const a=pulse(p,0,1),fan=ease(clamp((p-.25)/.45));ctx.save();ctx.globalAlpha=a;
          card(s.x,s.y,u*.93,-.08,'#cfb588','引');
          for(let i=0;i<3;i++){
            const angle=(i-1)*.24,x=lerp(s.x,t.x+(i-1)*u*.61,fan),y=lerp(s.y,t.y+Math.abs(i-1)*u*.12,fan);
            card(x,y,u*.56,angle,'#b5a695','');
            ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.ellipse(0,-u*.07,u*.13,u*.16,0,0,Math.PI*2);ctx.fillStyle='#746c63';ctx.fill();
            line([[-u*.14,u*.15],[u*.14,u*.15]],'#746c63',3);ctx.restore();
          }
          ctx.restore();
          if(p>.46&&p<.9){ctx.save();ctx.globalAlpha=pulse(p,.46,.9);rune(t.x,t.y-u*.67,u*.45,'#d3b16c');ctx.restore();}
          feedback(t,p,'构筑入口',PAPER,.5);break;
        }
        case 'slash': {
          slashMark(t.x,t.y,u,(p-.25)/.20,-.77);
          star(t.x,t.y,u*.72,(p-.30)/.18,'#e8c98e');
          shards(t.x,t.y,u,(p-.30)/.29,5,color,.75);feedback(t,p,'−'+damage,PAPER,.30);break;
        }
        case 'thrust':
        case 'arrow': {
          const hit=family==='thrust'?.32:.44,flight=clamp((p-.13)/(hit-.13)),x=lerp(s.x,t.x,flight),y=lerp(s.y,t.y,flight),ang=Math.atan2(t.y-s.y,t.x-s.x);
          if(family==='arrow'&&p>=.13&&p<hit){ctx.save();ctx.translate(x,y);ctx.rotate(ang);
            const len=u*.72;
            line([[-len,0],[0,0]],INK,5);line([[-len,0],[0,0]],'#af8655',2.5);
            poly([[u*.24,0],[-u*.13,-u*.12],[-u*.06,0],[-u*.13,u*.12]],PAPER,INK,1.5);
            poly([[-len,0],[-len-u*.15,-u*.12],[-len+u*.1,-u*.1],[-len+u*.18,0],[-len+u*.1,u*.1],[-len-u*.15,u*.12]],'#c8b897',INK,1);
            line([[-len-u*.35,u*.06],[-len-u*.18,u*.06]],'#d6c49c',1.4);
            ctx.restore();}
          if(family==='thrust')drawThrustTrace(s,t,u,p,.32,.06,.10,.94);
          star(t.x,t.y,u*.63,(p-hit)/.18);shards(t.x,t.y,u,(p-hit)/.25,4,color,.6);feedback(t,p,'−'+damage,PAPER,hit);break;
        }
        case 'horse-charge': {
          // Ordinary physical cavalry attack; no new dash or lightning mechanic.
          const dx=t.x-s.x,dy=t.y-s.y,len=Math.max(1,Math.hypot(dx,dy)),nx=dx/len,ny=dy/len;
          for(let i=0;i<3;i++)puff(s.x-nx*u*(.3+i*.23),s.y+u*.6-ny*u*.2,u*.6,(p-.13-i*.04)/.32,'#b6a282');
          drawThrustTrace(s,t,u,p,.36,.09,.14,1.54);
          star(t.x,t.y,u*.76,(p-.36)/.18,'#dec28c');shards(t.x,t.y,u,(p-.36)/.28,6,color,.85);feedback(t,p,'−'+damage,PAPER,.36);break;
        }
        case 'smash': {
          slashMark(t.x,t.y-u*.1,u*.9,(p-.27)/.18,1.32,'#d9c6a1');
          star(t.x,t.y,u*.95,(p-.33)/.22,'#e9c98d');shards(t.x,t.y,u,(p-.33)/.30,7,'#bda27b',.9);
          puff(t.x-u*.30,t.y+u*.48,u*.65,(p-.35)/.29);puff(t.x+u*.28,t.y+u*.48,u*.55,(p-.37)/.29);
          feedback(t,p,'−'+damage,PAPER,.33);break;
        }
        case 'heal': {
          const tt=g.params.atSource===true?s:t;
          for(let i=0;i<5;i++){
            const q=(p-.09-i*.08)/.47;if(q<0||q>=1)continue;
            const xx=tt.x+(rand(i+3)-.5)*u*1.23,yy=tt.y+u*.38-ease(q)*u*1.25;
            ctx.save();ctx.globalAlpha=Math.min(1,q*8,(1-q)*5);ctx.translate(xx,yy);ctx.rotate((i%2?1:-1)*.07);const rr=u*(.085+Math.sin(q*Math.PI)*.025);
            poly([[-rr*.35,-rr*1.2],[rr*.35,-rr*1.2],[rr*.35,-rr*.35],[rr*1.12,-rr*.35],[rr*1.12,rr*.35],[rr*.35,rr*.35],[rr*.35,rr*1.12],[-rr*.35,rr*1.12],[-rr*.35,rr*.35],[-rr*1.12,rr*.35],[-rr*1.12,-rr*.35],[-rr*.35,-rr*.35]],i%2?'#abc18d':'#d7dfb0',INK,.8);ctx.restore();
          }
          for(let i=0;i<3;i++)wisp({x:tt.x+(i-1)*u*.55,y:tt.y+u*.54},{x:tt.x+(i-1)*u*.32,y:tt.y-u*.68},u,(p-.08-i*.045)/.55,'#a4b88c',(i-1)*u*.24);
          feedback(tt,p,'+'+String(g.params.heal ?? g.params.value ?? 80),'#d0e4b2',.19);break;
        }
        case 'revive': {
          // The caster consumes another eligible unit's corpse; that exact unit rises in red.
          // This does not implement a zombie self-revival or a generic healing spell.
          const rise=ease(clamp((p-.13)/.42)),a=Math.min(1,p/.08);
          const corpse={x:t.x,y:t.y+u*.38};
          ctx.save();ctx.globalAlpha=a*(1-clamp((p-.12)/.35));
          poly([[corpse.x-u*.5,corpse.y-u*.12],[corpse.x+u*.42,corpse.y-u*.14],[corpse.x+u*.53,corpse.y+u*.1],[corpse.x-u*.41,corpse.y+u*.13]],'#8c766b',INK,2);
          ctx.restore();
          for(let i=0;i<3;i++){const local=clamp((p-i*.05)/.39);ctx.save();ctx.globalAlpha=pulse(p,i*.05,.43);const xx=lerp(s.x,t.x,local),yy=lerp(s.y,t.y,local)-Math.sin(local*Math.PI)*u*.5;rune(xx,yy,u*.38,'#baa6b5');ctx.restore();}
          const center={x:t.x,y:t.y+(1-rise)*u*.34};
          unitPaperSilhouette(center,u,g.params,a*rise*.9);
          ring(t.x,t.y+u*.42,u*(.45+rise*.28),a*.7,'#ad6657');
          if(p>.36)shield(center,u,Math.min(.65,clamp((p-.36)/.44)),true);
          if(p>.58&&!g.params.statusBarsManaged){number(t.x,Math.max(32,t.y-(+g.params.unitHeight||u*1.15)*.61),`${g.params.unitName||'原单位'} Lv.${g.params.unitLevel||1}`,PAPER,1,13);number(t.x,Math.max(15,t.y-(+g.params.unitHeight||u*1.15)*.82),`${g.params.reviveHealthPercent||30}% 生命 · 魔盾 ${g.params.magicShield||80}`,'#b9c7c9',1,12);}
          feedback(t,p,'借尸还魂',PAPER,.31);break;
        }
        case 'vampire': {
          slashMark(t.x,t.y,u*.7,(p-.15)/.17,-.62,'#c4947d');star(t.x,t.y,u*.5,(p-.2)/.15,'#c07866');
          for(let i=0;i<4;i++)wisp(t,s,u,(p-.25-i*.04)/.44,i%2?'#b66859':'#d59b7c',(i-1.5)*u*.28);
          if(p>.66)star(s.x,s.y-u*.28,u*.4,(p-.66)/.16,'#dab58f');
          feedback(t,p,'−'+damage,PAPER,.20);feedback(s,p,'+'+String(g.params.heal??12),'#cad8ab',.69);break;
        }
        case 'magic-projectile': {
          const start=g.releaseTip||s, release=g.staff?.release??.15;
          const q=clamp((p-release)/(.42-release)),x=lerp(start.x,t.x,q),y=lerp(start.y,t.y,q)-Math.sin(q*Math.PI)*u*.25;
          if(p>=release&&p<.42){wisp(start,t,u,q,'#b1a4b6',u*.25);ctx.save();ctx.translate(x,y);ctx.rotate(q*3-.3);rune(0,0,u*.49,'#c9b8bd');ctx.restore();}
          star(t.x,t.y,u*.75,(p-.42)/.21,'#c5b8c9');shards(t.x,t.y,u,(p-.42)/.30,5,'#a591ad',.65);feedback(t,p,'−'+damage,'#dfd6e5',.42);break;
        }
        case 'physical-reduction': {
          const a=pulse(p,.02,.96),q=ease(clamp(p/.5));ctx.save();ctx.globalAlpha=a;
          for(let i of [-1,1])poly([[t.x+i*u*.48,t.y-u*.4],[t.x+i*u*.68,t.y-u*.22],[t.x+i*u*.60,t.y+u*.28],[t.x+i*u*.42,t.y+u*.13]],'#c4ad82',INK,2);
          if(p>.2&&p<.65){const xx=t.x+u*(.95-q*.45);line([[xx,t.y-u*.15],[xx+u*.18,t.y-u*.23],[xx+u*.28,t.y-u*.08]],PAPER,3);}
          ctx.restore();feedback(t,p,'物伤降低',PAPER,.24);break;
        }
        case 'armor-break': {
          const a=pulse(p,.03,.98),q=ease(clamp((p-.15)/.55)),yy=t.y-u*.98;ctx.save();ctx.globalAlpha=a;
          poly([[t.x-u*.32-q*u*.23,yy-u*.3],[t.x-q*u*.23,yy-u*.4],[t.x-u*.06-q*u*.23,yy],[t.x+u*.04-q*u*.23,yy+u*.08],[t.x-u*.22-q*u*.23,yy+u*.28]],'#a88e73',INK,2);
          poly([[t.x+u*.02+q*u*.23,yy-u*.38],[t.x+u*.32+q*u*.23,yy-u*.3],[t.x+u*.22+q*u*.23,yy+u*.28],[t.x+u*.04+q*u*.23,yy+u*.08],[t.x-u*.03+q*u*.23,yy]],'#a88e73',INK,2);
          line([[t.x+u*.07,yy-u*.34],[t.x-u*.03,yy-u*.09],[t.x+u*.09,yy],[t.x-u*.04,yy+u*.22]],'#d5b48b',2);
          const stacks=Math.min(10,Math.max(1,Math.round(+g.params.stacks||1)));number(t.x+u*.51,yy+u*.14,String(stacks),'#e2b7a0',1);
          ctx.restore();feedback(t,p,'护甲↓',PAPER,.25);break;
        }
        case 'magic-resistance': {
          const a=pulse(p,.12,.82),xx=t.x+u*.53,yy=t.y-u*.34;ctx.save();ctx.globalAlpha=a;rune(xx,yy,u*.62,'#d4b16d');
          if(p>.22){const q=clamp((p-.22)/.55);for(let i=0;i<4;i++){const x=xx+q*u*.68+(rand(i)-.5)*u*.3,y=yy+(i-1.5)*u*.16;leaf(x,y,u*.06,.5,'#d9bd83');}}
          ctx.restore();feedback(t,p,'法伤降低',PAPER,.31);break;
        }
        case 'slow': {
          const a=pulse(p,.04,.98),yy=t.y-u*1.02;ctx.save();ctx.globalAlpha=a;
          poly([[t.x-u*.25,yy-u*.28],[t.x+u*.25,yy-u*.28],[t.x+u*.21,yy+u*.24],[t.x-u*.21,yy+u*.24]],'#9fa99a',INK,1.7);
          line([[t.x,yy-u*.17],[t.x,yy+u*.03]],INK,2);poly([[t.x,yy+u*.16],[t.x-u*.10,yy],[t.x+u*.10,yy]],INK,null);
          for(let i=0;i<3;i++){const x=t.x-u*(.62+i*.22)-p*u*.15,y=t.y+u*(.2+i*.08);ctx.globalAlpha=a*(.43-i*.1);poly([[x-u*.24,y],[x+u*.15,y-u*.07],[x+u*.12,y+u*.05],[x-u*.28,y+u*.04]],'#8b9d99',INK,.8);}
          ctx.restore();feedback(t,p,'减速',PAPER,.28);break;
        }
        case 'stun': {
          if(g.params.targetType==='camp'||g.params.isCamp===true)break;
          const a=pulse(p,.03,.98),yy=t.y-u*1.12;ctx.save();ctx.globalAlpha=a;
          arc(t.x,yy,u*.44,'#97866a',1.7,.25);
          for(let i=0;i<3;i++){const angle=p*Math.PI*3+i*Math.PI*2/3,x=t.x+Math.cos(angle)*u*.45,y=yy+Math.sin(angle)*u*.12;star(x,y,u*.24,.5,'#dbb86d');}
          ctx.restore();feedback(t,p,'眩晕',PAPER,.27);break;
        }
        case 'armor':
        case 'summon-buff': {
          const a=pulse(p,.04,.98);ctx.save();ctx.globalAlpha=a;const xx=t.x,yy=t.y-u*.65;
          if(family==='armor'){
            for(let i=-1;i<=1;i++)poly([[xx+i*u*.25-u*.16,yy-u*.25],[xx+i*u*.25+u*.16,yy-u*.25],[xx+i*u*.25+u*.13,yy+u*.25],[xx+i*u*.25-u*.13,yy+u*.25]],'#b8ad94',INK,2);
            line([[xx-u*.35,yy],[xx+u*.35,yy]],PAPER,2);
          }else{
            poly([[xx-u*.2,yy-u*.35],[xx+u*.2,yy-u*.35],[xx+u*.16,yy+u*.3],[xx-u*.16,yy+u*.3]],'#d2ac68',INK,2);
            line([[xx,yy+u*.13],[xx,yy-u*.15]],INK,2);poly([[xx,yy-u*.28],[xx+u*.1,yy-u*.1],[xx-u*.1,yy-u*.1]],INK,null);
          }ctx.restore();if(p<.3)star(xx,yy,u*.48,(p-.06)/.24,'#d4ba83');feedback(t,p,family==='armor'?'护甲↑':'攻击↑',PAPER,.2);break;
        }
        case 'physical-shield':shield(t,u,p,false);break;
        case 'lightning-shield':shield(t,u,p,true);break;
        case 'reflect': {
          legacyShield(s,u,p,true);
          if(p>.24&&p<.32)bolt(t,s,.8,3,'#b9c7c9');
          if(p>.54&&p<.63)bolt(s,t,.9,11,'#95b4bc');
          star(s.x,s.y,u*.55,(p-.28)/.16,PAPER);star(t.x,t.y,u*.7,(p-.57)/.18,PAPER);
          feedback(t,p,'反弹',PAPER,.57);break;
        }
        case 'lightning': {
          if(p>=.235&&p<.35){const q=(p-.235)/.115;ctx.save();ctx.globalAlpha=q<.63?1:.48;
            bolt({x:t.x-u*.12,y:Math.max(10,t.y-u*2.1)},t,1.1,43+Math.floor(q*3),'#bac9c0');ctx.restore();}
          star(t.x,t.y,u*.8,(p-.27)/.20,'#e3dab9');shards(t.x,t.y,u,(p-.27)/.27,5,'#aab4a4',.6);
          feedback(t,p,'−'+damage,PAPER,.27);break;
        }
        case 'lightning-chain': {
          const pts=[s,...targets.slice(0,3)];
          for(let i=0;i<pts.length-1;i++){const hit=.18+i*.16,start=hit-.025,q=(p-hit)/.17;
            if(p>=start&&p<hit+.085){ctx.save();ctx.globalAlpha=p<hit+.045?1:.55;bolt(pts[i],pts[i+1],1,i*5+Math.floor(p*30),color);ctx.restore();}
            star(pts[i+1].x,pts[i+1].y,u*.62,q,PAPER);shards(pts[i+1].x,pts[i+1].y,u,q,3,'#a8b8aa',.55);feedback(pts[i+1],p,'−'+damage,PAPER,hit);}
          break;
        }
        case 'tornado': {
          const seconds=duration/1000;
          const life=g.params.castDuration||seconds;
          if(p*seconds<life)ribbons(t,u,p*seconds/life);
          contactTimes(family,g.params,seconds).forEach(hit=>{
            const age=(p-hit)*seconds;
            if(age>=0&&age<.26)number(t.x,t.y-u-age*24,'−'+damage,PAPER,Math.sin(age/.26*Math.PI));
          });
          break;
        }
        case 'storm-vortex': {
          ribbons(t,u,p,true);contactTimes(family,g.params,duration/1000).forEach((hit,i)=>{const elapsed=(p-hit)*duration/1000,dst=t;if(elapsed>=0&&elapsed<.11){bolt({x:t.x+(rand(i+9)-.5)*u*.8,y:t.y-u*2.1},dst,1,i+9,'#b0a5bb');}star(dst.x,dst.y,u*.6,elapsed/.18);});
          feedback(t,p,'雷龙卷',PAPER,.36);break;
        }
        case 'summon':
        case 'soul-guard': {
          const n=clamp(Math.round(+g.params.count||1),1,3),type=['soul-general','skeleton-warrior','skeleton-archer'].includes(g.params.summonType)?g.params.summonType:family==='soul-guard'?'soul-general':'skeleton-warrior';
          const gap=+g.params.summonGap||u*1.23,half=+(g.params.summonWidth||u*1.15)*.54;
          const centerX=clamp(t.x,half+(n-1)*gap/2+10,w-half-(n-1)*gap/2-10),ground=t.y+u*.42;
          for(let k=0;k<n;k++){
            const x=centerX+(k-(n-1)/2)*gap,local=clamp((p-k*.035)/(1-k*.035));
            if(local<.35){ctx.save();ctx.translate(x,ground-u*.52);ctx.scale(Math.max(.04,1-local/.35),1);card(0,0,u*.93,-.06,'#b3a18b','');ctx.restore();}
            const image=Array.isArray(g.params.summonImage)?g.params.summonImage[k]:g.params.summonImage;
            summonedUnit(x,ground,u,type,image,g.params,local);
            puff(x-u*.32,ground,u*.58,(local-.23)/.23,'#b3a18b');puff(x+u*.3,ground,u*.52,(local-.25)/.22,'#b3a18b');
            shards(x,ground-u*.8,u,(local-.24)/.22,4,type==='soul-general'?'#b4a3b9':PAPER,.7);
          }
          const label=type==='soul-general'?'魂将现身':type==='skeleton-archer'?'骷髅弓手现身':'骷髅战士现身';
          feedback(t,p,`${label}${n>1?' ×'+n:''}`,PAPER,.32);break;
        }
        case 'bone-host': {
          for(let i=0;i<3;i++){const x=t.x+(i-1)*u*.85,local=clamp((p-i*.1)/.8);ring(x,t.y+u*.45,u*.37,pulse(local,0,1),'#b5b0a0');skull(x,t.y-u*.05,u*.7,local);}
          feedback(t,p,'骷髅助战',PAPER,.42);break;
        }
        case 'quake': {
          const center={x:t.x,y:t.y+u*.3},q=(p-.28)/.42;
          if(q>=0&&q<1){for(let i=0;i<4;i++){const xx=center.x+(i%2?1:-1)*u*.65,yy=center.y+(i<2?-1:1)*u*.3;cracked(xx,yy,u*.43,q);puff(xx,yy,u*.8,q,'#ab9577');}shards(center.x,center.y,u,q,9,'#b59b76',1.6);}
          star(t.x,t.y,u*.7,(p-.28)/.10,'#d9b784');feedback(t,p,'−'+damage,PAPER,.28);break;
        }
        case 'fissure': {
          const q=ease(clamp(p/.72)),dx=t.x-s.x,dy=t.y-s.y;
          const pts=[];for(let i=0;i<=8;i++){const f=i/8*q;pts.push([s.x+dx*f,s.y+dy*f+(rand(i*5)-.5)*u*.28]);}
          ctx.save();ctx.globalAlpha=pulse(p,0,1);line(pts,INK,9);line(pts,'#b1845c',4);
          pts.forEach((pt,i)=>{if(i>1&&i%2===0)line([pt,[pt[0]+u*.19,pt[1]-u*.3],[pt[0]+u*.13,pt[1]-u*.41]],INK,2.2);});ctx.restore();
          if(p>.3)shards(lerp(s.x,t.x,q),lerp(s.y,t.y,q),u,clamp((p-.3)/.65),10,'#b99e75',.9);feedback(t,p,'−'+damage,PAPER,.47);break;
        }
        case 'thunderstorm': {
          contactTimes(family,g.params,duration/1000).forEach((hit,i)=>{const elapsed=(p-hit)*duration/1000,q=elapsed/.20;
            const dst=targets[i%targets.length];if(elapsed>=0&&elapsed<.11)bolt({x:dst.x-u*.15,y:Math.max(12,dst.y-u*2.2)},dst,1,i*9,'#aca0b9');star(dst.x,dst.y,u*.65,q);shards(dst.x,dst.y,u,q,3,'#a99bb1',.45);});
          feedback(t,p,'−'+damage,PAPER,.38);break;
        }
        case 'talisman-burst': {
          const pts=targets.slice(0,Math.min(3,+g.params.targetCount||3));
          const seconds=duration/1000,trigger=contactTimes(family,g.params,seconds)[0],elapsed=p*seconds,delay=trigger*seconds;
          pts.forEach((dst,i)=>{
            const x=dst.x,y=dst.y-u*.34,angle=-.075+i*.065,size=u*.88;
            if(p<trigger){
              const settle=ease(clamp(elapsed/.14)),charge=clamp((elapsed-(delay-.22))/.22);
              ctx.save();ctx.globalAlpha=clamp(elapsed/.07);ctx.translate(x,y-u*.12*(1-settle));ctx.rotate(angle+Math.sin(elapsed*13+i)*.026*(1-charge));ctx.scale(.83+.17*settle,.70+.30*settle);
              talismanPaper(0,0,size,charge);
              if(charge>.45){ctx.globalAlpha*=charge;line([[-size*.24,-size*.29],[-size*.30,-size*.34]],PAPER,1.2);line([[size*.24,-size*.24],[size*.30,-size*.29]],PAPER,1.2);}
              ctx.restore();
            }
            if(p>=trigger){const after=(p-trigger)*seconds;
              // The paper is the blast source. No incoming overhead strike: all motion travels outward.
              const radius=+g.params.radiusPixels||u*1.9,cx=x,cy=y;
              talismanSplit(x,y,size,after/.22,angle);
              if(after<.13){
                const q=clamp(after/.13),rr=u*(.24+ease(q)*.60),shape=[];
                for(let j=0;j<20;j++){const a=j*Math.PI/10,r=rr*(j%2?.39:.78+rand(j+i*7)*.30);shape.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r*.82]);}
                ctx.save();ctx.globalAlpha=1-q*.85;poly(shape,'#d1a55d',INK,1.4);
                poly(shape.map(([px,py])=>[cx+(px-cx)*.53,cy+(py-cy)*.53]),PAPER,null);ctx.restore();
              }
              if(after<.30){
                const q=clamp(after/.24),reach=radius*ease(q);
                ctx.save();ctx.globalAlpha=Math.pow(1-clamp(after/.30),.75);
                // Broken, angular pressure front. Short pale lightning slips point away from the paper.
                for(let j=0;j<8;j++){
                  const a=j*Math.PI/4+.14,dx=Math.cos(a),dy=Math.sin(a),nx=-dy,ny=dx;
                  const inner=Math.max(u*.22,reach-u*.25),tip=reach+u*.10;
                  line([[cx+dx*inner,cy+dy*inner],[cx+dx*(reach-u*.09)+nx*u*.06,cy+dy*(reach-u*.09)+ny*u*.06],[cx+dx*(reach-u*.04)-nx*u*.045,cy+dy*(reach-u*.04)-ny*u*.045],[cx+dx*tip,cy+dy*tip]],j%3?PAPER:'#bf8f4e',j%3?1.8:2.5);
                }
                for(let j=0;j<3;j++){
                  const points=[];for(let k=0;k<6;k++){const a=j*2.1+.18+k*.20,r=reach*(.96+rand(j*8+k)*.055);points.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}
                  line(points,'#d1b47c',1.5);
                }
                ctx.restore();
              }
              if(after<.40){
                const q=clamp(after/.40),travel=ease(clamp(after/.25));
                ctx.save();ctx.globalAlpha=1-q;
                for(let j=0;j<9;j++){const a=j*2.399+i*.23,d=radius*(.45+rand(j+5)*.40)*travel,s=u*(.035+rand(j+2)*.035);ctx.save();ctx.translate(cx+Math.cos(a)*d,cy+Math.sin(a)*d+q*q*u*.18);ctx.rotate(a+q*3);poly([[-s,-s*.6],[s,-s*.3],[s*.6,s],[-s*.7,s*.6]],j%3?'#d1b27a':'#ac5d3e',INK,.75);ctx.restore();}
                ctx.restore();
              }
              const other=Array.isArray(g.params.secondaryTargets?.[i])?g.params.secondaryTargets[i].slice(0,2):[];
              other.forEach(v=>{const secondary=point(v,dst),arrival=Math.min(1,Math.hypot(secondary.x-dst.x,secondary.y-dst.y)/radius)*.12;star(secondary.x,secondary.y-u*.20,u*.45,(after-arrival)/.16,'#d9be89');feedback(secondary,p,'−'+damage,PAPER,trigger+arrival/seconds);});
              feedback(dst,p,'−'+damage,PAPER,trigger+.01);
            }
          });break;
        }
        case 'rock-prison': {
          const a=pulse(p,.01,.99);
          const center={x:t.x,y:t.y+u*.23},radius=+g.params.radiusPixels||u*1.29;
          ctx.save();ctx.globalAlpha=a;
          arc(center.x,center.y,radius,INK,3,.44);arc(center.x,center.y,radius,'#b9a780',1.5,.44);ctx.restore();
          const stones=Array.from({length:12},(_,i)=>{const angle=i*Math.PI*2/12;return {i,x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius*.44};}).sort((a,b)=>a.y-b.y);
          stones.forEach(({x,y,i})=>{const localRise=ease(clamp((p-(i%3)*.025)/.33)),hh=u*(.48+rand(i)*.15)*localRise;ctx.save();ctx.globalAlpha=a;
            poly([[x-u*.16,y],[x-u*.14,y-hh],[x+u*.01,y-hh-u*.09],[x+u*.15,y-hh*.83],[x+u*.18,y],[x,y+u*.07]],i%2?'#aa9a7f':'#b9a98c',INK,1.8);
            line([[x+u*.01,y-hh-u*.05],[x-u*.02,y-hh*.6],[x+u*.05,y-hh*.4],[x+u*.03,y]],'#74654f',1.1);ctx.restore();});
          if(p<.5)shards(center.x,center.y,u,clamp(p/.5),10,'#a6957a',1.6);
          // Circular boundary, not a 2x2 square obstacle. No collision or troop displacement is executed.
          feedback(t,p,'岩牢·180码',PAPER,.28);break;
        }
      }
      ctx.restore();
    }
    function resize() {
      if(destroyed)return;
      const box=canvas.getBoundingClientRect(),oldW=w,oldH=h;w=Math.max(1,box.width||canvas.clientWidth||600);h=Math.max(1,box.height||canvas.clientHeight||360);
      if(windFollower&&(w!==oldW||h!==oldH))windFollower.reset();
      dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      if(back){back.canvas.width=canvas.width;back.canvas.height=canvas.height;}
      draw();
    }
    const clockNow=()=>typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():null;
    function emitUpdate(){canvas.dispatchEvent(new CustomEvent('s1fxupdate',{detail:{progress,paused,family,active,seconds:duration/1000,cues:cues(family,progress,spec.params,duration/1000),tracking:active?windTracking:null}}));}
    function advance(now){
      if(active&&!paused&&previous!==null&&Number.isFinite(now)){
        // Use elapsed timeline time, not an 80 ms frame cap: resuming after seek and dropped frames must advance.
        progress+=Math.max(0,now-previous)*speed/duration;
        if(progress>=1){if(spec.loop===true||spec.params?.loop===true)progress%=1;else{progress=1;paused=true;}}
      }
      previous=active&&!paused&&Number.isFinite(now)?now:null;
    }
    function tick(now) {
      if(destroyed)return;
      if(active&&!paused){advance(now);draw();emitUpdate();}
      else previous=null;
      raf=requestAnimationFrame(tick);
    }
    const observer=!manual&&typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
    observer?.observe(canvas);if(!manual&&!observer)window.addEventListener('resize',resize);resize();if(!manual)raf=requestAnimationFrame(tick);
    return {
      // play() resumes the configured effect; play(spec) explicitly restarts a new sequence.
      play(options){if(destroyed)return this;if(options==null&&configured)return this.setPaused(false);options=options||{};
        spec={...options,params:{...(options.params||{})}};family=normalize(options.family||options.id||options.effect?.family);color=options.color||PALETTE[family];
        const d=+options.duration;duration=Number.isFinite(d)&&d>0?(d<=60?d*1000:d):1600;
        windTracking=null;windFollower=['tornado','storm-vortex'].includes(family)&&typeof spec.params.followTargets==='function'
          ?window.S1WindFollow?.create({speed:spec.params.followSpeedPixels||Math.min(w,h)*.45,initialTargetId:spec.params.followTargetId}):null;
        progress=0;active=true;configured=true;paused=manual;previous=manual?null:clockNow();if(!manual){draw();emitUpdate();}return this;},
      setSpeed(n){if(destroyed)return this;advance(clockNow());if(Number.isFinite(+n))speed=clamp(+n,.05,8);draw();emitUpdate();return this;},
      setPaused(value){if(destroyed)return this;advance(clockNow());paused=!!value;
        if(!paused&&configured){active=true;if(progress>=1)progress=0;}
        previous=!paused&&active?clockNow():null;draw();emitUpdate();return this;},
      pause(){return this.setPaused(true);},
      resume(){return this.setPaused(false);},
      seek(value){if(destroyed)return this;progress=clamp(+value||0);active=true;configured=true;previous=paused?null:clockNow();draw();if(!manual)emitUpdate();return this;},
      clear(){active=false;paused=true;progress=0;previous=null;windFollower=null;windTracking=null;clearLayers();emitUpdate();return this;},
      destroy(){destroyed=true;cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);clearLayers();canvas.width=canvas.height=0;if(backCanvas){backCanvas.width=backCanvas.height=0;}},
      get progress(){return progress;},get paused(){return paused;},get family(){return family;},get duration(){return duration;}
    };
  }
  window.S1FX=Object.freeze({create,families:Object.freeze(FAMILIES.slice()),aliases:Object.freeze({...ALIASES}),normalize,cues,contactTimes,reaction,staffMotion,healLanding:HEAL_LANDING,revision:'v014'});
})();
