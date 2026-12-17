/**
 * Pondera — Motor Matemático de Cálculo de Médias Acadêmicas
 * Lógica 100% pura e desacoplada da interface.
 *
 * Regras oficiais (padrão IFCE / Q-Acadêmico):
 * - N1 = (AV1 + AV2) / 2 (peso 2)
 * - N2 = (AV1 + AV2) / 2 (peso 3)
 * - MS = ((N1_exata * 2) + (N2_exata * 3)) / 5 -> arredondada para 1 casa decimal (half-up)
 * - Arredondamento half-up para 1 casa decimal:
 *     centésimas >= 5 arredonda para cima; centésimas < 5 mantém a primeira casa decimal
 *     (ex.: 6,95 -> 7,0 | 6,94 -> 6,9 | 7,02 -> 7,0 | 3,55 -> 3,6 | 7,05 -> 7,1)
 * - Critérios (avaliados sobre os valores arredondados):
 *     MS >= 7,0       -> Aprovado diretamente
 *     3,0 <= MS < 7,0 -> Avaliação Final (AF)
 *     MS < 3,0        -> Reprovado diretamente
 * - Avaliação Final:
 *     AF necessária = 10 - MS_arredondada (conservadora, limitada a 0..10)
 *     MF = (MS_arredondada + AF) / 2 -> arredondada para 1 casa decimal (half-up)
 *     Aprovado na AF se MF_arredondada >= 5,0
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
  const MIN_GRADE = 0.0;
  const MAX_GRADE = 10.0;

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
   * Arredonda para duas casas decimais (utilitário auxiliar para exibição exata).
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
   * Mostra 2 casas decimais por padrão (ex.: 6,95; 7,02) ou até 3 casas se houver milésimos relevantes.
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
   * Faz o parse e validação de uma entrada de nota (0 a 10, até 2 casas decimais, vírgula ou ponto).
   * Não arredonda o valor informado pelo usuário.
   * Retorna:
   * - { state: 'empty', value: null, error: null }
   * - { state: 'valid', value: number, error: null }
   * - { state: 'invalid', value: null, error: string }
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

    // Aceita formato com vírgula ou ponto, sem sinais estranhos ou letras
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
   * Só retorna número se ambas as avaliações forem válidas.
   */
  function calculateStageAverage(av1, av2) {
    if (av1 === null || av2 === null) return null;
    return normalizeFloat((av1 + av2) / 2);
  }

  /**
   * Calcula a Média Semestral (MS) exata usando os valores exatos de N1 e N2:
   * MS = ((N1 * 2) + (N2 * 3)) / 5.
   */
  function calculateSemesterAverage(n1, n2) {
    if (n1 === null || n2 === null) return null;
    return normalizeFloat(((n1 * WEIGHT_N1) + (n2 * WEIGHT_N2)) / WEIGHT_TOTAL);
  }

  /**
   * Calcula a nota mínima necessária na Avaliação Final (exibição conservadora):
   * AF necessária = 10 - MS_arredondada.
   * Limita ao intervalo válido [0, 10] e sinaliza se aprovação é matematicamente possível.
   */
  function calculateRequiredAF(msRounded) {
    if (msRounded === null || !Number.isFinite(msRounded)) return null;
    const rawRequired = normalizeFloat((FINAL_APPROVAL_THRESHOLD * 2) - msRounded); // 10 - MS_arredondada
    const possible = rawRequired <= MAX_GRADE;
    const clamped = roundHalfUp1(Math.max(MIN_GRADE, Math.min(MAX_GRADE, rawRequired)));
    return {
      raw: rawRequired,
      clamped,
      possible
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
   * Calcula quanto falta para atingir a média necessária (7,0 para aprovação direta
   * ou 3,0 para alcançar a AF) enquanto ainda faltam notas.
   */
  function calculateMissingGuidance(grades, n1Exact, n2Exact) {
    const { n1Av1, n1Av2, n2Av1, n2Av2 } = grades;
    const filledCount = [n1Av1, n1Av2, n2Av1, n2Av2].filter((v) => v !== null).length;

    if (filledCount === 0) {
      return {
        type: 'pending',
        message: 'Preencha as notas de N1 e N2 para calcular sua média semestral.',
        targetLabel: null,
        neededValue: null,
        achievableDirect: true
      };
    }

    if (filledCount === 4) {
      return null;
    }

    // Contribuição ponderada:
    // MS = (n1Av1 + n1Av2 + 1.5*n2Av1 + 1.5*n2Av2) / 5
    // Para MS >= 7.0 -> soma ponderada >= 35.0
    // Para MS >= 3.0 -> soma ponderada >= 15.0
    const weightedCurrent =
      (n1Av1 !== null ? n1Av1 * 1.0 : 0) +
      (n1Av2 !== null ? n1Av2 * 1.0 : 0) +
      (n2Av1 !== null ? n2Av1 * 1.5 : 0) +
      (n2Av2 !== null ? n2Av2 * 1.5 : 0);

    const remainingWeight =
      (n1Av1 === null ? 1.0 : 0) +
      (n1Av2 === null ? 1.0 : 0) +
      (n2Av1 === null ? 1.5 : 0) +
      (n2Av2 === null ? 1.5 : 0);

    const maxPossibleMS = roundHalfUp1((weightedCurrent + remainingWeight * MAX_GRADE) / WEIGHT_TOTAL);
    const minGuaranteedMS = roundHalfUp1(weightedCurrent / WEIGHT_TOTAL);

    // Caso especial: N1 completa e N2 totalmente vazia -> calcula N2 mínima
    if (n1Exact !== null && n2Av1 === null && n2Av2 === null) {
      const neededN2Direct = normalizeFloat((35 - (n1Exact * WEIGHT_N1)) / WEIGHT_N2);
      if (neededN2Direct <= 0) {
        return {
          type: 'secured',
          message: 'Com sua N1 atual, a média necessária já foi garantida.',
          targetLabel: 'N2 necessária',
          neededValue: 0,
          achievableDirect: true
        };
      }
      if (neededN2Direct <= MAX_GRADE) {
        return {
          type: 'needed',
          message: `Você precisa de média ${formatGrade(neededN2Direct)} na N2 para aprovação direta (MS 7,0).`,
          targetLabel: 'Média mínima na N2',
          neededValue: roundHalfUp1(neededN2Direct),
          achievableDirect: true
        };
      }
      const neededN2AF = normalizeFloat(Math.max(0, (15 - (n1Exact * WEIGHT_N1)) / WEIGHT_N2));
      return {
        type: 'impossible_direct',
        message: `Não é mais possível atingir 7,0 direto (máx. possível: ${formatGrade(maxPossibleMS)}). Você precisa de ${formatGrade(neededN2AF)} na N2 para ir à Avaliação Final.`,
        targetLabel: 'Média mínima na N2 (para AF)',
        neededValue: roundHalfUp1(neededN2AF),
        achievableDirect: false
      };
    }

    // Caso especial: N2 completa e N1 totalmente vazia -> calcula N1 mínima
    if (n2Exact !== null && n1Av1 === null && n1Av2 === null) {
      const neededN1Direct = normalizeFloat((35 - (n2Exact * WEIGHT_N2)) / WEIGHT_N1);
      if (neededN1Direct <= 0) {
        return {
          type: 'secured',
          message: 'Com sua N2 atual, você já atingiu pontos suficientes para aprovação direta.',
          targetLabel: 'N1 necessária',
          neededValue: 0,
          achievableDirect: true
        };
      }
      if (neededN1Direct <= MAX_GRADE) {
        return {
          type: 'needed',
          message: `Você precisa de média ${formatGrade(neededN1Direct)} na N1 para aprovação direta (MS 7,0).`,
          targetLabel: 'Média mínima na N1',
          neededValue: roundHalfUp1(neededN1Direct),
          achievableDirect: true
        };
      }
      const neededN1AF = normalizeFloat(Math.max(0, (15 - (n2Exact * WEIGHT_N2)) / WEIGHT_N1));
      return {
        type: 'impossible_direct',
        message: `Não é mais possível atingir 7,0 direto (máx. possível: ${formatGrade(maxPossibleMS)}). Você precisa de ${formatGrade(neededN1AF)} na N1 para ir à Avaliação Final.`,
        targetLabel: 'Média mínima na N1 (para AF)',
        neededValue: roundHalfUp1(neededN1AF),
        achievableDirect: false
      };
    }

    // Caso 3 de 4 preenchidas -> identifica exatamente qual avaliação falta
    if (filledCount === 3) {
      let missingName = '';
      if (n1Av1 === null) missingName = 'AV1 da N1';
      else if (n1Av2 === null) missingName = 'AV2 da N1';
      else if (n2Av1 === null) missingName = 'AV1 da N2';
      else if (n2Av2 === null) missingName = 'AV2 da N2';

      const neededDirect = normalizeFloat((35 - weightedCurrent) / remainingWeight);
      if (neededDirect <= 0) {
        return {
          type: 'secured',
          message: `Aprovação direta já garantida! Mesmo com 0,0 na ${missingName}, sua MS mínima será ${formatGrade(minGuaranteedMS)}.`,
          targetLabel: `Nota necessária na ${missingName}`,
          neededValue: 0,
          achievableDirect: true
        };
      }
      if (neededDirect <= MAX_GRADE) {
        return {
          type: 'needed',
          message: `Você precisa tirar ${formatGrade(neededDirect)} na ${missingName} para aprovação direta (MS 7,0).`,
          targetLabel: `Nota mínima na ${missingName}`,
          neededValue: roundHalfUp1(neededDirect),
          achievableDirect: true
        };
      }
      const neededAF = normalizeFloat(Math.max(0, (15 - weightedCurrent) / remainingWeight));
      if (neededAF <= MAX_GRADE) {
        return {
          type: 'impossible_direct',
          message: `Aprovação direta não é mais possível (MS máx.: ${formatGrade(maxPossibleMS)}). Tire pelo menos ${formatGrade(neededAF)} na ${missingName} para ir à AF.`,
          targetLabel: `Nota mínima na ${missingName} (AF)`,
          neededValue: roundHalfUp1(neededAF),
          achievableDirect: false
        };
      }
      return {
        type: 'impossible_all',
        message: `Mesmo tirando 10,0 na ${missingName}, a MS máxima será ${formatGrade(maxPossibleMS)} (abaixo de 3,0).`,
        targetLabel: 'MS máxima possível',
        neededValue: maxPossibleMS,
        achievableDirect: false
      };
    }

    // Caso geral (1 ou 2 notas em etapas distintas)
    const avgNeededDirect = normalizeFloat((35 - weightedCurrent) / remainingWeight);
    if (avgNeededDirect <= MAX_GRADE) {
      const safeNeeded = Math.max(0, avgNeededDirect);
      return {
        type: 'needed',
        message: `Faltam ${4 - filledCount} avaliações. Média necessária de ${formatGrade(safeNeeded)} nas restantes para atingir 7,0.`,
        targetLabel: 'Média necessária nas restantes',
        neededValue: roundHalfUp1(safeNeeded),
        achievableDirect: true
      };
    }

    const avgNeededAF = normalizeFloat(Math.max(0, (15 - weightedCurrent) / remainingWeight));
    if (avgNeededAF <= MAX_GRADE) {
      return {
        type: 'impossible_direct',
        message: `Aprovação direta não alcançável (MS máx.: ${formatGrade(maxPossibleMS)}). Precisa de média ${formatGrade(avgNeededAF)} nas restantes para ir à AF.`,
        targetLabel: 'Média nas restantes (para AF)',
        neededValue: roundHalfUp1(avgNeededAF),
        achievableDirect: false
      };
    }

    return {
      type: 'impossible_all',
      message: `A MS máxima possível com as avaliações restantes é ${formatGrade(maxPossibleMS)}.`,
      targetLabel: 'MS máxima possível',
      neededValue: maxPossibleMS,
      achievableDirect: false
    };
  }

  /**
   * Avalia completamente uma disciplina a partir de suas notas brutas (strings ou números ou null).
   * - Não trata campos vazios como zero.
   * - Calcula MS com valores exatos de N1 e N2 e aplica arredondamento half-up (1 casa decimal).
   * - Determina a situação acadêmica usando os valores já arredondados (MS e MF).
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

    const filledCount = [values.n1Av1, values.n1Av2, values.n2Av1, values.n2Av2].filter((v) => v !== null).length;

    // Médias exatas e arredondadas (1 casa decimal half-up)
    const n1Exact = calculateStageAverage(values.n1Av1, values.n1Av2);
    const n2Exact = calculateStageAverage(values.n2Av1, values.n2Av2);
    const n1 = roundHalfUp1(n1Exact);
    const n2 = roundHalfUp1(n2Exact);

    const msExact = hasCoreErrors ? null : calculateSemesterAverage(n1Exact, n2Exact);
    const ms = roundHalfUp1(msExact);

    // Determinação da situação acadêmica semestral usando MS arredondada
    let statusCode = 'pending'; // 'pending' | 'partial' | 'invalid' | 'approved' | 'final_exam' | 'failed'
    let statusLabel = 'Pendente';
    let statusShortLabel = 'Pendente';
    let dashboardBucket = 'pending'; // 'approved' | 'final_exam' | 'failed' | 'pending'

    // Campos da Avaliação Final (só populados quando 3,0 <= MS_arredondada < 7,0)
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
      statusLabel = 'Parcial';
      statusShortLabel = 'Parcial';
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
      : calculateMissingGuidance(values, n1Exact, n2Exact);

    // Fórmula preenchida para transparência do cálculo (exibe exato -> arredondado quando diferem)
    let formulaText = 'MS = ((N1 × 2) + (N2 × 3)) ÷ 5';
    if (n1Exact !== null && n2Exact !== null && msExact !== null && ms !== null) {
      const n1Display = differsFromRounded(n1Exact, n1) ? formatExactGrade(n1Exact) : formatGrade(n1);
      const n2Display = differsFromRounded(n2Exact, n2) ? formatExactGrade(n2Exact) : formatGrade(n2);
      const msResult = differsFromRounded(msExact, ms)
        ? `${formatExactGrade(msExact)} → ${formatGrade(ms)}`
        : formatGrade(ms);
      formulaText = `((${n1Display} × 2) + (${n2Display} × 3)) ÷ 5 = ${msResult}`;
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
      n1Exact,
      n2Exact,
      msExact,
      mfExact,
      n1,
      n2,
      ms,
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
   * Calcula o resumo estatístico de uma lista de disciplinas.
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
    MIN_GRADE,
    MAX_GRADE,
    normalizeFloat,
    roundHalfUp1,
    round2,
    differsFromRounded,
    formatGrade,
    formatExactGrade,
    formatInputValue,
    parseGrade,
    calculateStageAverage,
    calculateSemesterAverage,
    calculateRequiredAF,
    calculateFinalAverage,
    calculateMissingGuidance,
    evaluateSubject,
    summarizeSubjects
  };
})(typeof window !== 'undefined' ? window : globalThis);
