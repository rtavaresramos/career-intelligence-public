# T-063 · Matriz de aceite QA (reescrita após D-035)

- Cargo: `analista-qa` · Ficha: `T-063.md` · Estado: matriz executável para a revisão da entrega.
- Decisões aplicadas: **D-032/D-033/D-034 permanecem vigentes**; **D-035** adota o interim de Visão geral com aba em primeiro lugar e `#/visao-geral` com shell “Em preparação”. A alternativa “aba ausente com redirect” está **rejeitada** e não é mais cenário de aceite.
- Produto/Design fixaram: ordem `Visão geral → Candidaturas → Perfil`; Documentos e Fontes como accordions no Perfil; Análise como ação na candidatura, com `#/grader` preservado; `<nav>` com links reais e `aria-current="page"` (sem `tablist`/`aria-selected`); aviso de redirect com `role="status"`; foco pós-navegação em `<main>` nomeado.
- **Adendo T-067 (2026-11-29, `designer-produto`):** Rodrigo confirmou layout do Perfil: Documentos completo e Fontes completo (11 toggles) na **segunda coluna** (320px); “Adicionar conquista” no topo da seção. **A1 superada**, **A2 preservada**. Acrescenta §3.7; não reabre critérios de T-064, apenas atualiza posição/alinhamento DS.
- **Somente leitura do código nesta passagem.** Evidências abaixo são protocolo; nenhum teste executado e nenhum dado gravado.

## 1. Constantes de aceite

| Símbolo | Valor fixado |
|---|---|
| `ORDEM` | `["Visão geral", "Candidaturas", "Perfil"]`, exatamente nessa ordem no DOM e no aria snapshot. |
| `ROTA_VG` | `#/visao-geral`; aba sempre presente, inclusive quando bloqueada. |
| `SHELL_VG` | `<h1>Visão geral</h1>` + texto visível `Em preparação`; sem KPI, trend, percentual, contador ou qualquer dígito dentro de `#main-content`. |
| `DEST_DOC` | `#/perfil?secao=documentos` — painel/accordion “Documentos” aberto na segunda coluna, com foco no trigger e alvo visível no viewport. |
| `DEST_FONTES` | `#/perfil?secao=fontes` — accordion “Fontes de vagas” aberto na segunda coluna, com foco no trigger e alvo visível no viewport. |
| `DEST_BOARD` | `#/` explícito abre o Board (`#/`), com `unlocks.applications` normal. Sem hash abre `#/visao-geral`. |
| `TXT_DOC` | `Rota antiga redirecionada para Perfil · Documentos.` |
| `TXT_FONTES` | `Rota antiga redirecionada para Perfil · Fontes de vagas.` |
| `AVISO` | Sempre `role="status"`, não dispensível, anexado ao destino; foco vai para `<main>`, não para o aviso. |
| `HIST` | `history.replaceState` no redirecionamento; “Voltar” não reexecuta redirect nem repete aviso em loop. |
| `MAIN` | `<main id="main-content" tabIndex={-1}>` com nome acessível via `aria-labelledby`/`aria-label` igual ao título da página. |
| `ESC` | Fecha apenas overlays (modais, dropdown, painel de preferências) e devolve foco ao gatilho; não fecha accordion nem muda rota. |
| `NODE` | `/private/var/folders/0n/xbzc5dfn6m92r1hg7kh50nnh0000gn/T/opencode/node-clean/node` |

Evidência: `E1` aria snapshot; `E2` screenshot; `E3` `page.evaluate(...)` (DOM, `activeElement`, `scrollWidth`); `E4` stdout/stderr + exit code; `E5` artefato de Produto/Design/ficha. Ambiente: Demo ou repositório in-memory. Proibido escrever em `.local-data/` ou `.env`.

## 2. Fixtures sintéticas

| ID | Dados | Estado derivado |
|---|---|---|
| F0 | Demo: badge `Modo Demo`, seed `demo-job-01..05` (5 vagas), perfil vazio | Todos os unlocks `true`; default `#/visao-geral` |
| F1 | Personal limpo: perfil vazio, 0 fontes, 0 vagas | `percent=0`; `unlocks.applications=false`; default `#/perfil` |
| F2 | F1 + `targetRole="Staff Frontend Engineer"` | `percent=25`; Documentos segue bloqueado |
| F3 | F2 + `skills="React, TypeScript"` | `percent=50`; Documentos liberado; grader/fontes/candidaturas bloqueados |
| F4 | F3 + `doc-qa-01` (`CV QA 2026`) | `percent=65`; grader e fontes liberados; candidaturas/Visão geral bloqueados |
| F5 | F4 + conquista `ev-qa-01`, faixa salarial sintética, 1 fonte ativa, `Vaga QA capturada` | `percent=100`; default `#/visao-geral` |
| F6 | Hashes: sem hash, `#/`, `#/perfil`, `#/documentos`, `#/grader`, `#/fontes`, `#/visao-geral`, `#/vagas/inexistente` | Deep links |
| F7 | `390 × 844`, DPR 1, zoom 100% | Responsividade |

Motivos de bloqueio reaproveitados de `onboarding-journey.ts`: Documentos — “Informe uma posição desejada e ao menos um dado do perfil para liberar Documentos.”; grader — “Salve ao menos um documento para liberar Análise de currículo.”; fontes — “Salve ao menos um documento para liberar Fontes de vagas.”; candidaturas — “Ative ao menos uma fonte de vagas ou adicione uma vaga para liberar Candidaturas.” A Visão geral herda exatamente o último motivo, sem texto novo.

## 3. Matriz de cenários

### 3.1 Navegação e pontos de entrada (CA-1, CA-2)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| NAV-01 | Ordem — F0/F1 | Aria snapshot do `nav[aria-label="Navegação da plataforma"]`;percorrer `Tab` | Lista == `ORDEM`;Visão geral é o primeiro item mesmo bloqueado;Documentos, Fontes e Análise de currículo **não** aparecem na barra;não há `role="tablist"` nem `aria-selected` | E1 + E3 |
| NAV-02 | Análise como ação — F4 + `demo-job-01` | Abrir detalhe;Tab até a ação de análise;Enter;depois abrir `#/grader` diretamente | Ação na candidatura abre o fluxo e devolve foco ao gatilho ao fechar;`#/grader` continua resolvendo com o mesmo fluxo standalone;nenhum dos dois depende de tab removida | E1 + E3 |
| NAV-03 | Painel Documentos — F4 | Abrir `#/perfil`;Tab até “Documentos” na segunda coluna;Enter/Espaço | `aria-expanded` alterna;conteúdo de `aria-controls` existe;botões “Salvar novo documento” e “Usar como base” presentes;sem `id` duplicado;ações “Ver texto”/“Ver prévia A4” disponíveis para CV | E1 + E3 + E2 |
| NAV-04 | Accordion Fontes — F4 | Abrir `#/perfil`;Tab até “Fontes de vagas” na segunda coluna;Enter;contar switches | Mesmo contrato de accordion;**11 toggles** presentes com nome acessível “Ativar/Desativar fonte <nome>”;`aria-describedby` dos modos e CTA “Adicionar vaga de um anúncio” presentes;preferências graváveis | E1 + E3 |
| NAV-05 | Shell da Visão geral — F5 | Abrir `#/visao-geral`;ler todo o texto de `#main-content`;varrer DOM por números/KPI | `ROTA_VG` renderiza;`MAIN` nomeado “Visão geral”;texto `Em preparação` visível;`#main-content.textContent` não contém `/\d/`;sem card de indicador, tabela, barra de progresso ou trend;dados de D-032/D-033 não são antecipados | E1 + E3 + E2 |
| NAV-06 | Unlock da nova aba — F1 → F5 | Inspecionar aba em cada fixture;press Enter nela quando bloqueada;depois liberar fonte/vaga | Item Visão geral sempre primeiro;quando `unlocks.applications=false` é não navegável com `aria-disabled="true"`, `title`/descrição = motivo de candidaturas e nenhuma navegação ocorre;quando `true`, é `<a href="#/visao-geral">` com `aria-current` no destino — sem flag de unlock própria | E1 + E3 |

### 3.2 Deep links, aviso, foco e histórico (CA-3)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| DL-01 | `#/documentos` em F3 | Carregar hash direto;aguardar estabilizar;ler URL, aviso, foco e histórico | URL final `DEST_DOC`;painel Documentos aberto na segunda coluna;aviso exato `TXT_DOC` com `role="status"`;`aria-current="page"` no item Perfil;foco no trigger alvo (ou `MAIN` nomeado “Perfil” com scroll até trigger, conforme implementação, mas sem foco perdido);`replaceState` mantém `history.length`;Voltar não repete aviso | E1 + E3 + E2 |
| DL-02 | `#/fontes` em F4 | Carregar hash direto | URL final `DEST_FONTES`;accordion Fontes aberto na segunda coluna;aviso `TXT_FONTES` com `role="status"`;foco no trigger alvo/`MAIN` conforme regra;Voltar sem loop;11 toggles operáveis | E1 + E3 + E2 |
| DL-03 | `#/` explícito em F5 | Carregar hash direto | URL final `#/` (Board);sem aviso de redirect;foco em `MAIN` nomeado “Candidaturas”;`aria-current` em Candidaturas;Visão geral segue acessível como primeiro item | E1 + E3 |
| DL-04 | `#/` explícito em F1 | Carregar hash direto | URL final `#/perfil`;aviso de bloqueio com o motivo exato de candidaturas;sem aviso de redirect;foco em `MAIN` nomeado “Perfil” | E1 + E3 |
| DL-05 | Ausência de hash em F1 | Abrir URL base sem `#`;aguardar canonicalização | URL final `#/perfil`;sem aviso de redirecionamento (é onboarding inicial, não rota antiga);foco em `MAIN` nomeado “Perfil” | E1 + E3 |
| DL-06 | Ausência de hash em F5/F0 | Abrir URL base sem `#`;aguardar canonicalização | URL final `ROTA_VG`;sem aviso de redirecionamento;foco em `MAIN` nomeado “Visão geral” | E1 + E3 |
| DL-07 | Início limpo no Personal — F1 | Abrir app pela primeira vez;não tocar em nada | `ORDEM` com Visão geral e Candidaturas bloqueadas;Perfil ativo;nenhum KPI/número em `#main-content`;sem escrita em `.local-data` | E1 + E3 + E4 |
| DL-08 | `#/perfil` em F0/F1/F4 | Carregar hash direto | Perfil renderiza;accordions fechados por padrão (a menos que `?secao=` presente);`aria-current` em Perfil;sem aviso de rota antiga | E1 + E3 |
| DL-09 | `#/visao-geral` em F1 | Carregar hash direto | Rota bloqueada: aviso com motivo de candidaturas, fallback em `MAIN` nomeado “Perfil”, nenhum texto `Em preparação` exposto;foco no `MAIN` | E1 + E3 |
| DL-10 | `#/grader` em F4 | Carregar hash direto | Fluxo standalone abre;foco no `MAIN` nomeado;histórico de análises preservado;sem aviso de rota antiga (rota mantida) | E1 + E3 |
| DL-11 | `#/vagas/inexistente` em F0 | Carregar hash direto | `EmptyState` “Vaga não encontrada”;`MAIN` nomeado recebe foco;link “Voltar às candidaturas” leva a `ROTA_VG` | E1 + E3 |
| DL-12 | Parâmetro de seção inválido — `#/perfil?secao=xyz` | Carregar hash direto | Perfil renderiza com ambos os accordions fechados;nenhum aviso de redirect;foco em `MAIN` nomeado “Perfil” | E1 + E3 |

### 3.3 Unlocks e onboarding (CA-2, CA-3)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| OB-01 | Personal limpo — F1 | Inspecionar as três abas e os dois accordions | Visão geral/Candidaturas bloqueados;Documentos/Fontes/Análise não expostos ou bloqueados com motivo;Perfil disponível | E1 + E3 |
| OB-02 | Jornada parcial — F2 | Preencher só `targetRole`;recarregar | Nenhum unlock novo;Visão geral permanece bloqueada;banner/motivo coerente | E1 + E3 |
| OB-03 | Perfil pronto — F3 | Inserir skills;recarregar | Accordion Documentos disponível no Perfil;Fontes e Análise ainda bloqueadas;Visão geral/Candidaturas bloqueadas | E1 + E3 |
| OB-04 | Com documento — F4 | Salvar `doc-qa-01`;recarregar | Accordion Fontes desbloqueado;Análise disponível na candidatura e em `#/grader`;Visão geral ainda bloqueada até fonte/vaga/Demo | E1 + E3 |
| OB-05 | Jornada completa — F5 | Ativar fonte + adicionar vaga;recarregar | Visão geral e Candidaturas desbloqueadas juntas;default `ROTA_VG`;shell `Em preparação` sem número | E1 + E3 + E5 |
| OB-06 | Demo — F0 | Abrir Demo;percorrer abas/accordions | Todos os controles ativos;badge `Modo Demo`;nenhum cadeado;reset disponível | E1 + E2 |
| OB-07 | Bypass — F1 | Digitar `#/visao-geral`, `#/fontes`, `#/grader` | Nenhuma função bloqueada montada;avisos e `aria-disabled` prevalecem;sem gravação em `.local-data` | E1 + E3 |

### 3.4 Acessibilidade, foco e responsividade (CA-3, CA-5)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| A11Y-01 | Nomes — F0/F1 | Aria snapshot da nav e dos accordions | Cada `<a>` tem nome igual a `ORDEM`;bloqueados mantêm nome + motivo;ícone de cadeado `aria-hidden`;gatilhos de accordion nomeados “Documentos” e “Fontes de vagas” | E1 + E3 |
| A11Y-02 | `aria-current` — F0/F1/F3/F5 | Navegar por todas as rotas;contar `aria-current="page"` | Exatamente um por página;aponta para a rota efetiva após redirect;nunca em item bloqueado;ausente quando não há rota correspondente | E1 + E3 |
| A11Y-03 | Sem tablist — baseline | Buscar `role="tablist"`, `role="tab"`, `aria-selected` no DOM | Nenhum resultado;itens desbloqueados são `<a href>` reais;estado ativo é só `aria-current="page"` + `data-state`;navegação por `Tab`/`Enter`, não por setas | E1 + E3 |
| A11Y-04 | Foco em `MAIN` nomeado — F5, redirects, detalhe | Após cada mudança de rota/redirect e após reset, ler `activeElement` e `getByRole("main", { name })` | `activeElement.id === "main-content"`;nome do `main` é “Visão geral”, “Candidaturas”, “Perfil” ou o título da vaga;foco nunca fica em `document.body` nem no aviso `role="status"` | E1 + E3 |
| A11Y-05 | Teclado e `Esc` — F0 | `Tab`/`Enter` na nav;Enter/Espaço nos accordions;Esc em modal, dropdown, painel de preferências | Ativação sem mouse;`Esc` fecha somente overlays e devolve foco ao gatilho;accordion não fecha com Esc e rota não muda;ordem de foco igual à visual | E1 + E3 |
| A11Y-06 | Leitor de tela e cor — F1/F3/F5 | Aria snapshot + screenshot em alto contraste | Nav é landmark nomeado;bloqueio é textual (não só opacidade);estado ativo tem `aria-current` além da cor;avisos são `role="status"`;accordion expõe `aria-expanded`;score/banda da análise são texto | E1 + E2 |
| RESP-01 | Overflow em 390 × 844 — F0/F1/F4/F5,F7 | Em `#/visao-geral`, `#/perfil?secao=documentos`, `#/perfil?secao=fontes`, `#/vagas/demo-job-01`, medir larguras | `document.documentElement.scrollWidth <= window.innerWidth` **e** `document.body.scrollWidth <= window.innerWidth`;scroller interno só se tiver nome acessível, `tabindex="0"` e não gerar rolagem da página | E3 + E2 |
| RESP-02 | Legibilidade — F4/F5,F7 | Abrir ambos os accordions;percorrer cards;capturar | Nenhum texto com `scrollWidth > clientWidth + 1` em elementos visíveis;alvos interativos >= 24 × 24 px;sem sobreposição;ordem de foco segue coordenadas topo→baixo/esquerda→direita | E3 + E2 |

### 3.5 Integrações e gates (CA-5)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| INT-01 | Salvar/ativar documento — F4 | No accordion Documentos, salvar `CV QA 2026 v2` e clicar “Usar como base” | Lista atualizada;notícia “Versão definida como base.”;foco no badge `Versão base`;unlocks não regressem | E1 + E3 |
| INT-02 | Analisar na candidatura — F4 + `demo-job-01` | Abrir detalhe;Passo 1 escolher `doc-qa-01`;Passo 2 manter JD sintética;analisar;salvar | Resultado com nota/banda;botão “Salvar análise nesta vaga”;histórico mostra snapshot;também funciona via `#/grader` | E1 + E3 + E2 |
| INT-03 | Capturar fontes — F4 | No accordion Fontes, abrir “Adicionar vaga de um anúncio”;cadastrar `Vaga QA capturada` em `Para avaliar` | Modal fecha;foco volta ao gatilho;feedback “Vaga salva em Para avaliar.”;vaga no Board;preferências preservadas | E1 + E3 |
| INT-04 | Reset do Demo — F0 após alterar dados/rota | Mudar vaga/perfil;clicar “Resetar demo” | Seed de 5 vagas restaurado;perfil limpo;busca limpa;URL final `ROTA_VG`;banner com `Seed sintético restaurado em … ms (5 vagas).` | E1 + E3 + E2 |
| INT-05 | Reset sem trigger órfão — F0 | Repetir INT-04;inspecionar `activeElement` e referências de foco após a re-renderização | Foco está no botão “Resetar demo” se ele ainda estiver conectado;caso contrário em `MAIN` nomeado “Visão geral”;`activeElement !== document.body`;nenhum nó removido recebe foco;sem listener duplicado | E3 |
| INT-06 | Typecheck e testes | Rodar `"$NODE" node_modules/typescript/bin/tsc --noEmit` e `"$NODE" --test tests/*.test.mjs` | Exit code 0;inclui `onboarding-journey`, `documents-list-section` e `demo-release-gate` sem falha | E4 |
| INT-07 | Demo bundle | **Pré-requisito:** build demo com `"$NODE" node_modules/vite/bin/vite.js build --config vite.demo.config.mjs --configLoader native`. Depois rodar `"$NODE" scripts/check-demo-bundle.mjs` | Build exit 0;check imprime `PASS — scanned N files in dist-demo/ with 0 violations.`;sem pattern proibido no bundle;se `dist-demo/` faltar, falha é de pré-requisito, não de critério | E4 |
| INT-08 | Isolamento | Comparar `.local-data/` e `.env` antes/depois | Nenhum arquivo criado, alterado ou removido;somente memória do Demo usada | E4 + E3 |

### 3.6 Interim de Visão geral / T-061 (CA-4)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| NS-01 | Shell em T-061 não aceita — F5 | Confirmar T-061 em revisão;abrir `ROTA_VG`;varrer `#main-content` | Aba e rota existem por D-035;conteúdo é só `Em preparação`;nenhum número, KPI, trend, contador ou tabela;nenhuma métrica de D-032/D-033 é inferida;brief devolvido não é tratado como spec | E5 + E1 + E3 |
| NS-02 | Ausência de números em estados limpos — F1/F4 | Abrir `#/visao-geral` bloqueado e depois desbloqueado | Bloqueado: aviso de unlock e fallback, sem shell. Desbloqueado: shell `Em preparação`, sem `/\d/` em `#main-content` — inclusive sem “0” como dado | E1 + E3 |
| NS-03 | Evolução futura | Comparar com spec de T-061 quando for aceita | Só então `—` e `0` passam a ter regra definida;até lá nenhum dos dois é exibido como indicador | E5 |

### 3.7 Layout do Perfil T-067 (A1 superada, A2 preservada)

| ID | Cenário / dados | Passos | Resultado esperado | Evidência |
|---|---|---|---|---|
| PF-01 | Posição dos blocos — F4/F5 | Abrir `#/perfil` em desktop; inspecionar DOM/grid | Coluna principal: `ProfileSummaryCard`, `ProfileEvidenceSection`, `RoleSuggestionsPrototypeSlot`. Segunda coluna 320px: `ProfileCompletionCard`, painel Documentos completo, accordion Fontes completo. Zona de perigo “Excluir perfil e documentos” única, fora das colunas. Sem duplicação de Documentos/Fontes/conquista. | E1 + E2 + E3 |
| PF-02 | “Adicionar conquista” no topo — F1/F4 | Ver seção conquistas com 0 e >=1 conquistas | Botão “Adicionar conquista” visível antes da lista/EmptyState, alinhado ao header da seção; nome acessível completo; em 390 px quebra sem overflow. Ação do EmptyState não cria segundo botão persistente conflitante. | E1 + E2 + E3 |
| PF-03 | Deep links na segunda coluna — F3/F4 | Carregar `#/documentos` e `#/fontes` | Alvo abre na segunda coluna, scroll/viewport traz trigger ao alcance, foco no trigger; aviso `role="status"`; `?secao` não duplica conteúdo; URL canonizada em `#/perfil?...`. | E1 + E3 |
| PF-04 | Fontes completas — F4 | Abrir Fontes na segunda coluna | 11 toggles presentes e operáveis; badges de modo/ajuda visíveis; CTA “Adicionar vaga de um anúncio” presente; falha de gravação mostra “Tentar novamente” ao lado da linha com `role="alert"`/mensagem visível. | E1 + E3 |
| PF-05 | Documentos completos — F4 | Abrir Documentos na segunda coluna | “Salvar novo documento”, versões, “Versão base”/“Usar como base”, “Ver texto”, “Ver prévia A4” para CV, extração e link “Analisar sem salvar em uma vaga” → `#/grader` presentes; sem card duplicado na coluna principal. | E1 + E3 |
| PF-06 | Foco/ARIA — F4 | Tab por Perfil; abrir/fechar accordions; acionar deep link | Ordem de foco segue DOM: principal antes da segunda coluna, depois zona de perigo; triggers com `aria-expanded`/`aria-controls`; ícones decorativos `aria-hidden`; nome acessível = visível; erro/status não ficam escondidos em accordion fechado. | E1 + E3 |
| PF-07 | 390 × 844 sem overflow — F4/F5 | Medir em `#/perfil`, `#/perfil?secao=documentos`, `#/perfil?secao=fontes` com ambos abertos | `scrollWidth <= innerWidth` em document/body; sem scroll horizontal de página; triggers, badges, switches e botão “Adicionar conquista” com wrap; nenhum `Card` aninhado. | E2 + E3 |
| PF-08 | Não regressão — F0/F4 | Exercitar fluxos adjacentes | T-063: barra 3 itens, shell Visão geral sem números, aliases, foco em `MAIN`. T-066: ícone de lápis/edição preservado onde aplicável. T-062: paginação/preview CV preservada. D-032–D-035 preservados. | E1 + E3 + E4 |

## 4. Lacunas fechadas

- **GAP-01/02 — fechadas:** ordem, pontos de entrada e preservação de `#/grader` passaram a ser spec executável em NAV-01..06.
- **GAP-03 — fechada operacionalmente:** destinos, textos literais, `role="status"`, foco no `MAIN` e `replaceState` fixados em DL-01..04 e constantes de aceite.
- **GAP-04 — fechada:** shell “Em preparação” substituiu a aba ausente; sem hash, `#/` explícito e início limpo têm resultados esperados em DL-03..07.
- **GAP-05 — fechada:** links com `aria-current="page"`, sem `tablist`/`aria-selected`, em NAV-01 e A11Y-01..03.
- **GAP-06 — fechada:** `Esc` limitado a overlays, sem fechar accordion nem mudar rota, em A11Y-05.
- **GAP-07 — fechada:** overflow mensurável por `scrollWidth <= innerWidth` em document e body, com regra explícita para scroller interno, em RESP-01/02.
- **GAP-08 — fechada:** `build:demo` como pré-requisito declarado antes de `check:demo-bundle` em INT-07.
- Novos cenários: unlock da aba Visão geral (NAV-06, OB-05), foco em `MAIN` nomeado (A11Y-04) e reset sem trigger órfão (INT-05).

## 5. Riscos e resíduo de ambiguidade

- Os textos literais `TXT_DOC` e `TXT_FONTES` são a redação esperada proposta por QA para tornar o aviso verificável; Rodrigo/Design confirmaram `role="status"`, não o copy. `#/` explícito abre o Board sem aviso, conforme Produto, Design e `career-routes.ts`. Se Produto aprovar outra redação para os aliases, atualizar as constantes antes da revisão — QA não decide esse copy.
- `HIST=replaceState` foi fixado como critério para evitar loop de redirect. Se Produto optar por `pushState`, é necessária nova decisão: Voltar retornaria ao hash antigo e deveria exibir o aviso uma única vez.
- “Pós-onboarding” foi interpretado como `unlocks.applications=true`. Por isso F1/F2/F3/F4 iniciam em `#/perfil` e só F0/F5 passam a `#/visao-geral`. Se a intenção for tornar `ROTA_VG` o default mesmo no Personal limpo, é necessária decisão explícita, pois conflita com os unlocks de T-041.
- A aba bloqueada reaproveita `lockReasons.applications`. Caso Produto queira um texto específico para Visão geral bloqueada, a redação deve ser registrada; QA não a inventa.
- O shell sem números impede validar D-032/D-033 agora; essas decisões ficam como insumo da spec futura de T-061, não como critério desta entrega.

**Parecer preliminar:** sem os parâmetros acima, a matriz é executável. Os itens do §5 são resíduos de redação/decisão, não bloqueios para a revisão do código, desde que a entrega siga as constantes desta matriz.

## 6. Adendo T-067 (2026-11-29, `designer-produto`)

- **Mudança registrada:** layout do Perfil ajustado por decisão de Rodrigo. Documentos completo e Fontes completo (11 toggles) movidos para a segunda coluna (320px); “Adicionar conquista” no topo da seção de conquistas; alinhamento ao DS do site (A2) obrigatório.
- **Superação explícita:** A1 de T-063/T-064 foi superada no ponto de layout (antes: resumo na coluna da foto + accordions na coluna principal; agora: painéis completos na segunda coluna). A2 permanece.
- **Preservado:** D-032–D-035; barra `Visão geral → Candidaturas → Perfil`; shell “Em preparação” sem números; aliases `#/documentos`, `#/fontes`, `#/grader`, `#/`; unlocks/journey; deep links `?secao=`; 11 toggles de fontes; prévia A4; extração de texto; análise sem salvar em vaga; ícone de lápis T-066; paginação CV T-062; copy D-014 atual.
- **Risco a conferir na implementação:** ordem DOM/foco entre coluna principal e segunda coluna; `?secao=` deve rolar/focar alvo na segunda coluna em 390 px; evitar duplicação do botão “Adicionar conquista” no EmptyState; manter zona de perigo única.
