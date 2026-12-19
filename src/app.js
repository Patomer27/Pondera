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
  let swRegistration = null;
  let waitingServiceWorker = null;
  let updateBannerDismissed = false;
  let isRefreshing = false;
  let installToastShown = false;
  let lastSaveErrorToastAt = 0;

  const SAVE_ERROR_MSG =
    'Não foi possível salvar no dispositivo (armazenamento cheio ou bloqueado). Exporte um backup JSON.';

  function showSaveErrorToast(throttleMs = 0) {
    const now = Date.now();
    if (throttleMs > 0 && now - lastSaveErrorToastAt < throttleMs) return;
    lastSaveErrorToastAt = now;
    Pondera.Components.showToast(SAVE_ERROR_MSG, 'error');
  }

  function checkLastSave(throttleMs = 0) {
    if (typeof Pondera.Storage.getLastSaveSucceeded === 'function' && !Pondera.Storage.getLastSaveSucceeded()) {
      showSaveErrorToast(throttleMs);
      return false;
    }
    return true;
  }

  function isStandaloneMode() {
    return (
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function canShowInstallButton() {
    return Boolean(deferredInstallPrompt) && !isStandaloneMode();
  }

  function applyTheme(themeId) {
    const meta = Pondera.Themes.getThemeMeta(themeId);
    const root = document.documentElement;
    root.setAttribute('data-theme', meta.id);
    // Sincroniza estilos inline do boot anti-flicker para nunca ficar preso no tema anterior
    root.style.backgroundColor = meta.themeColor;
    root.style.colorScheme = meta.mode;

    const themeMeta = document.getElementById('theme-color-meta');
    if (themeMeta) {
      themeMeta.setAttribute('content', meta.themeColor);
    }

    const themeBtn = document.getElementById('btn-theme');
    if (themeBtn) {
      themeBtn.innerHTML = Pondera.Icons.palette;
      themeBtn.title = `Aparência e temas (${meta.name})`;
      themeBtn.setAttribute('aria-label', `Aparência e temas — atual: ${meta.name}`);
    }
  }

  function handleSelectTheme(themeId) {
    const resolved = Pondera.Storage.setTheme(state, themeId);
    applyTheme(resolved);
  }

  function openThemePicker() {
    Pondera.Components.openThemePickerModal({
      activeThemeId: state.theme,
      onSelectTheme: handleSelectTheme
    });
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

    themeBtn.addEventListener('click', openThemePicker);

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
        Pondera.Views.updateSubjectDetailOutputs(subject, state.preferences);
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
        if (checkLastSave()) {
          Pondera.Components.showToast(`"${created.name}" adicionada.`);
        }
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
        if (checkLastSave()) {
          Pondera.Components.showToast('Nome atualizado.');
        }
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
        if (checkLastSave()) {
          Pondera.Components.showToast('Notas limpas com sucesso.');
        }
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
        if (checkLastSave()) {
          Pondera.Components.showToast(`"${subject.name}" excluída.`);
        }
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
      periodPicker.addEventListener('click', openPeriods);
    }

    const copySummaryBtn = document.getElementById('btn-copy-summary');
    if (copySummaryBtn) {
      copySummaryBtn.addEventListener('click', copySemesterSummary);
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
        const ev = Pondera.Math.evaluateSubject(subject.grades, subject.stageConfig);
        const saved = Pondera.Storage.saveState(state);
        if (!saved) {
          showSaveErrorToast();
          return;
        }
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
        checkLastSave(2500);
        Pondera.Views.updateSubjectDetailOutputs(subject, state.preferences);
      });

      input.addEventListener('blur', () => {
        const parsed = Pondera.Math.parseGrade(input.value);
        if (parsed.state === 'valid') {
          // Normaliza ponto para vírgula brasileira ao sair do campo
          const formatted = String(input.value).trim().replace('.', ',');
          if (formatted !== input.value) {
            input.value = formatted;
            Pondera.Storage.updateSubjectGrade(state, subject.id, field, formatted);
            checkLastSave(2500);
          }
        }
      });
    });

    // Inputs reativos das etapas personalizadas (avaliações com peso customizado)
    document.querySelectorAll('[data-stage-item-stage]').forEach((input) => {
      const stageKey = input.getAttribute('data-stage-item-stage');
      const itemId = input.getAttribute('data-stage-item-id');

      input.addEventListener('input', () => {
        Pondera.Storage.updateSubjectStageItemValue(state, subject.id, stageKey, itemId, input.value);
        checkLastSave(2500);
        Pondera.Views.updateSubjectDetailOutputs(subject, state.preferences);
      });

      input.addEventListener('blur', () => {
        const parsed = Pondera.Math.parseGrade(input.value);
        if (parsed.state === 'valid') {
          const formatted = String(input.value).trim().replace('.', ',');
          if (formatted !== input.value) {
            input.value = formatted;
            Pondera.Storage.updateSubjectStageItemValue(state, subject.id, stageKey, itemId, formatted);
            checkLastSave(2500);
          }
        }
      });
    });

    // Inputs reativos de ponto extra (bônus / ATEX)
    document.querySelectorAll('[data-stage-bonus]').forEach((input) => {
      const stageKey = input.getAttribute('data-stage-bonus');

      input.addEventListener('input', () => {
        Pondera.Storage.updateSubjectStageBonusValue(state, subject.id, stageKey, input.value);
        checkLastSave(2500);
        Pondera.Views.updateSubjectDetailOutputs(subject, state.preferences);
      });

      input.addEventListener('blur', () => {
        const parsed = Pondera.Math.parseGrade(input.value);
        if (parsed.state === 'valid') {
          const formatted = String(input.value).trim().replace('.', ',');
          if (formatted !== input.value) {
            input.value = formatted;
            Pondera.Storage.updateSubjectStageBonusValue(state, subject.id, stageKey, formatted);
            checkLastSave(2500);
          }
        }
      });
    });

    // Botões de personalização independente das etapas N1 e N2
    document.querySelectorAll('[data-customize-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stageKey = btn.getAttribute('data-customize-stage');
        const stageName = stageKey === 'n1' ? 'N1' : 'N2';
        Pondera.Components.openStageCustomizeModal({
          stageKey,
          stageName,
          subject,
          onApply(cfg) {
            Pondera.Storage.updateSubjectStageConfig(state, subject.id, stageKey, cfg);
            render();
            if (checkLastSave()) {
              Pondera.Components.showToast(`Etapa ${stageName} personalizada.`);
            }
          },
          onRestoreDefault() {
            Pondera.Storage.updateSubjectStageConfig(state, subject.id, stageKey, null);
            render();
            if (checkLastSave()) {
              Pondera.Components.showToast(`Etapa ${stageName} restaurada para o padrão.`);
            }
          }
        });
      });
    });

    // Controles de Frequência e faltas
    const workloadInput = document.getElementById('input-workload');
    const limitPctInput = document.getElementById('input-absenceLimitPct');

    if (workloadInput) {
      workloadInput.addEventListener('input', () => {
        const rawVal = workloadInput.value.trim();
        if (rawVal === '') {
          Pondera.Storage.updateSubjectAttendance(state, subject.id, { workload: null });
          checkLastSave(2500);
          Pondera.Views.updateAttendanceOutputs(subject);
          return;
        }
        const check = Pondera.Math.evaluateAttendance({
          workload: rawVal,
          absenceLimitPct: limitPctInput ? limitPctInput.value : subject.absenceLimitPct,
          absences: subject.absences
        });
        if (!check.workloadError && check.workload !== null) {
          Pondera.Storage.updateSubjectAttendance(state, subject.id, { workload: check.workload });
          checkLastSave(2500);
        }
        Pondera.Views.updateAttendanceOutputs(subject, {
          workload: rawVal,
          absenceLimitPct: limitPctInput ? limitPctInput.value : subject.absenceLimitPct
        });
      });

      workloadInput.addEventListener('blur', () => {
        const rawVal = workloadInput.value.trim();
        if (rawVal === '') {
          Pondera.Views.updateAttendanceOutputs(subject);
          return;
        }
        const check = Pondera.Math.evaluateAttendance({
          workload: rawVal,
          absenceLimitPct: subject.absenceLimitPct,
          absences: subject.absences
        });
        if (check.workloadError || check.workload === null) {
          workloadInput.value =
            subject.workload !== null && subject.workload !== undefined ? String(subject.workload) : '';
          Pondera.Views.updateAttendanceOutputs(subject);
        }
      });
    }

    if (limitPctInput) {
      limitPctInput.addEventListener('input', () => {
        const rawPct = limitPctInput.value.trim();
        const check = Pondera.Math.evaluateAttendance({
          workload: workloadInput ? workloadInput.value : subject.workload,
          absenceLimitPct: rawPct,
          absences: subject.absences
        });
        if (rawPct !== '' && !check.limitPctError) {
          Pondera.Storage.updateSubjectAttendance(state, subject.id, {
            absenceLimitPct: check.absenceLimitPct
          });
          checkLastSave(2500);
        }
        Pondera.Views.updateAttendanceOutputs(subject, {
          workload: workloadInput ? workloadInput.value : subject.workload,
          absenceLimitPct: rawPct
        });
      });

      limitPctInput.addEventListener('blur', () => {
        const rawPct = limitPctInput.value.trim();
        const check = Pondera.Math.evaluateAttendance({
          workload: subject.workload,
          absenceLimitPct: rawPct,
          absences: subject.absences
        });
        if (rawPct === '' || check.limitPctError) {
          limitPctInput.value = String(subject.absenceLimitPct).replace('.', ',');
          Pondera.Views.updateAttendanceOutputs(subject);
        } else {
          const normalizedDisplay = String(check.absenceLimitPct).replace('.', ',');
          limitPctInput.value = normalizedDisplay;
        }
      });
    }

    document.querySelectorAll('[data-workload-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = Number(chip.getAttribute('data-workload-preset'));
        if (workloadInput) workloadInput.value = String(preset);
        Pondera.Storage.updateSubjectAttendance(state, subject.id, { workload: preset });
        checkLastSave(2500);
        Pondera.Views.updateAttendanceOutputs(subject);
      });
    });

    const adjustAbsences = (delta) => {
      const next = Math.max(0, (subject.absences || 0) + delta);
      Pondera.Storage.updateSubjectAttendance(state, subject.id, { absences: next });
      checkLastSave(2500);
      Pondera.Views.updateAttendanceOutputs(subject);
    };

    const minusBtn = document.getElementById('btn-abs-minus');
    const plus1Btn = document.getElementById('btn-abs-plus1');
    const plus2Btn = document.getElementById('btn-abs-plus2');
    const resetAbsBtn = document.getElementById('btn-abs-reset');

    if (minusBtn) minusBtn.addEventListener('click', () => adjustAbsences(-1));
    if (plus1Btn) plus1Btn.addEventListener('click', () => adjustAbsences(1));
    if (plus2Btn) plus2Btn.addEventListener('click', () => adjustAbsences(2));

    if (resetAbsBtn) {
      resetAbsBtn.addEventListener('click', () => {
        Pondera.Components.openConfirmModal({
          title: 'Zerar faltas?',
          message: `Deseja zerar o contador de faltas de "${subject.name}"? A carga horária e as notas serão mantidas.`,
          confirmText: 'Zerar faltas',
          danger: true,
          onConfirm() {
            Pondera.Storage.resetSubjectAbsences(state, subject.id);
            Pondera.Views.updateAttendanceOutputs(subject);
            if (checkLastSave()) {
              Pondera.Components.showToast('Contador de faltas zerado.');
            }
          }
        });
      });
    }

    // Anotação curta por disciplina (auto-save + contador X/300)
    const noteInput = document.getElementById('input-subject-note');
    const noteCounter = document.getElementById('out-note-counter');
    if (noteInput) {
      noteInput.addEventListener('input', () => {
        const val = noteInput.value.slice(0, 300);
        if (val !== noteInput.value) noteInput.value = val;
        Pondera.Storage.updateSubjectNote(state, subject.id, val);
        checkLastSave(2500);
        if (noteCounter) noteCounter.textContent = `${val.length}/300`;
      });
    }
  }

  function exportBackup() {
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    Pondera.Storage.setLastBackupAt(state, nowIso);
    const json = Pondera.Storage.exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
    const link = document.createElement('a');
    link.href = url;
    link.download = `pondera-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const lastBackupEl = document.getElementById('out-last-backup');
    if (lastBackupEl) {
      lastBackupEl.textContent = Pondera.Math.formatLastBackupLabel(state.lastBackupAt);
    }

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
            const preservedLastBackup = state.lastBackupAt;
            state = importedState;
            if (!state.lastBackupAt && preservedLastBackup) {
              state.lastBackupAt = preservedLastBackup;
            }
            const saved = Pondera.Storage.saveState(state);
            applyTheme(state.theme);
            openDashboard();
            if (!saved) {
              showSaveErrorToast();
            } else {
              Pondera.Components.showToast('Backup importado com sucesso.');
            }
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

  function queryActiveCacheVersion() {
    const fallback = Pondera.Meta ? Pondera.Meta.CACHE_VERSION : '';
    if (
      !('serviceWorker' in navigator) ||
      !navigator.serviceWorker.controller ||
      typeof MessageChannel === 'undefined'
    ) {
      return Promise.resolve(fallback);
    }

    return new Promise((resolve) => {
      let settled = false;
      const done = (value) => {
        if (settled) return;
        settled = true;
        resolve(value || fallback);
      };

      const timer = setTimeout(() => done(fallback), 400);
      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          const cacheName = event.data && event.data.cacheName;
          done(cacheName || fallback);
        };
        navigator.serviceWorker.controller.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
      } catch (_err) {
        clearTimeout(timer);
        done(fallback);
      }
    });
  }

  function copyTextFallback(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_e) {
      ok = false;
    }
    textarea.remove();
    return ok;
  }

  async function shareApp() {
    const shareUrl = Pondera.Meta ? Pondera.Meta.APP_URL : 'https://patomer27.github.io/pondera/';
    const sharePayload = {
      title: 'Pondera',
      text: 'Acompanhe notas e faltas do IFCE com arredondamento fiel ao Q-Acadêmico.',
      url: shareUrl
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(sharePayload);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(shareUrl);
        Pondera.Components.showToast('Link copiado!');
        return;
      } catch (_err) {
        // segue para fallback
      }
    }

    if (copyTextFallback(shareUrl)) {
      Pondera.Components.showToast('Link copiado!');
    } else {
      Pondera.Components.showToast('Não foi possível copiar o link.', 'error');
    }
  }

  function confirmResetAppStep2() {
    Pondera.Components.openConfirmModal({
      title: 'Confirmação final (2/2)',
      message:
        'Esta ação é permanente e não pode ser desfeita neste dispositivo. Todos os dados salvos serão apagados e o aplicativo será reiniciado limpo.',
      cancelText: 'Cancelar',
      confirmText: 'Apagar tudo permanentemente',
      danger: true,
      onConfirm() {
        Pondera.Storage.resetAllData();
        window.location.reload();
      }
    });
  }

  function confirmResetAppStep1() {
    Pondera.Components.openConfirmModal({
      title: 'Resetar todo o app? (1/2)',
      message:
        'Isso vai apagar todos os períodos letivos, disciplinas, notas, faltas e preferências salvos neste dispositivo. Recomendamos exportar um backup em JSON antes de continuar.',
      cancelText: 'Cancelar',
      confirmText: 'Continuar',
      danger: true,
      onConfirm() {
        confirmResetAppStep2();
      }
    });
  }

  function openPeriods() {
    Pondera.Components.openPeriodsModal({
      state,
      onSelectPeriod(periodId) {
        Pondera.Storage.setActivePeriod(state, periodId);
        openDashboard();
        const period = state.periods.find((p) => p.id === periodId);
        if (period && checkLastSave()) {
          Pondera.Components.showToast(`Período ativo: ${period.name}`);
        }
      },
      onCreatePeriod(termInput) {
        const created = Pondera.Storage.createPeriod(state, termInput, true);
        Pondera.Components.closeModal();
        openDashboard();
        if (checkLastSave()) {
          Pondera.Components.showToast(`Período "${created.name}" criado.`);
        }
      },
      onEditPeriod(periodId) {
        const period = state.periods.find((p) => p.id === periodId);
        if (!period) return;
        const parsed = Pondera.Math.parsePeriodTerm(period);
        const now = new Date();
        const initialSemester = parsed ? parsed.semester : now.getMonth() < 6 ? 1 : 2;
        const initialYear = parsed ? parsed.year : now.getFullYear();

        Pondera.Components.openPeriodTermModal({
          title: 'Editar período letivo',
          initialSemester,
          initialYear,
          submitText: 'Salvar',
          onSubmit(term) {
            Pondera.Storage.updatePeriodTerm(state, periodId, term);
            render();
            if (checkLastSave()) {
              Pondera.Components.showToast('Período atualizado.');
            }
          }
        });
      },
      onChangePeriodSort(patch) {
        Pondera.Storage.updatePreferences(state, patch);
        checkLastSave(2500);
      },
      onDeletePeriod(periodId) {
        const period = state.periods.find((p) => p.id === periodId);
        if (!period) return;
        const count = state.subjects.filter((s) => s.periodId === periodId).length;
        const countMsg =
          count === 1
            ? 'A 1 disciplina e notas vinculadas a este período também serão apagadas.'
            : count > 1
            ? `As ${count} disciplinas e notas vinculadas a este período também serão apagadas.`
            : 'Este período não possui disciplinas cadastradas.';
        Pondera.Components.openConfirmModal({
          title: 'Excluir período letivo?',
          message: `Deseja excluir "${period.name}"? ${countMsg}`,
          confirmText: 'Excluir período',
          danger: true,
          onConfirm() {
            Pondera.Storage.deletePeriod(state, periodId);
            openDashboard();
            if (checkLastSave()) {
              Pondera.Components.showToast('Período excluído.');
            }
          }
        });
      }
    });
  }

  async function copySemesterSummary() {
    const activePeriod =
      state.periods.find((p) => p.id === state.activePeriodId) || state.periods[0];
    const periodSubjects = state.subjects.filter((s) => s.periodId === activePeriod.id);

    if (periodSubjects.length === 0) {
      Pondera.Components.showToast('Nenhuma disciplina neste período para copiar.', 'error');
      return;
    }

    const sortMode = (state.preferences && state.preferences.subjectSort) || 'created';
    const text = Pondera.Math.formatSemesterSummaryText(activePeriod.name, periodSubjects, sortMode);

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        Pondera.Components.showToast('Resumo copiado!');
        return;
      } catch (_err) {
        // segue para fallback
      }
    }

    if (copyTextFallback(text)) {
      Pondera.Components.showToast('Resumo copiado!');
    } else {
      Pondera.Components.showToast('Não foi possível copiar o resumo.', 'error');
    }
  }

  async function checkForAppUpdate(btn, statusEl) {
    const setStatus = (msg) => {
      if (!statusEl) return;
      if (msg) {
        statusEl.hidden = false;
        statusEl.textContent = msg;
      } else {
        statusEl.hidden = true;
        statusEl.textContent = '';
      }
    };

    if (!('serviceWorker' in navigator) || !swRegistration) {
      setStatus('Atualização automática indisponível neste navegador');
      return;
    }

    const existingWaiting = swRegistration.waiting || waitingServiceWorker;
    if (existingWaiting && navigator.serviceWorker.controller) {
      updateBannerDismissed = false;
      showUpdateBanner(existingWaiting);
      setStatus('Nova versão pronta — clique em Recarregar');
      return;
    }

    const labelSpan = btn ? btn.querySelector('span') : null;
    if (btn) btn.disabled = true;
    if (labelSpan) labelSpan.textContent = 'Verificando...';
    setStatus('');

    try {
      await swRegistration.update();

      const waitingNow = swRegistration.waiting || waitingServiceWorker;
      if (waitingNow && navigator.serviceWorker.controller) {
        updateBannerDismissed = false;
        showUpdateBanner(waitingNow);
        setStatus('Nova versão disponível');
        return;
      }

      const installing = swRegistration.installing;
      if (installing) {
        const installed = await new Promise((resolve) => {
          let settled = false;
          const finish = (val) => {
            if (settled) return;
            settled = true;
            resolve(val);
          };
          const timer = setTimeout(() => finish(false), 4000);
          if (installing.state === 'installed') {
            clearTimeout(timer);
            return finish(true);
          }
          if (installing.state === 'redundant') {
            clearTimeout(timer);
            return finish(false);
          }
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed') {
              clearTimeout(timer);
              finish(true);
            } else if (installing.state === 'redundant') {
              clearTimeout(timer);
              finish(false);
            }
          });
        });

        if (installed && navigator.serviceWorker.controller) {
          updateBannerDismissed = false;
          showUpdateBanner(swRegistration.waiting || installing);
          setStatus('Nova versão disponível');
          return;
        }
      }

      setStatus('Você já está na última versão');
    } catch (_err) {
      setStatus('Sem conexão para verificar agora');
    } finally {
      if (btn) btn.disabled = false;
      if (labelSpan) labelSpan.textContent = 'Verificar atualização';
    }
  }

  async function triggerInstallPWA() {
    if (!deferredInstallPrompt) return;
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    const wrap = document.getElementById('wrap-pwa-install');
    if (wrap) wrap.hidden = true;

    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted' && !installToastShown) {
        installToastShown = true;
        Pondera.Components.showToast('App instalado!');
      }
    } catch (_err) {
      // ignora cancelamento/erro do prompt nativo
    }
  }

  function handleUpdatePreferences(patch) {
    Pondera.Storage.updatePreferences(state, patch);
    checkLastSave(2500);
    if (Object.prototype.hasOwnProperty.call(patch, 'showExactDetails') && currentView === 'detail' && activeSubjectId) {
      const subject = state.subjects.find((s) => s.id === activeSubjectId);
      if (subject) {
        Pondera.Views.updateSubjectDetailOutputs(subject, state.preferences);
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'subjectSort') && currentView === 'dashboard') {
      render();
    }
  }

  function openSettings() {
    const appVersion = Pondera.Meta ? Pondera.Meta.APP_VERSION : '1.16.0';
    const fallbackCache = Pondera.Meta ? Pondera.Meta.CACHE_VERSION : 'pondera-cache-v16';
    const repoUrl = Pondera.Meta ? Pondera.Meta.REPO_URL : 'https://github.com/Patomer27/pondera';

    Pondera.Components.openSettingsModal({
      state,
      canInstallPWA: canShowInstallButton(),
      appVersion,
      cacheName: fallbackCache,
      repoUrl,
      onExportBackup: exportBackup,
      onTriggerImport() {
        const fileInput = document.getElementById('backup-file-input');
        if (fileInput) fileInput.click();
      },
      onUpdatePreferences: handleUpdatePreferences,
      onCheckForUpdate: checkForAppUpdate,
      onShareApp: shareApp,
      onInstallPWA: triggerInstallPWA,
      onRequestResetApp: confirmResetAppStep1
    });

    queryActiveCacheVersion().then((activeCache) => {
      const cacheEl = document.getElementById('out-app-cache-version');
      if (cacheEl && activeCache) {
        cacheEl.textContent = Pondera.Components.formatCacheShortLabel(activeCache);
        cacheEl.title = activeCache;
      }
    });
  }

  function showUpdateBanner(worker) {
    if (!worker || !navigator.serviceWorker.controller || updateBannerDismissed) return;
    waitingServiceWorker = worker;
    const banner = document.getElementById('update-banner');
    if (banner) {
      banner.hidden = false;
      document.body.classList.add('has-update-banner');
    }
  }

  function hideUpdateBanner() {
    const banner = document.getElementById('update-banner');
    if (banner) {
      banner.hidden = true;
      document.body.classList.remove('has-update-banner');
    }
  }

  function initUpdateBannerControls() {
    const reloadBtn = document.getElementById('btn-sw-reload');
    const dismissBtn = document.getElementById('btn-sw-dismiss');

    if (reloadBtn) {
      reloadBtn.addEventListener('click', () => {
        if (waitingServiceWorker) {
          waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
        } else {
          window.location.reload();
        }
      });
    }

    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        updateBannerDismissed = true;
        hideUpdateBanner();
      });
    }
  }

  function setupPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const wrap = document.getElementById('wrap-pwa-install');
      if (wrap) wrap.hidden = !canShowInstallButton();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      const wrap = document.getElementById('wrap-pwa-install');
      if (wrap) wrap.hidden = true;
      if (!installToastShown) {
        installToastShown = true;
        Pondera.Components.showToast('App instalado!');
      }
    });

    initUpdateBannerControls();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (isRefreshing) return;
        isRefreshing = true;
        window.location.reload();
      });

      const registerSW = () => {
        navigator.serviceWorker
          .register('./sw.js')
          .then((registration) => {
            swRegistration = registration;

            if (registration.waiting && navigator.serviceWorker.controller) {
              showUpdateBanner(registration.waiting);
            }

            registration.addEventListener('updatefound', () => {
              const newWorker = registration.installing;
              if (!newWorker) return;
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  showUpdateBanner(newWorker);
                }
              });
            });

            document.addEventListener('visibilitychange', () => {
              if (document.visibilityState === 'visible') {
                registration.update().catch(() => {});
              }
            });
          })
          .catch((err) => {
            console.warn('Pondera SW registration skipped:', err);
          });
      };

      if (document.readyState === 'complete') {
        registerSW();
      } else {
        window.addEventListener('load', registerSW);
      }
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

    // Libera transições CSS após a primeira pintura (evita crossfade/flicker no boot)
    const releaseBootLock = () => {
      document.documentElement.removeAttribute('data-theme-booting');
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        requestAnimationFrame(releaseBootLock);
      });
    }
    setTimeout(releaseBootLock, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
