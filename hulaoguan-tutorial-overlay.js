(() => {
  const qs = new URLSearchParams(location.search);
  if (qs.get("tutorial") === "0") return;
  const hideDebug = qs.get("debug") === "0";

  const ART = {
    zhangfei: "tutorial-art/zhangfei.webp",
    guanyu:   "tutorial-art/guanyu.webp",
    liubei:   "tutorial-art/liubei.webp",
    lvbu:     "tutorial-art/lvbu.webp",
    victory:  "battlefield-art/victory-banner.webp",
  };

  // WebAudio 轻量战鼓/提示/达成音效
  let ac = null;
  function sfx(type) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      const t = ac.currentTime;
      const tone = (f0, f1, dur, wave = "triangle", gain = 0.13) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = wave; o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
      };
      if (type === "step") { tone(520, 880, 0.13, "sine", 0.13); setTimeout(() => tone(780, 1240, 0.16, "sine", 0.12), 70); }
      else if (type === "drum") tone(140, 52, 0.24, "triangle", 0.18);
      else if (type === "ult") { tone(130, 42, 0.44, "sawtooth", 0.22); setTimeout(() => tone(520, 1040, 0.34, "triangle", 0.16), 100); }
    } catch (_) {}
  }

  const style = document.createElement("style");
  style.textContent = `
    #hg-root { position: fixed; inset: 0; pointer-events: none; z-index: 9990; font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif; }
    #hg-guide-canvas { position: fixed; pointer-events: none; z-index: 9991; }

    /* 主界面未进战时的清晰入口指引胶囊 */
    #hg-entry-hint {
      position: fixed; bottom: 14%; left: 50%; transform: translateX(-50%); z-index: 9993;
      background: linear-gradient(180deg, #fff5dc, #ebd2a0);
      color: #24150c; border: 2.5px solid #24150c; border-radius: 999px;
      padding: 7px 16px; font-size: 13px; font-weight: 900; white-space: nowrap;
      box-shadow: 0 4px 0 #24150c, 0 0 22px rgba(255,216,77,0.85);
      animation: hgBob 1.1s ease-in-out infinite;
    }
    #hg-entry-hint.hide { display: none; }

    /* 顶部紧凑军令条（位于红蓝血条正下方，宽屏下自动对齐居中 390:844 游戏区宽度） */
    #hg-order {
      position: fixed; top: 15.6%; left: 50%; transform: translateX(-50%);
      width: min(94vw, calc(100vh * 390 / 844 * 0.96)); z-index: 9993; pointer-events: none;
      background: linear-gradient(180deg, rgba(252,242,216,0.97) 0%, rgba(235,212,166,0.97) 100%);
      border: 2.5px solid #24150c; border-radius: 12px;
      box-shadow: 0 3px 0 #24150c, 0 8px 18px rgba(0,0,0,0.45);
      padding: 5px 8px; display: none; align-items: center; gap: 8px;
    }
    #hg-order.show { display: flex; }
    #hg-order.alert {
      background: linear-gradient(180deg, rgba(50,24,22,0.97) 0%, rgba(30,14,13,0.97) 100%);
      border-color: #e03f30; color: #fff0d6;
    }
    .hg-seal { width: 42px; height: 42px; border-radius: 9px; flex-shrink: 0; border: 2.5px solid #24150c; overflow: hidden; background: #d6a979; box-shadow: 1.5px 1.5px 0 #24150c; }
    .hg-seal img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .hg-body { flex: 1; min-width: 0; }
    .hg-head { display: flex; align-items: center; gap: 5px; margin-bottom: 1px; }
    .hg-tag { background: #a8281c; color: #fff6dc; font-size: 10px; font-weight: 900; padding: 1px 6px; border-radius: 5px; border: 1.5px solid #24150c; }
    .hg-prog { font-size: 10.5px; font-weight: 900; color: #7a4b1f; }
    #hg-order.alert .hg-prog { color: #ffd875; }
    .hg-txt { font-size: 12px; font-weight: 800; line-height: 1.3; color: #24150c; }
    #hg-order.alert .hg-txt { color: #fcecd2; }
    .hg-txt em { font-style: normal; color: #b82317; font-weight: 900; }
    #hg-order.alert .hg-txt em { color: #ffe066; }
    .hg-act-btn {
      pointer-events: auto; flex-shrink: 0;
      background: linear-gradient(180deg, #ffe266, #e59c1d);
      color: #24150c; border: 2px solid #24150c; border-radius: 8px;
      padding: 6px 10px; font-size: 12px; font-weight: 900; cursor: pointer;
      box-shadow: 0 2.5px 0 #24150c, 0 0 14px rgba(255,216,77,0.85);
      animation: hgPulse 0.9s infinite;
    }

    /* 阶段达成爽感弹章 */
    #hg-toast {
      position: fixed; top: 44%; left: 50%; transform: translate(-50%, -50%); z-index: 9995;
      background: linear-gradient(180deg, #ffe36e, #e89f1e);
      color: #24150c; border: 3px solid #24150c; border-radius: 12px;
      padding: 8px 18px; font-size: 15px; font-weight: 900; letter-spacing: 1px;
      box-shadow: 4px 4px 0 #24150c, 0 0 28px rgba(255,216,77,0.9);
      display: none; pointer-events: none;
    }
    #hg-toast.show { display: block; animation: hgStamp 0.35s cubic-bezier(.22,1.25,.36,1) both; }

    /* 开场 3 格动态条漫定调幕布（点击任意处立即跳过） */
    #hg-comic {
      position: fixed; inset: 0; z-index: 9996; display: none; pointer-events: auto;
      background: rgba(14, 9, 6, 0.86);
      flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 16px;
      cursor: pointer;
    }
    #hg-comic.active { display: flex; }
    .hg-c-title {
      background: linear-gradient(180deg, #a8281c, #74160e); color: #fff4d2;
      border: 2.5px solid #ffd466; border-radius: 9px; padding: 4px 18px;
      font-size: 16px; font-weight: 900; letter-spacing: 2px; box-shadow: 0 4px 14px rgba(0,0,0,0.6);
    }
    .hg-c-grid {
      width: min(94vw, 390px); display: flex; flex-direction: column; gap: 8px;
    }
    .hg-c-panel {
      display: flex; align-items: center; gap: 10px;
      background: #fff5dc; border: 3px solid #24150c; border-radius: 12px; padding: 7px;
      box-shadow: 4px 4px 0 #24150c; opacity: 0;
    }
    .hg-c-panel.p1 { animation: hgComicIn 0.38s cubic-bezier(.22,1.25,.36,1) 0.05s forwards; background: #291514; border-color: #e03f30; color: #fff0d6; }
    .hg-c-panel.p2 { animation: hgComicIn 0.38s cubic-bezier(.22,1.25,.36,1) 0.45s forwards; }
    .hg-c-panel.p3 { animation: hgComicIn 0.38s cubic-bezier(.22,1.25,.36,1) 0.85s forwards; }
    .hg-c-panel img { width: 62px; height: 62px; border-radius: 9px; border: 2.5px solid #24150c; object-fit: cover; flex-shrink: 0; }
    .hg-c-panel.p1 img { border-color: #ff4b3a; }
    .hg-c-txt { font-size: 13px; font-weight: 900; line-height: 1.4; }
    .hg-c-txt span { display: block; font-size: 11px; color: #b82317; margin-bottom: 2px; }
    .hg-c-panel.p1 .hg-c-txt span { color: #ffe066; }
    .hg-c-go {
      margin-top: 4px; background: linear-gradient(180deg, #ffe266, #e59c1d);
      color: #24150c; border: 2.5px solid #24150c; border-radius: 10px;
      padding: 8px 26px; font-size: 14px; font-weight: 900; box-shadow: 0 4px 0 #24150c;
    }

    /* 全屏斜切水墨 Cut-in */
    #hg-cutin {
      position: fixed; inset: 0; z-index: 9997; pointer-events: none;
      display: none; flex-direction: column; justify-content: center; gap: 9px;
      background: radial-gradient(circle at 50% 50%, rgba(168,36,22,0.42), rgba(14,8,6,0.84));
      overflow: hidden;
    }
    #hg-cutin.active { display: flex; }
    .hg-strip {
      display: flex; align-items: center; gap: 12px;
      padding: 8px 26px; margin: 0 -24px;
      border-top: 3px solid #24150c; border-bottom: 3px solid #24150c;
      box-shadow: 0 8px 22px rgba(0,0,0,0.58);
    }
    .hg-strip.s1 { background: linear-gradient(90deg, #24150c, #a8281c 35%, #d94626 100%); animation: hgSlideL 0.28s cubic-bezier(.16,1,.3,1) both; }
    .hg-strip.s2 { background: linear-gradient(90deg, #1b4d2e 0%, #2e7d47 65%, #24150c 100%); flex-direction: row-reverse; text-align: right; animation: hgSlideR 0.28s cubic-bezier(.16,1,.3,1) 0.12s both; }
    .hg-strip.s3 { background: linear-gradient(90deg, #24150c, #b57b16 35%, #f0b832 100%); animation: hgSlideL 0.28s cubic-bezier(.16,1,.3,1) 0.24s both; }
    .hg-strip img { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; border: 3px solid #fff3c4; box-shadow: 3px 3px 0 #24150c; transform: skewX(10deg); }
    .hg-strip-w { transform: skewX(10deg); }
    .hg-strip-h { font-size: 17px; font-weight: 900; color: #fff6dc; text-shadow: 2px 2px 0 #24150c; }
    .hg-strip-l { font-size: 12px; font-weight: 800; color: #ffe699; margin-top: 2px; }
    .hg-seal-big {
      align-self: center; margin-top: 6px;
      background: linear-gradient(180deg, #ffe266, #eba01e);
      color: #24150c; border: 3px solid #24150c; border-radius: 10px;
      padding: 6px 20px; font-size: 22px; font-weight: 900; letter-spacing: 2px;
      box-shadow: 5px 5px 0 #24150c, 0 0 28px rgba(255,216,77,0.95);
      animation: hgStamp 0.34s cubic-bezier(.22,1.25,.36,1) 0.36s both;
    }

    /* 结算弹窗 */
    #hg-finale {
      position: fixed; inset: 0; z-index: 9998; display: none;
      background: rgba(14,9,6,0.74); align-items: center; justify-content: center; padding: 16px;
      pointer-events: auto;
    }
    #hg-finale.active { display: flex; }
    .hg-fcard {
      width: min(92vw, 360px); background: linear-gradient(180deg, #fff5dc, #ebd2a2);
      border: 3px solid #24150c; border-radius: 16px; padding: 16px; text-align: center;
      box-shadow: 0 7px 0 #24150c, 0 18px 40px rgba(0,0,0,0.7);
    }
    .hg-fcard .banner { width: 84%; max-width: 250px; margin: -34px auto 6px; display: block; }
    .hg-fcard .faces { display: flex; justify-content: center; gap: 10px; margin: 8px 0 10px; }
    .hg-fcard .faces img { width: 52px; height: 52px; border-radius: 9px; border: 2.5px solid #24150c; object-fit: cover; }
    .hg-fcard h3 { font-size: 21px; font-weight: 900; color: #a8281c; margin-bottom: 6px; }
    .hg-fcard p { font-size: 12.5px; font-weight: 800; line-height: 1.55; color: #362011; }
    .hg-fbtn {
      margin-top: 13px; width: 100%; background: linear-gradient(180deg, #ffe066, #e59c1d);
      color: #24150c; border: 2.5px solid #24150c; border-radius: 10px; padding: 10px;
      font-size: 14px; font-weight: 900; cursor: pointer; box-shadow: 0 4px 0 #24150c;
    }

    /* 隔离调试条 */
    #hg-dbg { position: fixed; top: 8px; left: 8px; z-index: 9999; pointer-events: auto; display: flex; flex-direction: column; gap: 5px; }
    #hg-dbg-btn {
      background: rgba(24,15,10,0.92); color: #ffe07c; border: 1.5px solid #d4a44f;
      border-radius: 8px; padding: 4px 9px; font-size: 11px; font-weight: 800; cursor: pointer;
    }
    #hg-dbg-panel {
      background: rgba(20,13,9,0.95); border: 1.5px solid #b5843c; border-radius: 10px;
      padding: 8px; width: 196px; display: flex; flex-direction: column; gap: 5px;
      color: #f4e2be; font-size: 11px; box-shadow: 0 8px 24px rgba(0,0,0,0.65);
    }
    #hg-dbg-panel.hide { display: none; }
    .hg-dgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    .hg-dbtn {
      background: #3a2415; color: #fff3d1; border: 1px solid #966d37;
      border-radius: 6px; padding: 4px 5px; font-size: 10.5px; font-weight: 700; cursor: pointer;
    }
    .hg-dbtn:hover { background: #a8281c; }

    @keyframes hgBob { 0%,100% { transform: translateX(-50%) translateY(0); } 50% { transform: translateX(-50%) translateY(-5px); } }
    @keyframes hgPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }
    @keyframes hgComicIn { 0% { opacity: 0; transform: translateY(14px) scale(0.94); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
    @keyframes hgSlideL { 0% { transform: translateX(-110%) skewX(-10deg); opacity: 0; } 100% { transform: translateX(0) skewX(-10deg); opacity: 1; } }
    @keyframes hgSlideR { 0% { transform: translateX(110%) skewX(-10deg); opacity: 0; } 100% { transform: translateX(0) skewX(-10deg); opacity: 1; } }
    @keyframes hgStamp { 0% { transform: translate(-50%,-50%) scale(2.1) rotate(-10deg); opacity: 0; } 72% { transform: translate(-50%,-50%) scale(0.95) rotate(-2deg); opacity: 1; } 100% { transform: translate(-50%,-50%) scale(1) rotate(-3deg); opacity: 1; } }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "hg-root";
  root.innerHTML = `
    <canvas id="hg-guide-canvas"></canvas>
    <div id="hg-entry-hint">👆 点击【出征】→ 选【广宗】→ 开启虎牢关序章</div>

    <div id="hg-order">
      <div class="hg-seal"><img id="hg-order-img" src="${ART.zhangfei}" alt=""></div>
      <div class="hg-body">
        <div class="hg-head">
          <span class="hg-tag" id="hg-order-tag">一·垦地</span>
          <span class="hg-prog" id="hg-order-prog">稻田 0/1</span>
        </div>
        <div class="hg-txt" id="hg-order-txt">前线缺粮！按白手套指引拖<em>【土块】</em>开荒！</div>
      </div>
      <button class="hg-act-btn" id="hg-act-btn" style="display:none;"></button>
    </div>

    <div id="hg-toast">✓ 达成！</div>

    <div id="hg-comic">
      <div class="hg-c-title">序章 · 虎牢关 · 三英战吕布</div>
      <div class="hg-c-grid">
        <div class="hg-c-panel p1">
          <img src="${ART.lvbu}" alt="吕布">
          <div class="hg-c-txt"><span>虎牢关外 · 敌军压境</span>「十八路诸侯连折数将！谁敢挡我铁骑！」</div>
        </div>
        <div class="hg-c-panel p2">
          <img src="${ART.zhangfei}" alt="张飞">
          <div class="hg-c-txt"><span>张飞急报 · 断粮危机</span>「大哥！光靠蛮力顶不住，前线快断粮啦！」</div>
        </div>
        <div class="hg-c-panel p3">
          <img src="${ART.liubei}" alt="刘备">
          <div class="hg-c-txt"><span>刘备定计 · 屯田破关</span>「莫慌！先屯田滚粮，再拍营合兵，三英齐心破关！」</div>
        </div>
      </div>
      <div class="hg-c-go">点击开始指挥 ▶</div>
    </div>

    <div id="hg-cutin">
      <div class="hg-strip s1">
        <img src="${ART.zhangfei}" alt="张飞">
        <div class="hg-strip-w"><div class="hg-strip-h">张飞入阵 · 燕人咆哮</div><div class="hg-strip-l">全军士气大振，正面顶住敌军铁骑！</div></div>
      </div>
      <div class="hg-strip s2">
        <img src="${ART.guanyu}" alt="关羽">
        <div class="hg-strip-w"><div class="hg-strip-h">关羽入阵 · 青龙破甲</div><div class="hg-strip-l">刀枪精锐撕裂敌阵防线！</div></div>
      </div>
      <div class="hg-strip s3">
        <img src="${ART.liubei}" alt="刘备">
        <div class="hg-strip-w"><div class="hg-strip-h">刘备入阵 · 桃园结义</div><div class="hg-strip-l">三英羁绊齐聚，全军反攻虎牢关！</div></div>
      </div>
      <div class="hg-seal-big">桃园羁绊 · 全军齐出！</div>
    </div>

    <div id="hg-finale">
      <div class="hg-fcard">
        <img class="banner" src="${ART.victory}" alt="大捷">
        <div class="faces"><img src="${ART.liubei}"><img src="${ART.guanyu}"><img src="${ART.zhangfei}"></div>
        <h3>虎牢关序章演武完成！</h3>
        <p>已掌握《屯田战》真实战场全部核心循环：<br><strong>土块开荒 → 稻田滚粮 → 拍营出兵 → 合兵升星 → 桃园羁绊 → 切图破门</strong></p>
        <button class="hg-fbtn" id="hg-fclose">继续畅玩当前真实对局</button>
      </div>
    </div>

    <div id="hg-dbg" style="${hideDebug ? "display:none" : ""}">
      <button id="hg-dbg-btn">🛠 序章隔离调试</button>
      <div id="hg-dbg-panel" class="hide">
        <div id="hg-dbg-stat" style="color:#ffd875;font-weight:800;line-height:1.35;">等待进入真实战场…</div>
        <div class="hg-dgrid">
          <button class="hg-dbtn" data-act="1">1.垦地种田</button>
          <button class="hg-dbtn" data-act="2">2.拍营挡锋</button>
          <button class="hg-dbtn" data-act="3">3.合兵升星</button>
          <button class="hg-dbtn" data-act="4">4.桃园羁绊</button>
          <button class="hg-dbtn" data-act="5">5.切图破门</button>
          <button class="hg-dbtn" id="hg-d-comic">🎬开场条漫</button>
          <button class="hg-dbtn" id="hg-d-ult">⚡预览必杀</button>
          <button class="hg-dbtn" id="hg-d-hide">隐藏调试</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const gCanvas   = document.getElementById("hg-guide-canvas");
  const gCtx      = gCanvas.getContext("2d");
  const entryHint = document.getElementById("hg-entry-hint");
  const orderEl   = document.getElementById("hg-order");
  const orderImg  = document.getElementById("hg-order-img");
  const orderTag  = document.getElementById("hg-order-tag");
  const orderProg = document.getElementById("hg-order-prog");
  const orderTxt  = document.getElementById("hg-order-txt");
  const actBtn    = document.getElementById("hg-act-btn");
  const toastEl   = document.getElementById("hg-toast");
  const comicEl   = document.getElementById("hg-comic");
  const cutinEl   = document.getElementById("hg-cutin");
  const finaleEl  = document.getElementById("hg-finale");
  const dbgStat   = document.getElementById("hg-dbg-stat");
  const dbgPanel  = document.getElementById("hg-dbg-panel");

  const T = {
    act: 1,
    inBattle: false,
    comicShown: false,
    completed: false,
    obs: null,
    t: 0,
  };

  function showToast(msg) {
    sfx("step");
    toastEl.textContent = msg;
    toastEl.classList.remove("show");
    void toastEl.offsetWidth;
    toastEl.classList.add("show");
    setTimeout(() => toastEl.classList.remove("show"), 1450);
  }

  function showComic() {
    sfx("drum");
    comicEl.classList.add("active");
  }
  comicEl.onclick = () => { comicEl.classList.remove("active"); sfx("step"); };

  function playCutin(cb) {
    sfx("ult");
    cutinEl.classList.remove("active");
    void cutinEl.offsetWidth;
    cutinEl.classList.add("active");
    setTimeout(() => {
      cutinEl.classList.remove("active");
      if (cb) cb();
    }, 1600);
  }

  // =========================================================================
  // 真实 Cocos 画布坐标映射器（自动锁定居中 390:844 竖屏区，兼容 16:9 电脑宽屏与手机竖屏！）
  // =========================================================================
  function getGameRect() {
    const gc = document.getElementById("GameCanvas");
    const raw = (gc && gc.getBoundingClientRect().width > 100)
      ? gc.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const aspect = 390 / 844;
    const gameH = raw.height;
    const gameW = Math.min(raw.width, gameH * aspect);
    const gameLeft = raw.left + (raw.width - gameW) / 2;
    return { left: gameLeft, top: raw.top, width: gameW, height: gameH };
  }

  function cellToScreen(rect, col, row) {
    // 实机截图实测：7列棋盘(col 0..6)居中对齐底部3张主牌宽度，10行可见网格(row 10..19)位于 y=21.5%..82.5%
    const gx = rect.width * 0.145;
    const gw = rect.width * 0.71;
    const gy = rect.height * 0.215;
    const gh = rect.height * 0.61;
    const cw = gw / 7;
    const ch = gh / 10;
    const rr = Math.max(0, Math.min(9, row - 10));
    const cc = Math.max(0, Math.min(6, col));
    return {
      x: gx + (cc + 0.5) * cw,
      y: gy + (rr + 0.5) * ch,
      cw, ch,
      rx: gx + cc * cw,
      ry: gy + rr * ch,
    };
  }

  function deckSlotRect(rect, slotIndex) {
    // 实机 1280x720 实测精准对齐：1=土块(0.20), 2=稻田(0.50), 3=刀兵营(0.80)
    const centers = [-0.06, 0.20, 0.50, 0.80, 1.06];
    const w = rect.width * (slotIndex === 0 || slotIndex === 4 ? 0.16 : 0.20);
    const h = rect.height * 0.132;
    const cx = rect.width * centers[slotIndex];
    const cy = rect.height * 0.92;
    return { cx, cy, x: cx - w / 2, y: cy - h / 2, w, h };
  }

  // =========================================================================
  // 60FPS 透明引导层：高亮目标卡框 + 目标格虚线框 + 卡通白手套拖拽轨迹！
  // =========================================================================
  let lastTs = performance.now();
  function renderGuideLoop(now) {
    requestAnimationFrame(renderGuideLoop);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    T.t += dt;

    const rect = getGameRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    gCanvas.style.left = rect.left + "px";
    gCanvas.style.top = rect.top + "px";
    gCanvas.style.width = rect.width + "px";
    gCanvas.style.height = rect.height + "px";
    const pw = Math.round(rect.width * dpr), ph = Math.round(rect.height * dpr);
    if (gCanvas.width !== pw || gCanvas.height !== ph) {
      gCanvas.width = pw; gCanvas.height = ph;
    }
    gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gCtx.clearRect(0, 0, rect.width, rect.height);

    if (!T.inBattle || T.completed || comicEl.classList.contains("active") || cutinEl.classList.contains("active")) return;

    const obs = T.obs;
    const plots = (obs && obs.my && obs.my.plots) || [];
    const camps = (obs && obs.my && obs.my.camps) || [];
    const emptySoil = plots.find(p => p.hp > 0 && p.kind === "soil");

    if (T.act === 1) {
      if (!emptySoil) {
        // 1a: 拖底部【土块】(slot 1) -> 实机默认已开垦的绿色草地 (col 3, row 17)
        const card = deckSlotRect(rect, 1);
        const cell = cellToScreen(rect, 3, 17);
        drawPulseBox(card.x, card.y, card.w, card.h, "按住【土块】");
        drawTargetCell(cell.rx, cell.ry, cell.cw, cell.ch, "拖到这里开荒");
        drawGloveDrag(card.cx, card.cy, cell.x, cell.y);
      } else {
        // 1b: 拖底部【稻田】(slot 2) -> 玩家刚刚开垦的真实土块坐标！
        const card = deckSlotRect(rect, 2);
        const cell = cellToScreen(rect, emptySoil.c ?? emptySoil.col ?? 3, emptySoil.r ?? emptySoil.row ?? 17);
        drawPulseBox(card.x, card.y, card.w, card.h, "按住【稻田】");
        drawTargetCell(cell.rx, cell.ry, cell.cw, cell.ch, "种在土块上!");
        drawGloveDrag(card.cx, card.cy, cell.x, cell.y);
      }
    } else if (T.act === 2) {
      // 拖底部【兵营】(slot 3) -> 绿色可用格 (col 3 or 4, row 17/18)
      const card = deckSlotRect(rect, 3);
      const targetCol = camps.length === 0 ? 3 : 4;
      const cell = cellToScreen(rect, targetCol, 17);
      drawPulseBox(card.x, card.y, card.w, card.h, "按住【兵营】");
      drawTargetCell(cell.rx, cell.ry, cell.cw, cell.ch, `拍第 ${camps.length + 1} 座营!`);
      drawGloveDrag(card.cx, card.cy, cell.x, cell.y);
    } else if (T.act === 3) {
      // 直接读取玩家真实两座 1 级兵营坐标，白手套从 A 营拖到 B 营合星！
      const lv1 = camps.filter(c => (c.lv || 1) === 1);
      const cA = lv1[0] || { c: 3, r: 17 };
      const cB = lv1[1] || { c: 4, r: 17 };
      const pA = cellToScreen(rect, cA.c ?? cA.col ?? 3, cA.r ?? cA.row ?? 17);
      const pB = cellToScreen(rect, cB.c ?? cB.col ?? 4, cB.r ?? cB.row ?? 17);
      drawTargetCell(pA.rx, pA.ry, pA.cw, pA.ch, "按住此营");
      drawTargetCell(pB.rx, pB.ry, pB.cw, pB.ch, "拖来合星!");
      drawGloveDrag(pA.x, pA.y, pB.x, pB.y);
    } else if (T.act === 5) {
      // 箭头 + 白手套直指顶部【^ 进入敌方地图】
      const tx = rect.width * 0.5, ty = rect.height * 0.14;
      const bounce = Math.sin(T.t * 7) * 7;
      drawGloveAt(tx + 46, ty + 28 + bounce, 1.05);
    }
  }

  function drawPulseBox(x, y, w, h, label) {
    const a = 0.65 + 0.35 * Math.sin(T.t * 7);
    gCtx.save();
    gCtx.strokeStyle = `rgba(255, 224, 96, ${a})`;
    gCtx.lineWidth = 3.5;
    gCtx.beginPath(); gCtx.roundRect(x, y, w, h, 10); gCtx.stroke();
    drawTag(x + w / 2, y - 12, label, "#a8281c");
    gCtx.restore();
  }

  function drawTargetCell(x, y, w, h, label) {
    const a = 0.2 + 0.12 * Math.sin(T.t * 6);
    gCtx.save();
    gCtx.fillStyle = `rgba(255, 224, 96, ${a})`;
    gCtx.strokeStyle = "#ffe066";
    gCtx.lineWidth = 3;
    gCtx.setLineDash([6, 4]);
    gCtx.beginPath(); gCtx.roundRect(x + 2, y + 2, w - 4, h - 4, 7); gCtx.fill(); gCtx.stroke();
    gCtx.setLineDash([]);
    drawTag(x + w / 2, y - 10, label, "#24150c");
    gCtx.restore();
  }

  function drawTag(cx, cy, text, bg) {
    gCtx.save();
    gCtx.font = "900 11px sans-serif";
    const tw = gCtx.measureText(text).width + 14;
    gCtx.fillStyle = bg;
    gCtx.beginPath(); gCtx.roundRect(cx - tw / 2, cy - 10, tw, 19, 6); gCtx.fill();
    gCtx.strokeStyle = "#ffe066"; gCtx.lineWidth = 1.6; gCtx.stroke();
    gCtx.fillStyle = "#fff8df"; gCtx.textAlign = "center";
    gCtx.fillText(text, cx, cy + 3.5);
    gCtx.restore();
  }

  function drawGloveDrag(sx, sy, ex, ey) {
    const p = (T.t * 0.72) % 1;
    const ease = p < 0.72 ? (p / 0.72) : 1;
    const cx = sx + (ex - sx) * ease;
    const cy = sy + (ey - sy) * ease - Math.sin(ease * Math.PI) * 34;

    gCtx.save();
    // 目标波纹圈
    const rr = 10 + ((T.t * 28) % 18);
    gCtx.strokeStyle = `rgba(255, 224, 96, ${1 - (rr - 10) / 18})`;
    gCtx.lineWidth = 3;
    gCtx.beginPath(); gCtx.arc(ex, ey, rr, 0, Math.PI * 2); gCtx.stroke();

    // 弧形虚线轨迹
    gCtx.strokeStyle = "rgba(255, 224, 96, 0.92)";
    gCtx.lineWidth = 3.2;
    gCtx.setLineDash([7, 5]);
    gCtx.beginPath();
    gCtx.moveTo(sx, sy);
    gCtx.quadraticCurveTo((sx + ex) / 2, Math.min(sy, ey) - 40, ex, ey);
    gCtx.stroke();
    gCtx.setLineDash([]);

    gCtx.globalAlpha = p > 0.86 ? (1 - (p - 0.86) / 0.14) : 1;
    const sc = (p < 0.14 || p > 0.72) ? 0.92 : 1.08;
    drawGloveAt(cx, cy, sc);
    gCtx.restore();
  }

  function drawGloveAt(cx, cy, sc = 1) {
    gCtx.save();
    gCtx.translate(cx, cy);
    gCtx.scale(sc, sc);
    gCtx.rotate(-0.2);
    gCtx.fillStyle = "rgba(20,12,6,0.36)";
    gCtx.beginPath(); gCtx.ellipse(4, 18, 13, 5.5, 0, 0, Math.PI * 2); gCtx.fill();
    gCtx.fillStyle = "#fff8e8"; gCtx.strokeStyle = "#24150c"; gCtx.lineWidth = 2.6; gCtx.lineJoin = "round";
    gCtx.beginPath();
    gCtx.moveTo(-4, -16); gCtx.lineTo(2, -16); gCtx.lineTo(3, -3); gCtx.lineTo(9, -3);
    gCtx.lineTo(13, 1); gCtx.lineTo(13, 12); gCtx.quadraticCurveTo(12, 18, 2, 18);
    gCtx.lineTo(-6, 18); gCtx.quadraticCurveTo(-13, 16, -13, 7); gCtx.lineTo(-10, 1); gCtx.lineTo(-4, 4);
    gCtx.closePath(); gCtx.fill(); gCtx.stroke();
    gCtx.fillStyle = "#c92a1e";
    gCtx.beginPath(); gCtx.roundRect(-8, 16, 16, 6, 3); gCtx.fill(); gCtx.stroke();
    gCtx.restore();
  }

  // =========================================================================
  // 军令条文案与 5 幕剧情推进
  // =========================================================================
  function renderOrder(stats) {
    if (!T.inBattle || T.completed) {
      orderEl.classList.remove("show");
      return;
    }
    orderEl.classList.add("show");
    actBtn.style.display = "none";
    orderEl.classList.remove("alert");

    if (T.act === 1) {
      orderImg.src = ART.zhangfei;
      orderTag.textContent = "一·屯田";
      orderProg.textContent = `稻田 ${stats.farms}/1`;
      orderTxt.innerHTML = stats.soils === 0
        ? `前线断粮！跟白手套拖<em>【土块】</em>开荒！`
        : `开荒成功！再拖<em>【稻田】</em>种在土块上滚粮！`;
    } else if (T.act === 2) {
      orderImg.src = ART.guanyu;
      orderTag.textContent = "二·拍营";
      orderProg.textContent = `兵营 ${stats.camps}/2`;
      orderTxt.innerHTML = `粮草已足！跟白手套拖两座<em>【兵营】</em>压住中线！`;
    } else if (T.act === 3) {
      orderImg.src = ART.lvbu;
      orderTag.textContent = "三·合兵";
      orderProg.textContent = `最高 Lv.${stats.maxLv}/2`;
      orderEl.classList.add("alert");
      orderTxt.innerHTML = `敌军压线！按白手套把<em>两座 1 级兵营拖一起合星</em>！`;
    } else if (T.act === 4) {
      orderImg.src = ART.liubei;
      orderTag.textContent = "四·三英";
      orderProg.textContent = `桃园羁绊就绪`;
      orderTxt.innerHTML = `兵精粮足！点右侧释放<em>【桃园羁绊 · 三英战吕布】</em>！`;
      actBtn.style.display = "inline-block";
      actBtn.textContent = "⚡ 激活羁绊";
      actBtn.onclick = () => {
        playCutin(() => {
          T.act = 5;
          showToast("✓ 桃园羁绊爆发！全军反攻！");
          renderOrder(stats);
        });
      };
    } else if (T.act === 5) {
      orderImg.src = ART.guanyu;
      orderTag.textContent = "五·破门";
      orderProg.textContent = `总攻虎牢关`;
      orderTxt.innerHTML = `敌军大乱！点右侧<em>【切敌方地图】</em>督战破门！`;
      actBtn.style.display = "inline-block";
      actBtn.textContent = "切敌方地图";
      actBtn.onclick = () => {
        try {
          const b = window.BattleAI && window.BattleAI.getBattle && window.BattleAI.getBattle();
          if (b && typeof b.switchField === "function") b.switchField();
        } catch (_) {}
        setTimeout(() => { finaleEl.classList.add("active"); T.completed = true; orderEl.classList.remove("show"); }, 2200);
      };
    }
  }

  // 调试控制
  document.getElementById("hg-dbg-btn").onclick = () => dbgPanel.classList.toggle("hide");
  document.querySelectorAll("[data-act]").forEach(b => {
    b.onclick = () => {
      T.completed = false;
      finaleEl.classList.remove("active");
      comicEl.classList.remove("active");
      T.act = Number(b.dataset.act);
      T.inBattle = true;
      renderOrder({ soils: 0, farms: 0, camps: 0, maxLv: 1 });
    };
  });
  document.getElementById("hg-d-comic").onclick = showComic;
  document.getElementById("hg-d-ult").onclick = () => playCutin();
  document.getElementById("hg-d-hide").onclick = () => { document.getElementById("hg-dbg").style.display = "none"; };
  document.getElementById("hg-fclose").onclick = () => { finaleEl.classList.remove("active"); };

  // 实时监听真实 Cocos BattleAI 状态
  setInterval(() => {
    try {
      const api = window.BattleAI;
      const b = api && typeof api.getBattle === "function" ? api.getBattle() : null;
      const obs = b && typeof api.getObservation === "function" ? api.getObservation(1) : null;
      if (!b || !obs || !obs.my) {
        T.inBattle = false; T.obs = null;
        entryHint.classList.remove("hide");
        dbgStat.textContent = "主界面：等待点击【出征】";
        orderEl.classList.remove("show");
        return;
      }
      if (!T.inBattle) {
        T.inBattle = true;
        entryHint.classList.add("hide");
        if (!T.comicShown) {
          T.comicShown = true;
          showComic();
        }
      }
      T.obs = obs;
      const plots = obs.my.plots || [];
      const soils = plots.filter(p => p.hp > 0 && p.kind === "soil").length;
      const farms = plots.filter(p => p.hp > 0 && p.kind !== "soil").length;
      const camps = (obs.my.camps || []).length;
      const maxLv = (obs.my.camps || []).reduce((m, c) => Math.max(m, c.lv || 1), 0);
      const gold = Math.round(obs.my.gold || 0);
      const oppLife = Math.round((obs.opp && obs.opp.life) || 100);

      dbgStat.innerHTML = `真实战场第${T.act}幕 | 粮:${gold}<br>土:${soils} 田:${farms} 营:${camps}(Lv.${maxLv}) 敌:${oppLife}`;

      if (!T.completed) {
        if (T.act === 1 && farms >= 1) { T.act = 2; showToast("✓ 屯田成功！粮草滚雪球启动！"); }
        else if (T.act === 2 && camps >= 2) { T.act = 3; showToast("✓ 双营立阵！兵海正面迎敌！"); }
        else if (T.act === 3 && maxLv >= 2) { T.act = 4; showToast("✓ 合兵升星！精锐战力飙升！"); }
        renderOrder({ soils, farms, camps, maxLv });
      }
    } catch (_) {}
  }, 300);

  requestAnimationFrame(renderGuideLoop);
})();
