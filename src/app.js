/**
 * Pondera — Controlador Principal da Aplicação
 */
(function (global) {
  'use strict';

  const Pondera = (global.Pondera = global.Pondera || {});

  let state = null;
  let currentView = 'dashboard'; // 'dashboard' | 'detail'
  let activeSubjectId = null;
  let deferredInstallPrompt = null;

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);

    const themeMeta = document.getElementById('theme-color-meta');
    if (themeMeta) {
      themeMeta.setAttribute('content', resolved === 'light' ? '#F2F7F4' : '#080D0B');
    }

    const themeBtn = document.getElementById('btn-theme');
    if (themeBtn) {
      themeBtn.innerHTML = resolved === 'dark' ? Pondera.Icons.sun : Pondera.Icons.moon;
      themeBtn.title = resolved === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro';
      themeBtn.setAttribute('aria-label', themeBtn.title);
    }
  }

  function initHeaderButtons() {
    const formulaBtn = document.getElementById('btn-formula');
    const themeBtn = document.getElementById('btn-theme');
    const settingsBtn = document.getElementById('btn-settings');
    const brandBtn = document.getElementById('header-brand');

    formulaBtn.innerHTML = Pondera.Icons.formula;
    settingsBtn.innerHTML = Pondera.Icons.settings;

    formulaBtn.addEventListener('click', () => {
      Pondera.Components.openFormulaModal();
    });

    themeBtn.addEventListener('click', () => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      Pondera.Storage.setTheme(state, next);
      applyTheme(next);
    });

    settingsBtn.addEventListener('click', openSettings);

    const goHome = () => {
      if (currentView !== 'dashboard') {
        openDashboard();
      }
    };
    brandBtn.addEventListener('click', goHome);
    brandBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        goHome();
      }
    });
  }

  function updateHeaderSubtitle() {
    const subtitleEl = document.getElementById('header-subtitle');
    if (!subtitleEl) return;
    const activePeriod =
      state.periods.find((p) => p.id === state.activePeriodId) || state.periods[0];
    subtitleEl.textContent = activePeriod ? activePeriod.name : 'Médias acadêmicas';
  }

  function render() {
    const main = document.getElementById('app-main');
    if (!main) return;

    updateHeaderSubtitle();

    if (currentView === 'detail' && activeSubjectId) {
      const subject = state.subjects.find((s) => s.id === activeSubjectId);
      if (subject) {
        main.innerHTML = Pondera.Views.renderSubjectDetail(state, subject);
        Pondera.Views.updateSubjectDetailOutputs(subject);
        bindDetailEvents(subject);
        return;
      }
      // Disciplina não encontrada: volta para o painel
      currentView = 'dashboard';
      activeSubjectId = null;
    }

    main.innerHTML = Pondera.Views.renderDashboard(state);
    bindDashboardEvents();
  }

  function openDashboard() {
    currentView = 'dashboard';
    activeSubjectId = null;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openSubject(subjectId) {
    activeSubjectId = subjectId;
    currentView = 'detail';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function promptAddSubject() {
    Pondera.Components.openTextPromptModal({
      title: 'Nova disciplina',
      label: 'Nome da disciplina',
      placeholder: 'Ex.: Cálculo I, Programação Estruturada',
      submitText: 'Criar disciplina',
      onSubmit(name) {
        const created = Pondera.Storage.createSubject(state, name, state.activePeriodId);
        Pondera.Components.showToast(`"${created.name}" adicionada.`);
        openSubject(created.id);
      }
    });
  }

  function promptEditSubjectName(subject) {
    Pondera.Components.openTextPromptModal({
      title: 'Editar nome da disciplina',
      label: 'Nome da disciplina',
      placeholder: 'Ex.: Circuitos Digitais',
      initialValue: subject.name,
      submitText: 'Salvar nome',
      onSubmit(newName) {
        Pondera.Storage.updateSubjectName(state, subject.id, newName);
        const titleEl = document.getElementById('detail-subject-name');
        if (titleEl) titleEl.textContent = newName;
        Pondera.Components.showToast('Nome atualizado.');
      }
    });
  }

  function confirmClearGrades(subject) {
    Pondera.Components.openConfirmModal({
      title: 'Limpar notas da disciplina?',
      message: `Todas as notas de "${subject.name}" (N1, N2 e AF) serão apagadas, mas a disciplina continuará cadastrada.`,
      confirmText: 'Limpar notas',
      danger: true,
      onConfirm() {
        Pondera.Storage.clearSubjectGrades(state, subject.id);
        render();
        Pondera.Components.showToast('Notas limpas com sucesso.');
      }
    });
  }

  function confirmDeleteSubject(subject) {
    Pondera.Components.openConfirmModal({
      title: 'Excluir disciplina?',
      message: `Tem certeza que deseja excluir "${subject.name}"? Todas as notas cadastradas nesta disciplina também serão apagadas permanentemente.`,
      confirmText: 'Excluir permanentemente',
      danger: true,
      onConfirm() {
        Pondera.Storage.deleteSubject(state, subject.id);
        Pondera.Components.showToast(`"${subject.name}" excluída.`);
        openDashboard();
      }
    });
  }

  function bindDashboardEvents() {
    const main = document.getElementById('app-main');
    if (!main) return;

    main.querySelectorAll('[data-open-subject]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-open-subject');
        openSubject(id);
      });
    });

    main.querySelectorAll('[data-add-subject]').forEach((btn) => {
      btn.addEventListener('click', promptAddSubject);
    });

    const periodPicker = document.getElementById('btn-period-picker');
    if (periodPicker) {
      periodPicker.addEventListener('click', openSettings);
    }
  }

  function bindDetailEvents(subject) {
    const backBtn = document.getElementById('btn-back-dashboard');
    if (backBtn) backBtn.addEventListener('click', openDashboard);

    const editNameBtn = document.getElementById('btn-edit-subject-name');
    if (editNameBtn) editNameBtn.addEventListener('click', () => promptEditSubjectName(subject));

    const deleteTopBtn = document.getElementById('btn-delete-subject-top');
    if (deleteTopBtn) deleteTopBtn.addEventListener('click', () => confirmDeleteSubject(subject));

    const deleteBottomBtn = document.getElementById('btn-delete-subject');
    if (deleteBottomBtn) deleteBottomBtn.addEventListener('click', () => confirmDeleteSubject(subject));

    const clearBtn = document.getElementById('btn-clear-grades');
    if (clearBtn) clearBtn.addEventListener('click', () => confirmClearGrades(subject));

    const inlineFormulaBtn = document.getElementById('btn-inline-formula');
    if (inlineFormulaBtn) {
      inlineFormulaBtn.addEventListener('click', () => Pondera.Components.openFormulaModal());
    }

    const saveBtn = document.getElementById('btn-save-subject');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const ev = Pondera.Math.evaluateSubject(subject.grades);
        Pondera.Storage.saveState(state);
        if (ev.hasCoreErrors || ev.errors.af) {
          Pondera.Components.showToast('Salvo, mas há campos com notas inválidas para revisar.', 'error');
        } else {
          Pondera.Components.showToast(`Alterações de "${subject.name}" salvas.`);
        }
      });
    }

    // Inputs reativos com atualização instantânea e auto-save
    const gradeInputs = document.querySelectorAll('[data-grade-field]');
    gradeInputs.forEach((input) => {
      const field = input.getAttribute('data-grade-field');

      input.addEventListener('input', () => {
        Pondera.Storage.updateSubjectGrade(state, subject.id, field, input.value);
        Pondera.Views.updateSubjectDetailOutputs(subject);
      });

      input.addEventListener('blur', () => {
        const parsed = Pondera.Math.parseGrade(input.value);
        if (parsed.state === 'valid') {
          // Normaliza ponto para vírgula brasileira ao sair do campo
          const formatted = String(input.value).trim().replace('.', ',');
          if (formatted !== input.value) {
            input.value = formatted;
            Pondera.Storage.updateSubjectGrade(state, subject.id, field, formatted);
          }
        }
      });
    });
  }

  function exportBackup() {
    const json = Pondera.Storage.exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pondera-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    Pondera.Components.showToast('Backup JSON exportado.');
  }

  function handleBackupFileChange(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const importedState = Pondera.Storage.parseBackupJson(String(reader.result || ''));
        const pCount = importedState.periods.length;
        const sCount = importedState.subjects.length;

        Pondera.Components.openConfirmModal({
          title: 'Restaurar backup?',
          message: `O arquivo contém ${pCount} ${pCount === 1 ? 'período' : 'períodos'} e ${sCount} ${sCount === 1 ? 'disciplina' : 'disciplinas'}. Os dados atuais deste navegador serão substituídos pelo backup.`,
          confirmText: 'Importar backup',
          onConfirm() {
            state = importedState;
            Pondera.Storage.saveState(state);
            applyTheme(state.theme);
            openDashboard();
            Pondera.Components.showToast('Backup importado com sucesso.');
          }
        });
      } catch (err) {
        Pondera.Components.showToast(err.message || 'Não foi possível importar o arquivo.', 'error');
      }
    };
    reader.onerror = () => {
      Pondera.Components.showToast('Erro ao ler o arquivo selecionado.', 'error');
    };
    reader.readAsText(file, 'utf-8');
  }

  function openSettings() {
    Pondera.Components.openSettingsHistoryModal({
      state,
      canInstallPWA: Boolean(deferredInstallPrompt),
      onSelectPeriod(periodId) {
        Pondera.Storage.setActivePeriod(state, periodId);
        openDashboard();
        const period = state.periods.find((p) => p.id === periodId);
        if (period) {
          Pondera.Components.showToast(`Período ativo: ${period.name}`);
        }
      },
      onCreatePeriod(name) {
        const created = Pondera.Storage.createPeriod(state, name, true);
        Pondera.Components.closeModal();
        openDashboard();
        Pondera.Components.showToast(`Período "${created.name}" criado.`);
      },
      onRenamePeriod(periodId) {
        const period = state.periods.find((p) => p.id === periodId);
        if (!period) return;
        Pondera.Components.openTextPromptModal({
          title: 'Renomear período letivo',
          label: 'Nome do período',
          placeholder: 'Ex.: 2º semestre de 2026',
          initialValue: period.name,
          submitText: 'Salvar',
          onSubmit(newName) {
            Pondera.Storage.renamePeriod(state, periodId, newName);
            render();
            Pondera.Components.showToast('Período renomeado.');
          }
        });
      },
      onDeletePeriod(periodId) {
        const period = state.periods.find((p) => p.id === periodId);
        if (!period) return;
        const count = state.subjects.filter((s) => s.periodId === periodId).length;
        Pondera.Components.openConfirmModal({
          title: 'Excluir período letivo?',
          message: `Deseja excluir "${period.name}"? ${count > 0 ? `As ${count} disciplinas e notas vinculadas a este período também serão apagadas.` : 'Este período não possui disciplinas cadastradas.'}`,
          confirmText: 'Excluir período',
          danger: true,
          onConfirm() {
            Pondera.Storage.deletePeriod(state, periodId);
            openDashboard();
            Pondera.Components.showToast('Período excluído.');
          }
        });
      },
      onExportBackup: exportBackup,
      onTriggerImport() {
        const fileInput = document.getElementById('backup-file-input');
        if (fileInput) fileInput.click();
      },
      async onInstallPWA() {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        try {
          await deferredInstallPrompt.userChoice;
        } finally {
          deferredInstallPrompt = null;
        }
      }
    });
  }

  function setupPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Pondera SW registration skipped:', err);
        });
      });
    }
  }

  function init() {
    state = Pondera.Storage.loadState();
    applyTheme(state.theme);
    initHeaderButtons();

    const fileInput = document.getElementById('backup-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', handleBackupFileChange);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        Pondera.Components.closeModal();
      }
    });

    setupPWA();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
