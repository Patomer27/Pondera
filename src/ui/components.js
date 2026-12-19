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
    state,
    canInstallPWA,
    appVersion,
    cacheName,
    repoUrl,
    onExportBackup,
    onTriggerImport,
    onUpdatePreferences,
    onCheckForUpdate,
    onShareApp,
    onInstallPWA,
    onRequestResetApp
  }) {
    const versionLabel = appVersion || (Pondera.Meta ? Pondera.Meta.APP_VERSION : '1.15.0');
    const resolvedCache = cacheName || (Pondera.Meta ? Pondera.Meta.CACHE_VERSION : '');
    const cacheLabel = formatCacheShortLabel(resolvedCache);
    const sourceUrl = repoUrl || (Pondera.Meta ? Pondera.Meta.REPO_URL : 'https://github.com/Patomer27/pondera');
    const prefs = (state && state.preferences) || {
      defaultWorkload: null,
      defaultAbsenceLimitPct: 25,
      showExactDetails: true,
      subjectSort: 'created'
    };
    const lastBackupText = Pondera.Math.formatLastBackupLabel(state ? state.lastBackupAt : null);

    openModal({
      title: 'Configurações',
      bodyHtml: `
        <!-- 1. Dados e backup -->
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
          <p class="last-backup-note" id="out-last-backup">${escapeHtml(lastBackupText)}</p>
        </div>

        <!-- 2. Preferências -->
        <div class="settings-section">
          <h3 class="settings-section-title">Preferências</h3>
          <div class="pref-stack">
            <div class="pref-subblock">
              <div class="pref-subblock-title">Padrão para novas disciplinas</div>
              <div class="pref-compact-grid">
                <div class="field-group">
                  <label class="field-label" for="pref-default-workload">Carga horária</label>
                  <input
                    type="text"
                    inputmode="numeric"
                    id="pref-default-workload"
                    class="pref-compact-input"
                    placeholder="Opcional"
                    value="${prefs.defaultWorkload !== null ? escapeHtml(prefs.defaultWorkload) : ''}"
                    autocomplete="off"
                  >
                </div>
                <div class="field-group">
                  <label class="field-label" for="pref-default-limit">Limite faltas (%)</label>
                  <input
                    type="text"
                    inputmode="numeric"
                    id="pref-default-limit"
                    class="pref-compact-input"
                    placeholder="25"
                    value="${escapeHtml(prefs.defaultAbsenceLimitPct)}"
                    autocomplete="off"
                  >
                </div>
              </div>
              <div class="preset-chips" role="group" aria-label="Atalhos de carga horária padrão">
                <button type="button" class="preset-chip ${prefs.defaultWorkload === 40 ? 'is-active' : ''}" data-pref-workload="40">40</button>
                <button type="button" class="preset-chip ${prefs.defaultWorkload === 60 ? 'is-active' : ''}" data-pref-workload="60">60</button>
                <button type="button" class="preset-chip ${prefs.defaultWorkload === 80 ? 'is-active' : ''}" data-pref-workload="80">80</button>
                <button type="button" class="preset-chip ${prefs.defaultWorkload === 100 ? 'is-active' : ''}" data-pref-workload="100">100</button>
                <button type="button" class="preset-chip" data-pref-workload="">Limpar</button>
              </div>
              <div class="pref-subblock-hint">Aplicado apenas às próximas disciplinas criadas (não altera as existentes).</div>
            </div>

            <label class="pref-toggle-row" for="pref-show-exact">
              <span class="pref-toggle-copy">
                <span class="pref-subblock-title">Mostrar detalhes exatos</span>
                <span class="pref-subblock-hint">Exibe rótulos discretos como "Exato: 5,88" antes do arredondamento.</span>
              </span>
              <span class="toggle-switch">
                <input type="checkbox" id="pref-show-exact" ${prefs.showExactDetails ? 'checked' : ''}>
                <span class="toggle-slider" aria-hidden="true"></span>
              </span>
            </label>

            <div class="pref-subblock">
              <label class="pref-subblock-title" for="pref-subject-sort">Ordenação das disciplinas</label>
              <select id="pref-subject-sort" class="select-input">
                <option value="created" ${prefs.subjectSort === 'created' ? 'selected' : ''}>Ordem de criação</option>
                <option value="alpha" ${prefs.subjectSort === 'alpha' ? 'selected' : ''}>Alfabética (A–Z)</option>
                <option value="lowest_ms" ${prefs.subjectSort === 'lowest_ms' ? 'selected' : ''}>Menor média primeiro</option>
                <option value="least_absences" ${prefs.subjectSort === 'least_absences' ? 'selected' : ''}>Menos faltas restantes</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 3. Sobre / Versão -->
        <div class="settings-section">
          <h3 class="settings-section-title">Sobre / Versão</h3>
          <div class="settings-version-bar">
            <div class="version-header-row">
              <div class="version-meta-inline">
                <span class="settings-version-main" id="out-app-version">Versão ${escapeHtml(versionLabel)}</span>
                <span class="settings-version-cache" id="out-app-cache-version" title="${escapeHtml(resolvedCache)}">${escapeHtml(cacheLabel)}</span>
              </div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-check-update">
                ${Pondera.Icons.refresh}
                <span>Verificar atualização</span>
              </button>
            </div>
          </div>
          <p class="update-check-status" id="out-update-check-status" hidden></p>
        </div>

        <!-- 4. Ações do app -->
        <div class="settings-section">
          <h3 class="settings-section-title">Ações do app</h3>
          <div class="settings-install-wrap" id="wrap-pwa-install" ${canInstallPWA ? '' : 'hidden'}>
            <button type="button" class="btn btn-primary btn-sm btn-full" id="btn-pwa-install">
              ${Pondera.Icons.smartphone}
              <span>Instalar no celular</span>
            </button>
          </div>
          <div class="settings-links-grid" style="margin-top: 0;">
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

        <!-- 5. Zona de perigo (sempre por último) -->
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

        // Preferências: carga horária padrão
        const workloadEl = root.querySelector('#pref-default-workload');
        const limitEl = root.querySelector('#pref-default-limit');
        const exactToggleEl = root.querySelector('#pref-show-exact');
        const sortSelectEl = root.querySelector('#pref-subject-sort');

        const syncPrefChips = (val) => {
          root.querySelectorAll('[data-pref-workload]').forEach((chip) => {
            const raw = chip.getAttribute('data-pref-workload');
            chip.classList.toggle('is-active', raw !== '' && val !== null && Number(raw) === val);
          });
        };

        if (workloadEl) {
          workloadEl.addEventListener('input', () => {
            const raw = workloadEl.value.trim();
            if (raw === '') {
              onUpdatePreferences({ defaultWorkload: null });
              syncPrefChips(null);
              return;
            }
            if (/^\d+$/.test(raw) && Number(raw) > 0) {
              const num = Number(raw);
              onUpdatePreferences({ defaultWorkload: num });
              syncPrefChips(num);
            }
          });
          workloadEl.addEventListener('blur', () => {
            const current = state.preferences.defaultWorkload;
            workloadEl.value = current !== null ? String(current) : '';
            syncPrefChips(current);
          });
        }

        if (limitEl) {
          limitEl.addEventListener('input', () => {
            const raw = limitEl.value.trim();
            if (/^\d+$/.test(raw)) {
              const num = Number(raw);
              if (num >= 1 && num <= 100) {
                onUpdatePreferences({ defaultAbsenceLimitPct: num });
              }
            }
          });
          limitEl.addEventListener('blur', () => {
            limitEl.value = String(state.preferences.defaultAbsenceLimitPct);
          });
        }

        root.querySelectorAll('[data-pref-workload]').forEach((chip) => {
          chip.addEventListener('click', () => {
            const raw = chip.getAttribute('data-pref-workload');
            const nextVal = raw === '' ? null : Number(raw);
            if (workloadEl) workloadEl.value = nextVal !== null ? String(nextVal) : '';
            onUpdatePreferences({ defaultWorkload: nextVal });
            syncPrefChips(nextVal);
          });
        });

        if (exactToggleEl) {
          exactToggleEl.addEventListener('change', () => {
            onUpdatePreferences({ showExactDetails: exactToggleEl.checked });
          });
        }

        if (sortSelectEl) {
          sortSelectEl.addEventListener('change', () => {
            onUpdatePreferences({ subjectSort: sortSelectEl.value });
          });
        }

        const checkUpdateBtn = root.querySelector('#btn-check-update');
        const checkStatusEl = root.querySelector('#out-update-check-status');
        if (checkUpdateBtn && typeof onCheckForUpdate === 'function') {
          checkUpdateBtn.addEventListener('click', () => {
            onCheckForUpdate(checkUpdateBtn, checkStatusEl);
          });
        }

        const shareBtn = root.querySelector('#btn-share-app');
        if (shareBtn && typeof onShareApp === 'function') {
          shareBtn.addEventListener('click', () => {
            onShareApp();
          });
        }

        const installBtn = root.querySelector('#btn-pwa-install');
        if (installBtn && typeof onInstallPWA === 'function') {
          installBtn.addEventListener('click', () => {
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

  function openStageCustomizeModal({
    stageKey,
    stageName,
    subject,
    onApply,
    onRestoreDefault
  }) {
    const existingCustom =
      subject &&
      subject.stageConfig &&
      subject.stageConfig[stageKey] &&
      Array.isArray(subject.stageConfig[stageKey].items) &&
      subject.stageConfig[stageKey].items.length > 0
        ? subject.stageConfig[stageKey]
        : null;

    const draft = {
      items: existingCustom
        ? existingCustom.items.map((it, idx) => ({
            id: it.id || `${stageKey}_${idx + 1}`,
            name: it.name || `AV${String(idx + 1).padStart(2, '0')}`,
            weightStr: Pondera.Math.formatWeight(it.weight),
            value: it.value ?? ''
          }))
        : [
            {
              id: `${stageKey}_1`,
              name: 'AV01',
              weightStr: '1',
              value: (subject && subject.grades && subject.grades[`${stageKey}Av1`]) || ''
            },
            {
              id: `${stageKey}_2`,
              name: 'AV02',
              weightStr: '1',
              value: (subject && subject.grades && subject.grades[`${stageKey}Av2`]) || ''
            }
          ],
      bonus: existingCustom && existingCustom.bonus
        ? {
            enabled: Boolean(existingCustom.bonus.enabled),
            name: existingCustom.bonus.name || 'ATEX',
            value: existingCustom.bonus.value ?? ''
          }
        : {
            enabled: false,
            name: 'ATEX',
            value: ''
          }
    };

    const makeId = (idx) => `${stageKey}_${Date.now().toString(36)}_${idx + 1}`;

    openModal({
      title: `Personalizar ${stageName}`,
      bodyHtml: `
        <div class="stage-modal-stack">
          <div class="stage-modal-block">
            <div class="pref-subblock-title">Atalhos rápidos</div>
            <div class="preset-chips" role="group" aria-label="Atalhos de configuração da etapa">
              <button type="button" class="preset-chip" data-stage-preset="std">Padrão (1 / 1)</button>
              <button type="button" class="preset-chip" data-stage-preset="w12">Pesos 1 e 2</button>
              <button type="button" class="preset-chip" data-stage-preset="three">3 avaliações (1 / 1 / 1)</button>
            </div>
          </div>

          <div class="stage-modal-block">
            <div class="stage-modal-list-head">
              <span class="pref-subblock-title">Avaliações (<span id="out-stage-items-count">${draft.items.length}</span>/8)</span>
              <span class="field-hint">Sigla (máx. 12) e peso</span>
            </div>
            <div class="stage-custom-list" id="stage-custom-list"></div>
            <button type="button" class="btn btn-secondary btn-sm btn-full" id="btn-stage-add-item">
              ${Pondera.Icons.plus}
              <span>Adicionar avaliação</span>
            </button>
          </div>

          <div class="stage-modal-block">
            <label class="pref-toggle-row stage-bonus-toggle" for="stage-bonus-enabled">
              <span class="pref-toggle-copy">
                <span class="pref-subblock-title">Somar ponto extra na etapa</span>
                <span class="pref-subblock-hint">Adiciona um bônus direto na média da ${escapeHtml(stageName)} (limitada a 10,0).</span>
              </span>
              <span class="toggle-switch">
                <input type="checkbox" id="stage-bonus-enabled" ${draft.bonus.enabled ? 'checked' : ''}>
                <span class="toggle-slider" aria-hidden="true"></span>
              </span>
            </label>
            <div class="field-group stage-bonus-name-wrap" id="stage-bonus-name-wrap" ${draft.bonus.enabled ? '' : 'hidden'}>
              <label class="field-label" for="stage-bonus-name">
                <span>Nome do ponto extra</span>
                <span class="field-hint">máx. 12</span>
              </label>
              <input
                type="text"
                id="stage-bonus-name"
                class="pref-compact-input"
                maxlength="12"
                placeholder="ATEX"
                value="${escapeHtml(draft.bonus.name)}"
                autocomplete="off"
              >
            </div>
          </div>

          <div class="field-error" id="stage-custom-error" role="alert"></div>
        </div>
      `,
      footerHtml: `
        <div class="modal-footer-stage">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-stage-restore">Restaurar padrão</button>
          <div class="modal-footer-stage-right">
            <button type="button" class="btn btn-secondary btn-sm" data-action="cancel">Cancelar</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-stage-apply">Aplicar na etapa</button>
          </div>
        </div>
      `,
      onMount(root) {
        const listEl = root.querySelector('#stage-custom-list');
        const countEl = root.querySelector('#out-stage-items-count');
        const addBtn = root.querySelector('#btn-stage-add-item');
        const bonusToggle = root.querySelector('#stage-bonus-enabled');
        const bonusWrap = root.querySelector('#stage-bonus-name-wrap');
        const bonusNameInput = root.querySelector('#stage-bonus-name');
        const errorEl = root.querySelector('#stage-custom-error');

        const syncDraftFromDom = () => {
          const rows = listEl.querySelectorAll('[data-stage-row-idx]');
          rows.forEach((row) => {
            const idx = Number(row.getAttribute('data-stage-row-idx'));
            if (!draft.items[idx]) return;
            const nameInput = row.querySelector('[data-item-name]');
            const weightInput = row.querySelector('[data-item-weight]');
            if (nameInput) draft.items[idx].name = nameInput.value;
            if (weightInput) draft.items[idx].weightStr = weightInput.value;
          });
          if (bonusToggle) draft.bonus.enabled = bonusToggle.checked;
          if (bonusNameInput) draft.bonus.name = bonusNameInput.value;
        };

        const renderRows = () => {
          listEl.innerHTML = draft.items
            .map((it, idx) => {
              const fallbackName = `AV${String(idx + 1).padStart(2, '0')}`;
              const canRemove = draft.items.length > 1;
              return `
                <div class="stage-custom-row" data-stage-row-idx="${idx}">
                  <input
                    type="text"
                    class="pref-compact-input stage-row-name"
                    data-item-name
                    maxlength="12"
                    placeholder="${fallbackName}"
                    value="${escapeHtml(it.name)}"
                    aria-label="Nome da avaliação ${idx + 1}"
                    autocomplete="off"
                  >
                  <div class="stage-row-weight-wrap">
                    <span class="stage-row-weight-prefix">peso</span>
                    <input
                      type="text"
                      inputmode="decimal"
                      class="pref-compact-input stage-row-weight"
                      data-item-weight
                      maxlength="6"
                      placeholder="1"
                      value="${escapeHtml(it.weightStr)}"
                      aria-label="Peso da avaliação ${idx + 1}"
                      autocomplete="off"
                    >
                  </div>
                  <button
                    type="button"
                    class="icon-btn icon-btn-danger stage-row-remove"
                    data-remove-item="${idx}"
                    aria-label="Remover avaliação ${idx + 1}"
                    title="Remover avaliação"
                    ${canRemove ? '' : 'disabled'}
                  >
                    ${Pondera.Icons.trash}
                  </button>
                </div>
              `;
            })
            .join('');

          if (countEl) countEl.textContent = String(draft.items.length);
          if (addBtn) addBtn.disabled = draft.items.length >= 8;

          listEl.querySelectorAll('[data-remove-item]').forEach((btn) => {
            btn.addEventListener('click', () => {
              syncDraftFromDom();
              const idx = Number(btn.getAttribute('data-remove-item'));
              if (draft.items.length <= 1) return;
              draft.items.splice(idx, 1);
              if (errorEl) errorEl.textContent = '';
              renderRows();
            });
          });
        };

        renderRows();

        root.querySelectorAll('[data-stage-preset]').forEach((chip) => {
          chip.addEventListener('click', () => {
            syncDraftFromDom();
            const preset = chip.getAttribute('data-stage-preset');
            const prevValues = draft.items.map((it) => it.value);
            if (preset === 'std') {
              draft.items = [
                { id: makeId(0), name: 'AV01', weightStr: '1', value: prevValues[0] || '' },
                { id: makeId(1), name: 'AV02', weightStr: '1', value: prevValues[1] || '' }
              ];
            } else if (preset === 'w12') {
              draft.items = [
                { id: makeId(0), name: 'AV01', weightStr: '1', value: prevValues[0] || '' },
                { id: makeId(1), name: 'AV02', weightStr: '2', value: prevValues[1] || '' }
              ];
            } else if (preset === 'three') {
              draft.items = [
                { id: makeId(0), name: 'AV01', weightStr: '1', value: prevValues[0] || '' },
                { id: makeId(1), name: 'AV02', weightStr: '1', value: prevValues[1] || '' },
                { id: makeId(2), name: 'AV03', weightStr: '1', value: prevValues[2] || '' }
              ];
            }
            if (errorEl) errorEl.textContent = '';
            renderRows();
          });
        });

        if (addBtn) {
          addBtn.addEventListener('click', () => {
            syncDraftFromDom();
            if (draft.items.length >= 8) return;
            const nextIdx = draft.items.length;
            draft.items.push({
              id: makeId(nextIdx),
              name: `AV${String(nextIdx + 1).padStart(2, '0')}`,
              weightStr: '1',
              value: ''
            });
            if (errorEl) errorEl.textContent = '';
            renderRows();
          });
        }

        if (bonusToggle) {
          bonusToggle.addEventListener('change', () => {
            draft.bonus.enabled = bonusToggle.checked;
            if (bonusWrap) bonusWrap.hidden = !bonusToggle.checked;
          });
        }

        root.querySelector('[data-action="cancel"]').addEventListener('click', closeModal);

        root.querySelector('#btn-stage-restore').addEventListener('click', () => {
          closeModal();
          if (typeof onRestoreDefault === 'function') {
            onRestoreDefault();
          }
        });

        root.querySelector('#btn-stage-apply').addEventListener('click', () => {
          syncDraftFromDom();
          const validatedItems = [];
          for (let i = 0; i < draft.items.length; i++) {
            const rawW = String(draft.items[i].weightStr || '').trim().replace(',', '.');
            if (!rawW || !/^\d*(\.\d{1,2})?$/.test(rawW) || rawW === '.') {
              if (errorEl) {
                errorEl.textContent = `Informe um peso válido maior que zero na avaliação ${i + 1} (até 2 casas decimais).`;
              }
              return;
            }
            const weightNum = Number(rawW);
            if (!Number.isFinite(weightNum) || weightNum <= 0) {
              if (errorEl) {
                errorEl.textContent = `O peso da avaliação ${i + 1} deve ser maior que zero.`;
              }
              return;
            }
            const fallbackName = `AV${String(i + 1).padStart(2, '0')}`;
            const cleanName = String(draft.items[i].name || '').trim().slice(0, 12) || fallbackName;
            validatedItems.push({
              id: draft.items[i].id || makeId(i),
              name: cleanName,
              weight: Math.round(weightNum * 100) / 100,
              value: draft.items[i].value ?? ''
            });
          }

          const cleanBonus = {
            enabled: Boolean(draft.bonus.enabled),
            name: String(draft.bonus.name || '').trim().slice(0, 12) || 'ATEX',
            value: draft.bonus.enabled ? (draft.bonus.value ?? '') : ''
          };

          closeModal();
          if (typeof onApply === 'function') {
            onApply({
              items: validatedItems,
              bonus: cleanBonus
            });
          }
        });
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
    openStageCustomizeModal,
    formatCacheShortLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
