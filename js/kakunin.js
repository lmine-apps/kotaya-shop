/* ============================================================
 *  こた家 ご注文アプリ｜ご注文の確認ページ（kakunin.html）
 *  決済後のLINEメッセージのボタンから開きます。
 *  ご注文の内容と、発送の状況を見ていただくページです。
 * ============================================================ */
(function () {
  'use strict';
  var A = window.App, esc = A.esc, yen = A.yen, $ = A.$;
  var view = $('#view');
  var uid = A.pickUid();
  var tries = 0, timer = null;

  A.chrome(0);

  if (CONFIG.REQUIRE_UID && !uid) {
    view.innerHTML = '<div class="card center"><p class="card__title">公式LINEからお開きください</p>' +
      '<p class="small center">このページは、こた家の公式LINEのご案内から開いていただくページです。</p></div>';
    return;
  }
  load();

  function load() {
    A.api('my_orders', { uid: uid }).then(function (r) {
      if (!r.ok) throw 0;
      draw(r.orders);
    }).catch(function () {
      view.innerHTML = '<div class="card center"><p class="card__title">読み込めませんでした</p>' +
        '<div class="btns"><button class="btn btn--sm" onclick="location.reload()">もう一度読み込む</button></div></div>';
    });
  }

  var LABEL = {
    hold: ['お支払いの確認中', 'wait'], bank_wait: ['ご入金待ち', 'wait'],
    paid: ['発送の準備中', 'paid'], shipped: ['発送しました', 'ship']
  };

  function track(o) {
    var n = o.status === 'shipped' ? 3 : o.status === 'paid' ? 2 : 1;
    var steps = ['ご注文', 'お支払い', '発送'];
    return '<div class="track">' + steps.map(function (s, i) {
      return '<div class="track__p' + (i < n ? ' is-done' : '') + '">' + s + '</div>';
    }).join('') + '</div>';
  }

  function row(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }

  function card(o) {
    var L = LABEL[o.status] || ['', 'off'];
    var h = '<section class="card"><p style="margin:0 0 6px"><span class="badge badge--' + L[1] + '">' + L[0] + '</span></p>' +
      '<p class="card__title" style="margin-bottom:4px">' + esc(o.product_name) + (o.rice ? '（' + esc(o.rice) + '）' : '') + '</p>' +
      track(o) + '<dl class="rows">' +
      row('ご注文番号', '<span class="num">' + esc(o.id) + '</span>') +
      row('ご注文日', A.fmtDate(o.ordered_at)) +
      row('金額', yen(o.price) + '<span style="font-weight:500;font-size:13px">（' + esc(CONFIG.TEXT.price_note) + '）</span>') +
      row('お支払い', o.pay === 'card' ? 'クレジットカード' : '銀行振込') +
      row('お届け先', esc(o.name) + ' 様<br>〒' + esc(o.zip) + '<br>' + esc(o.address));
    if (o.status === 'shipped') {
      h += row('発送日', A.fmtDate(o.shipped_at));
      if (o.tracking) h += row('お問い合わせ番号', '<span class="num">' + esc(o.tracking) + '</span>');
    }
    h += '</dl>';
    if (o.status === 'hold') {
      h += '<p class="small">お支払いの確認に、少しお時間がかかることがあります。このページは自動で更新されます。' +
        'まだお支払いがお済みでない場合は、下のボタンからお進みください。</p>' +
        '<div class="btns"><a class="btn btn--sm" href="' + esc(A.link('index.html')) + '">お支払いに進む</a></div>';
    }
    if (o.status === 'bank_wait') {
      var b = o.bank || {};
      h += '<div class="notice"><strong>' + A.fmtDate(o.expires_at) + ' まで</strong>に、お振込みをお願いします。<br>' +
        esc(b.bank) + ' ' + esc(b.branch) + '<br>' + esc(b.type) + ' <span class="num">' + esc(b.number) + '</span><br>' + esc(b.holder) + '</div>';
      if (!o.bank_reported) h += '<div class="btns"><a class="btn btn--sm" href="' + esc(A.link('index.html')) + '">お振込名義を知らせる</a></div>';
    }
    if (o.status === 'paid') h += '<p class="small">年内に順次発送します。発送しましたら、このページの表示が「発送しました」に変わります。</p>';
    return h + '</section>';
  }

  function draw(orders) {
    clearTimeout(timer);
    var justPaid = A.qs.get('paid');
    var head = '';
    if (justPaid && orders.some(function (o) { return o.id === justPaid && o.status === 'paid'; })) {
      head = '<div class="notice center"><strong>ご注文ありがとうございます。</strong><br>お支払いを確認しました。</div>';
    }
    if (!orders.length) {
      view.innerHTML = '<div class="card center"><p class="card__title">ご注文は、まだありません</p>' +
        '<div class="btns"><a class="btn btn--sm" href="' + esc(A.link('index.html')) + '">ご注文はこちら</a></div></div>';
      return;
    }
    view.innerHTML = head + orders.map(card).join('') +
      '<section class="card card--note center"><p class="card__title" style="margin-bottom:6px">もうひとつ、いかがですか？</p>' +
      '<p class="small center" style="margin:0">1回のご注文は1メニュー1個です。<br>追加のご注文は、こちらからどうぞ。</p>' +
      '<div class="btns" style="margin-top:16px"><a class="btn btn--sm" href="' + esc(A.link('index.html', { 'new': 1 })) + '">追加で注文する</a></div></section>';

    /* 決済直後は、反映が少し遅れることがあるので、しばらく自動で読み直す */
    var waiting = orders.some(function (o) { return o.status === 'hold'; });
    if (waiting && tries < 20) { tries++; timer = setTimeout(load, 6000); }
  }
})();
