# Pondera — Calculadora e Gerenciador de Médias Acadêmicas (PWA)

Aplicativo mobile-first (Progressive Web App) para cálculo instantâneo e gerenciamento de disciplinas e notas acadêmicas, 100% offline e privado.

## Regras Matemáticas

- **Etapa N1 (Peso 2):** `N1 = (AV1 + AV2) / 2`
- **Etapa N2 (Peso 3):** `N2 = (AV1 + AV2) / 2`
- **Média Semestral (MS):** `MS = ((N1 × 2) + (N2 × 3)) / 5`
- **Critérios de aprovação:**
  - `MS ≥ 7,00` → Aprovado diretamente
  - `3,00 ≤ MS < 7,00` → Avaliação Final (AF)
  - `MS < 3,00` → Reprovado diretamente
- **Avaliação Final (quando aplicável):**
  - `AF necessária = 10 − MS` (limitada ao intervalo `0..10`)
  - `MF = (MS + AF) / 2` (aprovado se `MF ≥ 5,00`)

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
