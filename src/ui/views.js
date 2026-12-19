/**
 * Pondera — Renderizadores de Telas (Minhas Disciplinas e Tela Individual da Disciplina)
 */
(function (global) {
  'use strict';

  const Pondera = (global.Pondera = global.Pondera || {});

  function getCardBadgeMeta(evaluation) {
    // Se está parcial (1 a 3 notas), exibe a situação parcial ao vivo no card
    if (evaluation.statusCode === 'partial' && evaluation.partial) {
      return {
        badgeClass: evaluation.partial.situacaoParcialCode,
        label: evaluation.partial.situacaoParcialCardLabel
      };
    }
    // Se já fez a AF e tem MF, reflete o resultado final claramente sem confundir MS com MF
    if (evaluation.needsAF && evaluation.finalStatusCode === 'approved_af') {
      return { badgeClass: 'approved', label: 'Aprovado na AF' };
    }
    if (evaluation.needsAF && evaluation.finalStatusCode === 'failed_af') {
      return { badgeClass: 'failed', label: 'Reprovado na AF' };
    }
    return {
      badgeClass: evaluation.statusCode,
      label: evaluation.statusShortLabel
    };
  }

  /**
   * Renderiza a tela principal "Minhas Disciplinas"
   */
  function renderDashboard(state) {
    const { escapeHtml } = Pondera.Components;
    const { evaluateSubject, evaluateAttendance, summarizeSubjects, sortSubjects, formatGrade } = Pondera.Math;
    const icons = Pondera.Icons;

    const activePeriod =
      state.periods.find((p) => p.id === state.activePeriodId) || state.periods[0];
    const rawPeriodSubjects = state.subjects.filter((s) => s.periodId === activePeriod.id);
    const sortMode = (state.preferences && state.preferences.subjectSort) || 'created';
    const periodSubjects = sortSubjects(rawPeriodSubjects, sortMode);
    const summary = summarizeSubjects(periodSubjects);

    const cardsHtml = periodSubjects
      .map((subject) => {
        const ev = evaluateSubject(subject.grades, subject.stageConfig);
        const att = evaluateAttendance(subject);
        const badge = getCardBadgeMeta(ev);
        const attTagHtml =
          att.configured && att.cardTag
            ? `<span class="att-card-tag att-card-tag--${att.tone}">${escapeHtml(att.cardTag)}</span>`
            : '';
        const trimmedNote = typeof subject.note === 'string' ? subject.note.trim() : '';
        const notePreviewHtml = trimmedNote
          ? `
            <div class="subject-card-note">
              ${icons.note}
              <span class="subject-card-note-text">${escapeHtml(trimmedNote)}</span>
            </div>
          `
          : '';

        const isPartial = ev.statusCode === 'partial' && ev.partial;
        const scoreDisplay =
          ev.ms !== null
            ? formatGrade(ev.ms)
            : isPartial
            ? formatGrade(ev.partial.msParcial)
            : '—';
        let scoreCaption = 'Média semestral';
        if (isPartial) {
          scoreCaption = `Parcial • máx. ${formatGrade(ev.partial.msMaxima)}`;
        } else if (ev.ms === null) {
          scoreCaption = ev.statusCode === 'invalid' ? 'Nota inválida' : 'Sem MS';
        } else if (ev.needsAF && ev.mf !== null) {
          scoreCaption = `MS • MF: ${formatGrade(ev.mf)}`;
        } else if (ev.needsAF && ev.requiredAF) {
          scoreCaption = `AF mín.: ${formatGrade(ev.requiredAF.clamped)}`;
        }

        const evalProgressLabel = isPartial
          ? ev.partial.missingCount === 1
            ? `${ev.filledCount}/${ev.totalEvaluations} • Falta: ${ev.partial.missingLabels[0]}`
            : `${ev.filledCount}/${ev.totalEvaluations} • Faltam ${ev.partial.missingCount}`
          : ev.statusCode === 'pending'
          ? `0/${ev.totalEvaluations} • Faltam ${ev.totalEvaluations} avaliações`
          : `${ev.filledCount}/${ev.totalEvaluations} avaliações`;

        const statuses = Array.isArray(ev.evaluationStatuses) ? ev.evaluationStatuses : [];
        const segmentsHtml = statuses
          .map((st) => {
            if (st === 'invalid') return '<span class="eval-segment is-invalid"></span>';
            if (st === 'valid') return '<span class="eval-segment is-filled"></span>';
            return '<span class="eval-segment"></span>';
          })
          .join('');

        return `
          <button type="button" class="subject-card" data-open-subject="${escapeHtml(subject.id)}">
            <div class="subject-card-top">
              <div class="subject-card-title-wrap">
                <h3 class="subject-card-name">${escapeHtml(subject.name)}</h3>
                <div class="subject-card-badges">
                  <span class="status-badge status-badge--${badge.badgeClass}">
                    <span class="status-dot"></span>
                    ${escapeHtml(badge.label)}
                  </span>
                  ${attTagHtml}
                </div>
              </div>
              <div class="subject-card-score">
                <span class="subject-score-num subject-score-num--${badge.badgeClass}">${scoreDisplay}</span>
                <span class="subject-score-caption">${escapeHtml(scoreCaption)}</span>
              </div>
            </div>

            ${notePreviewHtml}

            <div class="subject-card-meta">
              <div class="eval-progress">
                <div class="eval-segments" aria-hidden="true">${segmentsHtml}</div>
                <span class="eval-progress-text">${escapeHtml(evalProgressLabel)}</span>
              </div>
              <span class="subject-card-arrow">
                <span>Abrir</span>
                ${icons.chevronRight}
              </span>
            </div>
          </button>
        `;
      })
      .join('');

    const listBodyHtml =
      periodSubjects.length > 0
        ? `<div class="subject-list">${cardsHtml}</div>`
        : `
          <div class="empty-state">
            <div class="empty-state-icon">${icons.book}</div>
            <h3>Nenhuma disciplina cadastrada</h3>
            <p>
              Adicione suas matérias de <strong>${escapeHtml(activePeriod.name)}</strong> para calcular automaticamente N1, N2, Média Semestral e Avaliação Final.
            </p>
            <div class="empty-state-actions">
              <button type="button" class="btn btn-primary" data-add-subject>
                ${icons.plus}
                <span>Adicionar disciplina</span>
              </button>
            </div>
          </div>
        `;

    const pendingNote =
      summary.pending > 0
        ? `<span class="section-subtitle">${summary.pending} ${summary.pending === 1 ? 'pendente' : 'pendentes'}</span>`
        : '';

    return `
      <section aria-label="Período letivo atual">
        <div class="period-bar">
          <button type="button" class="period-selector-btn" id="btn-period-picker" aria-label="Trocar período letivo">
            ${icons.calendar}
            <span class="period-selector-label">${escapeHtml(activePeriod.name)}</span>
            <span class="period-selector-chevron">${icons.chevronDown}</span>
          </button>
          <span class="period-count-pill">${state.periods.length} ${state.periods.length === 1 ? 'período' : 'períodos'}</span>
        </div>
      </section>

      <section aria-label="Resumo acadêmico">
        <div class="summary-grid">
          <div class="summary-card summary-card--total">
            <span class="summary-value">${summary.total}</span>
            <span class="summary-label">Disciplinas</span>
          </div>
          <div class="summary-card summary-card--approved">
            <span class="summary-value">${summary.approved}</span>
            <span class="summary-label">Aprovadas</span>
          </div>
          <div class="summary-card summary-card--af">
            <span class="summary-value">${summary.finalExam}</span>
            <span class="summary-label">Em AF</span>
          </div>
          <div class="summary-card summary-card--failed">
            <span class="summary-value">${summary.failed}</span>
            <span class="summary-label">Reprovadas</span>
          </div>
        </div>
      </section>

      <section aria-label="Lista de disciplinas">
        <div class="section-header">
          <div>
            <h1 class="section-title">Minhas Disciplinas</h1>
            ${pendingNote}
          </div>
          <div class="section-header-actions">
            <button
              type="button"
              class="btn btn-secondary btn-copy-summary"
              id="btn-copy-summary"
              title="Copiar resumo do semestre"
              ${periodSubjects.length === 0 ? 'disabled' : ''}
            >
              ${icons.copy}
              <span>Copiar resumo</span>
            </button>
            ${
              periodSubjects.length > 0
                ? `<button type="button" class="btn btn-primary btn-sm" data-add-subject>${icons.plus}<span>Nova</span></button>`
                : ''
            }
          </div>
        </div>
        ${listBodyHtml}
      </section>

      ${
        periodSubjects.length > 0
          ? `
            <div class="fab-wrap">
              <button type="button" class="fab-btn" data-add-subject aria-label="Adicionar nova disciplina">
                ${icons.plus}
                <span>Disciplina</span>
              </button>
            </div>
          `
          : ''
      }
    `;
  }

  function renderStageCardHtml(stageKey, stageTitle, weightLabel, stageSpec, subject) {
    const { escapeHtml } = Pondera.Components;
    const { formatGrade, formatWeight } = Pondera.Math;
    const icons = Pondera.Icons;
    const isCustom = Boolean(stageSpec && stageSpec.isCustom);

    let inputsHtml = '';
    if (!isCustom) {
      const av1Field = `${stageKey}Av1`;
      const av2Field = `${stageKey}Av2`;
      const av1Placeholder = stageKey === 'n1' ? 'Ex.: 5,6' : 'Ex.: 10,0';
      const av2Placeholder = stageKey === 'n1' ? 'Ex.: 7,0' : 'Ex.: 5,0';
      inputsHtml = `
        <div class="inputs-grid">
          <div class="field-group">
            <label class="field-label" for="input-${av1Field}">
              <span>AV1</span>
              <span class="field-hint">0 a 10</span>
            </label>
            <input
              type="text"
              inputmode="decimal"
              id="input-${av1Field}"
              data-grade-field="${av1Field}"
              class="grade-input"
              placeholder="${av1Placeholder}"
              value="${escapeHtml(subject.grades[av1Field])}"
              autocomplete="off"
            >
            <div class="field-error" id="err-${av1Field}"></div>
          </div>

          <div class="field-group">
            <label class="field-label" for="input-${av2Field}">
              <span>AV2</span>
              <span class="field-hint">0 a 10</span>
            </label>
            <input
              type="text"
              inputmode="decimal"
              id="input-${av2Field}"
              data-grade-field="${av2Field}"
              class="grade-input"
              placeholder="${av2Placeholder}"
              value="${escapeHtml(subject.grades[av2Field])}"
              autocomplete="off"
            >
            <div class="field-error" id="err-${av2Field}"></div>
          </div>
        </div>
      `;
    } else {
      const rawStage = subject.stageConfig && subject.stageConfig[stageKey];
      const rawItems = rawStage && Array.isArray(rawStage.items) ? rawStage.items : [];
      const itemsHtml = stageSpec.items
        .map((it, idx) => {
          const rawVal = rawItems[idx] ? rawItems[idx].value : '';
          const weightText = formatWeight(it.weight);
          return `
            <div class="field-group">
              <label class="field-label" for="input-stage-${stageKey}-${idx}">
                <span class="stage-item-label-name">${escapeHtml(it.name)}</span>
                <span class="field-weight-badge">peso ${escapeHtml(weightText)}</span>
              </label>
              <input
                type="text"
                inputmode="decimal"
                id="input-stage-${stageKey}-${idx}"
                data-stage-item-stage="${stageKey}"
                data-stage-item-id="${escapeHtml(it.id)}"
                class="grade-input"
                placeholder="0 a 10"
                value="${escapeHtml(rawVal)}"
                autocomplete="off"
              >
              <div class="field-error" id="err-stage-${stageKey}-${idx}"></div>
            </div>
          `;
        })
        .join('');

      const bonusHtml =
        stageSpec.bonus && stageSpec.bonus.enabled
          ? `
            <div class="stage-bonus-box">
              <div class="field-group">
                <label class="field-label" for="input-bonus-${stageKey}">
                  <span class="stage-bonus-label-text">
                    <span>${escapeHtml(stageSpec.bonus.name)}</span>
                    <span class="stage-bonus-tag">+ na média</span>
                  </span>
                  <span class="field-hint">0 a 10</span>
                </label>
                <input
                  type="text"
                  inputmode="decimal"
                  id="input-bonus-${stageKey}"
                  data-stage-bonus="${stageKey}"
                  class="grade-input"
                  placeholder="Ex.: 1,0"
                  value="${escapeHtml(rawStage && rawStage.bonus ? rawStage.bonus.value : '')}"
                  autocomplete="off"
                >
                <div class="field-error" id="err-bonus-${stageKey}"></div>
              </div>
            </div>
          `
          : '';

      inputsHtml = `
        <div class="inputs-grid ${stageSpec.items.length === 1 ? 'inputs-grid--single' : ''}">
          ${itemsHtml}
        </div>
        ${bonusHtml}
      `;
    }

    const avgDisplay =
      stageSpec.rounded !== null
        ? formatGrade(stageSpec.rounded)
        : isCustom && stageSpec.partialRounded !== null
        ? formatGrade(stageSpec.partialRounded)
        : '—';

    return `
      <section class="card" id="card-stage-${stageKey}" aria-label="${stageTitle} com ${weightLabel.toLowerCase()}">
        <div class="card-head">
          <div class="card-title-group">
            <h2 class="card-title">${stageTitle}</h2>
            <span class="weight-pill">${weightLabel}</span>
            ${isCustom ? '<span class="custom-stage-pill">Personalizada</span>' : ''}
          </div>
          <div class="stage-avg-chip">
            <span class="stage-avg-label">Média ${stageKey.toUpperCase()}</span>
            <span class="stage-avg-value" id="out-${stageKey}-avg">${avgDisplay}</span>
            <span class="exact-note exact-note--stage" id="out-${stageKey}-partial-tag" hidden>(parcial)</span>
            <span class="exact-note exact-note--stage" id="out-${stageKey}-exact" hidden></span>
            <span class="stage-capped-pill" id="out-${stageKey}-capped" hidden>Limitada a 10,0</span>
          </div>
        </div>

        ${inputsHtml}

        <div class="stage-formula-line" id="out-${stageKey}-formula" ${isCustom ? '' : 'hidden'}></div>
        <div class="stage-target-hint" id="out-${stageKey}-stage-target" hidden></div>

        <div class="stage-card-footer">
          <button
            type="button"
            class="btn btn-ghost btn-xs stage-customize-btn"
            id="btn-customize-${stageKey}"
            data-customize-stage="${stageKey}"
          >
            ${icons.edit}
            <span>${isCustom ? 'Editar etapa' : 'Personalizar etapa'}</span>
          </button>
        </div>
      </section>
    `;
  }

  /**
   * Renderiza a tela individual da disciplina (com campos reativos que preservam o foco).
   */
  function renderSubjectDetail(state, subject) {
    const { escapeHtml } = Pondera.Components;
    const { evaluateSubject, formatGrade } = Pondera.Math;
    const icons = Pondera.Icons;

    const period = state.periods.find((p) => p.id === subject.periodId);
    const ev = evaluateSubject(subject.grades, subject.stageConfig);

    return `
      <div class="detail-topbar">
        <button type="button" class="back-btn" id="btn-back-dashboard">
          ${icons.arrowLeft}
          <span>Minhas Disciplinas</span>
        </button>
        <div class="detail-header-tools">
          <button type="button" class="icon-btn" id="btn-edit-subject-name" title="Editar nome da disciplina" aria-label="Editar nome da disciplina">
            ${icons.edit}
          </button>
          <button type="button" class="icon-btn icon-btn-danger" id="btn-delete-subject-top" title="Excluir disciplina" aria-label="Excluir disciplina">
            ${icons.trash}
          </button>
        </div>
      </div>

      <div class="detail-subject-header">
        <div class="detail-subject-title-block">
          ${period ? `<div class="detail-period-tag">${escapeHtml(period.name)}</div>` : ''}
          <h1 class="detail-subject-name" id="detail-subject-name">${escapeHtml(subject.name)}</h1>
        </div>
      </div>

      <!-- Card: Resumo da Média Semestral -->
      <section class="card card--highlight" aria-label="Resumo da média semestral">
        <div class="hero-top">
          <div>
            <div class="hero-label">Média Semestral (MS)</div>
            <div class="hero-score-row">
              <div class="hero-score hero-score--${ev.statusCode}" id="out-ms-score">
                ${ev.ms !== null ? formatGrade(ev.ms) : ev.partial ? formatGrade(ev.partial.msParcial) : ev.statusShortLabel}
              </div>
              <span class="partial-pill" id="out-ms-partial-tag" hidden>parcial</span>
              <span class="exact-note exact-note--hero" id="out-ms-exact" hidden></span>
            </div>
            <div class="hero-subline" id="out-ms-subline"></div>
            <div class="missing-strip" id="out-missing-strip" hidden>
              <span class="missing-strip-dot" aria-hidden="true"></span>
              <span id="out-missing-text"></span>
            </div>
          </div>
          <div id="out-status-badge"></div>
        </div>

        <div class="meter-block" aria-label="Progresso da média de 0 a 10">
          <div class="meter-track">
            <div class="meter-max" id="out-meter-max" style="width: 0%;"></div>
            <div class="meter-fill" id="out-meter-fill" style="width: 0%;"></div>
            <div class="meter-tick meter-tick--3" title="Mínimo para Avaliação Final (3,0)"></div>
            <div class="meter-tick meter-tick--7" title="Aprovação direta (7,0)"></div>
          </div>
          <div class="meter-scale" aria-hidden="true">
            <span class="meter-scale-label meter-scale-label--0">0,0</span>
            <span class="meter-scale-label meter-scale-label--3">3,0</span>
            <span class="meter-scale-label meter-scale-label--7">7,0</span>
            <span class="meter-scale-label meter-scale-label--10">10,0</span>
          </div>
        </div>

        <div id="out-guidance-slot"></div>
      </section>

      <!-- Card: Etapa N1 — Peso 2 -->
      ${renderStageCardHtml('n1', 'Etapa N1', 'Peso 2', ev.stages.n1, subject)}

      <!-- Card: Etapa N2 — Peso 3 -->
      ${renderStageCardHtml('n2', 'Etapa N2', 'Peso 3', ev.stages.n2, subject)}

      <!-- Card Condicional: Avaliação Final (AF) — somente quando 3,0 <= MS < 7,0 -->
      <section class="card card--af" id="section-af" aria-label="Avaliação Final" ${ev.needsAF ? '' : 'hidden'}>
        <div class="card-head">
          <div class="card-title-group">
            <h2 class="card-title">Avaliação Final (AF)</h2>
            <span class="status-badge status-badge--final_exam" id="out-af-section-badge">Necessária</span>
          </div>
        </div>

        <div class="af-required-banner" id="out-af-required-banner">
          <div>
            <div class="af-required-label" id="out-af-req-label">Nota mínima necessária na AF</div>
            <div class="af-required-formula" id="out-af-req-formula">AF necessária = 10,0 − MS</div>
            <div class="af-required-rounded-note" id="out-af-req-rounded-note" hidden></div>
          </div>
          <div class="af-required-value" id="out-af-req-value">—</div>
        </div>

        <div class="af-input-row">
          <div class="field-group">
            <label class="field-label" for="input-af">
              <span>Nota obtida na AF</span>
              <span class="field-hint">0 a 10</span>
            </label>
            <input
              type="text"
              inputmode="decimal"
              id="input-af"
              data-grade-field="af"
              class="grade-input"
              placeholder="Digite a nota da AF"
              value="${escapeHtml(subject.grades.af)}"
              autocomplete="off"
            >
            <div class="field-error" id="err-af"></div>
          </div>

          <div class="field-group">
            <span class="field-label">Média Final (MF)</span>
            <div class="mf-result-box">
              <span class="mf-result-label">(MS + AF) ÷ 2</span>
              <span class="mf-result-values">
                <span class="mf-result-value" id="out-mf-value">—</span>
                <span class="exact-note" id="out-mf-exact" hidden></span>
              </span>
            </div>
            <div class="field-error" aria-hidden="true"></div>
          </div>
        </div>

        <div class="af-final-status-row">
          <span class="af-formula-inline" id="out-mf-formula">MF = (MS + AF) ÷ 2</span>
          <div id="out-af-final-badge"></div>
        </div>
      </section>

      <!-- Card: Resultado & Fórmula -->
      <section class="card" aria-label="Resultado e fórmula do cálculo">
        <div class="card-head">
          <h2 class="card-title">Resultado do cálculo</h2>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-inline-formula">
            ${icons.info}
            <span>Regras</span>
          </button>
        </div>

        <div class="result-rows">
          <div class="result-row">
            <span class="result-row-label">Média Semestral (MS)</span>
            <span class="result-row-value" id="out-res-ms">—</span>
          </div>
          <div class="result-row">
            <span class="result-row-label">Situação semestral</span>
            <span class="result-row-value" id="out-res-status">—</span>
          </div>
          <div class="result-row" id="row-res-missing" hidden>
            <span class="result-row-label" id="out-res-missing-label">Faltam notas</span>
            <span class="result-row-value" id="out-res-missing">—</span>
          </div>
          <div class="result-row" id="row-res-max" hidden>
            <span class="result-row-label">MS máxima possível</span>
            <span class="result-row-value" id="out-res-max">—</span>
          </div>
          <div class="result-row" id="row-res-mf" hidden>
            <span class="result-row-label">Média Final após AF (MF)</span>
            <span class="result-row-value" id="out-res-mf">—</span>
          </div>
          <div class="formula-pill-box" id="out-formula-text">
            MS = ((N1 × 2) + (N2 × 3)) ÷ 5
          </div>
        </div>
      </section>

      <!-- Card: Frequência e faltas (opcional, por carga horária variável) -->
      <section class="card" id="section-attendance" aria-label="Frequência e faltas">
        <div class="card-head">
          <h2 class="card-title">Frequência e faltas</h2>
          <div id="out-att-badge" hidden></div>
        </div>

        <div class="inputs-grid">
          <div class="field-group">
            <label class="field-label" for="input-workload">
              <span>Carga horária</span>
              <span class="field-hint">total aulas</span>
            </label>
            <input
              type="text"
              inputmode="numeric"
              id="input-workload"
              class="grade-input"
              placeholder="Ex.: 80"
              maxlength="5"
              value="${subject.workload !== null && subject.workload !== undefined ? escapeHtml(subject.workload) : ''}"
              autocomplete="off"
            >
            <div class="field-error" id="err-workload"></div>
          </div>

          <div class="field-group">
            <label class="field-label" for="input-absenceLimitPct">
              <span>Limite de faltas (%)</span>
              <span class="field-hint">padrão 25%</span>
            </label>
            <input
              type="text"
              inputmode="decimal"
              id="input-absenceLimitPct"
              class="grade-input"
              placeholder="25"
              value="${escapeHtml(subject.absenceLimitPct !== undefined ? String(subject.absenceLimitPct).replace('.', ',') : '25')}"
              autocomplete="off"
            >
            <div class="field-error" id="err-absenceLimitPct"></div>
          </div>
        </div>

        <div class="preset-chips" role="group" aria-label="Atalhos de carga horária">
          <button type="button" class="preset-chip" data-workload-preset="40">40</button>
          <button type="button" class="preset-chip" data-workload-preset="60">60</button>
          <button type="button" class="preset-chip" data-workload-preset="80">80</button>
          <button type="button" class="preset-chip" data-workload-preset="100">100</button>
        </div>

        <p class="att-empty-note" id="out-att-empty-note">
          Informe a carga horária (total de aulas) ou toque em um atalho acima para acompanhar suas faltas e frequência.
        </p>

        <div class="att-configured-body" id="att-configured-body" hidden>
          <div class="att-stepper" role="group" aria-label="Contador de faltas">
            <button type="button" class="att-step-btn" id="btn-abs-minus" aria-label="Remover 1 falta">−1</button>
            <div class="att-counter-display">
              <span class="att-counter-num" id="out-abs-count">0</span>
              <span class="att-counter-unit" id="out-abs-unit">faltas</span>
            </div>
            <button type="button" class="att-step-btn att-step-btn--primary" id="btn-abs-plus1" aria-label="Adicionar 1 falta">+1</button>
            <button type="button" class="att-step-btn att-step-btn--plus2" id="btn-abs-plus2" aria-label="Adicionar 2 faltas (aula dupla)" title="Aula dupla (+2)">+2</button>
          </div>

          <div class="att-bar-track" aria-label="Uso da margem de faltas">
            <div class="att-bar-fill att-bar-fill--approved" id="out-att-bar-fill" style="width: 0%;"></div>
          </div>

          <div class="att-stats-row">
            <div class="att-stat-box">
              <span class="att-stat-label">Limite</span>
              <span class="att-stat-value" id="out-att-limit">—</span>
            </div>
            <div class="att-stat-box">
              <span class="att-stat-label" id="out-att-remaining-label">Restam</span>
              <span class="att-stat-value" id="out-att-remaining">—</span>
            </div>
            <div class="att-stat-box">
              <span class="att-stat-label">Frequência</span>
              <span class="att-stat-value" id="out-att-pct">—</span>
            </div>
          </div>

          <div class="att-message" id="out-att-message"></div>

          <div class="att-footer-row">
            <span class="att-unit-note">1 falta = 1 hora-aula (ou unidade da carga horária)</span>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-abs-reset" hidden>Zerar faltas</button>
          </div>
        </div>
      </section>

      <!-- Card: Anotações curtas -->
      <section class="card" id="section-notes" aria-label="Anotações da disciplina">
        <div class="card-head">
          <h2 class="card-title">Anotações</h2>
          <span class="note-counter" id="out-note-counter">${(subject.note || '').length}/300</span>
        </div>
        <label class="sr-only" for="input-subject-note">Observações sobre a disciplina</label>
        <textarea
          id="input-subject-note"
          class="note-textarea"
          maxlength="300"
          rows="3"
          placeholder="Ex.: trabalho valendo 2 pts na AV2, prova da AF em 22/12..."
        >${escapeHtml(subject.note || '')}</textarea>
      </section>

      <!-- Ações da Disciplina -->
      <div class="detail-actions">
        <button type="button" class="btn btn-primary btn-full" id="btn-save-subject">
          ${icons.save}
          <span>Salvar alterações</span>
        </button>

        <div class="autosave-note" id="out-autosave-note">
          ${icons.check}
          <span>Alterações salvas automaticamente neste dispositivo</span>
        </div>

        <div class="detail-secondary-actions">
          <button type="button" class="btn btn-secondary" id="btn-clear-grades">
            ${icons.eraser}
            <span>Limpar notas</span>
          </button>
          <button type="button" class="btn btn-danger-outline" id="btn-delete-subject">
            ${icons.trash}
            <span>Excluir disciplina</span>
          </button>
        </div>
      </div>
    `;
  }

  /**
   * Atualiza cirurgicamente os resultados da tela da disciplina sem recriar inputs
   * (preserva foco, cursor e teclado mobile durante a digitação).
   */
  function updateSubjectDetailOutputs(subject, preferences = null) {
    const { escapeHtml } = Pondera.Components;
    const {
      evaluateSubject,
      roundHalfUp1,
      formatGrade,
      formatExactGrade,
      formatMissingList,
      differsFromRounded
    } = Pondera.Math;
    const icons = Pondera.Icons;

    const showExact =
      preferences && typeof preferences.showExactDetails === 'boolean'
        ? preferences.showExactDetails
        : true;

    const ev = evaluateSubject(subject.grades, subject.stageConfig);
    const isPartial = ev.statusCode === 'partial' && Boolean(ev.partial);

    // 1. Erros e estado visual dos inputs (padrão + etapas personalizadas + AF)
    const allFields = ['n1Av1', 'n1Av2', 'n2Av1', 'n2Av2', 'af'];
    for (const field of allFields) {
      const inputEl = document.getElementById(`input-${field}`);
      const errEl = document.getElementById(`err-${field}`);
      if (inputEl) {
        inputEl.classList.toggle('is-invalid', Boolean(ev.errors[field]));
      }
      if (errEl) {
        errEl.textContent = ev.errors[field] || '';
      }
    }

    ['n1', 'n2'].forEach((stageKey) => {
      const stage = ev.stages && ev.stages[stageKey];
      if (!stage || !stage.isCustom) return;
      stage.items.forEach((it, idx) => {
        const inputEl = document.getElementById(`input-stage-${stageKey}-${idx}`);
        const errEl = document.getElementById(`err-stage-${stageKey}-${idx}`);
        if (inputEl) inputEl.classList.toggle('is-invalid', Boolean(it.error));
        if (errEl) errEl.textContent = it.error || '';
      });
      if (stage.bonus && stage.bonus.enabled) {
        const bInput = document.getElementById(`input-bonus-${stageKey}`);
        const bErr = document.getElementById(`err-bonus-${stageKey}`);
        if (bInput) bInput.classList.toggle('is-invalid', Boolean(stage.bonus.error));
        if (bErr) bErr.textContent = stage.bonus.error || '';
      }
    });

    // 2. Médias das etapas (com transparência discreta, parcial customizada, teto 10,0 e fórmula segura via textContent)
    ['n1', 'n2'].forEach((stageKey) => {
      const stage = ev.stages && ev.stages[stageKey];
      const avgEl = document.getElementById(`out-${stageKey}-avg`);
      const partialTagEl = document.getElementById(`out-${stageKey}-partial-tag`);
      const exactEl = document.getElementById(`out-${stageKey}-exact`);
      const cappedEl = document.getElementById(`out-${stageKey}-capped`);
      const formulaLineEl = document.getElementById(`out-${stageKey}-formula`);

      const isStageComplete = stage && stage.rounded !== null;
      const isStageCustomPartial = stage && stage.isCustom && !isStageComplete && stage.partialRounded !== null;

      if (avgEl) {
        if (isStageComplete) {
          avgEl.textContent = formatGrade(stage.rounded);
        } else if (isStageCustomPartial) {
          avgEl.textContent = formatGrade(stage.partialRounded);
        } else {
          avgEl.textContent = '—';
        }
      }

      if (partialTagEl) {
        partialTagEl.hidden = !isStageCustomPartial;
      }

      if (exactEl) {
        if (showExact && isStageComplete && stage.exact !== null && differsFromRounded(stage.exact, stage.rounded)) {
          exactEl.hidden = false;
          exactEl.textContent = `(Exato: ${formatExactGrade(stage.exact)})`;
        } else if (
          showExact &&
          isStageCustomPartial &&
          stage.partialExact !== null &&
          differsFromRounded(stage.partialExact, stage.partialRounded)
        ) {
          exactEl.hidden = false;
          exactEl.textContent = `(Exato: ${formatExactGrade(stage.partialExact)})`;
        } else {
          exactEl.hidden = true;
          exactEl.textContent = '';
        }
      }

      if (cappedEl) {
        const showCapped = Boolean(
          stage && ((isStageComplete && stage.capped) || (isStageCustomPartial && stage.partialCapped))
        );
        cappedEl.hidden = !showCapped;
      }

      if (formulaLineEl) {
        if (stage && stage.isCustom) {
          formulaLineEl.hidden = false;
          formulaLineEl.textContent = `Fórmula: ${stage.formulaText}`;
        } else {
          formulaLineEl.hidden = true;
          formulaLineEl.textContent = '';
        }
      }
    });

    // Metas discretas dentro dos próprios cards Etapa N1 e Etapa N2
    const n1StageTargetEl = document.getElementById('out-n1-stage-target');
    const n2StageTargetEl = document.getElementById('out-n2-stage-target');
    if (n1StageTargetEl) {
      if (ev.stageTargets && ev.stageTargets.n1) {
        n1StageTargetEl.hidden = false;
        n1StageTargetEl.textContent = showExact
          ? ev.stageTargets.n1.shortLabel
          : ev.stageTargets.n1.shortLabelNoExact;
      } else {
        n1StageTargetEl.hidden = true;
        n1StageTargetEl.textContent = '';
      }
    }
    if (n2StageTargetEl) {
      if (ev.stageTargets && ev.stageTargets.n2) {
        n2StageTargetEl.hidden = false;
        n2StageTargetEl.textContent = showExact
          ? ev.stageTargets.n2.shortLabel
          : ev.stageTargets.n2.shortLabelNoExact;
      } else {
        n2StageTargetEl.hidden = true;
        n2StageTargetEl.textContent = '';
      }
    }

    // 3. Hero MS, rótulo parcial, faltantes & Badge (reflete resultado concluído da AF sem confundir MS com MF)
    const msScoreEl = document.getElementById('out-ms-score');
    const msPartialTagEl = document.getElementById('out-ms-partial-tag');
    const msExactEl = document.getElementById('out-ms-exact');
    const msSublineEl = document.getElementById('out-ms-subline');
    const missingStripEl = document.getElementById('out-missing-strip');
    const missingTextEl = document.getElementById('out-missing-text');
    const statusBadgeEl = document.getElementById('out-status-badge');

    const afApproved = ev.needsAF && ev.finalStatusCode === 'approved_af';
    const afFailed = ev.needsAF && ev.finalStatusCode === 'failed_af';

    let visualStatusCode = ev.statusCode;
    let heroBadgeLabel = ev.statusLabel;
    if (isPartial) {
      visualStatusCode = ev.partial.situacaoParcialCode;
      heroBadgeLabel = ev.statusLabel;
    } else if (afApproved) {
      visualStatusCode = 'approved';
      heroBadgeLabel = 'Aprovado na AF';
    } else if (afFailed) {
      visualStatusCode = 'failed';
      heroBadgeLabel = 'Reprovado na AF';
    }

    if (msScoreEl) {
      const displayedMs =
        ev.ms !== null
          ? formatGrade(ev.ms)
          : isPartial
          ? formatGrade(ev.partial.msParcial)
          : ev.statusShortLabel;
      msScoreEl.textContent = displayedMs;
      msScoreEl.className = `hero-score hero-score--${visualStatusCode}`;
    }

    if (msPartialTagEl) {
      msPartialTagEl.hidden = !isPartial;
    }

    if (msExactEl) {
      if (showExact && ev.msExact !== null && ev.ms !== null && differsFromRounded(ev.msExact, ev.ms)) {
        msExactEl.hidden = false;
        msExactEl.textContent = `Exato: ${formatExactGrade(ev.msExact)}`;
      } else if (showExact && isPartial && differsFromRounded(ev.partial.msParcialExact, ev.partial.msParcial)) {
        msExactEl.hidden = false;
        msExactEl.textContent = `Exato: ${formatExactGrade(ev.partial.msParcialExact)}`;
      } else {
        msExactEl.hidden = true;
        msExactEl.textContent = '';
      }
    }

    if (msSublineEl) {
      if (ev.statusCode === 'approved') {
        msSublineEl.textContent = 'Média arredondada igual ou superior a 7,0 — aprovação direta.';
      } else if (afApproved) {
        msSublineEl.textContent = `MS ${formatGrade(ev.ms)} levou à AF • Aprovado com MF ${formatGrade(ev.mf)}.`;
      } else if (afFailed) {
        msSublineEl.textContent = `MS ${formatGrade(ev.ms)} levou à AF • Reprovado com MF ${formatGrade(ev.mf)}.`;
      } else if (ev.statusCode === 'final_exam') {
        msSublineEl.textContent = 'Média arredondada entre 3,0 e 6,9 — Avaliação Final necessária.';
      } else if (ev.statusCode === 'failed') {
        msSublineEl.textContent = 'Média arredondada inferior a 3,0 — reprovação direta.';
      } else if (isPartial) {
        const suffix = ev.partial.missingCount === 1 ? 'sem a nota restante' : 'sem as notas restantes';
        msSublineEl.textContent = `${ev.filledCount} de ${ev.totalEvaluations} avaliações · prévia ao vivo (${suffix}).`;
      } else if (ev.statusCode === 'invalid') {
        msSublineEl.textContent = 'Revise os campos com notas inválidas (0 a 10).';
      } else {
        msSublineEl.textContent = `0 de ${ev.totalEvaluations} avaliações preenchidas.`;
      }
    }

    if (missingStripEl && missingTextEl) {
      if (isPartial) {
        missingStripEl.hidden = false;
        missingTextEl.textContent = ev.partial.missingLine;
      } else if (ev.statusCode === 'pending') {
        missingStripEl.hidden = false;
        missingTextEl.textContent = `Faltam as ${ev.totalEvaluations} avaliações: ${formatMissingList(ev.missingLabels)}`;
      } else {
        missingStripEl.hidden = true;
        missingTextEl.textContent = '';
      }
    }

    if (statusBadgeEl) {
      statusBadgeEl.innerHTML = `
        <span class="status-badge status-badge--${visualStatusCode}">
          <span class="status-dot"></span>
          ${escapeHtml(heroBadgeLabel)}
        </span>
      `;
    }

    // 4. Barra de progresso 0 a 10 (com teto msMaxima discreto quando parcial)
    const meterFillEl = document.getElementById('out-meter-fill');
    const meterMaxEl = document.getElementById('out-meter-max');
    if (meterFillEl) {
      const scoreForBar = ev.ms !== null ? ev.ms : isPartial ? ev.partial.msParcial : null;
      const pct = scoreForBar !== null ? Math.max(0, Math.min(100, (scoreForBar / 10) * 100)) : 0;
      meterFillEl.style.width = `${pct.toFixed(1)}%`;
      meterFillEl.className = `meter-fill meter-fill--${visualStatusCode}`;
    }
    if (meterMaxEl) {
      const maxPct = isPartial ? Math.max(0, Math.min(100, (ev.partial.msMaxima / 10) * 100)) : 0;
      meterMaxEl.style.width = `${maxPct.toFixed(1)}%`;
    }

    // 5. Caixa de orientação / metas por etapa (N1/N2 = 7,0) e resultado da AF
    const guidanceSlot = document.getElementById('out-guidance-slot');
    if (guidanceSlot) {
      const activeStageMessages = [];
      if (ev.stageTargets && ev.stageTargets.n1) {
        activeStageMessages.push(showExact ? ev.stageTargets.n1.message : ev.stageTargets.n1.messageNoExact);
      }
      if (ev.stageTargets && ev.stageTargets.n2) {
        activeStageMessages.push(showExact ? ev.stageTargets.n2.message : ev.stageTargets.n2.messageNoExact);
      }
      const stageListHtml =
        activeStageMessages.length > 0
          ? `<div class="guidance-stage-list" id="out-guidance-stage-list">${activeStageMessages
              .map((msg) => `<div class="guidance-stage-item">${escapeHtml(msg)}</div>`)
              .join('')}</div>`
          : '';

      if (ev.guidance) {
        let boxClass = 'guidance-box';
        let icon = icons.info;
        if (ev.guidance.type === 'error' || ev.guidance.type === 'impossible_all') {
          boxClass += ' guidance-box--error';
          icon = icons.alert;
        } else if (ev.guidance.type === 'impossible_direct') {
          boxClass += ' guidance-box--warn';
          icon = icons.alert;
        } else if (ev.guidance.type === 'secured') {
          boxClass += ' guidance-box--success';
          icon = icons.checkCircle;
        }
        guidanceSlot.innerHTML = `
          <div class="${boxClass}">
            ${icon}
            <div class="guidance-content">
              <span>${escapeHtml(ev.guidance.message)}</span>
              ${stageListHtml}
            </div>
          </div>
        `;
      } else if (ev.statusCode === 'approved') {
        guidanceSlot.innerHTML = `
          <div class="guidance-box guidance-box--success">
            ${icons.checkCircle}
            <span>Parabéns! Você atingiu MS ${formatGrade(ev.ms)} e foi aprovado diretamente sem necessidade de Avaliação Final.</span>
          </div>
        `;
      } else if (afApproved) {
        const afDisplay =
          ev.values.af !== null && differsFromRounded(ev.values.af, roundHalfUp1(ev.values.af))
            ? formatExactGrade(ev.values.af)
            : formatGrade(ev.values.af);
        guidanceSlot.innerHTML = `
          <div class="guidance-box guidance-box--success">
            ${icons.checkCircle}
            <span>Aprovado na Avaliação Final! MS ${formatGrade(ev.ms)} + AF ${afDisplay} → Média Final (MF) ${formatGrade(ev.mf)}.</span>
          </div>
        `;
      } else if (afFailed) {
        const afDisplay =
          ev.values.af !== null && differsFromRounded(ev.values.af, roundHalfUp1(ev.values.af))
            ? formatExactGrade(ev.values.af)
            : formatGrade(ev.values.af);
        guidanceSlot.innerHTML = `
          <div class="guidance-box guidance-box--error">
            ${icons.alert}
            <span>Reprovado na Avaliação Final. MS ${formatGrade(ev.ms)} + AF ${afDisplay} → Média Final (MF) ${formatGrade(ev.mf)} (mínimo 5,0).</span>
          </div>
        `;
      } else if (ev.statusCode === 'failed') {
        guidanceSlot.innerHTML = `
          <div class="guidance-box guidance-box--error">
            ${icons.alert}
            <span>Média Semestral abaixo de 3,0. Não há elegibilidade para Avaliação Final nesta disciplina.</span>
          </div>
        `;
      } else {
        guidanceSlot.innerHTML = '';
      }
    }

    // 6. Seção Avaliação Final (SOMENTE quando 4 notas válidas e 3,0 <= MS < 7,0)
    const afSection = document.getElementById('section-af');
    if (afSection) {
      const afSectionBadge = document.getElementById('out-af-section-badge');
      const afRequiredBanner = document.getElementById('out-af-required-banner');
      const reqLabel = document.getElementById('out-af-req-label');
      const reqFormula = document.getElementById('out-af-req-formula');
      const reqRoundedNote = document.getElementById('out-af-req-rounded-note');
      const reqVal = document.getElementById('out-af-req-value');
      const mfVal = document.getElementById('out-mf-value');
      const mfExactEl = document.getElementById('out-mf-exact');
      const mfFormula = document.getElementById('out-mf-formula');
      const afBadge = document.getElementById('out-af-final-badge');

      afSection.hidden = !ev.needsAF;

      if (ev.needsAF && ev.requiredAF) {
        // Sincroniza tema visual da seção de AF (verde aprovado / vermelho reprovado / amarelo pendente)
        if (afApproved) {
          afSection.className = 'card card--af-approved';
          if (afRequiredBanner) afRequiredBanner.className = 'af-required-banner af-required-banner--approved';
          if (afSectionBadge) {
            afSectionBadge.className = 'status-badge status-badge--approved';
            afSectionBadge.textContent = 'Aprovado';
          }
        } else if (afFailed) {
          afSection.className = 'card card--af-failed';
          if (afRequiredBanner) afRequiredBanner.className = 'af-required-banner af-required-banner--failed';
          if (afSectionBadge) {
            afSectionBadge.className = 'status-badge status-badge--failed';
            afSectionBadge.textContent = 'Reprovado';
          }
        } else {
          afSection.className = 'card card--af';
          if (afRequiredBanner) afRequiredBanner.className = 'af-required-banner';
          if (afSectionBadge) {
            afSectionBadge.className = 'status-badge status-badge--final_exam';
            afSectionBadge.textContent = 'Necessária';
          }
        }

        if (reqLabel) {
          reqLabel.textContent = ev.requiredAF.possible
            ? 'Nota mínima necessária na AF'
            : 'Aprovação matematicamente impossível';
        }
        if (reqFormula) {
          reqFormula.textContent = `Critério seguro: 10,0 − ${formatGrade(ev.ms)} = ${formatGrade(ev.requiredAF.afMinConservadora)}`;
        }
        if (reqRoundedNote) {
          const hasLowerRounded =
            ev.requiredAF.possible &&
            ev.requiredAF.afMinArredondada !== null &&
            ev.requiredAF.afMinArredondada < ev.requiredAF.afMinConservadora - 1e-6;
          if (hasLowerRounded) {
            reqRoundedNote.hidden = false;
            reqRoundedNote.textContent = showExact
              ? `Se a MF também arredondar (half-up): ${formatGrade(ev.requiredAF.afMinArredondada)} → ${formatExactGrade(ev.requiredAF.mfWithArredExact)} (${formatGrade(ev.requiredAF.mfWithArred)}).`
              : `Com arredondamento da MF (half-up): ${formatGrade(ev.requiredAF.afMinArredondada)} fecha ${formatGrade(ev.requiredAF.mfWithArred)}.`;
          } else {
            reqRoundedNote.hidden = true;
            reqRoundedNote.textContent = '';
          }
        }
        if (reqVal) {
          reqVal.textContent = ev.requiredAF.possible
            ? formatGrade(ev.requiredAF.afMinConservadora)
            : 'Impossível';
        }

        if (mfVal) {
          mfVal.textContent = formatGrade(ev.mf);
          mfVal.style.color = afApproved
            ? 'var(--status-approved)'
            : afFailed
            ? 'var(--status-failed)'
            : 'var(--text-primary)';
        }

        if (mfExactEl) {
          const showMfExact = showExact && ev.mfExact !== null && ev.mf !== null && differsFromRounded(ev.mfExact, ev.mf);
          mfExactEl.hidden = !showMfExact;
          mfExactEl.textContent = showMfExact ? `Exato: ${formatExactGrade(ev.mfExact)}` : '';
        }

        if (mfFormula) {
          mfFormula.textContent = showExact ? ev.finalFormulaText : ev.finalFormulaTextNoExact;
        }

        if (afBadge) {
          let cls = 'pending';
          if (afApproved) cls = 'approved';
          else if (afFailed || ev.finalStatusCode === 'invalid_af') cls = 'failed';
          else if (ev.finalStatusCode === 'waiting') cls = 'final_exam';

          afBadge.innerHTML = `
            <span class="status-badge status-badge--${cls}">
              <span class="status-dot"></span>
              ${escapeHtml(ev.finalStatusLabel || 'Aguardando nota da AF')}
            </span>
          `;
        }
      } else {
        afSection.className = 'card card--af';
        if (afRequiredBanner) afRequiredBanner.className = 'af-required-banner';
        if (afSectionBadge) {
          afSectionBadge.className = 'status-badge status-badge--final_exam';
          afSectionBadge.textContent = 'Necessária';
        }
        if (reqLabel) reqLabel.textContent = 'Nota mínima necessária na AF';
        if (reqFormula) reqFormula.textContent = 'AF necessária = 10,0 − MS';
        if (reqRoundedNote) {
          reqRoundedNote.hidden = true;
          reqRoundedNote.textContent = '';
        }
        if (reqVal) reqVal.textContent = '—';
        if (mfVal) {
          mfVal.textContent = '—';
          mfVal.style.color = 'var(--text-primary)';
        }
        if (mfExactEl) {
          mfExactEl.hidden = true;
          mfExactEl.textContent = '';
        }
        if (mfFormula) mfFormula.textContent = 'MF = (MS + AF) ÷ 2';
        if (afBadge) afBadge.innerHTML = '';
      }
    }

    // 7. Card Resultado e Fórmula
    const resMs = document.getElementById('out-res-ms');
    const resStatus = document.getElementById('out-res-status');
    const rowResMissing = document.getElementById('row-res-missing');
    const resMissingLabel = document.getElementById('out-res-missing-label');
    const resMissing = document.getElementById('out-res-missing');
    const rowResMax = document.getElementById('row-res-max');
    const resMax = document.getElementById('out-res-max');
    const rowResMf = document.getElementById('row-res-mf');
    const resMf = document.getElementById('out-res-mf');
    const formulaEl = document.getElementById('out-formula-text');

    if (resMs) {
      if (ev.ms !== null) {
        const exactSuffix =
          showExact && differsFromRounded(ev.msExact, ev.ms) ? ` (exato: ${formatExactGrade(ev.msExact)})` : '';
        resMs.textContent = `${formatGrade(ev.ms)}${exactSuffix}`;
      } else if (isPartial) {
        const exactPart =
          showExact && differsFromRounded(ev.partial.msParcialExact, ev.partial.msParcial)
            ? ` • exato: ${formatExactGrade(ev.partial.msParcialExact)}`
            : '';
        resMs.textContent = `${formatGrade(ev.partial.msParcial)} (parcial${exactPart})`;
      } else if (ev.statusCode === 'invalid') {
        resMs.textContent = 'Revisar';
      } else {
        resMs.textContent = 'Pendente';
      }
    }

    if (resStatus) {
      if (isPartial) {
        const suffix = ev.partial.missingCount === 1 ? 'sem a nota restante' : 'sem as notas restantes';
        resStatus.textContent = `${ev.statusLabel} (${suffix})`;
      } else {
        resStatus.textContent = ev.statusLabel;
      }
    }

    if (rowResMissing && resMissing && resMissingLabel) {
      if (isPartial) {
        rowResMissing.hidden = false;
        resMissingLabel.textContent = ev.partial.missingCount === 1 ? 'Falta' : 'Faltam';
        resMissing.textContent = formatMissingList(ev.partial.missingLabels);
      } else if (ev.statusCode === 'pending') {
        rowResMissing.hidden = false;
        resMissingLabel.textContent = 'Faltam';
        resMissing.textContent = `${ev.totalEvaluations} avaliações (N1 e N2)`;
      } else {
        rowResMissing.hidden = true;
        resMissingLabel.textContent = 'Faltam notas';
        resMissing.textContent = '';
      }
    }

    if (rowResMax && resMax) {
      if (isPartial) {
        rowResMax.hidden = false;
        const maxExactPart =
          showExact && differsFromRounded(ev.partial.msMaximaExact, ev.partial.msMaxima)
            ? ` (exato: ${formatExactGrade(ev.partial.msMaximaExact)})`
            : '';
        resMax.textContent = `${formatGrade(ev.partial.msMaxima)}${maxExactPart}`;
      } else {
        rowResMax.hidden = true;
        resMax.textContent = '';
      }
    }

    if (formulaEl) formulaEl.textContent = showExact ? ev.formulaText : ev.formulaTextNoExact;

    if (rowResMf && resMf) {
      if (ev.needsAF) {
        rowResMf.hidden = false;
        if (ev.mf !== null) {
          const mfExactSuffix =
            showExact && differsFromRounded(ev.mfExact, ev.mf) ? ` • exato: ${formatExactGrade(ev.mfExact)}` : '';
          resMf.textContent = `${formatGrade(ev.mf)} (${ev.finalStatusLabel}${mfExactSuffix})`;
        } else {
          resMf.textContent = '—';
        }
      } else {
        rowResMf.hidden = true;
        resMf.textContent = '—';
      }
    }

    // 8. Frequência e faltas
    updateAttendanceOutputs(subject);
  }

  /**
   * Atualiza o card de Frequência e faltas sem recriar os inputs (reset explícito via if/else).
   */
  function updateAttendanceOutputs(subject, rawOverride = null) {
    const { escapeHtml } = Pondera.Components;
    const { evaluateAttendance } = Pondera.Math;

    const source = rawOverride
      ? {
          workload: rawOverride.workload !== undefined ? rawOverride.workload : subject.workload,
          absenceLimitPct:
            rawOverride.absenceLimitPct !== undefined ? rawOverride.absenceLimitPct : subject.absenceLimitPct,
          absences: subject.absences
        }
      : subject;

    const att = evaluateAttendance(source);

    const workloadInput = document.getElementById('input-workload');
    const limitInput = document.getElementById('input-absenceLimitPct');
    const errWorkload = document.getElementById('err-workload');
    const errLimit = document.getElementById('err-absenceLimitPct');

    if (workloadInput) workloadInput.classList.toggle('is-invalid', Boolean(att.workloadError));
    if (limitInput) limitInput.classList.toggle('is-invalid', Boolean(att.limitPctError));
    if (errWorkload) errWorkload.textContent = att.workloadError || '';
    if (errLimit) errLimit.textContent = att.limitPctError || '';

    // Atalhos rápidos de carga horária
    document.querySelectorAll('[data-workload-preset]').forEach((chip) => {
      const val = Number(chip.getAttribute('data-workload-preset'));
      chip.classList.toggle('is-active', att.configured && att.workload === val);
    });

    const badgeEl = document.getElementById('out-att-badge');
    const emptyNoteEl = document.getElementById('out-att-empty-note');
    const bodyEl = document.getElementById('att-configured-body');
    const countEl = document.getElementById('out-abs-count');
    const unitEl = document.getElementById('out-abs-unit');
    const minusBtn = document.getElementById('btn-abs-minus');
    const barFillEl = document.getElementById('out-att-bar-fill');
    const limitEl = document.getElementById('out-att-limit');
    const remLabelEl = document.getElementById('out-att-remaining-label');
    const remEl = document.getElementById('out-att-remaining');
    const pctEl = document.getElementById('out-att-pct');
    const msgEl = document.getElementById('out-att-message');
    const resetBtn = document.getElementById('btn-abs-reset');

    if (att.configured) {
      if (emptyNoteEl) emptyNoteEl.hidden = true;
      if (bodyEl) bodyEl.hidden = false;

      if (badgeEl) {
        badgeEl.hidden = false;
        badgeEl.innerHTML = `
          <span class="status-badge status-badge--${att.tone}">
            <span class="status-dot"></span>
            ${escapeHtml(att.statusLabel)}
          </span>
        `;
      }

      if (countEl) countEl.textContent = String(att.absences);
      if (unitEl) unitEl.textContent = att.absences === 1 ? 'falta' : 'faltas';
      if (minusBtn) minusBtn.disabled = att.absences <= 0;

      if (barFillEl) {
        barFillEl.style.width = `${att.usagePct.toFixed(1)}%`;
        barFillEl.className = `att-bar-fill att-bar-fill--${att.tone}`;
      }

      if (limitEl) limitEl.textContent = String(att.maxAbsences);

      if (remLabelEl && remEl) {
        if (att.remaining < 0) {
          remLabelEl.textContent = 'Excedeu';
          remEl.textContent = String(Math.abs(att.remaining));
        } else {
          remLabelEl.textContent = 'Restam';
          remEl.textContent = String(att.remaining);
        }
        remEl.className = `att-stat-value att-stat-value--${att.tone}`;
      }

      if (pctEl) {
        pctEl.textContent = att.attendancePctText;
        pctEl.className = `att-stat-value att-stat-value--${att.tone}`;
      }

      if (msgEl) msgEl.textContent = att.message;
      if (resetBtn) resetBtn.hidden = att.absences <= 0;
    } else {
      if (emptyNoteEl) emptyNoteEl.hidden = false;
      if (bodyEl) bodyEl.hidden = true;
      if (badgeEl) {
        badgeEl.hidden = true;
        badgeEl.innerHTML = '';
      }
      if (countEl) countEl.textContent = '0';
      if (unitEl) unitEl.textContent = 'faltas';
      if (minusBtn) minusBtn.disabled = true;
      if (barFillEl) {
        barFillEl.style.width = '0%';
        barFillEl.className = 'att-bar-fill att-bar-fill--approved';
      }
      if (limitEl) limitEl.textContent = '—';
      if (remLabelEl) remLabelEl.textContent = 'Restam';
      if (remEl) {
        remEl.textContent = '—';
        remEl.className = 'att-stat-value';
      }
      if (pctEl) {
        pctEl.textContent = '—';
        pctEl.className = 'att-stat-value';
      }
      if (msgEl) msgEl.textContent = '';
      if (resetBtn) resetBtn.hidden = true;
    }
  }

  Pondera.Views = {
    renderDashboard,
    renderSubjectDetail,
    updateSubjectDetailOutputs,
    updateAttendanceOutputs
  };
})(typeof window !== 'undefined' ? window : globalThis);
