/* ============================================================
 *  こた家 ご注文アプリ｜通信と共通の道具
 *
 *  api(action, data) で GAS を呼びます。
 *  デモモード（?mock=1 か、GAS_URL が空）のときは、
 *  下の Mock がブラウザの中だけでGASの代わりをします。
 *  デモのデータはこの端末の中にしか残りません。
 * ============================================================ */
(function (g) {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var MOCK = qs.get('mock') === '1' || !CONFIG.GAS_URL;

  /* ---------- 共通の道具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function yen(n) { return '¥' + Number(n || 0).toLocaleString('ja-JP'); }

  /* 画像のURLを、そのまま表示できる形に（GASの imgUrl_ と同じ）。Googleドライブの共有リンクは画像用のURLに変えます */
  function imgUrl(v) {
    var t = String(v || '').trim();
    if (!t) return '';
    var m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([\w-]{20,})/.exec(t) || /[?&]id=([\w-]{20,})/.exec(t);
    if (m && /google\.com/.test(t)) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w800';
    return /^https:\/\//.test(t) ? t : '';
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* 'YYYY-MM-DDTHH:mm'（日本時間）を Date にする */
  function jst(s) {
    if (!s) return null;
    if (/[zZ]|[+-]\d\d:?\d\d$/.test(s)) return new Date(s);
    return new Date((s.length === 16 ? s + ':00' : s) + '+09:00');
  }
  var WD = ['日', '月', '火', '水', '木', '金', '土'];
  function fmtDate(d, withTime) {
    d = (d instanceof Date) ? d : jst(d);
    if (!d || isNaN(d)) return '';
    var j = new Date(d.getTime() + 9 * 3600e3);
    var s = (j.getUTCMonth() + 1) + '月' + j.getUTCDate() + '日（' + WD[j.getUTCDay()] + '）';
    if (withTime) s += ' ' + j.getUTCHours() + ':' + ('0' + j.getUTCMinutes()).slice(-2);
    return s;
  }

  /* LINEから届く uid。URL → 端末の記憶 の順で探す */
  function pickUid() {
    var u = (qs.get('uid') || '').trim();
    if (u && u.indexOf('[[') === -1) {
      try { localStorage.setItem(CONFIG.UID_KEY, u); } catch (e) {}
      return u;
    }
    try { u = localStorage.getItem(CONFIG.UID_KEY) || ''; } catch (e) { u = ''; }
    if (!u && MOCK) u = 'demo-user-001';
    return u;
  }

  /* LINEの名前。LINEのボタンのURLに &name=[[snsname]] を付けると届く。URL → 端末の記憶 の順 */
  function pickLineName() {
    var n = (qs.get('name') || qs.get('snsname') || '').trim();
    if (n && n.indexOf('[[') === -1) {
      n = n.slice(0, 60);
      try { localStorage.setItem('kotaya_line_name', n); } catch (e) {}
      return n;
    }
    try { return localStorage.getItem('kotaya_line_name') || ''; } catch (e) { return ''; }
  }

  /* ページをまたぐリンク。デモのときは ?mock=1 を引き継ぐ */
  function link(page, params) {
    var p = new URLSearchParams(params || {});
    if (qs.get('mock') === '1') p.set('mock', '1');
    var uid = qs.get('uid');
    if (uid && uid.indexOf('[[') === -1) p.set('uid', uid);
    var s = p.toString();
    return page + (s ? '?' + s : '');
  }

  /* 画面内の確認ダイアログ（LINE内ブラウザでは confirm() が出ないことがあるため） */
  function ask(opts) {
    return new Promise(function (resolve) {
      var w = document.createElement('div');
      w.className = 'modal';
      w.innerHTML =
        '<div class="modal__box" role="dialog" aria-modal="true">' +
        '<p class="modal__title">' + esc(opts.title) + '</p>' +
        (opts.body ? '<div class="modal__body">' + opts.body + '</div>' : '') +
        '<div class="modal__btns">' +
        '<button type="button" class="btn btn--ghost" data-no>' + esc(opts.no || 'やめる') + '</button>' +
        '<button type="button" class="btn btn--sm" data-yes>' + esc(opts.yes || 'はい') + '</button>' +
        '</div></div>';
      document.body.appendChild(w);
      function done(v) {
        var val = v ? (opts.read ? opts.read(w) : true) : false;
        document.body.removeChild(w);
        resolve(val);
      }
      $('[data-yes]', w).onclick = function () { done(true); };
      $('[data-no]', w).onclick = function () { done(false); };
      $('[data-yes]', w).focus();
    });
  }

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('is-on'); }, 10);
    setTimeout(function () { t.classList.remove('is-on'); setTimeout(function () { t.remove(); }, 300); }, 2600);
  }

  /* ---------- 新しい版が出ていたら、自分で読み直す ----------
   * ブラウザやホーム画面のアプリは、前に読んだファイルをしばらく使い続けることがあります。
   * version.json（毎回取りに行く）と、この画面の版（<meta name="app-version">）がちがえば、
   * URLに版を付けて開き直します（URLが変わるので、必ず新しいファイルが届く）。 */
  function checkUpdate() {
    var meta = document.querySelector('meta[name="app-version"]');
    var mine = meta ? meta.getAttribute('content') : '';
    if (!mine || mine === '0' || MOCK) return Promise.resolve(false);
    return fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === mine) return false;
      var p = new URLSearchParams(location.search);
      if (p.get('_v') === j.v) return false;          // 開き直しても古いまま → くり返さない
      p.set('_v', j.v);
      location.replace(location.pathname + '?' + p.toString() + location.hash);
      return true;
    }).catch(function () { return false; });
  }
  checkUpdate();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkUpdate(); });

  /* ---------- 本番の通信 ---------- */

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /*
   * 混んでいるとき、Google はGASを動かさずに断ってきます（JSONではない画面が返る）。
   * そのときは、少しずつ間をあけ、人ごとに時間をばらして、自動でつなぎ直します。
   * ・読むだけの通信（state など）は、通信が切れたときもつなぎ直します。
   * ・書きこむ通信（注文など）は、届いたか分からない「通信切れ」ではやり直しません（二重注文を防ぐため）。
   */
  var READ_ONLY = { state: 1, my_orders: 1, ping: 1 };
  var busyToast = 0;
  function callGas(action, data, left, n) {
    n = n || 0;
    var body = JSON.stringify(Object.assign({ action: action }, data || {}));
    var rejected = false;   // true = GASが動く前に断られた（やり直しても安全）
    return fetch(CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      redirect: 'follow'
    }).then(function (r) {
      if (!r.ok) { rejected = r.status === 429 || r.status >= 500; throw new Error('HTTP ' + r.status); }
      return r.text().then(function (t) {
        try { var j = JSON.parse(t); } catch (e) { rejected = true; throw new Error('busy'); }
        if (READ_ONLY[action] && j && j.ok === false && j.error === 'server') { rejected = true; throw new Error('server'); }
        return j;
      });
    }).catch(function (e) {
      var again = left > 0 && (rejected || READ_ONLY[action]);
      if (!again) throw e;
      if (n === 0 && Date.now() - busyToast > 8000) { busyToast = Date.now(); toast('ただいま混み合っています。自動でつなぎ直しています…'); }
      var ms = CONFIG.RETRY_WAIT * Math.pow(2, n) * (0.5 + Math.random());   // 1.2秒・2.4秒・4.8秒…を、人ごとにばらす
      return wait(ms).then(function () { return callGas(action, data, left - 1, n + 1); });
    });
  }

  /* 発売前でも注文できる入口（URLの ?k=合言葉）。この端末が覚えて、メニューと注文のときにGASへ渡す。
     お客様の画面には何も出さない */
  var EARLY_K = (function () {
    var k = (qs.get('k') || '').trim();
    if (/^[0-9a-z]{6,40}$/i.test(k)) { try { localStorage.setItem('kotaya_k', k); } catch (e) {} return k; }
    try { return localStorage.getItem('kotaya_k') || ''; } catch (e) { return ''; }
  })();

  function api(action, data) {
    if (EARLY_K && (action === 'state' || action === 'hold')) data = Object.assign({ k: EARLY_K }, data || {});
    if (MOCK) return wait(250).then(function () { return Mock.handle(action, data || {}); });
    return callGas(action, data, CONFIG.RETRY_COUNT);
  }

  /* ============================================================
   *  Mock（デモ用の仮のGAS）
   *  本番のGASも、同じ action 名・同じ形の返事で作ります。
   * ============================================================ */
  var Mock = (function () {
    var KEY = 'kotaya_mock_v4';
    var HOLD_MIN = 15;   // カードの仮押さえ（分）
    var BANK_DAYS = 7;   // 振込の期限（日）

    function iso(d) {
      var j = new Date(d.getTime() + 9 * 3600e3);
      return j.toISOString().slice(0, 16);
    }
    function ago(h) { return iso(new Date(Date.now() - h * 3600e3)); }

    function seed() {
      var open = iso(new Date(Date.now() - 24 * 3600e3));
      var close = '2026-12-25T23:59';
      var d = {
        settings: {
          stock_mode: 'menu',            // 'menu'=メニューごと ／ 'shared'=パック総数を共有
          pool_total: 120,               // shared のときの玄米もちパック総数
          remain_display: 'always',      // 'always'=いつも出す ／ 'few'=残り5以下だけ ／ 'none'=出さない
          pause: false, pause_text: 'ただいま、ご注文の受付をお休みしています。再開まで、しばらくお待ちください。',
          notice_on: false, notice_text: '', allow_bank: true, show_soldout: true, note_on: true, gift_on: true,
          extra_ship_prefs: '北海道,沖縄県', ship_note_default: '年内に順次発送します。',
          sender_name: 'こた家', sender_zip: '0000000', sender_address: '（デモ）○○県○○市○○1-1', sender_tel: '0000000000',
          bank_bank: '（デモ）○○銀行', bank_branch: '○○支店', bank_type: '普通', bank_number: '0000000', bank_holder: 'デモ コウザ', bank_days: 7
        },
        products: [
          { id: 'mochi2', name: '玄米もち2パック', sub: '1パック6個入り × 2パック', price: 2430,
            pay_url: '', open_at: open, close_at: close, cap: 30, packs: 2, published: true, rice: false, order: 1 },
          { id: 'mochi6', name: '玄米もち6パック', sub: '1パック6個入り × 6パック', price: 6600,
            pay_url: '', open_at: open, close_at: close, cap: 10, packs: 6, published: true, rice: false, order: 2 },
          { id: 'set', name: 'こた家セット', sub: '自然栽培のお米5kg ＋ 玄米もち2パック', price: 9800,
            pay_url: '', open_at: open, close_at: close, cap: 8, packs: 2, published: true, rice: true, order: 3 }
        ],
        admins: [
          { name: 'コタさん', login: 'kota' },
          { name: 'りおさん', login: 'rio' },
          { name: 'とーるさん', login: 'toru' }
        ],
        bank: { bank: '（デモ）○○銀行', branch: '○○支店', type: '普通', number: '0000000', holder: 'デモ コウザ' },
        seq: 6,
        /* 見本のご注文（すべて架空のお名前です） */
        orders: [
          sample(1, 'u-sample-1', 'mochi2', 2430, '見本 花子', 'みほん はなこ', '5300001', '大阪府大阪市北区見本町1-2-3', 'card', 'shipped', 20, ''),
          sample(2, 'u-sample-2', 'mochi6', 6600, '見本 太郎', 'みほん たろう', '6040001', '京都府京都市中京区見本町4-5', 'card', 'paid', 9, ''),
          sample(3, 'u-sample-3', 'set', 9800, '見本 さくら', 'みほん さくら', '6500001', '兵庫県神戸市中央区見本通6-7', 'bank', 'bank_wait', 6, '玄米'),
          sample(4, 'u-sample-2', 'mochi2', 2430, '見本 太郎', 'みほん たろう', '6040001', '京都府京都市中京区見本町4-5', 'card', 'paid', 3, ''),
          sample(5, 'u-sample-4', 'set', 9800, '見本 みどり', 'みほん みどり', '0600001', '北海道札幌市中央区見本条8-9', 'bank', 'bank_wait', 2, '白米'),
          sample(6, 'u-sample-5', 'set', 9800, '見本 ゆき', 'みほん ゆき', '1000001', '東京都千代田区見本1-1', 'card', 'paid', 1, '白米')
        ]
      };
      var o5 = d.orders[4], o6 = d.orders[5];
      o5.warn = '追加送料の地域（北海道）です。発送の前に、送料をお客様へご連絡ください';
      o6.note = 'お歳暮です。のしは不要です。';
      o6.gift = { name: '見本 おばあちゃん', zip: '9000001', address: '沖縄県那覇市見本1-2', tel: '0980000000' };
      o6.warn = '追加送料の地域（沖縄県）です。発送の前に、送料をお客様へご連絡ください';
      d.seq = 6;
      return d;
      function sample(n, uid, pid, price, name, kana, zip, addr, pay, status, hoursAgo, rice) {
        var o = {
          id: 'K' + ('000' + n).slice(-4), uid: uid, product: pid, price: price,
          name: name, kana: kana, email: 'sample' + n + '@example.com', tel: '0900000000' + n,
          zip: zip, address: addr, pay: pay, rice: rice, status: status,
          ordered_at: ago(hoursAgo), paid_at: '', shipped_at: '', tracking: '', bank_kana: '', log: []
        };
        if (status === 'paid' || status === 'shipped') o.paid_at = ago(hoursAgo - 0.1);
        if (status === 'shipped') { o.shipped_at = ago(2); o.tracking = '1234-5678-9012'; }
        if (pay === 'bank') { o.bank_kana = 'ミホン'; o.bank_date = ago(hoursAgo - 1).slice(0, 10); }
        return o;
      }
    }

    function load() {
      try {
        var s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (s && s.products) return s;
      } catch (e) {}
      var d = seed(); save(d); return d;
    }
    function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }

    var ACTIVE = { hold: 1, bank_wait: 1, paid: 1, shipped: 1 };

    /* 期限切れの仮押さえを戻す */
    function sweep(d) {
      var now = Date.now(), changed = false;
      // 再販の日時になっても売るものがない再販は終わらせる（本番のGASと同じ）
      d.products.forEach(function (p) {
        var ss = saleState(d, p);
        if (ss.mode === 'resale' && ss.avail <= 0) { markSoldout(d, p); changed = true; }
      });
      d.orders.forEach(function (o) {
        var t = jst(o.ordered_at).getTime();
        if (o.status === 'hold' && now - t > HOLD_MIN * 60e3) { o.status = 'expired'; changed = true; }
        if (o.status === 'bank_wait' && now - t > BANK_DAYS * 86400e3) { o.status = 'expired'; changed = true; }
      });
      if (changed) save(d);
    }

    /* その商品の販売期間に入っている、生きている注文の数 */
    function sold(d, p) {
      var a = jst(p.open_at), b = jst(p.close_at);
      return d.orders.filter(function (o) {
        if (o.product !== p.id || !ACTIVE[o.status]) return false;
        var t = jst(o.ordered_at);
        if (b && t > b) return false;
        return !a || t >= a || (o.early && a - t <= 31 * 86400000);   // 発売前の入口からの注文も数える
      }).length;
    }
    function earlyOk(d, k) { return !!d.settings.early_key && k === d.settings.early_key; }

    function remainOf(d, p) {
      var menu = (p.cap === '' || p.cap == null) ? Infinity : Number(p.cap) - sold(d, p);
      if (d.settings.stock_mode !== 'shared') return menu;
      var used = 0;
      d.products.forEach(function (q) { used += sold(d, q) * Number(q.packs || 0); });
      var pool = Number(d.settings.pool_total || 0) - used;
      var byPool = p.packs > 0 ? Math.floor(pool / p.packs) : Infinity;
      return Math.min(menu, byPool);
    }

    function statusOf(d, p, uid, early) {
      var now = new Date(), a = jst(p.open_at), b = jst(p.close_at), s = d.settings;
      if (!s.test_open && s.pause) return 'paused';
      if (!s.test_open && a && now < a && !early) return 'before';
      if (!s.test_open && b && now > b) return 'closed';
      var ss = saleState(d, p);
      if (ss.mode === 'resale_wait') return ss.waiting > 0 ? 'resale_wait' : 'soldout';
      if (ss.avail <= 0) return 'soldout';
      if (uid && Number(p.limit) > 0 && d.orders.filter(function (o) {
        return o.uid === uid && o.product === p.id && ACTIVE[o.status] && o.status !== 'hold';
      }).length >= Number(p.limit)) return 'limit';
      return 'open';
    }
    /* 売り切れのあとの戻り分と再販（本番のGASと同じ考え方） */
    function saleState(d, p) {
      var r = remainOf(d, p);
      if (p.hold_returns === false || !p.soldout_at) return { mode: 'normal', avail: r, waiting: 0 };
      var waiting = isFinite(r) ? Math.max(0, r) : 0;
      if (p.resale_on) {
        var st = jst(p.resale_at);
        if (st && st >= jst(p.soldout_at)) {
          if (new Date() < st) return { mode: 'resale_wait', avail: 0, waiting: waiting, at: p.resale_at };
          var cap = Number(p.resale_cap) || 0;
          var n = d.orders.filter(function (o) { return o.product === p.id && ACTIVE[o.status] && jst(o.ordered_at) >= st; }).length;
          return { mode: 'resale', avail: cap > 0 ? Math.min(r, cap - n) : r, waiting: waiting, at: p.resale_at };
        }
        return { mode: 'frozen', avail: 0, waiting: waiting, stale: true };
      }
      return { mode: 'frozen', avail: 0, waiting: waiting };
    }
    function markSoldout(d, p) {
      if (!p || p.hold_returns === false) return;
      var ss = saleState(d, p);
      if ((ss.mode === 'normal' || ss.mode === 'resale') && ss.avail <= 0) { p.soldout_at = iso(new Date()); if (ss.mode === 'resale') p.resale_on = false; }
    }

    function prefs(d) { return String(d.settings.extra_ship_prefs || '').split(/[,、\s]+/).filter(function (x) { return x; }); }
    function shipNote(d, p) { return (p && p.ship_note) || d.settings.ship_note_default || ''; }

    function publicProduct(d, p, uid, early) {
      var ss = saleState(d, p), r = ss.avail, st = statusOf(d, p, uid, early), mode = d.settings.remain_display;
      var show = st === 'open' && isFinite(r) && (mode === 'always' || (mode === 'few' && r <= 5));
      return {
        id: p.id, name: p.name, sub: p.sub, price: p.price, img: imgUrl(p.img_src), rice: !!p.rice, status: st,
        remain: show ? r : null,
        open_label: fmtDate(p.open_at, true), close_label: fmtDate(p.close_at, true),
        opens_in: st === 'before' ? Math.max(0, jst(p.open_at) - new Date()) : null,
        ship_note: shipNote(d, p), limit: Number(p.limit) > 0 ? Number(p.limit) : 0,
        resale_label: st === 'resale_wait' ? fmtDate(ss.at, true) : '', resale: ss.mode === 'resale' && st === 'open'
      };
    }

    function bankOf(d) {
      var s = d.settings;
      return { bank: s.bank_bank, branch: s.bank_branch, type: s.bank_type, number: s.bank_number, holder: s.bank_holder };
    }

    function publicOrder(d, o) {
      var p = d.products.filter(function (x) { return x.id === o.product; })[0] || {};
      var out = {
        id: o.id, product: o.product, product_name: p.name || o.product, product_sub: p.sub || '',
        price: o.price, rice: o.rice, pay: o.pay, status: o.status,
        name: o.name, zip: o.zip, address: o.address,
        ordered_at: o.ordered_at, paid_at: o.paid_at, shipped_at: o.shipped_at, tracking: o.tracking,
        bank_reported: !!o.bank_kana, bank_kana: o.bank_kana || '', bank_date: o.bank_date || '',
        note: o.note || '', gift: o.gift || null, ship_note: shipNote(d, p)
      };
      var t = jst(o.ordered_at).getTime();
      if (o.status === 'hold') { out.expires_at = iso(new Date(t + HOLD_MIN * 60e3)); out.pay_url = p.pay_url || ''; }
      if (o.status === 'bank_wait') {
        var days = Number(d.settings.bank_days) || BANK_DAYS;
        out.expires_at = iso(new Date(t + days * 86400e3)).slice(0, 10) + 'T23:59';
        out.bank = bankOf(d);
      }
      return out;
    }

    function adminOf(d, token) {
      var login = String(token || '').replace(/^demo-/, '');
      return d.admins.filter(function (x) { return x.login === login; })[0] || null;
    }
    function isAdmin(d, token) { return !!adminOf(d, token); }
    function who(d, token) { var a = adminOf(d, token); return a ? a.name : 'デモ'; }
    var PUSH_KINDS = [
      ['card_paid', 'カード決済が入った', '発送の準備をはじめる合図です'],
      ['bank_order', '銀行振込の注文が入った', 'まだ入金はありません'],
      ['bank_report', '振込完了の連絡が届いた', '通帳を見て「入金を確認した」を押す合図です'],
      ['overdue', '振込の期限が過ぎた', '在庫が1つ戻ります'],
      ['soldout', '売り切れになった', ''],
      ['attention', '確認が必要な注文', '商品が分からない決済・販売数を超えた決済など']
    ];
    function pushView(d) {
      var p = d.push || {};
      return { ok: true, ready: false, registered: true, device: 'この端末（デモ）',
        kinds: PUSH_KINDS.map(function (k) { return { key: k[0], label: k[1], hint: k[2], on: p[k[0]] !== false }; }) };
    }
    function find(d, id) { return d.orders.filter(function (o) { return o.id === id; })[0]; }
    function note(o, by, what) { o.log = o.log || []; o.log.push({ at: iso(new Date()), by: by, what: what }); }

    var H = {
      /* 受付の状況（お客様の画面用） */
      state: function (d, q) {
        var mine = d.orders.filter(function (o) { return o.uid === q.uid; });
        var last = mine.filter(function (o) { return o.status !== 'expired'; }).slice(-1)[0] || mine.slice(-1)[0];
        var s = d.settings;
        return {
          ok: true,
          test_mode: !!s.test_open,
          shop: { paused: !!s.pause && !s.test_open, pause_text: s.pause_text || '', notice: s.notice_on ? (s.notice_text || '') : '',
                  allow_bank: s.allow_bank !== false, note_on: s.note_on !== false, gift_on: s.gift_on !== false, extra_prefs: prefs(d) },
          products: d.products.filter(function (p) { return p.published; })
            .sort(function (a, b) { return a.order - b.order; })
            .map(function (p) { return publicProduct(d, p, q.uid, earlyOk(d, q.k)); })
            .filter(function (p) { return s.show_soldout !== false || p.status !== 'soldout'; }),
          pending: mine.filter(function (o) { return o.status === 'hold' || (o.status === 'bank_wait' && !o.bank_kana); })
            .map(function (o) { return publicOrder(d, o); }),
          last: last ? { name: last.name, kana: last.kana, email: last.email, tel: last.tel, zip: last.zip, address: last.address } : null,
          orders: mine.filter(function (o) { return o.status !== 'expired' && o.status !== 'cancelled'; })
            .map(function (o) { return publicOrder(d, o); }).reverse()
        };
      },

      /* ご注文を受けて、1個を仮押さえする */
      hold: function (d, q) {
        if (!q.uid) return { ok: false, error: 'no_uid' };
        var p = d.products.filter(function (x) { return x.id === q.product && x.published; })[0];
        if (!p) return { ok: false, error: 'no_product' };
        var early = earlyOk(d, q.k);
        var st = statusOf(d, p, q.uid, early);
        if (st !== 'open') return { ok: false, error: st };
        var isEarly = early && !d.settings.test_open && p.open_at && new Date() < jst(p.open_at);
        var need = ['name', 'kana', 'email', 'tel', 'zip', 'address'];
        for (var i = 0; i < need.length; i++) if (!String(q[need[i]] || '').trim()) return { ok: false, error: 'missing' };
        if (p.rice && q.rice !== '玄米' && q.rice !== '白米') return { ok: false, error: 'missing' };
        if (q.pay !== 'card' && q.pay !== 'bank') return { ok: false, error: 'missing' };
        if (q.pay === 'bank' && d.settings.allow_bank === false) return { ok: false, error: 'no_bank' };
        var gift = null;
        if (d.settings.gift_on !== false && q.gift) {
          gift = { name: String(q.g_name || '').trim(), zip: String(q.g_zip || '').replace(/[^\d]/g, ''), address: String(q.g_address || '').trim(), tel: String(q.g_tel || '').replace(/[^\d]/g, '') };
          if (!gift.name || !/^\d{7}$/.test(gift.zip) || gift.address.length < 6) return { ok: false, error: 'missing' };
        }
        var shipAddr = gift ? gift.address : String(q.address).trim();
        var extra = prefs(d).filter(function (x) { return shipAddr.indexOf(x) === 0; })[0] || '';
        // カードの支払い待ちは1人1つだけ（本番のGASと同じ）
        d.orders.forEach(function (x) { if (x.uid === q.uid && x.status === 'hold') { x.status = 'cancelled'; note(x, 'お客様', '注文し直し'); } });
        d.seq += 1;
        var o = {
          id: 'K' + ('000' + d.seq).slice(-4), uid: q.uid, product: p.id, price: p.price,
          name: q.name.trim(), kana: q.kana.trim(), email: q.email.trim(), tel: q.tel.trim(),
          zip: q.zip.trim(), address: q.address.trim(), pay: q.pay, rice: p.rice ? q.rice : '',
          status: q.pay === 'card' ? 'hold' : 'bank_wait',
          ordered_at: iso(new Date()), paid_at: '', shipped_at: '', tracking: '', bank_kana: '', log: [],
          note: d.settings.note_on !== false ? String(q.note || '').trim().slice(0, 300) : '', gift: gift,
          warn: extra ? '追加送料の地域（' + extra + '）です。発送の前に、送料をお客様へご連絡ください' : ''
        };
        if (isEarly) { o.early = true; note(o, 'お客様', '発売前の入口から'); }
        d.orders.push(o); markSoldout(d, p); save(d);
        var out = { ok: true, order: publicOrder(d, o) };
        if (o.pay === 'card') out.pay_url = p.pay_url || '';
        return out;
      },

      /* お振込名義のご連絡 */
      bank_report: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.uid !== q.uid || o.status !== 'bank_wait') return { ok: false, error: 'not_found' };
        o.bank_kana = String(q.kana || '').trim();
        o.bank_date = /^\d{4}-\d{2}-\d{2}$/.test(q.date || '') ? q.date : iso(new Date()).slice(0, 10);
        note(o, 'お客様', '振込完了の連絡'); save(d);
        return { ok: true, order: publicOrder(d, o) };
      },

      /* お支払い前のご注文を取りやめる */
      release: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.uid !== q.uid) return { ok: false, error: 'not_found' };
        if (o.status === 'hold' || o.status === 'bank_wait') { o.status = 'cancelled'; note(o, 'お客様', '取りやめ'); save(d); }
        return { ok: true };
      },

      /* ご注文の確認ページ */
      my_orders: function (d, q) {
        return {
          ok: true,
          orders: d.orders.filter(function (o) { return o.uid === q.uid && o.status !== 'expired' && o.status !== 'cancelled'; })
            .map(function (o) { return publicOrder(d, o); }).reverse()
        };
      },

      /* デモ専用：カード決済が済んだことにする（本番はプロラインの外部プログラムが知らせます） */
      mock_paid: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.status !== 'hold') return { ok: false, error: 'not_found' };
        o.status = 'paid'; o.paid_at = iso(new Date()); note(o, '決済', 'カード決済完了'); save(d);
        return { ok: true };
      },

      /* ---- ここから管理アプリ ----
       *  デモでは、ログインID kota / rio / toru、パスワード demo1234 で入れます。
       *  本番は、GASが管理者シートとパスワードを照らします。 */

      admin_login: function (d, q) {
        var a = d.admins.filter(function (x) { return x.login === String(q.login || '').toLowerCase(); })[0];
        if (!a || q.password !== 'demo1234') return { ok: false, error: 'bad_login' };
        return { ok: true, token: 'demo-' + a.login, name: a.name, must_change: false };
      },
      admin_password: function (d, q) {
        if (q.current !== 'demo1234') return { ok: false, error: 'bad_current' };
        if (String(q.next || '').length < 8) return { ok: false, error: 'too_short' };
        return { ok: true };
      },
      admin_logout: function () { return { ok: true }; },
      admin_reset_password: function () { return { ok: true }; },

      /* スマホ通知（デモでは登録したことにするだけで、実際には届きません） */
      admin_push_get: function (d) { return pushView(d); },
      admin_push_save: function (d, q) {
        d.push = d.push || {};
        Object.keys(q.prefs || {}).forEach(function (k) { d.push[k] = !!q.prefs[k]; });
        save(d); return pushView(d);
      },
      admin_push_remove: function () { return { ok: true }; },
      admin_push_test: function () { return { ok: true, sent: 0 }; },

      admin_all: function (d, q) {
        if (!isAdmin(d, q.token)) return { ok: false, error: 'login' };
        var meA = adminOf(d, q.token);
        return {
          ok: true, me: who(d, q.token), me_login: meA.login, settings: d.settings,
          sheet_url: 'https://docs.google.com/spreadsheets/',   // デモ用（本番はGASが本物のURLを返します）
          admins: d.admins.map(function (a) { return { name: a.name, login: a.login, is_me: a === meA, initial: false }; }),
          products: d.products.slice().sort(function (a, b) { return a.order - b.order; }).map(function (p) {
            var r = remainOf(d, p), ss = saleState(d, p);
            return Object.assign({}, p, { img: imgUrl(p.img_src), sold: sold(d, p), remain: isFinite(r) ? r : null, status: statusOf(d, p),
              hold_returns: p.hold_returns !== false, sale_mode: ss.mode, waiting: ss.waiting, avail: isFinite(ss.avail) ? ss.avail : null, resale_stale: !!ss.stale,
              resale_on: !!p.resale_on, resale_at: p.resale_at || '', resale_cap: p.resale_cap || '', soldout_at: p.soldout_at || '' });
          }),
          pool_used: d.products.reduce(function (s, p) { return s + sold(d, p) * Number(p.packs || 0); }, 0),
          orders: d.orders.map(function (o) {
            var p = d.products.filter(function (x) { return x.id === o.product; })[0] || {};
            return Object.assign({}, o, { product_name: p.name || o.product });
          }).reverse()
        };
      },

      admin_bank_ok: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.pay !== 'bank' || (o.status !== 'bank_wait' && o.status !== 'expired')) return { ok: false, error: 'not_found' };
        o.status = 'paid'; o.paid_at = iso(new Date()); note(o, who(d, q.token), '入金確認'); save(d);
        return { ok: true, line_sent: true };
      },

      admin_ship: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.status !== 'paid') return { ok: false, error: 'not_found' };
        o.status = 'shipped'; o.shipped_at = iso(new Date()); o.tracking = String(q.tracking || '').trim();
        note(o, who(d, q.token), '発送済み'); note(o, '自動', '発送のLINE OK（デモ）'); save(d);
        return { ok: true, line_sent: true, line_result: 'OK' };
      },

      admin_unship: function (d, q) {
        var o = find(d, q.order_id);
        if (!o || o.status !== 'shipped') return { ok: false, error: 'not_found' };
        o.status = 'paid'; o.shipped_at = ''; o.tracking = ''; note(o, who(d, q.token), '発送済みを取り消し'); save(d);
        return { ok: true };
      },

      admin_cancel: function (d, q) {
        var o = find(d, q.order_id);
        if (!o) return { ok: false, error: 'not_found' };
        var refund = q.refund === true && (o.status === 'paid' || o.status === 'shipped');
        o.status = refund ? 'refunded' : 'cancelled'; note(o, who(d, q.token), refund ? 'キャンセル（返金済み）' : '取り消し'); save(d);
        return { ok: true };
      },

      admin_product_save: function (d, q) {
        var x = q.product || {};
        if (!String(x.name || '').trim()) return { ok: false, error: 'missing' };
        var p = d.products.filter(function (y) { return y.id === x.id; })[0];
        if (!p) {
          p = { id: 'p' + Date.now().toString(36), order: d.products.length + 1 };
          d.products.push(p);
        }
        ['name', 'sub', 'pay_url', 'open_at', 'close_at', 'img_src', 'ship_note'].forEach(function (k) { p[k] = String(x[k] || '').trim(); });
        p.limit = Number(x.limit) > 0 ? Math.floor(Number(x.limit)) : '';
        if (x.hold_returns === true || x.hold_returns === false) p.hold_returns = x.hold_returns;
        if (x.resale_on === true || x.resale_on === false) {
          if (x.resale_on && !x.resale_at) return { ok: false, error: 'bad_resale' };
          p.resale_on = x.resale_on; p.resale_at = String(x.resale_at || ''); p.resale_cap = Number(x.resale_cap) > 0 ? Math.floor(Number(x.resale_cap)) : '';
        }
        markSoldout(d, p);
        p.price = Number(x.price || 0);
        p.cap = (x.cap === '' || x.cap == null) ? '' : Number(x.cap);
        p.packs = Number(x.packs || 0);
        p.published = !!x.published;
        p.rice = !!x.rice;
        save(d);
        return { ok: true };
      },

      admin_settings_save: function (d, q) {
        var s = q.settings || {};
        if (s.stock_mode === 'menu' || s.stock_mode === 'shared') d.settings.stock_mode = s.stock_mode;
        if (s.pool_total != null && s.pool_total !== '') d.settings.pool_total = Number(s.pool_total);
        if (['always', 'few', 'none'].indexOf(s.remain_display) > -1) d.settings.remain_display = s.remain_display;
        if (s.test_open === true || s.test_open === false) d.settings.test_open = s.test_open;
        if (s.test_open === false) d.products.forEach(function (p) { p.soldout_at = ''; });
        if (s.early === 'off') d.settings.early_key = '';
        if ((s.early === 'on' && !d.settings.early_key) || s.early === 'renew') d.settings.early_key = Math.random().toString(36).slice(2, 14);
        ['pause', 'notice_on', 'allow_bank', 'show_soldout', 'note_on', 'gift_on'].forEach(function (k) { if (s[k] === true || s[k] === false) d.settings[k] = s[k]; });
        ['pause_text', 'notice_text', 'extra_ship_prefs', 'ship_note_default', 'sender_name', 'sender_zip', 'sender_address', 'sender_tel',
         'bank_bank', 'bank_branch', 'bank_type', 'bank_number', 'bank_holder'].forEach(function (k) { if (typeof s[k] === 'string') d.settings[k] = s[k].trim(); });
        if (s.bank_days !== undefined && s.bank_days !== '') {
          var bd = Math.floor(Number(s.bank_days));
          if (!(bd >= 1 && bd <= 30)) return { ok: false, error: 'bad_days' };
          d.settings.bank_days = bd;
        }
        save(d);
        return { ok: true };
      },

      admin_ship_many: function (d, q) {
        var done = 0;
        (q.order_ids || []).forEach(function (id) {
          var o = find(d, id);
          if (!o || o.status !== 'paid') return;
          o.status = 'shipped'; o.shipped_at = iso(new Date());
          note(o, who(d, q.token), '発送済み（まとめて）'); note(o, '自動', '発送のLINE OK（デモ）'); done++;
        });
        save(d);
        return { ok: true, done: done, line_sent: done, line_ng: 0, skipped: (q.order_ids || []).length - done };
      },

      admin_product_unfreeze: function (d, q) {
        var p = d.products.filter(function (x) { return x.id === q.id; })[0];
        if (!p) return { ok: false, error: 'not_found' };
        p.soldout_at = ''; p.resale_on = false; save(d);
        return { ok: true };
      },

      admin_product_move: function (d, q) {
        var list = d.products.slice().sort(function (a, b) { return a.order - b.order; });
        var i = list.map(function (x) { return x.id; }).indexOf(q.id), j = i + (Number(q.dir) < 0 ? -1 : 1);
        if (i < 0 || j < 0 || j >= list.length) return { ok: true, moved: false };
        var t = list[i]; list[i] = list[j]; list[j] = t;
        list.forEach(function (x, k) { x.order = k + 1; });
        save(d);
        return { ok: true, moved: true };
      },

      /* デモ専用：見本のデータを最初の状態に戻す */
      mock_reset: function () { save(seed()); return { ok: true }; }
    };

    return {
      handle: function (action, q) {
        var d = load(); sweep(d);
        if (!H[action]) return { ok: false, error: 'unknown_action' };
        return H[action](d, q);
      }
    };
  })();

  /* どのページにも共通の枠（ロゴ・フッター・デモの帯・進み具合） */
  function chrome(step) {
    var el;
    if (MOCK && (el = $('#demo'))) el.hidden = false;
    if ((el = $('#kicker'))) el.textContent = CONFIG.SHOP.kicker;
    if ((el = $('#copyright'))) el.textContent = CONFIG.SHOP.copyright;
    if ((el = $('#lk-tokusho'))) el.href = CONFIG.LINKS.tokusho;
    if ((el = $('#lk-privacy'))) el.href = CONFIG.LINKS.privacy;
    if ((el = $('#logo')) && CONFIG.SHOP.logo) {
      el.onload = function () { el.hidden = false; };
      el.src = CONFIG.SHOP.logo;
    }
    setStep(step);
  }
  function setStep(step) {
    $all('.step').forEach(function (s) {
      var n = Number(s.getAttribute('data-step'));
      s.classList.toggle('is-now', n === step);
      s.classList.toggle('is-done', n < step);
      $('.step__now', s).innerHTML = n === step ? '今ここ' : '&nbsp;';
      $('.step__badge', s).textContent = n < step ? '✓' : n;
    });
  }

  g.App = {
    chrome: chrome, setStep: setStep, imgUrl: imgUrl,
    MOCK: MOCK, qs: qs, api: api, esc: esc, yen: yen, $: $, $all: $all,
    jst: jst, fmtDate: fmtDate, pickUid: pickUid, pickLineName: pickLineName, link: link, checkUpdate: checkUpdate, ask: ask, toast: toast
  };
})(window);
