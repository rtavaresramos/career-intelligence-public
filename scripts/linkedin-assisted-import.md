# LinkedIn → captura assistida (mapeamento validado)

No app, o botão **Importar do LinkedIn** (em Para avaliar) abre estas instruções.
A execução permanece manual no terminal (Chrome headed, login humano, perfil local).

Validado em `2026-11-30` no Chrome real do usuário, já autenticado, em
`https://www.linkedin.com/jobs/search/?keywords=Vue%20Frontend&location=Berlin`.
Três vagas reais foram abertas pela UI, lidas e salvas em **Para avaliar** com
`assistedCapture: true`. Não houve chamada a API privada do LinkedIn nem burla
de anti-bot; todos os passos foram cliques e leitura de DOM da página visível.

## Por que não é um conector automático

- A navegação anônima ao `/jobs/` redirecionou para login e serviu um desafio
  `uc=scraping` (`li.protechts.net` + reCAPTCHA). A automação cega começa bloqueada.
- O catálogo do app classifica LinkedIn como **Importação assistida**.
- O README do projeto exige revisão de termos antes de habilitar uma fonte.
  Os termos do LinkedIn **foram revisados em 01/12/2026** (URL abaixo). A revisão
  não autoriza automação cega/scraping: o fluxo continua como captura assistida,
  de uso pessoal, em volume pequeno e sem agendamento. A rota automatizada
  disponível é a Techmap (agregador licenciado), que tem prioridade quando configurada.

## Seletor estável encontrado

Os cards não usam classes legíveis (são hashes CSS). O ponto estável é o botão
acessível de dispensa:

```text
button[aria-label^="Dismiss "]            # um por card
div[role="button"]:has(<botão acima>)    # container clicável do card
```

O texto do card traz cargo, empresa, local e posting. Ao clicar, a URL passa a
conter `currentJobId=<id>`, que é a chave canônica usada em
`https://www.linkedin.com/jobs/view/<id>/`.

Após o clique, o painel de detalhe expõe:

```text
Get job alerts for this search           # âncora do cabeçalho
<empresa>
<cargo>
<local> · <postagem> · ...
Apply | Easy Apply                       # fim do cabeçalho
[data-testid="expandable-text-box"]      # 1º = descrição da vaga; 2º = sobre a empresa
```

Cuidados: o primeiro bloco pode demorar a atualizar depois do clique; o script
espera ~1,2 s e valida se o cargo lido confere com o rótulo do card antes de
salvar. Se o layout mudar, o script pula o card em vez de gravar dado errado.

## Execução

O script `linkedin-assisted-import.mjs` usa Playwright em modo *headed* com um
perfil persistente. Na primeira execução, o usuário faz login na janela aberta e
pressiona Enter; as seguintes reaproveitam o perfil local. Nenhuma credencial é
gravada no repositório.

```sh
npm install --no-save playwright      # não altera package.json
node scripts/linkedin-assisted-import.mjs \
  --keywords "Vue Frontend" --location Berlin --max 5
```

Variáveis opcionais: `CI_LINKEDIN_PROFILE`, `CI_BFF_URL`. Use `--dry-run` para
listar o que seria salvo.

Limites: no máximo 10 vagas por execução, pausa entre cliques, deduplicação por
`sourceUrl` via `GET /api/applications`. Sem captcha, sem *stealth*, sem proxy,
sem agendamento. Termos revisados em 01/12/2026: https://www.linkedin.com/legal/user-agreement
(LinkedIn User Agreement, seção 8.2 "Don'ts", item 2, proíbe scraping/cópia dos
Serviços por software/scripts/robôs; item 13 proíbe bots/métodos automatizados
não autorizados). Classificação: **automatizada** via Techmap; captura assistida
permanece o fluxo padrão. Antes de transformar a captura assistida em rotina,
reavalie os termos e registre a nova URL/data.

## Revisão de termos das fontes (T-084)

Revisão realizada em **01/12/2026** (data de revisão registrada). Cada fonte
foi classificada como "automatizada" (rota licenciada: Techmap ou operação
verificada de API Anything) ou "somente captura assistida" (uso pessoal da
página visível, sem automação cega). Nenhuma rotina foi habilitada; termos
proíbem scraping/automação não autorizada em todas as fontes.

| Fonte | URL dos termos revisados | Data de revisão | Classificação |
| --- | --- | --- | --- |
| LinkedIn | https://www.linkedin.com/legal/user-agreement (seção 8.2 "Don'ts", itens 2 e 13) | 01/12/2026 | Automatizada (Techmap) — captura assistida disponível |
| Xing | https://www.xing.com/legal/api/pages/terms_and_conditions/xing.pdf (seção 4.2(a)) | 01/12/2026 | Automatizada (Techmap) |
| StepStone | https://www.stepstone.de/ueber-stepstone/general-terms-of-use-from-april-27th-2022/ (seção 4.3.4) | 01/12/2026 | Automatizada (Techmap) |
| Wellfound | https://wellfound.com/terms (seção III, "you will not … scraping") | 01/12/2026 | Automatizada (Techmap) |
| Indeed | https://www.indeed.com/legal (seção D, proibição de scraping/automação) | 01/12/2026 | Somente captura assistida |
| Glassdoor | https://www.glassdoor.com/about/terms.htm (item 16) | 01/12/2026 | Somente captura assistida |

Observações:
- Termos de todas as fontes proíbem scraping/automação não autorizada.
- Techmap (RapidAPI, agregador licenciado) cobre LinkedIn, Xing, StepStone e
  Wellfound e tem prioridade sobre API Anything quando configurado.
- Indeed e Glassdoor não têm Techmap e ainda precisam de fonte de dados própria;
  permanecem somente captura assistida.
- API Anything só pode ser usado para uma fonte quando existir operação
  verificada (nível 1) e `accessReference` HTTPS registrado (autorização).
- A captura assistida do LinkedIn permanece o fluxo padrão de uso pessoal,
  sem agendamento.
