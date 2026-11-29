"""Оновлює статичну частину pidgotovka-do-ugody.html з logic.json.

Що генерується (між маркерами в HTML):
  FAQ     - розмітка FAQPage (JSON-LD);
  STATIC  - короткі розділи по кожній угоді (H2 = назва угоди) і блок «Часті питання»;
  FOOT    - meta.reviewed і meta.disclaimer у футері.
Також перевіряє: усі id документів і застережень існують; немає довгого і середнього тире.

Запуск (Windows): py -3.14 tools\\gen_pidgotovka.py
"""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "pidgotovka-do-ugody.html"
LOGIC = ROOT / "logic.json"

# Запитання для FAQPage: id застережень з logic.json (текст береться без змін).
FAQ_WARNINGS = ["w_inh_term", "w_inh_missed", "w_spouse", "w_child_owner", "w_preempt", "w_deposit"]

e = lambda t: html.escape(str(t), quote=True)
ref = lambda ls: "; ".join(f"{l['act']}, {l['art']}" for l in ls or [])


def check(D):
    errs = []
    for d in D["deals"]:
        for s, ids in d["docs"].items():
            errs += [f"deal {d['id']}: немає документа {i}" for i in ids if i not in D["documents"]]
        errs += [f"deal {d['id']}: немає застереження {w}" for w in d["warnings"] if w not in D["warnings"]]
    for r in D["rules"]:
        for s, ids in (r.get("docs") or {}).items():
            errs += [f"rule {r.get('id')}: немає документа {i}" for i in ids if i not in D["documents"]]
        errs += [f"rule {r.get('id')}: немає застереження {w}" for w in r.get("warnings", []) if w not in D["warnings"]]
        errs += [f"rule {r.get('id')}: немає запитання {q}" for q in r["when"] if q not in D["questions"]]
    for k, x in list(D["documents"].items()) + list(D["warnings"].items()):
        errs += [f"{k}: немає акта {l['act']}" for l in x.get("legal", []) if l["act"] not in D["acts"]]
        errs += [f"{k}: немає установи {p}" for p in x.get("places", []) if p not in D["meta"]["places"]]
    errs += [f"FAQ: немає застереження {w}" for w in FAQ_WARNINGS if w not in D["warnings"]]
    return errs


def side_label(D, deal, s):
    if deal["id"] == "inheritance" and s in ("seller", "buyer"):
        s = "heir"
    return D["sides"][s]


def static_html(D):
    out = []
    for d in D["deals"]:
        out.append(f'<section class="dp-deal" id="ugoda-{e(d["id"])}">')
        out.append(f' <h2>{e(d["title"])}</h2>')
        out.append(f' <p>{e(d["short"])}</p>')
        out.append(' <h3>Базові документи</h3>\n <ul>')
        for s, ids in d["docs"].items():
            out.append(f'  <li><b>{e(side_label(D, d, s))}:</b> {e("; ".join(D["documents"][i]["title"] for i in ids))}</li>')
        out.append(' </ul>')
        out.append(' <details><summary>Застереження, що показуються завжди</summary><ul>')
        for w in d["warnings"]:
            x = D["warnings"][w]
            r = ref(x.get("legal"))
            out.append(f'  <li><b>{e(x["title"])}.</b> {e(x["text"])}' + (f' <span class="ref">{e(r)}</span>' if r else "") + '</li>')
        out.append(' </ul></details>')
        out.append(f' <h3>Оцінка</h3>\n <p>{e(d["appraisal"])}</p>')
        out.append(f' <h3>Податки коротко</h3>\n <p>{e(d["tax"])} <a href="{e(D["meta"]["calc_url"].lstrip("/"))}">Калькулятор податків</a></p>')
        out.append('</section>')
    out.append('<div class="faq" style="margin-top:28px">\n <h2>Часті питання</h2>')
    for w in FAQ_WARNINGS:
        x = D["warnings"][w]
        out.append(f' <details><summary>{e(x["title"])}</summary><p>{e(x["text"])}</p></details>')
    out.append('</div>')
    out.append(f'<p class="dp-foot">{e(D["meta"]["disclaimer"])}</p>')
    return "\n".join(out)


def faq_jsonld(D):
    data = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": D["warnings"][w]["title"],
         "acceptedAnswer": {"@type": "Answer", "text": D["warnings"][w]["text"]}} for w in FAQ_WARNINGS]}
    js = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">\n{js}\n</script>'


def foot_html(D):
    return f'  <p>{e(D["meta"]["reviewed"])}</p>\n  <p>{e(D["meta"]["disclaimer"])}</p>'


def put(page, name, body):
    pat = re.compile(rf"(<!-- {name}:BEGIN -->)(.*?)(<!-- {name}:END -->)", re.S)
    if not pat.search(page):
        sys.exit(f"Маркер {name} не знайдено в {PAGE.name}")
    return pat.sub(lambda m: m.group(1) + "\n" + body + "\n" + m.group(3), page)


def main():
    D = json.loads(LOGIC.read_text(encoding="utf-8"))
    errs = check(D)
    if errs:
        print("\n".join(errs)); sys.exit(1)
    page = PAGE.read_text(encoding="utf-8")
    page = put(page, "FAQ", faq_jsonld(D))
    page = put(page, "STATIC", static_html(D))
    page = put(page, "FOOT", foot_html(D))
    PAGE.write_text(page, encoding="utf-8", newline="\n")
    bad = []
    for f in [PAGE, LOGIC, ROOT / "pidgotovka.js"]:
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if re.search("[\\u2013\\u2014]", line):
                bad.append(f"{f.name}:{n}")
    if bad:
        print("Довге або середнє тире:", ", ".join(bad)); sys.exit(1)
    print(f"OK: {PAGE.name} оновлено, угод {len(D['deals'])}, FAQ {len(FAQ_WARNINGS)}")


if __name__ == "__main__":
    main()
