/**
 * Pondera — Componentes reutilizáveis de interface (Modais, Confirmações, Toasts, Fórmulas)
 */
(function (global) {
  'use strict';

  const Pondera = (global.Pondera = global.Pondera || {});

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;

  function showToast(message, type = 'success') {
    const root = document.getElementById('toast-root');
    if (!root) return;

    const icon = type === 'error' ? Pondera.Icons.alert : Pondera.Icons.checkCircle;
    root.innerHTML = `
      <div class="toast ${type === 'error' ? 'toast--error' : ''}">
        ${icon}
        <span>${escapeHtml(message)}</span>
      </div>
    `;

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      root.innerHTML = '';
    }, 3200);
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.classList.remove('is-open');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }

  function openModal({ title, bodyHtml, footerHtml = '', onMount = null }) {
    const root = document.getElementById('modal-root');
    if (!root) return;

    root.innerHTML = `
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="modal-header">
          <h2 class="modal-title">${escapeHtml(title)}</h2>
          <button type="button" class="icon-btn" data-modal-close aria-label="Fechar">
            ${Pondera.Icons.close}
          </button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;

    root.classList.add('is-open');
    root.setAttribute('aria-hidden', 'false');

    const closeBtn = root.querySelector('[data-modal-close]');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    root.onclick = (e) => {
      if (e.target === root) closeModal();
    };

    if (typeof onMount === 'function') {
      onMount(root);
    }
  }

  function openConfirmModal({
    title,
    message,
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    danger = false,
    onConfirm
  }) {
    openModal({
      title,
      bodyHtml: `<p style="margin: 0; line-height: 1.55;">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-action="cancel">${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${escapeHtml(confirmText)}</button>
      `,
      onMount(root) {
        root.querySelector('[data-action="cancel"]').addEventListener('click', closeModal);
        root.querySelector('[data-action="confirm"]').addEventListener('click', () => {
          closeModal();
          if (typeof onConfirm === 'function') onConfirm();
        });
      }
    });
  }

  function openTextPromptModal({
    title,
    label,
    placeholder = '',
    initialValue = '',
    submitText = 'Salvar',
    onSubmit
  }) {
    openModal({
      title,
      bodyHtml: `
        <form id="prompt-modal-form" class="field-group">
          <label class="field-label" for="prompt-modal-input">${escapeHtml(label)}</label>
          <input
            type="text"
            id="prompt-modal-input"
            class="text-input"
            placeholder="${escapeHtml(placeholder)}"
            value="${escapeHtml(initialValue)}"
            maxlength="80"
            autocomplete="off"
            required
          >
          <div class="field-error" id="prompt-modal-error"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-action="cancel">Cancelar</button>
        <button type="submit" form="prompt-modal-form" class="btn btn-primary">${escapeHtml(submitText)}</button>
      `,
      onMount(root) {
        const input = root.querySelector('#prompt-modal-input');
        const errEl = root.querySelector('#prompt-modal-error');
        const form = root.querySelector('#prompt-modal-form');

        root.querySelector('[data-action="cancel"]').addEventListener('click', closeModal);

        setTimeout(() => {
          input.focus();
          input.select();
        }, 40);

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const value = input.value.trim();
          if (!value) {
            errEl.textContent = 'Preencha este campo para continuar.';
            input.focus();
            return;
          }
          closeModal();
          if (typeof onSubmit === 'function') onSubmit(value);
        });
      }
    });
  }

  function openFormulaModal() {
    openModal({
      title: 'Fórmulas e critérios de avaliação',
      bodyHtml: `
        <div class="formula-list">
          <div class="formula-item">
            <div class="formula-item-title">Etapa N1 (Peso 2)</div>
            <div class="formula-item-code">N1 = (AV1 + AV2) ÷ 2</div>
            <div class="formula-item-desc">Média aritmética das duas avaliações da primeira etapa.</div>
          </div>

          <div class="formula-item">
            <div class="formula-item-title">Etapa N2 (Peso 3)</div>
            <div class="formula-item-code">N2 = (AV1 + AV2) ÷ 2</div>
            <div class="formula-item-desc">Média aritmética das duas avaliações da segunda etapa.</div>
          </div>

          <div class="formula-item">
            <div class="formula-item-title">Média Semestral (MS)</div>
            <div class="formula-item-code">MS = ((N1 × 2) + (N2 × 3)) ÷ 5</div>
            <ul class="criteria-list">
              <li><strong>MS ≥ 7,0:</strong> Aprovado diretamente.</li>
              <li><strong>3,0 ≤ MS &lt; 7,0:</strong> Avaliação Final (AF).</li>
              <li><strong>MS &lt; 3,0:</strong> Reprovado diretamente.</li>
            </ul>
          </div>

          <div class="formula-item">
            <div class="formula-item-title">Avaliação Final (AF) e Média Final (MF)</div>
            <div class="formula-item-code">AF necessária = 10,0 − MS</div>
            <div class="formula-item-code" style="margin-top: 4px;">MF = (MS + AF) ÷ 2</div>
            <div class="formula-item-desc">
              Aplicada somente quando 3,0 ≤ MS &lt; 7,0 (com MS arredondada). A nota mínima exibida segue critério conservador (10,0 − MS). Para aprovação após a AF, a Média Final (MF) arredondada deve ser maior ou igual a <strong>5,0</strong>.
            </div>
          </div>

          <div class="formula-item">
            <div class="formula-item-title">Arredondamento em cascata — Padrão IFCE (Q-Acadêmico)</div>
            <div class="formula-item-desc">
              Cada etapa é arredondada para <strong>1 casa decimal</strong> (<em>half-up</em>: centésimas ≥ 5 arredondam para cima; &lt; 5 mantêm a primeira casa) antes de entrar na etapa seguinte: <strong>N1</strong> e <strong>N2</strong> arredondadas são usadas no cálculo da <strong>MS</strong>, e a <strong>MS</strong> arredondada é usada na <strong>MF</strong>. A situação acadêmica usa sempre os valores arredondados.
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-primary" data-modal-done>Entendi</button>`,
      onMount(root) {
        root.querySelector('[data-modal-done]').addEventListener('click', closeModal);
      }
    });
  }

  function renderThemeCardHtml(theme, active) {
    const isActive = theme.id === active;
    return `
      <button
        type="button"
        class="theme-card ${isActive ? 'is-active' : ''}"
        data-select-theme="${escapeHtml(theme.id)}"
        role="radio"
        aria-checked="${isActive ? 'true' : 'false'}"
        title="${escapeHtml(theme.name)} — ${escapeHtml(theme.description)}"
      >
        <div class="theme-preview" style="background-color: ${theme.swatches.bg};" aria-hidden="true">
          <div class="theme-preview-row">
            <span class="theme-preview-card" style="background-color: ${theme.swatches.card};"></span>
            <span class="theme-preview-accent" style="background-color: ${theme.swatches.accent};"></span>
          </div>
          <span class="theme-preview-bar" style="background-color: ${theme.swatches.accent};"></span>
        </div>
        <div class="theme-card-footer">
          <div class="theme-card-meta">
            <span class="theme-card-name">${escapeHtml(theme.name)}</span>
            <span class="theme-card-mode">${escapeHtml(theme.modeLabel)}</span>
          </div>
          <span class="theme-card-check" ${isActive ? '' : 'hidden'} aria-hidden="true">
            ${Pondera.Icons.check}
          </span>
        </div>
      </button>
    `;
  }

  function renderThemePickerHtml(activeThemeId) {
    const active = Pondera.Themes.normalizeThemeId(activeThemeId);
    const darkThemes = Pondera.Themes.CATALOG.filter((t) => t.mode === 'dark');
    const lightThemes = Pondera.Themes.CATALOG.filter((t) => t.mode === 'light');

    const renderGroup = (label, list) => `
      <div class="theme-group">
        <h4 class="theme-group-label">${escapeHtml(label)} (${list.length})</h4>
        <div class="theme-grid">
          ${list.map((theme) => renderThemeCardHtml(theme, active)).join('')}
        </div>
      </div>
    `;

    return `
      <div class="theme-groups" role="radiogroup" aria-label="Selecionar tema visual">
        ${renderGroup('Escuros', darkThemes)}
        ${renderGroup('Claros', lightThemes)}
      </div>
    `;
  }

  function bindThemePicker(root, onSelectTheme) {
    const cards = root.querySelectorAll('[data-select-theme]');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        const nextId = card.getAttribute('data-select-theme');
        if (typeof onSelectTheme === 'function') {
          onSelectTheme(nextId);
        }
        cards.forEach((c) => {
          const isMatch = c.getAttribute('data-select-theme') === nextId;
          c.classList.toggle('is-active', isMatch);
          c.setAttribute('aria-checked', isMatch ? 'true' : 'false');
          const checkEl = c.querySelector('.theme-card-check');
          if (checkEl) checkEl.hidden = !isMatch;
        });
      });
    });
  }

  function openThemePickerModal({ activeThemeId, onSelectTheme }) {
    openModal({
      title: 'Temas',
      bodyHtml: `
        <p class="privacy-note" style="margin-bottom: 12px;">
          Escolha o tema visual do Pondera. A troca acontece ao vivo sem perder suas notas.
        </p>
        ${renderThemePickerHtml(activeThemeId)}
      `,
      footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-modal-done>Concluir</button>`,
      onMount(root) {
        bindThemePicker(root, onSelectTheme);
        root.querySelector('[data-modal-done]').addEventListener('click', closeModal);
      }
    });
  }

  function formatCacheShortLabel(cacheName) {
    if (!cacheName || typeof cacheName !== 'string') return 'cache local';
    const match = cacheName.match(/v\d+$/i);
    return match ? `cache ${match[0].toLowerCase()}` : cacheName;
  }

  function openPeriodsModal({
    state,
    onSelectPeriod,
    onCreatePeriod,
    onRenamePeriod,
    onDeletePeriod
  }) {
    const periodItemsHtml = state.periods
      .map((period) => {
        const periodSubjects = state.subjects.filter((s) => s.periodId === period.id);
        const summary = Pondera.Math.summarizeSubjects(periodSubjects);
        const isActive = period.id === state.activePeriodId;

        return `
          <div class="period-item ${isActive ? 'is-active' : ''}">
            <button type="button" class="period-item-main" data-select-period="${escapeHtml(period.id)}">
              <span class="period-item-name">
                ${escapeHtml(period.name)}${isActive ? ' • Atual' : ''}
              </span>
              <span class="period-item-stats">
                ${summary.total} ${summary.total === 1 ? 'disciplina' : 'disciplinas'} •
                ${summary.approved} aprov. • ${summary.finalExam} AF • ${summary.failed} reprov.
              </span>
            </button>
            <div class="period-item-actions">
              <button type="button" class="icon-btn" data-rename-period="${escapeHtml(period.id)}" title="Renomear período" aria-label="Renomear período">
                ${Pondera.Icons.edit}
              </button>
              ${
                state.periods.length > 1
                  ? `<button type="button" class="icon-btn icon-btn-danger" data-delete-period="${escapeHtml(period.id)}" title="Excluir período" aria-label="Excluir período">${Pondera.Icons.trash}</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    openModal({
      title: 'Períodos letivos',
      bodyHtml: `
        <p class="privacy-note" style="margin-bottom: 10px;">
          Cada período mantém suas próprias disciplinas e notas separadamente. Semestres anteriores nunca são sobrescritos.
        </p>
        <div class="period-list">${periodItemsHtml}</div>
        <form id="new-period-form" class="new-period-row">
          <input
            type="text"
            id="new-period-input"
            class="text-input"
            placeholder="Ex.: 1º semestre de 2027"
            maxlength="60"
            autocomplete="off"
          >
          <button type="submit" class="btn btn-primary btn-sm" style="white-space: nowrap;">
            ${Pondera.Icons.plus}
            <span>Criar</span>
          </button>
        </form>
      `,
      onMount(root) {
        root.querySelectorAll('[data-select-period]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-select-period');
            closeModal();
            onSelectPeriod(id);
          });
        });

        root.querySelectorAll('[data-rename-period]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-rename-period');
            onRenamePeriod(id);
          });
        });

        root.querySelectorAll('[data-delete-period]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-delete-period');
            onDeletePeriod(id);
          });
        });

        const newPeriodForm = root.querySelector('#new-period-form');
        const newPeriodInput = root.querySelector('#new-period-input');
        newPeriodForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = newPeriodInput.value.trim();
          if (!name) {
            showToast('Informe o nome do período letivo.', 'error');
            newPeriodInput.focus();
            return;
          }
          onCreatePeriod(name);
        });
      }
    });
  }

  function openSettingsModal({
    canInstallPWA,
    appVersion,
    cacheName,
    repoUrl,
    onExportBackup,
    onTriggerImport,
    onShareApp,
    onInstallPWA,
    onRequestResetApp
  }) {
    const installSection = canInstallPWA
      ? `
        <div class="settings-section">
          <h3 class="settings-section-title">Aplicativo no celular</h3>
          <button type="button" class="btn btn-primary btn-full" id="btn-pwa-install">
            ${Pondera.Icons.smartphone}
            <span>Instalar Pondera na tela inicial</span>
          </button>
        </div>
      `
      : '';

    const versionLabel = appVersion || (Pondera.Meta ? Pondera.Meta.APP_VERSION : '1.12.0');
    const resolvedCache = cacheName || (Pondera.Meta ? Pondera.Meta.CACHE_VERSION : '');
    const cacheLabel = formatCacheShortLabel(resolvedCache);
    const sourceUrl = repoUrl || (Pondera.Meta ? Pondera.Meta.REPO_URL : 'https://github.com/Patomer27/pondera');

    openModal({
      title: 'Configurações',
      bodyHtml: `
        <div class="settings-section">
          <h3 class="settings-section-title">Dados e backup</h3>
          <p class="privacy-note">
            Suas notas ficam salvas localmente apenas neste dispositivo, sem login e sem envio a servidores externos. Exporte um backup em JSON para transferir seus dados para outro celular ou navegador.
          </p>
          <div class="backup-grid">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">
              ${Pondera.Icons.download}
              <span>Exportar JSON</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-import-json">
              ${Pondera.Icons.upload}
              <span>Importar JSON</span>
            </button>
          </div>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">Sobre / Versão</h3>
          <div class="settings-version-bar">
            <span class="settings-version-main" id="out-app-version">Versão ${escapeHtml(versionLabel)}</span>
            <span class="settings-version-cache" id="out-app-cache-version" title="${escapeHtml(resolvedCache)}">${escapeHtml(cacheLabel)}</span>
          </div>
          <div class="settings-links-grid">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-share-app">
              ${Pondera.Icons.share}
              <span>Compartilhar o app</span>
            </button>
            <a
              class="btn btn-secondary btn-sm"
              id="btn-source-code"
              href="${escapeHtml(sourceUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              ${Pondera.Icons.code}
              <span>Exibir código-fonte</span>
            </a>
          </div>
        </div>

        ${installSection}

        <div class="settings-section settings-danger-section">
          <h3 class="settings-section-title settings-danger-title">Zona de perigo</h3>
          <div class="settings-danger-box">
            <p class="settings-danger-note">
              Apaga permanentemente todos os períodos letivos, disciplinas, notas, faltas e preferências salvos neste navegador.
            </p>
            <button type="button" class="btn btn-danger-outline btn-sm btn-full" id="btn-reset-app">
              ${Pondera.Icons.trash}
              <span>Resetar todo o app</span>
            </button>
          </div>
        </div>
      `,
      onMount(root) {
        root.querySelector('#btn-export-json').addEventListener('click', () => {
          onExportBackup();
        });

        root.querySelector('#btn-import-json').addEventListener('click', () => {
          onTriggerImport();
        });

        const shareBtn = root.querySelector('#btn-share-app');
        if (shareBtn && typeof onShareApp === 'function') {
          shareBtn.addEventListener('click', () => {
            onShareApp();
          });
        }

        const installBtn = root.querySelector('#btn-pwa-install');
        if (installBtn && typeof onInstallPWA === 'function') {
          installBtn.addEventListener('click', () => {
            closeModal();
            onInstallPWA();
          });
        }

        const resetBtn = root.querySelector('#btn-reset-app');
        if (resetBtn && typeof onRequestResetApp === 'function') {
          resetBtn.addEventListener('click', () => {
            onRequestResetApp();
          });
        }
      }
    });
  }

  Pondera.Components = {
    escapeHtml,
    showToast,
    closeModal,
    openModal,
    openConfirmModal,
    openTextPromptModal,
    openFormulaModal,
    openThemePickerModal,
    openPeriodsModal,
    openSettingsModal,
    formatCacheShortLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
