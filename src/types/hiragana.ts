export type KanaFont = 'Klee One' | 'Noto Sans JP'

export type NavTab = 'belajar' | 'latihan' | 'ulangan' | 'battle' | 'pengaturan'

export type PracticePillar = 'menulis' | 'pengucapan' | 'pendengaran'

export type Point = {
  x: number // 0..100 normalized space
  y: number // 0..100 normalized space
}

export type StrokePath = Point[]

export interface ExampleWord {
  kana: string
  romaji: string
  meaning: string
}

export interface KanaItem {
  id: string
  char: string
  romaji: string
  levelId: number
  rowName: string
  pronunciationTip: string
  articulationDetail: string
  exampleWord: ExampleWord
  lookalikes: string[]
  lookalikeNote?: string
  strokeCount: number
  strokes: StrokePath[]
  speechAliases?: string[]
}

export interface LevelInfo {
  id: number
  numberLabel: string
  title: string
  subtitle: string
  description: string
  isBonus: boolean
  badgeKana: string
  accentColor: string
  kanaIds: string[]
}

export interface VocabCompound {
  kana: string
  romaji: string
  meaning: string
  minLevelId: number
}

export interface QuizScoreRecord {
  bestScore: number // 0..30
  bestPercent: number // 0..100
  passed: boolean
  attempts: number
  lastAttemptAt: string
}

export type BattleDifficulty = 'mudah' | 'sedang' | 'sulit'

export interface MinigameRecord {
  wins: number
  losses: number
  bestScore: number
  bestCombo: number
  bestAccuracy: number
}

export interface UserSettings {
  muted: boolean
  freeMode: boolean
  preferredFont: KanaFont
}

export interface UserProgress {
  version: number
  unlockedLevel: number // 1..12
  quizScores: Record<number, QuizScoreRecord>
  masteredKana: string[]
  writingBestScores: Record<string, number>
  speakingDone: string[]
  listeningDone: string[]
  minigameRecords: Record<BattleDifficulty, MinigameRecord>
  missedKanaCounts: Record<string, number>
  settings: UserSettings
}

export type QuizQuestionType =
  | 'combo-romaji'
  | 'audio-only'
  | 'lookalike'
  | 'type-romaji'
  | 'mini-write'

export interface QuizQuestion {
  id: string
  index: number
  type: QuizQuestionType
  promptTitle: string
  promptSubtitle: string
  targetKana: string // display or expected kana
  targetRomaji: string
  audioText?: string
  options?: {
    id: string
    label: string
    sublabel?: string
  }[]
  correctAnswer: string // option id, normalized romaji, or targetKana for mini-write
  explanation: string
  relatedKanaIds: string[]
  timeLimitSeconds: number
}

export interface QuizAnswerEntry {
  question: QuizQuestion
  userAnswer: string
  isCorrect: boolean
  writingScore?: number
  timedOut: boolean
}

export interface RasterMatchResult {
  score: number // 0..100
  passed: boolean
  coverage: number // 0..100
  precision: number // 0..100
  areaRatio: number
  feedback: string
  hintDetail?: string
}
