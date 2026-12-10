/* ============================================================
 *  こた家 ご注文アプリ｜お客様のページ（index.html ひとつ）
 *
 *  URLは1つです。開いた方の状態で、最初の画面が変わります。
 *    ご注文がまだない方       → メニューを選ぶ
 *    ご注文がある方           → ご注文の確認（注文内容・発送の状況・追加で注文する）
 *    ?new=1 または ?p=商品ID  → ご注文があっても、メニューを選ぶ画面から
 *
 *  メニューを選ぶ → お届け先 → 内容の確認 → お支払い
 * ============================================================ */
(function () {
  'use strict';
  var A = window.App, esc = A.esc, yen = A.yen, $ = A.$, $all = A.$all;
  var view = $('#view');
  var S = { uid: A.pickUid(), lineName: A.pickLineName(), data: null, picked: A.qs.get('p') || '', form: {}, order: null, timer: null, poll: null };

  A.chrome(1);

  if (CONFIG.REQUIRE_UID && !S.uid) {
    view.innerHTML = '<div class="card center"><p class="card__title">公式LINEからお開きください</p>' +
      '<p class="small center">このページは、こた家の公式LINEのご案内から開いていただくページです。</p></div>';
    return;
  }

  load(true);

  function load(first) {
    return A.api('state', { uid: S.uid }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      var was = S.data, at = Date.now();
      // 受付開始の時刻（サーバーの時計で数えた残り時間 → この端末の時刻に直す）
      (r.products || []).forEach(function (p) { p.open_ms = p.opens_in == null ? null : at + Number(p.opens_in); });
      S.data = r;
      $('#testbar').hidden = !r.test_mode;
      if (!first && was && $('#picks') && (r.products || []).some(function (p) {
        return p.status === 'open' && (was.products || []).some(function (q) { return q.id === p.id && q.status === 'before'; });
      })) A.toast('受付が始まりました。メニューをお選びください');
      if (first) {
        if (r.last) S.form = Object.assign({}, r.last);
        var wantNew = A.qs.get('new') === '1' || !!A.qs.get('p');
        if ((r.orders || []).length && !wantNew) return drawOrders();
        showSelect();
      } else if ($('#picks')) {
        drawPicks();
      }
    }).catch(function () {
      if (first) view.innerHTML = '<div class="card center"><p class="card__title">読み込めませんでした</p>' +
        '<p class="small center">電波のよいところで、もう一度お開きください。</p>' +
        '<div class="btns"><button class="btn btn--sm" onclick="location.reload()">もう一度読み込む</button></div></div>';
    });
  }

  function product(id) {
    return (S.data.products || []).filter(function (p) { return p.id === id; })[0];
  }

  /* ---------------- 1. メニューを選ぶ ＋ お届け先 ---------------- */

  function showSelect() {
    A.setStep(1);
    $('#steps').hidden = false;
    $('#title').textContent = 'ご注文';
    stopTimer(); clearTimeout(S.reload);
    var ps = S.data.products;
    if (!ps.length) {
      view.innerHTML = '<div class="card center">' + CHARA('chara--sm') + '<p class="card__title">ただいま、販売中の商品はありません</p>' +
        '<p class="small center">次回のご案内は、公式LINEでお届けします。</p></div>' + ordersLink();
      return;
    }
    var p0 = product(S.picked);
    if (!p0 || p0.status !== 'open') S.picked = '';
    var shop = S.data.shop || {};
    view.innerHTML =
      noticeBox() +
      (shop.paused ? '<div class="card center">' + CHARA('chara--sm') + '<p class="card__title">ただいま受付をお休みしています</p>' +
        '<p class="small center">' + lines(shop.pause_text) + '</p></div>'
        : '<p class="head__lead center"><span class="nb">ご注文のメニューを選んで、</span><span class="nb">お届け先をご入力ください。</span></p>') +
      '<p class="small">※' + esc(CONFIG.TEXT.one_per_order) + '</p>' +
      ordersLink() +
      '<section class="card"><p class="card__title"><span class="nb">ご注文のメニューを、</span><span class="nb">ひとつお選びください。</span></p>' +
      '<div id="picks"></div></section>' +
      '<div id="formbox"></div>';
    drawPicks();
    drawForm();
    bindOrdersLink();
    startOpenWatch();
    clearTimeout(S.poll);
    // 残りの数の自動更新。みんなが同じ瞬間に読みに来ないよう、間隔を人ごとにばらす。画面を見ていないときは休む
    (function next() {
      S.poll = setTimeout(function () {
        if (!$('#picks')) return;
        if (!document.hidden) load(false);
        next();
      }, CONFIG.POLL_INTERVAL * (0.75 + Math.random() * 0.5));
    })();
  }

  /* ---- 受付開始までのカウントダウン ----
   * 0になったら、更新ボタンを押さなくても自動で読み直して、そのまま選べるようにする。
   * 待っている方が同じ瞬間にいっせいに読みに来ないよう、読み直す時刻を人ごとに1〜15秒ばらす
   * （2026-12-09 の発売直後、混みすぎてプロラインからの決済の知らせが届かなかったため、4秒から広げた）。
   * サーバーの時計とわずかにずれて、まだ「受付前」と返ってきたら、少しおいてもう一度（最大8回） */
  function cdText(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600),
        m = Math.floor(s % 3600 / 60), z = function (n) { return ('0' + n).slice(-2); };
    return (d ? d + '日 ' : '') + (d || h ? h + '時間 ' : '') + z(m) + '分 ' + z(s % 60) + '秒';
  }
  function startOpenWatch() {
    clearInterval(S.cd); clearTimeout(S.cdLoad);
    var tries = 0, waiting = false;
    S.cd = setInterval(function () {
      if (!$('#picks')) { clearInterval(S.cd); clearTimeout(S.cdLoad); return; }
      var now = Date.now(), due = false;
      $all('[data-cd]').forEach(function (el) {
        var left = Number(el.getAttribute('data-cd')) - now;
        el.textContent = left > 0 ? cdText(left) : 'まもなく受付開始です…';
        if (left <= 0) due = true;
      });
      if (!due) { tries = 0; return; }
      if (waiting || tries >= 8) return;
      waiting = true; tries++;
      S.cdLoad = setTimeout(function () {
        load(false).then(function () { waiting = false; }, function () { waiting = false; });
      }, (tries === 1 ? 1000 + Math.random() * 14000 : 3000 + Math.random() * 4000));
    }, 1000);
  }
  // スマホを閉じていて戻ってきたら、すぐ最新に（受付開始をまたいでいても選べるように）
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && $('#picks') && S.data) load(false);
  });

  /** お知らせ欄（管理アプリでオンにしたとき） */
  function noticeBox() {
    var t = S.data && S.data.shop && S.data.shop.notice;
    return t ? '<div class="notice shop-notice"><b>📢 お知らせ</b><br>' + lines(t) + '</div>' : '';
  }

  /** 追加送料の確認が要る住所なら、その都道府県 */
  function extraPref(address) {
    var ps = (S.data && S.data.shop && S.data.shop.extra_prefs) || [];
    for (var i = 0; i < ps.length; i++) if (String(address || '').trim().indexOf(ps[i]) === 0) return ps[i];
    return '';
  }

  function ordersLink() {
    if (!(S.data.orders || []).length) return '';
    return '<button type="button" class="textlink" data-orders>これまでのご注文を確認する</button>';
  }
  function bindOrdersLink() {
    $all('[data-orders]').forEach(function (b) { b.onclick = showOrders; });
  }

  /** こた家のキャラクター（お礼・お知らせのそばに） */
  function CHARA(mod) { return '<img class="chara ' + (mod || '') + '" src="assets/chara.webp" alt="" width="360" height="336">'; }

  /** 商品の内容：改行をそのまま改行として出す */
  function lines(s) { return esc(s || '').replace(/\r\n?/g, '\n').replace(/\n/g, '<br>'); }

  function tagOf(p) {
    if (p.status === 'soldout') return '<span class="tag tag--sold">売り切れ</span>';
    if (p.status === 'before') return '<span class="tag tag--wait">受付前</span>';
    if (p.status === 'closed') return '<span class="tag tag--wait">受付終了</span>';
    if (p.status === 'paused') return '<span class="tag tag--wait">受付休止中</span>';
    if (p.status === 'resale_wait') return '<span class="tag tag--wait">再販予定</span>';
    if (p.resale && p.status === 'open') return '<span class="tag tag--few">再販</span>' + (p.remain == null ? '' : '<span class="tag tag--few">残り <span class="num">' + p.remain + '</span></span>');
    if (p.status === 'limit') return '<span class="tag tag--wait">ご購入済み</span>';
    if (p.remain == null) return '';
    if (p.remain <= 5) return '<span class="tag tag--few">残り <span class="num">' + p.remain + '</span></span>';
    return '<span class="tag tag--left">残り <span class="num">' + p.remain + '</span></span>';
  }

  function drawPicks() {
    var box = $('#picks');
    var cur = product(S.picked);
    if (cur && cur.status !== 'open') { S.picked = ''; drawForm(); }
    box.innerHTML = S.data.products.map(function (p) {
      var off = p.status !== 'open', on = p.id === S.picked;
      var sub = lines(p.sub);
      if (p.status === 'before') sub += '<br>' + esc(p.open_label) + ' から受付' +
        (p.open_ms ? '<br><span class="pick__cd">受付開始まで あと <b class="num" data-cd="' + p.open_ms + '">' + cdText(p.open_ms - Date.now()) + '</b></span>' : '');
      if (p.status === 'resale_wait') sub += '<br><span class="pick__note">' + esc(p.resale_label) + ' から再販します</span>';
      if (p.status === 'limit') sub += '<br>お一人さま' + p.limit + '個までの商品です。ご購入ありがとうございます。';
      else if (p.limit) sub += '<br><span class="pick__note">お一人さま ' + p.limit + '個まで</span>';
      if (p.ship_note && p.status !== 'soldout') sub += '<br><span class="pick__note">🚚 ' + esc(p.ship_note) + '</span>';
      return '<button type="button" class="pick' + (on ? ' is-on' : '') + (off ? ' is-off' : '') + '" data-id="' + esc(p.id) + '"' +
        (off ? ' disabled' : '') + ' aria-pressed="' + on + '">' +
        '<span class="pick__dot"></span>' +
        (p.img ? '<img class="pick__img" src="' + esc(p.img) + '" alt="" loading="lazy" onerror="this.remove()">' : '') +
        '<span class="pick__main">' +
        '<span class="pick__text"><span class="pick__name" style="display:block">' + esc(p.name) + tagOf(p) + '</span>' +
        '<span class="pick__sub" style="display:block">' + sub + '</span></span>' +
        '<span class="pick__side"><span class="pick__price" style="display:block">' + yen(p.price) + '</span>' +
        '<span class="pick__tax" style="display:block">' + esc(CONFIG.TEXT.price_note) + '</span></span>' +
        '</span></button>';
    }).join('');
    $all('.pick', box).forEach(function (b) {
      b.onclick = function () {
        keep();
        S.picked = b.getAttribute('data-id');
        drawPicks(); drawForm();
        var f = $('#formbox'); if (f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
  }

  function field(name, label, attrs, hint) {
    return '<div class="field"><label class="field__label" for="f-' + name + '">' + label + '<span class="req">必須</span></label>' +
      '<input class="input" id="f-' + name + '" name="' + name + '" value="' + esc(S.form[name] || '') + '" ' + attrs + '>' +
      (hint ? '<p class="field__hint">' + hint + '</p>' : '') + '<p class="err" data-err="' + name + '" hidden></p></div>';
  }
  function radios(name, label, list) {
    return '<div class="field"><span class="field__label">' + label + '<span class="req">必須</span></span><div class="choices">' +
      list.map(function (x) {
        return '<label class="choice"><input type="radio" name="' + name + '" value="' + esc(x[0]) + '"' +
          (S.form[name] === x[0] ? ' checked' : '') + '><span>' + esc(x[1]) + '</span></label>';
      }).join('') + '</div><p class="err" data-err="' + name + '" hidden></p></div>';
  }

  function drawForm() {
    var box = $('#formbox'); if (!box) return;
    var p = product(S.picked);
    if (!p) {
      box.innerHTML = '<p class="small center" style="margin-top:20px">メニューを選ぶと、お届け先の入力欄が表示されます。</p>';
      return;
    }
    var shop = S.data.shop || {};
    if (shop.allow_bank === false && S.form.pay === 'bank') S.form.pay = '';
    if (shop.allow_bank === false && !S.form.pay) S.form.pay = 'card';
    box.innerHTML =
      '<section class="card"><p class="card__title">' + (shop.gift_on ? 'ご注文者・お届け先とお支払い方法をご入力ください。' : 'お届け先とお支払い方法をご入力ください。') + '</p>' +
      '<p class="small" style="margin:0 0 18px">選んだメニュー：<b>' + esc(p.name) + '</b>（' + yen(p.price) + '）</p>' +
      (S.data.last ? '<p class="small" style="margin:0 0 18px">前回のお届け先を入れてあります。変わった場合は、書き直してください。</p>' : '') +
      '<form id="form" novalidate>' +
      (p.rice ? radios('rice', 'お米の種類', [['玄米', '玄米'], ['白米', '白米']]) : '') +
      field('name', 'お名前', 'autocomplete="name"') +
      field('kana', 'ふりがな', 'autocomplete="off"') +
      field('email', 'メールアドレス', 'type="email" inputmode="email" autocomplete="email"') +
      field('tel', '電話番号（ハイフンなし）', 'type="tel" inputmode="numeric" autocomplete="tel"') +
      field('zip', '郵便番号（ハイフンなし）', 'inputmode="numeric" autocomplete="postal-code" maxlength="8"') +
      '<div class="field"><label class="field__label" for="f-address">' + (shop.gift_on ? 'ご住所' : 'お届け先のご住所') + '<span class="req">必須</span></label>' +
      '<textarea class="input" id="f-address" name="address" autocomplete="street-address">' + esc(S.form.address || '') + '</textarea>' +
      '<p class="field__hint">都道府県から、建物名・部屋番号までご入力ください。</p><p class="err" data-err="address" hidden></p></div>' +
      (shop.gift_on
        ? '<div class="field"><label class="check"><input type="checkbox" name="gift"' + (S.form.gift ? ' checked' : '') + '><span>ご注文者とは<b>別の住所へ送る</b>（贈りものなど）</span></label></div>' +
          '<div class="giftbox" id="giftbox"' + (S.form.gift ? '' : ' hidden') + '><p class="giftbox__title">🎁 お届け先</p>' +
          field('g_name', 'お届け先のお名前', 'autocomplete="off"') +
          field('g_zip', 'お届け先の郵便番号（ハイフンなし）', 'inputmode="numeric" autocomplete="off" maxlength="8"') +
          '<div class="field"><label class="field__label" for="f-g_address">お届け先のご住所<span class="req">必須</span></label>' +
          '<textarea class="input" id="f-g_address" name="g_address" autocomplete="off">' + esc(S.form.g_address || '') + '</textarea>' +
          '<p class="err" data-err="g_address" hidden></p></div>' +
          '<div class="field"><label class="field__label" for="f-g_tel">お届け先の電話番号（ハイフンなし・わかれば）</label>' +
          '<input class="input" id="f-g_tel" name="g_tel" type="tel" inputmode="numeric" autocomplete="off" value="' + esc(S.form.g_tel || '') + '">' +
          '<p class="err" data-err="g_tel" hidden></p></div></div>'
        : '') +
      radios('pay', 'お支払い方法', shop.allow_bank === false ? [['card', 'クレジットカード']] : [['card', 'クレジットカード'], ['bank', '銀行振込']]) +
      (shop.note_on
        ? '<div class="field"><label class="field__label" for="f-note">備考（任意）</label>' +
          '<textarea class="input" id="f-note" name="note" maxlength="300" rows="3" placeholder="例）平日の昼間は不在がちです／玄関前に置いてください">' + esc(S.form.note || '') + '</textarea>' +
          '<p class="field__hint">お届けについてのご希望などがあれば、ご記入ください。</p></div>'
        : '') +
      '<div class="field"><span class="field__label">ご確認ください<span class="req">必須</span></span><div class="agree">' +
      CONFIG.TEXT.agree_lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" name="agree"><span>上記の内容を確認し、同意します。</span></label>' +
      '<p class="err" data-err="agree" hidden></p></div>' +
      '<div class="btns"><button type="submit" class="btn">内容の確認に進む</button></div>' +
      '</form></section>';
    $('#form').onsubmit = function (e) { e.preventDefault(); keep(); if (check()) showConfirm(); };
    bindZip('zip', 'address');
    if (shop.gift_on) {
      bindZip('g_zip', 'g_address');
      $('#form').elements.gift.onchange = function () { $('#giftbox').hidden = !this.checked; };
    }
  }

  /* ---------------- 郵便番号 → 住所の前半を入れる ----------------
   * 日本郵便のデータを元にした公開データ（yubinbango-data）を使います。
   * 郵便番号の頭3けたぶんのファイルだけを読むので、7けたそのものは外に送りません。 */
  var PREFS = ['', '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
    '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
    '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
  var ZIPS = {}, zipWait = {};
  window.$yubin = function (data) {
    var k = Object.keys(data || {})[0]; if (!k) return;
    var pre = k.slice(0, 3); ZIPS[pre] = data;
    (zipWait[pre] || []).forEach(function (f) { f(data); }); delete zipWait[pre];
  };
  function zipLookup(zip) {
    var pre = zip.slice(0, 3);
    if (ZIPS[pre]) return Promise.resolve(ZIPS[pre][zip] || null);
    return new Promise(function (ok) {
      var first = !zipWait[pre];
      (zipWait[pre] = zipWait[pre] || []).push(function (d) { ok(d[zip] || null); });
      setTimeout(function () { ok(undefined); }, 6000);              // 読めないときは、あきらめる
      if (!first) return;
      var s = document.createElement('script');
      s.src = 'https://yubinbango.github.io/yubinbango-data/data/' + pre + '.js';
      s.onerror = function () { ok(undefined); };
      s.onload = function () { if (!ZIPS[pre]) { ZIPS[pre] = {}; ok(null); } };   // その頭3けたの番号がない
      document.head.appendChild(s);
    });
  }
  function bindZip(zn, an) {
    var f = $('#form'), z = f && f.elements[zn], ad = f && f.elements[an];
    if (!z || !ad) return;
    var zipAuto = '', useId = 'zip-use-' + zn;
    var hint = document.createElement('p');
    hint.className = 'field__hint'; hint.hidden = true;
    z.parentNode.appendChild(hint);
    var last = '';
    function run() {
      // 全角の数字やハイフンも受け付ける
      var v = z.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[^\d]/g, '');
      if (v.length !== 7) { hint.hidden = true; last = ''; return; }
      if (v === last) return;
      last = v;
      zipLookup(v).then(function (r) {
        if (last !== v) return;
        if (r === undefined) { hint.hidden = true; return; }        // 読めなかった：何も出さない（手で入れてもらう）
        if (!r) { hint.textContent = 'この郵便番号の住所が見つかりませんでした。ご住所はそのままご入力ください。'; hint.hidden = false; return; }
        var auto = (PREFS[Number(r[0])] || '') + (r[1] || '') + (r[2] || '');
        var cur = ad.value.trim();
        if (!cur || cur === zipAuto || (zipAuto && cur.indexOf(zipAuto) === 0)) {
          ad.value = auto + (zipAuto && cur.indexOf(zipAuto) === 0 ? cur.slice(zipAuto.length) : '');
          zipAuto = auto;
          hint.textContent = '郵便番号からご住所の前半を入れました。続けて番地・建物名をご入力ください。';
          hint.hidden = false;
          try { ad.focus(); ad.setSelectionRange(ad.value.length, ad.value.length); } catch (e) {}
        } else if (cur.indexOf(auto) !== 0) {
          // すでに別の住所が入っている（前回のお届け先など）→ 勝手に消さず、ボタンで選んでもらう
          hint.innerHTML = '郵便番号の住所：' + esc(auto) + ' <button type="button" class="textlink" id="' + useId + '">こちらに入れかえる</button>';
          hint.hidden = false;
          $('#' + useId).onclick = function () {
            ad.value = auto; zipAuto = auto; hint.textContent = '入れかえました。続けて番地・建物名をご入力ください。';
            try { ad.focus(); ad.setSelectionRange(ad.value.length, ad.value.length); } catch (e) {}
          };
        } else { hint.hidden = true; }
      });
    }
    z.addEventListener('input', run);
    z.addEventListener('change', run);
  }

  /* 入力の途中経過を覚えておく */
  function keep() {
    var f = $('#form'); if (!f) return;
    ['name', 'kana', 'email', 'tel', 'zip', 'address', 'note', 'g_name', 'g_zip', 'g_address', 'g_tel'].forEach(function (k) {
      if (f.elements[k]) S.form[k] = (f.elements[k].value || '').trim();
    });
    S.form.gift = !!(f.elements.gift && f.elements.gift.checked);
    // 全角の数字（０９０…）で入れても通るように、半角に直してから数字だけにする
    var half = function (s) { return String(s || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); };
    S.form.tel = half(S.form.tel).replace(/[^\d]/g, '');
    S.form.zip = half(S.form.zip).replace(/[^\d]/g, '');
    S.form.g_tel = half(S.form.g_tel).replace(/[^\d]/g, '');
    S.form.g_zip = half(S.form.g_zip).replace(/[^\d]/g, '');
    S.form.pay = (f.elements.pay && f.elements.pay.value) || '';
    S.form.rice = (f.elements.rice && f.elements.rice.value) || '';
    S.form.agree = f.elements.agree.checked;
  }

  function check() {
    var p = product(S.picked), F = S.form, bad = {};
    if (p.rice && !F.rice) bad.rice = 'お米の種類をお選びください。';
    if (!F.name) bad.name = 'お名前をご入力ください。';
    if (!F.kana) bad.kana = 'ふりがなをご入力ください。';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(F.email)) bad.email = 'メールアドレスをご確認ください。';
    if (!/^0\d{9,10}$/.test(F.tel)) bad.tel = '電話番号を、ハイフンなしの数字でご入力ください。';
    if (!/^\d{7}$/.test(F.zip)) bad.zip = '郵便番号を、7けたの数字でご入力ください。';
    if (F.address.length < 6) bad.address = 'ご住所をご入力ください。';
    if (F.gift) {
      if (!F.g_name) bad.g_name = 'お届け先のお名前をご入力ください。';
      if (!/^\d{7}$/.test(F.g_zip)) bad.g_zip = 'お届け先の郵便番号を、7けたの数字でご入力ください。';
      if ((F.g_address || '').length < 6) bad.g_address = 'お届け先のご住所をご入力ください。';
      if (F.g_tel && !/^0\d{9,10}$/.test(F.g_tel)) bad.g_tel = '電話番号を、ハイフンなしの数字でご入力ください。';
    }
    if (!F.pay) bad.pay = 'お支払い方法をお選びください。';
    if (!F.agree) bad.agree = '内容をご確認のうえ、チェックを入れてください。';
    var first = null;
    $all('[data-err]').forEach(function (e) {
      var k = e.getAttribute('data-err');
      e.hidden = !bad[k]; e.textContent = bad[k] || '';
      var inp = $('#f-' + k); if (inp) inp.classList.toggle('is-bad', !!bad[k]);
      if (bad[k] && !first) first = e.parentNode;
    });
    if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return !first;
  }

  /* ---------------- 2. 内容の確認 ---------------- */

  function showConfirm() {
    clearInterval(S.poll);
    var p = product(S.picked), F = S.form;
    $('#title').textContent = 'ご注文内容の確認';
    view.innerHTML =
      '<section class="card"><p class="card__title">この内容でよろしいですか？</p><dl class="rows">' +
      row('メニュー', esc(p.name) + '<br><span style="font-weight:500;font-size:13.5px">' + lines(p.sub) + '</span>') +
      (p.rice ? row('お米の種類', esc(F.rice)) : '') +
      row('お名前', esc(F.name) + '（' + esc(F.kana) + '）') +
      row('メール', esc(F.email)) + row('電話番号', esc(F.tel)) +
      (F.gift
        ? row('ご注文者の住所', '〒' + esc(F.zip) + '<br>' + esc(F.address)) +
          row('お届け先', '🎁 ' + esc(F.g_name) + ' 様<br>〒' + esc(F.g_zip) + '<br>' + esc(F.g_address) + (F.g_tel ? '<br>電話 ' + esc(F.g_tel) : ''))
        : row('お届け先', '〒' + esc(F.zip) + '<br>' + esc(F.address))) +
      row('お支払い', F.pay === 'card' ? 'クレジットカード' : '銀行振込') +
      (F.note ? row('備考', lines(F.note)) : '') +
      '</dl>' +
      (extraPref(F.gift ? F.g_address : F.address)
        ? '<div class="notice" style="margin:14px 0 0">' + esc(extraPref(F.gift ? F.g_address : F.address)) +
          'へのお届けは、<b>追加の送料</b>がかかる場合があります。発送の前に、こちらからご連絡いたします。</div>' : '') +
      '<div class="total"><span>お支払い金額<br><small>' + esc(CONFIG.TEXT.price_note) + '</small></span><b>' + yen(p.price) + '</b></div>' +
      '<p class="err" id="hold-err" hidden></p>' +
      '<div class="btns"><button type="button" class="btn" id="go">この内容で注文する</button>' +
      '<button type="button" class="btn btn--ghost" id="back">入力に戻る</button></div></section>';
    window.scrollTo(0, 0);
    $('#back').onclick = showSelect;
    $('#go').onclick = function () {
      var b = this; b.disabled = true; b.textContent = '送信しています…';
      A.api('hold', Object.assign({ uid: S.uid, product: S.picked, line_name: S.lineName }, F)).then(function (r) {
        if (!r.ok) return holdFailed(r.error, b);
        S.order = r.order; S.payUrl = r.pay_url || '';
        S.data.pending = [r.order];
        showPay();
      }).catch(function () { holdFailed('net', b); });
    };
  }
  function row(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }

  function holdFailed(code, btn) {
    var msg = {
      soldout: '申し訳ありません。ちょうど売り切れとなりました。',
      closed: '受付は終了しました。', before: 'まだ受付が始まっていません。',
      paused: 'ただいま、ご注文の受付をお休みしています。',
      limit: 'この商品は、お一人さまの購入上限に達しています。',
      resale_wait: 'この商品は、再販の開始までお待ちください。',
      no_bank: 'ただいま銀行振込は受け付けていません。入力に戻って、クレジットカードをお選びください。',
      missing: '入力に足りないところがあります。入力に戻ってご確認ください。'
    }[code] || '送信できませんでした。電波のよいところで、もう一度お試しください。';
    var e = $('#hold-err'); e.hidden = false; e.textContent = msg;
    btn.disabled = false; btn.textContent = 'この内容で注文する';
    if (code === 'soldout' || code === 'closed' || code === 'paused' || code === 'limit' || code === 'resale_wait') {
      btn.hidden = true;
      A.api('state', { uid: S.uid }).then(function (r) { if (r.ok) S.data = r; });
    }
  }

  /* ---------------- 3. お支払い ---------------- */

  function summary(o) {
    return '<dl class="rows">' + row('ご注文番号', '<span class="num">' + esc(o.id) + '</span>') +
      row('メニュー', esc(o.product_name) + (o.rice ? '（' + esc(o.rice) + '）' : '')) +
      '</dl><div class="total"><span>お支払い金額<br><small>' + esc(CONFIG.TEXT.price_note) + '</small></span><b>' + yen(o.price) + '</b></div>';
  }

  function showPay() {
    clearInterval(S.poll); clearTimeout(S.reload);
    A.setStep(2);
    $('#steps').hidden = false;
    $('#title').textContent = 'お支払い';
    window.scrollTo(0, 0);
    var o = S.order;
    if (o.pay === 'bank') return showBank(o);

    view.innerHTML =
      '<div class="notice"><strong>ご注文は、まだ確定していません。</strong><br>お支払いが済んだ時点で確定します。</div>' +
      '<section class="card"><p class="card__title">クレジットカードでお支払い</p>' + summary(o) +
      '<p class="small center">商品を <b class="num" id="left"></b> のあいだ、お取り置きしています。</p>' +
      '<div class="btns"><button type="button" class="btn" id="pay">カードでお支払いする</button></div>' +
      '<p class="small center">お支払いが終わると、LINEにご案内が届きます。</p>' +
      (A.MOCK ? '<div class="demo-box"><b>デモ用</b>：本番では、ここからプロラインの決済ページ（Stripe）に移ります。' +
        '<div class="btns" style="margin-top:10px"><button type="button" class="btn btn--sm" id="mockpaid">決済が済んだことにする</button></div></div>' : '') +
      '<button type="button" class="textlink" id="release">このご注文を取りやめる</button></section>';

    countdown(o.expires_at);
    $('#pay').onclick = function () {
      var url = S.payUrl || o.pay_url;
      if (!url) {
        if (A.MOCK) return A.toast('デモでは、下の「決済が済んだことにする」を押してください');
        return A.toast('決済ページを開けませんでした。公式LINEにご連絡ください');
      }
      location.href = url + (url.indexOf('?') > -1 ? '&' : '?') + 'uid=' + encodeURIComponent(S.uid);
    };
    if (A.MOCK) $('#mockpaid').onclick = function () {
      A.api('mock_paid', { order_id: o.id }).then(function () { location.href = A.link('index.html', { paid: o.id }); });
    };
    $('#release').onclick = release;
  }

  function release() {
    A.ask({ title: 'このご注文を取りやめますか？', body: 'お取り置きしている商品は、ほかの方にお譲りします。', yes: '取りやめる', no: '戻る' })
      .then(function (yes) {
        if (!yes) return;
        A.api('release', { uid: S.uid, order_id: S.order.id }).then(function () {
          S.order = null; stopTimer();
          return A.api('state', { uid: S.uid });
        }).then(function (r) { if (r && r.ok) S.data = r; showSelect(); });
      });
  }

  function countdown(until) {
    stopTimer();
    var end = A.jst(until).getTime();
    function tick() {
      var el = $('#left'); if (!el) return stopTimer();
      var s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      el.textContent = Math.floor(s / 60) + '分' + ('0' + (s % 60)).slice(-2) + '秒';
      if (s <= 0) {
        stopTimer();
        view.innerHTML = '<div class="card center"><p class="card__title">お取り置きの時間が過ぎました</p>' +
          '<p class="small center">お手数ですが、もう一度ご注文ください。<br>行き違いでお支払い済みでしたら、公式LINEにご連絡ください。</p>' +
          '<div class="btns"><button type="button" class="btn btn--sm" id="again">もう一度注文する</button></div></div>';
        $('#again').onclick = function () {
          A.api('state', { uid: S.uid }).then(function (r) { if (r.ok) S.data = r; showSelect(); });
        };
      }
    }
    tick(); S.timer = setInterval(tick, 1000);
  }
  function stopTimer() { clearInterval(S.timer); S.timer = null; }

  function showBank(o) {
    var b = o.bank || {};
    view.innerHTML =
      '<div class="notice"><strong>ご注文は、まだ確定していません。</strong><br>ご入金を確認しだい、確定します。</div>' +
      '<section class="card"><p class="card__title">銀行振込でお支払い</p>' + summary(o) +
      '<dl class="rows" id="bankrows" style="margin-top:16px">' +
      row('銀行名', esc(b.bank)) + row('支店名', esc(b.branch)) + row('口座種別', esc(b.type)) +
      row('口座番号', '<span class="num">' + esc(b.number) + '</span>') + row('口座名義', esc(b.holder)) + '</dl>' +
      '<div class="btns" style="margin-top:12px"><button type="button" class="btn btn--ghost" id="copy">口座情報をコピーする</button></div>' +
      '<p class="small"><b>' + A.fmtDate(o.expires_at) + '</b> までに、お振込みをお願いします。期限内にご入金がない場合、ご注文はキャンセルとなります。' +
      esc(CONFIG.TEXT.bank_fee_note) + '</p></section>' +
      '<section class="card" id="bkcard"><p class="card__title">お振込みが済んだら、ご連絡ください</p>' +
      (o.bank_reported
        ? '<div class="notice" style="margin:0 0 16px">振込完了のご連絡を受け付けています（' + esc(fmtDay(o.bank_date)) + '・' + esc(o.bank_kana) + '）。<br>内容がちがうときは、直して送り直してください。</div>'
        : '<p class="small" style="margin:0 0 14px">お振込みのあと、下の「振込完了を連絡する」を押してください。ご連絡がなくても、こちらで入金を確認できしだい確定します。</p>') +
      '<div class="field"><label class="field__label" for="bk">お振込名義（カタカナ）<span class="req">必須</span></label>' +
      '<input class="input" id="bk" autocomplete="off" placeholder="例）コタ ハナコ" value="' + esc(o.bank_kana || '') + '">' +
      '<p class="err" id="bk-err" hidden></p></div>' +
      '<div class="field"><label class="field__label" for="bkday">お振込みの日<span class="req">必須</span></label>' +
      '<input class="input" id="bkday" type="date" value="' + esc(o.bank_date || todayStr()) + '" max="' + todayStr() + '"></div>' +
      '<div class="btns"><button type="button" class="btn" id="bksend">振込完了を連絡する</button></div>' +
      '<button type="button" class="textlink" id="release">このご注文を取りやめる</button></section>';
    $('#copy').onclick = function () {
      var t = [b.bank, b.branch, b.type + ' ' + b.number, b.holder, 'お振込金額 ' + yen(o.price)].join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
        function () { A.toast('コピーしました'); }, function () { A.toast('コピーできませんでした。長押しで選んでください'); });
    };
    $('#bksend').onclick = function () {
      var v = $('#bk').value.trim(), e = $('#bk-err'), btn = this;
      if (!/^[ァ-ヶー　 （）()\-－・A-Za-z0-9]+$/.test(v)) { e.hidden = false; e.textContent = 'カタカナでご入力ください。'; return; }
      var day = $('#bkday').value || todayStr();
      e.hidden = true; btn.disabled = true; btn.textContent = '送信しています…';
      A.api('bank_report', { uid: S.uid, order_id: o.id, kana: v, date: day }).then(function (r) {
        if (!r.ok) throw 0;
        showBankDone(r.order);
      }).catch(function () { btn.disabled = false; btn.textContent = '振込完了を連絡する'; e.hidden = false; e.textContent = '送信できませんでした。もう一度お試しください。'; });
    };
    $('#release').onclick = release;
  }

  /* 今日（日本時間）を 'YYYY-MM-DD' で */
  function todayStr() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
  function fmtDay(s) { return s ? A.fmtDate(s + 'T00:00') : ''; }

  function showBankDone(o) {
    A.setStep(3);
    $('#title').textContent = 'ご連絡ありがとうございます';
    window.scrollTo(0, 0);
    view.innerHTML =
      '<section class="card center">' + CHARA('') + '<p class="card__title">振込完了のご連絡を受け付けました</p>' +
      '<p class="small center">' + esc(fmtDay(o.bank_date)) + '・' + esc(o.bank_kana) + ' 名義<br>' +
      'ご入金を確認しだい、LINEでお知らせします。<br>確認には、少しお時間をいただくことがあります。</p>' +
      '<div class="btns"><button type="button" class="btn btn--sm" data-orders>ご注文の内容を確認する</button></div></section>';
    bindOrdersLink();
  }

  /* ---------------- ご注文の確認（ご注文がある方の最初の画面） ---------------- */

  var LABEL = {
    hold: ['お支払いの確認中', 'wait'], bank_wait: ['ご入金待ち', 'wait'],
    paid: ['発送の準備中', 'paid'], shipped: ['発送しました', 'ship'], refunded: ['キャンセル（返金済み）', 'off']
  };

  /* 読み直してから出す */
  function showOrders() {
    stopTimer(); clearInterval(S.poll);
    view.innerHTML = '<div class="loading"><span class="spin"></span>読み込んでいます</div>';
    return A.api('state', { uid: S.uid }).then(function (r) {
      if (!r.ok) throw 0;
      S.data = r; drawOrders();
    }).catch(function () {
      view.innerHTML = '<div class="card center"><p class="card__title">読み込めませんでした</p>' +
        '<div class="btns"><button class="btn btn--sm" onclick="location.reload()">もう一度読み込む</button></div></div>';
    });
  }

  function drawOrders() {
    stopTimer(); clearInterval(S.poll); clearTimeout(S.reload);
    $('#steps').hidden = true;
    $('#title').textContent = 'ご注文の確認';
    window.scrollTo(0, 0);
    var orders = S.data.orders || [];
    if (!orders.length) return showSelect();

    var justPaid = A.qs.get('paid'), head = '';
    if (justPaid && orders.some(function (o) { return o.id === justPaid && o.status === 'paid'; })) {
      head = '<div class="notice center">' + CHARA('') + '<strong>ご注文ありがとうございます。</strong><br>お支払いを確認しました。</div>';
    }
    var canBuy = (S.data.products || []).some(function (p) { return p.status === 'open'; });
    view.innerHTML = head + noticeBox() + orders.map(orderCard).join('') +
      (canBuy
        ? '<section class="card card--note center"><p class="card__title" style="margin-bottom:6px">もうひとつ、いかがですか？</p>' +
          '<p class="small center" style="margin:0">1回のご注文は1メニュー1個です。<br>追加のご注文は、こちらからどうぞ。</p>' +
          '<div class="btns" style="margin-top:16px"><button type="button" class="btn btn--sm" id="more">追加で注文する</button></div></section>'
        : '');
    if ($('#more')) $('#more').onclick = function () { S.picked = ''; showSelect(); };
    $all('[data-go]').forEach(function (b) {
      b.onclick = function () {
        S.order = orders.filter(function (o) { return o.id === b.getAttribute('data-go'); })[0];
        S.payUrl = '';
        showPay();
      };
    });

    /* 決済のすぐあとは、反映が少し遅れることがあるので、しばらく自動で読み直す */
    var waiting = orders.some(function (o) { return o.status === 'hold'; });
    if (waiting && (S.tries = (S.tries || 0) + 1) <= 20) {
      S.reload = setTimeout(function () {
        A.api('state', { uid: S.uid }).then(function (r) { if (r.ok && !$('#picks') && !$('#pay') && !$('#bk')) { S.data = r; drawOrders(); } });
      }, 6000);
    }
  }

  function track(o) {
    var n = o.status === 'shipped' ? 3 : o.status === 'paid' ? 2 : 1;
    return '<div class="track">' + ['ご注文', 'お支払い', '発送'].map(function (s, i) {
      var sub = (i === 2 && o.status === 'shipped' && o.shipped_at) ? '<br><span class="track__date">' + A.fmtDate(o.shipped_at) + '</span>' : '';
      return '<div class="track__p' + (i < n ? ' is-done' : '') + '">' + s + sub + '</div>';
    }).join('') + '</div>';
  }

  function orderCard(o) {
    var L = LABEL[o.status] || ['', 'off'];
    if (o.status === 'bank_wait' && o.bank_reported) L = ['ご入金を確認中', 'wait'];
    if (o.status === 'paid' && o.pay === 'bank') L = ['ご入金を確認しました（発送の準備中）', 'paid'];
    if (o.status === 'shipped' && o.shipped_at) L = [A.fmtDate(o.shipped_at).replace(/（.）$/, '') + 'に発送しました', 'ship'];
    var h ='<section class="card"><p style="margin:0 0 6px"><span class="badge badge--' + L[1] + '">' + L[0] + '</span></p>' +
      '<p class="card__title" style="margin-bottom:4px">' + esc(o.product_name) + (o.rice ? '（' + esc(o.rice) + '）' : '') + '</p>' +
      (o.status === 'refunded' ? '' : track(o)) + '<dl class="rows">' +
      row('ご注文番号', '<span class="num">' + esc(o.id) + '</span>') +
      row('ご注文日', A.fmtDate(o.ordered_at)) +
      row('金額', yen(o.price) + '<span style="font-weight:500;font-size:13px">（' + esc(CONFIG.TEXT.price_note) + '）</span>') +
      row('お支払い', o.pay === 'card' ? 'クレジットカード' : '銀行振込') +
      (o.gift
        ? row('お届け先', '🎁 ' + esc(o.gift.name) + ' 様<br>〒' + esc(o.gift.zip) + '<br>' + esc(o.gift.address)) + row('ご注文者', esc(o.name) + ' 様')
        : (o.name ? row('お届け先', esc(o.name) + ' 様<br>〒' + esc(o.zip) + '<br>' + esc(o.address)) : '')) +
      (o.note ? row('備考', lines(o.note)) : '');
    if (o.status === 'shipped') {
      h += row('発送日', A.fmtDate(o.shipped_at));
      if (o.tracking) h += row('お問い合わせ番号', '<span class="num">' + esc(o.tracking) + '</span>');
    }
    h += '</dl>';
    if (o.status === 'hold') {
      h += '<p class="small">お支払いの確認に、少しお時間がかかることがあります。この画面は自動で更新されます。' +
        'まだお支払いがお済みでない場合は、下のボタンからお進みください。</p>' +
        '<div class="btns"><button type="button" class="btn btn--sm" data-go="' + esc(o.id) + '">お支払いに進む</button></div>';
    }
    if (o.status === 'bank_wait') {
      var b = o.bank || {};
      if (o.bank_reported) {
        h += '<div class="notice">振込完了のご連絡を受け付けました（' + esc(fmtDay(o.bank_date)) + '・' + esc(o.bank_kana) + '）。<br>' +
          'ご入金を確認しだい、LINEでお知らせします。</div>' +
          '<button type="button" class="textlink" data-go="' + esc(o.id) + '">振込先の確認・ご連絡の送り直し</button>';
      } else {
        h += '<div class="notice"><strong>' + A.fmtDate(o.expires_at) + ' まで</strong>に、お振込みをお願いします。<br>' +
          esc(b.bank) + ' ' + esc(b.branch) + '<br>' + esc(b.type) + ' <span class="num">' + esc(b.number) + '</span><br>' + esc(b.holder) + '</div>' +
          '<div class="btns"><button type="button" class="btn btn--sm" data-go="' + esc(o.id) + '">振込完了を連絡する</button></div>';
      }
    }
    if (o.status === 'refunded') h += '<p class="small">このご注文はキャンセルとなり、ご返金の手続きをいたしました。' +
      (o.pay === 'card' ? 'カード会社によって、明細に反映されるまでお時間がかかる場合があります。' : '') + 'ご不明な点は、公式LINEからお問い合わせください。</p>';
    if (o.status === 'paid') h += '<p class="small">' + esc(o.ship_note || '年内に順次発送します。') + '発送しましたら、この画面の表示が「発送しました」に変わります。</p>';
    return h + '</section>';
  }
})();
