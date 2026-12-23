(function () {
  function killActiveMsg() {
    try {
      if (window.__activeMsgTimer) {
        clearTimeout(window.__activeMsgTimer);
        window.__activeMsgTimer = null;
      }
    } catch (e) {}
    try {
      if (window.__akiniActiveMsgTimer) {
        clearTimeout(window.__akiniActiveMsgTimer);
        window.__akiniActiveMsgTimer = null;
      }
    } catch (e) {}
    
window._akiniActiveMsgAction = null;

  }
  window.__akiniKillActiveMsg = killActiveMsg;
  killActiveMsg();
  // 存储恢复完成后，按用户真实的开关值重排定时器（用户开着就让它跑）
  var waited = 0;
  var iv = setInterval(function () {
    waited += 200;
    if (window.__akiniStorageRestored || window.__akiniRestoreSettled || waited > 10000) {
      clearInterval(iv);
      try {
        window._akiniRescheduleActiveMsg(true);
      } catch (e) {}
    }
  }, 200);
})();
/* ===== 冷启动时聊天页先于数据恢复打开 → 页面空白（名字为空、消息为空）的兜底 =====
   主屏幕 PWA 冷启动较慢，用户可能在 IDB 对账完成前就进入了聊天页，此时联系人/历史都还没
   回填，openChat 渲染出来就是全空；恢复完成后没有任何地方重绘，页面就一直空着。
   这里在恢复完成后检查：聊天页可见 + 没有消息 + 连名字都为空时，重开当前聊天。 ===== */
(function () {
  function fixBlankChat() {
    try {
      var chat = document.getElementById("app-chat");
      if (!chat) return;
      var visible = chat.classList.contains("show") || (chat.style.display && chat.style.display !== "none");
      if (!visible) return;
      var body = document.getElementById("chatBody");
      if (body && body.querySelector(".msg-row")) return;
      var nameEl = document.getElementById("chatTaName");
      if (nameEl && String(nameEl.textContent || "").trim()) return;
      var aid =
        window.akiniContacts && window.akiniContacts.getActiveChatId ? window.akiniContacts.getActiveChatId() : null;
      if (!aid || typeof window.openChat !== "function") return;
      window.openChat(aid, true);
    } catch (e) {}
  }
  window.addEventListener("akini-storage-restored", function () {
    setTimeout(fixBlankChat, 250);
  });
  if (window.__akiniStorageRestored) setTimeout(fixBlankChat, 250);
})();
(function () {
  function bind() {
    if (window.__akiniCtxMenuFallback) return;
    window.__akiniCtxMenuFallback = true;
    document.addEventListener(
      "click",
      function (e) {
        try {
          if (document.body.classList.contains("akini-fav-selecting")) return;
          if (e.target.closest && e.target.closest("#msgContextMenu")) return;
          var b = e.target.closest ? e.target.closest(".bubble") : null;
          if (!b) return;
          /* 自带点击逻辑的卡片放行：一起听总结/邀请、商店代付赠送、问卷答题。
           这些卡片的中断会让自身 onclick / 问卷委托失效，只剩消息右键菜单。 */
          if (
            b.classList.contains("music-end-bubble") ||
            b.classList.contains("music-invite-bubble") ||
            b.classList.contains("music-recommend-bubble") ||
            b.classList.contains("shop-card-bubble") ||
            b.classList.contains("survey-bubble") ||
            b.classList.contains("transfer-bubble") ||
            b.classList.contains("sticker-bubble") ||
            b.classList.contains("redpacket-bubble")
          )
            return;
          var chatBody = document.getElementById("chatBody");
          if (!chatBody || !chatBody.contains(b)) return;
          var row = b.closest(".msg-row");
          if (!row || row.classList.contains("system")) return;
          var menu = document.getElementById("msgContextMenu");
          if (menu && menu.style.display === "block") return;
          e.stopImmediatePropagation();
          /* 派发 contextmenu 让 core 设置内部 n 状态并弹出菜单，按钮由 core 原生处理 */
          try {
            var ev;
            if (window.MouseEvent) {
              ev = new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX: e.clientX,
                clientY: e.clientY,
              });
            } else {
              ev = document.createEvent("MouseEvents");
              ev.initMouseEvent(
                "contextmenu",
                true,
                true,
                window,
                1,
                e.screenX || 0,
                e.screenY || 0,
                e.clientX || 0,
                e.clientY || 0,
                false,
                false,
                false,
                false,
                0,
                null,
              );
            }
            b.dispatchEvent(ev);
          } catch (err) {}
        } catch (_) {}
      },
      true,
    );
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
(!(function () {
  function t() {
    var t = document.getElementById("testPushBtn");
    t &&
      !t._akiniBound &&
      ((t._akiniBound = 1),
      t.addEventListener("click", function () {
        if ("Notification" in window) {
          var t = function () {
            var t = {
              body: "这是一条测试通知，推送功能正常",
              icon: "./favicon.png",
              tag: "akini_test_" + Date.now(),
              renotify: !0,
            };
            if (window.__akiniSystemNotify) window.__akiniSystemNotify("Akini · 测试推送", t);
            else
              try {
                new Notification("Akini · 测试推送", t);
              } catch (t) {
                alert("通知发送失败：" + t.message);
              }
            /* iOS 在应用处于前台时会把系统通知横幅延迟投递（系统行为，无法绕过），
               用户点了没反应会以为坏了，所以给个即时反馈说明。 */
            try {
              var _ios = /iP(hone|ad|od)/.test(navigator.userAgent || "");
              if (_ios && !document.hidden) {
                var _msg = "测试通知已发送。\niOS 会在应用打开时延迟显示系统通知横幅——按 Home 键退回主屏幕（或锁屏），通知会立刻弹出。";
                if (window.__akiniCenterModal) window.__akiniCenterModal("测试推送", _msg);
                else if (window.__akiniToast) window.__akiniToast("已发送，退回主屏幕可见横幅");
              }
            } catch (_) {}
          };
          if ("granted" !== Notification.permission)
            if ("denied" !== Notification.permission) {
              var e = !1,
                n = function (n) {
                  if (!e)
                    if (((e = !0), "granted" === n)) t();
                    else {
                      var i = /iP(hone|ad|od)/.test(navigator.userAgent || "");
                      alert(
                        i
                          ? "未获得通知权限。如果没有弹出系统授权框：请确认 iOS ≥ 16.4，并且是从主屏幕图标（不是浏览器标签页）打开的 Akini；已拒绝过的话请到「设置 → 通知 → Akini」里手动开启"
                          : "请先允许通知权限后再测试",
                      );
                    }
                };
              try {
                var i = Notification.requestPermission(function (t) {
                  n(t);
                });
                i &&
                  i.then &&
                  i.then(n).catch(function () {
                    n(Notification.permission);
                  });
              } catch (t) {
                n(Notification.permission);
              }
              setTimeout(function () {
                e || n(Notification.permission);
              }, 6e3);
            } else {
              var a = /iP(hone|ad|od)/.test(navigator.userAgent || "");
              alert(
                a
                  ? "通知权限之前被拒绝了。请打开 iPhone「设置 → 通知」，找到 Akini（主屏幕图标那个），打开「允许通知」，再回来测试"
                  : "通知权限已被拒绝，请在浏览器地址栏左侧的锁形图标 → 网站设置 → 通知中改为「允许」后再测试",
              );
            }
          else t();
        } else alert("当前浏览器不支持系统通知");
      }));
  }
  function e() {
    var t = document.getElementById("openAndroidKeepAliveModalBtn"),
      e = document.getElementById("androidKeepAliveModal"),
      n = document.getElementById("androidKeepAliveModalClose"),
      i = document.getElementById("androidTutorialGotItBtn"),
      a = document.getElementById("androidTutorialTestPushBtn");
    function r(t) {
      e.style.display = "none";
    }
    e &&
      (t &&
        !t._akiniBound &&
        ((t._akiniBound = !0),
        t.addEventListener("click", function (t) {
          e.style.display = "flex";
        })),
      n && !n._akiniBound && ((n._akiniBound = !0), n.addEventListener("click", r)),
      i && !i._akiniBound && ((i._akiniBound = !0), i.addEventListener("click", r)),
      e.addEventListener("click", function (t) {
        t.target === e && r(t);
      }),
      a &&
        !a._akiniBound &&
        ((a._akiniBound = !0),
        a.addEventListener("click", function (t) {
          var e = document.getElementById("testPushBtn");
          e && e.click();
        })));
  }
  function n() {
    var t = document.getElementById("openIOSKeepAliveModalBtn"),
      e = document.getElementById("iosKeepAliveModal"),
      n = document.getElementById("iosKeepAliveModalClose"),
      i = document.getElementById("iosTutorialGotItBtn"),
      a = document.getElementById("iosTutorialTestPushBtn");
    function r(t) {
      e.style.display = "none";
    }
    e &&
      (t &&
        !t._akiniBound &&
        ((t._akiniBound = !0),
        t.addEventListener("click", function (t) {
          e.style.display = "flex";
        })),
      n && !n._akiniBound && ((n._akiniBound = !0), n.addEventListener("click", r)),
      i && !i._akiniBound && ((i._akiniBound = !0), i.addEventListener("click", r)),
      e.addEventListener("click", function (t) {
        t.target === e && r(t);
      }),
      a &&
        !a._akiniBound &&
        ((a._akiniBound = !0),
        a.addEventListener("click", function (t) {
          var e = document.getElementById("testPushBtn");
          e && e.click();
        })));
  }
  ("loading" === document.readyState ? document.addEventListener("DOMContentLoaded", t) : t(),
    "loading" === document.readyState ? document.addEventListener("DOMContentLoaded", e) : e(),
    "loading" === document.readyState ? document.addEventListener("DOMContentLoaded", n) : n(),
    (document.getElementById("app-music") || document).addEventListener(
      "touchmove",
      function (t) {
        try {
          var e = document.getElementById("app-music");
          if (!e || "none" === e.style.display || !e.classList.contains("show")) return;
          var n = t.target;
          if (!n || !e.contains(n)) return;
          if (
            n.closest &&
            n.closest(
              "#musicPlaylistContainer,#musicContactList,#musicMenuPanel,#musicChatModal,.music-scrollable,input,textarea,button",
            )
          )
            return;
          t.preventDefault();
        } catch (t) {}
      },
      { passive: !1 },
    ));
})(),
  (function () {
    "use strict";
    function t(t) {
      return "icity" === t ? "akini_icity_notifications" : "akini_friends_notifications";
    }
    function e(e) {
      try {
        var n = localStorage.getItem(t(e));
        return (null == n && (n = localStorage.getItem(t(e) + "_backup")), JSON.parse(n || "[]"));
      } catch (t) {
        return [];
      }
    }
    function n(e, n) {
      try {
        var i = JSON.stringify(n);
        localStorage.setItem(t(e), i);
        try {
          localStorage.setItem(t(e) + "_backup", i);
        } catch (t) {}
      } catch (t) {}
    }
    function notifMomentId(item) {
      if (!item) return "";
      var id = item.momentId || item.postId || item.diaryId || item.targetId || "";
      return String(id);
    }
    function removeMomentNotifs(app, moment) {
      try {
        var ids = [];
        if (moment && "object" == typeof moment) {
          if (moment.id != null) ids.push(String(moment.id));
          if (moment.ts != null) ids.push(String(moment.ts));
        } else if (moment != null && "" !== String(moment)) ids.push(String(moment));
        if (!ids.length) return;
        var list = e(app);
        var kept = list.filter(function (item) {
          return ids.indexOf(notifMomentId(item)) < 0;
        });
        if (kept.length !== list.length) {
          n(app, kept);
          window.__updateHomeBadges && window.__updateHomeBadges();
        }
      } catch (t) {}
    }
    function findNotifMoment(app, id) {
      var target = String(id == null ? "" : id);
      var list = [];
      try {
        if ("icity" === app) {
          list = window.__akiniGetIcity
            ? window.__akiniGetIcity()
            : JSON.parse(localStorage.getItem("akini_icity_diaries") || "[]");
        } else {
          list = (window.__akiniGetPosts ? window.__akiniGetPosts() : [])
            .filter(function (item) {
              return "icity" !== item.source;
            })
            .sort(function (a, b) {
              return (b.ts || 0) - (a.ts || 0);
            });
        }
      } catch (t) {
        list = [];
      }
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (!item) continue;
        if (
          (item.id != null && String(item.id) === target) ||
          (item.ts != null && String(item.ts) === target)
        )
          return { item: item, index: i };
      }
      return { item: null, index: -1 };
    }
    function openMomentFromNotif(app, momentId) {
      var modal = document.getElementById("icity" === app ? "icityNotifModal" : "friendsNotifModal");
      if (modal) {
        modal.classList.remove("open");
        modal.style.display = "none";
      }
      var target = String(momentId == null ? "" : momentId);
      if (!target) return;
      try {
        window.navTo && window.navTo("icity" === app ? "icity" : "friends");
      } catch (t) {}
      setTimeout(function () {
        var found = findNotifMoment(app, target);
        if (!found.item) {
          window.__akiniToast && window.__akiniToast("对应动态已删除");
          return;
        }
        if ("icity" === app) {
          try {
            window.akiniGoIcityTab && window.akiniGoIcityTab("1");
          } catch (t) {}
          if (window.openIcityDetail) {
            window.openIcityDetail(found.item);
            return;
          }
          var entries = document.querySelectorAll(".icity-diary-entry");
          for (var i = 0; i < entries.length; i++) {
            if (String(entries[i].getAttribute("data-diary-id")) === String(found.item.id)) {
              entries[i].scrollIntoView({ behavior: "smooth", block: "center" });
              return;
            }
          }
          return;
        }
        var requiredLimit = Math.max(30, Math.ceil((found.index + 1) / 30) * 30);
        if (!window.__akiniPostLimit || window.__akiniPostLimit < requiredLimit)
          window.__akiniPostLimit = requiredLimit;
        window._renderPosts && window._renderPosts();
        setTimeout(function () {
          var posts = document.querySelectorAll("#postList .post-item");
          var targetEl = null;
          for (var i = 0; i < posts.length; i++) {
            if (String(posts[i].getAttribute("data-post-id")) === String(found.item.id)) {
              targetEl = posts[i];
              break;
            }
          }
          if (!targetEl) return;
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
          var oldShadow = targetEl.style.boxShadow;
          targetEl.style.transition = "box-shadow .3s";
          targetEl.style.boxShadow = "0 0 0 2px #1a1a1a";
          setTimeout(function () {
            targetEl.style.boxShadow = oldShadow || "";
          }, 1600);
        }, 30);
      }, 100);
    }
    window.__akiniRemoveMomentNotifs = removeMomentNotifs;
    window.__akiniOpenMomentFromNotif = openMomentFromNotif;
    function i(t, e) {
      var n = (function (t) {
        var e = document.getElementById(t);
        if (!e) return null;
        var n = e.querySelector(".icon-wrap") || e;
        ((n.style.position = "relative"), (n.style.overflow = "visible"));
        var i = n.querySelector(".home-badge");
        return (
          i ||
            (((i = document.createElement("span")).className = "home-badge"),
            i.setAttribute("data-count", "0"),
            (i.textContent = ""),
            n.appendChild(i)),
          i
        );
      })(t);
      n &&
        (e > 0
          ? ((n.textContent = e > 99 ? "99+" : String(e)),
            n.setAttribute("data-count", String(e)),
            n.style.setProperty("display", "inline-flex", "important"),
            n.style.setProperty("visibility", "visible", "important"),
            n.style.setProperty("opacity", "1", "important"),
            (n.style.alignItems = "center"),
            (n.style.justifyContent = "center"))
          : ((n.textContent = ""),
            n.setAttribute("data-count", "0"),
            n.style.setProperty("display", "none", "important"),
            n.style.setProperty("visibility", "hidden", "important"),
            n.style.setProperty("opacity", "0", "important")));
    }
    function a(t) {
      try {
        return Math.max(0, parseInt(localStorage.getItem("akini_" + t + "_unread") || "0", 10) || 0);
      } catch (t) {
        return 0;
      }
    }
    function r(t) {
      var n = document.getElementById("icity" === t ? "icityNotifBadge" : "friendsNotifBadge");
      if (n) {
        var i = e(t).filter(function (t) {
          return !t.read;
        }).length;
        i > 0
          ? ((n.textContent = i > 99 ? "99+" : String(i)),
            n.setAttribute("data-count", String(i)),
            n.style.setProperty("display", "inline-flex", "important"),
            n.style.setProperty("visibility", "visible", "important"),
            n.style.setProperty("opacity", "1", "important"),
            (n.style.alignItems = "center"),
            (n.style.justifyContent = "center"),
            (n.style.background = "#ffffff"),
            (n.style.color = "#1a1a1a"),
            (n.style.border = "1px solid rgba(0,0,0,.1)"),
            (n.style.boxShadow = "0 1px 4px rgba(0,0,0,.18)"),
            (n.style.fontWeight = "600"))
          : ((n.textContent = ""),
            n.setAttribute("data-count", "0"),
            n.style.setProperty("display", "none", "important"),
            n.style.setProperty("visibility", "hidden", "important"),
            n.style.setProperty("opacity", "0", "important"));
      }
    }
    function o() {}
    function c(t) {
      var i = document.getElementById("icity" === t ? "icityNotifList" : "friendsNotifList");
      if (i) {
        var a = e(t).slice().reverse();
        if (((i.innerHTML = ""), a.length)) {
          a.forEach(function (e) {
            var n = document.createElement("div");
            n.style.cssText =
              "background:#fff;padding:12px 14px;display:flex;gap:12px;align-items:flex-start;cursor:pointer;-webkit-tap-highlight-color:transparent;border-bottom:1px solid #f0f0f0;";
            var a = (function (t, e) {
                try {
                  if ("icity" === t) {
                    for (
                      var n = localStorage.getItem("akini_icity_diaries"), i = n ? JSON.parse(n) : [], a = 0;
                      a < i.length;
                      a++
                    )
                      if (String(i[a] && i[a].id) === String(e)) {
                        var r = i[a];
                        return { img: (r.images && r.images[0]) || "", text: (r.text || "").trim() };
                      }
                  } else
                    for (var o = window.__akiniGetPosts ? window.__akiniGetPosts() : [], c = 0; c < o.length; c++)
                      if (String(o[c] && o[c].id) === String(e)) {
                        var s = o[c];
                        return {
                          img: s.img || (s.images && s.images[0]) || "",
                          text: (s.text || s.content || "").trim(),
                        };
                      }
                } catch (t) {}
                return { img: "", text: "" };
              })(t, e.momentId),
              r =
                "like" === e.type
                  ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#666" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px;min-width:18px;min-height:18px;flex-shrink:0;display:inline-block;vertical-align:middle;"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>'
                  : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#666" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px;min-width:18px;min-height:18px;flex-shrink:0;display:inline-block;vertical-align:middle;"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
              o = "";
            o =
              "reply" === e.type
                ? '<span style="font-size:12px;color:#888;flex-shrink:0;">回复了' +
                  String(e.replyTo || "").replace(/</g, "&lt;") +
                  "：</span>" +
                  (e.sticker
                    ? '<img src="' +
                      e.sticker +
                      '" style="width:26px;height:26px;object-fit:contain;border-radius:4px;flex-shrink:0;" alt=""/>'
                    : '<span style="font-size:12px;color:#888;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;">' +
                      String(e.text || "").replace(/</g, "&lt;") +
                      "</span>")
                : e.sticker
                  ? '<img src="' +
                    e.sticker +
                    '" style="width:28px;height:28px;object-fit:contain;border-radius:4px;flex-shrink:0;" alt=""/>'
                  : e.text
                    ? '<span style="font-size:12px;color:#888;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;">' +
                      String(e.text).replace(/</g, "&lt;") +
                      "</span>"
                    : "";
            var c,
              l = a.img
                ? '<div style="width:56px;height:56px;border-radius:6px;overflow:hidden;flex-shrink:0;background:#eee;"><img src="' +
                  a.img +
                  '" style="width:100%;height:100%;object-fit:cover;" alt=""/></div>'
                : '<div style="width:72px;flex-shrink:0;font-size:12px;color:#666;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;word-break:break-all;">' +
                  (a.text || "").replace(/</g, "&lt;") +
                  "</div>";
            ((n.innerHTML =
              '<div style="width:40px;height:40px;border-radius:50%;background:#eee;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center;">' +
              ((c = "string" == typeof e.avatar ? e.avatar : ""),
              (c && 0 === c.indexOf("data:")
                ? '<img src="' + c + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" alt=""/>'
                : window.__akiniLineAvatarImg
                  ? window.__akiniLineAvatarImg()
                  : "") +
                '</div><div style="flex:1;min-width:0;"><div style="font-size:14px;font-weight:600;color:#222;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">') +
              (e.name || "对方") +
              '</div><div style="display:flex;align-items:center;gap:6px;margin-top:5px;min-width:0;width:100%;overflow:hidden;">' +
              r +
              o +
              '</div><div style="font-size:11px;color:#bbb;margin-top:5px;">' +
              (function (t) {
                if (window.__akiniNaturalTime) return window.__akiniNaturalTime(t);
                try {
                  var e = new Date(t),
                    n = Date.now() - t;
                  return n < 6e4
                    ? "刚刚"
                    : n < 36e5
                      ? Math.floor(n / 6e4) + "分钟前"
                      : n < 864e5
                        ? Math.floor(n / 36e5) + "小时前"
                        : e.getMonth() + 1 + "月" + e.getDate() + "日";
                } catch (t) {
                  return "";
                }
              })(e.ts) +
              "</div></div>" +
              l),
              n.addEventListener("click", function () {
                openMomentFromNotif(t, notifMomentId(e));
              }),
              i.appendChild(n));
          });
          try {
            window.__akiniResolvePostImgs && window.__akiniResolvePostImgs(i);
          } catch (_nr) {}
          var r = e(t),
            o = !1;
          (r.forEach(function (t) {
            t.read || ((t.read = !0), (o = !0));
          }),
            o && n(t, r),
            window.__updateHomeBadges());
        } else
          i.innerHTML =
            '<div style="color:#999;text-align:center;padding:60px 20px;font-size:14px;">还没有新消息</div>';
      }
    }
    function s(t) {
      var e = document.getElementById("icity" === t ? "icityNotifModal" : "friendsNotifModal");
      if (e) {
        try {
          e.style.setProperty("z-index", "2147483640", "important");
        } catch (t) {
          e.style.zIndex = "9600";
        }
        try {
          e.classList.add("open");
        } catch (t) {}
        (c(t), (e.style.display = "flex"));
      }
    }
    function l() {
      var t = document.getElementById("friendsNotifBtn");
      t &&
        !t.__bound &&
        ((t.__bound = 1),
        t.addEventListener("click", function (t) {
          (t.preventDefault(), s("friends"));
        }));
      var e = document.getElementById("icityNotifBtn");
      e &&
        !e.__bound &&
        ((e.__bound = 1),
        e.addEventListener("click", function (t) {
          (t.preventDefault(), s("icity"));
        }));
      var n = document.getElementById("friendsNotifBack");
      n &&
        !n.__bound &&
        ((n.__bound = 1),
        n.addEventListener("click", function () {
          var t = document.getElementById("friendsNotifModal");
          if (t) {
            try {
              t.classList.remove("open");
            } catch (t) {}
            t.style.display = "none";
          }
        }));
      var i = document.getElementById("icityNotifBack");
      i &&
        !i.__bound &&
        ((i.__bound = 1),
        i.addEventListener("click", function () {
          var t = document.getElementById("icityNotifModal");
          if (t) {
            try {
              t.classList.remove("open");
            } catch (t) {}
            t.style.display = "none";
          }
        }));
    }
    ((window.__akiniPushNotif = function (t, i, a, r, o, c, s) {
      try {
        if ("friends" !== t && "icity" !== t) return;
        var l = e(t),
          d = {
            id: "n_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            type: i,
            name: a || "对方",
            avatar: r || "",
            text: String(o || "").slice(0, 60),
            momentId: String(c || ""),
            ts: Date.now(),
            read: !1,
          };
        (s && s.sticker && (d.sticker = s.sticker),
          s && s.replyTo && (d.replyTo = s.replyTo),
          l.push(d),
          l.length > 100 && (l = l.slice(-100)),
          n(t, l),
          window.__updateHomeBadges && window.__updateHomeBadges());
      } catch (t) {}
    }),
      (window.__akiniIncrFeatureUnread = function (t, e) {
        try {
          var n = "akini_" + t + "_unread",
            i = Math.max(0, parseInt(localStorage.getItem(n) || "0", 10) || 0) + (e || 1);
          (localStorage.setItem(n, String(i)), window.__updateHomeBadges && window.__updateHomeBadges());
        } catch (t) {}
      }),
      (window.__akiniClearFeatureUnread = function (t) {
        try {
          (localStorage.setItem("akini_" + t + "_unread", "0"),
            window.__updateHomeBadges && window.__updateHomeBadges());
        } catch (t) {}
      }),
      (window.__updateHomeBadges = function () {
        var t = {};
        try {
          window.akiniContacts && window.akiniContacts.getSessions && (t = window.akiniContacts.getSessions() || {});
        } catch (t) {}
        try {
          var n = 0;
          (Object.keys(t).forEach(function (e) {
            n += Number(t[e].unread || 0);
          }),
            i("appBtnChat", n));
        } catch (t) {}
        try {
          var o = [];
          try {
            o = JSON.parse(localStorage.getItem("akini_mail_received") || "[]");
          } catch (t) {}
          var c = o.filter(function (t) {
            return !(t && (t.read || t.isRead));
          }).length;
          i("appBtnMail", Math.max(0, c));
        } catch (t) {}
        try {
          var s =
            e("friends").filter(function (t) {
              return !t.read;
            }).length + a("friends");
          i("appBtnFriends", Math.max(0, s));
        } catch (t) {}
        try {
          var l =
            e("icity").filter(function (t) {
              return !t.read;
            }).length + a("icity");
          i("appBtnIcity", Math.max(0, l));
        } catch (t) {}
        try {
          i("appBtnCompanion", a("companion"));
        } catch (t) {}
        try {
          r("friends");
        } catch (t) {}
        try {
          r("icity");
        } catch (t) {}
        try {
          var _homeList = document.getElementById("app-chat-list");
          var y = _homeList ? _homeList.querySelectorAll(".chat-list-item") : [];
          y &&
            y.length &&
            y.forEach(function (e) {
              var n = e.getAttribute("data-id") || e.getAttribute("data-chat-id");
              if (n) {
                var i = t[n] || {},
                  a = Number(i.unread || 0),
                  r = e.querySelector(".cli-unread-badge");
                if (a > 0) {
                  if (!r) {
                    var o = e.querySelector(".cli-avatar-wrap") || e.querySelector(".cli-avatar");
                    (o && ((o.style.position = "relative"), (o.style.overflow = "visible")),
                      o && (((r = document.createElement("span")).className = "cli-unread-badge"), o.appendChild(r)));
                  }
                  r &&
                    ((r.textContent = a > 99 ? "99+" : String(a)),
                    r.setAttribute("data-count", String(a)),
                    r.style.setProperty("display", "inline-flex", "important"),
                    r.style.setProperty("visibility", "visible", "important"),
                    r.style.setProperty("opacity", "1", "important"));
                } else
                  r &&
                    ((r.textContent = ""),
                    r.setAttribute("data-count", "0"),
                    r.style.setProperty("display", "none", "important"),
                    r.style.setProperty("visibility", "hidden", "important"),
                    r.style.setProperty("opacity", "0", "important"));
              }
            });
        } catch (t) {}
      }),
      "loading" === document.readyState ? document.addEventListener("DOMContentLoaded", l) : l());
    setInterval(function () {
      document.hidden || (o(), window.__updateHomeBadges && window.__updateHomeBadges());
    }, 3e4);
    (window.__akiniOnVisible(function () { (o(), window.__updateHomeBadges()) }),
      setTimeout(window.__updateHomeBadges, 1200));
  })());
/* 补发内容时间戳回写——离线期间应发的内容，时间用计划时间而非上线时间 */
window.__akiniBackdateTs = 0;
