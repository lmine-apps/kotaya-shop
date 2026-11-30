/* ============================================================
 *  こた家 ご注文アプリ｜ご注文ページ（index.html）
 *  メニューを選ぶ → お届け先 → 内容の確認 → お支払い
 * ============================================================ */
(function () {
  'use strict';
  var A = window.App, esc = A.esc, yen = A.yen, $ = A.$, $all = A.$all;
  var view = $('#view');
  var S = { uid: A.pickUid(), data: null, picked: A.qs.get('p') || '', form: {}, order: null, timer: null, poll: null };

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
      S.data = r;
      if (first) {
        if (r.last) S.form = Object.assign({}, r.last);
        var pend = r.pending[0];
        if (pend && A.qs.get('new') !== '1') { S.order = pend; return showPay(); }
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
    $('#title').textContent = 'ご注文';
    stopTimer();
    var ps = S.data.products;
    if (!ps.length) {
      view.innerHTML = '<div class="card center"><p class="card__title">ただいま、販売中の商品はありません</p>' +
        '<p class="small center">次回のご案内は、公式LINEでお届けします。</p></div>' + ordersLink();
      return;
    }
    var p0 = product(S.picked);
    if (!p0 || p0.status !== 'open') S.picked = '';
    view.innerHTML =
      '<p class="head__lead center"><span class="nb">ご注文のメニューを選んで、</span><span class="nb">お届け先をご入力ください。</span></p>' +
      '<p class="small">※' + esc(CONFIG.TEXT.one_per_order) + '</p>' +
      ordersLink() +
      '<section class="card"><p class="card__title"><span class="nb">ご注文のメニューを、</span><span class="nb">ひとつお選びください。</span></p>' +
      '<div id="picks"></div></section>' +
      '<div id="formbox"></div>';
    drawPicks();
    drawForm();
    clearInterval(S.poll);
    S.poll = setInterval(function () { if ($('#picks')) load(false); }, CONFIG.POLL_INTERVAL);
  }

  function ordersLink() {
    if (!S.data.has_orders) return '';
    return '<p class="center" style="margin:16px 0 0"><a href="' + esc(A.link('kakunin.html')) + '">これまでのご注文を確認する</a></p>';
  }

  function tagOf(p) {
    if (p.status === 'soldout') return '<span class="tag tag--sold">売り切れ</span>';
    if (p.status === 'before') return '<span class="tag tag--wait">受付前</span>';
    if (p.status === 'closed') return '<span class="tag tag--wait">受付終了</span>';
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
      var sub = esc(p.sub);
      if (p.status === 'before') sub += '<br>' + esc(p.open_label) + ' から受付';
      return '<button type="button" class="pick' + (on ? ' is-on' : '') + (off ? ' is-off' : '') + '" data-id="' + esc(p.id) + '"' +
        (off ? ' disabled' : '') + ' aria-pressed="' + on + '">' +
        '<span class="pick__dot"></span><span class="pick__main">' +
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
    box.innerHTML =
      '<section class="card"><p class="card__title">お届け先とお支払い方法をご入力ください。</p>' +
      '<p class="small" style="margin:0 0 18px">選んだメニュー：<b>' + esc(p.name) + '</b>（' + yen(p.price) + '）</p>' +
      (S.data.last ? '<p class="small" style="margin:0 0 18px">前回のお届け先を入れてあります。変わった場合は、書き直してください。</p>' : '') +
      '<form id="form" novalidate>' +
      (p.rice ? radios('rice', 'お米の種類', [['玄米', '玄米'], ['白米', '白米']]) : '') +
      field('name', 'お名前', 'autocomplete="name"') +
      field('kana', 'ふりがな', 'autocomplete="off"') +
      field('email', 'メールアドレス', 'type="email" inputmode="email" autocomplete="email"') +
      field('tel', '電話番号（ハイフンなし）', 'type="tel" inputmode="numeric" autocomplete="tel"') +
      field('zip', '郵便番号（ハイフンなし）', 'inputmode="numeric" autocomplete="postal-code" maxlength="8"') +
      '<div class="field"><label class="field__label" for="f-address">お届け先のご住所<span class="req">必須</span></label>' +
      '<textarea class="input" id="f-address" name="address" autocomplete="street-address">' + esc(S.form.address || '') + '</textarea>' +
      '<p class="field__hint">都道府県から、建物名・部屋番号までご入力ください。</p><p class="err" data-err="address" hidden></p></div>' +
      radios('pay', 'お支払い方法', [['card', 'クレジットカード'], ['bank', '銀行振込']]) +
      '<div class="field"><span class="field__label">ご確認ください<span class="req">必須</span></span><div class="agree">' +
      CONFIG.TEXT.agree_lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" name="agree"><span>上記の内容を確認し、同意します。</span></label>' +
      '<p class="err" data-err="agree" hidden></p></div>' +
      '<div class="btns"><button type="submit" class="btn">内容の確認に進む</button></div>' +
      '</form></section>';
    $('#form').onsubmit = function (e) { e.preventDefault(); keep(); if (check()) showConfirm(); };
  }

  /* 入力の途中経過を覚えておく */
  function keep() {
    var f = $('#form'); if (!f) return;
    ['name', 'kana', 'email', 'tel', 'zip', 'address'].forEach(function (k) { S.form[k] = (f.elements[k].value || '').trim(); });
    S.form.tel = S.form.tel.replace(/[^\d]/g, '');
    S.form.zip = S.form.zip.replace(/[^\d]/g, '');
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
      row('メニュー', esc(p.name) + '<br><span style="font-weight:500;font-size:13.5px">' + esc(p.sub) + '</span>') +
      (p.rice ? row('お米の種類', esc(F.rice)) : '') +
      row('お名前', esc(F.name) + '（' + esc(F.kana) + '）') +
      row('メール', esc(F.email)) + row('電話番号', esc(F.tel)) +
      row('お届け先', '〒' + esc(F.zip) + '<br>' + esc(F.address)) +
      row('お支払い', F.pay === 'card' ? 'クレジットカード' : '銀行振込') +
      '</dl><div class="total"><span>お支払い金額<br><small>' + esc(CONFIG.TEXT.price_note) + '</small></span><b>' + yen(p.price) + '</b></div>' +
      '<p class="err" id="hold-err" hidden></p>' +
      '<div class="btns"><button type="button" class="btn" id="go">この内容で注文する</button>' +
      '<button type="button" class="btn btn--ghost" id="back">入力に戻る</button></div></section>';
    window.scrollTo(0, 0);
    $('#back').onclick = showSelect;
    $('#go').onclick = function () {
      var b = this; b.disabled = true; b.textContent = '送信しています…';
      A.api('hold', Object.assign({ uid: S.uid, product: S.picked }, F)).then(function (r) {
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
      missing: '入力に足りないところがあります。入力に戻ってご確認ください。'
    }[code] || '送信できませんでした。電波のよいところで、もう一度お試しください。';
    var e = $('#hold-err'); e.hidden = false; e.textContent = msg;
    btn.disabled = false; btn.textContent = 'この内容で注文する';
    if (code === 'soldout' || code === 'closed') {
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
    clearInterval(S.poll);
    A.setStep(2);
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
      A.api('mock_paid', { order_id: o.id }).then(function () { location.href = A.link('kakunin.html', { paid: o.id }); });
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
          '<div class="btns"><a class="btn btn--sm" href="' + esc(A.link('index.html', { 'new': 1 })) + '">もう一度注文する</a></div></div>';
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
      '<section class="card"><p class="card__title">お振込名義をお知らせください</p>' +
      '<div class="field"><label class="field__label" for="bk">お振込名義（カタカナ）<span class="req">必須</span></label>' +
      '<input class="input" id="bk" autocomplete="off" placeholder="例）コタ ハナコ">' +
      '<p class="field__hint">ご入金の確認に使います。お振込みの前でも、先に送っていただけます。</p><p class="err" id="bk-err" hidden></p></div>' +
      '<div class="btns"><button type="button" class="btn" id="bksend">送信する</button></div>' +
      '<button type="button" class="textlink" id="release">このご注文を取りやめる</button></section>';
    $('#copy').onclick = function () {
      var t = [b.bank, b.branch, b.type + ' ' + b.number, b.holder, 'お振込金額 ' + yen(o.price)].join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
        function () { A.toast('コピーしました'); }, function () { A.toast('コピーできませんでした。長押しで選んでください'); });
    };
    $('#bksend').onclick = function () {
      var v = $('#bk').value.trim(), e = $('#bk-err'), btn = this;
      if (!/^[ァ-ヶー　 （）()\-－・A-Za-z0-9]+$/.test(v)) { e.hidden = false; e.textContent = 'カタカナでご入力ください。'; return; }
      e.hidden = true; btn.disabled = true;
      A.api('bank_report', { uid: S.uid, order_id: o.id, kana: v }).then(function (r) {
        if (!r.ok) throw 0;
        showBankDone(r.order);
      }).catch(function () { btn.disabled = false; e.hidden = false; e.textContent = '送信できませんでした。もう一度お試しください。'; });
    };
    $('#release').onclick = release;
  }

  function showBankDone(o) {
    A.setStep(3);
    $('#title').textContent = 'ご連絡ありがとうございます';
    window.scrollTo(0, 0);
    view.innerHTML =
      '<section class="card center"><p class="card__title">お振込名義を受け付けました</p>' +
      '<p class="small center"><b>' + A.fmtDate(o.expires_at) + '</b> までに、お振込みをお願いします。<br>ご入金を確認しだい、LINEでお知らせします。</p>' +
      '<div class="btns"><a class="btn btn--sm" href="' + esc(A.link('kakunin.html')) + '">ご注文の内容・振込先を確認する</a></div></section>';
  }
})();
