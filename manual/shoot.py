# -*- coding: utf-8 -*-
"""
マニュアルに載せる「実際の画面」を撮り直す。

  1. このフォルダの1つ上（kota-shop）を http://localhost:8765 で配信しておく
       python -m http.server 8765 --bind 127.0.0.1
  2. python shoot.py

・デモモード（?mock=1）で動かして撮るので、本番のデータには一切さわりません。
・出力は assets/shots/*.jpg（幅640）。画面を直したら、これを実行すればマニュアルの画像も追いつく。
・Playwright と、パソコンに入っている Chrome を使います。
"""
import os
from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "assets", "shots"))
BASE = os.environ.get("SHOOT_BASE", "http://localhost:8765/")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
OUT_W = 640

HIDE_DEMO = "#demo{display:none!important}"


def save(page, name, el=None, full=False, max_h=None):
    raw = os.path.join(OUT, name + ".png")
    if el:
        page.locator(el).first.screenshot(path=raw)
    else:
        page.screenshot(path=raw, full_page=full)
    im = Image.open(raw).convert("RGB")
    if im.width > OUT_W:
        im = im.resize((OUT_W, round(im.height * OUT_W / im.width)), Image.LANCZOS)
    if max_h and im.height > max_h:
        im = im.crop((0, 0, im.width, max_h))
    im.save(os.path.join(OUT, name + ".jpg"), quality=88, optimize=True)
    os.remove(raw)
    print("shot", name)


def fill_form(page, rice=False, pay="card"):
    f = page.locator("#form")
    if rice:
        f.locator("input[name=rice][value='玄米']").check(force=True)
    f.locator("#f-name").fill("見本 花子")
    f.locator("#f-kana").fill("みほん はなこ")
    f.locator("#f-email").fill("sample@example.com")
    f.locator("#f-tel").fill("09000000000")
    f.locator("#f-zip").fill("5300001")
    f.locator("#f-address").fill("大阪府大阪市北区見本町1-2-3")
    f.locator("input[name=pay][value=%s]" % pay).check(force=True)
    f.locator("input[name=agree]").check(force=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ja-JP")
        page = ctx.new_page()

        # ---------------- お客様の画面 ----------------
        page.goto(BASE + "index.html?mock=1")
        page.evaluate("localStorage.clear()")
        page.goto(BASE + "index.html?mock=1")
        page.add_style_tag(content=HIDE_DEMO)
        page.wait_for_selector(".pick")
        page.wait_for_timeout(600)
        save(page, "c-menu")

        page.locator(".pick[data-id=set]").click()
        page.wait_for_selector("#form")
        fill_form(page, rice=True)
        save(page, "c-form", el="#formbox .card", max_h=2000)

        page.locator("#form button[type=submit]").click()
        page.wait_for_selector("#go")
        page.evaluate("scrollTo(0,0)")
        save(page, "c-confirm")

        page.locator("#go").click()
        page.wait_for_selector("#pay")
        page.wait_for_timeout(500)
        page.add_style_tag(content=".demo-box{display:none!important}")
        page.evaluate("scrollTo(0,0)")
        save(page, "c-card")

        # 決済が済んだことにして、ご注文の確認へ
        page.evaluate("document.querySelector('#mockpaid').click()")
        page.wait_for_selector(".track")
        page.add_style_tag(content=HIDE_DEMO)
        page.wait_for_timeout(500)
        save(page, "c-orders", full=True)

        # 振込の画面（2つ目の注文）
        page.locator("#more").click()
        page.wait_for_selector(".pick")
        page.locator(".pick[data-id=mochi2]").click()
        page.wait_for_selector("#form")
        fill_form(page, pay="bank")
        page.locator("#form button[type=submit]").click()
        page.wait_for_selector("#go")
        page.locator("#go").click()
        page.wait_for_selector("#bksend")
        page.wait_for_timeout(400)
        page.evaluate("scrollTo(0,0)")
        save(page, "c-bank", full=True, max_h=2100)

        # ---------------- 管理アプリ ----------------
        page.goto(BASE + "admin.html?mock=1")
        page.add_style_tag(content=HIDE_DEMO + ".demo-box{display:none!important}")
        page.wait_for_selector("#lg-id")
        save(page, "a-login")

        page.locator("#lg-id").fill("kota")
        page.locator("#lg-pw").fill("demo1234")
        page.locator("#login button").click()
        page.wait_for_selector(".tiles")
        page.wait_for_timeout(500)
        save(page, "a-orders")

        # 銀行振込の注文カード（入金を確認したボタン）
        page.locator(".chip[data-f=bank_wait]").click()
        page.wait_for_timeout(300)
        save(page, "a-card-bank", el="#list .box")
        page.locator(".chip[data-f=paid]").click()
        page.wait_for_timeout(300)
        save(page, "a-card-paid", el="#list .box")

        page.locator("[data-act=ship]").first.click()
        page.wait_for_selector(".modal")
        page.locator("#trk").fill("1234-5678-9012")
        save(page, "a-ship-modal", el=".modal__box")
        page.locator(".modal [data-no]").click()

        page.locator(".tab[data-tab=products]").click()
        page.wait_for_selector("details.box")
        page.locator("details.box summary").first.click()
        page.wait_for_timeout(300)
        save(page, "a-product", el="details.box")

        page.locator(".tab[data-tab=settings]").click()
        page.wait_for_selector("#testmode")
        page.wait_for_timeout(600)
        save(page, "a-settings", full=True, max_h=2000)

        b.close()


if __name__ == "__main__":
    main()
