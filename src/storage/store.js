/**
 * Pondera — Camada de Armazenamento Local Persistente (LocalStorage)
 * Gerencia períodos letivos (histórico), disciplinas, tema e backup JSON.
 * 100% offline, sem login e sem envio de dados a servidores externos.
 */
(function (global) {
  'use strict';

  const Pondera = (global.Pondera = global.Pondera || {});

  const STORAGE_KEY = 'pondera_app_data_v1';
  const SCHEMA_VERSION = 1;
  const APP_VERSION = '1.16.0';
  const CACHE_VERSION = 'pondera-cache-v16';
  const APP_URL = 'https://patomer27.github.io/pondera/';
  const REPO_URL = 'https://github.com/Patomer27/pondera';
  const MAX_NOTE_LENGTH = 300;
  const MAX_STAGE_ITEMS = 8;
  const MAX_STAGE_LABEL_LENGTH = 12;
  const VALID_SORT_MODES = new Set([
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
  ]);
  const VALID_PERIOD_SORT_MODES = new Set(['year_semester', 'year', 'semester']);
  const VALID_PERIOD_SORT_DIRS = new Set(['asc', 'desc']);

  const THEME_CATALOG = [
    // Escuros (8)
    {
      id: 'emerald',
      name: 'Esmeralda',
      description: 'Escuro OLED padrão',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#080D0B',
      swatches: { bg: '#080D0B', card: '#101B17', accent: '#10B981' }
    },
    {
      id: 'obsidian',
      name: 'Obsidiana',
      description: 'Escuro neutro grafite',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#09090B',
      swatches: { bg: '#09090B', card: '#121215', accent: '#E4E4E7' }
    },
    {
      id: 'midnight',
      name: 'Meia-noite',
      description: 'Escuro azul profundo',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#080C14',
      swatches: { bg: '#080C14', card: '#101725', accent: '#60A5FA' }
    },
    {
      id: 'graphite',
      name: 'Graphite',
      description: 'Escuro prata fosco',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#101112',
      swatches: { bg: '#101112', card: '#1A1C1E', accent: '#C0C5CA' }
    },
    {
      id: 'amethyst',
      name: 'Ametista',
      description: 'Escuro violeta suave',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#0B0814',
      swatches: { bg: '#0B0814', card: '#141022', accent: '#A78BFA' }
    },
    {
      id: 'arctic',
      name: 'Ártico',
      description: 'Escuro ciano frio',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#071114',
      swatches: { bg: '#071114', card: '#0E1C21', accent: '#22D3EE' }
    },
    {
      id: 'burgundy',
      name: 'Burgundy',
      description: 'Escuro vinho elegante',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#120B0D',
      swatches: { bg: '#120B0D', card: '#211417', accent: '#B85B70' }
    },
    {
      id: 'forest',
      name: 'Forest',
      description: 'Escuro verde folha',
      mode: 'dark',
      modeLabel: 'Escuro',
      themeColor: '#0A120E',
      swatches: { bg: '#0A120E', card: '#14231A', accent: '#83B88C' }
    },
    // Claros (6)
    {
      id: 'light',
      name: 'Claro',
      description: 'Branco limpo suave',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F2F7F4',
      swatches: { bg: '#F2F7F4', card: '#FFFFFF', accent: '#059669' }
    },
    {
      id: 'paper',
      name: 'Papel',
      description: 'Off-white quente',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F7F4EE',
      swatches: { bg: '#F7F4EE', card: '#FFFDF8', accent: '#335C67' }
    },
    {
      id: 'silver',
      name: 'Silver',
      description: 'Cinza claro ardósia',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F1F2F3',
      swatches: { bg: '#F1F2F3', card: '#FFFFFF', accent: '#68727B' }
    },
    {
      id: 'champagne',
      name: 'Champagne',
      description: 'Bege dourado suave',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F7F3EB',
      swatches: { bg: '#F7F3EB', card: '#FFFFFF', accent: '#B18A54' }
    },
    {
      id: 'lavender',
      name: 'Lavender',
      description: 'Lilás claro suave',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F5F2FA',
      swatches: { bg: '#F5F2FA', card: '#FFFFFF', accent: '#8871B8' }
    },
    {
      id: 'arctic-blue',
      name: 'Arctic Blue',
      description: 'Azul gelo suave',
      mode: 'light',
      modeLabel: 'Claro',
      themeColor: '#F0F5F9',
      swatches: { bg: '#F0F5F9', card: '#FFFFFF', accent: '#5286B5' }
    }
  ];

  const VALID_THEME_IDS = new Set(THEME_CATALOG.map((t) => t.id));

  function normalizeThemeId(rawTheme) {
    if (rawTheme === 'dark') return 'emerald';
    if (typeof rawTheme === 'string' && VALID_THEME_IDS.has(rawTheme)) {
      return rawTheme;
    }
    return 'emerald';
  }

  function getThemeMeta(themeId) {
    const id = normalizeThemeId(themeId);
    return THEME_CATALOG.find((t) => t.id === id) || THEME_CATALOG[0];
  }

  function generateId(prefix = 'id') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function getDefaultPeriodTerm() {
    const now = new Date();
    const year = now.getFullYear();
    const semester = now.getMonth() < 6 ? 1 : 2;
    return { semester, year, name: `${semester}º semestre de ${year}` };
  }

  function getDefaultPeriodName() {
    return getDefaultPeriodTerm().name;
  }

  function createEmptyGrades() {
    return {
      n1Av1: '',
      n1Av2: '',
      n2Av1: '',
      n2Av2: '',
      af: ''
    };
  }

  function createDefaultPreferences() {
    return {
      defaultWorkload: null,
      defaultAbsenceLimitPct: 25,
      showExactDetails: true,
      subjectSort: 'created',
      periodSortMode: 'year_semester',
      periodSortDir: 'desc'
    };
  }

  function createDefaultState() {
    const initialPeriodId = generateId('per');
    const nowIso = new Date().toISOString();
    const defTerm = getDefaultPeriodTerm();

    return {
      schemaVersion: SCHEMA_VERSION,
      theme: 'emerald',
      lastBackupAt: null,
      preferences: createDefaultPreferences(),
      activePeriodId: initialPeriodId,
      periods: [
        {
          id: initialPeriodId,
          name: defTerm.name,
          semester: defTerm.semester,
          year: defTerm.year,
          createdAt: nowIso
        }
      ],
      subjects: []
    };
  }

  function sanitizeGradeField(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val).replace('.', ',');
    }
    return String(val).trim();
  }

  function sanitizeWorkload(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') {
      return Number.isInteger(val) && val > 0 ? val : null;
    }
    const str = String(val).trim();
    if (!/^\d+$/.test(str)) return null;
    const num = Number(str);
    return Number.isInteger(num) && num > 0 ? num : null;
  }

  function sanitizeAbsenceLimitPct(val) {
    if (val === null || val === undefined || val === '') return 25;
    const num = typeof val === 'number' ? val : Number(String(val).trim().replace(',', '.'));
    if (!Number.isFinite(num) || num < 1 || num > 100) return 25;
    return Math.round(num * 100) / 100;
  }

  function sanitizeAbsences(val) {
    if (val === null || val === undefined || val === '') return 0;
    const num = Number(val);
    return Number.isInteger(num) && num >= 0 ? num : 0;
  }

  function sanitizeNote(val) {
    if (typeof val !== 'string') return '';
    return val.slice(0, MAX_NOTE_LENGTH);
  }

  function sanitizeStageLabel(val, fallback) {
    const trimmed = typeof val === 'string' ? val.trim().slice(0, MAX_STAGE_LABEL_LENGTH) : '';
    return trimmed || fallback;
  }

  function sanitizeStageWeight(val) {
    if (typeof val === 'number') {
      return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 1;
    }
    if (typeof val === 'string') {
      const num = Number(val.trim().replace(',', '.'));
      return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 1;
    }
    return 1;
  }

  function sanitizeSingleStageConfig(rawStage, stageKey) {
    if (!rawStage || typeof rawStage !== 'object') return null;
    const rawItems = Array.isArray(rawStage.items) ? rawStage.items : [];
    if (rawItems.length === 0) return null;

    const usedIds = new Set();
    const items = rawItems.slice(0, MAX_STAGE_ITEMS).map((item, idx) => {
      const src = item && typeof item === 'object' ? item : {};
      let id =
        typeof src.id === 'string' && src.id.trim() !== ''
          ? src.id.trim().slice(0, 40)
          : `${stageKey}_${idx + 1}`;
      if (usedIds.has(id)) {
        id = `${stageKey}_${idx + 1}_${Math.random().toString(36).slice(2, 5)}`;
      }
      usedIds.add(id);
      const fallbackName = `AV${String(idx + 1).padStart(2, '0')}`;
      return {
        id,
        name: sanitizeStageLabel(src.name, fallbackName),
        weight: sanitizeStageWeight(src.weight),
        value: sanitizeGradeField(src.value)
      };
    });

    const rawBonus = rawStage.bonus && typeof rawStage.bonus === 'object' ? rawStage.bonus : {};
    const bonus = {
      enabled: Boolean(rawBonus.enabled),
      name: sanitizeStageLabel(rawBonus.name, 'ATEX'),
      value: sanitizeGradeField(rawBonus.value)
    };

    return { items, bonus };
  }

  function sanitizeStageConfig(rawConfig) {
    if (!rawConfig || typeof rawConfig !== 'object') return null;
    const n1 = sanitizeSingleStageConfig(rawConfig.n1, 'n1');
    const n2 = sanitizeSingleStageConfig(rawConfig.n2, 'n2');
    if (!n1 && !n2) return null;
    return { n1, n2 };
  }

  function sanitizeLastBackupAt(val) {
    if (typeof val !== 'string' || val.trim() === '') return null;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function sanitizePreferences(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const defaultAbsenceRaw = sanitizeAbsenceLimitPct(src.defaultAbsenceLimitPct);
    return {
      defaultWorkload: sanitizeWorkload(src.defaultWorkload),
      defaultAbsenceLimitPct: Math.max(1, Math.min(100, Math.round(defaultAbsenceRaw))),
      showExactDetails: typeof src.showExactDetails === 'boolean' ? src.showExactDetails : true,
      subjectSort: typeof src.subjectSort === 'string' && VALID_SORT_MODES.has(src.subjectSort)
        ? src.subjectSort
        : 'created',
      periodSortMode:
        typeof src.periodSortMode === 'string' && VALID_PERIOD_SORT_MODES.has(src.periodSortMode)
          ? src.periodSortMode
          : 'year_semester',
      periodSortDir:
        typeof src.periodSortDir === 'string' && VALID_PERIOD_SORT_DIRS.has(src.periodSortDir)
          ? src.periodSortDir
          : 'desc'
    };
  }

  function sanitizePeriodRecord(p) {
    const clean = {
      id: p.id,
      name: p.name.trim(),
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString()
    };
    const sem = Number(p.semester);
    const yr = Number(p.year);
    if ((sem === 1 || sem === 2) && Number.isInteger(yr) && yr >= 2000 && yr <= 2100) {
      clean.semester = sem;
      clean.year = yr;
    }
    return clean;
  }

  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object') {
      return createDefaultState();
    }

    const theme = normalizeThemeId(raw.theme);
    const rawPeriods = Array.isArray(raw.periods) ? raw.periods : [];
    const periods = rawPeriods
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim() !== '')
      .map(sanitizePeriodRecord);

    if (periods.length === 0) {
      const defTerm = getDefaultPeriodTerm();
      periods.push({
        id: generateId('per'),
        name: defTerm.name,
        semester: defTerm.semester,
        year: defTerm.year,
        createdAt: new Date().toISOString()
      });
    }

    const validPeriodIds = new Set(periods.map((p) => p.id));
    const activePeriodId = validPeriodIds.has(raw.activePeriodId)
      ? raw.activePeriodId
      : periods[0].id;

    const rawSubjects = Array.isArray(raw.subjects) ? raw.subjects : [];
    const subjects = rawSubjects
      .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && s.name.trim() !== '')
      .map((s) => {
        const periodId = validPeriodIds.has(s.periodId) ? s.periodId : activePeriodId;
        const g = s.grades && typeof s.grades === 'object' ? s.grades : {};
        const stageConfig = sanitizeStageConfig(s.stageConfig);
        const cleanSubject = {
          id: s.id,
          periodId,
          name: s.name.trim(),
          grades: {
            n1Av1: sanitizeGradeField(g.n1Av1),
            n1Av2: sanitizeGradeField(g.n1Av2),
            n2Av1: sanitizeGradeField(g.n2Av1),
            n2Av2: sanitizeGradeField(g.n2Av2),
            af: sanitizeGradeField(g.af)
          },
          workload: sanitizeWorkload(s.workload),
          absenceLimitPct: sanitizeAbsenceLimitPct(s.absenceLimitPct),
          absences: sanitizeAbsences(s.absences),
          note: sanitizeNote(s.note),
          createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
          updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString()
        };
        if (stageConfig) {
          cleanSubject.stageConfig = stageConfig;
        }
        return cleanSubject;
      });

    return {
      schemaVersion: SCHEMA_VERSION,
      theme,
      lastBackupAt: sanitizeLastBackupAt(raw.lastBackupAt),
      preferences: sanitizePreferences(raw.preferences),
      activePeriodId,
      periods,
      subjects
    };
  }

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) {
        const initial = createDefaultState();
        saveState(initial);
        return initial;
      }
      const parsed = JSON.parse(serialized);
      return sanitizeState(parsed);
    } catch (err) {
      console.warn('Pondera: erro ao ler localStorage, restaurando estado padrão.', err);
      return createDefaultState();
    }
  }

  let lastSaveSucceeded = true;

  function getLastSaveSucceeded() {
    return lastSaveSucceeded;
  }

  function saveState(state) {
    try {
      const clean = sanitizeState(state);
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      lastSaveSucceeded = true;
      return true;
    } catch (err) {
      lastSaveSucceeded = false;
      console.error('Pondera: erro ao salvar dados localmente.', err);
      return false;
    }
  }

  function createSubject(state, name, periodId) {
    const trimmed = String(name || '').trim();
    if (!trimmed) {
      throw new Error('O nome da disciplina é obrigatório.');
    }
    const targetPeriodId = periodId || state.activePeriodId;
    const prefs = sanitizePreferences(state.preferences);
    const nowIso = new Date().toISOString();
    const subject = {
      id: generateId('sub'),
      periodId: targetPeriodId,
      name: trimmed,
      grades: createEmptyGrades(),
      workload: prefs.defaultWorkload,
      absenceLimitPct: prefs.defaultAbsenceLimitPct,
      absences: 0,
      note: '',
      createdAt: nowIso,
      updatedAt: nowIso
    };
    state.subjects.unshift(subject);
    saveState(state);
    return subject;
  }

  function updateSubjectName(state, subjectId, newName) {
    const trimmed = String(newName || '').trim();
    if (!trimmed) {
      throw new Error('O nome da disciplina não pode ficar vazio.');
    }
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    subject.name = trimmed;
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectGrade(state, subjectId, field, value) {
    const allowed = ['n1Av1', 'n1Av2', 'n2Av1', 'n2Av2', 'af'];
    if (!allowed.includes(field)) return null;
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    subject.grades[field] = String(value ?? '');
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectGradesBatch(state, subjectId, gradesObj) {
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    const allowed = ['n1Av1', 'n1Av2', 'n2Av1', 'n2Av2', 'af'];
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(gradesObj, key)) {
        subject.grades[key] = String(gradesObj[key] ?? '');
      }
    }
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function clearSubjectGrades(state, subjectId) {
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    subject.grades = createEmptyGrades();
    if (subject.stageConfig && typeof subject.stageConfig === 'object') {
      ['n1', 'n2'].forEach((stageKey) => {
        const cfg = subject.stageConfig[stageKey];
        if (!cfg) return;
        if (Array.isArray(cfg.items)) {
          cfg.items.forEach((it) => {
            it.value = '';
          });
        }
        if (cfg.bonus && typeof cfg.bonus === 'object') {
          cfg.bonus.value = '';
        }
      });
    }
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectStageConfig(state, subjectId, stageKey, rawStageConfig) {
    if (stageKey !== 'n1' && stageKey !== 'n2') return null;
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;

    const cleanStage = sanitizeSingleStageConfig(rawStageConfig, stageKey);
    if (cleanStage) {
      if (!subject.stageConfig || typeof subject.stageConfig !== 'object') {
        subject.stageConfig = { n1: null, n2: null };
      }
      subject.stageConfig[stageKey] = cleanStage;
    } else {
      // Restaurar padrão reaproveitando as 2 primeiras avaliações quando disponíveis
      const prevStage = subject.stageConfig && subject.stageConfig[stageKey];
      if (prevStage && Array.isArray(prevStage.items)) {
        subject.grades[`${stageKey}Av1`] = prevStage.items[0] ? sanitizeGradeField(prevStage.items[0].value) : '';
        subject.grades[`${stageKey}Av2`] = prevStage.items[1] ? sanitizeGradeField(prevStage.items[1].value) : '';
      }
      if (subject.stageConfig && typeof subject.stageConfig === 'object') {
        subject.stageConfig[stageKey] = null;
        if (!subject.stageConfig.n1 && !subject.stageConfig.n2) {
          delete subject.stageConfig;
        }
      }
    }

    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectStageItemValue(state, subjectId, stageKey, itemId, value) {
    if (stageKey !== 'n1' && stageKey !== 'n2') return null;
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject || !subject.stageConfig || !subject.stageConfig[stageKey]) return null;
    const item = subject.stageConfig[stageKey].items.find((it) => it.id === itemId);
    if (!item) return null;
    item.value = String(value ?? '');
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectStageBonusValue(state, subjectId, stageKey, value) {
    if (stageKey !== 'n1' && stageKey !== 'n2') return null;
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject || !subject.stageConfig || !subject.stageConfig[stageKey]) return null;
    if (!subject.stageConfig[stageKey].bonus) {
      subject.stageConfig[stageKey].bonus = { enabled: true, name: 'ATEX', value: '' };
    }
    subject.stageConfig[stageKey].bonus.value = String(value ?? '');
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updateSubjectAttendance(state, subjectId, patch = {}) {
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    if (Object.prototype.hasOwnProperty.call(patch, 'workload')) {
      subject.workload = sanitizeWorkload(patch.workload);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'absenceLimitPct')) {
      subject.absenceLimitPct = sanitizeAbsenceLimitPct(patch.absenceLimitPct);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'absences')) {
      subject.absences = sanitizeAbsences(patch.absences);
    }
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function resetSubjectAbsences(state, subjectId) {
    return updateSubjectAttendance(state, subjectId, { absences: 0 });
  }

  function updateSubjectNote(state, subjectId, noteText) {
    const subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) return null;
    subject.note = sanitizeNote(noteText);
    subject.updatedAt = new Date().toISOString();
    saveState(state);
    return subject;
  }

  function updatePreferences(state, patch = {}) {
    const current = sanitizePreferences(state.preferences);
    const next = sanitizePreferences({
      ...current,
      ...patch
    });
    state.preferences = next;
    saveState(state);
    return next;
  }

  function setLastBackupAt(state, isoStr) {
    state.lastBackupAt = sanitizeLastBackupAt(isoStr);
    saveState(state);
    return state.lastBackupAt;
  }

  function deleteSubject(state, subjectId) {
    const idx = state.subjects.findIndex((s) => s.id === subjectId);
    if (idx === -1) return false;
    state.subjects.splice(idx, 1);
    saveState(state);
    return true;
  }

  function validatePeriodTermInput(semester, year) {
    const sem = Number(semester);
    if (sem !== 1 && sem !== 2) {
      throw new Error('Escolha o 1º ou 2º semestre.');
    }
    const yearStr = String(year ?? '').trim();
    if (!/^\d{4}$/.test(yearStr)) {
      throw new Error('Informe um ano válido com 4 dígitos (2000 a 2100).');
    }
    const yr = Number(yearStr);
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      throw new Error('O ano deve estar entre 2000 e 2100.');
    }
    return { semester: sem, year: yr };
  }

  function findDuplicatePeriodTerm(state, semester, year, excludePeriodId = null) {
    const parseTerm = Pondera.Math && typeof Pondera.Math.parsePeriodTerm === 'function'
      ? Pondera.Math.parsePeriodTerm
      : null;
    return state.periods.find((p) => {
      if (excludePeriodId && p.id === excludePeriodId) return false;
      const term = parseTerm
        ? parseTerm(p)
        : (p.semester === 1 || p.semester === 2) && Number.isInteger(p.year)
        ? { semester: p.semester, year: p.year }
        : null;
      return term && term.semester === semester && term.year === year;
    });
  }

  function createPeriod(state, nameOrTerm, activate = true) {
    let period;
    if (nameOrTerm && typeof nameOrTerm === 'object') {
      const { semester, year } = validatePeriodTermInput(nameOrTerm.semester, nameOrTerm.year);
      const formattedName = `${semester}º semestre de ${year}`;
      if (findDuplicatePeriodTerm(state, semester, year)) {
        throw new Error(`O período ${formattedName} já existe.`);
      }
      period = {
        id: generateId('per'),
        name: formattedName,
        semester,
        year,
        createdAt: new Date().toISOString()
      };
    } else {
      const trimmed = String(nameOrTerm || '').trim();
      if (!trimmed) {
        throw new Error('Informe o nome do período letivo.');
      }
      const parsedTerm =
        Pondera.Math && typeof Pondera.Math.parsePeriodTerm === 'function'
          ? Pondera.Math.parsePeriodTerm(trimmed)
          : null;
      if (parsedTerm && findDuplicatePeriodTerm(state, parsedTerm.semester, parsedTerm.year)) {
        throw new Error(`O período ${parsedTerm.semester}º semestre de ${parsedTerm.year} já existe.`);
      }
      period = {
        id: generateId('per'),
        name: trimmed,
        createdAt: new Date().toISOString()
      };
      if (parsedTerm) {
        period.semester = parsedTerm.semester;
        period.year = parsedTerm.year;
      }
    }

    state.periods.unshift(period);
    if (activate) {
      state.activePeriodId = period.id;
    }
    saveState(state);
    return period;
  }

  function updatePeriodTerm(state, periodId, { semester, year }) {
    const period = state.periods.find((p) => p.id === periodId);
    if (!period) return null;
    const valid = validatePeriodTermInput(semester, year);
    const formattedName = `${valid.semester}º semestre de ${valid.year}`;
    if (findDuplicatePeriodTerm(state, valid.semester, valid.year, periodId)) {
      throw new Error(`O período ${formattedName} já existe.`);
    }
    period.semester = valid.semester;
    period.year = valid.year;
    period.name = formattedName;
    saveState(state);
    return period;
  }

  function renamePeriod(state, periodId, newName) {
    const trimmed = String(newName || '').trim();
    if (!trimmed) {
      throw new Error('O nome do período não pode ficar vazio.');
    }
    const period = state.periods.find((p) => p.id === periodId);
    if (!period) return null;
    const parsedTerm =
      Pondera.Math && typeof Pondera.Math.parsePeriodTerm === 'function'
        ? Pondera.Math.parsePeriodTerm(trimmed)
        : null;
    if (parsedTerm && findDuplicatePeriodTerm(state, parsedTerm.semester, parsedTerm.year, periodId)) {
      throw new Error(`O período ${parsedTerm.semester}º semestre de ${parsedTerm.year} já existe.`);
    }
    period.name = trimmed;
    if (parsedTerm) {
      period.semester = parsedTerm.semester;
      period.year = parsedTerm.year;
    } else {
      delete period.semester;
      delete period.year;
    }
    saveState(state);
    return period;
  }

  function deletePeriod(state, periodId) {
    if (state.periods.length <= 1) {
      throw new Error('É necessário manter pelo menos um período letivo.');
    }
    state.periods = state.periods.filter((p) => p.id !== periodId);
    state.subjects = state.subjects.filter((s) => s.periodId !== periodId);
    if (state.activePeriodId === periodId) {
      state.activePeriodId = state.periods[0].id;
    }
    saveState(state);
    return true;
  }

  function setActivePeriod(state, periodId) {
    if (!state.periods.some((p) => p.id === periodId)) return false;
    state.activePeriodId = periodId;
    saveState(state);
    return true;
  }

  function setTheme(state, theme) {
    state.theme = normalizeThemeId(theme);
    saveState(state);
    return state.theme;
  }

  /**
   * Exporta todos os dados do usuário em formato JSON estruturado.
   */
  function exportBackupJson(state) {
    const payload = {
      app: 'Pondera',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: sanitizeState(state)
    };
    return JSON.stringify(payload, null, 2);
  }

  /**
   * Valida e importa um backup JSON.
   * Aceita tanto o formato envelopado { app: 'Pondera', data: {...} } quanto o estado direto.
   */
  function parseBackupJson(jsonString) {
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (_err) {
      throw new Error('Arquivo JSON inválido ou corrompido.');
    }

    const rawData = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!rawData || !Array.isArray(rawData.periods) || !Array.isArray(rawData.subjects)) {
      throw new Error('Este arquivo não parece ser um backup válido do Pondera.');
    }

    return sanitizeState(rawData);
  }

  /**
   * Remove todas as chaves do Pondera no localStorage (incluindo chaves legadas),
   * sem desregistrar o Service Worker.
   */
  function resetAllData() {
    try {
      const keysToRemove = new Set([STORAGE_KEY]);
      for (let i = 0; i < global.localStorage.length; i++) {
        const key = global.localStorage.key(i);
        if (key && /^pondera/i.test(key)) {
          keysToRemove.add(key);
        }
      }
      keysToRemove.forEach((key) => {
        global.localStorage.removeItem(key);
      });
      return true;
    } catch (err) {
      console.error('Pondera: erro ao resetar dados locais.', err);
      return false;
    }
  }

  Pondera.Meta = {
    APP_VERSION,
    CACHE_VERSION,
    APP_URL,
    REPO_URL
  };

  Pondera.Themes = {
    CATALOG: THEME_CATALOG,
    normalizeThemeId,
    getThemeMeta
  };

  Pondera.Storage = {
    STORAGE_KEY,
    SCHEMA_VERSION,
    generateId,
    createEmptyGrades,
    createDefaultState,
    loadState,
    saveState,
    getLastSaveSucceeded,
    createSubject,
    updateSubjectName,
    updateSubjectGrade,
    updateSubjectGradesBatch,
    clearSubjectGrades,
    updateSubjectStageConfig,
    updateSubjectStageItemValue,
    updateSubjectStageBonusValue,
    sanitizeStageConfig,
    updateSubjectAttendance,
    resetSubjectAbsences,
    updateSubjectNote,
    deleteSubject,
    createPeriod,
    updatePeriodTerm,
    renamePeriod,
    deletePeriod,
    setActivePeriod,
    setTheme,
    updatePreferences,
    setLastBackupAt,
    exportBackupJson,
    parseBackupJson,
    resetAllData
  };
})(typeof window !== 'undefined' ? window : globalThis);
