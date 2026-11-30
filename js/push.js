/* ============================================================
 *  こた家 管理アプリ｜スマホ通知（この端末で受け取る）
 *
 *  Push.render(箱, ログインの鍵) で、設定タブの「スマホ通知」の欄を描きます。
 *  ・Firebase の設定は config.js の PUSH。空のあいだは「準備中」。
 *  ・iPhone・iPad は「ホーム画面に追加」したアイコンから開いたときだけ使えます。
 *  ・この端末の通知の宛先（トークン）は、この端末の中に覚えておきます。
 * ============================================================ */
(function (g) {
  'use strict';
  var A = g.App, esc = A.esc, $ = A.$, $all = A.$all;
  var PT_KEY = 'kotaya_push_token';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var messaging = null;

  function cfgReady() { var c = CONFIG.PUSH || {}; return !!(c.projectId && c.apiKey && c.vapidKey); }
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function supported() { return 'serviceWorker' in navigator && 'Notification' in g && 'PushManager' in g; }
  function getPt() { try { return localStorage.getItem(PT_KEY) || ''; } catch (e) { return ''; } }
  function setPt(t) { try { if (t) localStorage.setItem(PT_KEY, t); else localStorage.removeItem(PT_KEY); } catch (e) {} }
  function deviceName() {
    var u = navigator.userAgent;
    if (/iPhone/.test(u)) return 'iPhone';
    if (/iPad/.test(u) || isIOS()) return 'iPad';
    if (/Android/.test(u)) return 'Android';
    if (/Mac/.test(u)) return 'Mac';
    if (/Windows/.test(u)) return 'パソコン（Windows）';
    return 'この端末';
  }

  function loadScript(src) {
    return new Promise(function (ok, ng) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ng; document.head.appendChild(s);
    });
  }

  /* Firebase を読み込んで、この端末の宛先（トークン）をもらう */
  function getToken() {
    var c = CONFIG.PUSH;
    var swUrl = 'firebase-messaging-sw.js?' + new URLSearchParams({
      apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId,
      messagingSenderId: c.messagingSenderId, appId: c.appId
    }).toString();
    return loadScript(SDK + 'firebase-app-compat.js')
      .then(function () { return loadScript(SDK + 'firebase-messaging-compat.js'); })
      .then(function () {
        if (!g.firebase.apps.length) g.firebase.initializeApp({
          apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId,
          messagingSenderId: c.messagingSenderId, appId: c.appId
        });
        messaging = g.firebase.messaging();
        messaging.onMessage(function (p) {   // アプリを開いているあいだに届いたもの
          var d = p.data || {};
          A.toast((d.title || '') + (d.body ? '　' + d.body : ''));
        });
        return navigator.serviceWorker.register(swUrl, { scope: './' });
      })
      .then(function (reg) { return messaging.getToken({ vapidKey: c.vapidKey, serviceWorkerRegistration: reg }); });
  }

  /* ---------------- 欄を描く ---------------- */

  function render(box, token) {
    function draw(html) { box.innerHTML = html; }

    if (A.MOCK) return drawPrefs(box, token, 'demo-device', true);

    if (!cfgReady()) {
      return draw('<p class="help" style="margin:0">スマホ通知は準備中です（Firebaseの設定がまだ入っていません）。</p>');
    }
    if (isIOS() && !standalone()) {
      return draw('<p style="margin:0 0 6px"><b>iPhone・iPadで通知を受け取るには</b></p>' +
        '<p class="help" style="margin:0">Safariでこのページを開き、共有ボタン（四角から矢印）→「ホーム画面に追加」を押してください。' +
        'ホーム画面にできた「こた家 管理」のアイコンから開くと、ここに「この端末で通知を受け取る」が出ます。</p>');
    }
    if (!supported()) {
      return draw('<p class="help" style="margin:0">このブラウザは通知に対応していません。ChromeかSafari（ホーム画面に追加）でお試しください。</p>');
    }

    var pt = getPt();
    if (pt && Notification.permission === 'granted') return drawPrefs(box, token, pt, false);

    draw('<p class="help" style="margin:0 0 10px">注文が入ったときなどに、この端末へお知らせが届きます。受け取る種類は、あとから選べます。</p>' +
      (Notification.permission === 'denied'
        ? '<p class="err">この端末では、通知が「ブロック」になっています。端末やブラウザの設定で、このサイトの通知を「許可」にしてください。</p>'
        : '<div class="field"><label class="field__label" for="pu-name">この端末の名前</label><input class="input" id="pu-name" value="' + esc(deviceName()) + '"></div>' +
          '<button class="btn btn--sm" id="pu-on">この端末で通知を受け取る</button>'));
    var on = $('#pu-on', box);
    if (!on) return;
    on.onclick = function () {
      on.disabled = true; on.textContent = '準備しています…';
      Notification.requestPermission().then(function (perm) {
        if (perm !== 'granted') throw new Error('denied');
        return getToken();
      }).then(function (ptoken) {
        if (!ptoken) throw new Error('no token');
        return A.api('admin_push_save', { token: token, ptoken: ptoken, device: $('#pu-name', box).value }).then(function (r) {
          if (!r.ok) throw new Error(r.error);
          setPt(ptoken);
          A.toast('この端末で通知を受け取ります');
          drawPrefs(box, token, ptoken, false, r);
        });
      }).catch(function (e) {
        on.disabled = false; on.textContent = 'この端末で通知を受け取る';
        A.toast(String(e && e.message) === 'denied' ? '通知が許可されませんでした' : '登録できませんでした。もう一度お試しください');
      });
    };
  }

  function drawPrefs(box, token, ptoken, demo, view) {
    function paint(v) {
      if (!v.registered && !demo) { setPt(''); return render(box, token); }
      box.innerHTML =
        '<p style="margin:0 0 8px"><b>' + esc(v.device || 'この端末') + '</b> で受け取っています' +
        (v.ready ? '' : '<br><span class="err" style="display:inline">※送る側（GAS）の準備がまだです。通知はまだ届きません。</span>') + '</p>' +
        '<p class="help" style="margin:0 0 8px">受け取る通知を選んでください（この端末だけの設定です）。</p>' +
        v.kinds.map(function (k) {
          return '<label class="sw" style="margin:0 0 6px;align-items:flex-start"><input type="checkbox" data-kind="' + esc(k.key) + '"' + (k.on ? ' checked' : '') + '>' +
            '<span>' + esc(k.label) + (k.hint ? '<br><small style="font-weight:500;color:var(--brown-sub)">' + esc(k.hint) + '</small>' : '') + '</span></label>';
        }).join('') +
        '<div class="ord__btns"><button class="btn btn--sm btn--ghost" id="pu-test">テスト通知を送る</button>' +
        '<button class="btn btn--sm btn--ghost" id="pu-off">この端末の通知をやめる</button></div>' +
        (demo ? '<p class="help">デモでは、実際の通知は届きません。</p>' : '');
      $all('[data-kind]', box).forEach(function (c) {
        c.onchange = function () {
          var prefs = {}; prefs[c.getAttribute('data-kind')] = c.checked;
          A.api('admin_push_save', { token: token, ptoken: ptoken, prefs: prefs }).then(function (r) {
            A.toast(r.ok ? '保存しました' : '保存できませんでした');
          });
        };
      });
      $('#pu-test', box).onclick = function () {
        A.api('admin_push_test', { token: token, ptoken: ptoken }).then(function (r) {
          A.toast(r.ok ? 'テスト通知を送りました' : (r.error === 'not_ready' ? '送る側の準備がまだです' : '送れませんでした'));
        });
      };
      $('#pu-off', box).onclick = function () {
        A.ask({ title: 'この端末の通知をやめますか？', body: 'ほかの端末の通知はそのままです。', yes: 'やめる' }).then(function (y) {
          if (!y) return;
          A.api('admin_push_remove', { token: token, ptoken: ptoken }).then(function () {
            setPt(''); A.toast('この端末の通知をやめました'); render(box, token);
          });
        });
      };
    }
    if (view) return paint(view);
    box.innerHTML = '<p class="help" style="margin:0">読み込んでいます…</p>';
    A.api('admin_push_get', { token: token, ptoken: ptoken }).then(function (r) {
      if (!r.ok) { box.innerHTML = '<p class="err">読み込めませんでした</p>'; return; }
      paint(r);
    });
  }

  g.Push = { render: render };
})(window);
