/* ============================================================
 *  こた家 ご注文アプリ｜管理アプリ（admin.html）
 *  ご注文の確認・入金確認・発送済み・商品と在庫・設定
 *
 *  ログインID と パスワード で入ります（判定はGAS側）。
 *    はじめては「初期パスワード」で入り、その場で自分のパスワードに変えます。
 *    一度入ると、その端末は30日のあいだ覚えています。
 * ============================================================ */
(function () {
  'use strict';
  var A = window.App, esc = A.esc, yen = A.yen, $ = A.$, $all = A.$all;
  var view = $('#view');
  var TOKEN_KEY = 'kotaya_admin_token';
  var S = { tab: 'orders', filter: 'paid', q: '', d: null, token: getToken() };

  A.chrome(0);
  $all('.tab').forEach(function (t) {
    t.onclick = function () {
      if (!S.d) return;
      S.tab = t.getAttribute('data-tab');
      $all('.tab').forEach(function (x) { x.classList.toggle('is-on', x === t); });
      draw(); window.scrollTo(0, 0);
    };
  });

  if (S.token) load(); else showLogin();

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) {
    S.token = t || '';
    try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }

  /* ---------------- ログイン ---------------- */

  function showLogin(msg) {
    S.d = null; $('#me').textContent = '';
    $('.tabs').hidden = true; $('#testbar').hidden = true; if ($('#pausebar')) $('#pausebar').hidden = true; $('#links').hidden = true;
    view.innerHTML =
      '<div class="box" style="max-width:420px;margin:28px auto 0"><img class="chara chara--sm" src="assets/chara.webp" alt="" width="360" height="336">' +
      '<p class="sec center" style="margin-top:0">ログイン</p>' +
      (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
      '<form id="login" novalidate>' +
      '<div class="field"><label class="field__label" for="lg-id">ログインID</label>' +
      '<input class="input" id="lg-id" autocomplete="username" autocapitalize="none" spellcheck="false"></div>' +
      '<div class="field"><label class="field__label" for="lg-pw">パスワード</label>' +
      '<input class="input" id="lg-pw" type="password" autocomplete="current-password"></div>' +
      '<p class="err" id="lg-err" hidden></p>' +
      '<div class="btns" style="margin-top:8px"><button type="submit" class="btn btn--sm">ログイン</button></div></form>' +
      '<p class="help">パスワードを忘れたときは、ほかの管理者に「初期パスワードに戻して」と頼んでください。</p>' +
      (A.MOCK ? '<div class="demo-box">デモ用：ログインID <b>kota</b>（または rio / toru）、パスワード <b>demo1234</b></div>' : '') +
      '</div>';
    $('#lg-id').focus();
    $('#login').onsubmit = function (e) {
      e.preventDefault();
      var btn = this.querySelector('button'), err = $('#lg-err');
      var id = $('#lg-id').value.trim(), pw = $('#lg-pw').value;
      if (!id || !pw) { err.hidden = false; err.textContent = 'ログインIDとパスワードを入れてください。'; return; }
      btn.disabled = true; err.hidden = true;
      A.api('admin_login', { login: id, password: pw }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) {
          err.hidden = false;
          err.textContent = {
            locked: '何度もまちがえたため、15分ほどお休みしています。少し待ってから、もう一度お試しください。',
            no_initial: '初期パスワードがまだ設定されていません。とーるさんにご連絡ください。'
          }[r.error] || 'ログインIDかパスワードがちがいます。';
          return;
        }
        setToken(r.token);
        if (r.must_change) return showChange(true);
        load();
      }).catch(function () { btn.disabled = false; err.hidden = false; err.textContent = '通信できませんでした。もう一度お試しください。'; });
    };
  }

  /* パスワードの変更。first=true のときは、初期パスワードで入った直後（変えるまで先に進めません） */
  function showChange(first) {
    S.d = null;
    $('.tabs').hidden = true;
    view.innerHTML =
      '<div class="box" style="max-width:420px;margin:28px auto 0"><p class="sec" style="margin-top:0">' + (first ? 'パスワードを決めてください' : 'パスワードの変更') + '</p>' +
      (first ? '<p class="help" style="margin:0 0 12px">いまは初期パスワードで入っています。あなただけのパスワードに変えてから、お使いください。</p>' : '') +
      '<form id="chg" novalidate>' +
      '<div class="field"><label class="field__label" for="pw-cur">いまのパスワード' + (first ? '（初期パスワード）' : '') + '</label>' +
      '<input class="input" id="pw-cur" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label class="field__label" for="pw-new">新しいパスワード（8文字以上）</label>' +
      '<input class="input" id="pw-new" type="password" autocomplete="new-password"></div>' +
      '<div class="field"><label class="field__label" for="pw-new2">新しいパスワード（もう一度）</label>' +
      '<input class="input" id="pw-new2" type="password" autocomplete="new-password"></div>' +
      '<p class="err" id="pw-err" hidden></p>' +
      '<div class="btns" style="margin-top:8px"><button type="submit" class="btn btn--sm">変更する</button>' +
      (first ? '' : '<button type="button" class="btn btn--ghost" id="pw-back">やめる</button>') + '</div></form></div>';
    if ($('#pw-back')) $('#pw-back').onclick = load;
    $('#chg').onsubmit = function (e) {
      e.preventDefault();
      var err = $('#pw-err'), btn = this.querySelector('button[type=submit]');
      var cur = $('#pw-cur').value, nw = $('#pw-new').value, nw2 = $('#pw-new2').value;
      function bad(m) { err.hidden = false; err.textContent = m; }
      if (nw.length < 8) return bad('新しいパスワードは、8文字以上にしてください。');
      if (nw !== nw2) return bad('新しいパスワードが、2回で一致しません。');
      if (nw === cur) return bad('いまと同じパスワードには変えられません。');
      btn.disabled = true;
      A.api('admin_password', { token: S.token, current: cur, next: nw }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) {
          if (r.error === 'login') return showLogin('もう一度ログインしてください。');
          return bad({ bad_current: 'いまのパスワードがちがいます。', too_short: '新しいパスワードは、8文字以上にしてください。',
                       same_as_initial: '初期パスワードと同じものは使えません。' }[r.error] || '変更できませんでした。');
        }
        A.toast('パスワードを変えました');
        load();
      }).catch(function () { btn.disabled = false; bad('通信できませんでした。もう一度お試しください。'); });
    };
  }

  function logout() {
    A.api('admin_logout', { token: S.token }).catch(function () {});
    setToken('');
    showLogin();
  }

  function load() {
    return A.api('admin_all', { token: S.token }).then(function (r) {
      if (!r.ok) {
        if (r.error === 'must_change') return showChange(true);
        setToken('');
        return showLogin(r.error === 'login' ? '' : '読み込めませんでした。もう一度ログインしてください。');
      }
      S.d = r; $('#me').textContent = r.me + ' で操作中';
      $('.tabs').hidden = false;
      $('#testbar').hidden = !r.settings.test_open;
      if ($('#pausebar')) $('#pausebar').hidden = !r.settings.pause;   // 古いadmin.htmlが残っていても止まらないように
      var lk = $('#links');
      var now = new Date(), hm = now.getHours() + ':' + ('0' + now.getMinutes()).slice(-2);
      lk.innerHTML = '<button type="button" class="reload" id="reload">🔄 最新にする<span>' + hm + ' 時点</span></button>' +
        (r.sheet_url ? '<a href="' + esc(r.sheet_url) + '" target="_blank" rel="noopener">📊 スプレッドシートを開く</a>' : '') +
        '<a href="manual.html" target="_blank" rel="noopener">📘 マニュアル</a>' +
        '<a href="#" id="howto">🎬 使い方動画</a>';
      lk.hidden = false;
      $('#reload').onclick = refresh;
      $('#howto').onclick = function (e) { e.preventDefault(); showHowto(); };
      draw();
    }).catch(function () {
      view.innerHTML = '<div class="box center"><b>読み込めませんでした</b><div class="btns"><button class="btn btn--sm" onclick="location.reload()">もう一度読み込む</button></div></div>';
    });
  }

  /* 使い方動画（約1分）を、その場で再生する。閉じるボタン・背景のタップで閉じる */
  function showHowto() {
    var w = document.createElement('div');
    w.className = 'howto';
    var VIDS = [
      ['daily', '① 毎日やること', '入金の確認と発送、スプシでの入金確認（約1分）'],
      ['customer', '② お客様の画面', 'LINEから注文して届くまでの、お客様の流れ（約1分）'],
      ['plus', '③ 便利な機能', 'まとめて発送・売上・再販・一時停止など（約1分）']
    ];
    w.innerHTML = '<div class="howto__box" role="dialog" aria-modal="true" aria-label="使い方動画">' +
      '<button type="button" class="howto__x" aria-label="閉じる">×</button>' +
      '<div class="howto__tabs">' + VIDS.map(function (x, i) {
        return '<button type="button" data-v="' + x[0] + '"' + (i ? '' : ' class="is-on"') + '>' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<video controls playsinline preload="metadata"></video>' +
      '<p class="howto__cap"></p></div>';
    document.body.appendChild(w);
    var v = $('video', w);
    function pick(k, play) {
      var x = VIDS.filter(function (y) { return y[0] === k; })[0];
      $all('.howto__tabs button', w).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-v') === k); });
      v.src = 'assets/howto/' + k + '.mp4'; v.poster = 'assets/howto/' + k + '.jpg';
      $('.howto__cap', w).textContent = x[2] + '・音が出ます。くわしくは「📘 マニュアル」へ。';
      if (play) { var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); }
    }
    $all('.howto__tabs button', w).forEach(function (b) { b.onclick = function () { pick(b.getAttribute('data-v'), true); }; });
    pick('daily', false);
    function close() { try { v.pause(); } catch (e) {} w.remove(); document.removeEventListener('keydown', esc1); }
    function esc1(e) { if (e.key === 'Escape') close(); }
    $('.howto__x', w).onclick = close;
    w.onclick = function (e) { if (e.target === w) close(); };
    document.addEventListener('keydown', esc1);
    var p = v.play(); if (p && p.catch) p.catch(function () {});   // 自動で再生できないときは、再生ボタンを押してもらう
  }

  /* 「最新にする」：スプシの今の中身を読み直す。見ていたタブと、画面の位置はそのまま */
  function refresh() {
    var b = $('#reload');
    if (b) { if (b.disabled) return; b.disabled = true; b.firstChild.textContent = '🔄 読み込み中…'; }
    var y = window.scrollY;
    A.checkUpdate().then(function (moving) { if (!moving) return go(); });
    function go() { return load().then(function () { window.scrollTo(0, y); if (S.d) A.toast('最新の内容にしました'); }); }
  }

  function act(action, data, msg) {
    return A.api(action, Object.assign({ token: S.token }, data)).then(function (r) {
      if (!r.ok) {
        if (r.error === 'login') { setToken(''); return showLogin('もう一度ログインしてください。'); }
        A.toast('うまくいきませんでした。画面を読み直します'); return load();
      }
      A.toast(typeof msg === 'function' ? msg(r) : msg);
      return load();
    });
  }

  function draw() {
    if (!S.d) return;
    ({ orders: drawOrders, products: drawProducts, sales: drawSales, settings: drawSettings })[S.tab]();
  }

  /* ---------------- ご注文 ---------------- */

  var ST = {
    hold: ['カード決済待ち', 'wait'], bank_wait: ['入金待ち', 'wait'], paid: ['発送待ち', 'paid'],
    shipped: ['発送済み', 'ship'], cancelled: ['取り消し', 'off'], expired: ['期限切れ', 'off'], refunded: ['キャンセル（返金済み）', 'off']
  };

  // 再販待ちを売りに出す前の確認（2026-12-09：決済の知らせが届かず「期限切れ」になった支払い済みの方の分を、売ってしまったため）
  var STRIPE_CHECK = '<b>⚠️ 先に、Stripe・プロラインの決済と、「期限切れ」のカード注文を照らし合わせてください。</b><br>' +
    '支払い済みなのに期限切れになっている方がいたら、その方を「支払い済み」に戻してから売りに出します。';

  function count(st) { return S.d.orders.filter(function (o) { return o.status === st; }).length; }

  function drawOrders() {
    var os = S.d.orders;
    var sales = os.filter(function (o) { return o.status === 'paid' || o.status === 'shipped'; })
      .reduce(function (s, o) { return s + Number(o.price); }, 0);
    var chips = [['paid', '発送待ち'], ['bank_wait', '入金待ち'], ['shipped', '発送済み'], ['all', 'すべて']];

    /* 同じ方の「発送待ち」が2件以上あれば、まとめて送れるように印をつける */
    var same = {};
    os.forEach(function (o) { if (o.status === 'paid') { var k = o.uid + '|' + o.zip + '|' + o.address; same[k] = (same[k] || 0) + 1; } });

    view.innerHTML =
      '<div class="tiles">' +
      tile(count('paid'), '発送待ち', count('paid') > 0) + tile(count('bank_wait'), '入金待ち', count('bank_wait') > 0) +
      tile(count('shipped'), '発送済み') + tile(yen(sales), '売上（支払い済み）') + '</div>' +
      '<p class="sec">残りの数</p><div class="box">' + S.d.products.map(stockRow).join('') +
      (S.d.settings.stock_mode === 'shared'
        ? '<p class="help">玄米もちパックの総数：<b class="num">' + S.d.settings.pool_total + '</b>　使った数：<b class="num">' + S.d.pool_used +
          '</b>　残り：<b class="num">' + (S.d.settings.pool_total - S.d.pool_used) + '</b></p>' : '') + '</div>' +
      '<p class="sec">ご注文の一覧</p>' +
      '<div class="chips">' + chips.map(function (c) {
        var n = c[0] === 'all' ? os.length : count(c[0]);
        return '<button class="chip' + (S.filter === c[0] ? ' is-on' : '') + '" data-f="' + c[0] + '">' + c[1] + '<span class="num">' + n + '</span></button>';
      }).join('') + '</div>' +
      '<div class="field"><input class="input" id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="お名前・電話・注文番号でさがす" value="' + esc(S.q) + '"></div>' +
      '<div id="olist"></div>';

    $all('.chip').forEach(function (c) { c.onclick = function () { S.filter = c.getAttribute('data-f'); S.sel = {}; drawOrders(); }; });
    // 検索窓は作り直さない（作り直すと、日本語の入力中に文字が二重になったり、画面が飛んだりする）。
    // 一覧だけを描き直し、変換中（未確定）のあいだは待つ
    var qi = $('#q'), qt = null, composing = false;
    function onQ() { clearTimeout(qt); qt = setTimeout(function () { if (S.q !== qi.value) { S.q = qi.value; drawOrderList(same); } }, 150); }
    qi.addEventListener('compositionstart', function () { composing = true; });
    qi.addEventListener('compositionend', function () { composing = false; onQ(); });
    qi.addEventListener('input', function (e) { if (!composing && !e.isComposing) onQ(); });
    drawOrderList(same);
  }

  /** ご注文の一覧の部分だけを描きます（検索窓より下） */
  function drawOrderList(same) {
    var box = $('#olist');
    if (!box) return;
    var q = S.q.trim();
    var list = S.d.orders.filter(function (o) {
      if (S.filter !== 'all' && o.status !== S.filter) return false;
      if (!q) return true;
      return [o.id, o.name, o.kana, o.tel, o.address, o.bank_kana, o.product_name].join(' ').indexOf(q) > -1;
    });
    box.innerHTML =
      (S.filter === 'paid' && list.length
        ? '<div class="tools"><button class="btn btn--sm btn--ghost" id="csv-sjis">📦 送り状用CSV（送り状ソフト用）</button>' +
          '<button class="btn btn--sm btn--ghost" id="csv-utf8">📄 一覧CSV（Excel用）</button></div>' +
          '<p class="help" style="margin:-4px 0 12px">チェックを付けた注文だけ、付けていなければ「発送待ち」ぜんぶを出します。ヤマト（B2クラウド）・ゆうパック（ゆうプリR）などに読み込めます。</p>'
        : '') +
      '<div id="list">' + (list.length ? list.map(function (o) { return orderCard(o, same); }).join('')
        : '<div class="box center" style="color:var(--brown-sub)"><img class="chara chara--sm" src="assets/chara.webp" alt="" width="360" height="336">あてはまるご注文はありません</div>') + '</div>' +
      (S.filter === 'paid' && list.length
        ? '<div class="bulk"><label><input type="checkbox" id="selall">ぜんぶ選ぶ</label>' +
          '<button class="btn btn--sm" id="shipmany" disabled>選んだ 0 件を発送済みにする</button></div>' : '');

    if ($('#selall')) bindBulk(list);
    $all('[data-act]', box).forEach(function (b) { b.onclick = function () { doAct(b.getAttribute('data-act'), b.getAttribute('data-id')); }; });
  }

  /* ---- まとめて発送済み・送り状のCSV ---- */
  function bindBulk(list) {
    S.sel = S.sel || {};
    var boxes = $all('[data-sel]'), all = $('#selall'), go = $('#shipmany');
    function sync() {
      var n = Object.keys(S.sel).filter(function (k) { return S.sel[k]; }).length;
      go.disabled = !n; go.textContent = '選んだ ' + n + ' 件を発送済みにする';
      all.checked = n > 0 && n === boxes.length;
    }
    boxes.forEach(function (b) {
      b.checked = !!S.sel[b.getAttribute('data-sel')];
      b.onchange = function () { S.sel[b.getAttribute('data-sel')] = b.checked; sync(); };
    });
    all.onchange = function () { boxes.forEach(function (b) { b.checked = all.checked; S.sel[b.getAttribute('data-sel')] = all.checked; }); sync(); };
    go.onclick = function () {
      var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
      if (!ids.length) return;
      A.ask({ title: ids.length + ' 件を発送済みにしますか？', body: 'それぞれのお客様のLINEに、発送のお知らせが届きます（設定してあるとき）。お問い合わせ番号を入れたい注文は、1件ずつ「発送済みにする」を使ってください。', yes: '発送済みにする' })
        .then(function (y) {
          if (!y) return;
          act('admin_ship_many', { order_ids: ids }, function (r) {
            S.sel = {};
            return r.done + ' 件を発送済みにしました' + (r.line_ng ? '（LINEが送れなかった注文が ' + r.line_ng + ' 件あります）' : '');
          });
        });
    };
    sync();
    $('#csv-sjis').onclick = function () { shipCsv(list, true); };
    $('#csv-utf8').onclick = function () { shipCsv(list, false); };
  }

  function prefOf(ad) { var m = /^(東京都|北海道|京都府|大阪府|.{2,3}?県)/.exec(String(ad || '')); return m ? m[1] : ''; }
  function zipH(z) { z = String(z || '').replace(/[^\d]/g, ''); return z.length === 7 ? z.slice(0, 3) + '-' + z.slice(3) : z; }
  function csvLine(a) { return a.map(function (v) { v = String(v == null ? '' : v).replace(/\r?\n/g, ' '); return /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }

  function shipCsv(list, sjis) {
    var picked = list.filter(function (o) { return S.sel && S.sel[o.id]; });
    var rows = (picked.length ? picked : list).filter(function (o) { return o.status === 'paid'; });
    if (!rows.length) return A.toast('出す注文がありません');
    var s = S.d.settings;
    // 住所は「全部ひとつ」の列と、送り状ソフト向けに「都道府県」「それより後」に分けた列の両方を出します
    var head = ['注文番号', 'お届け先郵便番号', 'お届け先住所', 'お届け先都道府県', 'お届け先住所（都道府県より後）', 'お届け先お名前', 'お届け先電話番号',
                'ご依頼主郵便番号', 'ご依頼主住所', 'ご依頼主お名前', 'ご依頼主電話番号',
                '品名', '記事', 'ご注文者', 'お支払い', '金額', '注意'];
    var lines = [csvLine(head)].concat(rows.map(function (o) {
      var g = o.gift, to = g || { name: o.name, zip: o.zip, address: o.address, tel: o.tel };
      var memo = (g ? 'ご注文者 ' + o.name + ' 様より。' : '') + (o.note || '');
      var ad = String(to.address || '').replace(/\s+/g, ' ').trim(), pf = prefOf(ad);
      return csvLine([o.id, zipH(to.zip), ad, pf, ad.slice(pf.length).trim(), to.name, to.tel || o.tel,
        zipH(s.sender_zip), s.sender_address, s.sender_name, s.sender_tel,
        o.product_name + (o.rice ? '（' + o.rice + '）' : ''), memo, o.name, o.pay === 'card' ? 'カード' : '銀行振込', o.price, o.warn || '']);
    }));
    var name = 'こた家_送り状_' + new Date().toISOString().slice(0, 10) + '.csv';
    download(name, lines.join('\r\n') + '\r\n', sjis);
  }

  /* CSVを保存する。送り状ソフトの多くは Shift_JIS なので、そちら用は文字コードを変えて出す */
  function download(name, text, sjis) {
    function save(blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      A.toast('CSVを保存しました');
    }
    if (!sjis) return save(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
    loadEncoding().then(function () {
      var codes = Encoding.convert(Encoding.stringToCode(text), { to: 'SJIS', from: 'UNICODE' });
      save(new Blob([new Uint8Array(codes)], { type: 'text/csv;charset=shift_jis' }));
    }).catch(function () { A.toast('文字コードの変換に失敗しました。Excel用で出してください'); });
  }
  var encP = null;
  function loadEncoding() {
    if (window.Encoding) return Promise.resolve();
    return encP || (encP = new Promise(function (ok, ng) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/encoding-japanese@2.0.0/encoding.min.js';
      s.onload = ok; s.onerror = function () { encP = null; ng(); };
      document.head.appendChild(s);
    }));
  }

  function tile(v, label, hot) { return '<div class="tile' + (hot ? ' is-hot' : '') + '"><b>' + v + '</b><span>' + label + '</span></div>'; }

  function stockRow(p) {
    var cap = (p.cap === '' || p.cap == null) ? null : Number(p.cap);
    var pct = cap ? Math.min(100, Math.round(p.sold / cap * 100)) : 0;
    var tag = { before: '受付前', closed: '受付終了', soldout: '売り切れ', open: '販売中', paused: '受付停止中', resale_wait: '再販予定' }[p.status];
    if (p.sale_mode === 'resale' && p.status === 'open') tag = '再販中';
    if (!p.published) tag = '非公開';
    var left = p.sale_mode === 'normal' ? p.remain : p.avail;
    var extra = p.sale_mode === 'frozen' ? '　<span class="badge badge--wait">再販待ち ' + p.waiting + '</span>'
      : p.sale_mode === 'resale_wait' ? '　<span class="badge badge--wait">' + A.fmtDate(p.resale_at, true) + ' 再販（待ち ' + p.waiting + '）</span>'
      : (p.sale_mode === 'normal' && p.resale_on && p.resale_at) ? '　<span class="badge badge--off">再販予約 ' + A.fmtDate(p.resale_at, true) + '</span>' : '';
    return '<div class="stock"><span class="stock__name">' + esc(p.name) +
      ' <span class="badge badge--' + (p.status === 'open' && p.published ? 'paid' : 'off') + '">' + tag + '</span>' + extra + '</span>' +
      '<span class="stock__num">残り ' + (left == null ? '—' : left) + '<small>（売れた数 ' + p.sold + (cap != null ? ' / ' + cap : '') + '）</small></span>' +
      '<span class="bar"><i style="width:' + pct + '%"></i></span></div>';
  }

  function orderCard(o, same) {
    var L = ST[o.status] || ['', 'off'];
    if (o.status === 'bank_wait' && o.bank_kana) L = ['振込完了の連絡あり', 'paid'];
    var k = o.uid + '|' + o.zip + '|' + o.address;
    var h = '<div class="box">' +
      (o.status === 'paid' && S.filter === 'paid' ? '<label class="pick-ord"><input type="checkbox" data-sel="' + esc(o.id) + '">選ぶ（まとめて発送・CSV）</label>' : '') +
      '<div class="ord__top"><span class="badge badge--' + L[1] + '">' + L[0] + '</span>' +
      (o.status === 'paid' && same[k] > 1 ? '<span class="badge badge--wait">同じお届け先に ' + same[k] + ' 件（まとめて発送できます）</span>' : '') +
      '<span class="ord__id">' + esc(o.id) + '　' + A.fmtDate(o.ordered_at, true) + '</span></div>' +
      '<p class="ord__name">' + esc(o.name) + ' 様 <small style="font-weight:500">（' + esc(o.kana) + '）</small></p>' +
      '<p class="ord__item">' + esc(o.product_name) + (o.rice ? '（' + esc(o.rice) + '）' : '') + '　' + yen(o.price) + '</p>' +
      '<p class="ord__meta">〒' + esc(o.zip) + '　' + esc(o.address) + '<br>' +
      '電話 ' + esc(o.tel) + '　メール ' + esc(o.email) + '<br>' +
      'お支払い：' + (o.pay === 'card' ? 'クレジットカード' : '銀行振込' + (o.bank_kana
        ? '（振込完了の連絡あり：' + (o.bank_date ? A.fmtDate(o.bank_date + 'T00:00') + '・' : '') + esc(o.bank_kana) + ' 名義）'
        : (o.status === 'bank_wait' ? '（振込完了の連絡はまだ。通帳で入金が確かめられれば、連絡がなくても「入金を確認した」を押せます）' : ''))) +
      (o.status === 'shipped' ? '<br>発送日 ' + A.fmtDate(o.shipped_at) + (o.tracking ? '　お問い合わせ番号 ' + esc(o.tracking) : '') : '') + '</p>' +
      (o.gift ? '<div class="ord__gift">🎁 <b>別の住所へ送る</b>：' + esc(o.gift.name) + ' 様　〒' + esc(zipH(o.gift.zip)) + '　' + esc(o.gift.address) +
        (o.gift.tel ? '　電話 ' + esc(o.gift.tel) : '') + '<br><small>上はご注文者の情報です。送り状は、こちらの住所あてに。</small></div>' : '') +
      (o.note ? '<div class="ord__note"><b>備考：</b>' + esc(o.note) + '</div>' : '');
    var b = '';
    if (o.status === 'bank_wait') b += btn('bank_ok', o.id, '入金を確認した', '');
    if (o.status === 'paid') b += btn('ship', o.id, '発送済みにする', '');
    if (o.status === 'shipped') b += btn('unship', o.id, '発送済みを取り消す', ' btn--ghost');
    if (o.status === 'expired' && o.pay === 'bank') b += btn('bank_ok', o.id, '期限のあとに入金があった', ' btn--ghost');
    if (o.status === 'paid' || o.status === 'shipped') b += btn('refund', o.id, 'キャンセル（返金済み）にする', ' btn--danger');
    if (o.status === 'bank_wait' || o.status === 'hold') b += btn('cancel', o.id, 'ご注文を取り消す', ' btn--danger');
    if (b) h += '<div class="ord__btns">' + b + '</div>';
    if (o.warn) h += '<div class="notice" style="margin-top:10px;font-size:14px"><strong>ご確認ください：</strong>' + esc(o.warn) + '</div>';
    if (o.log && o.log.length) h += '<p class="ord__log">' + o.log.map(function (l) {
      return typeof l === 'string' ? esc(l) : A.fmtDate(l.at, true) + ' ' + esc(l.by) + '：' + esc(l.what);
    }).join('　／　') + '</p>';
    return h + '</div>';
  }
  function btn(a, id, label, cls) { return '<button class="btn btn--sm' + cls + '" data-act="' + a + '" data-id="' + esc(id) + '">' + label + '</button>'; }

  function doAct(a, id) {
    var o = S.d.orders.filter(function (x) { return x.id === id; })[0];
    var who = '<b>' + esc(o.name) + ' 様</b>　' + esc(o.product_name) + '　' + yen(o.price);
    if (a === 'bank_ok') {
      A.ask({ title: '入金を確認しましたか？', body: who + '<br>「はい」を押すと、お客様のLINEにお礼のメッセージが届きます。', yes: 'はい、確認した' })
        .then(function (y) { if (y) act('admin_bank_ok', { order_id: id }, '入金確認を記録しました'); });
    } else if (a === 'ship') {
      A.ask({
        title: '発送済みにしますか？',
        body: who + '<br>「発送済みにする」を押すと、お客様のLINEに発送のお知らせが届きます（設定してあるとき）。' +
          '<div class="field" style="margin:12px 0 0"><label class="field__label" for="trk">お問い合わせ番号（なくてもかまいません）</label><input class="input" id="trk" inputmode="numeric">' +
          '<p class="help">入れると、お客様のご注文確認の画面に出ます。</p></div>',
        yes: '発送済みにする', read: function (w) { return { tracking: $('#trk', w).value }; }
      }).then(function (v) {
        if (v) act('admin_ship', { order_id: id, tracking: v.tracking }, function (r) {
          if (r.line_sent) return '発送済みにして、LINEでお知らせしました';
          if (r.line_result) return '発送済みにしました（LINEは送れませんでした）';
          return '発送済みにしました';
        });
      });
    } else if (a === 'unship') {
      A.ask({ title: '発送済みを取り消しますか？', body: who, yes: '取り消す' })
        .then(function (y) { if (y) act('admin_unship', { order_id: id }, '発送待ちに戻しました'); });
    } else if (a === 'cancel') {
      A.ask({ title: 'このご注文を取り消しますか？', body: who + '<br>残りの数が1つ戻ります。お客様への連絡と返金は、別に行ってください。', yes: '取り消す' })
        .then(function (y) { if (y) act('admin_cancel', { order_id: id }, 'ご注文を取り消しました'); });
    } else if (a === 'refund') {
      A.ask({ title: 'キャンセル（返金済み）にしますか？', body: who + '<br><b>先にStripe（振込の方は口座）で返金を済ませてから</b>押してください。' +
        'お客様のご注文確認の画面に「キャンセル（返金済み）」と出ます。数は「再販待ち」に戻ります。', yes: 'キャンセルにする' })
        .then(function (y) { if (y) act('admin_cancel', { order_id: id, refund: true }, 'キャンセル（返金済み）にしました'); });
    }
  }

  /* ---------------- 商品と在庫 ---------------- */

  function inp(p, k, label, attrs, help) {
    return '<div class="field"><label class="field__label">' + label + '</label><input class="input" data-k="' + k + '" value="' + esc(p[k] == null ? '' : p[k]) + '" ' + (attrs || '') + '>' +
      (help ? '<p class="help">' + help + '</p>' : '') + '</div>';
  }

  function productBox(p, isNew) {
    var shared = S.d.settings.stock_mode === 'shared';
    return '<details class="box" data-pid="' + esc(p.id || '') + '"' + (isNew ? ' open' : '') + '>' +
      '<summary><span>' + (isNew ? '新しい商品' : esc(p.name)) + '</span>' +
      (isNew ? '' : '<span class="num">' + yen(p.price) + '　残り ' + (p.remain == null ? '—' : p.remain) + '</span>') + '</summary>' +
      inp(p, 'name', '商品名') +
      '<div class="field"><label class="field__label">内容（商品名の下に出る説明）</label>' +
      '<textarea class="input" data-k="sub" rows="5" maxlength="400" style="resize:vertical;line-height:1.7">' + esc(p.sub || '') + '</textarea>' +
      '<p class="help">改行すると、お客様のメニューでもそのまま改行されます（400字まで）。</p></div>' +
      '<div class="grid2">' +
      inp(p, 'price', '価格（円・税込送料込み）', 'type="number" inputmode="numeric"', '画面に出す金額です。実際に決済される金額は、Stripeの商品で決まります。必ず同じにしてください。') +
      inp(p, 'cap', 'このメニューの販売数', 'type="number" inputmode="numeric"', shared ? '空にすると、パック総数だけで数えます。' : '空にすると、上限なしになります。') +
      inp(p, 'packs', '玄米もちのパック数', 'type="number" inputmode="numeric"', '1注文で使うパックの数です。「パック総数を共有」のときに使います。') +
      '</div>' + periodHtml(p, isNew) +
      inp(p, 'pay_url', 'カード決済ページのURL（プロライン）', 'inputmode="url" placeholder="https://…/pd/…"', 'プロラインの商品ごとの決済ページです。') +
      '<div class="field"><label class="field__label">商品の画像（任意）</label>' +
      '<input class="input" data-k="img_src" inputmode="url" placeholder="https://drive.google.com/file/d/…/view?usp=sharing" value="' + esc(p.img_src || '') + '">' +
      '<p class="help">Googleドライブの共有リンクをそのまま貼れます（共有を「リンクを知っている全員」にしてください）。入れると、お客様のメニューに画像が出ます。空なら画像なし。</p>' +
      '<div data-imgprev style="margin-top:6px"></div></div>' +
      '<div class="grid2">' +
      inp(p, 'ship_note', '発送の目安（任意）', 'maxlength="80" placeholder="' + esc(S.d.settings.ship_note_default || '年内に順次発送します。') + '"',
        'お客様のメニューと「ご注文の確認」に出ます。空なら、設定の「発送の目安（決まった文）」が出ます。') +
      inp(p, 'limit', 'お一人さまの購入上限（任意）', 'type="number" inputmode="numeric" min="1" placeholder="上限なし"',
        'この販売期間に、お一人さまが買える数です。空なら上限なし。') +
      '</div>' + resaleHtml(p, isNew) +
      '<label class="sw"><input type="checkbox" data-k="rice"' + (p.rice ? ' checked' : '') + '>お米の種類（玄米・白米）を選んでもらう</label>' +
      '<label class="sw" style="margin-top:8px"><input type="checkbox" data-k="published"' + (p.published ? ' checked' : '') + '>お客様の画面に出す（公開）</label>' +
      '<div class="btns" style="margin-top:16px"><button class="btn btn--sm" data-save>この内容で保存する</button></div>' +
      (isNew ? '' : '<div class="pmove"><button class="btn btn--sm btn--ghost" data-move="-1">↑ 上へ</button><button class="btn btn--sm btn--ghost" data-move="1">↓ 下へ</button>' +
        '<button class="btn btn--sm btn--ghost" data-copy>📋 この商品を複製</button></div>') +
      '</details>';
  }

  /* 売り切れ・再販：戻った分を保留するか／いまの状態／再販の予約 */
  function resaleHtml(p, isNew) {
    var hold = p.hold_returns !== false;
    var now = '';
    if (!isNew) {
      now = p.sale_mode === 'frozen' ? '<b>売り切れ</b>（' + A.fmtDate(p.soldout_at, true) + '）。キャンセルなどで戻った <b>再販待ち ' + p.waiting + ' 個</b>' +
          (p.resale_stale ? '<br><span class="err" style="display:inline">再販の予約（' + A.fmtDate(p.resale_at, true) + '）が、売り切れより前に過ぎていたので使っていません。日時を入れ直してください。</span>' : '')
        : p.sale_mode === 'resale_wait' ? '<b>再販の予約中</b>：' + A.fmtDate(p.resale_at, true) + ' から（再販待ち ' + p.waiting + ' 個）' +
          (p.waiting > 0 ? '' : '<br>いまは戻りが0個なので、お客様には「売り切れ」と出ています。この日時までに戻りがなければ、この再販は自動で終わります。')
        : p.sale_mode === 'resale' ? '<b>再販中</b>：残り ' + (p.avail == null ? '—' : p.avail) + ' 個'
        : 'ふつうの販売中' + (p.resale_on && p.resale_at ? '。<b>売り切れたら、' + A.fmtDate(p.resale_at, true) + ' から再販します（予約済み）</b>' : '（売り切れの記録なし）');
    }
    return '<div class="field resale"><span class="field__label">売り切れ・再販</span>' +
      '<label class="sw"><input type="checkbox" data-k="hold_returns"' + (hold ? ' checked' : '') + '>売り切れのあとに戻った分は、すぐに売らない（再販にまわす）</label>' +
      '<p class="help">一度売り切れになったあと、キャンセルや振込の期限切れで戻った分を「再販待ち」としてためておきます。売り切れをLINEでご案内したあとに、こっそり買えてしまうのを防ぎます。</p>' +
      (isNew ? '' :
        '<p class="help" style="margin-top:8px">いまの状態：' + now + '</p>' +
        '<label class="sw" style="margin-top:8px"><input type="checkbox" data-k="resale_on"' + (p.resale_on ? ' checked' : '') + '>再販する（売り切れの前から予約しておけます）</label>' +
        '<div class="grid2" data-resale' + (p.resale_on ? '' : ' hidden') + '>' +
        '<div class="field"><label class="field__label">再販の開始（日時）</label><input class="input" type="datetime-local" step="60" data-k="resale_at" value="' + esc(p.resale_at || '') + '">' +
        '<p class="help">売り切れたあと、この日時から戻った分を売ります。開始までは、お客様のメニューに「◯月◯日 再販予定」と出ます。売り切れる前に過ぎてしまった予約は使いません。</p>' +
        '<p class="help"><b>※戻り（売るもの）が0個のあいだは、お客様のメニューに「再販予定」は出ません</b>（「売り切れ」のまま）。この日時になっても0個なら、この再販は自動で終わります。</p></div>' +
        '<div class="field"><label class="field__label">再販する数</label><input class="input" type="number" inputmode="numeric" min="1" data-k="resale_cap" value="' + esc(p.resale_cap || '') + '" placeholder="空＝戻った分ぜんぶ' + (p.sale_mode !== 'normal' ? '（いま ' + p.waiting + ' 個）' : '') + '">' +
        '<p class="help">再販の分が売り切れたら、また「売り切れ」に戻り、予約は終わります（次の再販は入れ直し）。</p></div></div>' +
        (p.sale_mode !== 'normal'
          ? '<div class="pmove"><button type="button" class="btn btn--sm btn--ghost" data-unfreeze>売り切れの記録を消して、ふつうの販売に戻す</button></div>' +
            '<p class="help">販売数を増やして売り足すときなどに使います。</p>'
          : '')) +
      '</div>';
  }

  /* 販売期間：4つの選び方 ＋ カレンダー（日時）。空の欄は「期限なし」としてGASに渡ります */
  var PERIODS = [
    ['always', 'いつでも（常時販売）', '期間を決めずに売ります。販売数に達するまで受け付けます。'],
    ['from', '開始日時から（終了なし）', '決めた日時から受付を始め、終わりは決めません。'],
    ['range', '期間を決める（開始〜終了）', '決めた期間だけ受け付けます。'],
    ['until', '今すぐ開始・終了日時まで', 'いますぐ受け付け、決めた日時で締め切ります。']
  ];
  function periodMode(p) {
    var a = !!p.open_at, b = !!p.close_at;
    return a && b ? 'range' : a ? 'from' : b ? 'until' : 'always';
  }
  function periodHtml(p, isNew) {
    var nm = 'pm-' + (p.id || 'new'), mode = isNew ? 'range' : periodMode(p);
    return '<div class="field period" data-period>' +
      '<span class="field__label">販売期間</span>' +
      '<div class="choices" style="margin:0 0 8px">' + PERIODS.map(function (x) {
        return '<label class="choice" style="flex-basis:46%"><input type="radio" name="' + nm + '" value="' + x[0] + '"' + (mode === x[0] ? ' checked' : '') + '><span style="font-size:13.5px">' + x[1] + '</span></label>';
      }).join('') + '</div>' +
      '<div class="grid2">' +
      '<div class="field" data-pf="open"><label class="field__label">販売開始（日時）</label><input class="input" type="datetime-local" step="60" data-k="open_at" value="' + esc(p.open_at || '') + '"></div>' +
      '<div class="field" data-pf="close"><label class="field__label">販売終了（日時）</label><input class="input" type="datetime-local" step="60" data-k="close_at" value="' + esc(p.close_at || '') + '"></div>' +
      '</div><p class="help" data-psum></p></div>';
  }
  /* 選び方に合わせて欄を出し分け、ひとことの要約を出す */
  function syncPeriod(box) {
    var wrap = $('[data-period]', box); if (!wrap) return;
    var checked = $('input[type=radio]:checked', wrap);
    var mode = checked ? checked.value : 'always';
    var o = $('[data-pf=open]', wrap), c = $('[data-pf=close]', wrap);
    o.hidden = !(mode === 'from' || mode === 'range');
    c.hidden = !(mode === 'until' || mode === 'range');
    var ov = $('[data-k=open_at]', wrap).value, cv = $('[data-k=close_at]', wrap).value;
    var desc = PERIODS.filter(function (x) { return x[0] === mode; })[0][2];
    var when = mode === 'always' ? '' :
      mode === 'from' ? (ov ? A.fmtDate(ov, true) + ' から受付（終わりなし）' : '開始日時を選んでください') :
      mode === 'until' ? (cv ? 'いまから ' + A.fmtDate(cv, true) + ' まで受付' : '終了日時を選んでください') :
      (ov && cv ? A.fmtDate(ov, true) + ' 〜 ' + A.fmtDate(cv, true) : '開始と終了の日時を選んでください');
    $('[data-psum]', wrap).innerHTML = esc(desc) + (when ? '<br><b>→ ' + esc(when) + '</b>' : '');
  }
  /* 画像URLのプレビュー（表示できないときは、そう知らせる） */
  function syncImg(box) {
    var i = $('[data-k=img_src]', box), pv = $('[data-imgprev]', box);
    if (!i || !pv) return;
    var u = A.imgUrl(i.value);
    if (!i.value.trim()) { pv.innerHTML = ''; return; }
    if (!u) { pv.innerHTML = '<p class="err">https:// で始まるURLを入れてください。</p>'; return; }
    pv.innerHTML = '<img alt="" style="width:120px;height:120px;object-fit:cover;border-radius:12px;border:2px solid var(--line);background:#fff">' +
      '<p class="help" data-imgmsg>読み込んでいます…</p>';
    var img = $('img', pv);
    img.onload = function () { var m = $('[data-imgmsg]', pv); if (m) m.textContent = 'この画像がメニューに出ます。'; };
    img.onerror = function () {
      img.remove();
      var m = $('[data-imgmsg]', pv);
      if (m) { m.className = 'err'; m.textContent = '画像を表示できませんでした。ドライブの共有が「リンクを知っている全員」になっているか確かめてください。'; }
    };
    img.src = u;
  }

  function bindPeriods() {
    $all('details.box').forEach(function (box) {
      var ii = $('[data-k=img_src]', box);
      if (ii) { ii.onchange = function () { syncImg(box); }; syncImg(box); }
      var wrap = $('[data-period]', box); if (!wrap) return;
      $all('input', wrap).forEach(function (i) { i.onchange = i.oninput = function () { syncPeriod(box); }; });
      syncPeriod(box);
    });
  }

  function drawProducts() {
    view.innerHTML = '<p class="sec">商品</p>' +
      '<p class="help" style="margin:0 0 12px">商品名を押すと、中身を変えられます。販売が終わった商品も消さずに残しておくと、過去のご注文と結びついたままになります。</p>' +
      S.d.products.map(function (p) { return productBox(p, false); }).join('') +
      '<div id="newbox"></div><div class="btns"><button class="btn btn--ghost" id="add">＋ 新しい商品を足す</button></div>';
    $('#add').onclick = function () { openNew({ published: false, packs: 0 }, '新しい商品'); };
    $all('[data-move]').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('details').getAttribute('data-pid');
        act('admin_product_move', { id: id, dir: Number(b.getAttribute('data-move')) }, function (r) { return r.moved ? '並び順を変えました' : 'これ以上は動かせません'; });
      };
    });
    $all('[data-copy]').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('details').getAttribute('data-pid');
        var p = S.d.products.filter(function (x) { return x.id === id; })[0];
        // 中身はそのまま、ID・販売期間・公開は空にして「新しい商品」として開く（保存して初めてできます）
        var c = Object.assign({}, p, { id: '', name: p.name + '（コピー）', open_at: '', close_at: '', published: false,
          sale_mode: 'normal', soldout_at: '', resale_on: false, resale_at: '', resale_cap: '' });
        openNew(c, '「' + p.name + '」の複製');
      };
    });
    $all('[data-unfreeze]').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('details').getAttribute('data-pid');
        A.ask({ title: 'ふつうの販売に戻しますか？', body: '売り切れの記録を消します。いま残っている数（再販待ちの分も）を、すぐに売ります。再販の予約も消えます。<br><br>' + STRIPE_CHECK, yes: '戻す' })
          .then(function (y) { if (y) act('admin_product_unfreeze', { id: id }, 'ふつうの販売に戻しました'); });
      };
    });
    $all('[data-k=resale_on]').forEach(function (c) {
      c.onchange = function () { var g = $('[data-resale]', c.closest('details')); if (g) g.hidden = !c.checked; };
    });
    bindSave(); bindPeriods();
  }

  function openNew(p, title) {
    $('#newbox').innerHTML = productBox(p, true);
    var sm = $('#newbox summary span'); if (sm) sm.textContent = title + '（まだ保存していません）';
    $('#add').hidden = true;
    bindSave(); bindPeriods();
    $('#newbox').scrollIntoView({ behavior: 'smooth', block: 'start' });
    A.toast(title.indexOf('複製') > -1 ? '複製しました。販売期間などを直して保存してください' : '新しい商品の欄を出しました');
  }

  function bindSave() {
    $all('[data-save]').forEach(function (b) {
      b.onclick = function () {
        var box = b.closest('details'), p = { id: box.getAttribute('data-pid') };
        $all('[data-k]', box).forEach(function (i) { p[i.getAttribute('data-k')] = i.type === 'checkbox' ? i.checked : i.value; });
        if (!String(p.name).trim()) return A.toast('商品名を入れてください');
        // 販売期間：選び方に合わない欄は空にして送る（空＝期限なし）
        var pm = $('[data-period] input[type=radio]:checked', box), mode = pm ? pm.value : 'always';
        if (mode === 'always') { p.open_at = ''; p.close_at = ''; }
        if (mode === 'from') { p.close_at = ''; if (!p.open_at) return A.toast('販売開始の日時を選んでください'); }
        if (mode === 'until') { p.open_at = ''; if (!p.close_at) return A.toast('販売終了の日時を選んでください'); }
        if (mode === 'range' && (!p.open_at || !p.close_at)) return A.toast('販売開始と販売終了の日時を選んでください');
        if (p.open_at && p.close_at && p.open_at > p.close_at) return A.toast('販売終了が、販売開始より前になっています');
        if (p.resale_on && !p.resale_at) return A.toast('再販の開始（日時）を入れてください');
        if (p.resale_on && p.resale_at && p.close_at && p.resale_at > p.close_at) return A.toast('再販の開始が、販売終了より後になっています。販売期間ものばしてください');
        if (p.resale_on !== true && p.resale_on !== false) { delete p.resale_at; delete p.resale_cap; }
        // 売り切れのあと（再販待ちがある商品）を保存するときは、Stripeとの照らし合わせを一度うながす
        var cur = S.d.products.filter(function (x) { return x.id === p.id; })[0];
        if (cur && cur.sale_mode && cur.sale_mode !== 'normal') {
          return A.ask({ title: '保存する前に', body: 'この商品は売り切れのあとで、戻った分は「再販待ち」になっています。販売数や再販を変えると、その分が売られます。<br><br>' + STRIPE_CHECK, yes: '確認した。保存する' })
            .then(function (y) { if (y) act('admin_product_save', { product: p }, '保存しました'); });
        }
        act('admin_product_save', { product: p }, '保存しました');
      };
    });
  }

  /* ---------------- 売上のまとめ ---------------- */

  function drawSales() {
    var os = S.d.orders;
    var months = {};
    os.forEach(function (o) { if (o.ordered_at) months[o.ordered_at.slice(0, 7)] = 1; });
    var mlist = Object.keys(months).sort().reverse();
    var m = S.month || 'all';
    if (m !== 'all' && m !== 'custom' && !months[m]) m = 'all';
    // 期間を決める（日付は「ご注文日」で、両端の日を含む）
    var R = S.range || (S.range = { from: '', to: '' });
    var inRange = os.filter(function (o) {
      var d = (o.ordered_at || '').slice(0, 10);
      if (m === 'custom') return (!R.from || d >= R.from) && (!R.to || d <= R.to);
      return m === 'all' || d.slice(0, 7) === m;
    });
    var sold = inRange.filter(function (o) { return o.status === 'paid' || o.status === 'shipped'; });
    var waiting = inRange.filter(function (o) { return o.status === 'bank_wait'; });
    function sum(a) { return a.reduce(function (s, o) { return s + Number(o.price || 0); }, 0); }

    var byP = {};
    sold.forEach(function (o) { var k = o.product_name || o.product; (byP[k] = byP[k] || []).push(o); });
    var pRows = Object.keys(byP).sort(function (a, b) { return sum(byP[b]) - sum(byP[a]); }).map(function (k) {
      return '<tr><td>' + esc(k) + '</td><td class="n">' + byP[k].length + ' 件</td><td class="n">' + yen(sum(byP[k])) + '</td></tr>';
    }).join('');
    var card = sold.filter(function (o) { return o.pay === 'card'; }), bank = sold.filter(function (o) { return o.pay === 'bank'; });
    var dLabel = function (s) { return s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)) : ''; };
    var mLabel = function (k) {
      if (k === 'all') return 'すべての期間';
      if (k === 'custom') return (R.from || R.to) ? (dLabel(R.from) || 'はじめ') + '〜' + (dLabel(R.to) || 'いま') : '期間を決める';
      return Number(k.slice(0, 4)) + '年' + Number(k.slice(5, 7)) + '月';
    };

    view.innerHTML =
      '<p class="sec">売上のまとめ</p>' +
      '<div class="chips">' + ['all'].concat(mlist).concat(['custom']).map(function (k) {
        return '<button class="chip' + (m === k ? ' is-on' : '') + '" data-m="' + k + '">' + (k === 'custom' ? '📅 ' : '') + mLabel(k) + '</button>';
      }).join('') + '</div>' +
      (m === 'custom'
        ? '<div class="box"><div class="grid2">' +
          '<div class="field"><label class="field__label" for="r-from">はじめの日</label><input class="input" type="date" id="r-from" value="' + esc(R.from) + '"></div>' +
          '<div class="field"><label class="field__label" for="r-to">おわりの日</label><input class="input" type="date" id="r-to" value="' + esc(R.to) + '"></div></div>' +
          '<p class="help" style="margin:0">「ご注文日」で数えます（両方の日を含む）。片方だけでもかまいません。販売期間で見たいときは、商品の販売開始〜販売終了の日を入れてください。</p>' +
          (S.d.products.some(function (p) { return p.open_at || p.close_at; })
            ? '<div class="chips" style="margin:10px 0 0">' + S.d.products.filter(function (p) { return p.open_at || p.close_at; }).map(function (p) {
                return '<button class="chip" data-pr="' + esc(p.id) + '">' + esc(p.name) + 'の販売期間</button>';
              }).join('') + '</div>' : '') + '</div>'
        : '') +
      '<div class="tiles">' + tile(sold.length + '件', '売れた数（支払い済み）', false) + tile(yen(sum(sold)), '売上（支払い済み）', false) +
      tile(waiting.length + '件', '入金待ち', waiting.length > 0) + tile(yen(sum(waiting)), '入金待ちの金額', false) + '</div>' +
      '<p class="sec">商品ごと（' + esc(mLabel(m)) + '）</p><div class="box">' +
      (pRows ? '<table class="stbl"><tr><th>商品</th><th class="n">件数</th><th class="n">金額</th></tr>' + pRows +
        '<tr class="sum"><td>合計</td><td class="n">' + sold.length + ' 件</td><td class="n">' + yen(sum(sold)) + '</td></tr></table>'
        : '<p class="help" style="margin:0">この期間に、支払い済みのご注文はありません。</p>') + '</div>' +
      '<p class="sec">お支払い方法ごと</p><div class="box"><table class="stbl">' +
      '<tr><td>クレジットカード</td><td class="n">' + card.length + ' 件</td><td class="n">' + yen(sum(card)) + '</td></tr>' +
      '<tr><td>銀行振込</td><td class="n">' + bank.length + ' 件</td><td class="n">' + yen(sum(bank)) + '</td></tr></table>' +
      '<p class="help">金額は税込・送料込みです。カード決済の手数料・振込手数料・追加送料は引いていません。<br>月は「ご注文日」で分けています。</p></div>' +
      '<div class="tools"><button class="btn btn--sm btn--ghost" id="sales-csv">📄 この期間の売上をCSVで出す（Excel用）</button></div>';

    $all('[data-m]').forEach(function (b) { b.onclick = function () { S.month = b.getAttribute('data-m'); drawSales(); }; });
    if ($('#r-from')) {
      $('#r-from').onchange = function () { R.from = this.value; drawSales(); };
      $('#r-to').onchange = function () { R.to = this.value; drawSales(); };
      $all('[data-pr]').forEach(function (b) {
        b.onclick = function () {
          var p = S.d.products.filter(function (x) { return x.id === b.getAttribute('data-pr'); })[0];
          R.from = (p.open_at || '').slice(0, 10); R.to = (p.close_at || '').slice(0, 10); drawSales();
        };
      });
    }
    $('#sales-csv').onclick = function () {
      if (!sold.length) return A.toast('この期間に、支払い済みのご注文はありません');
      var head = ['注文番号', 'ご注文日', 'お支払い日', '発送日', '商品', 'お米', '金額', 'お支払い方法', '状態', 'お名前', 'お届け先の都道府県'];
      var lines = [csvLine(head)].concat(sold.map(function (o) {
        var ad = (o.gift ? o.gift.address : o.address) || '';
        return csvLine([o.id, (o.ordered_at || '').replace('T', ' '), (o.paid_at || '').replace('T', ' '), (o.shipped_at || '').replace('T', ' '),
          o.product_name, o.rice || '', o.price, o.pay === 'card' ? 'カード' : '銀行振込', o.status === 'shipped' ? '発送済み' : '発送待ち',
          o.name, prefOf(ad)]);
      }));
      download('こた家_売上_' + (m === 'all' ? 'すべて' : m === 'custom' ? (R.from || 'はじめ') + '〜' + (R.to || 'いま') : m) + '.csv', lines.join('\r\n') + '\r\n', false);
    };
  }

  /* ---------------- 設定 ---------------- */

  function opt(name, val, cur, label) {
    return '<label class="choice"><input type="radio" name="' + name + '" value="' + val + '"' + (cur === val ? ' checked' : '') + '><span>' + label + '</span></label>';
  }

  function sIn(k, label, s, attrs) {
    return '<div class="field"><label class="field__label" for="' + k + '">' + label + '</label><input class="input" id="' + k + '" value="' + esc(s[k] == null ? '' : s[k]) + '" ' + (attrs || '') + '></div>';
  }

  /** 発売前でも注文できる入口のURL（プロラインのボタンに直接貼る形） */
  function earlyUrl(key) {
    return new URL('./', location.href).href.replace(/\?.*$/, '') + '?uid=[[uid]]&name=[[snsname]]&k=' + key;
  }

  function drawSettings() {
    var s = S.d.settings;
    view.innerHTML =
      '<p class="sec">テストモード</p><div class="box"' + (s.test_open ? ' style="border-color:var(--red);background:#fdecea"' : '') + '>' +
      '<label class="sw"><input type="checkbox" id="testmode"' + (s.test_open ? ' checked' : '') + '>' +
      (s.test_open ? '<span style="color:var(--red)">オン：販売期間の外でも、誰でも注文できます</span>' : 'オフ（ふだんはこちら）') + '</label>' +
      '<p class="help">オンにすると、販売開始の前でも注文して、決済やLINEの動きを確かめられます。オンのあいだは、お客様の画面にも赤い帯で「テスト中」と出ます。' +
      '<b>LINEでご案内を送る前に、必ずオフにしてください。</b></p></div>' +

      '<p class="sec">発売前でも注文できる入口URL</p><div class="box">' +
      (s.early_key
        ? '<p class="help" style="margin:0 0 6px">このURLから開いた方は、<b>販売開始の前でも注文できます</b>。プロラインのボタンやメッセージに、そのまま貼ってください。</p>' +
          '<textarea class="input" id="early_url" rows="3" readonly style="font-size:12.5px;line-height:1.5">' + esc(earlyUrl(s.early_key)) + '</textarea>' +
          '<div class="ord__btns" style="margin-top:8px"><button class="btn btn--sm" id="early_copy">URLをコピー</button>' +
          '<button class="btn btn--sm btn--ghost" id="early_renew">作り直す</button><button class="btn btn--sm btn--ghost" id="early_off">止める</button></div>'
        : '<p class="help" style="margin:0 0 8px">いまは使っていません。作ると、販売開始の前でも注文できるURLができます。</p>' +
          '<div class="btns" style="margin-top:0"><button class="btn btn--sm" id="early_on">入口URLを作る</button></div>') +
      '<p class="help">お客様の画面は、ふつうの注文画面のままです（特別な言葉は出ません）。このURLの注文も販売数に数えます。受付の一時停止・販売終了・売り切れ・購入上限は、ふつうどおり効きます。' +
      '<b>プロラインの「自作ページに転送」のURLを通すと、うしろの部分が消えて使えません。</b>このURLをボタンに直接入れてください。「作り直す」と、前のURLは使えなくなります。</p></div>' +

      '<p class="sec">受付の一時停止</p><div class="box"' + (s.pause ? ' style="border-color:var(--orange);background:#fff3e0"' : '') + '>' +
      '<label class="sw"><input type="checkbox" id="pause"' + (s.pause ? ' checked' : '') + '>' +
      (s.pause ? '<span style="color:var(--accent)">一時停止中：お客様は注文できません</span>' : '受け付けています（ふだんはこちら）') + '</label>' +
      '<div class="field" style="margin-top:12px"><label class="field__label" for="pause_text">一時停止中にお客様の画面に出す文</label>' +
      '<textarea class="input" id="pause_text" rows="2" maxlength="200">' + esc(s.pause_text || '') + '</textarea></div>' +
      '<p class="help">発送が追いつかない・天候で出荷できないときなどに。販売期間や販売数はそのままで、全部の商品の受付を止めます。オン・オフはすぐに反映されます（文を変えたときは、下の「設定を保存する」も押してください）。</p></div>' +

      '<p class="sec">お客様の画面</p><div class="box">' +
      '<label class="sw"><input type="checkbox" id="notice_on"' + (s.notice_on ? ' checked' : '') + '>お知らせ欄を出す（メニューの上と「ご注文の確認」に）</label>' +
      '<div class="field" style="margin-top:8px"><textarea class="input" id="notice_text" rows="3" maxlength="300" placeholder="例）年内のお届けは、12月20日までのご注文分です。">' + esc(s.notice_text || '') + '</textarea></div>' +
      '<label class="sw"><input type="checkbox" id="allow_bank"' + (s.allow_bank ? ' checked' : '') + '>銀行振込を受け付ける（オフにするとカードだけ）</label>' +
      '<label class="sw" style="margin-top:8px"><input type="checkbox" id="show_soldout"' + (s.show_soldout ? ' checked' : '') + '>売り切れの商品もメニューに出す（オフにすると隠す）</label>' +
      '<label class="sw" style="margin-top:8px"><input type="checkbox" id="note_on"' + (s.note_on ? ' checked' : '') + '>「備考」欄を出す（配達の希望などを書いてもらう）</label>' +
      '<label class="sw" style="margin-top:8px"><input type="checkbox" id="gift_on"' + (s.gift_on ? ' checked' : '') + '>「別の住所へ送る（贈りもの）」を出す</label>' +
      '<div class="field" style="margin-top:14px"><label class="field__label" for="ship_note_default">発送の目安（決まった文）</label>' +
      '<input class="input" id="ship_note_default" maxlength="80" value="' + esc(s.ship_note_default || '') + '">' +
      '<p class="help">商品ごとに「発送の目安」を書いていないときに、お客様に出す文です。</p></div></div>' +

      '<p class="sec">振込先と振込の期限</p><div class="box"><div class="grid2">' +
      sIn('bank_bank', '銀行名', s) + sIn('bank_branch', '支店名', s) + sIn('bank_type', '口座種別（普通・当座）', s) +
      sIn('bank_number', '口座番号', s, 'inputmode="numeric"') + sIn('bank_holder', '口座名義（カタカナ）', s) +
      sIn('bank_days', '振込の期限（注文日から何日後の23:59まで。土日も含む）', s, 'type="number" inputmode="numeric" min="1" max="30"') +
      '</div><p class="help">お客様の振込の画面に出ます。期限の変更は、これから入る注文から使われます（今ある注文の期限は変わりません）。</p></div>' +

      '<p class="sec">発送・送り状</p><div class="box"><div class="grid2">' +
      sIn('sender_name', 'ご依頼主のお名前', s) + sIn('sender_tel', 'ご依頼主の電話番号', s, 'inputmode="numeric"') +
      sIn('sender_zip', 'ご依頼主の郵便番号', s, 'inputmode="numeric"') + sIn('sender_address', 'ご依頼主の住所', s) + '</div>' +
      '<div class="field"><label class="field__label" for="extra_ship_prefs">追加送料の確認が要る都道府県（カンマ区切り）</label>' +
      '<input class="input" id="extra_ship_prefs" value="' + esc(s.extra_ship_prefs || '') + '" placeholder="北海道,沖縄県"></div>' +
      '<p class="help">ご依頼主は、送り状用CSVに入ります。お届け先がここに書いた都道府県のご注文には「追加送料の地域」の印がつき、お客様にも注文の前に「追加の送料がかかる場合があります」と出ます。離島は郵便番号では分からないので、住所を見て判断してください。</p></div>' +

      '<div class="btns"><button class="btn btn--sm" id="save2">設定を保存する</button></div>' +
      '<p class="sec">スマホ通知（この端末）</p><div class="box" id="pushbox"></div>' +
      '<p class="sec">在庫の数え方</p><div class="box">' +
      '<div class="choices">' + opt('mode', 'menu', s.stock_mode, 'メニューごとに数える') + opt('mode', 'shared', s.stock_mode, 'パック総数を共有する') + '</div>' +
      '<p class="help"><b>メニューごと</b>：それぞれの商品の「販売数」だけで売り切れを決めます。<br>' +
      '<b>パック総数を共有</b>：玄米もちのパック総数から、商品ごとの「パック数」を引いていきます。総数が足りなくなった商品から売り切れになります。</p>' +
      '<div class="field" style="margin-top:14px"><label class="field__label">玄米もちパックの総数（共有するときに使います）</label>' +
      '<input class="input" id="pool" type="number" inputmode="numeric" value="' + esc(s.pool_total) + '"></div></div>' +
      '<p class="sec">お客様の画面での「残り」の見せ方</p><div class="box"><div class="choices">' +
      opt('rd', 'always', s.remain_display, 'いつも出す') + opt('rd', 'few', s.remain_display, '残り5以下だけ出す') + opt('rd', 'none', s.remain_display, '出さない') +
      '</div><p class="help">「売り切れ」の表示は、どれを選んでも出ます。</p></div>' +
      '<div class="btns"><button class="btn btn--sm" id="save">設定を保存する</button></div>' +
      '<p class="sec">あなたのログイン</p><div class="box"><p style="margin:0 0 10px">' + esc(S.d.me) + '（ログインID：' + esc(S.d.me_login) + '）</p>' +
      '<div class="ord__btns" style="margin-top:0"><button class="btn btn--sm" id="chgpw">パスワードを変更する</button>' +
      '<button class="btn btn--sm btn--ghost" id="logout">ログアウト</button></div></div>' +
      '<p class="sec">管理者</p><div class="box">' + S.d.admins.map(function (a) {
        return '<div class="stock" style="grid-template-columns:1fr auto"><span><b>' + esc(a.name) + '</b>　<small>ID：' + esc(a.login) + '</small>' +
          (a.initial ? '　<span class="badge badge--wait">初期パスワードのまま</span>' : '') + '</span>' +
          (a.is_me || a.initial ? '<span></span>' : '<button class="btn btn--sm btn--ghost" style="width:auto;min-height:36px;font-size:13px;margin:0" data-reset="' + esc(a.login) + '">初期パスワードに戻す</button>') + '</div>';
      }).join('') +
      '<p class="help">パスワードを忘れた方がいたら、「初期パスワードに戻す」を押してください。その方は、初期パスワードで入り直して、新しいパスワードを決めます。<br>' +
      '管理者の追加・削除は、スプレッドシートの「管理者」シートで行います（お名前とログインIDを1行ずつ）。</p></div>' +
      (A.MOCK ? '<p class="sec">デモ用</p><div class="box"><p class="help" style="margin:0 0 10px">見本のご注文と設定を、最初の状態に戻します。</p>' +
        '<button class="btn btn--sm btn--danger" id="reset">見本のデータを最初に戻す</button></div>' : '');
    function saveAll() {
      var x = {
        stock_mode: $('input[name=mode]:checked').value, pool_total: $('#pool').value,
        remain_display: $('input[name=rd]:checked').value
      };
      ['notice_on', 'allow_bank', 'show_soldout', 'note_on', 'gift_on'].forEach(function (k) { x[k] = $('#' + k).checked; });
      ['pause_text', 'notice_text', 'ship_note_default', 'bank_bank', 'bank_branch', 'bank_type', 'bank_number', 'bank_holder', 'bank_days',
       'sender_name', 'sender_tel', 'sender_zip', 'sender_address', 'extra_ship_prefs'].forEach(function (k) { x[k] = $('#' + k).value; });
      if (x.notice_on && !x.notice_text.trim()) return A.toast('お知らせ欄の文を入れてください');
      var bd = Number(x.bank_days);
      if (!(bd >= 1 && bd <= 30)) return A.toast('振込の期限は、1〜30日で入れてください');
      act('admin_settings_save', { settings: x }, function (r) { return '設定を保存しました'; });
    }
    $('#save').onclick = saveAll;
    $('#save2').onclick = saveAll;
    $('#pause').onchange = function () {
      var on = this.checked, box = this;
      A.ask(on
        ? { title: '受付を一時停止しますか？', body: 'すべての商品で、お客様が注文できなくなります。お客様の画面には「' + esc($('#pause_text').value) + '」と出ます。', yes: '一時停止する' }
        : { title: '受付を再開しますか？', body: '販売期間と販売数のとおりの受付に戻ります。', yes: '再開する' })
        .then(function (y) {
          if (!y) { box.checked = !on; return; }
          act('admin_settings_save', { settings: { pause: on, pause_text: $('#pause_text').value } }, on ? '受付を一時停止しました' : '受付を再開しました');
        });
    };
    if ($('#early_on')) $('#early_on').onclick = function () { act('admin_settings_save', { settings: { early: 'on' } }, '入口URLを作りました'); };
    if ($('#early_copy')) $('#early_copy').onclick = function () {
      var t = $('#early_url').value;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
        function () { A.toast('URLをコピーしました'); }, function () { $('#early_url').select(); A.toast('長押しでコピーしてください'); });
    };
    if ($('#early_renew')) $('#early_renew').onclick = function () {
      A.ask({ title: '入口URLを作り直しますか？', body: 'いまのURLは使えなくなります。プロラインに貼ったURLも、新しいものに貼りかえてください。', yes: '作り直す' })
        .then(function (y) { if (y) act('admin_settings_save', { settings: { early: 'renew' } }, '入口URLを作り直しました'); });
    };
    if ($('#early_off')) $('#early_off').onclick = function () {
      A.ask({ title: '入口URLを止めますか？', body: 'このURLから開いても、販売開始の前は注文できなくなります。', yes: '止める' })
        .then(function (y) { if (y) act('admin_settings_save', { settings: { early: 'off' } }, '入口URLを止めました'); });
    };
    $('#testmode').onchange = function () {
      var on = this.checked, box = this;
      A.ask(on
        ? { title: 'テストモードをオンにしますか？', body: '販売期間の外でも、誰でも注文できるようになります。お客様の画面に「テスト中」と出ます。', yes: 'オンにする' }
        : { title: 'テストモードをオフにしますか？', body: '販売期間のとおりの受付に戻ります。', yes: 'オフにする' })
        .then(function (y) {
          if (!y) { box.checked = !on; return; }
          act('admin_settings_save', { settings: { test_open: on } }, on ? 'テストモードをオンにしました' : 'テストモードをオフにしました');
        });
    };
    if (window.Push) Push.render($('#pushbox'), S.token);
    $('#chgpw').onclick = function () { showChange(false); };
    $('#logout').onclick = logout;
    $all('[data-reset]').forEach(function (b) {
      b.onclick = function () {
        var login = b.getAttribute('data-reset');
        var a = S.d.admins.filter(function (x) { return x.login === login; })[0];
        A.ask({ title: (a ? a.name : login) + ' のパスワードを、初期パスワードに戻しますか？',
                body: 'その方は、いまのパスワードでは入れなくなります。初期パスワードで入り直して、新しいパスワードを決めます。', yes: '戻す' })
          .then(function (y) { if (y) act('admin_reset_password', { login: login }, '初期パスワードに戻しました'); });
      };
    });
    if (A.MOCK) $('#reset').onclick = function () {
      A.ask({ title: '見本のデータを最初に戻しますか？', yes: '戻す' }).then(function (y) { if (y) act('mock_reset', {}, '最初の状態に戻しました'); });
    };
  }
})();
