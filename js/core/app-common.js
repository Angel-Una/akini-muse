/* ============================================================
 * Akini 陪伴模块
 * 陪伴：选人（复刻网易云一起听）→ 双方头像 + 波形爱心 + 浅粉动态环 + 陪伴计时
 *       + 双方消息区（顶部渐变）+ 消息/表情线条输入栏 + ⋮（换背景带浅黑蒙层/退出）
 * ============================================================ */
(function () {
  "use strict";

  /* ---------- 通用工具 ---------- */
  function $(id) {
    return document.getElementById(id);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function idbSet(k, v) {
    try {
      window._idbStore && window._idbStore.set(k, v, function () {});
    } catch (e) {}
  }
  function idbGet(k, cb) {
    try {
      if (window._idbStore && window._idbStore.get) {
        window._idbStore.get(k, function (v) {
          cb(v == null ? null : v);
        });
        return;
      }
    } catch (e) {}
    cb(null);
  }
  function lsSet(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  }
  function lsGet(k, d) {
    try {
      var v = localStorage.getItem(k);
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  }
  function isImgSrc(s) {
    return typeof s === "string" && /^(data:|https?:|blob:)/.test(s);
  }
  /* 头像渲染统一走主程序 nt()：默认头像（空/emoji/文字）→ 线条人像 SVG，真实图片 → img（全局约定） */
  function avatarInner(url) {
    if (window.nt) {
      try {
        return window.nt(url || "", 40);
      } catch (e) {}
    }
    if (!isImgSrc(url) && window.__akiniLineAvatarImg) return window.__akiniLineAvatarImg();
    if (isImgSrc(url))
      return '<img src="' + esc(url) + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
    return "";
  }
  function myAvatar() {
    var a = lsGet("akini_my_avatar", "");
    if (!a && window.__akiniAvatarCache && window.__akiniAvatarCache.my) a = window.__akiniAvatarCache.my;
    return a || "\uD83D\uDC31";
  }
  function contacts() {
    try {
      return window.akiniContacts && window.akiniContacts.getContacts ? window.akiniContacts.getContacts() || [] : [];
    } catch (e) {
      return [];
    }
  }
  function contactById(id) {
    try {
      return window.akiniContacts && window.akiniContacts.getContactById
        ? window.akiniContacts.getContactById(id)
        : null;
    } catch (e) {
      return null;
    }
  }
  function goHome() {
    try {
      window.navTo("home");
    } catch (e) {
      var h = $("homeArea");
      if (h) h.style.display = "flex";
    }
  }
  function openSheet(id) {
    var e = $(id);
    if (!e) return;
    if (e.parentNode !== document.body) {
      try {
        document.body.appendChild(e);
      } catch (err) {}
    }
    e.style.display = "flex";
  }
  function closeSheet(id) {
    var e = $(id);
    if (e) e.style.display = "none";
  }

  /* ============================================================
   * 一、陪伴
   * ============================================================ */
  var COMPANION_KEY = "akini_companion_state";
  var COMPANION_BG_KEY = "akini_companion_bg";
  var _companionSel = null;
  var _companionTimer = null;
  var _companionBg = ""; /* 内存缓存，进入时从 IDB 读 */

  /* 陪伴状态解析缓存：一条含图消息可达上百 KB，若每次渲染都 JSON.parse
     整段历史，内存会周期性翻倍（低端机闪退主因之一）。raw 字符串不变时复用结果。 */
  var _cStateRaw = null,
    _cStateCache = null;
  var COMPANION_RENDER_MAX = 80; /* 只渲染最近 80 条，旧消息仍在存储里 */
  var COMPANION_KEEP_MAX = 200; /* 存储最多保留 200 条，防止无限增长吃满配额 */
  function companionState() {
    try {
      var raw = lsGet(COMPANION_KEY, "null");
      if (raw === _cStateRaw) return _cStateCache;
      var v = JSON.parse(raw);
      _cStateRaw = raw;
      _cStateCache = v;
      return v;
    } catch (e) {
      return null;
    }
  }
  function saveCompanionState(st) {
    try {
      if (st && st.msgs && st.msgs.length > COMPANION_KEEP_MAX) {
        st.msgs = st.msgs.slice(-COMPANION_KEEP_MAX);
      }
    } catch (e) {}
    _cStateRaw = null;
    _cStateCache = st;
    var str = "";
    try {
      str = JSON.stringify(st);
    } catch (e) {
      return;
    }
    /* localStorage 5MB 硬上限：陪伴历史里的图片 base64 一旦把配额写爆，
       后续所有写入都会失败（表现为"闪退/数据丢失"）。超过 3MB 时从最旧的
       图片开始丢弃，只保留文字，确保设置、联系人等关键数据永远写得进去。 */
    var LIMIT = 3 * 1024 * 1024;
    try {
      var ms = (st && st.msgs) || [];
      for (var i = 0; i < ms.length && str.length > LIMIT; i++) {
        var m = ms[i];
        if (m && m.img && String(m.img).length > 20000) {
          delete m.img;
          m.imgGone = true;
          str = JSON.stringify(st);
        }
      }
    } catch (eT) {}
    lsSet(COMPANION_KEY, str);
  }

  function fmtDur(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600),
      m = Math.floor((s % 3600) / 60),
      ss = s % 60;
    function p(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return p(h) + ":" + p(m) + ":" + p(ss);
  }

  function showCompanionView(view) {
    var pv = $("companionPickerView"),
      mv = $("companionMainView");
    if (pv) pv.style.display = view === "picker" ? "flex" : "none";
    if (mv) mv.style.display = view === "main" ? "flex" : "none";
  }

  function applyCompanionBg() {
    var layer = $("companionBgLayer"),
      dim = $("companionBgDim");
    if (!layer || !dim) return;
    var app = $("app-companion");
    if (isImgSrc(_companionBg)) {
      layer.style.backgroundImage = "url(" + _companionBg + ")";
      layer.style.display = "block";
      dim.style.display = "block"; /* 更换背景图后整体带一层浅黑色 */
      if (app) app.classList.add("hasBg"); /* 气泡切自定义背景适配样式 */
    } else {
      layer.style.display = "none";
      dim.style.display = "none";
      if (app) app.classList.remove("hasBg"); /* 默认背景用默认气泡 */
    }
  }

  function renderCompanionMsgs(scrollBottom) {
    var box = $("companionMsgs");
    if (!box) return;
    var st = companionState();
    var msgs = (st && st.msgs) || [];
    if (!msgs.length) {
      box.innerHTML =
        '<div style="text-align:center;color:#bbb;font-size:13px;padding:26px 0 0;line-height:1.8">陪伴开始啦<br>在下面发条消息给对方吧~</div>';
      return;
    }
    /* 陪伴气泡不显示头像，仅消息内容居中。窗口化：只渲染最近 80 条 */
    box.innerHTML = "";
    var _start = msgs.length > COMPANION_RENDER_MAX ? msgs.length - COMPANION_RENDER_MAX : 0;
    msgs.slice(_start).forEach(function (m) {
      var me = m.side === "me";
      var row = document.createElement("div");
      row.className = "msg-row " + (me ? "me" : "other");
      row.setAttribute("data-ts", String(m.ts || Date.now()));
      row.style.paddingLeft = "0";
      row.style.paddingRight = "0";
      var bubbleHtml = m.img
        ? '<div class="bubble sticker-bubble" style="background:transparent;padding:0;box-shadow:none;border:none;"><img src="' +
          esc(m.img) +
          '" style="max-width:120px;max-height:120px;border-radius:8px;display:block;" loading="lazy" decoding="async" alt=""/></div>'
        : m.imgGone
          ? '<div class="bubble">[图片已清理]</div>'
          : '<div class="bubble">' + esc(m.text || "") + "</div>";
      row.innerHTML = '<div class="msg-content-line">' + bubbleHtml + "</div>";
      if (m.quote && window.__akiniQuoteCardHtml) {
        row.innerHTML +=
          '<div style="flex-basis:100%;width:100%;box-sizing:border-box;margin-top:2px;text-align:' +
          (me ? "right" : "left") +
          ';">' +
          window.__akiniQuoteCardHtml(m.quote.n, m.quote.t, m.quote.s, m.quote.mh) +
          "</div>";
      }
      box.appendChild(row);
      try {
        window.__akiniProcessMsgMeta(row);
      } catch (e) {}
    });
    if (scrollBottom !== false) box.scrollTop = box.scrollHeight;
  }

  /* 陪伴历史存储 key */
  var COMPANION_HISTORY_KEY = "akini_companion_history";

  function companionHistory() {
    try {
      return JSON.parse(lsGet(COMPANION_HISTORY_KEY, "[]")) || [];
    } catch (e) {
      return [];
    }
  }
  function saveCompanionHistory(arr) {
    lsSet(COMPANION_HISTORY_KEY, JSON.stringify(arr));
  }

  function pushCompanionHistory(st) {
    /* st: { cid, ts, msgs } → 记录对象名/时长/消息条数 */
    if (!st || !st.cid) return;
    var c = contactById(st.cid);
    var name = c ? c.name || "未命名" : "对方";
    var durMs = Date.now() - (st.ts || Date.now());
    var msgs = st.msgs || [];
    var msgCount = msgs.length;
    /* 聊天记录总结：取最后一条文本消息片段，无文本则显示条数 */
    var summary = "";
    for (var i = msgs.length - 1; i >= 0; i--) {
      var m = msgs[i];
      if (m && m.text && String(m.text).trim()) {
        summary = String(m.text).trim();
        break;
      }
    }
    if (!summary) summary = "共" + msgCount + "条消息";
    else if (summary.length > 30) summary = summary.substring(0, 30) + "…";
    var arr = companionHistory();
    var content = "";
    try {
      content = localStorage.getItem("akini_companion_content") || "";
    } catch (e) {}
    arr.unshift({
      cid: st.cid,
      name: name,
      avatar: c ? c.avatar || "" : "",
      duration: durMs,
      msgCount: msgCount,
      startTs: st.ts,
      endTs: Date.now(),
      summary: summary,
      content: content,
    });
    /* 最多保留 100 条 */
    if (arr.length > 100) arr.length = 100;
    saveCompanionHistory(arr);
  }

  function renderCompanionHistory() {
    var list = $("companionHistoryList");
    if (!list) return;
    var arr = companionHistory();
    if (!arr.length) {
      list.innerHTML =
        '<div style="text-align:center;color:#bbb;font-size:14px;padding:60px 0;line-height:1.8">暂无陪伴历史</div>';
      return;
    }
    list.innerHTML = arr
      .map(function (h) {
        var dur = fmtDur(h.duration || 0);
        var d = h.startTs ? new Date(h.startTs) : null;
        var dateStr = d
          ? d.getMonth() +
            1 +
            "月" +
            d.getDate() +
            "日 " +
            ("0" + d.getHours()).slice(-2) +
            ":" +
            ("0" + d.getMinutes()).slice(-2)
          : "";
        /* 头像按联系人 id 实时解析：退出陪伴时存下的 h.avatar 可能是空串
         （联系人头像存于 akini_contact_avatar_<id>，载入时机晚于历史归档），
         直接用 getTaAvatar 走与聊天列表一致的解析路径，避免永远显示默认头像。 */
        var avHtml = "";
        try {
          if (window.getTaAvatar) avHtml = window.getTaAvatar(h.cid);
        } catch (e) {}
        if (!avHtml) avHtml = avatarInner(h.avatar);
        return (
          '<div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #f0f0f0">' +
          '<div style="width:44px;height:44px;border-radius:50%;background:#e8e8e8;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center">' +
          avHtml +
          "</div>" +
          '<div style="flex:1;min-width:0">' +
          '<div style="font-size:15px;font-weight:600;color:#1a1a1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
          esc(h.name) +
          "</div>" +
          '<div style="font-size:12px;color:#999;margin-top:2px">' +
          esc(dateStr) +
          "</div>" +
          (h.summary
            ? '<div style="font-size:12px;color:#666;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
              esc(h.summary) +
              "</div>"
            : "") +
          "</div>" +
          '<div style="text-align:right;flex-shrink:0">' +
          '<div style="font-size:13px;color:#666">' +
          dur +
          "</div>" +
          '<div style="font-size:12px;color:#999;margin-top:2px">' +
          (h.msgCount || 0) +
          " 条聊天记录</div>" +
          "</div>" +
          "</div>"
        );
      })
      .join("");
  }

  function startCompanion(cid) {
    /* 距离只在开启陪伴时随机生成一次（0-1000），随会话固化保存；
       退出陪伴后下次开启才重新随机；计时每次从 0 开始（不累计） */
    /* 距离 0-100 米，保留一位小数 */
    var st = { cid: cid, ts: Date.now(), msgs: [], dist: Math.round(Math.random() * 1000) / 10 };
    saveCompanionState(st);
    enterCompanionMain(st);
  }

  /* 陪伴界面与首页聊天预览、双人头像、一起听（含总结卡片/详情）共用「交换双方头像位置」开关，
     开启时左右头像互换，关闭时还原；开关切换后由 __akiniRefreshCompanionAvatars 即时刷新 */
  function companionSwapped() {
    try {
      return !!window.isSwapped();
    } catch (e) {
      return false;
    }
  }
  function applyCompanionAvatars(c) {
    var myA = $("companionMyAvatar"),
      taA = $("companionTaAvatar");
    var mine = avatarInner(myAvatar()),
      other = avatarInner(c ? c.avatar : "");
    var sw = companionSwapped();
    if (myA) myA.innerHTML = sw ? other : mine;
    if (taA) taA.innerHTML = sw ? mine : other;
  }
  window.__akiniRefreshCompanionAvatars = function () {
    try {
      var st = companionState();
      if (!st || !st.cid) return;
      applyCompanionAvatars(contactById(st.cid));
    } catch (e) {}
  };

  function enterCompanionMain(st) {
    var c = contactById(st.cid);
    applyCompanionAvatars(c);
    var dd = $("companionDistance");
    if (dd) {
      if (typeof st.dist !== "number" || isNaN(st.dist)) {
        st.dist = Math.round(Math.random() * 1000) / 10;
        saveCompanionState(st);
      }
      dd.textContent = "TA距离你" + st.dist.toFixed(1) + "米";
    }
    applyCompanionBg();
    renderCompanionMsgs(false);
    showCompanionView("main");
    if (_companionTimer) {
      clearInterval(_companionTimer);
      _companionTimer = null;
    }
    var timerEl = $("companionTimer");
    var tick = function () {
      var cur = companionState();
      if (!cur) {
        if (timerEl) timerEl.textContent = "00:00:00";
        return;
      }
      if (timerEl) timerEl.textContent = fmtDur(Date.now() - cur.ts);
    };
    tick();
    _companionTimer = setInterval(tick, 1000);
  }

  function endCompanion() {
    /* 退出前归档陪伴历史（对象/时长/消息条数），再清空状态 */
    var st = companionState();
    if (st && st.cid) pushCompanionHistory(st);
    lsSet(COMPANION_KEY, '{"cleared":true}');
    if (_companionTimer) {
      clearInterval(_companionTimer);
      _companionTimer = null;
    }
    _companionSel = null;
    closeSheet("companionMenuSheet");
    /* 退出陪伴后回到「开始陪伴」首页，不回手机首页（和退出一起听行为一致） */
    try {
      var compApp = document.getElementById("app-companion");
      if (compApp) {
        compApp.style.display = "none";
        compApp.classList.remove("show");
      }
    } catch (e) {}
    if (typeof window.__akiniShowCompanionHome === "function") {
      window.__akiniShowCompanionHome();
    } else {
      var compHome = document.getElementById("companionHomeOverlay");
      if (compHome) compHome.style.display = "flex";
    }
  }

  function companionStickerPool(cid) {
    /* 该联系人专属表情包 */
    var out = [];
    try {
      if (typeof window.__akiniStickerSrcs === "function") {
        out = window.__akiniStickerSrcs(cid);
      } else {
        var own = window.getContactStickersSync(cid);
        (Array.isArray(own) ? own : []).forEach(function (it) {
          var s2 = "";
          if (typeof it === "string") s2 = it;
          else if (it && typeof it.s === "string") s2 = it.s;
          var blocked = it && typeof it === "object" && (it.b === 1 || it.b === true || it.b === "1");
          if (!blocked && /^data:image\//.test(s2)) out.push(s2);
        });
      }
    } catch (e) {}
    return out;
  }
  function showCompanionTyping() {
    /* 微信一致正在输入：消息区左下角、无头像、仅三点气泡 */
    var box = $("companionMsgs");
    if (!box || $("companionTyping")) return;
    var t = document.createElement("div");
    t.id = "companionTyping";
    t.className = "akcp-typing";
    t.innerHTML = '<span class="wt-dot"></span><span class="wt-dot"></span><span class="wt-dot"></span>';
    box.appendChild(t);
    box.scrollTop = box.scrollHeight;
  }
  function hideCompanionTyping() {
    var t = $("companionTyping");
    if (t) t.remove();
  }
  function scheduleCompanionReply(cid) {
    /* 回复节奏：设置页回复延迟范围（默认 2~5s）
       输入动态改为发消息后 ~0.4s 立即出现（微信真实体验是秒出），回复仍按延迟范围送达 */
    var dMin = parseFloat(lsGet("akini_num_replyDelayMin", "2"));
    var dMax = parseFloat(lsGet("akini_num_replyDelayMax", "5"));
    if (!(dMin >= 0)) dMin = 2;
    if (!(dMax >= dMin)) dMax = Math.max(dMin, 5);
    var delayMs = 1000 * (dMin + Math.random() * (dMax - dMin));
    setTimeout(function () {
      if (companionState()) showCompanionTyping();
    }, 400);
    setTimeout(function () {
      hideCompanionTyping();
      var cur = companionState();
      if (!cur) return;
      /* 表情包：概率与 原生 聊天一致（20%），仅用该联系人自己的专属收藏，裸图无气泡 */
      var stkProb = 0.2;
      if (Math.random() < stkProb) {
        var pool = companionStickerPool(cur.cid);
        if (pool.length) {
          cur.msgs = cur.msgs || [];
          cur.msgs.push({ side: "ta", img: pool[Math.floor(Math.random() * pool.length)], ts: Date.now() });
          saveCompanionState(cur);
          renderCompanionMsgs(true);
          __notifyCompanionMsg(cur.cid, "[表情包]");
          return;
        }
      }
      /* 文本回复：从该联系人字卡库抽取 */
      var t = "";
      try {
        t = window.pickWordCards ? window.pickWordCards(1, cur.cid) : "";
      } catch (e) {}
      t = (t || "").split("\n")[0].trim();
      if (!t) return;
      cur.msgs = cur.msgs || [];
      cur.msgs.push({ side: "ta", text: t, ts: Date.now() });
      saveCompanionState(cur);
      renderCompanionMsgs(true);
      __notifyCompanionMsg(cur.cid, t);
    }, delayMs);
  }
  /* 用户不在陪伴界面时，联系人消息触发局内通知（内部自动处理后台系统通知），与微信聊天一致 */
  function __notifyCompanionMsg(cid, msg) {
    try {
      var mv = $("companionMainView");
      var hidden = !mv || mv.style.display === "none";
      if (typeof window.showInAppNotif !== "function") return;
      var cc = getContactById(cid);
      /* 陪伴里每条消息都要有提示，界面开着也弹；只有不在界面时计未读角标 */
      if (hidden) {
        try {
          window.__akiniIncrFeatureUnread && window.__akiniIncrFeatureUnread("companion");
        } catch (eU) {}
      }
      window.showInAppNotif({
        app: "陪伴",
        appIcon: "🎧",
        avatar: (cc && cc.avatar) || "",
        name: (cc && cc.name) || "陪伴对象",
        fullContent: true,
        msg: msg || "",
        onTap: function () {
          try {
            window.__openCompanion && window.__openCompanion();
          } catch (e0) {}
        },
      });
    } catch (e) {}
  }
  function sendCompanionMsg(imgUrl) {
    var st = companionState();
    if (!st) return;
    var input = $("companionMsgInput");
    var v = imgUrl ? "" : ((input && input.value) || "").trim();
    if (!imgUrl && !v) return;
    /* 引用：读取输入框上的 data-quote（长按消息"引用"写入），随消息存到 quote 字段 */
    var quote = null;
    if (!imgUrl && input && input.getAttribute("data-quote")) {
      var q = input.getAttribute("data-quote") || "";
      var qn = q.replace(/[：:].*/, "").trim() || q;
      var qt = q.length > qn.length ? q.slice(qn.length).replace(/^[：:]/, "").trim() : "";
      quote = {
        n: qn,
        t: qt,
        s: input.getAttribute("data-quote-sticker") || "",
        mh: input.getAttribute("data-quote-sticker-mh") || "",
      };
    }
    st.msgs = st.msgs || [];
    st.msgs.push(
      imgUrl
        ? { side: "me", img: imgUrl, ts: Date.now() }
        : { side: "me", text: v, ts: Date.now(), quote: quote },
    );
    saveCompanionState(st);
    if (input) {
      input.value = "";
      (input.removeAttribute("data-quote"),
        input.removeAttribute("data-quote-sticker"),
        input.removeAttribute("data-quote-sticker-mh"),
        (input.placeholder = input.__origPh || "说点什么…"));
      var qb = $("companionQuoteBar");
      qb && qb.classList.remove("show");
    }
    renderCompanionMsgs(true);
    scheduleCompanionReply(st.cid);
  }

  window.__openCompanion = function () {
    idbGet(COMPANION_BG_KEY, function (v) {
      _companionBg = v || "";
      applyCompanionBg();
    });
    /* 会话保持（与一起听一致）——存在进行中的陪伴会话时直接回到陪伴主界面，
       切出/返回/刷新都不重置；仅「退出陪伴」主动操作才清除会话回选人页 */
    var st = companionState();
    if (st && st.cid && contactById(st.cid)) {
      enterCompanionMain(st);
      return;
    }
    var d = window.__akiniDefaultContact && window.__akiniDefaultContact();
    if (d) {
      _companionSel = d.id;
      startCompanion(d.id);
      return;
    }
    _companionSel = null;
    goHome();
  };
  window.companionState = companionState;

  function bindCompanion() {
    var back1 = $("companionBackBtn"),
      back2 = $("companionMainBackBtn");
    var confirm = $("companionConfirmBtn");
    var histBtn = $("companionHistoryBtn");
    var histClose = $("companionHistoryClose");
    var histOverlay = $("companionHistoryOverlay");
    var menuBtn = $("companionMenuBtn");
    var menuCancel = $("companionMenuCancel");
    var menuSheet = $("companionMenuSheet");
    var actBg = $("companionActBg");
    var actBgReset = $("companionActBgReset");
    var actExit = $("companionActExit");
    var bgInput = $("companionBgInput");
    var msgInput = $("companionMsgInput");
    var emojiBtn = $("companionEmojiBtn");
    var emojiSheet = $("companionEmojiSheet");

    if (back1) back1.addEventListener("click", goHome);
    if (back2) back2.addEventListener("click", goHome);
    if (histBtn)
      histBtn.addEventListener("click", function () {
        renderCompanionHistory();
        openSheet("companionHistoryOverlay");
      });
    if (histClose)
      histClose.addEventListener("click", function () {
        closeSheet("companionHistoryOverlay");
      });
    if (histOverlay)
      histOverlay.addEventListener("click", function (e) {
        if (e.target === histOverlay) closeSheet("companionHistoryOverlay");
      });
    if (confirm)
      confirm.addEventListener("click", function () {
        if (!_companionSel) return;
        startCompanion(_companionSel);
      });

    if (menuBtn)
      menuBtn.addEventListener("click", function () {
        openSheet("companionMenuSheet");
      });
    if (menuCancel)
      menuCancel.addEventListener("click", function () {
        closeSheet("companionMenuSheet");
      });
    if (menuSheet)
      menuSheet.addEventListener("click", function (e) {
        if (e.target === menuSheet) closeSheet("companionMenuSheet");
      });
    if (actBg)
      actBg.addEventListener("click", function () {
        closeSheet("companionMenuSheet");
        if (bgInput) bgInput.click();
      });
    if (actBgReset)
      actBgReset.addEventListener("click", function () {
        closeSheet("companionMenuSheet");
        _companionBg = "";
        idbSet(COMPANION_BG_KEY, "");
        applyCompanionBg();
      });
    if (actExit) actExit.addEventListener("click", endCompanion);
    if (bgInput)
      bgInput.addEventListener("change", function () {
        var f = this.files && this.files[0];
        this.value = "";
        if (!f) return;
        window.__akiniReadImageOriginal(f, function (url) {
          if (!url) return;
          _companionBg = url;
          idbSet(COMPANION_BG_KEY, url);
          applyCompanionBg();
        });
      });

    if (msgInput)
      msgInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          sendCompanionMsg();
        }
      });

    if (emojiBtn)
      emojiBtn.addEventListener("click", function () {
        /* 与主聊天表情面板同款（头像横滑条 + 52px 流式小图），贴在输入栏上方 */
        if (typeof window.__openStickerPickPanel === "function")
          window.__openStickerPickPanel(function (src) {
            sendCompanionMsg(src);
          }, emojiBtn.parentElement);
      });
    if (emojiSheet)
      emojiSheet.addEventListener("click", function (e) {
        if (e.target === emojiSheet) closeSheet("companionEmojiSheet");
      });
  }

  /* ---------- 启动 ---------- */
  function boot() {
    bindCompanion();
  }
  if (document.readyState === "loading") {
    /* ---------- 陪伴头像光环颜色自定义（RGB 三通道滑杆自由调色） ---------- */
    function hslToRgb(h, s, l) {
      s /= 100;
      l /= 100;
      var k = function (n) {
        return (n + h / 30) % 12;
      };
      var a = s * Math.min(l, 1 - l);
      var f = function (n) {
        return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      };
      return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
    }
    function readHaloRgb() {
      var r = lsGet("akini_halo_r", ""),
        g = lsGet("akini_halo_g", ""),
        b = lsGet("akini_halo_b", "");
      if (r === "" || g === "" || b === "") {
        /* 旧版 HSL 数据一次性迁移为 RGB */
        var oh = parseInt(lsGet("akini_halo_hue", "335"), 10) || 0;
        var os = parseInt(lsGet("akini_halo_sat", "100"), 10);
        if (isNaN(os)) os = 100;
        var ol = parseInt(lsGet("akini_halo_light", "75"), 10);
        if (isNaN(ol)) ol = 75;
        var c = hslToRgb(oh, os, ol);
        r = String(c[0]);
        g = String(c[1]);
        b = String(c[2]);
        lsSet("akini_halo_r", r);
        lsSet("akini_halo_g", g);
        lsSet("akini_halo_b", b);
      }
      return { r: parseInt(r, 10) || 0, g: parseInt(g, 10) || 0, b: parseInt(b, 10) || 0 };
    }
    function applyHaloColor() {
      var c = readHaloRgb();
      var r = c.r,
        g = c.g,
        b = c.b;
      /* 浅色变体：与白色混合 25%，用于弧光尾段，同一颜色的明暗层次 */
      var r2 = Math.round(r + (255 - r) * 0.25),
        g2 = Math.round(g + (255 - g) * 0.25),
        b2 = Math.round(b + (255 - b) * 0.25);
      var st = document.getElementById("akiniHaloStyle");
      if (!st) {
        st = document.createElement("style");
        st.id = "akiniHaloStyle";
        document.head.appendChild(st);
      }
      st.textContent =
        ".akcp-halo{border-color:rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",.5)!important}" +
        ".akcp-halo::before{background:radial-gradient(circle,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",.38) 52%,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",.12) 66%,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",0) 74%)!important}" +
        ".akcp-halo::after{background:conic-gradient(from 0deg,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",0) 0deg,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",.95) 40deg,rgba(" +
        r2 +
        "," +
        g2 +
        "," +
        b2 +
        ",.95) 80deg,rgba(" +
        r +
        "," +
        g +
        "," +
        b +
        ",0) 125deg)!important}";
    }
    function ensureHaloDom() {
      if ($("akiniHaloModal")) return;
      var m = document.createElement("div");
      m.id = "akiniHaloModal";
      m.style.cssText =
        "display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:6020;align-items:center;justify-content:center";
      m.innerHTML =
        '<div style="width:88%;max-width:340px;background:#fff;border-radius:16px;padding:18px 16px 14px;box-sizing:border-box">' +
        '<div style="font-size:16px;font-weight:700;color:#1a1a1a;text-align:center;margin-bottom:14px">更改头像光环颜色</div>' +
        '<div style="display:flex;justify-content:center;margin-bottom:16px"><div id="akiniHaloPreview" style="width:64px;height:64px;border-radius:50%;background:#eee;position:relative"><div class="akcp-halo" style="position:absolute;inset:-2px"></div></div></div>' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span style="font-size:13px;color:#666;width:28px;flex-shrink:0">红色</span>' +
        '<input id="akiniHaloR" class="akini-rgb-slider" type="range" min="0" max="255" value="224"/>' +
        '<span id="akiniHaloRv" class="akini-rgb-val">224</span></div>' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span style="font-size:13px;color:#666;width:28px;flex-shrink:0">绿色</span>' +
        '<input id="akiniHaloG" class="akini-rgb-slider" type="range" min="0" max="255" value="96"/>' +
        '<span id="akiniHaloGv" class="akini-rgb-val">96</span></div>' +
        '<div style="display:flex;align-items:center;gap:10px"><span style="font-size:13px;color:#666;width:28px;flex-shrink:0">蓝色</span>' +
        '<input id="akiniHaloB" class="akini-rgb-slider" type="range" min="0" max="255" value="138"/>' +
        '<span id="akiniHaloBv" class="akini-rgb-val">138</span></div>' +
        '<div style="display:flex;gap:10px;margin-top:18px"><button id="akiniHaloCancel" type="button" style="flex:1;height:42px;border-radius:10px;border:1px solid #e0e0e0;background:#f8f8f8;color:#555;font-size:15px;cursor:pointer">取消</button><button id="akiniHaloOk" type="button" style="flex:1;height:42px;border-radius:10px;border:none;background:#1a1a1a;color:#fff;font-size:15px;font-weight:600;cursor:pointer">保存</button></div>' +
        "</div>";
      document.body.appendChild(m);
      /* 白边圆环 thumb（内填当前颜色）+ 数值框样式 */
      var st2 = document.createElement("style");
      st2.textContent =
        ".akini-rgb-slider{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:14px;border-radius:7px;outline:none;background:#eee}" +
        ".akini-rgb-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:26px;height:26px;border-radius:50%;background:var(--akini-thumb-c,#fff);border:4px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.35);cursor:pointer;box-sizing:border-box}" +
        ".akini-rgb-slider::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:var(--akini-thumb-c,#fff);border:4px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.35);cursor:pointer}" +
        ".akini-rgb-val{min-width:44px;padding:6px 0;text-align:center;background:#1a1a1a;color:#fff;border-radius:10px;font-size:14px;font-weight:600;flex-shrink:0}";
      document.head.appendChild(st2);
      var upd = function () {
        var r = +$("akiniHaloR").value,
          g = +$("akiniHaloG").value,
          b = +$("akiniHaloB").value;
        $("akiniHaloRv").textContent = r;
        $("akiniHaloGv").textContent = g;
        $("akiniHaloBv").textContent = b;
        /* 轨道联动渐变：保持另外两通道不变，展示本通道 0→255 的颜色走向（同截图） */
        $("akiniHaloR").style.background =
          "linear-gradient(90deg,rgb(0," + g + "," + b + "),rgb(255," + g + "," + b + "))";
        $("akiniHaloG").style.background =
          "linear-gradient(90deg,rgb(" + r + ",0," + b + "),rgb(" + r + ",255," + b + "))";
        $("akiniHaloB").style.background =
          "linear-gradient(90deg,rgb(" + r + "," + g + ",0),rgb(" + r + "," + g + ",255))";
        /* 三条滑杆的圆环内都填当前合成色 */
        m.style.setProperty("--akini-thumb-c", "rgb(" + r + "," + g + "," + b + ")");
        var pv = $("akiniHaloPreview").querySelector(".akcp-halo");
        if (pv) pv.style.borderColor = "rgba(" + r + "," + g + "," + b + ",.5)";
        /* 实时整体预览 */
        var r2 = Math.round(r + (255 - r) * 0.25),
          g2 = Math.round(g + (255 - g) * 0.25),
          b2 = Math.round(b + (255 - b) * 0.25);
        var st = document.getElementById("akiniHaloPrevStyle");
        if (!st) {
          st = document.createElement("style");
          st.id = "akiniHaloPrevStyle";
          document.head.appendChild(st);
        }
        st.textContent =
          "#akiniHaloPreview .akcp-halo::before{background:radial-gradient(circle,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",.38) 52%,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",.12) 66%,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",0) 74%)!important}" +
          "#akiniHaloPreview .akcp-halo::after{background:conic-gradient(from 0deg,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",0) 0deg,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",.95) 40deg,rgba(" +
          r2 +
          "," +
          g2 +
          "," +
          b2 +
          ",.95) 80deg,rgba(" +
          r +
          "," +
          g +
          "," +
          b +
          ",0) 125deg)!important}";
      };
      $("akiniHaloR").addEventListener("input", upd);
      $("akiniHaloG").addEventListener("input", upd);
      $("akiniHaloB").addEventListener("input", upd);
      $("akiniHaloCancel").addEventListener("click", function () {
        m.style.display = "none";
      });
      m.addEventListener("click", function (e) {
        if (e.target === m) m.style.display = "none";
      });
      $("akiniHaloOk").addEventListener("click", function () {
        lsSet("akini_halo_r", $("akiniHaloR").value);
        lsSet("akini_halo_g", $("akiniHaloG").value);
        lsSet("akini_halo_b", $("akiniHaloB").value);
        applyHaloColor();
        m.style.display = "none";
      });
    }
    function bindHaloMenu() {
      var btn = $("companionActHalo");
      if (!btn || btn._haloBound) return;
      btn._haloBound = true;
      btn.addEventListener("click", function () {
        closeSheet("companionMenuSheet");
        ensureHaloDom();
        var c = readHaloRgb();
        $("akiniHaloR").value = c.r;
        $("akiniHaloG").value = c.g;
        $("akiniHaloB").value = c.b;
        $("akiniHaloR").dispatchEvent(new Event("input"));
        $("akiniHaloModal").style.display = "flex";
      });
    }
    applyHaloColor();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        setTimeout(bindHaloMenu, 450);
      });
    } else {
      setTimeout(bindHaloMenu, 450);
    }
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
    try {
      applyHaloColor();
    } catch (e) {}
    setTimeout(bindHaloMenu, 450);
  }
})();
