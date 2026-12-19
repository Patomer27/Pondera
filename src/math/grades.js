/**
 * Pondera — Motor Matemático de Cálculo de Médias Acadêmicas
 * Lógica 100% pura e desacoplada da interface.
 *
 * Regras oficiais (padrão IFCE / Q-Acadêmico — arredondamento em cascata):
 * - N1 = roundHalfUp1((AV1 + AV2) / 2) (peso 2)
 * - N2 = roundHalfUp1((AV1 + AV2) / 2) (peso 3)
 * - MS = roundHalfUp1(((N1_arredondada * 2) + (N2_arredondada * 3)) / 5)
 * - Arredondamento half-up para 1 casa decimal em cada etapa:
 *     centésimas >= 5 arredonda para cima; centésimas < 5 mantém a primeira casa decimal
 *     (ex.: Cálculo I -> N1 4,0/4,9 = 4,45 -> 4,5; N2 6,5/7,0 = 6,75 -> 6,8; MS = 5,88 -> 5,9)
 * - Critérios (avaliados sobre os valores arredondados):
 *     MS >= 7,0       -> Aprovado diretamente
 *     3,0 <= MS < 7,0 -> Avaliação Final (AF)
 *     MS < 3,0        -> Reprovado diretamente
 * - Avaliação Final:
 *     AF necessária = 10 - MS_arredondada (conservadora, limitada a 0..10)
 *     MF = roundHalfUp1((MS_arredondada + AF) / 2)
 *     Aprovado na AF se MF_arredondada >= 5,0
 * - Notas parciais (1 a 3 preenchidas):
 *     Aplica a mesma pipeline em cascata (vazios = 0 para msParcial, vazios = 10 para msMaxima)
 *     sem alterar os dados salvos, e busca a meta mínima igual nas notas restantes (0,0..10,0 em passos de 0,1)
 *     testando a própria pipeline em cascata.
 */
(function (global) {
  'use strict';

  const Pondera = (global.Pondera = global.Pondera || {});

  const WEIGHT_N1 = 2;
  const WEIGHT_N2 = 3;
  const WEIGHT_TOTAL = WEIGHT_N1 + WEIGHT_N2; // 5
  const APPROVAL_THRESHOLD = 7.0;
  const FINAL_EXAM_MIN_THRESHOLD = 3.0;
  const FINAL_APPROVAL_THRESHOLD = 5.0;
  const TARGET_DIRECT_EXACT = 6.95; // arredonda para 7,0 no padrão IFCE
  const TARGET_AF_EXACT = 2.95; // arredonda para 3,0 no padrão IFCE
  const MIN_GRADE = 0.0;
  const MAX_GRADE = 10.0;

  const EVALUATION_SPECS = [
    { key: 'n1Av1', label: 'N1 – AV1', weight: 0.2 },
    { key: 'n1Av2', label: 'N1 – AV2', weight: 0.2 },
    { key: 'n2Av1', label: 'N2 – AV1', weight: 0.3 },
    { key: 'n2Av2', label: 'N2 – AV2', weight: 0.3 }
  ];

  /**
   * Normaliza imprecisões binárias de ponto flutuante (ex: 7.0200000000000005 -> 7.02)
   * preservando precisão suficiente para cálculos intermediários exatos.
   */
  function normalizeFloat(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.round((value + Number.EPSILON) * 1e6) / 1e6;
  }

  /**
   * Função centralizada de arredondamento acadêmico padrão (half-up) para 1 casa decimal
   * no padrão IFCE / Q-Acadêmico, segura contra imprecisão binária de ponto flutuante
   * (ex.: 3.55 -> 3.6, 7.05 -> 7.1, 6.95 -> 7.0, 6.94 -> 6.9, 7.02 -> 7.0).
   */
  function roundHalfUp1(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    if (value < 0) {
      return -(Math.floor(Math.abs(value) * 10 + 0.5 + 1e-9) / 10);
    }
    return Math.floor(value * 10 + 0.5 + 1e-9) / 10;
  }

  /**
   * Arredonda para duas casas decimais (utilitário auxiliar).
   */
  function round2(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    if (value < 0) {
      return -(Math.floor(Math.abs(value) * 100 + 0.5 + 1e-9) / 100);
    }
    return Math.floor(value * 100 + 0.5 + 1e-9) / 100;
  }

  /**
   * Indica se o valor exato difere do valor arredondado para 1 casa decimal.
   */
  function differsFromRounded(exact, rounded) {
    if (typeof exact !== 'number' || typeof rounded !== 'number') return false;
    if (!Number.isFinite(exact) || !Number.isFinite(rounded)) return false;
    return Math.abs(normalizeFloat(exact) - rounded) > 1e-6;
  }

  /**
   * Formata peso de avaliação no padrão brasileiro sem zeros supérfluos (ex.: 1 -> "1", 0.4 -> "0,4").
   */
  function formatWeight(weight) {
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) return '1';
    const norm = normalizeFloat(weight);
    if (Math.abs(norm - Math.round(norm)) < 1e-6) {
      return String(Math.round(norm));
    }
    return String(norm).replace('.', ',');
  }

  /**
   * Formata número no padrão brasileiro com vírgula decimal.
   * Padrão: 1 casa decimal com arredondamento half-up (ex.: 6.95 -> "7,0", 7.02 -> "7,0").
   */
  function formatGrade(value, decimals = 1) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '—';
    }
    if (decimals === 1) {
      return roundHalfUp1(value).toFixed(1).replace('.', ',');
    }
    const normalized = normalizeFloat(value);
    return normalized.toFixed(decimals).replace('.', ',');
  }

  /**
   * Formata o valor exato (antes do arredondamento para 1 casa) para transparência discreta.
   * Mostra 2 casas decimais por padrão (ex.: 6,95; 7,02; 4,02) ou até 3 casas se houver milésimos relevantes.
   */
  function formatExactGrade(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return '—';
    }
    const normalized = normalizeFloat(value);
    if (Math.abs(normalized * 100 - Math.round(normalized * 100)) < 1e-6) {
      return normalized.toFixed(2).replace('.', ',');
    }
    return normalized
      .toFixed(3)
      .replace(/0+$/, '')
      .replace('.', ',');
  }

  /**
   * Formata número para exibição dentro de campo de entrada sem arredondar o que o usuário digitou.
   */
  function formatInputValue(value) {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'string') return value;
    if (!Number.isFinite(value)) return '';
    const normalized = normalizeFloat(value);
    return String(normalized).replace('.', ',');
  }

  /**
   * Formata uma lista de rótulos em português natural (ex.: ["N2 – AV1", "N2 – AV2"] -> "N2 – AV1 e N2 – AV2").
   */
  function formatMissingList(labels = []) {
    if (!labels || labels.length === 0) return '';
    if (labels.length === 1) return labels[0];
    if (labels.length === 2) return `${labels[0]} e ${labels[1]}`;
    return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`;
  }

  /**
   * Faz o parse e validação de uma entrada de nota (0 a 10, até 2 casas decimais, vírgula ou ponto).
   * Não arredonda o valor informado pelo usuário.
   */
  function parseGrade(raw) {
    if (raw === null || raw === undefined) {
      return { state: 'empty', value: null, error: null };
    }

    if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) {
        return { state: 'invalid', value: null, error: 'Informe um número válido.' };
      }
      if (raw < MIN_GRADE || raw > MAX_GRADE) {
        return { state: 'invalid', value: null, error: 'A nota deve estar entre 0,0 e 10,0.' };
      }
      return { state: 'valid', value: normalizeFloat(raw), error: null };
    }

    const trimmed = String(raw).trim();
    if (trimmed === '') {
      return { state: 'empty', value: null, error: null };
    }

    const normalizedStr = trimmed.replace(',', '.');
    if (!/^-?\d*(\.\d+)?$/.test(normalizedStr) || normalizedStr === '.' || normalizedStr === '-' || normalizedStr === '-.') {
      return { state: 'invalid', value: null, error: 'Digite apenas números (ex.: 7,5).' };
    }

    const decimalPart = normalizedStr.split('.')[1];
    if (decimalPart && decimalPart.length > 2) {
      return { state: 'invalid', value: null, error: 'Use no máximo 2 casas decimais (ex.: 6,95).' };
    }

    const num = Number(normalizedStr);
    if (!Number.isFinite(num)) {
      return { state: 'invalid', value: null, error: 'Valor numérico inválido.' };
    }

    if (num < MIN_GRADE) {
      return { state: 'invalid', value: null, error: 'A nota mínima é 0,0.' };
    }

    if (num > MAX_GRADE) {
      return { state: 'invalid', value: null, error: 'A nota máxima é 10,0.' };
    }

    return { state: 'valid', value: normalizeFloat(num), error: null };
  }

  /**
   * Calcula a média exata de uma etapa (N1 ou N2): (AV1 + AV2) / 2.
   */
  function calculateStageAverage(av1, av2) {
    if (av1 === null || av2 === null) return null;
    return normalizeFloat((av1 + av2) / 2);
  }

  /**
   * Calcula a Média Semestral (MS) bruta usando N1 e N2 (já arredondadas na cascata):
   * MS = ((N1 * 2) + (N2 * 3)) / 5.
   */
  function calculateSemesterAverage(n1Rounded, n2Rounded) {
    if (n1Rounded === null || n2Rounded === null) return null;
    return normalizeFloat(((n1Rounded * WEIGHT_N1) + (n2Rounded * WEIGHT_N2)) / WEIGHT_TOTAL);
  }

  /**
   * Calcula a nota mínima necessária na Avaliação Final:
   * - afMinConservadora (clamped): critério conservador 10,0 - MS_arredondada (garante MF >= 5,0 sem depender de arredondamento)
   * - afMinArredondada: menor nota (0,0..10,0 em passos de 0,1) que atinge roundHalfUp1((MS + AF) / 2) >= 5,0
   */
  function calculateRequiredAF(msRounded) {
    if (msRounded === null || !Number.isFinite(msRounded)) return null;
    const rawRequired = normalizeFloat((FINAL_APPROVAL_THRESHOLD * 2) - msRounded); // 10 - MS_arredondada
    const possible = rawRequired <= MAX_GRADE;
    const clamped = roundHalfUp1(Math.max(MIN_GRADE, Math.min(MAX_GRADE, rawRequired)));

    let afMinArredondada = null;
    let mfWithArredExact = null;
    let mfWithArred = null;
    if (possible) {
      for (let t = 0; t <= 100; t++) {
        const candidate = t / 10;
        const mfExact = calculateFinalAverage(msRounded, candidate);
        const mfRounded = roundHalfUp1(mfExact);
        if (mfRounded >= FINAL_APPROVAL_THRESHOLD) {
          afMinArredondada = normalizeFloat(candidate);
          mfWithArredExact = mfExact;
          mfWithArred = mfRounded;
          break;
        }
      }
    }

    return {
      raw: rawRequired,
      clamped,
      possible,
      afMinConservadora: clamped,
      afMinArredondada,
      mfWithArredExact,
      mfWithArred
    };
  }

  /**
   * Calcula a Média Final (MF) exata após Avaliação Final: (MS_arredondada + AF) / 2.
   */
  function calculateFinalAverage(msRounded, af) {
    if (msRounded === null || af === null) return null;
    return normalizeFloat((msRounded + af) / 2);
  }

  /**
   * Constrói o texto da fórmula de uma etapa (estilo Q-Acadêmico).
   * - Modo padrão: ('AV01'+'AV02')/2
   * - Modo personalizado: ('AV01'*1+'AV02'*2)/3 + ATEX (omite *1 quando todos os pesos forem 1)
   */
  function formatStageFormula(stageSpec) {
    if (!stageSpec || !stageSpec.isCustom) {
      return "('AV01'+'AV02')/2";
    }
    const items = stageSpec.items || [];
    if (items.length === 0) return "('AV01'+'AV02')/2";

    const allWeightsOne = items.every((it) => Math.abs(it.weight - 1) < 1e-6);
    let basePart = '';
    if (items.length === 1) {
      basePart = `'${items[0].name}'`;
    } else if (allWeightsOne) {
      basePart = `(${items.map((it) => `'${it.name}'`).join('+')})/${items.length}`;
    } else {
      const terms = items.map((it) => `'${it.name}'*${formatWeight(it.weight)}`).join('+');
      basePart = `(${terms})/${formatWeight(stageSpec.totalWeight)}`;
    }

    const bonusSuffix =
      stageSpec.bonus && stageSpec.bonus.enabled ? ` + ${stageSpec.bonus.name}` : '';
    return `${basePart}${bonusSuffix}`;
  }

  /**
   * Normaliza e avalia uma etapa (N1 ou N2), no modo padrão ou personalizado.
   */
  function evaluateStageSpec(stageKey, stageName, rawGrades = {}, stageConfig = null) {
    const customStage =
      stageConfig &&
      typeof stageConfig === 'object' &&
      stageConfig[stageKey] &&
      typeof stageConfig[stageKey] === 'object' &&
      Array.isArray(stageConfig[stageKey].items) &&
      stageConfig[stageKey].items.length > 0
        ? stageConfig[stageKey]
        : null;

    const isCustom = Boolean(customStage);
    let items = [];
    let bonus = {
      enabled: false,
      name: 'ATEX',
      parsed: { state: 'empty', value: null, error: null },
      value: null,
      error: null
    };

    if (isCustom) {
      items = customStage.items.slice(0, 8).map((item, idx) => {
        const src = item && typeof item === 'object' ? item : {};
        const fallbackName = `AV${String(idx + 1).padStart(2, '0')}`;
        const name =
          typeof src.name === 'string' && src.name.trim() !== ''
            ? src.name.trim().slice(0, 12)
            : fallbackName;
        const weightNum =
          typeof src.weight === 'number'
            ? src.weight
            : Number(String(src.weight ?? '').trim().replace(',', '.'));
        const weight =
          Number.isFinite(weightNum) && weightNum > 0
            ? Math.round(weightNum * 100) / 100
            : 1;
        const parsed = parseGrade(src.value);
        return {
          id: typeof src.id === 'string' && src.id.trim() ? src.id.trim() : `${stageKey}_${idx + 1}`,
          name,
          weight,
          parsed,
          value: parsed.value,
          error: parsed.error,
          missingLabel: `${stageName} – ${name}`
        };
      });

      const rawBonus = customStage.bonus && typeof customStage.bonus === 'object' ? customStage.bonus : {};
      const bonusEnabled = Boolean(rawBonus.enabled);
      const bonusName =
        typeof rawBonus.name === 'string' && rawBonus.name.trim() !== ''
          ? rawBonus.name.trim().slice(0, 12)
          : 'ATEX';
      const bonusParsed = bonusEnabled
        ? parseGrade(rawBonus.value)
        : { state: 'empty', value: null, error: null };
      bonus = {
        enabled: bonusEnabled,
        name: bonusName,
        parsed: bonusParsed,
        value: bonusEnabled ? bonusParsed.value : null,
        error: bonusEnabled ? bonusParsed.error : null
      };
    } else {
      const av1Key = `${stageKey}Av1`;
      const av2Key = `${stageKey}Av2`;
      const p1 = parseGrade(rawGrades[av1Key]);
      const p2 = parseGrade(rawGrades[av2Key]);
      items = [
        {
          id: av1Key,
          name: 'AV1',
          weight: 1,
          parsed: p1,
          value: p1.value,
          error: p1.error,
          missingLabel: `${stageName} – AV1`
        },
        {
          id: av2Key,
          name: 'AV2',
          weight: 1,
          parsed: p2,
          value: p2.value,
          error: p2.error,
          missingLabel: `${stageName} – AV2`
        }
      ];
    }

    const totalWeight = normalizeFloat(items.reduce((acc, it) => acc + it.weight, 0)) || 1;
    const hasErrors = items.some((it) => Boolean(it.error)) || Boolean(bonus.error);
    const filledCount = items.filter((it) => it.value !== null).length;
    const missingItems = items.filter((it) => it.parsed.state === 'empty');
    const bonusFilled = bonus.enabled && bonus.value !== null;
    const bonusValue = bonusFilled ? bonus.value : 0;

    let baseExact = null;
    let rawTotal = null;
    let capped = false;
    let exact = null;
    let rounded = null;

    let partialExact = null;
    let partialRounded = null;
    let partialCapped = false;

    if (!hasErrors && missingItems.length === 0) {
      const weightedSum = items.reduce((sum, it) => sum + it.value * it.weight, 0);
      baseExact = normalizeFloat(weightedSum / totalWeight);
      rawTotal = normalizeFloat(baseExact + bonusValue);
      capped = rawTotal > MAX_GRADE + 1e-9;
      exact = capped ? MAX_GRADE : rawTotal;
      rounded = roundHalfUp1(exact);
    } else if (!hasErrors && (filledCount > 0 || bonusFilled)) {
      const filledWeightedSum = items.reduce(
        (sum, it) => (it.value !== null ? sum + it.value * it.weight : sum),
        0
      );
      const filledWeightSum = items.reduce(
        (sum, it) => (it.value !== null ? sum + it.weight : sum),
        0
      );
      const partialBase = filledWeightSum > 0 ? normalizeFloat(filledWeightedSum / filledWeightSum) : 0;
      const partialRaw = normalizeFloat(partialBase + bonusValue);
      partialCapped = partialRaw > MAX_GRADE + 1e-9;
      partialExact = partialCapped ? MAX_GRADE : partialRaw;
      partialRounded = roundHalfUp1(partialExact);
    }

    const spec = {
      key: stageKey,
      name: stageName,
      isCustom,
      items,
      bonus,
      bonusFilled,
      bonusValue,
      totalWeight,
      filledCount,
      totalCount: items.length,
      missingItems,
      hasErrors,
      baseExact,
      rawTotal,
      capped,
      exact,
      rounded,
      partialExact,
      partialRounded,
      partialCapped
    };
    spec.formulaText = formatStageFormula(spec);
    return spec;
  }

  /**
   * Simula a média de uma etapa substituindo itens vazios por `fillValue` (0, 10 ou nota candidata),
   * somando o bônus ativo (se preenchido) e aplicando o teto em 10,0.
   */
  function simulateStageSpec(stageSpec, fillValue) {
    const weightedSum = stageSpec.items.reduce((sum, it) => {
      const v = it.value !== null ? it.value : fillValue;
      return sum + v * it.weight;
    }, 0);
    const base = normalizeFloat(weightedSum / stageSpec.totalWeight);
    const rawTotal = normalizeFloat(base + stageSpec.bonusValue);
    const capped = rawTotal > MAX_GRADE + 1e-9;
    const exact = capped ? MAX_GRADE : rawTotal;
    const rounded = roundHalfUp1(exact);
    return { base, rawTotal, capped, exact, rounded };
  }

  /**
   * Simula a pipeline em cascata a partir das etapas N1 e N2 (padrão ou personalizadas).
   */
  function simulateCascadeFromStages(n1Stage, n2Stage, fillValue) {
    const n1Sim = simulateStageSpec(n1Stage, fillValue);
    const n2Sim = simulateStageSpec(n2Stage, fillValue);
    const msExact = calculateSemesterAverage(n1Sim.rounded, n2Sim.rounded);
    const ms = roundHalfUp1(msExact);
    return {
      n1Raw: n1Sim.exact,
      n1Rounded: n1Sim.rounded,
      n2Raw: n2Sim.exact,
      n2Rounded: n2Sim.rounded,
      msExact,
      ms
    };
  }

  /**
   * Busca a menor nota igual (0,0 a 10,0 em passos de 0,1) nas avaliações restantes
   * usando a própria pipeline em cascata das etapas N1 e N2.
   */
  function calculateSafeTargetGradeFromStages(n1Stage, n2Stage, targetRounded) {
    for (let t = 0; t <= 100; t++) {
      const candidate = t / 10;
      const sim = simulateCascadeFromStages(n1Stage, n2Stage, candidate);
      if (sim.ms >= targetRounded) {
        return normalizeFloat(candidate);
      }
    }
    return null;
  }

  /**
   * Calcula a meta para fechar uma etapa (N1 ou N2) com média 7,0 considerando pesos arbitrários e bônus.
   */
  function calculateStageTargetFromSpec(stage) {
    if (!stage || stage.hasErrors || stage.missingItems.length === 0) return null;
    if (stage.filledCount === 0 && !stage.bonusFilled) return null;

    const filledWeightedSum = stage.items.reduce(
      (sum, it) => (it.value !== null ? sum + it.value * it.weight : sum),
      0
    );
    const missingWeight = normalizeFloat(
      stage.missingItems.reduce((sum, it) => sum + it.weight, 0)
    );
    if (!missingWeight || missingWeight <= 0) return null;

    const missingCount = stage.missingItems.length;
    const missingExam = missingCount === 1 ? stage.missingItems[0].name : `${missingCount} restantes`;
    const missingLabel =
      missingCount === 1
        ? stage.missingItems[0].missingLabel
        : formatMissingList(stage.missingItems.map((it) => it.missingLabel));

    const b = stage.bonusValue;
    const rawArred = ((TARGET_DIRECT_EXACT - b) * stage.totalWeight - filledWeightedSum) / missingWeight;
    const rawExata = ((APPROVAL_THRESHOLD - b) * stage.totalWeight - filledWeightedSum) / missingWeight;

    const metaArredRaw = Math.ceil(rawArred * 10 - 1e-9) / 10;
    const metaExataRaw = Math.ceil(rawExata * 10 - 1e-9) / 10;

    const alreadyGuaranteed = rawArred <= 1e-9;
    const possible = alreadyGuaranteed || metaArredRaw <= MAX_GRADE;
    const metaArred = alreadyGuaranteed
      ? 0
      : possible
      ? normalizeFloat(Math.max(0, metaArredRaw))
      : null;
    const metaExata = rawExata <= 1e-9
      ? 0
      : metaExataRaw <= MAX_GRADE
      ? normalizeFloat(Math.max(0, metaExataRaw))
      : null;

    const maxSim = simulateStageSpec(stage, MAX_GRADE);
    const maxEtapaExact = maxSim.exact;
    const maxEtapa = maxSim.rounded;

    let message = '';
    let messageNoExact = '';
    let shortLabel = '';
    let shortLabelNoExact = '';

    if (alreadyGuaranteed) {
      const remainingPhrase =
        missingCount === 1
          ? `em ${missingLabel}`
          : `nas ${missingCount} avaliações restantes`;
      message = `${stage.name}: média 7,0 já garantida mesmo com 0,0 ${remainingPhrase}!`;
      messageNoExact = message;
      shortLabel = `Meta 7,0 já garantida na ${stage.name}!`;
      shortLabelNoExact = shortLabel;
    } else if (possible) {
      const hasDistinctExact = metaExata !== null && Math.abs(metaExata - metaArred) > 1e-6;
      const exactNote = hasDistinctExact ? ` (exato: ${formatGrade(metaExata)})` : '';
      if (missingCount === 1) {
        message = `Para fechar ${stage.name} com 7,0: tire ${formatGrade(metaArred)} em ${missingLabel}${exactNote}.`;
        messageNoExact = `Para fechar ${stage.name} com 7,0: tire ${formatGrade(metaArred)} em ${missingLabel}.`;
        shortLabel = `Meta para 7,0: ${formatGrade(metaArred)} em ${missingExam}${exactNote}`;
        shortLabelNoExact = `Meta para 7,0: ${formatGrade(metaArred)} em ${missingExam}`;
      } else {
        message = `Para fechar ${stage.name} com 7,0: média ${formatGrade(metaArred)} nas ${missingCount} avaliações restantes${exactNote}.`;
        messageNoExact = `Para fechar ${stage.name} com 7,0: média ${formatGrade(metaArred)} nas ${missingCount} avaliações restantes.`;
        shortLabel = `Meta para 7,0: média ${formatGrade(metaArred)} nas ${missingCount} restantes${exactNote}`;
        shortLabelNoExact = `Meta para 7,0: média ${formatGrade(metaArred)} nas ${missingCount} restantes`;
      }
    } else {
      const remainingPhrase =
        missingCount === 1
          ? `em ${missingLabel}`
          : `nas ${missingCount} avaliações restantes`;
      message = `${stage.name}: mesmo com 10,0 ${remainingPhrase}, a média máxima é ${formatGrade(maxEtapa)}.`;
      messageNoExact = message;
      shortLabel = `Máx. possível na ${stage.name}: ${formatGrade(maxEtapa)} (abaixo de 7,0)`;
      shortLabelNoExact = shortLabel;
    }

    return {
      stage: stage.name,
      missingExam,
      missingLabel,
      missingCount,
      alreadyGuaranteed,
      possible,
      metaArred,
      metaExata,
      maxEtapa,
      maxEtapaExact,
      message,
      messageNoExact,
      shortLabel,
      shortLabelNoExact
    };
  }

  /**
   * Calcula a projeção ao vivo para disciplinas parciais usando as etapas N1 e N2 (padrão ou personalizadas).
   */
  function calculatePartialProjectionFromStages(n1Stage, n2Stage) {
    const missingItems = [...n1Stage.missingItems, ...n2Stage.missingItems];
    const totalCount = n1Stage.totalCount + n2Stage.totalCount;
    const filledCount = n1Stage.filledCount + n2Stage.filledCount;
    const hasAnyFilled = filledCount > 0 || n1Stage.bonusFilled || n2Stage.bonusFilled;

    if (!hasAnyFilled || missingItems.length === 0) {
      return null;
    }

    const missingFields = missingItems.map((it) => it.id);
    const missingLabels = missingItems.map((it) => it.missingLabel);

    const zeroSim = simulateCascadeFromStages(n1Stage, n2Stage, MIN_GRADE);
    const msParcialExact = zeroSim.msExact;
    const msParcial = zeroSim.ms;

    const maxSim = simulateCascadeFromStages(n1Stage, n2Stage, MAX_GRADE);
    const msMaximaExact = maxSim.msExact;
    const msMaxima = maxSim.ms;

    const n1MissingWeightShare =
      (n1Stage.missingItems.reduce((s, it) => s + it.weight, 0) / n1Stage.totalWeight) *
      (WEIGHT_N1 / WEIGHT_TOTAL);
    const n2MissingWeightShare =
      (n2Stage.missingItems.reduce((s, it) => s + it.weight, 0) / n2Stage.totalWeight) *
      (WEIGHT_N2 / WEIGHT_TOTAL);
    const missingWeightSum = normalizeFloat(n1MissingWeightShare + n2MissingWeightShare);

    let situacaoParcialCode = 'failed';
    let situacaoParcialLabel = 'Parcial · Reprovado direto';
    let situacaoParcialShort = 'Reprovado direto';
    let situacaoParcialCardLabel = 'Parcial (Reprov.)';
    let directGuaranteed = false;

    if (msParcial >= APPROVAL_THRESHOLD) {
      situacaoParcialCode = 'approved';
      situacaoParcialLabel = 'Aprovação direta garantida';
      situacaoParcialShort = 'Aprovado diretamente';
      situacaoParcialCardLabel = 'Aprov. garantida';
      directGuaranteed = true;
    } else if (msParcial >= FINAL_EXAM_MIN_THRESHOLD) {
      situacaoParcialCode = 'final_exam';
      situacaoParcialLabel = 'Parcial · Avaliação Final (AF)';
      situacaoParcialShort = 'AF';
      situacaoParcialCardLabel = 'Parcial (AF)';
    }

    const canPassDirect = msMaxima >= APPROVAL_THRESHOLD;
    const canReachAF = msMaxima >= FINAL_EXAM_MIN_THRESHOLD;

    const neededForDirect = directGuaranteed
      ? 0
      : canPassDirect
      ? calculateSafeTargetGradeFromStages(n1Stage, n2Stage, APPROVAL_THRESHOLD)
      : null;

    const neededForAF =
      msParcial >= FINAL_EXAM_MIN_THRESHOLD
        ? 0
        : canReachAF
        ? calculateSafeTargetGradeFromStages(n1Stage, n2Stage, FINAL_EXAM_MIN_THRESHOLD)
        : null;

    const missingCount = missingLabels.length;
    const missingText = formatMissingList(missingLabels);
    const missingLine = missingCount === 1 ? `Falta: ${missingText}` : `Faltam: ${missingText}`;

    let guidanceType = 'needed';
    let message = '';
    let targetLabel = null;
    let neededValue = null;

    if (directGuaranteed) {
      guidanceType = 'secured';
      const remainingPhrase =
        missingCount === 1
          ? `em ${missingLabels[0]}`
          : `nas ${missingCount} notas restantes`;
      message = `Aprovação direta garantida! Mesmo com 0,0 ${remainingPhrase}, sua MS será ${formatGrade(msParcial)} (máx. ${formatGrade(msMaxima)}).`;
      targetLabel = missingCount === 1 ? `Nota necessária em ${missingLabels[0]}` : 'Média necessária nas restantes';
      neededValue = 0;
    } else if (canPassDirect) {
      guidanceType = 'needed';
      if (missingCount === 1) {
        message = `Sem a nota restante: ${situacaoParcialShort} · Para MS 7,0: tire ${formatGrade(neededForDirect)} em ${missingLabels[0]} (máx. ${formatGrade(msMaxima)}).`;
        targetLabel = `Nota mínima em ${missingLabels[0]}`;
      } else {
        message = `Sem as notas restantes: ${situacaoParcialShort} · Para MS 7,0: média ${formatGrade(neededForDirect)} nas ${missingCount} notas restantes (máx. ${formatGrade(msMaxima)}).`;
        targetLabel = 'Média necessária nas restantes';
      }
      neededValue = neededForDirect;
    } else if (canReachAF) {
      guidanceType = 'impossible_direct';
      if (msParcial >= FINAL_EXAM_MIN_THRESHOLD) {
        const remainingPhrase = missingCount === 1 ? 'na nota restante' : 'nas restantes';
        message = `Mesmo com 10,0 ${remainingPhrase}, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada).`;
        targetLabel = 'MS máxima possível';
        neededValue = msMaxima;
      } else {
        if (missingCount === 1) {
          message = `Sem a nota restante: ${situacaoParcialShort} · Mesmo com 10,0, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada). Para alcançar MS 3,0: tire ${formatGrade(neededForAF)} em ${missingLabels[0]}.`;
          targetLabel = `Nota mínima em ${missingLabels[0]} (para AF)`;
        } else {
          message = `Sem as notas restantes: ${situacaoParcialShort} · Mesmo com 10,0 nas restantes, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada). Para alcançar MS 3,0: média ${formatGrade(neededForAF)} nas ${missingCount} restantes.`;
          targetLabel = 'Média nas restantes (para AF)';
        }
        neededValue = neededForAF;
      }
    } else {
      guidanceType = 'impossible_all';
      const remainingPhrase = missingCount === 1 ? 'na nota restante' : 'nas restantes';
      message = `Mesmo com 10,0 ${remainingPhrase}, a MS máxima é ${formatGrade(msMaxima)} — não é mais possível alcançar a AF (reprovação direta confirmada).`;
      targetLabel = 'MS máxima possível';
      neededValue = msMaxima;
    }

    const partialFormulaResult = differsFromRounded(msParcialExact, msParcial)
      ? `${formatExactGrade(msParcialExact)} → ${formatGrade(msParcial)}`
      : formatGrade(msParcial);
    const partialFormulaText = `Prévia (vazios = 0): ((${formatGrade(zeroSim.n1Rounded)} × 2) + (${formatGrade(zeroSim.n2Rounded)} × 3)) ÷ 5 = ${partialFormulaResult}`;
    const partialFormulaTextNoExact = `Prévia (vazios = 0): ((${formatGrade(zeroSim.n1Rounded)} × 2) + (${formatGrade(zeroSim.n2Rounded)} × 3)) ÷ 5 = ${formatGrade(msParcial)}`;

    return {
      filledCount,
      totalCount,
      missingCount,
      missingFields,
      missingLabels,
      missingLine,
      missingWeightSum,
      msParcialExact,
      msParcial,
      msMaximaExact,
      msMaxima,
      situacaoParcialCode,
      situacaoParcialLabel,
      situacaoParcialShort,
      situacaoParcialCardLabel,
      directGuaranteed,
      canPassDirect,
      canReachAF,
      neededForDirect,
      neededForAF,
      partialFormulaText,
      partialFormulaTextNoExact,
      guidance: {
        type: guidanceType,
        message,
        targetLabel,
        neededValue,
        achievableDirect: canPassDirect
      }
    };
  }

  /**
   * Simula a pipeline em cascata substituindo campos vazios por `fillValue` (0, 10 ou nota candidata).
   */
  function simulateCascadeMS(values, fillValue) {
    const n1Raw = calculateStageAverage(
      values.n1Av1 !== null ? values.n1Av1 : fillValue,
      values.n1Av2 !== null ? values.n1Av2 : fillValue
    );
    const n2Raw = calculateStageAverage(
      values.n2Av1 !== null ? values.n2Av1 : fillValue,
      values.n2Av2 !== null ? values.n2Av2 : fillValue
    );
    const n1Rounded = roundHalfUp1(n1Raw);
    const n2Rounded = roundHalfUp1(n2Raw);
    const msExact = calculateSemesterAverage(n1Rounded, n2Rounded);
    const ms = roundHalfUp1(msExact);
    return { n1Raw, n1Rounded, n2Raw, n2Rounded, msExact, ms };
  }

  /**
   * Busca a menor nota igual (0,0 a 10,0 em passos de 0,1) nas avaliações restantes
   * que faz a própria pipeline em cascata atingir `ms >= targetRounded` (7,0 ou 3,0).
   */
  function calculateSafeTargetGrade(values, targetRounded) {
    for (let t = 0; t <= 100; t++) {
      const candidate = t / 10;
      const sim = simulateCascadeMS(values, candidate);
      if (sim.ms >= targetRounded) {
        return normalizeFloat(candidate);
      }
    }
    return null;
  }

  /**
   * Calcula a meta para fechar uma etapa (N1 ou N2) com média 7,0 quando exatamente
   * 1 das 2 provas da etapa está preenchida e válida (funciona tanto se faltar AV2 quanto AV1).
   * Retorna null quando a etapa tem 0 ou 2 provas preenchidas ou algum campo inválido.
   */
  function calculateStageTarget(stageName, av1, av2, av1Error, av2Error) {
    if (av1Error || av2Error) return null;
    const hasAv1 = av1 !== null;
    const hasAv2 = av2 !== null;
    if (hasAv1 === hasAv2) return null;

    const existingGrade = hasAv1 ? av1 : av2;
    const missingExam = hasAv1 ? 'AV2' : 'AV1';
    const missingLabel = `${stageName} – ${missingExam}`;

    const rawArred = (2 * TARGET_DIRECT_EXACT) - existingGrade; // 2 * 6,95 - notaExistente
    const rawExata = (2 * APPROVAL_THRESHOLD) - existingGrade;  // 2 * 7,00 - notaExistente

    const metaArredRaw = Math.ceil(rawArred * 10 - 1e-9) / 10;
    const metaExataRaw = Math.ceil(rawExata * 10 - 1e-9) / 10;

    const possible = metaArredRaw <= MAX_GRADE;
    const metaArred = possible ? normalizeFloat(Math.max(0, metaArredRaw)) : null;
    const metaExata = metaExataRaw <= MAX_GRADE ? normalizeFloat(Math.max(0, metaExataRaw)) : null;

    const maxEtapaExact = calculateStageAverage(existingGrade, MAX_GRADE);
    const maxEtapa = roundHalfUp1(maxEtapaExact);

    let message = '';
    let messageNoExact = '';
    let shortLabel = '';
    let shortLabelNoExact = '';
    if (possible) {
      const hasDistinctExact = metaExata !== null && Math.abs(metaExata - metaArred) > 1e-6;
      const exactNote = hasDistinctExact ? ` (exato: ${formatGrade(metaExata)})` : '';
      message = `Para fechar ${stageName} com 7,0: tire ${formatGrade(metaArred)} em ${missingLabel}${exactNote}.`;
      messageNoExact = `Para fechar ${stageName} com 7,0: tire ${formatGrade(metaArred)} em ${missingLabel}.`;
      shortLabel = `Meta para 7,0: ${formatGrade(metaArred)} em ${missingExam}${exactNote}`;
      shortLabelNoExact = `Meta para 7,0: ${formatGrade(metaArred)} em ${missingExam}`;
    } else {
      message = `${stageName}: mesmo com 10,0 em ${missingLabel}, a média máxima é ${formatGrade(maxEtapa)}.`;
      messageNoExact = message;
      shortLabel = `Máx. possível na ${stageName}: ${formatGrade(maxEtapa)} (abaixo de 7,0)`;
      shortLabelNoExact = shortLabel;
    }

    return {
      stage: stageName,
      missingExam,
      missingLabel,
      existingGrade,
      possible,
      metaArred,
      metaExata,
      maxEtapa,
      maxEtapaExact,
      message,
      messageNoExact,
      shortLabel,
      shortLabelNoExact
    };
  }

  /**
   * Calcula a projeção ao vivo para disciplinas com 1, 2 ou 3 notas preenchidas.
   * NÃO altera os campos nem grava 0; substitui campos vazios por 0 (msParcial) e 10 (msMaxima)
   * exclusivamente para a prévia matemática.
   */
  function calculatePartialProjection(values) {
    const missingSpecs = EVALUATION_SPECS.filter((spec) => values[spec.key] === null);
    const filledCount = EVALUATION_SPECS.length - missingSpecs.length;
    const missingFields = missingSpecs.map((s) => s.key);
    const missingLabels = missingSpecs.map((s) => s.label);

    if (filledCount === 0 || filledCount === 4) {
      return null;
    }

    const zeroSim = simulateCascadeMS(values, MIN_GRADE);
    const msParcialExact = zeroSim.msExact;
    const msParcial = zeroSim.ms;

    const maxSim = simulateCascadeMS(values, MAX_GRADE);
    const msMaximaExact = maxSim.msExact;
    const msMaxima = maxSim.ms;

    const missingWeightSum = normalizeFloat(
      missingSpecs.reduce((acc, spec) => acc + spec.weight, 0)
    );

    // Situação parcial baseada em msParcial arredondada
    let situacaoParcialCode = 'failed'; // 'approved' | 'final_exam' | 'failed'
    let situacaoParcialLabel = 'Parcial · Reprovado direto';
    let situacaoParcialShort = 'Reprovado direto';
    let situacaoParcialCardLabel = 'Parcial (Reprov.)';
    let directGuaranteed = false;

    if (msParcial >= APPROVAL_THRESHOLD) {
      situacaoParcialCode = 'approved';
      situacaoParcialLabel = 'Aprovação direta garantida';
      situacaoParcialShort = 'Aprovado diretamente';
      situacaoParcialCardLabel = 'Aprov. garantida';
      directGuaranteed = true;
    } else if (msParcial >= FINAL_EXAM_MIN_THRESHOLD) {
      situacaoParcialCode = 'final_exam';
      situacaoParcialLabel = 'Parcial · Avaliação Final (AF)';
      situacaoParcialShort = 'AF';
      situacaoParcialCardLabel = 'Parcial (AF)';
    }

    const canPassDirect = msMaxima >= APPROVAL_THRESHOLD;
    const canReachAF = msMaxima >= FINAL_EXAM_MIN_THRESHOLD;

    const neededForDirect = directGuaranteed
      ? 0
      : canPassDirect
      ? calculateSafeTargetGrade(values, APPROVAL_THRESHOLD)
      : null;

    const neededForAF =
      msParcial >= FINAL_EXAM_MIN_THRESHOLD
        ? 0
        : canReachAF
        ? calculateSafeTargetGrade(values, FINAL_EXAM_MIN_THRESHOLD)
        : null;

    const missingCount = missingLabels.length;
    const missingText = formatMissingList(missingLabels);
    const missingLine = missingCount === 1 ? `Falta: ${missingText}` : `Faltam: ${missingText}`;

    // Mensagem de projeção / orientação concisa e clara
    let guidanceType = 'needed';
    let message = '';
    let targetLabel = null;
    let neededValue = null;

    if (directGuaranteed) {
      guidanceType = 'secured';
      const remainingPhrase =
        missingCount === 1
          ? `em ${missingLabels[0]}`
          : `nas ${missingCount} notas restantes`;
      message = `Aprovação direta garantida! Mesmo com 0,0 ${remainingPhrase}, sua MS será ${formatGrade(msParcial)} (máx. ${formatGrade(msMaxima)}).`;
      targetLabel = missingCount === 1 ? `Nota necessária em ${missingLabels[0]}` : 'Média necessária nas restantes';
      neededValue = 0;
    } else if (canPassDirect) {
      guidanceType = 'needed';
      if (missingCount === 1) {
        message = `Sem a nota restante: ${situacaoParcialShort} · Para MS 7,0: tire ${formatGrade(neededForDirect)} em ${missingLabels[0]} (máx. ${formatGrade(msMaxima)}).`;
        targetLabel = `Nota mínima em ${missingLabels[0]}`;
      } else {
        message = `Sem as notas restantes: ${situacaoParcialShort} · Para MS 7,0: média ${formatGrade(neededForDirect)} nas ${missingCount} notas restantes (máx. ${formatGrade(msMaxima)}).`;
        targetLabel = 'Média necessária nas restantes';
      }
      neededValue = neededForDirect;
    } else if (canReachAF) {
      guidanceType = 'impossible_direct';
      if (msParcial >= FINAL_EXAM_MIN_THRESHOLD) {
        const remainingPhrase = missingCount === 1 ? 'na nota restante' : 'nas restantes';
        message = `Mesmo com 10,0 ${remainingPhrase}, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada).`;
        targetLabel = 'MS máxima possível';
        neededValue = msMaxima;
      } else {
        if (missingCount === 1) {
          message = `Sem a nota restante: ${situacaoParcialShort} · Mesmo com 10,0, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada). Para alcançar MS 3,0: tire ${formatGrade(neededForAF)} em ${missingLabels[0]}.`;
          targetLabel = `Nota mínima em ${missingLabels[0]} (para AF)`;
        } else {
          message = `Sem as notas restantes: ${situacaoParcialShort} · Mesmo com 10,0 nas restantes, a MS máxima é ${formatGrade(msMaxima)} (AF confirmada). Para alcançar MS 3,0: média ${formatGrade(neededForAF)} nas ${missingCount} restantes.`;
          targetLabel = 'Média nas restantes (para AF)';
        }
        neededValue = neededForAF;
      }
    } else {
      guidanceType = 'impossible_all';
      const remainingPhrase = missingCount === 1 ? 'na nota restante' : 'nas restantes';
      message = `Mesmo com 10,0 ${remainingPhrase}, a MS máxima é ${formatGrade(msMaxima)} — não é mais possível alcançar a AF (reprovação direta confirmada).`;
      targetLabel = 'MS máxima possível';
      neededValue = msMaxima;
    }

    const partialFormulaResult = differsFromRounded(msParcialExact, msParcial)
      ? `${formatExactGrade(msParcialExact)} → ${formatGrade(msParcial)}`
      : formatGrade(msParcial);
    const partialFormulaText = `Prévia (vazios = 0): ((${formatGrade(zeroSim.n1Rounded)} × 2) + (${formatGrade(zeroSim.n2Rounded)} × 3)) ÷ 5 = ${partialFormulaResult}`;
    const partialFormulaTextNoExact = `Prévia (vazios = 0): ((${formatGrade(zeroSim.n1Rounded)} × 2) + (${formatGrade(zeroSim.n2Rounded)} × 3)) ÷ 5 = ${formatGrade(msParcial)}`;

    return {
      filledCount,
      missingCount,
      missingFields,
      missingLabels,
      missingLine,
      missingWeightSum,
      msParcialExact,
      msParcial,
      msMaximaExact,
      msMaxima,
      situacaoParcialCode,
      situacaoParcialLabel,
      situacaoParcialShort,
      situacaoParcialCardLabel,
      directGuaranteed,
      canPassDirect,
      canReachAF,
      neededForDirect,
      neededForAF,
      partialFormulaText,
      partialFormulaTextNoExact,
      guidance: {
        type: guidanceType,
        message,
        targetLabel,
        neededValue,
        achievableDirect: canPassDirect
      }
    };
  }

  /**
   * Calcula a orientação para estados pendente (0 notas) ou parcial (1 a 3 notas).
   */
  function calculateMissingGuidance(grades) {
    const filledCount = EVALUATION_SPECS.filter((s) => grades[s.key] !== null).length;

    if (filledCount === 0) {
      return {
        type: 'pending',
        message: 'Preencha as notas de N1 e N2 para ver a prévia ao vivo e calcular sua média semestral.',
        targetLabel: null,
        neededValue: null,
        achievableDirect: true
      };
    }

    if (filledCount === 4) {
      return null;
    }

    const partial = calculatePartialProjection(grades);
    return partial ? partial.guidance : null;
  }

  /**
   * Avalia completamente uma disciplina a partir de suas notas brutas e configuração opcional de etapas.
   * - Totalmente retrocompatível: quando stageConfig é omitido/nulo, usa o modo padrão (AV1/AV2 peso 1).
   * - Não grava 0 nem altera as entradas vazias.
   * - Suporta avaliações (1..8), pesos customizados e ponto extra (ATEX) com teto em 10,0 por etapa.
   */
  function evaluateSubject(rawGrades = {}, stageConfig = null) {
    const n1Stage = evaluateStageSpec('n1', 'N1', rawGrades, stageConfig);
    const n2Stage = evaluateStageSpec('n2', 'N2', rawGrades, stageConfig);
    const afParsed = parseGrade(rawGrades.af);

    const parsedStd = {
      n1Av1: parseGrade(rawGrades.n1Av1),
      n1Av2: parseGrade(rawGrades.n1Av2),
      n2Av1: parseGrade(rawGrades.n2Av1),
      n2Av2: parseGrade(rawGrades.n2Av2)
    };

    const errors = {
      n1Av1: n1Stage.isCustom ? null : n1Stage.items[0].error,
      n1Av2: n1Stage.isCustom ? null : n1Stage.items[1].error,
      n2Av1: n2Stage.isCustom ? null : n2Stage.items[0].error,
      n2Av2: n2Stage.isCustom ? null : n2Stage.items[1].error,
      af: afParsed.error
    };

    const hasCoreErrors = Boolean(n1Stage.hasErrors || n2Stage.hasErrors);
    const values = {
      n1Av1: n1Stage.isCustom ? (n1Stage.items[0] ? n1Stage.items[0].value : null) : parsedStd.n1Av1.value,
      n1Av2: n1Stage.isCustom ? (n1Stage.items[1] ? n1Stage.items[1].value : null) : parsedStd.n1Av2.value,
      n2Av1: n2Stage.isCustom ? (n2Stage.items[0] ? n2Stage.items[0].value : null) : parsedStd.n2Av1.value,
      n2Av2: n2Stage.isCustom ? (n2Stage.items[1] ? n2Stage.items[1].value : null) : parsedStd.n2Av2.value,
      af: afParsed.value
    };

    const missingItemsAll = [...n1Stage.missingItems, ...n2Stage.missingItems];
    const missingLabels = missingItemsAll.map((it) => it.missingLabel);
    const totalEvaluations = n1Stage.totalCount + n2Stage.totalCount;
    const filledCount = n1Stage.filledCount + n2Stage.filledCount;
    const hasAnyInput = filledCount > 0 || n1Stage.bonusFilled || n2Stage.bonusFilled;

    const evaluationStatuses = [...n1Stage.items, ...n2Stage.items].map((it) => {
      if (it.error) return 'invalid';
      if (it.value !== null) return 'valid';
      return 'empty';
    });

    // Médias brutas e arredondadas em cascata (1 casa decimal half-up em cada etapa)
    const n1Exact = n1Stage.exact;
    const n2Exact = n2Stage.exact;
    const n1 = n1Stage.rounded;
    const n2 = n2Stage.rounded;

    // MS usa N1 e N2 já arredondadas (cascata fiel ao Q-Acadêmico)
    const msExact = hasCoreErrors ? null : calculateSemesterAverage(n1, n2);
    const ms = roundHalfUp1(msExact);

    // Projeção ao vivo quando há notas faltando e ao menos 1 nota/bônus preenchido sem erros
    const partial =
      !hasCoreErrors && hasAnyInput && missingItemsAll.length > 0
        ? calculatePartialProjectionFromStages(n1Stage, n2Stage)
        : null;

    // Meta dentro da própria etapa (N1 e/ou N2 = 7,0)
    const stageTargets = {
      n1: calculateStageTargetFromSpec(n1Stage),
      n2: calculateStageTargetFromSpec(n2Stage)
    };

    // Determinação da situação acadêmica semestral
    let statusCode = 'pending'; // 'pending' | 'partial' | 'invalid' | 'approved' | 'final_exam' | 'failed'
    let statusLabel = 'Pendente';
    let statusShortLabel = 'Pendente';
    let dashboardBucket = 'pending'; // 'approved' | 'final_exam' | 'failed' | 'pending'

    // Campos da Avaliação Final (só populados quando todas as notas válidas e 3,0 <= MS_arredondada < 7,0)
    let needsAF = false;
    let requiredAF = null;
    let mfExact = null;
    let mf = null;
    let finalStatusCode = null; // 'waiting' | 'approved_af' | 'failed_af' | 'invalid_af'
    let finalStatusLabel = null;

    if (hasCoreErrors) {
      statusCode = 'invalid';
      statusLabel = 'Nota inválida';
      statusShortLabel = 'Revisar';
      dashboardBucket = 'pending';
    } else if (!hasAnyInput) {
      statusCode = 'pending';
      statusLabel = 'Pendente';
      statusShortLabel = 'Pendente';
      dashboardBucket = 'pending';
    } else if (missingItemsAll.length > 0) {
      statusCode = 'partial';
      statusLabel = partial ? partial.situacaoParcialLabel : 'Parcial';
      statusShortLabel = partial ? partial.situacaoParcialCardLabel : 'Parcial';
      dashboardBucket = 'pending';
    } else if (ms >= APPROVAL_THRESHOLD) {
      statusCode = 'approved';
      statusLabel = 'Aprovado diretamente';
      statusShortLabel = 'Aprovado';
      dashboardBucket = 'approved';
    } else if (ms >= FINAL_EXAM_MIN_THRESHOLD) {
      statusCode = 'final_exam';
      statusLabel = 'Avaliação Final (AF)';
      statusShortLabel = 'Avaliação Final';
      dashboardBucket = 'final_exam';
      needsAF = true;
      requiredAF = calculateRequiredAF(ms);

      if (errors.af) {
        finalStatusCode = 'invalid_af';
        finalStatusLabel = 'Nota da AF inválida';
      } else if (values.af !== null) {
        mfExact = calculateFinalAverage(ms, values.af);
        mf = roundHalfUp1(mfExact);
        if (mf >= FINAL_APPROVAL_THRESHOLD) {
          finalStatusCode = 'approved_af';
          finalStatusLabel = 'Aprovado na AF';
          dashboardBucket = 'approved';
        } else {
          finalStatusCode = 'failed_af';
          finalStatusLabel = 'Reprovado na AF';
          dashboardBucket = 'failed';
        }
      } else {
        finalStatusCode = 'waiting';
        finalStatusLabel = 'Aguardando nota da AF';
      }
    } else {
      statusCode = 'failed';
      statusLabel = 'Reprovado diretamente';
      statusShortLabel = 'Reprovado';
      dashboardBucket = 'failed';
    }

    const guidance = hasCoreErrors
      ? {
          type: 'error',
          message: 'Corrija os campos com valores inválidos para concluir o cálculo.',
          targetLabel: null,
          neededValue: null,
          achievableDirect: false
        }
      : partial
      ? partial.guidance
      : !hasAnyInput
      ? {
          type: 'pending',
          message: 'Preencha as notas de N1 e N2 para ver a prévia ao vivo e calcular sua média semestral.',
          targetLabel: null,
          neededValue: null,
          achievableDirect: true
        }
      : null;

    // Fórmula preenchida para transparência do cálculo (reflete N1 e N2 arredondadas usadas na cascata)
    let formulaText = 'MS = ((N1 × 2) + (N2 × 3)) ÷ 5';
    let formulaTextNoExact = formulaText;
    if (n1 !== null && n2 !== null && msExact !== null && ms !== null) {
      const msResult = differsFromRounded(msExact, ms)
        ? `${formatExactGrade(msExact)} → ${formatGrade(ms)}`
        : formatGrade(ms);
      formulaText = `((${formatGrade(n1)} × 2) + (${formatGrade(n2)} × 3)) ÷ 5 = ${msResult}`;
      formulaTextNoExact = `((${formatGrade(n1)} × 2) + (${formatGrade(n2)} × 3)) ÷ 5 = ${formatGrade(ms)}`;
    } else if (partial) {
      formulaText = partial.partialFormulaText;
      formulaTextNoExact = partial.partialFormulaTextNoExact;
    }

    let finalFormulaText = 'MF = (MS + AF) ÷ 2';
    let finalFormulaTextNoExact = finalFormulaText;
    if (needsAF && ms !== null && mfExact !== null && mf !== null && values.af !== null) {
      const afDisplay = differsFromRounded(values.af, roundHalfUp1(values.af))
        ? formatExactGrade(values.af)
        : formatGrade(values.af);
      const mfResult = differsFromRounded(mfExact, mf)
        ? `${formatExactGrade(mfExact)} → ${formatGrade(mf)}`
        : formatGrade(mf);
      finalFormulaText = `(${formatGrade(ms)} + ${afDisplay}) ÷ 2 = ${mfResult}`;
      finalFormulaTextNoExact = `(${formatGrade(ms)} + ${afDisplay}) ÷ 2 = ${formatGrade(mf)}`;
    }

    return {
      values,
      errors,
      hasCoreErrors,
      filledCount,
      totalEvaluations,
      evaluationStatuses,
      missingLabels,
      stages: {
        n1: n1Stage,
        n2: n2Stage
      },
      n1Exact,
      n2Exact,
      msExact,
      mfExact,
      n1,
      n2,
      ms,
      partial,
      stageTargets,
      statusCode,
      statusLabel,
      statusShortLabel,
      dashboardBucket,
      needsAF,
      requiredAF,
      mf,
      finalStatusCode,
      finalStatusLabel,
      guidance,
      formulaText,
      formulaTextNoExact,
      finalFormulaText,
      finalFormulaTextNoExact
    };
  }

  /**
   * Avalia frequência e controle de faltas com base na carga horária variável.
   * - maxAbsences = Math.floor((workload * absenceLimitPct) / 100 + 1e-9) (conservador)
   * - remaining = maxAbsences - absences (pode ser negativo se exceder)
   * - attendancePct = roundHalfUp1(clamp(0..100, ((workload - absences) / workload) * 100))
   */
  function evaluateAttendance(raw = {}) {
    const rawWorkload = raw && raw.workload !== undefined ? raw.workload : null;
    const rawLimitPct = raw && raw.absenceLimitPct !== undefined ? raw.absenceLimitPct : 25;
    const rawAbsences = raw && raw.absences !== undefined ? raw.absences : 0;

    let workload = null;
    let workloadError = null;
    if (rawWorkload !== null && rawWorkload !== undefined && String(rawWorkload).trim() !== '') {
      const str = String(rawWorkload).trim();
      if (!/^\d+$/.test(str)) {
        workloadError = 'Informe um número inteiro positivo (ex.: 80).';
      } else {
        const num = Number(str);
        if (!Number.isFinite(num) || num <= 0) {
          workloadError = 'A carga horária deve ser maior que zero.';
        } else {
          workload = num;
        }
      }
    }

    let absenceLimitPct = 25;
    let limitPctError = null;
    if (rawLimitPct !== null && rawLimitPct !== undefined && String(rawLimitPct).trim() !== '') {
      const str = String(rawLimitPct).trim().replace(',', '.');
      if (!/^\d*(\.\d+)?$/.test(str) || str === '.') {
        limitPctError = 'Informe um percentual válido (1 a 100).';
      } else {
        const num = Number(str);
        if (!Number.isFinite(num) || num < 1 || num > 100) {
          limitPctError = 'O limite deve estar entre 1% e 100%.';
        } else {
          absenceLimitPct = normalizeFloat(num);
        }
      }
    }

    const absencesNum = Number(rawAbsences);
    const absences = Number.isInteger(absencesNum) && absencesNum >= 0 ? absencesNum : 0;

    if (workload === null || workloadError || limitPctError) {
      return {
        configured: false,
        workload,
        absenceLimitPct,
        absences,
        workloadError,
        limitPctError,
        maxAbsences: null,
        remaining: null,
        attendancePct: null,
        attendancePctText: '—',
        usagePct: 0,
        statusCode: 'unconfigured',
        tone: 'pending',
        statusLabel: 'Não configurado',
        message: 'Informe a carga horária para acompanhar suas faltas e frequência.',
        cardTag: null
      };
    }

    const maxAbsences = Math.floor((workload * absenceLimitPct) / 100 + 1e-9);
    const remaining = maxAbsences - absences;
    const attendancePctRaw = Math.max(0, Math.min(100, ((workload - absences) / workload) * 100));
    const attendancePct = roundHalfUp1(attendancePctRaw);
    const attendancePctText = `${formatGrade(attendancePct)}%`;
    const usagePct =
      maxAbsences > 0
        ? Math.max(0, Math.min(100, (absences / maxAbsences) * 100))
        : absences > 0
        ? 100
        : 0;

    let statusCode = 'regular';
    let tone = 'approved';
    let statusLabel = 'Regular';
    let message = '';

    const warningMargin = Math.max(2, Math.floor(maxAbsences * 0.25));

    if (absences > maxAbsences) {
      statusCode = 'exceeded';
      tone = 'failed';
      statusLabel = 'Limite excedido';
      const excess = absences - maxAbsences;
      message =
        excess === 1
          ? 'Excedeu o limite em 1 aula.'
          : `Excedeu o limite em ${excess} aulas.`;
    } else if (absences === maxAbsences) {
      statusCode = 'at_limit';
      tone = 'final_exam';
      statusLabel = 'No limite';
      message = 'Não pode mais faltar.';
    } else if (remaining <= warningMargin) {
      statusCode = 'warning';
      tone = 'final_exam';
      statusLabel = 'Atenção';
      message =
        remaining === 1
          ? 'Ainda pode faltar 1 aula.'
          : `Ainda pode faltar ${remaining} aulas.`;
    } else {
      statusCode = 'regular';
      tone = 'approved';
      statusLabel = 'Regular';
      message =
        remaining === 1
          ? 'Ainda pode faltar 1 aula.'
          : `Ainda pode faltar ${remaining} aulas.`;
    }

    let cardTag = null;
    if (statusCode === 'exceeded') {
      cardTag = `Excedeu faltas (${absences}/${maxAbsences})`;
    } else if (statusCode === 'at_limit') {
      cardTag = `No limite (${absences}/${maxAbsences} faltas)`;
    } else if (absences > 0 || statusCode === 'warning') {
      cardTag = `${absences}/${maxAbsences} ${absences === 1 ? 'falta' : 'faltas'}`;
    }

    return {
      configured: true,
      workload,
      absenceLimitPct,
      absences,
      workloadError: null,
      limitPctError: null,
      maxAbsences,
      remaining,
      attendancePct,
      attendancePctText,
      usagePct,
      statusCode,
      tone,
      statusLabel,
      message,
      cardTag
    };
  }

  /**
   * Calcula o resumo estatístico de uma lista de disciplinas.
   * Disciplinas com menos de 4 notas permanecem contabilizadas como pendentes/parciais.
   */
  function summarizeSubjects(subjects = []) {
    const summary = {
      total: subjects.length,
      approved: 0,
      finalExam: 0,
      failed: 0,
      pending: 0
    };

    for (const subject of subjects) {
      const result = evaluateSubject(subject.grades, subject.stageConfig);
      if (result.dashboardBucket === 'approved') summary.approved += 1;
      else if (result.dashboardBucket === 'final_exam') summary.finalExam += 1;
      else if (result.dashboardBucket === 'failed') summary.failed += 1;
      else summary.pending += 1;
    }

    return summary;
  }

  /**
   * Formata a data do último backup JSON usando diferença por data civil local.
   */
  function formatLastBackupLabel(isoStr, nowDate = new Date()) {
    if (!isoStr || typeof isoStr !== 'string') {
      return 'Nenhum backup feito ainda';
    }
    const backupDate = new Date(isoStr);
    if (Number.isNaN(backupDate.getTime())) {
      return 'Nenhum backup feito ainda';
    }
    const now = nowDate instanceof Date && !Number.isNaN(nowDate.getTime()) ? nowDate : new Date();
    const backupCivil = new Date(backupDate.getFullYear(), backupDate.getMonth(), backupDate.getDate());
    const todayCivil = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((todayCivil.getTime() - backupCivil.getTime()) / 86400000);

    if (diffDays < 0) {
      const dd = String(backupDate.getDate()).padStart(2, '0');
      const mo = String(backupDate.getMonth() + 1).padStart(2, '0');
      const yyyy = backupDate.getFullYear();
      return `Último backup: ${dd}/${mo}/${yyyy}`;
    }
    if (diffDays === 0) {
      const hh = String(backupDate.getHours()).padStart(2, '0');
      const mm = String(backupDate.getMinutes()).padStart(2, '0');
      return `Último backup: hoje às ${hh}:${mm}`;
    }
    if (diffDays === 1) {
      return 'Último backup: há 1 dia';
    }
    return `Último backup: há ${diffDays} dias`;
  }

  const SUBJECT_SORT_MODES = [
    'created',
    'created_desc',
    'alpha',
    'alpha_desc',
    'lowest_ms',
    'highest_ms',
    'least_absences',
    'most_absences',
    'least_missed',
    'most_missed'
  ];

  const SUBJECT_SORT_META = {
    created: { criterion: 'created', dir: 'asc', label: 'Mais antigas primeiro' },
    created_desc: { criterion: 'created', dir: 'desc', label: 'Mais recentes primeiro' },
    alpha: { criterion: 'alpha', dir: 'asc', label: 'Alfabética (A–Z)' },
    alpha_desc: { criterion: 'alpha', dir: 'desc', label: 'Alfabética (Z–A)' },
    lowest_ms: { criterion: 'ms', dir: 'asc', label: 'Menor média primeiro (sem MS ao final)' },
    highest_ms: { criterion: 'ms', dir: 'desc', label: 'Maior média primeiro (sem MS ao final)' },
    least_absences: { criterion: 'remaining', dir: 'asc', label: 'Menos faltas restantes primeiro' },
    most_absences: { criterion: 'remaining', dir: 'desc', label: 'Mais faltas restantes primeiro' },
    least_missed: { criterion: 'missed', dir: 'asc', label: 'Menos faltas registradas primeiro' },
    most_missed: { criterion: 'missed', dir: 'desc', label: 'Mais faltas registradas primeiro' }
  };

  function getSubjectSortMeta(sortMode) {
    if (typeof sortMode === 'string' && Object.prototype.hasOwnProperty.call(SUBJECT_SORT_META, sortMode)) {
      return { mode: sortMode, ...SUBJECT_SORT_META[sortMode] };
    }
    return { mode: 'created', ...SUBJECT_SORT_META.created };
  }

  function resolveSubjectSortMode(criterion, dir) {
    const isDesc = dir === 'desc';
    if (criterion === 'alpha') return isDesc ? 'alpha_desc' : 'alpha';
    if (criterion === 'ms') return isDesc ? 'highest_ms' : 'lowest_ms';
    if (criterion === 'remaining') return isDesc ? 'most_absences' : 'least_absences';
    if (criterion === 'missed') return isDesc ? 'most_missed' : 'least_missed';
    return isDesc ? 'created_desc' : 'created';
  }

  /**
   * Ordena uma lista de disciplinas para exibição sem mutar o array original.
   * Suporta 10 modos (5 critérios × crescente/decrescente), preservando os 4 IDs legados.
   */
  function sortSubjects(subjects = [], sortMode = 'created') {
    const list = Array.isArray(subjects) ? subjects.slice() : [];
    if (list.length <= 1) {
      return list;
    }

    const mode = Object.prototype.hasOwnProperty.call(SUBJECT_SORT_META, sortMode) ? sortMode : 'created';

    const alphaCompare = (a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' });

    if (mode === 'created' || mode === 'created_desc') {
      const hasAnyTimestamp = list.some((s) => typeof s.createdAt === 'string' && !Number.isNaN(Date.parse(s.createdAt)));
      if (!hasAnyTimestamp) {
        return mode === 'created_desc' ? list.reverse() : list;
      }
      const indexMap = new Map(list.map((s, idx) => [s, idx]));
      const timeOf = (s) => {
        const t = typeof s.createdAt === 'string' ? Date.parse(s.createdAt) : NaN;
        return Number.isNaN(t) ? 0 : t;
      };
      return list.sort((a, b) => {
        const ta = timeOf(a);
        const tb = timeOf(b);
        if (ta !== tb) return mode === 'created' ? ta - tb : tb - ta;
        // store.js usa unshift (mais recente no índice menor)
        const ia = indexMap.get(a);
        const ib = indexMap.get(b);
        return mode === 'created' ? ib - ia : ia - ib;
      });
    }

    if (mode === 'alpha' || mode === 'alpha_desc') {
      const sign = mode === 'alpha' ? 1 : -1;
      return list.sort((a, b) => sign * alphaCompare(a, b));
    }

    if (mode === 'lowest_ms' || mode === 'highest_ms') {
      const sign = mode === 'lowest_ms' ? 1 : -1;
      const cache = new Map();
      const getKey = (s) => {
        if (!cache.has(s)) {
          const ev = evaluateSubject(s.grades, s.stageConfig);
          if (ev.ms !== null) {
            cache.set(s, { group: 0, val: ev.ms });
          } else if (ev.partial) {
            cache.set(s, { group: 1, val: ev.partial.msParcial });
          } else {
            cache.set(s, { group: 2, val: Infinity });
          }
        }
        return cache.get(s);
      };

      return list.sort((a, b) => {
        const ka = getKey(a);
        const kb = getKey(b);
        if (ka.group !== kb.group) return ka.group - kb.group;
        if (ka.group < 2 && ka.val !== kb.val) return sign * (ka.val - kb.val);
        return alphaCompare(a, b);
      });
    }

    if (mode === 'least_absences' || mode === 'most_absences') {
      const sign = mode === 'least_absences' ? 1 : -1;
      const cache = new Map();
      const getKey = (s) => {
        if (!cache.has(s)) {
          const att = evaluateAttendance(s);
          cache.set(s, att.configured ? { group: 0, val: att.remaining } : { group: 1, val: Infinity });
        }
        return cache.get(s);
      };

      return list.sort((a, b) => {
        const ka = getKey(a);
        const kb = getKey(b);
        if (ka.group !== kb.group) return ka.group - kb.group;
        if (ka.group === 0 && ka.val !== kb.val) return sign * (ka.val - kb.val);
        return alphaCompare(a, b);
      });
    }

    if (mode === 'least_missed' || mode === 'most_missed') {
      const sign = mode === 'least_missed' ? 1 : -1;
      const cache = new Map();
      const getKey = (s) => {
        if (!cache.has(s)) {
          const att = evaluateAttendance(s);
          cache.set(s, att.configured ? { group: 0, val: att.absences } : { group: 1, val: Infinity });
        }
        return cache.get(s);
      };

      return list.sort((a, b) => {
        const ka = getKey(a);
        const kb = getKey(b);
        if (ka.group !== kb.group) return ka.group - kb.group;
        if (ka.group === 0 && ka.val !== kb.val) return sign * (ka.val - kb.val);
        return alphaCompare(a, b);
      });
    }

    return list;
  }

  /**
   * Formata o nome oficial de um período letivo estruturado: "1º semestre de 2026".
   */
  function formatPeriodName(semester, year) {
    const sem = Number(semester);
    const yr = Number(year);
    if ((sem !== 1 && sem !== 2) || !Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      return '';
    }
    return `${sem}º semestre de ${yr}`;
  }

  /**
   * Extrai { semester: 1|2, year: 2000..2100 } de um período (campos estruturados ou nome legado).
   * Retorna null para nomes livres sem semestre/ano reconhecível.
   */
  function parsePeriodTerm(period) {
    if (!period) return null;

    if (typeof period === 'object') {
      const sem = Number(period.semester);
      const yr = Number(period.year);
      if ((sem === 1 || sem === 2) && Number.isInteger(yr) && yr >= 2000 && yr <= 2100) {
        return { semester: sem, year: yr };
      }
    }

    const rawName = typeof period === 'string' ? period : typeof period.name === 'string' ? period.name : '';
    const name = rawName.trim();
    if (!name) return null;

    let match = name.match(/([12])\s*[º°o]?\s*semestre\s*(?:de\s*)?(\d{4})/i);
    if (match) {
      const sem = Number(match[1]);
      const yr = Number(match[2]);
      if (yr >= 2000 && yr <= 2100) return { semester: sem, year: yr };
    }

    match = name.match(/\b(\d{4})\s*[.\/-]\s*([12])\b/);
    if (match) {
      const yr = Number(match[1]);
      const sem = Number(match[2]);
      if (yr >= 2000 && yr <= 2100) return { semester: sem, year: yr };
    }

    match = name.match(/\b([12])\s*[.\/-]\s*(\d{4})\b/);
    if (match) {
      const sem = Number(match[1]);
      const yr = Number(match[2]);
      if (yr >= 2000 && yr <= 2100) return { semester: sem, year: yr };
    }

    return null;
  }

  /**
   * Sugere o próximo semestre/ano prático para criação rápida de período.
   */
  function suggestNextPeriodTerm(periods = [], nowDate = new Date()) {
    const terms = (Array.isArray(periods) ? periods : [])
      .map((p) => parsePeriodTerm(p))
      .filter(Boolean);
    const existingKeys = new Set(terms.map((t) => `${t.year}-${t.semester}`));

    let candYear;
    let candSem;
    if (terms.length > 0) {
      terms.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.semester - a.semester));
      const latest = terms[0];
      if (latest.semester === 1) {
        candSem = 2;
        candYear = latest.year;
      } else {
        candSem = 1;
        candYear = Math.min(2100, latest.year + 1);
      }
    } else {
      const now = nowDate instanceof Date && !Number.isNaN(nowDate.getTime()) ? nowDate : new Date();
      candYear = now.getFullYear();
      candSem = now.getMonth() < 6 ? 1 : 2;
    }

    for (let i = 0; i < 20; i++) {
      if (!existingKeys.has(`${candYear}-${candSem}`)) {
        return { semester: candSem, year: candYear };
      }
      if (candSem === 1) {
        candSem = 2;
      } else {
        candSem = 1;
        candYear = Math.min(2100, candYear + 1);
      }
    }

    return { semester: candSem, year: candYear };
  }

  /**
   * Ordena e agrupa períodos letivos conforme modo ('year_semester' | 'year' | 'semester')
   * e direção ('asc' | 'desc'). Períodos sem semestre/ano ficam ao final (grupo "Outros").
   */
  function sortAndGroupPeriods(periods = [], mode = 'year_semester', dir = 'desc') {
    const list = Array.isArray(periods) ? periods.slice() : [];
    const safeMode = mode === 'year' || mode === 'semester' ? mode : 'year_semester';
    const safeDir = dir === 'asc' ? 'asc' : 'desc';
    const sign = safeDir === 'asc' ? 1 : -1;

    const alphaCompare = (a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' });

    const parsed = [];
    const unparsed = [];
    for (const p of list) {
      const term = parsePeriodTerm(p);
      if (term) {
        parsed.push({ period: p, term });
      } else {
        unparsed.push(p);
      }
    }
    unparsed.sort(alphaCompare);

    if (safeMode === 'year_semester') {
      parsed.sort((a, b) => {
        if (a.term.year !== b.term.year) return sign * (a.term.year - b.term.year);
        if (a.term.semester !== b.term.semester) return sign * (a.term.semester - b.term.semester);
        return alphaCompare(a.period, b.period);
      });
      return [
        {
          key: 'all',
          label: null,
          periods: [...parsed.map((x) => x.period), ...unparsed]
        }
      ];
    }

    if (safeMode === 'year') {
      const yearMap = new Map();
      for (const entry of parsed) {
        const y = entry.term.year;
        if (!yearMap.has(y)) yearMap.set(y, []);
        yearMap.get(y).push(entry);
      }
      const years = Array.from(yearMap.keys()).sort((a, b) => sign * (a - b));
      const groups = years.map((y) => {
        const items = yearMap.get(y).sort((a, b) => {
          if (a.term.semester !== b.term.semester) return sign * (a.term.semester - b.term.semester);
          return alphaCompare(a.period, b.period);
        });
        return {
          key: `year_${y}`,
          label: String(y),
          periods: items.map((x) => x.period)
        };
      });
      if (unparsed.length > 0) {
        groups.push({ key: 'other', label: 'Outros', periods: unparsed });
      }
      return groups;
    }

    // safeMode === 'semester'
    const semOrder = safeDir === 'asc' ? [1, 2] : [2, 1];
    const groups = [];
    for (const sem of semOrder) {
      const items = parsed
        .filter((e) => e.term.semester === sem)
        .sort((a, b) => {
          if (a.term.year !== b.term.year) return sign * (a.term.year - b.term.year);
          return alphaCompare(a.period, b.period);
        });
      if (items.length > 0) {
        groups.push({
          key: `sem_${sem}`,
          label: `${sem}º semestre`,
          periods: items.map((x) => x.period)
        });
      }
    }
    if (unparsed.length > 0) {
      groups.push({ key: 'other', label: 'Outros', periods: unparsed });
    }
    return groups;
  }

  /**
   * Gera texto limpo do resumo do semestre (pronto para WhatsApp / bloco de notas),
   * respeitando a ordenação atual das disciplinas.
   */
  function formatSemesterSummaryText(periodName, subjects = [], sortMode = 'created') {
    const ordered = sortSubjects(subjects, sortMode);
    const summary = summarizeSubjects(ordered);
    const lines = [];

    lines.push(`Pondera — ${periodName || 'Período atual'}`);

    const totalParts = [
      `${summary.total} ${summary.total === 1 ? 'disciplina' : 'disciplinas'}`,
      `${summary.approved} aprov.`,
      `${summary.finalExam} AF`,
      `${summary.failed} reprov.`
    ];
    if (summary.pending > 0) {
      totalParts.push(`${summary.pending} pend.`);
    }
    lines.push(totalParts.join(' • '));

    if (ordered.length === 0) {
      return lines.join('\n');
    }

    lines.push('');

    for (const subject of ordered) {
      const ev = evaluateSubject(subject.grades, subject.stageConfig);
      const att = evaluateAttendance(subject);
      lines.push(`• ${subject.name}`);

      if (ev.statusCode === 'approved') {
        lines.push(`  MS: ${formatGrade(ev.ms)} — Aprovado`);
      } else if (ev.statusCode === 'final_exam') {
        if (ev.finalStatusCode === 'approved_af') {
          lines.push(`  MS: ${formatGrade(ev.ms)} — Aprovado na AF (MF ${formatGrade(ev.mf)})`);
        } else if (ev.finalStatusCode === 'failed_af') {
          lines.push(`  MS: ${formatGrade(ev.ms)} — Reprovado na AF (MF ${formatGrade(ev.mf)})`);
        } else {
          lines.push(`  MS: ${formatGrade(ev.ms)} — AF • mín. segura: ${formatGrade(ev.requiredAF.afMinConservadora)}`);
        }
      } else if (ev.statusCode === 'failed') {
        lines.push(`  MS: ${formatGrade(ev.ms)} — Reprovado direto`);
      } else if (ev.statusCode === 'partial' && ev.partial) {
        lines.push(`  MS: ${formatGrade(ev.partial.msParcial)} (parcial) — ${ev.partial.missingLine}`);
      } else if (ev.statusCode === 'invalid') {
        lines.push('  Notas inválidas — revisar');
      } else {
        lines.push(`  Pendente — 0/${ev.totalEvaluations} avaliações`);
      }

      const bonusParts = [];
      if (ev.stages && ev.stages.n1 && ev.stages.n1.bonusFilled) {
        const bVal = ev.stages.n1.bonusValue;
        const bStr = differsFromRounded(bVal, roundHalfUp1(bVal)) ? formatExactGrade(bVal) : formatGrade(bVal);
        bonusParts.push(`N1 ${ev.stages.n1.bonus.name} +${bStr}`);
      }
      if (ev.stages && ev.stages.n2 && ev.stages.n2.bonusFilled) {
        const bVal = ev.stages.n2.bonusValue;
        const bStr = differsFromRounded(bVal, roundHalfUp1(bVal)) ? formatExactGrade(bVal) : formatGrade(bVal);
        bonusParts.push(`N2 ${ev.stages.n2.bonus.name} +${bStr}`);
      }
      if (bonusParts.length > 0) {
        lines.push(`  Bônus: ${bonusParts.join(' • ')}`);
      }

      if (att.configured) {
        let attSuffix = '';
        if (att.remaining < 0) {
          attSuffix = `excedeu em ${Math.abs(att.remaining)}`;
        } else if (att.remaining === 0) {
          attSuffix = 'no limite';
        } else {
          attSuffix = `restam ${att.remaining}`;
        }
        lines.push(`  Faltas: ${att.absences}/${att.maxAbsences} (${attSuffix})`);
      }

      const trimmedNote =
        typeof subject.note === 'string'
          ? subject.note.trim().replace(/\s*\n+\s*/g, ' ')
          : '';
      if (trimmedNote) {
        lines.push(`  Obs.: ${trimmedNote}`);
      }
    }

    return lines.join('\n');
  }

  Pondera.Math = {
    WEIGHT_N1,
    WEIGHT_N2,
    WEIGHT_TOTAL,
    APPROVAL_THRESHOLD,
    FINAL_EXAM_MIN_THRESHOLD,
    FINAL_APPROVAL_THRESHOLD,
    TARGET_DIRECT_EXACT,
    TARGET_AF_EXACT,
    MIN_GRADE,
    MAX_GRADE,
    EVALUATION_SPECS,
    normalizeFloat,
    roundHalfUp1,
    round2,
    differsFromRounded,
    formatGrade,
    formatWeight,
    formatExactGrade,
    formatInputValue,
    formatMissingList,
    formatStageFormula,
    parseGrade,
    calculateStageAverage,
    calculateSemesterAverage,
    calculateRequiredAF,
    calculateFinalAverage,
    evaluateStageSpec,
    simulateStageSpec,
    simulateCascadeMS,
    calculateSafeTargetGrade,
    calculateStageTarget,
    calculateStageTargetFromSpec,
    calculatePartialProjection,
    calculateMissingGuidance,
    evaluateSubject,
    evaluateAttendance,
    summarizeSubjects,
    formatLastBackupLabel,
    SUBJECT_SORT_MODES,
    getSubjectSortMeta,
    resolveSubjectSortMode,
    sortSubjects,
    formatPeriodName,
    parsePeriodTerm,
    suggestNextPeriodTerm,
    sortAndGroupPeriods,
    formatSemesterSummaryText
  };
})(typeof window !== 'undefined' ? window : globalThis);
