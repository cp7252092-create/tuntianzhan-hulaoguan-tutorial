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

  // Inject minimal, 1:1 native-styled CSS for the non-invasive overlay
  const style = document.createElement("style");
  style.textContent = `
    #hg-root { position: fixed; inset: 0; pointer-events: none; z-index: 9990; font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif; }
    #hg-stage-pill {
      position: fixed; top: 8px; left: 50%; transform: translateX(-50%); z-index: 9992;
      background: linear-gradient(180deg, #a62b1f 0%, #751810 100%);
      color: #fff4d2; border: 2px solid #d4a657; border-radius: 7px;
      padding: 2px 12px; font-size: 12px; font-weight: 900; letter-spacing: 1px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.55); pointer-events: none;
    }
    /* 原生极简底部羊皮纸军令签（紧贴底栏上方，不挡真实 Cocos 棋盘操作） */
    #hg-order {
      position: fixed; bottom: 16.5%; left: 50%; transform: translateX(-50%);
      width: min(94vw, 430px); z-index: 9993; pointer-events: none;
      background: linear-gradient(180deg, #fbf0d5 0%, #ead3a4 100%);
      border: 2.5px solid #2b180b; border-radius: 12px;
      box-shadow: 0 3px 0 #2b180b, 0 8px 20px rgba(0,0,0,0.48);
      padding: 6px 9px; display: none; align-items: center; gap: 8px;
    }
    #hg-order.show { display: flex; }
    #hg-order.alert {
      background: linear-gradient(180deg, #331a18 0%, #20100f 100%);
      border-color: #d93b2c; color: #fff0d6;
    }
    .hg-seal { width: 38px; height: 38px; border-radius: 8px; flex-shrink: 0; border: 2px solid #2b180b; overflow: hidden; background: #d6a979; }
    .hg-seal img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .hg-tag { flex-shrink: 0; background: #a8281c; color: #fff6dc; font-size: 10.5px; font-weight: 900; padding: 2px 6px; border-radius: 5px; border: 1.5px solid #2b180b; }
    .hg-txt { flex: 1; font-size: 12px; font-weight: 800; line-height: 1.35; color: #2b180b; }
    #hg-order.alert .hg-txt { color: #fcecd2; }
    .hg-txt em { font-style: normal; color: #b82317; font-weight: 900; }
    #hg-order.alert .hg-txt em { color: #ffe066; }
    .hg-act-btn {
      pointer-events: auto; flex-shrink: 0;
      background: linear-gradient(180deg, #ffe266, #e59c1d);
      color: #24150c; border: 2px solid #24150c; border-radius: 8px;
      padding: 5px 9px; font-size: 11.5px; font-weight: 900; cursor: pointer;
      box-shadow: 0 2px 0 #24150c; animation: hgPulse 0.95s infinite;
    }
    .hg-act-btn:active { transform: translateY(1px); }

    /* 全屏斜切水墨 Cut-in（桃园羁绊爆发，叠加于真实 Cocos 战场之上） */
    #hg-cutin {
      position: fixed; inset: 0; z-index: 9996; pointer-events: none;
      display: none; flex-direction: column; justify-content: center; gap: 9px;
      background: radial-gradient(circle at 50% 50%, rgba(168,36,22,0.42), rgba(14,8,6,0.82));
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
      position: fixed; inset: 0; z-index: 9997; display: none;
      background: rgba(14,9,6,0.72); align-items: center; justify-content: center; padding: 16px;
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

    /* 左上角隔离调试面板 */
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

    @keyframes hgPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }
    @keyframes hgSlideL { 0% { transform: translateX(-110%) skewX(-10deg); opacity: 0; } 100% { transform: translateX(0) skewX(-10deg); opacity: 1; } }
    @keyframes hgSlideR { 0% { transform: translateX(110%) skewX(-10deg); opacity: 0; } 100% { transform: translateX(0) skewX(-10deg); opacity: 1; } }
    @keyframes hgStamp { 0% { transform: scale(2.2) rotate(-14deg); opacity: 0; } 72% { transform: scale(0.94) rotate(-3deg); opacity: 1; } 100% { transform: scale(1) rotate(-5deg); opacity: 1; } }
  `;
  document.head.appendChild(style);

  // Build Overlay DOM
  const root = document.createElement("div");
  root.id = "hg-root";
  root.innerHTML = `
    <div id="hg-stage-pill">序章 · 虎牢关（真实战场隔离版）</div>
    <div id="hg-order">
      <div class="hg-seal"><img id="hg-order-img" src="${ART.zhangfei}" alt=""></div>
      <span class="hg-tag" id="hg-order-tag">一·垦地</span>
      <div class="hg-txt" id="hg-order-txt">载入真实战场中…</div>
      <button class="hg-act-btn" id="hg-act-btn" style="display:none;"></button>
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
        <p>已完整体验《屯田战》真实战场循环：<br><strong>土块开荒 → 稻田滚粮 → 拍营出兵 → 合兵升星 → 三英羁绊 → 切图破门</strong></p>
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
          <button class="hg-dbtn" id="hg-d-ult">⚡预览必杀</button>
          <button class="hg-dbtn" id="hg-d-fin">结算弹窗</button>
          <button class="hg-dbtn" id="hg-d-hide">隐藏调试</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const stagePill = document.getElementById("hg-stage-pill");
  const orderEl   = document.getElementById("hg-order");
  const orderImg  = document.getElementById("hg-order-img");
  const orderTag  = document.getElementById("hg-order-tag");
  const orderTxt  = document.getElementById("hg-order-txt");
  const actBtn    = document.getElementById("hg-act-btn");
  const cutinEl   = document.getElementById("hg-cutin");
  const finaleEl  = document.getElementById("hg-finale");
  const dbgStat   = document.getElementById("hg-dbg-stat");
  const dbgPanel  = document.getElementById("hg-dbg-panel");

  const T = { act: 1, inBattle: false, cutinPlayed: false, completed: false };

  function playCutin(cb) {
    cutinEl.classList.remove("active");
    void cutinEl.offsetWidth;
    cutinEl.classList.add("active");
    setTimeout(() => {
      cutinEl.classList.remove("active");
      if (cb) cb();
    }, 1600);
  }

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
      orderTag.textContent = "一·垦地";
      orderTxt.innerHTML = `吕布大军压境！先拖底部<em>【土块】</em>开荒，再种<em>【稻田】</em>囤粮（稻田 ${stats.farms}/1）`;
    } else if (T.act === 2) {
      orderImg.src = ART.guanyu;
      orderTag.textContent = "二·拍营";
      orderTxt.innerHTML = `粮草已足！快拖两座<em>【兵营】</em>上中线出兵挡锋（兵营 ${stats.camps}/2）`;
    } else if (T.act === 3) {
      orderImg.src = ART.lvbu;
      orderTag.textContent = "三·合兵";
      orderEl.classList.add("alert");
      orderTxt.innerHTML = `敌军增援压线！拖起一座兵营叠到同级兵营上<em>【合兵升星】</em>（当前 Lv.${stats.maxLv}）`;
    } else if (T.act === 4) {
      orderImg.src = ART.liubei;
      orderTag.textContent = "四·三英";
      orderTxt.innerHTML = `军阵已稳！点击右侧激活<em>【桃园羁绊 · 三英战吕布】</em>鼓舞全军！`;
      actBtn.style.display = "inline-block";
      actBtn.textContent = "⚡ 激活羁绊";
      actBtn.onclick = () => {
        T.cutinPlayed = true;
        playCutin(() => { T.act = 5; renderOrder(stats); });
      };
    } else if (T.act === 5) {
      orderImg.src = ART.liubei;
      orderTag.textContent = "五·破门";
      orderTxt.innerHTML = `桃园羁绊已成！点击<em>【进入敌方地图】</em>督战攻破虎牢关！`;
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

  // Bind Debug Controls
  document.getElementById("hg-dbg-btn").onclick = () => dbgPanel.classList.toggle("hide");
  document.querySelectorAll("[data-act]").forEach(b => {
    b.onclick = () => {
      T.completed = false;
      finaleEl.classList.remove("active");
      T.act = Number(b.dataset.act);
      T.inBattle = true;
      renderOrder({ farms: 0, camps: 0, maxLv: 1 });
    };
  });
  document.getElementById("hg-d-ult").onclick = () => playCutin();
  document.getElementById("hg-d-fin").onclick = () => { finaleEl.classList.add("active"); T.completed = true; orderEl.classList.remove("show"); };
  document.getElementById("hg-d-hide").onclick = () => { document.getElementById("hg-dbg").style.display = "none"; };
  document.getElementById("hg-fclose").onclick = () => { finaleEl.classList.remove("active"); };

  // Poll real Cocos BattleAI observation cleanly every 350ms
  setInterval(() => {
    try {
      const api = window.BattleAI;
      const b = api && typeof api.getBattle === "function" ? api.getBattle() : null;
      const obs = b && typeof api.getObservation === "function" ? api.getObservation(1) : null;
      if (!b || !obs || !obs.my) {
        T.inBattle = false;
        stagePill.textContent = "序章 · 虎牢关（进入战斗自动开启引导）";
        dbgStat.textContent = "当前：主界面 / 等待进入战场";
        orderEl.classList.remove("show");
        return;
      }
      T.inBattle = true;
      stagePill.textContent = "序章 · 虎牢关 · 三英战吕布";

      const plots = obs.my.plots || [];
      const farms = plots.filter(p => p.hp > 0 && p.kind !== "soil").length;
      const camps = (obs.my.camps || []).length;
      const maxLv = (obs.my.camps || []).reduce((m, c) => Math.max(m, c.lv || 1), 0);
      const gold = Math.round(obs.my.gold || 0);
      const oppLife = Math.round((obs.opp && obs.opp.life) || 100);

      dbgStat.innerHTML = `真实战场第${T.act}幕 | 粮:${gold}<br>稻田:${farms} 兵营:${camps}(Lv.${maxLv}) 敌血:${oppLife}`;

      if (!T.completed) {
        if (T.act === 1 && farms >= 1) T.act = 2;
        else if (T.act === 2 && camps >= 2) T.act = 3;
        else if (T.act === 3 && maxLv >= 2) T.act = 4;
        renderOrder({ farms, camps, maxLv });
      }
    } catch (_) {}
  }, 350);
})();
