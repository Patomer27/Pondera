# Pondera — Calculadora e Gerenciador de Médias Acadêmicas (PWA)

Aplicativo mobile-first (Progressive Web App) para cálculo instantâneo e gerenciamento de disciplinas e notas acadêmicas, 100% offline e privado.

## Regras Matemáticas (Padrão IFCE / Q-Acadêmico)

- **Entradas (`AV1`, `AV2` e `AF`):** aceitam notas de `0` a `10` com até 2 casas decimais, sem arredondar o valor digitado.
- **Arredondamento em cascata (1 casa decimal — *half-up*):** cada etapa (`N1`, `N2`, `MS` e `MF`) é arredondada para 1 casa decimal (centésimas `≥ 5` arredondam para cima; `< 5` mantêm a primeira casa) antes de ser usada no cálculo seguinte — fiel ao Q-Acadêmico do IFCE. Quando o valor imediatamente anterior ao arredondamento difere do exibido, ele aparece discretamente na tela da disciplina (`Exato: ...`).
- **Etapa N1 (Peso 2):** `N1 = round1((AV1 + AV2) / 2)`
- **Etapa N2 (Peso 3):** `N2 = round1((AV1 + AV2) / 2)`
- **Média Semestral (MS):** calculada com `N1` e `N2` já arredondadas (`MS = round1(((N1 × 2) + (N2 × 3)) / 5)`).
- **Critérios de aprovação (sobre `MS` arredondada):**
  - `MS ≥ 7,0` → Aprovado diretamente
  - `3,0 ≤ MS < 7,0` → Avaliação Final (AF)
  - `MS < 3,0` → Reprovado diretamente
- **Avaliação Final (quando aplicável):**
  - `AF necessária = 10,0 − MS` (critério conservador usando `MS` arredondada, limitada ao intervalo `0,0..10,0`)
  - `MF = (MS + AF) / 2`, arredondada para 1 casa decimal (aprovado se `MF ≥ 5,0`)

## Estrutura do Projeto

- `index.html` — Shell da aplicação e metadados PWA
- `manifest.webmanifest` / `sw.js` — Instalação na tela inicial e cache offline
- `styles/main.css` — Tema OLED escuro (`#080D0B`) e tema claro com acentos esmeralda/menta
- `src/math/grades.js` — Motor matemático puro e validações
- `src/storage/store.js` — Armazenamento local (`localStorage`), períodos letivos e backup JSON
- `src/ui/icons.js`, `src/ui/components.js`, `src/ui/views.js` — Componentes e telas
- `src/app.js` — Controlador reativo e registro do PWA
- `tests/grades.test.html` — Suíte de testes unitários
- `serve.ps1` — Servidor HTTP local em PowerShell (sem dependências)

## Como executar localmente no Windows

1. **Modo rápido (sem servidor):** abra `index.html` diretamente no navegador (Chrome, Edge ou Firefox).
2. **Modo PWA completo (com Service Worker):** execute no PowerShell dentro da pasta do projeto:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\serve.ps1
   ```
   Depois acesse `http://localhost:8080` (e `http://localhost:8080/tests/grades.test.html` para rodar os testes).

## Como instalar no celular Android (PWA)

1. Publique a pasta do projeto em um serviço gratuito com HTTPS (como **GitHub Pages**, **Netlify Drop** ou **Cloudflare Pages**).
2. Abra o link no **Google Chrome** no Android.
3. Toque no menu (`⋮`) → **Adicionar à tela inicial** (ou **Instalar aplicativo**).
4. O **Pondera** abrirá em tela cheia como aplicativo nativo e funcionará totalmente offline.
