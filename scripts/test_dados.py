# -*- coding: utf-8 -*-
"""Regressao estrutural do IdentificaCRT (sem CDN bloqueante, versao unica).

Uso: python scripts/test_dados.py   (a logica fiscal e testada por test/classify.test.js)
"""
from __future__ import annotations

import json
import os
import re
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
falhas = []


def checar(cond, msg):
    if cond:
        print(f"  ok  {msg}")
    else:
        falhas.append(msg)
        print(f"  FALHA  {msg}")


def ler_rel(nome):
    with open(os.path.join(REPO, nome), encoding="utf-8") as fh:
        return fh.read()


def main() -> int:
    html = ler_rel("index.html")
    app = ler_rel(os.path.join("assets", "app.js"))
    css = ler_rel("styles.css")
    sw = ler_rel("sw.js")

    print("Sem dependencias externas bloqueantes")
    checar("fonts.googleapis.com" not in html and "fonts.gstatic.com" not in html, "sem Google Fonts")
    checar("cdnjs" not in html and "font-awesome" not in html, "sem Font Awesome/CDN (icones SVG inline)")
    checar("fa-solid" not in html and "fa-solid" not in app, "sem classes fa-*")
    checar(os.path.isfile(os.path.join(REPO, "assets", "fonts", "plus-jakarta-sans-var.woff2")), "fonte local existe")

    print("Bug tpRegimeIBSCBS / namespace")
    checar("String(o.tp).trim()" in app and "o.tp==null?'':" in app.replace(" ", "") or "o.tp==null?'':String(o.tp).trim()" in app,
           "conferir normaliza tp null->'' (regra gIBSSN CRT2)")
    checaprefix = "xmlns:" in app and "infNFe" in app
    checar(checaprefix, "fallback p/ namespace prefixado presente")

    print("Acessibilidade estrutural")
    checar('href="#conteudo"' in html and 'id="conteudo" tabindex="-1"' in html, "skip link -> main focavel")
    checar('id="t-resultados"' in html, "aria-labelledby de Resultados resolve")
    checar('id="tableCaption"' in html and "<caption" in html, "tabela com <caption>")
    checar('scope="col"' in html and 'scope="colgroup"' in html, "th com scope col/colgroup")
    checar('for="searchInput"' in html and 'for="regimeFilter"' in html, "busca/filtro com <label>")
    checar('id="toast" role="status"' in html, "unico anuncio: toast role=status")
    checar(html.count("<h1") == 1, "um unico <h1> (titulo de impressao e <p>)")
    checar("<h2" not in html.split('id="como-funciona"')[1].split("</summary>")[0], "sem heading dentro de <summary>")
    checar("prefers-reduced-motion" in css, "prefers-reduced-motion respeitado")
    checar('name="color-scheme" content="light"' in html, "color-scheme light declarado")
    checar('name="description"' in html, "meta description presente")

    print("Versao dos assets")
    def grupo(padrao, texto):
        m = re.search(padrao, texto)
        return m.group(1) if m else None

    versoes = {
        "meta": grupo(r'<meta name="asset-v" content="([\w.-]+)"', html),
        "css": grupo(r"styles\.css\?v=([\w.-]+)", html),
        "app": grupo(r"assets/app\.js\?v=([\w.-]+)", html),
        "sw": grupo(r'const VERSION = "([\w.-]+)"', sw),
    }
    valores = set(versoes.values())
    checar(all(valores) and len(valores) == 1 and None not in valores,
           f"versao unica nos assets ({versoes})")

    print("Manifest")
    manifest = json.loads(ler_rel("site.webmanifest"))
    checar(manifest.get("start_url") == "./" and manifest.get("scope") == "./",
           "start_url/scope relativos ao subcaminho")

    if falhas:
        print(f"\n{len(falhas)} falha(s).")
        return 1
    print("\nTudo certo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
