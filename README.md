# IdentificaCRT — Regime de Tributação via XML (NF-e / NFC-e)

Site estático (`index.html` + `styles.css` + `assets/app.js`) que identifica o **regime de tributação do emitente** a partir do `<CRT>` e do `<tpRegimeIBSCBS>` dos XMLs de NF-e (modelo 55) e NFC-e (modelo 65), conforme a **NT 2026.005 v1.00** (produção em 16/11/2026). Sem backend, sem instalação: tudo roda no navegador e nenhum XML sai da máquina.

## Como identifica

Lê `<emit><CRT>` + `<emit><tpRegimeIBSCBS>` e complementa com `<cAtivSN>` (item) e os grupos `gTribSN` / `gIBSSN` / `gCBSSN`.

| CRT | tpRegimeIBSCBS | Leitura |
| --- | --- | --- |
| 1 ou 2 | 1 | Simples que optou pelo regime regular do IBS/CBS (crédito integral) |
| 1 ou 2 | ausente | Simples sem regime regular informado — em XML anterior à NT o campo não existe |
| 3 | 2 ou 3 | Regime Normal com opção pendente pelo Simples; considerado regime regular |
| 3 | 4 | Opção pendente pelo Simples e optante do regime regular do IBS/CBS |
| 3 | ausente | Regime Normal (regime regular do IBS/CBS) |
| 4 | — | MEI: não informa o grupo IBSCBS |
| outro | qualquer | Inconsistente / CRT inválido |

Regime regular do IBS/CBS = **CRT 3 (qualquer tp válido ou ausente)** ou **CRT 1/2 com tp=1**. O PIS/COFINS **não** define o regime: `pPIS` 0,65% / 1,65% aparece apenas como indício de Lucro Presumido / Real quando o CRT é 3 sem `tp`. **Atualizado em 30/12/2026:** a cobrança de CBS/IBS começa só em **01/03/2027**; até **28/02/2027** valem os tributos atuais e a empresa do **Simples puro** (sem opção pelo regime regular do IBS/CBS) não tem destaque obrigatório de IBS/CBS, conforme a suspensão da Resolução CGSN nº 200/2026 (de 28/12/2026), que suspende, de 01/01 a 28/02/2027, os dispositivos de IBS/CBS das Resoluções CGSN nº 186, 190, 196 e 199/2026 (complemento de 30/12/2026); o DAS de janeiro e fevereiro de 2027 segue a tributação em vigor em 31/12/2026, sem parcela de IBS/CBS no Simples. Em 2027, as alíquotas são **CBS de 10,4% + IBS de 0,1%** (Resolução do Senado nº 61/2026). A coluna exibe o `pCBS` quando informado no XML, e a identificação continua a mesma.

## Conferência NT 2026.005

Por nota, o site aponta as rejeições 1275, 1276, 1277 e 1284, o MEI que informa IBSCBS, `gTribSN` indevido em quem optou pelo regime regular, `gIBSSN` indevido nos regimes que só levam `gCBSSN` e `cAtivSN` ausente quando a NT exige. XML anterior à NT recebe aviso neutro, não alerta.

## Recursos

- Upload em lote por arrastar/soltar, seleção de vários arquivos ou de uma pasta inteira (subpastas incluídas); ordem preservada; XML repetido (mesma chave de acesso) é ignorado com aviso
- Arquivo com mais de uma NF-e é dividido: uma linha por nota
- Cards por regime e total geral, com valor e quantidade
- Busca por empresa, arquivo, número da nota ou CNPJ (com ou sem pontuação), filtro por regime (inclui **Regime Regular do IBS/CBS (todos)** e **Com opção explícita pelo Regular (tp 1/4)**), paginação
- “Corrigir…” por linha para ajuste manual do regime
- CSV com os campos da NT (`regime_ibs_cbs`, `cAtivSN`, `vIBSSN`/`vCBSSN` item e total, conferência) e impressão/PDF

## Como usar

1. Abra `index.html` no navegador (no repositório publicado: https://silvioalbqrq.github.io/identificador-regime-crt/).
2. Arraste os XMLs para a área de upload.
3. Consulte, filtre, corrija se preciso, exporte o CSV ou imprima.

## Testes

```bash
node test/classify.test.js     # lógica fiscal (matriz CRT × tp + conferência NT, incl. tp null do parse)
python scripts/test_dados.py   # regressão estrutural (sem CDN, versão única, a11y)
# CI (.github/workflows/ci.yml): sintaxe JS + os dois comandos acima
```

A versão dos assets aparece em quatro pontos: `<meta name="asset-v">` no `index.html`, URLs `?v=` de `styles.css`/`assets/app.js` no HTML e `VERSION` no `sw.js`. Ícones são SVG inline (sem Font Awesome) e a fonte Plus Jakarta Sans é auto-hospedada em `assets/fonts/`.

## Arquivos

| Arquivo | Descrição |
| --- | --- |
| `index.html` | Marcação da página |
| `styles.css` | CSS customizado |
| `assets/app.js` | Lógica (parse dos XMLs, classificação, conferência NT, exportação) |
| `assets/fonts/` | Plus Jakarta Sans variável auto-hospedada |
| `sw.js` / `site.webmanifest` | Service worker (shell offline) e PWA |
| `logo.svg` / `favicon.svg` / `*.png` | Marca |
| `test/classify.test.js` | Testes da classificação e da conferência |
| `scripts/test_dados.py` | Regressão estrutural |
| `README.md` | Esta documentação |

## Privacidade

Todo o processamento é local (`FileReader` + `DOMParser` no navegador). Nenhum XML é enviado para servidores.
