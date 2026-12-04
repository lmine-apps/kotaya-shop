/* ============================================================
 *  こた家 ご注文アプリ｜設定
 *
 *  ★このファイルは公開されます。次のものは絶対に書きません。
 *      ・合言葉（GAS側のスクリプトプロパティに入れます）
 *      ・振込先の口座（GAS側が正。画面にはGASから届いたものを出します）
 *      ・お客様の情報
 *  ★価格・残り数・販売期間の判定は、すべてGAS側が正です。
 *    商品の中身は「管理アプリ」で変えます。ここには書きません。
 * ============================================================ */
const CONFIG = {

  /* GAS Web App のURL。空のあいだは、自動でデモモードになります。
   *   2026-11-30 デプロイ（v1.0.0）。コードを直したら「デプロイを管理 → 編集 → 新しいバージョン」。URLは変わりません。 */
  GAS_URL: 'https://script.google.com/macros/s/AKfycbycG97rPdxdZNiOFUNkjxXbmtUA8JYPZsRoyZWYfV8DO4ydyEri5jXmRsews2LIi2KT/exec',

  /* localStorage のキー（他のアプリと混ざらないように接頭辞をつける） */
  UID_KEY: 'kotaya_uid',

  /* 公式LINEからしか開けないようにする
   *   true … ?uid= が付いていないと「公式LINEからお開きください」だけ出ます。
   *   ※ ?mock=1 を付けると、uidが無くても全画面を確認できます（デモモード）。 */
  REQUIRE_UID: true,

  SHOP: {
    kicker: '自然栽培農家　こた家',
    name: 'こた家',
    logo: 'https://d7ix2l6j.autosns.app/s/こた家ロゴ_背景透過.png',
    copyright: 'こた家　© 2026'
  },

  /* 規約系ページ（プロラインに作成済みのもの） */
  LINKS: {
    tokusho: 'https://d7ix2l6j.autosns.app/cp/z0vK3buMaP',
    privacy: 'https://d7ix2l6j.autosns.app/cp/xxL0bYl1JS'
  },

  /* 画面の文言 */
  TEXT: {
    one_per_order: '1回のご注文は、1メニュー1個です。2つ以上ご希望の方は、お手数ですが、再度ご注文ください。',
    agree_lines: [
      '食品で数量限定のため、お客様のご都合による返品・交換・キャンセルは、ご注文後はお受けできません。',
      '商品に不備（破損・傷み・商品違いなど）があった場合は、商品到着後7日以内を目安に、公式LINEのトークまたはメールでご連絡ください。内容を確認のうえ、返金などで対応いたします。',
      'そのほかの内容は、ページ下部の「特定商取引法に基づく表記」をご確認ください。',
      '※上記は、法令に基づくお客様の権利を制限するものではありません。'
    ],
    price_note: '税込・送料込み',
    bank_fee_note: '振込手数料は、お客様のご負担です。'
  },

  /* 管理者のスマホ通知（Firebase のウェブアプリ設定）
   *   Firebaseの「プロジェクトの設定 → マイアプリ」に出る値を貼ります。
   *   ここに書くのは公開してよい値だけです（サービスアカウントの鍵はGAS側）。
   *   projectId が空のあいだは、管理アプリの通知の欄が「準備中」になります。 */
  PUSH: {
    apiKey: 'AIzaSyCgyP7h6Td0yVb6dE9J7_jgY0WhXP3wgSw',
    authDomain: 'kotaya-shop.firebaseapp.com',
    projectId: 'kotaya-shop',
    messagingSenderId: '388612827296',
    appId: '1:388612827296:web:54837ed48b2337ca2301c5',
    vapidKey: 'BKQy4mYt3Vmsus2XXBGrfpShFx6T6qry5ntOBgvVSQs2U-pzpmebEifzhKF8zUhOi3aReJplW8RlcxV9Ogjxc9M'      // Cloud Messaging → ウェブプッシュ証明書 の「鍵ペア」
  },

  /* 受付状況の自動再取得（ミリ秒） */
  POLL_INTERVAL: 20000,

  /* 通信のやり直し（GASの立ち上がりで失敗することがあるため） */
  RETRY_COUNT: 5,   // 混んでいるときの自動つなぎ直しの回数（間隔は1.2秒から倍々に、人ごとにばらす）
  RETRY_WAIT: 1200
};
