# T-063 · Protótipo anotado — Design de Produto

- Cargo/identidade: `designer-produto` (Rodrigo Labs) · 2026-11-29.
- Natureza: protótipo **descritivo e anotado**. Nenhum arquivo de produto, ficha, board, atividade, decisão, `.local-data/` ou `.env` foi alterado; nenhum servidor foi iniciado ou parado.
- Base de leitura: `career-navigation.tsx`, `app.tsx`, `job-board.tsx`, `job-detail.tsx`, `curriculum-analysis.tsx`, `job-sources.tsx`, `profile-library.tsx`, `documents-list-section.tsx`, `profile-sources-card.tsx`, `standalone-grader-view.tsx`, `onboarding-journey.ts`, `status-meta.ts`, `styles.css`, controles do UI Lab (`segmented-control.tsx`, `accordion.tsx`, `component-usage.md`) e mapa T-022/D-014 (`linguagem-slice-1.md`).
- Observação: Vite ativo em `http://127.0.0.1:4190/demo.html`, modo **Demo com dados sintéticos**, em desktop e 390 × 844. Somente leitura/navegação por hash; nenhuma ação de gravação ou reset.
- Restrição respeitada: T-061 segue **em revisão**; `D-035` decidiu o interim da Visão geral como aba ativa com shell “Em preparação”. O protótipo não inventa métricas nem antecipa a spec não aceita. D-032/D-033/D-034 permanecem vigentes.
- **Adendo T-067 (2026-11-29, `designer-produto`):** Rodrigo confirmou nova disposição do Perfil. **A1 (T-063/T-064) fica superada** no ponto de layout: Fontes e Documentos vão como accordions/painéis completos para a **segunda coluna**; não fica resumo na coluna da foto. **A2 permanece** (alinhamento ao UI Lab/DS). D-032 a D-035, barra `Visão geral → Candidaturas → Perfil`, shell “Em preparação” sem números, aliases e copy D-014 atual permanecem preservados. Ver §7.

## 0. Recomendação em uma linha

Adotar `D-035`: manter a arquitetura sugerida por Rodrigo — **Visão geral → Candidaturas → Perfil** — já no interim, com Visão geral **ativa em primeiro lugar** e conteúdo somente “Em preparação” (sem KPIs, números, tendência ou eventos); `#/` explícito continua sendo o Board, a ausência de hash leva à Visão geral e `#/perfil` permanece no início limpo do Personal. Documentos e Fontes viram accordions no Perfil; Análise ganha botão no cartão aceito e conserva `#/grader`.

---

## 1. Ordem, estado e natureza dos controles

### 1.1 Estado por item da barra

| Item | Posição alvo | Estado no protótipo interim | Estado alvo (T-061 aceita) | Rota / regra |
|---|---|---|---|---|
| Visão geral | 1ª | **Ativa** em `#/visao-geral` e quando não há hash; só o shell “Em preparação” | **Ativa** na mesma rota, com indicadores derivados da spec aceita de T-061 | Sem valor, tendência, contador ou evento enquanto T-061 não for aceita; herda a disponibilidade de uso do app, sem bloquear as saídas. |
| Candidaturas | 2ª | **Ativa** em `#/` explícito, `#/index.html` e `#/vagas/:id`; **bloqueada** se `unlocks.applications = false` | Igual | `#/` não é mais o default pós-onboarding; Lock: “Ative ao menos uma fonte de vagas ou adicione uma vaga para liberar Candidaturas.” |
| Perfil | 3ª | **Ativa** em `#/perfil`, inclusive no início limpo do Personal; ausente se não houver `profileRepository` | Igual | Sempre desbloqueada; as seções internas têm próprios unlocks. |
| Documentos | — | **Ausente da barra**; painel/accordion completo na **segunda coluna** do Perfil (T-067) | Igual | `#/documentos` redireciona para `#/perfil?secao=documentos`. |
| Fontes | — | **Ausente da barra**; accordion completo na **segunda coluna** do Perfil (T-067, supera A1) | Igual | `#/fontes` redireciona para `#/perfil?secao=fontes`. |
| Análise de currículo | — | **Ausente da barra**; ação no cartão aceito + subfluxo em `#/grader` | Igual | `#/grader` continua resolvendo como fluxo avulso (sem aba marcada). |

`?secao=` é a notação proposta para o estado de abertura do accordion/painel; a sintaxe final cabe a Engenharia, desde que a rota canonizada seja `#/perfil` para fins de `aria-current`. Em T-067, `?secao=documentos|fontes` também deve rolar/focar o alvo na segunda coluna, sem duplicar conteúdo.

**Default e distinção de hash (D-034 + D-035):** após onboarding com `applicationsReady = true`, a rota padrão passa a ser `#/visao-geral`. Em Personal limpo, sem aplicações e sem fontes ativas, o default continua `#/perfil`. Ausência de hash (`hash === ''`) resolve como Visão geral; `#/` explicitamente digitado ou linkado continua resolvendo como Candidaturas/Board — não são sinônimos. O wordmark do cabeçalho segue o default corrente: `#/visao-geral` após o onboarding, `#/perfil` no início limpo.

### 1.2 Controles reaproveitados (nenhum controle novo)

- A barra continua sendo `<nav aria-label="Navegação da plataforma">` com **links reais** (`<a href>`), usando `segmentedControlListVariants` + `segmentedControlTriggerVariants` e `data-state="active|inactive"` + `aria-current="page"`. **Não** converter para `SegmentedControl`/`tablist`: o UI Lab recomenda links para mudança de rota; `SegmentedControl` fica reservado ao par “Quadro / Tabela” no board.
- Accordion: `Accordion` + `AccordionItem` + `AccordionTrigger` + `AccordionContent` do UI Lab, variante `card`, para Documentos e Fontes no Perfil.
- Ações: `Button` (`glass` para secundária, `glass-accent` para principal), `Badge`, `Banner`, `EmptyState`, `ProgressBar`, `Switch` — todos já presentes no app.
- Estado bloqueado da aba: manter ícone `Lock` **e** texto visível “Bloqueada”, além de `aria-disabled="true"`; hoje o motivo existe só em `title`, o que é insuficiente para teclado/leitor de tela.

### 1.3 Alternativas avaliadas

- **Sugestão de Rodrigo (Visão geral → Candidaturas → Perfil):** aceita integralmente; `D-035` a tornou também a opção do interim, com aba em primeiro lugar e shell “Em preparação”. Hipótese de frequência: Visão geral diária/semanal (D-033), Candidaturas diária, Perfil ocasional após onboarding. Sem telemetria, a hipótese precisa de validação (§5).
- **Aba ausente com redirect para `#/`:** registrada como alternativa **rejeitada** por `D-035`. Evitava um destino vazio, mas contrariava D-034 e escondia a superfície de maior frequência esperada.
- **Aba desabilitada com cadeado “Em preparação”:** igualmente rejeitada; D-035 pede aba navegável. Misturaria o lock de onboarding com a espera da spec.
- **Manter as cinco abas atuais:** rejeitada. Documentos, Fontes e Análise são funções de apoio e disputam espaço com o uso frequente; a ordem atual empurra Candidaturas para o fim.
- **Remover `#/grader`:** rejeitada. D-014 exige preservar o fluxo avulso com “Vaga para salvar a análise (opcional)”.

---

## 2. Pontos de entrada das funções deslocadas

> **T-067 atualiza §2.2–2.3:** Documentos e Fontes passam para a segunda coluna do grid do Perfil; os comportamentos de deep link, unlock, foco e conteúdo permanecem, mas a âncora visual e a ordem de foco mudam. Ver §7 para o layout canônico.

### 2.0 Visão geral — shell “Em preparação”

```
[Visão geral • atual] [Candidaturas] [Perfil]

<main id="main-content" aria-labelledby="overview-title">
  Visão geral                         [Em preparação]
  <p role="status">Visão geral está em preparação. Abra Candidaturas ou Perfil.</p>

  [Ver candidaturas] → #/        [Abrir Perfil] → #/perfil
</main>
```

- A aba é **ativa** (`data-state="active"` + `aria-current="page"`) e não exibe contador. O `Badge` “Em preparação” está no conteúdo, não na barra.
- O usuário lê exatamente: título “Visão geral”, estado “Em preparação” e o aviso acima. **Proibido**: valor, tendência, delta, contador de vagas/documentos, evento de período, gráfico, `0`, `—` ou skeleton numérico. Não há “estado parcial” deste shell.
- Saídas disponíveis: “Ver candidaturas” (`#/`) e “Abrir Perfil” (`#/perfil`), ambos como links com `buttonVariants` do UI Lab — mudança de rota continua sendo link, não `Button` com `onClick` de navegação. O wordmark leva ao default corrente; o skip link leva ao `<main>`.
- O aviso é `role="status"`, informativo e não dispensável; não é `Banner` de erro nem lock de onboarding. É anunciado ao entrar na rota.
- Quando T-061 for aceita, a mesma rota `#/visao-geral` troca apenas o conteúdo pelos indicadores aprovados: sem nova aba, sem redirect e sem mudança de foco na barra.

### 2.1 Análise de currículo — botão no cartão aceito

Observação atual: ao aceitar em “Para avaliar”, o cartão vai para “Em preparo” e fica sem ação própria; o detalhe já monta o `CurriculumAnalysis` inteiro, sempre expandido.

```
Quadro · coluna Em preparo (cartão aceito)

┌────────────────────────────────────┐
│ Senior Full-Stack Engineer · Platform│
│ Veloce Health · 20 nov              │
│ [Opções da tarefa ▾]                │
├────────────────────────────────────┤
│ [Analisar currículo]                 │ ← linha de ação FORA do KanbanCard
└────────────────────────────────────┘
```

- O botão usa o mesmo padrão visual já existente na linha “Aceitar / Rejeitar” de `TriageKanbanCard`: `Button size="sm" variant="glass"` com `aria-label="Analisar currículo de <vaga> em <empresa>"`. Em 390 px o texto pode encurtar para “Analisar”, mas o nome acessível continua completo.
- Ação: abre `#/vagas/:id` **com a seção de análise já aberta**, não apenas o topo do detalhe. O feedback pós-aceite passa a dizer: “Vaga aceita e movida para Em preparo. Use Analisar currículo no cartão para comparar documentos com a descrição.”
- No detalhe, o Card “Análise de currículo” fica recolhido por padrão, com descrição e CTA:

```
[Card] Análise de currículo
  Compare seu currículo, sua carta de apresentação ou os dois com a descrição da vaga.
  [Analisar currículo]        ← [Ver análise] quando houver histórico
  Última análise: Bom · Versão dos critérios v1   (se houver)
```

- Ao expandir, mantêm-se os dois passos atuais (“Documentos” → “Descrição da vaga”), resultado, histórico e mensagens de erro; se houver erro ou resultado novo, o Card expande automaticamente e o foco vai para o título do passo/resultado.
- Disponibilidade: exibir o botão apenas quando `unlocks.grader = true`. Se bloqueado, o Card mostra “Bloqueada. Salve ao menos um documento para liberar Análise de currículo.” com CTA “Ir para Documentos” (abre o accordion no Perfil). **Não** usar o botão como atalho para burlar o unlock.
- Fluxo avulso preservado: link discreto no rodapé do accordion Documentos — “Analisar sem salvar em uma vaga” → `#/grader`. Lá continua o seletor “Vaga para salvar a análise (opcional)”.

### 2.2 Fontes — accordion completo na segunda coluna (T-067)

```
Segunda coluna (320px em lg)
[Monte seu perfil / ProfileCompletionCard]
[Documentos ...]
▸ Fontes de vagas                 4/11 ativas   ← trigger = Button nativo do Accordion
```

- O trigger substitui o `ProfileSourcesCard` atual e conserva o resumo “X/11 ativas” em `Badge`; quando bloqueado, mostra `Badge` com ícone de cadeado **e** texto “Bloqueada”.
- Aberto, o conteúdo é o `JobSources` atual: cabeçalho “Fontes de vagas”, apoio “Escolha suas fontes preferidas. Para salvar uma vaga, cole o link e a descrição.”, CTA “Adicionar vaga de um anúncio” e a lista de `Switch` com `Badge` de modo (“Integração oficial”, “Agregador ou alerta autorizado”, “Adição manual”) e a ajuda correspondente. **Todos os 11 toggles permanecem**.
- Nome acessível de cada `Switch`: “Ativar fonte <nome>” quando desligado e “Desativar fonte <nome>” quando ligado; o rótulo visível permanece o nome da fonte. Falha de gravação mantém a mensagem ao lado da linha, com “Tentar novamente”.
- Bloqueado: o accordion **pode** ser aberto para explicar o motivo — “Salve ao menos um documento para liberar Fontes de vagas.” — com CTA “Ir para Documentos” (foco/scroll para o painel Documentos na mesma coluna). Esconder os switches, não o motivo. O `Banner` global de deep link bloqueado continua aparecendo apenas quando há tentativa direta de rota.
- `#/fontes`: redireciona para `#/perfil?secao=fontes`, expande o accordion, leva a segunda coluna ao viewport se necessário, move o foco para o trigger e anuncia via `role="status"`: “Fontes de vagas agora fica em Perfil.”

### 2.3 Documentos — painel completo na segunda coluna (T-067)

```
Segunda coluna (320px em lg)
[Monte seu perfil / ProfileCompletionCard]
▾ Documentos                       3 salvos · 1 base
  Escolha as versões de currículo e carta de apresentação que deseja usar como base.
  [Salvar novo documento]
  [Currículo · v2] [Carta de apresentação · v1]
    [Versão base] [Ver texto] [Ver prévia A4]
    [Usar como base]
[Fontes de vagas ...]
```

- Uma única instância de `ProfileLibrary`/`DocumentsListSection` renderiza Perfil + Documentos; a ação de criar versão existe **apenas dentro** do painel Documentos. Não há card/atalho duplicado na coluna principal. O resumo do Perfil pode trazer apenas link/âncora “Ver documentos” que expande e foca o trigger na segunda coluna.
- “Excluir perfil e documentos” permanece **uma única vez**, na zona de perigo do Perfil; a confirmação continua explicando que também apaga exemplos, preferências e análises. A limpeza pendente usa o texto aprovado “Concluir exclusão” no mesmo lugar.
- Rascunho sem evidência: usar exatamente “Adicione um exemplo de trabalho no Perfil para usar esta versão como base.” (texto de D-014), com “Perfil” como link âncora para o card de conquistas — não duplicar o botão “Adicionar conquista” dentro do card do documento.
- `#/documentos`: redireciona para `#/perfil?secao=documentos`, expande o painel, leva a segunda coluna ao viewport se necessário, foca o trigger e anuncia “Documentos agora fica em Perfil.”
- Bloqueado: painel/accordion expansível com “Informe uma posição desejada e ao menos um dado do perfil para liberar Documentos.” e CTA “Criar perfil”/“Editar perfil”.

### 2.4 Deep links e funções que não podem desaparecer

| Deep link | Comportamento proposto | Estado da barra |
|---|---|---|
| sem hash | resolve como `#/visao-geral`: shell “Em preparação” (default pós-onboarding) | Visão geral ativa |
| `#/visao-geral` | shell “Em preparação”; **sem redirect** para `#/` | Visão geral ativa |
| `#/` | explícito: continua o board | Candidaturas ativa |
| `#/vagas/:id` | continua o detalhe, com análise recolhida | Candidaturas ativa |
| `#/documentos` | redirect para `#/perfil?secao=documentos` + aviso | Perfil ativa |
| `#/fontes` | redirect para `#/perfil?secao=fontes` + aviso | Perfil ativa |
| `#/perfil` | continua o Perfil; default do início limpo do Personal | Perfil ativa |
| `#/grader` | continua o fluxo avulso; **nenhuma** aba com `aria-current`, breadcrumb “Perfil › Análise de currículo” | nenhuma |
| `#/index.html` | alias de `#/` | Candidaturas ativa |

O aviso `role="status"` da Visão geral é “Visão geral está em preparação. Abra Candidaturas ou Perfil.”; os avisos de redirect de Documentos/Fontes seguem informativos e não são erros. O aviso de rota bloqueada é `Banner variant="warning"` não dispensável, com o mesmo texto do lock, e o foco vai para `<main>`.

---

## 3. Estados e rótulos (alinhados a T-022/D-014)

| Superfície | Vazio | Parcial | Bloqueado |
|---|---|---|---|
| Visão geral (interim) | Shell “Em preparação” + aviso + duas saídas; nenhum número, tendência ou evento | Não se aplica: não há indicadores parciais antes da spec aceita | Não bloqueada; `#/` e `#/perfil` continuam disponíveis |
| Candidaturas | “Nenhuma vaga salva” + “Informe a empresa, o cargo e a descrição da vaga para começar.” + CTA “Adicionar vaga”. Busca sem resultado: “Nenhuma vaga encontrada” + “Tente outro termo ou limpe a busca.” + “Limpar busca”. | Contagem em `Badge` com `showZero`; etapas nomeadas “Para avaliar”, “Em preparo”, “Aguardando confirmação”, “Candidatura enviada”, “Entrevista”, “Oferta”, “Encerrada”, “Rejeitada”. | Aba “Bloqueada” + ícone de cadeado + motivo; deep link gera `Banner` com o mesmo motivo. |
| Perfil | “Criar perfil”; conquistas “Nenhuma conquista salva” + “Adicionar conquista”; “Monte seu perfil” com `ProgressBar` e porcentagem em texto. | Resumo mostra só os campos preenchidos; “Monte seu perfil” lista o que falta. Nunca dizer “completo” antes dos critérios. | Seções Documentos/Fontes/Análise explicam o próprio unlock; a aba Perfil permanece utilizável. |
| Documentos | “Nenhum documento salvo” + “Salve um currículo ou uma carta de apresentação para reutilizar em outras análises.” + “Salvar novo documento”. | “Versão base” em `Badge`; rascunho com o texto aprovado de “exemplo de trabalho”. | Motivo do unlock + CTA para Perfil; ações de ativar/ver texto ficam ocultas. |
| Fontes | `Badge` “0/11 ativas” + “Ativar fontes”. | `Badge` “X/11 ativas” + “Gerenciar fontes”. | “Bloqueada” em texto + cadeado + motivo + “Ir para Documentos”. |
| Análise | Nenhum documento selecionado: CTA “Analisar” permanece acionável e abre alerta “Escolha uma versão salva ou cole o texto do currículo ou da carta.” | “Análise parcial · Sem nota final” + “Não encontramos na descrição requisitos que a ferramenta reconhece. Os dados que você informou continuam aqui.”; para PDF sem texto, mensagem de recuperação com “Colar texto”. | “Bloqueada. Salve ao menos um documento…” + “Ir para Documentos”. Nenhuma nota é inventada. |
| Resultado com nota | — | “Critérios da análise” + “A nota compara estes documentos com os requisitos reconhecidos nesta vaga.” Régua orientativa. | Falha ao salvar: “Não foi possível salvar a análise. O resultado continua nesta tela. Tente salvar novamente.” |

### Contraste e informação não-colorida

- Estado ativo da aba: `data-state="active"` + `aria-current="page"` + fundo/borda/texto do tema; **acrescentar** um indicador geométrico (traço inferior de 2 px) para não depender só de cor.
- Shell “Em preparação”: `Badge` sempre com texto; nenhum placeholder numérico e nenhuma cor isolada para comunicar ausência de dados.
- Etapas: `Badge` sempre com texto; `statusDot` do `STATUS_META` é apenas reforço. “Versão base” usa `Badge` com texto e ícone `Check`, não apenas cor.
- Bloqueio: cadeado + palavra “Bloqueada” + motivo em texto; nunca só `opacity` ou `title`.
- Análise: banda “Pronto/Bom/Revisão necessária/Desalinhado” em texto; parcial sem nota não recebe número nem barra.
- Verificar contraste AA nos pares `muted-foreground` sobre `surface-subtle`/`glass`, nos temas claro, escuro e `forced-colors`; se qualquer texto de apoio ficar abaixo do mínimo, subir para `foreground`. Validação pendente com token real (não medida nesta inspeção).

---

## 4. Foco, teclado, leitor de tela e 390 × 844

### 4.1 Ordem de foco

1. Skip link “Pular para o conteúdo principal”.
2. Wordmark “Career Intelligence” → rota padrão.
3. “Adicionar vaga” (se `unlocks.applications`).
4. “Resetar demo” (somente Demo).
5. Abas na ordem fixa: **Visão geral → Candidaturas → Perfil**; Visão geral é sempre a primeira e está ativa em `#/visao-geral`. Itens bloqueados (quando houver) são focáveis com `aria-disabled`.
6. Banners de aviso/erro e seus botões dispensáveis/retry.
7. `<main id="main-content" tabindex="-1">` recebe foco programático após troca de rota e passa a ter `aria-labelledby` apontando para o título da página (hoje `<main>` do Perfil não tem nome acessível — lacuna a corrigir).
8. Na Visão geral: título “Visão geral” (nome do `<main>`) → link “Ver candidaturas” → link “Abrir Perfil”. Nenhum controle de KPI, filtro ou contador entra na ordem de foco.
9. Dentro do Perfil (T-067): título → ação “Criar/Editar perfil” → coluna principal (`ProfileSummaryCard` → `ProfileEvidenceSection`, com “Adicionar conquista” no topo da seção → `RoleSuggestionsPrototypeSlot`) → segunda coluna (`ProfileCompletionCard` → trigger/painel Documentos → trigger/accordion Fontes) → link “Analisar sem salvar em uma vaga” (rodapé do Documentos) → “Excluir perfil e documentos”. O foco do deep link `?secao=` vai para o trigger alvo na segunda coluna.
10. No detalhe: breadcrumb → “Editar vaga” → “Mais ações da vaga” → “Abrir anúncio da vaga” → Card de descrição → preferências → histórico → Card de análise (CTA) → preparação.

### 4.2 Teclado

| Controle | `Tab` | `Enter` / `Espaço` | `Esc` |
|---|---|---|---|
| Aba (link) | alcança em ordem | ativa a rota | sem ação |
| Aba bloqueada | alcança; anuncia “Bloqueada, <motivo>” | mostra o `Banner` com o motivo; não navega | sem ação |
| Links do shell “Em preparação” | alcança “Ver candidaturas” e “Abrir Perfil” | navega para `#/` ou `#/perfil` | sem ação; o shell não é dismissível |
| Trigger de accordion | alcança | alterna abertura; `aria-expanded`/`aria-controls` atualizados | não fecha (evita perder contexto) |
| Botão dentro do accordion | alcança | executa a ação | fecha eventual `Modal` aberto e devolve o foco ao botão de origem |
| `Modal` (documento, exclusão, nova vaga) | foco preso no diálogo | confirma apenas no botão focado | cancela e devolve foco ao trigger |
| “Mais ações da vaga” | alcança | abre menu | fecha e devolve foco ao trigger |
| Formulário de análise | percorre campos na ordem | `Enter` em textarea insere linha; envio pelo botão | sem cancelamento implícito; erros recebem foco |

Ao abrir análise pelo cartão aceito: foco primeiro em `<main>`, depois no título “Análise de currículo” (`tabindex="-1"`) com `role="status"` dizendo “Análise de currículo aberta para <vaga>.” Evitar duplo anúncio com o foco automático do `CurriculumAnalysis` no passo/resultado.

### 4.3 Leitor de tela

- Modelo confirmado: `<nav>` com links reais, **não** `tablist`. Em `#/visao-geral` a navegação anuncia “Navegação da plataforma, link, Visão geral, item atual”; itens inativos não recebem `aria-current`.
- No shell, leitor de tela lê título “Visão geral” → “Em preparação” → aviso `role="status"` → links de saída; nenhum número é anunciado.
- Accordion: trigger nomeado “Documentos”/“Fontes de vagas”; conteúdo como `region` com mesmo nome; mudança de estado anunciada pelo Radix.
- Redirects e salvamentos usam `role="status"`; erros de formulário e falha ao salvar preferência de fonte usam `role="alert"`.
- O texto de lock é lido por `aria-describedby` e também visível; `title` sozinho não é aceito.
- `#/grader` sem aba ativa: o breadcrumb fornece a orientação; nenhum `aria-current="page"` é atribuído incorretamente a Perfil.

### 4.4 Comportamento em 390 × 844

- Medição feita no Demo atual: largura do documento `scrollWidth = clientWidth = 390`; a barra de 5 itens quebra em 2 linhas (74 px de altura) sem overflow horizontal. Com 3 itens (Visão geral, Candidaturas, Perfil — interim e alvo) a barra cabe em 1 linha.
- No shell, título + `Badge` + aviso + dois links empilham em coluna única; nenhum contador força largura extra.
- `segmentedControlListVariants` já usa `max-w-full flex-wrap`; manter. Nunca aplicar `whitespace-nowrap` na barra.
- Grid do Perfil: `lg:grid-cols-[minmax(0,1fr)_320px]`; em <`lg`/390 × 844 as colunas empilham em ordem DOM (principal depois segunda coluna, ou conforme DOM final) sem overflow horizontal de página. Os dois accordions/painéis da segunda coluna devem caber em 390 px, com triggers, badges e switches quebrando linha.
- Textos longos de cargo/empresa usam `min-w-0` + `[overflow-wrap:anywhere]`; `KanbanBoard` mantém rolagem horizontal **interna** (`overflow-x-auto` + `ScrollProgress`), aceitável.
- Linha de ação do cartão aceito: dois controles no máximo, `flex-wrap`, rótulo curto em telas estreitas e nome acessível completo.
- “Adicionar conquista” no topo: `Button` visível antes da lista/EmptyState; em 390 px pode quebrar abaixo do título, mantendo nome acessível completo.
- Accordions: `Switch` com rótulo à esquerda e controle à direita, `aria-describedby` com a ajuda do modo; `Badge` de contagem quebra para linha seguinte se necessário.
- `body` tem `min-width: 320px`; em 320 px a barra pode quebrar em 2 linhas — ainda sem overflow de página.

---

## 5. Riscos visuais, validações e divergências

1. **Risco residual do shell vazio (D-035).** Rodrigo decidiu adotar a opção de Produto: aba em primeiro lugar, `#/visao-geral` com shell “Em preparação”, sem KPIs/números, default pós-onboarding mantido nela; a alternativa aba ausente + redirect foi **rejeitada**. D-032/D-033/D-034 seguem vigentes. Risco residual: uma tela sem dados pode parecer erro ou destino morto. Mitigação: título explícito, `Badge` “Em preparação”, aviso `role="status"` com duas saídas e nenhum placeholder numérico. Validar com participantes se entendem o estado como intencional e encontram Candidaturas/Perfil sem ajuda.
2. **Perfil vira ponto de convergência.** Dois accordions mais o link de análise avulsa aumentam a densidade. Hipótese a testar com 5 participantes: “Onde você configuraria as fontes?” e “Onde salva uma nova versão do currículo?”. Sucesso: localizam na primeira tentativa, sem ajuda.
3. **Trigger de accordion confundido com ação.** O resumo “4/11 ativas” dentro do trigger pode parecer botão de ativar. Mitigação: CTA “Ativar fontes”/“Gerenciar fontes” continua explícito dentro do conteúdo; trigger só expande.
4. **Ação dentro do card.** O botão “Analisar currículo” deve ficar na linha externa ao `KanbanCard` clicável, como já faz `TriageKanbanCard`; se for colocado dentro do cartão, `Enter` pode disparar navegação dupla.
5. **Erro escondido no Card recolhido.** Regra adotada: qualquer erro, resultado novo ou histórico recém-carregado expande o Card e move o foco. Sem isso, `role="alert"` pode ficar em região colapsada.
6. **Unlock da análise no detalhe.** Hoje `app.tsx` monta `CurriculumAnalysis` no detalhe sempre que existe `evaluationRepository`, enquanto `#/grader` respeita `unlocks.grader`. O novo botão deve respeitar o unlock; Engenharia e QA precisam confirmar que não há bypass no modo Personal.
7. **Rótulos divergentes do mapa aprovado.** `documents-list-section.tsx` diz “Adicione uma conquista ou entrega no Perfil…” e `profile-library.tsx` usa “Conquistas e entregas” onde D-014 prevê “exemplo de trabalho”/“Exemplos de trabalho”. A proposta usa o texto aprovado; a mudança literal precisa de aceite do PO por ser texto já ratificado.
8. **`main` sem nome acessível.** O `<main>` do Perfil/Biblioteca não tem `aria-labelledby`; o foco pós-navegação cai em região anônima. Corrigir junto com o redirect dos accordions.
9. **Descoberta da análise avulsa.** Sem aba, o fluxo `#/grader` depende do link no accordion Documentos. D-014 já previa medir a descoberta do caso só de carta; retestar após a mudança de local.
10. **Estado do Demo após reset.** `Resetar demo` deve fechar accordions, manter/retornar ao shell “Em preparação” quando não houver hash, limpar mensagens de redirect e restaurar o foco para um controle existente, sem apontar para um trigger removido.
11. **Lock com `aria-disabled` em link.** Trocar `<span role="link">` por link focável com clique impedido muda o comportamento do leitor de tela; validar com VoiceOver/Safari e NVDA/Chrome antes do aceite.

Divergência em relação à sugestão de Rodrigo: **nenhuma na arquitetura final nem no interim** — D-035 confirmou a ordem Visão geral → Candidaturas → Perfil e o shell em primeiro lugar. Minha alternativa anterior (aba ausente + redirect) foi rejeitada e permanece registrada como alternativa. Mantém-se apenas a ressalva de que `#/grader` continua como subfluxo, em vez de converter a análise somente em botão.

---

## 6. Handoff e verificação

- Engenharia: implementar a barra de 3 itens com Visão geral em primeiro lugar e shell “Em preparação”; default pós-onboarding `#/visao-geral`, `#/` explícito como Board, `#/perfil` no início limpo do Personal e ausência de hash resolvendo como Visão geral. Preservar unlocks, demais deep links, foco, histórico e a distinção Estoque/Evento quando T-061 for aceita. Nenhuma funcionalidade atual removida sem o registro deste documento.
- QA: cobrir vazio/parcial/bloqueado de cada superfície da §3, incluir o shell sem números, a regra “sem hash × `#/` explícito × início limpo do Personal”, os deep links da §2.4, teclado da §4.2, 390 × 844 e reset do Demo. Conferir `<nav>` com links (não `tablist`), `aria-current` e a ausência de `aria-current` em `#/grader`.
- PO: registrar o parecer sobre `D-035` e o risco residual do item 1 de §5; aceitar os rótulos da §3, em especial a troca “conquista ou entrega” → “exemplo de trabalho” na ajuda do rascunho.
- Evidência desta entrega: inspeção estática dos arquivos listados no cabeçalho + observação em Demo sintético; nenhuma medição de contraste com tokens reais, nenhum teste com participantes e nenhuma escrita fora deste artefato.

---

## 7. Adendo T-067 — Layout do Perfil (2026-11-29, `designer-produto`)

Decisão de Rodrigo: Documentos e Fontes (accordion inteiro, 11 toggles) na segunda coluna; “Adicionar conquista” no topo. **A1 superada**; **A2 preservada**. D-032–D-035, barra, shell sem números, aliases e copy D-014 atual preservados.

### 7.1 Grid canônico

```
<main aria-labelledby="profile-title">  (lg:grid-cols-[minmax(0,1fr)_320px], gap-6)
  [col principal, min-w-0]
    ProfileSummaryCard (foto, nome, cargo, resumo, métricas, chips)
    ProfileEvidenceSection  ← “Adicionar conquista” NO TOPO
    RoleSuggestionsPrototypeSlot
  [col lateral, 320px, gap-4]
    ProfileCompletionCard (“Monte seu perfil” + ProgressBar)
    ProfileDocumentsAccordion/painel completo (badge N salvos · M base)
    ProfileSourcesAccordion completo (badge X/11 ativas, 11 Switches)
  [fora do grid, largura total]
    zona de perigo “Excluir perfil e documentos” (única)
```

- Em <`lg`/390 × 844: empilhar sem overflow horizontal; ordem DOM preserva leitura e foco.
- Sem `Card` aninhado; cada bloco usa composição canônica do UI Lab (`Card`, `AccordionItem variant="card"`, `Badge`, `Button`, `EmptyState`, `ProgressBar`, `Switch`).

### 7.2 Conquistas — botão no topo

- Header da seção: título “Conquistas e entregas”/copy vigente + `Button` “Adicionar conquista” alinhado à direita (ou abaixo em 390 px). Botão visível **antes** da lista e também no estado vazio.
- Estado vazio: `EmptyState` mantém mensagem; ação primária de adicionar fica no topo da seção (não apenas dentro do EmptyState, para evitar duplicação confusa; se mantida no EmptyState, deve ser a mesma ação e não criar segundo botão persistente).
- Nome acessível preservado; foco após salvar/cancelar volta ao botão “Adicionar conquista”.

### 7.3 Documentos e Fontes na segunda coluna

- **Documentos completo:** resumo, “Salvar novo documento”, lista de versões, “Versão base”/“Usar como base”, “Ver texto”, “Ver prévia A4”, extração, erros/avisos visíveis fora do conteúdo recolhido. Link “Analisar sem salvar em uma vaga” → `#/grader` no rodapé do painel.
- **Fontes completo:** “X/11 ativas”, CTA “Adicionar vaga de um anúncio”, 11 fontes com `Switch`, `Badge` de modo e ajuda; falha de gravação com “Tentar novamente” ao lado da linha. Nenhum toggle removido.
- **Deep links:** `#/documentos` e `#/fontes` redirecionam para `#/perfil?secao=...`, expandem o alvo na segunda coluna, fazem scroll/foco para o trigger e anunciam `role="status"`.
- **Bloqueios:** motivo e CTA visíveis; Documentos bloqueado esconde ações de ativar/ver texto mas mostra motivo; Fontes bloqueado esconde switches mas mostra motivo e CTA “Ir para Documentos”.

### 7.4 DS/alinhamento (A2) e critérios visuais

- Usar `Button` UI Lab (`glass`/`glass-accent` conforme hierarquia), `Badge` textual, `AccordionItem variant="card"` com trigger nativo, `EmptyState` canônico.
- Nome acessível do controle = nome visível (ou inclui). Ícones decorativos `aria-hidden`.
- Erro (`role="alert"`) e status (`role="status"`) visíveis fora de regiões colapsadas; se erro ocorrer dentro de accordion fechado, expandir e focar.
- Sem overflow horizontal em 390 × 844; `min-w-0`, `[overflow-wrap:anywhere]`, badges/switches com wrap.
- Não regredir T-063 (nav/barra/shell/deep links), T-066 (ícone de lápis), T-062 (paginação CV), D-032–D-035.

### 7.5 Validação

- Inspeção estática do spec + matriz; implementação em paralelo pelo `engenheiro-frontend` não foi lida aqui. Coordenador deve conferir divergência entre spec e código final, especialmente ordem DOM/foco e comportamento de `?secao=` na segunda coluna.
