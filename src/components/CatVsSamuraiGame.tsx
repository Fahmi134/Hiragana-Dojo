import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Clock,
  Eraser,
  Flame,
  Layers,
  Lightbulb,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
} from 'lucide-react'
import {
  KANA_BY_CHAR,
  LEVELS,
  VOCAB_COMPOUNDS,
  getCumulativeKanaUpTo,
  getKanaForLevel,
  getLevelById,
  getNormalizedRomaji,
  isVoicedOrSemiVoicedKana,
  splitKanaWordTokens,
} from '../data/hiraganaData'
import { getStrokesForKana } from '../data/strokePaths'
import {
  animatePlayerAttack,
  animateSamuraiCounter,
  getGsap,
} from '../motion'
import type { BattleDifficulty, KanaItem, StrokePath, UserProgress } from '../types/hiragana'
import { getPronunciationKey } from '../utils/quizGenerator'
import type { ValidationStrictness } from '../utils/rasterMatcher'
import {
  playClick,
  playCritical,
  playDefeat,
  playHit,
  playSlash,
  playTick,
  playVictory,
} from '../utils/soundEffects'
import {
  cancelJapaneseSpeech,
  getTtsSupportStatus,
  speakJapanese,
  subscribeVoicesChanged,
} from '../utils/speech'
import {
  type ActorVisualState,
  AnimeSlashEffect,
  KucingPendekarSvg,
  SakuraPetalsLayer,
  SamuraiSvg,
  ScreenFlash,
} from './JapaneseArt'
import { VictoryConfettiBurst } from './VictoryConfettiBurst'
import { WritingCanvas, type WritingCanvasHandle } from './WritingCanvas'

interface CatVsSamuraiGameProps {
  progress: UserProgress
  selectedLevelId: number
  onFinishBattle: (params: {
    difficulty: BattleDifficulty
    won: boolean
    score: number
    maxCombo: number
    accuracy: number
    missedKanaIds: string[]
  }) => void
}

type BattlePoolMode = 'kumulatif' | 'khusus'

interface DifficultyConfig {
  id: BattleDifficulty
  label: string
  subtitle: string
  timerLabel: string
  timerSeconds: number
  catMaxHp: number
  samuraiMaxHp: number
  samuraiDamage: number
  baseCatDamage: number
  strictness: ValidationStrictness
  ghostGuideDefault: boolean
  allowHint: boolean
  badgeColor: string
}

const DIFFICULTIES: Record<BattleDifficulty, DifficultyConfig> = {
  mudah: {
    id: 'mudah',
    label: 'Mudah (Pemula)',
    subtitle:
      'Menggunakan materi huruf battle yang dipilih. Bayangan huruf tipis aktif, timer lega 15 detik, validasi longgar.',
    timerLabel: '15 dtk / ronde',
    timerSeconds: 15,
    catMaxHp: 100,
    samuraiMaxHp: 100,
    samuraiDamage: 15,
    baseCatDamage: 22,
    strictness: 'mudah',
    ghostGuideDefault: true,
    allowHint: false,
    badgeColor: '#2E7D5B',
  },
  sedang: {
    id: 'sedang',
    label: 'Sedang (Pejuang)',
    subtitle:
      'Menggunakan materi huruf battle yang dipilih. Tanpa panduan (tersedia 1 Hint per ronde -30% DMG), timer 10 detik, validasi standar.',
    timerLabel: '10 dtk / ronde',
    timerSeconds: 10,
    catMaxHp: 100,
    samuraiMaxHp: 160,
    samuraiDamage: 22,
    baseCatDamage: 24,
    strictness: 'standar',
    ghostGuideDefault: false,
    allowHint: true,
    badgeColor: '#D98E26',
  },
  sulit: {
    id: 'sulit',
    label: 'Sulit (Shogun)',
    subtitle:
      'Menggabungkan huruf sesuai materi yang dipelajari (gabungan 2 huruf, audio-only & jebakan huruf mirip)! Kanvas polos, timer 6–9 detik, validasi ketat.',
    timerLabel: '6–9 dtk / ronde',
    timerSeconds: 6,
    catMaxHp: 100,
    samuraiMaxHp: 240,
    samuraiDamage: 30,
    baseCatDamage: 26,
    strictness: 'sulit',
    ghostGuideDefault: false,
    allowHint: false,
    badgeColor: '#D93829',
  },
}

type BattlePhase = 'select' | 'playing' | 'ended'
type PromptMode = 'romaji' | 'audio' | 'lookalike-trap' | 'combo-2' | 'combo-2-audio'

interface BattleTarget {
  char: string
  romaji: string
  strokeCount: number
  strokes: StrokePath[]
  relatedIds: string[]
  meaningHint?: string
}

interface BattleRound {
  roundNumber: number
  target: BattleTarget
  promptMode: PromptMode
  promptText: string
  roundTimerSeconds: number
  hintUsed: boolean
}

interface FloatingDamage {
  id: number
  target: 'cat' | 'samurai'
  text: string
  isCrit: boolean
}

function buildBattleRound(
  difficulty: BattleDifficulty,
  pool: KanaItem[],
  roundNumber: number,
  prevChar?: string
): BattleRound {
  const cfg = DIFFICULTIES[difficulty]
  const safePool = pool.length > 0 ? pool : getKanaForLevel(1)
  const candidates =
    prevChar && safePool.length > 1
      ? safePool.filter((k) => k.char !== prevChar)
      : safePool

  if (difficulty === 'sulit') {
    const singleGlyphPool = safePool.filter((k) => Array.from(k.char).length === 1)
    const poolCharSet = new Set(safePool.map((k) => k.char))

    // Eligible real 2-kana words constructed strictly from the active pool
    const matchingCompounds = VOCAB_COMPOUNDS.filter((w) => {
      const toks = splitKanaWordTokens(w.kana)
      return (
        toks.length === 2 &&
        toks.every((t) => poolCharSet.has(t) && Array.from(t).length === 1)
      )
    })

    const roll = Math.random()
    // 45% chance of 2-character combined Shogun challenge when pool has >=2 single-glyph kana
    if (singleGlyphPool.length >= 2 && roll < 0.46) {
      let comboChar = ''
      let comboRomaji = ''
      let relatedIds: string[] = []
      let meaningHint: string | undefined

      for (let attempt = 0; attempt < 8; attempt++) {
        if (matchingCompounds.length > 0 && Math.random() < 0.6) {
          const pickedWord =
            matchingCompounds[Math.floor(Math.random() * matchingCompounds.length)]
          comboChar = pickedWord.kana
          comboRomaji = pickedWord.romaji
          relatedIds = Array.from(new Set(splitKanaWordTokens(pickedWord.kana)))
          meaningHint = pickedWord.meaning
        } else {
          const nonNPool = singleGlyphPool.filter((k) => k.char !== 'ん')
          const first =
            nonNPool.length > 0
              ? nonNPool[Math.floor(Math.random() * nonNPool.length)]
              : singleGlyphPool[Math.floor(Math.random() * singleGlyphPool.length)]
          const secondCandidates = singleGlyphPool.filter((k) => k.char !== first.char)
          const second =
            secondCandidates.length > 0
              ? secondCandidates[Math.floor(Math.random() * secondCandidates.length)]
              : singleGlyphPool[Math.floor(Math.random() * singleGlyphPool.length)]
          comboChar = first.char + second.char
          comboRomaji = getNormalizedRomaji(first) + getNormalizedRomaji(second)
          relatedIds = Array.from(new Set([first.id, second.id]))
          meaningHint = undefined
        }
        if (comboChar !== prevChar) break
      }

      const tokenItems = splitKanaWordTokens(comboChar)
        .map((t) => KANA_BY_CHAR[t])
        .filter(Boolean)
      const totalStrokes = tokenItems.reduce((acc, item) => acc + item.strokeCount, 0)
      const isAudioCombo = Math.random() < 0.35

      return {
        roundNumber,
        target: {
          char: comboChar,
          romaji: comboRomaji,
          strokeCount: totalStrokes,
          strokes: getStrokesForKana(comboChar),
          relatedIds,
          meaningHint,
        },
        promptMode: isAudioCombo ? 'combo-2-audio' : 'combo-2',
        promptText: isAudioCombo
          ? 'Gabungan Audio! Dengarkan 2 huruf lalu tulis sekaligus!'
          : `Gabungan 2 Huruf! Tulis "${comboRomaji}"`,
        roundTimerSeconds: 9,
        hintUsed: false,
      }
    }

    // Otherwise single-kana Shogun challenge (audio or lookalike-trap within active pool)
    const targetItem = candidates[Math.floor(Math.random() * candidates.length)]
    const romaji = getNormalizedRomaji(targetItem)
    const targetPron = getPronunciationKey(targetItem.char)

    const validDecoys = targetItem.lookalikes.filter((ch) => {
      const item = KANA_BY_CHAR[ch]
      return (
        item &&
        poolCharSet.has(item.char) &&
        getPronunciationKey(item.char) !== targetPron
      )
    })

    let promptMode: PromptMode = 'romaji'
    let promptText = `Tulis huruf "${romaji}"`

    if (roll < 0.74) {
      promptMode = 'audio'
      promptText = 'Dengarkan suara lalu tulis hurufnya!'
    } else if (validDecoys.length > 0) {
      const decoyItem = KANA_BY_CHAR[validDecoys[0]]
      if (decoyItem) {
        promptMode = 'lookalike-trap'
        promptText = `Tulis "${romaji}" — hati-hati bukan "${getNormalizedRomaji(decoyItem)}"!`
      }
    }

    return {
      roundNumber,
      target: {
        char: targetItem.char,
        romaji,
        strokeCount: targetItem.strokeCount,
        strokes: targetItem.strokes,
        relatedIds: [targetItem.id],
      },
      promptMode,
      promptText,
      roundTimerSeconds: cfg.timerSeconds,
      hintUsed: false,
    }
  }

  // Mudah / Sedang: 1 kana strictly from the chosen pool
  const targetItem = candidates[Math.floor(Math.random() * candidates.length)]
  const romaji = getNormalizedRomaji(targetItem)

  return {
    roundNumber,
    target: {
      char: targetItem.char,
      romaji,
      strokeCount: targetItem.strokeCount,
      strokes: targetItem.strokes,
      relatedIds: [targetItem.id],
    },
    promptMode: 'romaji',
    promptText: `Tulis huruf "${romaji}"`,
    roundTimerSeconds: cfg.timerSeconds,
    hintUsed: false,
  }
}

export const CatVsSamuraiGame: React.FC<CatVsSamuraiGameProps> = ({
  progress,
  selectedLevelId,
  onFinishBattle,
}) => {
  const { freeMode, preferredFont } = progress.settings
  const fontClass = preferredFont === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  const maxOpenLevel = freeMode ? 12 : progress.unlockedLevel

  const [poolMode, setPoolMode] = useState<BattlePoolMode>('kumulatif')
  const [cumulativeCap, setCumulativeCap] = useState<number>(() =>
    freeMode ? Math.max(progress.unlockedLevel, selectedLevelId) : progress.unlockedLevel
  )
  const [specificLevel, setSpecificLevel] = useState<number>(() =>
    Math.min(selectedLevelId, maxOpenLevel)
  )

  const effectiveCumulativeCap = Math.min(cumulativeCap, maxOpenLevel)
  const effectiveSpecificLevel = Math.min(specificLevel, maxOpenLevel)

  const activePool = useMemo(() => {
    return poolMode === 'kumulatif'
      ? getCumulativeKanaUpTo(effectiveCumulativeCap)
      : getKanaForLevel(effectiveSpecificLevel)
  }, [poolMode, effectiveCumulativeCap, effectiveSpecificLevel])

  const activePoolSummary = useMemo(() => {
    if (poolMode === 'kumulatif') {
      const includedLevels = LEVELS.filter((l) => l.id <= effectiveCumulativeCap)
      const names =
        includedLevels.length <= 3
          ? includedLevels.map((l) => l.title).join(', ')
          : `Level 1 – Level ${effectiveCumulativeCap}`
      return `Kumulatif (${names}) • ${activePool.length} huruf`
    }
    const lvl = getLevelById(effectiveSpecificLevel)
    return `Khusus ${lvl.numberLabel}: ${lvl.title} • ${activePool.length} huruf`
  }, [poolMode, effectiveCumulativeCap, effectiveSpecificLevel, activePool.length])

  const [phase, setPhase] = useState<BattlePhase>('select')
  const [difficulty, setDifficulty] = useState<BattleDifficulty>('mudah')
  const cfg = DIFFICULTIES[difficulty]

  const [catHp, setCatHp] = useState(100)
  const [samuraiHp, setSamuraiHp] = useState(100)
  const [catHpGhost, setCatHpGhost] = useState(100)
  const [samuraiHpGhost, setSamuraiHpGhost] = useState(100)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [score, setScore] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [attemptCount, setAttemptCount] = useState(0)
  const [sessionMissed, setSessionMissed] = useState<Record<string, number>>({})

  const [round, setRound] = useState<BattleRound>(() =>
    buildBattleRound('mudah', activePool, 1)
  )
  const [timeLeft, setTimeLeft] = useState(15)
  const [resolving, setResolving] = useState(false)
  const [strokeCount, setStrokeCount] = useState(0)

  const [catState, setCatState] = useState<ActorVisualState>('idle')
  const [samuraiState, setSamuraiState] = useState<ActorVisualState>('idle')
  const [slashTarget, setSlashTarget] = useState<{
    side: 'cat' | 'samurai'
    isCrit: boolean
  } | null>(null)
  const [impactKey, setImpactKey] = useState(0)
  const [shake, setShake] = useState<'none' | 'normal' | 'strong'>('none')
  const [floatingDmg, setFloatingDmg] = useState<FloatingDamage | null>(null)
  const [revealCorrection, setRevealCorrection] = useState<{
    char: string
    romaji: string
    meaningHint?: string
    reason: string
  } | null>(null)

  const canvasRef = useRef<WritingCanvasHandle | null>(null)
  const transitionTimerRef = useRef<number | null>(null)
  const ghostTimerRef = useRef<number | null>(null)
  const arenaRef = useRef<HTMLElement | null>(null)
  const catWrapRef = useRef<HTMLDivElement | null>(null)
  const samuraiWrapRef = useRef<HTMLDivElement | null>(null)
  const catHpBarRef = useRef<HTMLDivElement | null>(null)
  const catHpGhostRef = useRef<HTMLDivElement | null>(null)
  const samuraiHpBarRef = useRef<HTMLDivElement | null>(null)
  const samuraiHpGhostRef = useRef<HTMLDivElement | null>(null)
  const vignetteRef = useRef<HTMLDivElement | null>(null)
  const battleTimelineRef = useRef<{ kill: () => void } | null>(null)
  const resolvingRef = useRef(false)
  const activePoolRef = useRef<KanaItem[]>(activePool)
  useEffect(() => {
    activePoolRef.current = activePool
  }, [activePool])

  const [ttsStatus, setTtsStatus] = useState(() => getTtsSupportStatus())

  const clearTimers = () => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
      transitionTimerRef.current = null
    }
    if (ghostTimerRef.current !== null) {
      window.clearTimeout(ghostTimerRef.current)
      ghostTimerRef.current = null
    }
    if (battleTimelineRef.current) {
      battleTimelineRef.current.kill()
      battleTimelineRef.current = null
    }
  }

  useEffect(() => {
    const unsub = subscribeVoicesChanged(() => setTtsStatus(getTtsSupportStatus()))
    return () => {
      unsub()
      clearTimers()
      cancelJapaneseSpeech()
    }
  }, [])

  const startBattle = (selectedDiff: BattleDifficulty) => {
    clearTimers()
    resolvingRef.current = false
    playClick()
    const dCfg = DIFFICULTIES[selectedDiff]
    const firstRound = buildBattleRound(selectedDiff, activePool, 1)

    setDifficulty(selectedDiff)
    setCatHp(dCfg.catMaxHp)
    setSamuraiHp(dCfg.samuraiMaxHp)
    setCatHpGhost(dCfg.catMaxHp)
    setSamuraiHpGhost(dCfg.samuraiMaxHp)
    setCombo(0)
    setMaxCombo(0)
    setScore(0)
    setCorrectCount(0)
    setAttemptCount(0)
    setSessionMissed({})
    setRound(firstRound)
    setTimeLeft(firstRound.roundTimerSeconds)
    setResolving(false)
    setStrokeCount(0)
    setCatState('idle')
    setSamuraiState('idle')
    setSlashTarget(null)
    setShake('none')
    setFloatingDmg(null)
    setRevealCorrection(null)
    setPhase('playing')
  }

  // Auto-play audio on new round
  useEffect(() => {
    if (phase !== 'playing' || resolving) return
    const t = window.setTimeout(() => {
      speakJapanese(round.target.char, 1.0)
    }, 180)
    return () => window.clearTimeout(t)
  }, [phase, round.roundNumber, round.target.char, resolving])

  const concludeBattle = useCallback(
    (
      won: boolean,
      finalScore: number,
      finalMaxCombo: number,
      finalCorrect: number,
      finalAttempts: number,
      missedMap: Record<string, number>
    ) => {
      const accuracy =
        finalAttempts > 0 ? Math.round((finalCorrect / finalAttempts) * 100) : 0
      if (won) {
        playVictory()
        setCatState('victory')
        setSamuraiState('defeat')
      } else {
        playDefeat()
        setCatState('defeat')
        setSamuraiState('victory')
      }

      const missedIds: string[] = []
      Object.entries(missedMap).forEach(([id, count]) => {
        for (let i = 0; i < count; i++) missedIds.push(id)
      })

      onFinishBattle({
        difficulty,
        won,
        score: finalScore,
        maxCombo: finalMaxCombo,
        accuracy,
        missedKanaIds: missedIds,
      })
      setPhase('ended')
    },
    [difficulty, onFinishBattle]
  )

  const handleRoundFailure = useCallback(
    (reasonText: string) => {
      if (resolvingRef.current || resolving || phase !== 'playing') return
      resolvingRef.current = true
      setResolving(true)
      playHit()

      const nextAttempts = attemptCount + 1
      setAttemptCount(nextAttempts)
      setCombo(0)

      const nextMissed = { ...sessionMissed }
      for (const relId of round.target.relatedIds) {
        nextMissed[relId] = (nextMissed[relId] ?? 0) + 1
      }
      setSessionMissed(nextMissed)

      const dmg = cfg.samuraiDamage
      const nextCatHp = Math.max(0, catHp - dmg)
      const nextCatHpPct = Math.max(0, Math.min(100, (nextCatHp / cfg.catMaxHp) * 100))
      setCatHp(nextCatHp)
      if (ghostTimerRef.current !== null) {
        window.clearTimeout(ghostTimerRef.current)
      }
      ghostTimerRef.current = window.setTimeout(() => {
        setCatHpGhost(nextCatHp)
      }, 980)

      setSamuraiState('attack')
      setCatState('hit')
      setImpactKey((k) => k + 1)
      setShake('normal')
      setSlashTarget({ side: 'cat', isCrit: false })
      setFloatingDmg({
        id: Date.now(),
        target: 'cat',
        text: `-${dmg} DMG!`,
        isCrit: false,
      })
      setRevealCorrection({
        char: round.target.char,
        romaji: round.target.romaji,
        meaningHint: round.target.meaningHint,
        reason: reasonText,
      })

      battleTimelineRef.current?.kill()
      battleTimelineRef.current = animateSamuraiCounter({
        samuraiEl: samuraiWrapRef.current,
        catEl: catWrapRef.current,
        arenaEl: arenaRef.current,
        vignetteEl: vignetteRef.current,
        hpBarEl: catHpBarRef.current,
        hpGhostEl: catHpGhostRef.current,
        nextHpPct: nextCatHpPct,
      })

      transitionTimerRef.current = window.setTimeout(() => {
        setShake('none')
        setSlashTarget(null)
        setFloatingDmg(null)
        setSamuraiState('idle')
        setCatState('idle')

        if (nextCatHp <= 0) {
          concludeBattle(false, score, maxCombo, correctCount, nextAttempts, nextMissed)
          return
        }

        const nextR = buildBattleRound(
          difficulty,
          activePoolRef.current,
          round.roundNumber + 1,
          round.target.char
        )
        setRound(nextR)
        setTimeLeft(nextR.roundTimerSeconds)
        setRevealCorrection(null)
        setStrokeCount(0)
        resolvingRef.current = false
        setResolving(false)
      }, 1550)
    },
    [
      resolving,
      phase,
      attemptCount,
      sessionMissed,
      round,
      cfg.samuraiDamage,
      cfg.catMaxHp,
      catHp,
      score,
      maxCombo,
      correctCount,
      difficulty,
      concludeBattle,
    ]
  )

  const handleAttack = useCallback(() => {
    if (resolvingRef.current || resolving || phase !== 'playing' || !canvasRef.current) return
    const result = canvasRef.current.evaluate()

    if (!result.passed) {
      handleRoundFailure(`Tulisan ${result.score}% (${result.feedback})`)
      return
    }

    resolvingRef.current = true
    setResolving(true)
    const nextAttempts = attemptCount + 1
    const nextCorrect = correctCount + 1
    const nextCombo = combo + 1
    const nextMaxCombo = Math.max(maxCombo, nextCombo)

    const isCrit =
      result.score >= 82 ||
      nextCombo >= 3 ||
      timeLeft >= round.roundTimerSeconds * 0.55

    const accuracyBonus = Math.round(((result.score - 50) / 50) * 14)
    const speedBonus = Math.round((timeLeft / round.roundTimerSeconds) * 10)
    const comboBonus = difficulty === 'sulit' ? nextCombo * 7 : nextCombo * 4
    const comboCharBonus = Array.from(round.target.char).length >= 2 && difficulty === 'sulit' ? 6 : 0

    let rawDamage = Math.max(
      12,
      cfg.baseCatDamage + accuracyBonus + speedBonus + comboBonus + comboCharBonus
    )
    if (isCrit) {
      rawDamage = Math.round(rawDamage * 1.25)
      playCritical()
    } else {
      playSlash()
    }

    if (round.hintUsed) {
      rawDamage = Math.max(8, Math.round(rawDamage * 0.7))
    }

    const nextSamuraiHp = Math.max(0, samuraiHp - rawDamage)
    const nextSamuraiHpPct = Math.max(
      0,
      Math.min(100, (nextSamuraiHp / cfg.samuraiMaxHp) * 100)
    )
    const nextScore = score + rawDamage * 10 + (isCrit ? 80 : 0)

    setAttemptCount(nextAttempts)
    setCorrectCount(nextCorrect)
    setCombo(nextCombo)
    setMaxCombo(nextMaxCombo)
    setScore(nextScore)
    setSamuraiHp(nextSamuraiHp)
    if (ghostTimerRef.current !== null) {
      window.clearTimeout(ghostTimerRef.current)
    }
    ghostTimerRef.current = window.setTimeout(() => {
      setSamuraiHpGhost(nextSamuraiHp)
    }, 920)

    setCatState('attack')
    setSamuraiState('hit')
    setImpactKey((k) => k + 1)
    setShake(isCrit ? 'strong' : 'normal')
    setSlashTarget({ side: 'samurai', isCrit })
    setFloatingDmg({
      id: Date.now(),
      target: 'samurai',
      text: isCrit ? `-${rawDamage} CRIT!` : `-${rawDamage} DMG!`,
      isCrit,
    })

    battleTimelineRef.current?.kill()
    battleTimelineRef.current = animatePlayerAttack({
      catEl: catWrapRef.current,
      samuraiEl: samuraiWrapRef.current,
      arenaEl: arenaRef.current,
      hpBarEl: samuraiHpBarRef.current,
      hpGhostEl: samuraiHpGhostRef.current,
      nextHpPct: nextSamuraiHpPct,
      isCrit,
    })

    transitionTimerRef.current = window.setTimeout(() => {
      setShake('none')
      setSlashTarget(null)
      setFloatingDmg(null)
      setCatState('idle')
      setSamuraiState('idle')

      if (nextSamuraiHp <= 0) {
        concludeBattle(
          true,
          nextScore,
          nextMaxCombo,
          nextCorrect,
          nextAttempts,
          sessionMissed
        )
        return
      }

      const nextR = buildBattleRound(
        difficulty,
        activePoolRef.current,
        round.roundNumber + 1,
        round.target.char
      )
      setRound(nextR)
      setTimeLeft(nextR.roundTimerSeconds)
      setStrokeCount(0)
      resolvingRef.current = false
      setResolving(false)
    }, 950)
  }, [
    resolving,
    phase,
    attemptCount,
    correctCount,
    combo,
    maxCombo,
    timeLeft,
    cfg.baseCatDamage,
    cfg.samuraiMaxHp,
    difficulty,
    round,
    samuraiHp,
    score,
    sessionMissed,
    handleRoundFailure,
    concludeBattle,
  ])

  // Round countdown timer
  useEffect(() => {
    if (phase !== 'playing' || resolving) return
    const timer = window.setTimeout(() => {
      const next = Math.max(0, Number((timeLeft - 0.5).toFixed(1)))
      if (next <= 0) {
        setTimeLeft(0)
        handleRoundFailure('Waktu habis! Samurai mendahului seranganmu.')
        return
      }
      if (next <= 3 && Number.isInteger(next)) {
        playTick()
      }
      setTimeLeft(next)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [phase, resolving, timeLeft, handleRoundFailure])

  // Keyboard Enter to Attack!
  useEffect(() => {
    if (phase !== 'playing' || resolving) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const targetEl = e.target as HTMLElement | null
        if (
          targetEl &&
          targetEl.closest('button, a, input, select, textarea, [role="button"]')
        ) {
          return
        }
        e.preventDefault()
        handleAttack()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, resolving, handleAttack])

  // DIFFICULTY & MATERI SELECTION SCREEN
  if (phase === 'select') {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-[#E5D9C5] bg-gradient-to-br from-[#FFFDF8] via-[#FAF0DF] to-[#FDECEF] p-5 sm:p-7">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1E2438] text-[#FAD57B] text-xs font-extrabold">
                <Swords className="w-3.5 h-3.5" />
                Mini Game Pertarungan Menulis Real-Time
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E2438]">
                Kucing Pendekar vs Samurai Besi
              </h2>
              <p className="text-sm text-[#4F5873] leading-relaxed">
                Tulis huruf Hiragana yang diminta sebelum waktu habis lalu tekan <strong>Serang!</strong> (atau tombol Enter). Pilih materi sesuai progres belajarmu atau fokus pada satu baris huruf khusus!
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <KucingPendekarSvg state="idle" className="w-24 h-24 sm:w-28 sm:h-28" />
              <span className="text-xl font-black text-[#D93829]">VS</span>
              <SamuraiSvg state="idle" className="w-24 h-24 sm:w-28 sm:h-28" />
            </div>
          </div>
        </section>

        {/* Materi / Pool Selector Card */}
        <section className="washi-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#1E2438] flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#D93829]" />
                Pilih Materi Huruf Battle
              </h3>
              <p className="text-xs text-[#4F5873] mt-0.5">
                Atur apakah Samurai menantang semua huruf yang sudah dipelajari atau khusus satu baris huruf tertentu.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 shrink-0" role="tablist" aria-label="Mode materi battle">
              <button
                type="button"
                role="tab"
                aria-selected={poolMode === 'kumulatif'}
                onClick={() => {
                  playClick()
                  setPoolMode('kumulatif')
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition active:scale-95 ${
                  poolMode === 'kumulatif'
                    ? 'bg-[#1E2438] border-[#1E2438] text-white shadow-xs'
                    : 'bg-[#FAF6EE] border-[#E5D9C5] text-[#4F5873] hover:text-[#1E2438]'
                }`}
              >
                Sesuai Progres
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={poolMode === 'khusus'}
                onClick={() => {
                  playClick()
                  setPoolMode('khusus')
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition active:scale-95 ${
                  poolMode === 'khusus'
                    ? 'bg-[#D93829] border-[#D93829] text-white shadow-xs'
                    : 'bg-[#FAF6EE] border-[#E5D9C5] text-[#4F5873] hover:text-[#1E2438]'
                }`}
              >
                Battle Khusus
              </button>
            </div>
          </div>

          {poolMode === 'kumulatif' ? (
            <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5">
                <label
                  htmlFor="battle-cumulative-select"
                  className="text-xs sm:text-sm font-extrabold text-[#1E2438] flex items-center gap-1.5"
                >
                  <BookOpen className="w-4 h-4 text-[#2E7D5B]" />
                  Belajar Sampai Level:
                </label>
                <p className="text-[11px] text-[#4F5873]">
                  Contoh: pilih Level 3 agar semua soal (termasuk mode Sulit) hanya memakai & menggabungkan Vokal Dasar, Baris K, dan Baris S.
                </p>
              </div>
              <select
                id="battle-cumulative-select"
                value={effectiveCumulativeCap}
                onChange={(e) => {
                  playClick()
                  setCumulativeCap(Number(e.target.value))
                }}
                className="rounded-xl border border-[#DECBB0] bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-[#1E2438] shrink-0"
              >
                {LEVELS.filter((l) => l.id <= maxOpenLevel).map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    Sampai {lvl.numberLabel}: {lvl.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {LEVELS.map((lvl) => {
                const open = lvl.id <= maxOpenLevel
                const chosen = effectiveSpecificLevel === lvl.id
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!open}
                    aria-pressed={chosen}
                    onClick={() => {
                      playClick()
                      setSpecificLevel(lvl.id)
                    }}
                    className={`rounded-xl border p-2.5 text-left flex items-center gap-2 transition min-w-0 ${
                      chosen
                        ? 'bg-[#FDECEF] border-[#D93829] ring-2 ring-[#D93829]/20'
                        : open
                          ? 'bg-white border-[#E5D9C5] hover:border-[#D93829]/50'
                          : 'bg-[#F2EADB]/70 border-[#DFD2BC] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-white shrink-0 ${fontClass} ${
                        Array.from(lvl.badgeKana).length >= 2 ? 'text-xs' : 'text-base'
                      }`}
                      style={{ backgroundColor: open ? lvl.accentColor : '#8B877E' }}
                    >
                      {lvl.badgeKana}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-extrabold text-[#4F5873] truncate">
                          {lvl.numberLabel}
                        </span>
                        {!open && <Lock className="w-3 h-3 text-[#8B877E] shrink-0" />}
                      </div>
                      <div className="text-xs font-bold text-[#1E2438] truncate">
                        {lvl.id === 11
                          ? 'Dakuten & ゜'
                          : lvl.id === 12
                            ? 'Yoon Gabungan'
                            : lvl.title.replace(' Dasar', '')}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Active Pool Preview */}
          <div className="rounded-2xl bg-white border border-[#E5D9C5] px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#1E2438]">{activePoolSummary}</span>
              {!freeMode && maxOpenLevel < 12 && (
                <span className="text-[11px] text-[#4F5873]">
                  Lulus ulangan atau aktifkan Mode Bebas untuk membuka level lain.
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activePool.slice(0, 28).map((k) => (
                <span
                  key={k.id}
                  className={`${fontClass} inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FAF6EE] border border-[#E5D9C5] text-xs font-bold text-[#1E2438]`}
                >
                  {k.char}
                  <span className="font-sans text-[10px] font-semibold text-[#4F5873]">
                    {getNormalizedRomaji(k)}
                  </span>
                </span>
              ))}
              {activePool.length > 28 && (
                <span className="px-2 py-0.5 rounded-lg bg-[#F2EADB] text-[11px] font-bold text-[#4F5873]">
                  +{activePool.length - 28} huruf lainnya
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 3 Difficulty Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['mudah', 'sedang', 'sulit'] as BattleDifficulty[]).map((diffKey) => {
            const d = DIFFICULTIES[diffKey]
            const rec = progress.minigameRecords[diffKey]

            return (
              <div
                key={d.id}
                data-tilt-card
                className="tilt-card washi-card rounded-3xl p-5 flex flex-col justify-between space-y-4 hover:border-[#D93829]/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-3 py-1 rounded-full text-xs font-extrabold text-white"
                      style={{ backgroundColor: d.badgeColor }}
                    >
                      {d.label}
                    </span>
                    <span className="text-xs font-bold text-[#4F5873]">
                      {d.timerLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#4F5873] leading-relaxed">
                    {d.subtitle}
                  </p>

                  <div className="rounded-xl bg-[#FAF6EE] border border-[#E5D9C5] p-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[#4F5873]">HP Samurai:</span>{' '}
                      <strong className="text-[#1E2438]">{d.samuraiMaxHp}</strong>
                    </div>
                    <div>
                      <span className="text-[#4F5873]">Dmg Samurai:</span>{' '}
                      <strong className="text-[#D93829]">{d.samuraiDamage}</strong>
                    </div>
                    <div>
                      <span className="text-[#4F5873]">Menang:</span>{' '}
                      <strong className="text-[#2E7D5B]">{rec.wins}x</strong>
                    </div>
                    <div>
                      <span className="text-[#4F5873]">Max Combo:</span>{' '}
                      <strong className="text-[#D98E26]">{rec.bestCombo}x</strong>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-magnetic
                  onClick={() => startBattle(diffKey)}
                  className="magnetic-btn w-full py-3 rounded-2xl bg-[#1E2438] hover:bg-[#D93829] text-white text-sm font-extrabold transition-colors flex items-center justify-center gap-2"
                >
                  <Swords className="w-4 h-4" />
                  Mulai Duel ({d.label.split(' ')[0]})
                </button>
              </div>
            )
          })}
        </section>
      </div>
    )
  }

  // VICTORY / DEFEAT END SCREEN
  if (phase === 'ended') {
    const won = samuraiHp <= 0
    const accuracy =
      attemptCount > 0 ? Math.round((correctCount / attemptCount) * 100) : 0
    const missedEntries = Object.entries(sessionMissed).sort((a, b) => b[1] - a[1])

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <section
          className={`relative overflow-hidden rounded-3xl border-2 p-5 sm:p-8 text-center space-y-5 ${
            won
              ? 'bg-gradient-to-b from-[#F2FBF6] to-[#FFFDF8] border-[#78C29E]'
              : 'bg-gradient-to-b from-[#FEF3F2] to-[#FFFDF8] border-[#EE9D95]'
          }`}
        >
          {won && <VictoryConfettiBurst />}
          <div className="flex items-center justify-center gap-4">
            <KucingPendekarSvg state={won ? 'victory' : 'defeat'} className="w-28 h-28" />
            <SamuraiSvg state={won ? 'defeat' : 'victory'} className="w-28 h-28" />
          </div>

          <div className="space-y-1">
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E5D9C5] text-xs font-extrabold">
              <Trophy className={`w-4 h-4 ${won ? 'text-[#2E7D5B]' : 'text-[#D93829]'}`} />
              <span>{cfg.label}</span>
              <span className="text-[#4F5873]">• {activePoolSummary}</span>
            </div>
            <h2 className="text-3xl font-black text-[#1E2438]">
              {won ? 'Kemenangan Kucing Pendekar!' : 'Samurai Besi Memenangkan Duel!'}
            </h2>
            <p className="text-sm text-[#4F5873]">
              {won
                ? 'Tebasan goresan Hiragana Anda berhasil menumbangkan Samurai!'
                : 'Jangan menyerah! Pelajari huruf yang terlewat di bawah lalu tantang kembali.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3">
              <div className="text-xs text-[#4F5873] font-semibold">Akurasi</div>
              <div className="text-xl font-extrabold text-[#1E2438] mt-0.5">{accuracy}%</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3">
              <div className="text-xs text-[#4F5873] font-semibold">Max Combo</div>
              <div className="text-xl font-extrabold text-[#D98E26] mt-0.5">{maxCombo}x</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3">
              <div className="text-xs text-[#4F5873] font-semibold">Sisa HP Kucing</div>
              <div className="text-xl font-extrabold text-[#2E7D5B] mt-0.5">{catHp}</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3">
              <div className="text-xs text-[#4F5873] font-semibold">Skor Pertarungan</div>
              <div className="text-xl font-extrabold text-[#D93829] mt-0.5">{score}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#E5D9C5] p-4 text-left space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#1E2438]">
              Huruf yang Sering Salah di Duel Ini
            </h3>
            {missedEntries.length === 0 ? (
              <p className="text-xs text-[#2E7D5B] font-semibold">
                Sempurna! Tidak ada huruf yang salah selama pertarungan ini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {missedEntries.map(([id, count]) => {
                  const item = KANA_BY_CHAR[id]
                  if (!item) return null
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        playClick()
                        speakJapanese(item.char, 1.0)
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FEF2F1] border border-[#F3B0AA] hover:border-[#D93829] active:scale-95 transition"
                    >
                      <span className={`${fontClass} text-2xl font-bold text-[#1E2438]`}>
                        {item.char}
                      </span>
                      <div className="text-left text-xs">
                        <div className="font-extrabold text-[#D93829]">{item.romaji}</div>
                        <div className="text-[10px] text-[#4F5873]">Salah {count}x</div>
                      </div>
                      <Volume2 className="w-3.5 h-3.5 text-[#4F5873]" />
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => startBattle(difficulty)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm font-extrabold active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Main Lagi
            </button>
            <button
              type="button"
              onClick={() => {
                playClick()
                setPhase('select')
              }}
              className="px-5 py-3 rounded-2xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] text-sm font-bold text-[#1E2438] active:scale-95 transition"
            >
              Ganti Materi / Kesulitan
            </button>
          </div>
        </section>
      </div>
    )
  }

  // LIVE BATTLE ARENA SCREEN
  const catHpPct = Math.max(0, Math.min(100, (catHp / cfg.catMaxHp) * 100))
  const samuraiHpPct = Math.max(0, Math.min(100, (samuraiHp / cfg.samuraiMaxHp) * 100))
  const catGhostPct = Math.max(0, Math.min(100, (catHpGhost / cfg.catMaxHp) * 100))
  const samuraiGhostPct = Math.max(0, Math.min(100, (samuraiHpGhost / cfg.samuraiMaxHp) * 100))
  const timerPct = Math.max(0, Math.min(100, (timeLeft / round.roundTimerSeconds) * 100))
  const showGhost =
    difficulty === 'mudah' || (difficulty === 'sedang' && round.hintUsed)
  const useGsapJuice = Boolean(getGsap())
  const shakeClass = useGsapJuice
    ? ''
    : shake === 'strong'
      ? 'anim-screen-shake-strong'
      : shake === 'normal'
        ? 'anim-screen-shake'
        : ''

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Top HUD Bar */}
      <div className="washi-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-extrabold text-white"
            style={{ backgroundColor: cfg.badgeColor }}
          >
            {cfg.label.split(' ')[0]}
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#1E2438]">
            Ronde #{round.roundNumber}
          </span>
          <span className="hidden sm:inline text-xs font-semibold text-[#4F5873] truncate max-w-[230px]">
            • {activePoolSummary}
          </span>
          {combo >= 2 && (
            <span
              key={combo}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAD57B] text-[#784805] text-xs font-extrabold anim-combo-pop"
            >
              <Flame className="w-3.5 h-3.5 text-[#D93829]" />
              Combo x{combo}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
              timeLeft <= 3
                ? 'bg-[#D93829] text-white animate-pulse'
                : 'bg-[#FAF6EE] border border-[#E5D9C5] text-[#1E2438]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {timeLeft.toFixed(1)} dtk
          </div>
          <button
            type="button"
            onClick={() => {
              clearTimers()
              resolvingRef.current = false
              cancelJapaneseSpeech()
              playClick()
              setPhase('select')
            }}
            className="text-xs font-bold text-[#4F5873] hover:text-[#D93829] underline"
          >
            Keluar
          </button>
        </div>
      </div>

      {/* Battle Visual Stage */}
      <section
        ref={arenaRef}
        className={`relative overflow-hidden rounded-3xl border-2 border-[#DECBB0] bg-gradient-to-b from-[#FCEAE6] via-[#FAF6EE] to-[#EDE2CE] p-4 sm:p-5 ${shakeClass}`}
      >
        <SakuraPetalsLayer />
        <div ref={vignetteRef} className="arena-hit-vignette" aria-hidden="true" />

        {slashTarget && (
          <ScreenFlash
            key={`f-${impactKey}`}
            color={
              slashTarget.isCrit
                ? 'rgba(255, 236, 170, 0.85)'
                : slashTarget.side === 'cat'
                  ? 'rgba(217, 56, 41, 0.35)'
                  : 'rgba(255, 253, 248, 0.7)'
            }
          />
        )}

        <div className="relative z-10 w-full h-2 rounded-full bg-white/70 overflow-hidden mb-4">
          <div
            className={`h-full transition-all duration-300 ${
              timeLeft <= 3 ? 'bg-[#D93829]' : 'bg-[#2E7D5B]'
            }`}
            style={{ width: `${timerPct}%` }}
          />
        </div>

        {/* HP Bars & Fighters */}
        <div className="relative z-10 grid grid-cols-2 gap-3 sm:gap-8 items-end">
          <div className="relative flex flex-col items-center min-w-0">
            <div className="w-full max-w-[210px] space-y-1 mb-1">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-extrabold text-[#1E2438]">
                <span className="flex items-center gap-1 min-w-0">
                  <Shield className="w-3.5 h-3.5 text-[#2E7D5B] shrink-0" />
                  <span className="truncate">Kucing Pendekar</span>
                </span>
                <span className="shrink-0">{catHp}/{cfg.catMaxHp}</span>
              </div>
              <div className="relative h-3 rounded-full bg-white/90 border border-[#D4C3A7] overflow-hidden">
                <div
                  ref={catHpGhostRef}
                  className="hp-ghost-bar absolute inset-y-0 left-0 bg-[#FAD57B]"
                  style={{ width: `${catGhostPct}%` }}
                />
                <div
                  ref={catHpBarRef}
                  className="relative h-full bg-[#2E7D5B] transition-all duration-200"
                  style={{ width: `${catHpPct}%` }}
                />
              </div>
            </div>

            <div className="relative">
              {catState === 'attack' && (
                <>
                  <KucingPendekarSvg
                    afterimage={true}
                    className="absolute inset-0 w-28 h-28 sm:w-36 sm:h-36 anim-afterimage-cat pointer-events-none"
                    style={{ animationDelay: '40ms' }}
                  />
                  <KucingPendekarSvg
                    afterimage={true}
                    className="absolute inset-0 w-28 h-28 sm:w-36 sm:h-36 anim-afterimage-cat pointer-events-none"
                    style={{ animationDelay: '90ms' }}
                  />
                </>
              )}
              <div ref={catWrapRef} className="relative z-10">
                <KucingPendekarSvg
                  state={catState}
                  suppressTransformAnim={useGsapJuice}
                  className="w-28 h-28 sm:w-36 sm:h-36"
                />
              </div>
              {slashTarget?.side === 'cat' && (
                <div
                  key={impactKey}
                  className="absolute -inset-8 sm:-inset-10 z-20 pointer-events-none"
                >
                  <AnimeSlashEffect
                    direction="left"
                    isCrit={slashTarget.isCrit}
                    variant="enemy"
                  />
                </div>
              )}
              {floatingDmg?.target === 'cat' && (
                <div
                  key={floatingDmg.id}
                  className="damage-text absolute -top-2 left-1/2 -translate-x-1/2 z-30 text-xl sm:text-3xl font-black text-[#D93829] anim-float-damage pointer-events-none whitespace-nowrap"
                >
                  {floatingDmg.text}
                </div>
              )}
            </div>
          </div>

          <div className="relative flex flex-col items-center min-w-0">
            <div className="w-full max-w-[210px] space-y-1 mb-1">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-extrabold text-[#1E2438]">
                <span className="truncate">Samurai Besi</span>
                <span className="shrink-0">{samuraiHp}/{cfg.samuraiMaxHp}</span>
              </div>
              <div className="relative h-3 rounded-full bg-white/90 border border-[#D4C3A7] overflow-hidden">
                <div
                  ref={samuraiHpGhostRef}
                  className="hp-ghost-bar absolute inset-y-0 left-0 bg-[#FAD57B]"
                  style={{ width: `${samuraiGhostPct}%` }}
                />
                <div
                  ref={samuraiHpBarRef}
                  className="relative h-full bg-[#D93829] transition-all duration-200"
                  style={{ width: `${samuraiHpPct}%` }}
                />
              </div>
            </div>

            <div className="relative">
              {samuraiState === 'attack' && (
                <>
                  <SamuraiSvg
                    afterimage={true}
                    className="absolute inset-0 w-28 h-28 sm:w-36 sm:h-36 anim-afterimage-samurai pointer-events-none"
                    style={{ animationDelay: '40ms' }}
                  />
                  <SamuraiSvg
                    afterimage={true}
                    className="absolute inset-0 w-28 h-28 sm:w-36 sm:h-36 anim-afterimage-samurai pointer-events-none"
                    style={{ animationDelay: '90ms' }}
                  />
                </>
              )}
              <div ref={samuraiWrapRef} className="relative z-10">
                <SamuraiSvg
                  state={samuraiState}
                  suppressTransformAnim={useGsapJuice}
                  className="w-28 h-28 sm:w-36 sm:h-36"
                />
              </div>
              {slashTarget?.side === 'samurai' && (
                <div
                  key={impactKey}
                  className="absolute -inset-8 sm:-inset-10 z-20 pointer-events-none"
                >
                  <AnimeSlashEffect
                    direction="right"
                    isCrit={slashTarget.isCrit}
                    variant="player"
                  />
                </div>
              )}
              {floatingDmg?.target === 'samurai' && (
                <div
                  key={floatingDmg.id}
                  className={`damage-text absolute -top-2 left-1/2 -translate-x-1/2 z-30 text-xl sm:text-3xl font-black anim-float-damage pointer-events-none whitespace-nowrap ${
                    floatingDmg.isCrit ? 'damage-text-crit' : 'text-[#D93829]'
                  }`}
                >
                  {floatingDmg.text}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Target Prompt & Canvas Controls */}
      <section className="washi-card rounded-3xl p-4 sm:p-5 flex flex-col items-center space-y-3.5 relative">
        <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-[#FAF6EE] border border-[#E5D9C5] rounded-2xl px-4 py-3">
          <div className="space-y-0.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D93829]">
              {round.promptMode === 'audio'
                ? 'Tantangan Pendengaran Shogun'
                : round.promptMode === 'combo-2-audio'
                  ? 'Gabungan Audio 2 Huruf Shogun'
                  : round.promptMode === 'combo-2'
                    ? 'Gabungan 2 Huruf Shogun'
                    : round.promptMode === 'lookalike-trap'
                      ? 'Jebakan Huruf Mirip'
                      : 'Target Serangan'}
            </div>
            <div className="text-base sm:text-xl font-extrabold text-[#1E2438]">
              {round.promptText}
              {(round.promptMode === 'audio' || round.promptMode === 'combo-2-audio') &&
                !ttsStatus.hasJapaneseVoice && (
                  <span className="ml-2 text-xs font-bold text-[#D93829]">
                    (Suara ja-JP tidak terdeteksi — target: "{round.target.romaji}")
                  </span>
                )}
            </div>
            {round.target.meaningHint && round.promptMode === 'combo-2' && (
              <div className="text-xs font-semibold text-[#4F5873]">
                Petunjuk arti kata: "{round.target.meaningHint}"
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playClick()
                speakJapanese(round.target.char, 1.0)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DECBB0] hover:border-[#D93829] text-xs font-bold text-[#1E2438] active:scale-95"
            >
              <Volume2 className="w-4 h-4 text-[#D93829]" />
              Suara
            </button>

            {cfg.allowHint && !round.hintUsed && !resolving && (
              <button
                type="button"
                onClick={() => {
                  playClick()
                  setRound((prev) => ({ ...prev, hintUsed: true }))
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FFF6E5] border border-[#F2CF8A] text-xs font-bold text-[#8F5D0B] active:scale-95"
                title="Tampilkan bayangan huruf (-30% damage ronde ini)"
              >
                <Lightbulb className="w-4 h-4" />
                Hint (-30%)
              </button>
            )}
          </div>
        </div>

        {/* Correction flash when player missed or timed out */}
        {revealCorrection && (
          <div className="w-full rounded-2xl bg-[#FEF2F1] border-2 border-[#D93829] px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-[#D93829]">
                Samurai Menyerang Balik!
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#1E2438]">
                {revealCorrection.reason} — Jawaban benar untuk "{revealCorrection.romaji}"
                {revealCorrection.meaningHint ? ` (${revealCorrection.meaningHint})` : ''}:
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white border border-[#F3B0AA] shrink-0">
              <span
                className={`${fontClass} font-bold text-[#D93829] ${
                  Array.from(revealCorrection.char).length >= 2
                    ? 'text-2xl sm:text-3xl'
                    : 'text-3xl'
                }`}
              >
                {revealCorrection.char}
              </span>
            </div>
          </div>
        )}

        {/* Battle Writing Canvas */}
        <WritingCanvas
          ref={canvasRef}
          targetChar={round.target.char}
          strokesGuide={round.target.strokes}
          expectedStrokeCount={round.target.strokeCount}
          font={preferredFont}
          isDakutenOrHandakuten={isVoicedOrSemiVoicedKana(round.target.char)}
          strictness={cfg.strictness}
          size={Array.from(round.target.char).length >= 2 && difficulty === 'sulit' ? 236 : 215}
          compact={true}
          initialShowGuide={showGhost}
          lockGuideToggle={true}
          hideActionRow={true}
          resetKey={`battle-${round.roundNumber}-${round.target.char}`}
          onStrokesChange={setStrokeCount}
        />

        {/* Battle Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
          <button
            type="button"
            disabled={resolving}
            onClick={() => canvasRef.current?.clear()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] disabled:opacity-40 text-xs sm:text-sm font-bold text-[#1E2438] active:scale-95 transition"
          >
            <Eraser className="w-4 h-4 text-[#D93829]" />
            Hapus
          </button>
          <button
            type="button"
            disabled={resolving || strokeCount === 0}
            onClick={() => canvasRef.current?.undo()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] disabled:opacity-40 text-xs sm:text-sm font-bold text-[#4F5873] active:scale-95 transition"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
          <button
            type="button"
            data-magnetic
            disabled={resolving}
            onClick={handleAttack}
            className="magnetic-btn inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#D93829] hover:bg-[#B52B1E] disabled:opacity-50 text-white text-sm sm:text-base font-extrabold shadow-md transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#FAD57B]" />
            Serang! <span className="hidden sm:inline text-xs opacity-85">(Enter)</span>
          </button>
        </div>
      </section>
    </div>
  )
}
