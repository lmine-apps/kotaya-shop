"""
公開する前に1回実行します:  python bump_version.py

・index.html / admin.html の css・js の読み込みに ?v=版 を付け直す
  （ブラウザやホーム画面のアプリが、古いファイルを使い続けないように）
・<meta name="app-version"> と version.json を同じ版にそろえる
  （開いている画面が version.json を見て、新しい版があれば自分で読み直す）
"""
import datetime, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent
v = datetime.datetime.now().strftime("%Y%m%d%H%M")

for name in ("index.html", "admin.html"):
    p = root / name
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'((?:href|src)="(?:css/[\w-]+\.css|js/[\w-]+\.js))(?:\?v=[^"]*)?"', r'\1?v=' + v + '"', s)
    s = re.sub(r'<meta name="app-version" content="[^"]*">', '<meta name="app-version" content="' + v + '">', s)
    p.write_text(s, encoding="utf-8", newline="\n")

(root / "version.json").write_text(json.dumps({"v": v}) + "\n", encoding="utf-8", newline="\n")
print("version", v)
