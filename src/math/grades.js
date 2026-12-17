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
    let shortLabel = '';
    if (possible) {
      const hasDistinctExact = metaExata !== null && Math.abs(metaExata - metaArred) > 1e-6;
      const exactNote = hasDistinctExact ? ` (exato: ${formatGrade(metaExata)})` : '';
      message = `Para fechar ${stageName} com 7,0: tire ${formatGrade(metaArred)} em ${missingLabel}${exactNote}.`;
      shortLabel = `Meta para 7,0: ${formatGrade(metaArred)} em ${missingExam}${exactNote}`;
    } else {
      message = `${stageName}: mesmo com 10,0 em ${missingLabel}, a média máxima é ${formatGrade(maxEtapa)}.`;
      shortLabel = `Máx. possível na ${stageName}: ${formatGrade(maxEtapa)} (abaixo de 7,0)`;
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
      shortLabel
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
   * Avalia completamente uma disciplina a partir de suas notas brutas (strings ou números ou null).
   * - Não grava 0 nem altera as entradas vazias.
   * - Com 1 a 3 notas: expõe projeção ao vivo em `partial` mantendo `statusCode = 'partial'`, `ms = null` e `needsAF = false`.
   * - Com 4 notas: fecha a MS com valores exatos de N1/N2 arredondada para 1 casa (IFCE) e determina a situação definitiva.
   */
  function evaluateSubject(rawGrades = {}) {
    const parsed = {
      n1Av1: parseGrade(rawGrades.n1Av1),
      n1Av2: parseGrade(rawGrades.n1Av2),
      n2Av1: parseGrade(rawGrades.n2Av1),
      n2Av2: parseGrade(rawGrades.n2Av2),
      af: parseGrade(rawGrades.af)
    };

    const errors = {
      n1Av1: parsed.n1Av1.error,
      n1Av2: parsed.n1Av2.error,
      n2Av1: parsed.n2Av1.error,
      n2Av2: parsed.n2Av2.error,
      af: parsed.af.error
    };

    const hasCoreErrors = Boolean(errors.n1Av1 || errors.n1Av2 || errors.n2Av1 || errors.n2Av2);
    const values = {
      n1Av1: parsed.n1Av1.value,
      n1Av2: parsed.n1Av2.value,
      n2Av1: parsed.n2Av1.value,
      n2Av2: parsed.n2Av2.value,
      af: parsed.af.value
    };

    const missingSpecs = EVALUATION_SPECS.filter((s) => parsed[s.key].state === 'empty');
    const missingLabels = missingSpecs.map((s) => s.label);
    const filledCount = EVALUATION_SPECS.filter((s) => values[s.key] !== null).length;

    // Médias brutas e arredondadas em cascata (1 casa decimal half-up em cada etapa)
    const n1Exact = calculateStageAverage(values.n1Av1, values.n1Av2);
    const n2Exact = calculateStageAverage(values.n2Av1, values.n2Av2);
    const n1 = roundHalfUp1(n1Exact);
    const n2 = roundHalfUp1(n2Exact);

    // MS usa N1 e N2 já arredondadas (cascata fiel ao Q-Acadêmico)
    const msExact = hasCoreErrors ? null : calculateSemesterAverage(n1, n2);
    const ms = roundHalfUp1(msExact);

    // Projeção ao vivo quando 1 a 3 notas preenchidas e sem erros nos campos principais
    const partial =
      !hasCoreErrors && filledCount > 0 && filledCount < 4
        ? calculatePartialProjection(values)
        : null;

    // Meta dentro da própria etapa (N1 e/ou N2 = 7,0) quando exatamente 1 de 2 provas preenchida
    const stageTargets = {
      n1: calculateStageTarget('N1', values.n1Av1, values.n1Av2, errors.n1Av1, errors.n1Av2),
      n2: calculateStageTarget('N2', values.n2Av1, values.n2Av2, errors.n2Av1, errors.n2Av2)
    };

    // Determinação da situação acadêmica semestral
    let statusCode = 'pending'; // 'pending' | 'partial' | 'invalid' | 'approved' | 'final_exam' | 'failed'
    let statusLabel = 'Pendente';
    let statusShortLabel = 'Pendente';
    let dashboardBucket = 'pending'; // 'approved' | 'final_exam' | 'failed' | 'pending'

    // Campos da Avaliação Final (só populados quando 4 notas válidas e 3,0 <= MS_arredondada < 7,0)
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
    } else if (filledCount === 0) {
      statusCode = 'pending';
      statusLabel = 'Pendente';
      statusShortLabel = 'Pendente';
      dashboardBucket = 'pending';
    } else if (filledCount < 4) {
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
      : calculateMissingGuidance(values);

    // Fórmula preenchida para transparência do cálculo (reflete N1 e N2 arredondadas usadas na cascata)
    let formulaText = 'MS = ((N1 × 2) + (N2 × 3)) ÷ 5';
    if (n1 !== null && n2 !== null && msExact !== null && ms !== null) {
      const msResult = differsFromRounded(msExact, ms)
        ? `${formatExactGrade(msExact)} → ${formatGrade(ms)}`
        : formatGrade(ms);
      formulaText = `((${formatGrade(n1)} × 2) + (${formatGrade(n2)} × 3)) ÷ 5 = ${msResult}`;
    } else if (partial) {
      formulaText = partial.partialFormulaText;
    }

    let finalFormulaText = 'MF = (MS + AF) ÷ 2';
    if (needsAF && ms !== null && mfExact !== null && mf !== null && values.af !== null) {
      const afDisplay = differsFromRounded(values.af, roundHalfUp1(values.af))
        ? formatExactGrade(values.af)
        : formatGrade(values.af);
      const mfResult = differsFromRounded(mfExact, mf)
        ? `${formatExactGrade(mfExact)} → ${formatGrade(mf)}`
        : formatGrade(mf);
      finalFormulaText = `(${formatGrade(ms)} + ${afDisplay}) ÷ 2 = ${mfResult}`;
    }

    return {
      values,
      errors,
      hasCoreErrors,
      filledCount,
      totalEvaluations: 4,
      missingLabels,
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
      finalFormulaText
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
      const result = evaluateSubject(subject.grades);
      if (result.dashboardBucket === 'approved') summary.approved += 1;
      else if (result.dashboardBucket === 'final_exam') summary.finalExam += 1;
      else if (result.dashboardBucket === 'failed') summary.failed += 1;
      else summary.pending += 1;
    }

    return summary;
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
    formatExactGrade,
    formatInputValue,
    formatMissingList,
    parseGrade,
    calculateStageAverage,
    calculateSemesterAverage,
    calculateRequiredAF,
    calculateFinalAverage,
    simulateCascadeMS,
    calculateSafeTargetGrade,
    calculateStageTarget,
    calculatePartialProjection,
    calculateMissingGuidance,
    evaluateSubject,
    evaluateAttendance,
    summarizeSubjects
  };
})(typeof window !== 'undefined' ? window : globalThis);
