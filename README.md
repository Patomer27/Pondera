# Pondera

Aplicativo web instalável (PWA) feito para acompanhar médias semestrais, metas de prova e controle de faltas seguindo as regras do **IFCE (Q-Acadêmico)**. Funciona direto no navegador e também offline no celular, sem cadastro e sem enviar seus dados para servidores externos.

**Acesse agora:** https://patomer27.github.io/pondera/ · **Versão atual:** `1.16.0`

---

## Principais funcionalidades

- **Cálculo fiel ao Q-Acadêmico:** calcula `N1`, `N2`, Média Semestral (`MS`) e Avaliação Final (`AF` / `MF`) com arredondamento em cascata (*half-up* para 1 casa decimal), com opção de exibir ou ocultar os valores exatos pré-arredondamento.
- **Etapas N1 e N2 personalizáveis:** mantenha o modo padrão (`AV1` e `AV2` com peso `1`) ou personalize cada etapa independentemente com 1 a 8 avaliações, siglas e pesos livres e ponto extra na média (ex.: `ATEX`), com teto automático em `10,0` e fórmula exibida no estilo do Q-Acadêmico.
- **Prévia ao vivo com notas parciais:** basta digitar 1, 2 ou 3 notas para acompanhar a `MS` parcial, a `MS` máxima possível, quais avaliações ainda faltam e quanto precisa tirar nas provas restantes (além da meta para fechar `N1` ou `N2` com `7,0`).
- **Comparativo na Avaliação Final:** destaca o critério seguro (`10,0 − MS`) e mostra em segundo plano a nota mínima caso a `MF` também conte com arredondamento *half-up*.
- **Controle de faltas por carga horária:** aceita qualquer carga horária (com atalhos rápidos para `40`, `60`, `80` e `100` aulas), percentual de limite editável (padrão `25%`), contador `+1`, `+2` e `−1`, barra visual e percentual de frequência em tempo real.
- **14 temas visuais (8 escuros e 6 claros):** troca instantânea pelo modal dedicado **Temas**, sem recarregar a página, com sincronização da barra do navegador no celular e carregamento sem piscada de cor.
- **Organização em 3 modais separados:** **Períodos letivos** (cadastro rápido por semestre e ano com bloqueio de duplicatas e organização/agrupamento por ano e semestre, ano ou semestre em ordem crescente ou decrescente), **Temas** e **Configurações** (backup JSON com data do último backup, carga horária e limite padrão para novas matérias, ordenação das disciplinas em ordem crescente ou decrescente por criação, alfabética, média, faltas restantes ou faltas registradas, chavinha para ocultar detalhes exatos, compartilhamento, link para o código-fonte e reset completo em 2 confirmações).
- **Resumo do semestre e anotações:** copie um resumo em texto do período pronto para enviar ou guardar e salve observações curtas (até 300 caracteres) em cada disciplina.
- **PWA offline (*cache-first*) com aviso de atualização:** instalável na tela inicial (com botão condicional nas Configurações), cache versionado (`pondera-cache-v16`), notificação discreta ao detectar nova versão e verificação manual nas Configurações.

---

## Como funcionam as regras de cálculo

Cada etapa é arredondada para **1 casa decimal** pelo critério matemático padrão (*half-up*: centésimas `≥ 5` sobem; `< 5` mantêm a casa decimal) antes de entrar na etapa seguinte:

- **Etapa N1 (peso 2):** `N1 = arred1((AV1 + AV2) ÷ 2)`
- **Etapa N2 (peso 3):** `N2 = arred1((AV1 + AV2) ÷ 2)`
- **Média Semestral (MS):** `MS = arred1(((N1 × 2) + (N2 × 3)) ÷ 5)`
- **Situação semestral (sobre `MS` arredondada):**
  - `MS ≥ 7,0` — Aprovado diretamente
  - `3,0 ≤ MS < 7,0` — Avaliação Final (`AF`)
  - `MS < 3,0` — Reprovado diretamente
- **Avaliação Final (quando aplicável):**
  - **Meta segura na AF:** `10,0 − MS`
  - **Média Final (MF):** `MF = arred1((MS + AF) ÷ 2)` — aprovado com `MF ≥ 5,0`

### Exemplo prático

Com `N1 (4,0 e 4,9)` e `N2 (6,5 e 7,0)`:

1. `N1` bruta = `4,45` → arredonda para **`4,5`**
2. `N2` bruta = `6,75` → arredonda para **`6,8`**
3. `MS` bruta = `((4,5 × 2) + (6,8 × 3)) ÷ 5 = 5,88` → arredonda para **`5,9`** (**Avaliação Final**)
4. Meta segura na AF = `10,0 − 5,9 =` **`4,1`** (com `4,0`, a `MF` bruta fica em `4,95`, arredondando para `5,0`)

---

## Como instalar no celular

### Android (Google Chrome)
1. Abra https://patomer27.github.io/pondera/ no Chrome.
2. Toque no menu (`⋮`) no canto superior direito e escolha **Adicionar à tela inicial** ou **Instalar aplicativo** (também disponível em **Configurações** dentro do app quando o navegador oferecer o atalho).

### iPhone / iPad (Safari)
1. Abra https://patomer27.github.io/pondera/ no Safari.
2. Toque no botão **Compartilhar** e selecione **Adicionar à Tela de Início**.

---

## Privacidade

Todas as disciplinas, notas, faltas, semestres e preferências de tema ficam salvos apenas no navegador do seu dispositivo via `localStorage`. Não existe login, rastreamento nem envio de dados para servidores externos. Para trocar de celular ou navegador, use **Configurações → Dados e backup** para exportar e importar um arquivo `.json`.

---

## Como executar localmente e rodar os testes

O projeto não depende de etapas de build nem de pacotes externos (HTML, CSS e JavaScript puro):

- **Uso rápido:** abra `index.html` diretamente no navegador.
- **Com servidor local (para testar o Service Worker e o PWA):**
  - No Windows (PowerShell), execute na raiz do projeto:
    ```powershell
    powershell -ExecutionPolicy Bypass -File .\serve.ps1
    ```
  - Ou use qualquer servidor estático de sua preferência (como `Live Server` ou `npx serve`).
  - Acesse `http://localhost:8080/`.
- **Testes automatizados:** abra `tests/grades.test.html` (ou `http://localhost:8080/tests/grades.test.html`) para executar a suíte de **57 testes** que cobrem arredondamento em cascata, etapas personalizáveis (pesos e ponto extra/ATEX), metas parciais, comparativo da AF, controle de faltas, ordenação crescente/decrescente, períodos por semestre/ano com agrupamento, resumo em texto, fórmulas simplificadas e persistência/backup JSON.

---

## Estrutura de pastas

```text
.
├── index.html               # Estrutura principal, metadados PWA e inicialização de tema
├── manifest.webmanifest     # Manifesto de instalação do PWA
├── sw.js                    # Service Worker (cache-first offline, SKIP_WAITING e GET_VERSION)
├── serve.ps1                # Servidor HTTP estático local em PowerShell
├── icons/
│   ├── icon.svg             # Ícone vetorial
│   ├── icon-192.png         # Ícone PWA 192×192
│   └── icon-512.png         # Ícone PWA 512×512
├── styles/
│   └── main.css             # Layout mobile-first e paleta dos 14 temas
├── src/
│   ├── app.js               # Controlador principal, eventos e ciclo de vida do PWA
│   ├── math/
│   │   └── grades.js        # Regras de cálculo, projeções parciais, AF e frequência
│   ├── storage/
│   │   └── store.js         # Catálogo de temas, metadados de versão, localStorage e backup JSON
│   └── ui/
│       ├── icons.js         # Ícones SVG minimalistas
│       ├── components.js    # Modais (Períodos letivos, Temas, Configurações, Personalizar etapa, Fórmulas e confirmações) e toasts
│       └── views.js         # Telas "Minhas Disciplinas" e detalhes da disciplina
└── tests/
    └── grades.test.html     # Suíte de 57 testes automatizados no navegador
```
