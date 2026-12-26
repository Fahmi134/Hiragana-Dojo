import { KANA_BY_CHAR } from '../data/hiraganaData'
import type {
  BattleDifficulty,
  KanaFont,
  QuizScoreRecord,
  UserProgress,
} from '../types/hiragana'

const STORAGE_KEY = 'hiragana_dojo_progress_v1'

export const DEFAULT_MINIGAME_RECORDS: UserProgress['minigameRecords'] = {
  mudah: { wins: 0, losses: 0, bestScore: 0, bestCombo: 0, bestAccuracy: 0 },
  sedang: { wins: 0, losses: 0, bestScore: 0, bestCombo: 0, bestAccuracy: 0 },
  sulit: { wins: 0, losses: 0, bestScore: 0, bestCombo: 0, bestAccuracy: 0 },
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val)
}

function safeNonNegativeInt(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.round(val)
    : fallback
}

function sanitizeKanaIdList(val: unknown): string[] {
  if (!Array.isArray(val)) return []
  const seen = new Set<string>()
  for (const entry of val) {
    if (typeof entry === 'string' && KANA_BY_CHAR[entry]) {
      seen.add(entry)
    }
  }
  return Array.from(seen)
}

function sanitizeNumberMap(val: unknown, maxVal = 100000): Record<string, number> {
  if (!isPlainObject(val)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(val)) {
    if (KANA_BY_CHAR[k] && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = Math.min(maxVal, Math.round(v))
    }
  }
  return out
}

export function createDefaultProgress(): UserProgress {
  return {
    version: 1,
    unlockedLevel: 1,
    quizScores: {},
    masteredKana: [],
    writingBestScores: {},
    speakingDone: [],
    listeningDone: [],
    minigameRecords: {
      mudah: { ...DEFAULT_MINIGAME_RECORDS.mudah },
      sedang: { ...DEFAULT_MINIGAME_RECORDS.sedang },
      sulit: { ...DEFAULT_MINIGAME_RECORDS.sulit },
    },
    missedKanaCounts: {},
    settings: {
      muted: false,
      freeMode: false,
      preferredFont: 'Klee One',
    },
  }
}

export function loadProgress(): UserProgress {
  const defaults = createDefaultProgress()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as unknown
    if (!isPlainObject(parsed)) return defaults

    const rawLevel = parsed.unlockedLevel
    const unlockedLevel =
      typeof rawLevel === 'number' && Number.isFinite(rawLevel)
        ? Math.min(12, Math.max(1, Math.round(rawLevel)))
        : 1

    const records = { ...defaults.minigameRecords }
    const difficulties: BattleDifficulty[] = ['mudah', 'sedang', 'sulit']
    if (isPlainObject(parsed.minigameRecords)) {
      for (const diff of difficulties) {
        const rec = parsed.minigameRecords[diff]
        if (isPlainObject(rec)) {
          records[diff] = {
            wins: safeNonNegativeInt(rec.wins),
            losses: safeNonNegativeInt(rec.losses),
            bestScore: safeNonNegativeInt(rec.bestScore),
            bestCombo: safeNonNegativeInt(rec.bestCombo),
            bestAccuracy: Math.min(100, safeNonNegativeInt(rec.bestAccuracy)),
          }
        }
      }
    }

    const quizScores: Record<number, QuizScoreRecord> = {}
    if (isPlainObject(parsed.quizScores)) {
      for (const [k, v] of Object.entries(parsed.quizScores)) {
        const lvlNum = Number(k)
        if (
          Number.isInteger(lvlNum) &&
          lvlNum >= 1 &&
          lvlNum <= 12 &&
          isPlainObject(v)
        ) {
          quizScores[lvlNum] = {
            bestScore: Math.min(30, safeNonNegativeInt(v.bestScore)),
            bestPercent: Math.min(100, safeNonNegativeInt(v.bestPercent)),
            passed: Boolean(v.passed),
            attempts: Math.max(1, safeNonNegativeInt(v.attempts, 1)),
            lastAttemptAt:
              typeof v.lastAttemptAt === 'string'
                ? v.lastAttemptAt
                : new Date().toISOString(),
          }
        }
      }
    }

    const rawSettings = isPlainObject(parsed.settings) ? parsed.settings : {}
    const preferredFont: KanaFont =
      rawSettings.preferredFont === 'Noto Sans JP' ? 'Noto Sans JP' : 'Klee One'

    return {
      version: 1,
      unlockedLevel,
      quizScores,
      masteredKana: sanitizeKanaIdList(parsed.masteredKana),
      writingBestScores: sanitizeNumberMap(parsed.writingBestScores, 100),
      speakingDone: sanitizeKanaIdList(parsed.speakingDone),
      listeningDone: sanitizeKanaIdList(parsed.listeningDone),
      minigameRecords: records,
      missedKanaCounts: sanitizeNumberMap(parsed.missedKanaCounts, 9999),
      settings: {
        muted: Boolean(rawSettings.muted),
        freeMode: Boolean(rawSettings.freeMode),
        preferredFont,
      },
    }
  } catch {
    return defaults
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully
  }
}

export function resetProgressStorage(): UserProgress {
  const fresh = createDefaultProgress()
  saveProgress(fresh)
  return fresh
}
