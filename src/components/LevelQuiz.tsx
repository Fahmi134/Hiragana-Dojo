import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Eraser,
  PenTool,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react'
import {
  KANA_BY_CHAR,
  LEVELS,
  getLevelById,
  isRomajiMatchForKanaWord,
  isVoicedOrSemiVoicedKana,
} from '../data/hiraganaData'
import type {
  QuizAnswerEntry,
  QuizQuestion,
  UserProgress,
} from '../types/hiragana'
import { generateLevelQuiz } from '../utils/quizGenerator'
import {
  playClick,
  playCorrect,
  playDefeat,
  playLevelUp,
  playTick,
  playWrong,
} from '../utils/soundEffects'
import {
  cancelJapaneseSpeech,
  getTtsSupportStatus,
  speakJapanese,
  subscribeVoicesChanged,
} from '../utils/speech'
import { HankoStamp } from './JapaneseArt'
import { WritingCanvas, type WritingCanvasHandle } from './WritingCanvas'

interface LevelQuizProps {
  progress: UserProgress
  initialLevelId: number
  onSelectLevel: (levelId: number) => void
  onQuizCompleted: (params: {
    levelId: number
    score: number
    total: number
    passed: boolean
    missedKanaIds: string[]
  }) => void
  onGoToLevel: (levelId: number) => void
}

type QuizPhase = 'intro' | 'active' | 'review'

const QUESTION_TYPE_LABELS: Record<QuizQuestion['type'], string> = {
  'combo-romaji': 'Kombinasi Kata (2–4 Huruf)',
  'audio-only': 'Pendengaran Murni (Audio-Only)',
  lookalike: 'Jebakan Huruf Mirip',
  'type-romaji': 'Ketik Romaji',
  'mini-write': 'Menulis Cepat (Mini Kanvas)',
}

export const LevelQuiz: React.FC<LevelQuizProps> = ({
  progress,
  initialLevelId,
  onSelectLevel,
  onQuizCompleted,
  onGoToLevel,
}) => {
  const { freeMode, preferredFont } = progress.settings
  const fontClass = preferredFont === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  const openLevels = useMemo(
    () => LEVELS.filter((l) => freeMode || l.id <= progress.unlockedLevel),
    [freeMode, progress.unlockedLevel]
  )

  const levelId = initialLevelId
  const currentLevel = getLevelById(levelId)
  const levelRecord = progress.quizScores[levelId]

  const [phase, setPhase] = useState<QuizPhase>('intro')
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<QuizAnswerEntry[]>([])
  const [timeLeft, setTimeLeft] = useState(12)
  const [typedInput, setTypedInput] = useState('')
  const [activeFeedback, setActiveFeedback] = useState<QuizAnswerEntry | null>(null)
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('wrong')
  const [canvasStrokeCount, setCanvasStrokeCount] = useState(0)

  const canvasRef = useRef<WritingCanvasHandle | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [ttsStatus, setTtsStatus] = useState(() => getTtsSupportStatus())

  useEffect(() => {
    const unsub = subscribeVoicesChanged(() => setTtsStatus(getTtsSupportStatus()))
    return () => {
      unsub()
      cancelJapaneseSpeech()
    }
  }, [])

  const currentQuestion = questions[currentIdx]

  const startQuiz = useCallback(() => {
    playClick()
    const generated = generateLevelQuiz(levelId)
    setQuestions(generated)
    setCurrentIdx(0)
    setAnswers([])
    setActiveFeedback(null)
    setTypedInput('')
    setCanvasStrokeCount(0)
    setTimeLeft(generated[0]?.timeLimitSeconds ?? 13)
    setPhase('active')
  }, [levelId])

  // Auto-play audio for audio-only questions
  useEffect(() => {
    if (phase !== 'active' || !currentQuestion || activeFeedback) return
    if (currentQuestion.type === 'audio-only' && currentQuestion.audioText) {
      const t = window.setTimeout(() => {
        speakJapanese(currentQuestion.audioText!, 1.0)
      }, 220)
      return () => window.clearTimeout(t)
    }
    if (currentQuestion.type === 'type-romaji') {
      inputRef.current?.focus()
    }
  }, [phase, currentIdx, currentQuestion, activeFeedback])

  const finalizeQuestion = useCallback(
    (entry: QuizAnswerEntry) => {
      setActiveFeedback(entry)
      setAnswers((prev) => [...prev, entry])
      if (entry.isCorrect) {
        playCorrect()
      } else {
        playWrong()
      }
    },
    []
  )

  const handleTimeout = useCallback(() => {
    if (!currentQuestion || activeFeedback) return
    finalizeQuestion({
      question: currentQuestion,
      userAnswer: '(Waktu habis)',
      isCorrect: false,
      timedOut: true,
    })
  }, [currentQuestion, activeFeedback, finalizeQuestion])

  // Per-question countdown timer
  useEffect(() => {
    if (phase !== 'active' || !currentQuestion || activeFeedback) return
    const timer = window.setTimeout(() => {
      const next = timeLeft - 1
      if (next <= 0) {
        setTimeLeft(0)
        handleTimeout()
        return
      }
      if (next <= 3) {
        playTick()
      }
      setTimeLeft(next)
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [phase, currentQuestion, activeFeedback, timeLeft, handleTimeout])

  const handleNextQuestion = useCallback(() => {
    playClick()
    if (currentIdx + 1 >= questions.length) {
      const finalAnswers = answers
      const correctCount = finalAnswers.filter((a) => a.isCorrect).length
      const passed = correctCount >= 24 // 80% of 30
      const missedIds = finalAnswers
        .filter((a) => !a.isCorrect)
        .flatMap((a) => a.question.relatedKanaIds)

      if (passed) {
        playLevelUp()
      } else {
        playDefeat()
      }

      onQuizCompleted({
        levelId,
        score: correctCount,
        total: questions.length,
        passed,
        missedKanaIds: missedIds,
      })

      const wrongTotal = finalAnswers.filter((a) => !a.isCorrect).length
      setReviewFilter(wrongTotal > 0 ? 'wrong' : 'all')
      setPhase('review')
      return
    }

    const nextIdx = currentIdx + 1
    setCurrentIdx(nextIdx)
    setActiveFeedback(null)
    setTypedInput('')
    setCanvasStrokeCount(0)
    setTimeLeft(questions[nextIdx]?.timeLimitSeconds ?? 13)
  }, [currentIdx, questions, answers, levelId, onQuizCompleted])

  const handleOptionSelect = (optionId: string) => {
    if (!currentQuestion || activeFeedback) return
    const isCorrect = optionId === currentQuestion.correctAnswer
    finalizeQuestion({
      question: currentQuestion,
      userAnswer: optionId,
      isCorrect,
      timedOut: false,
    })
  }

  const handleSubmitTypedRomaji = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!currentQuestion || activeFeedback) return
    const cleaned = typedInput.trim().toLowerCase().replace(/\s+/g, '')
    if (!cleaned) return
    const isCorrect = isRomajiMatchForKanaWord(currentQuestion.targetKana, cleaned)
    finalizeQuestion({
      question: currentQuestion,
      userAnswer: cleaned,
      isCorrect,
      timedOut: false,
    })
  }

  const handleSubmitMiniWrite = useCallback(() => {
    if (!currentQuestion || activeFeedback || !canvasRef.current) return
    const result = canvasRef.current.evaluate()
    finalizeQuestion({
      question: currentQuestion,
      userAnswer: `Tulisan kanvas (${result.score}%)`,
      isCorrect: result.passed,
      writingScore: result.score,
      timedOut: false,
    })
  }, [currentQuestion, activeFeedback, finalizeQuestion])

  // Keyboard Enter shortcut for advancing or submitting mini-write
  useEffect(() => {
    if (phase !== 'active') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return
      const targetEl = e.target as HTMLElement | null
      if (
        targetEl &&
        targetEl.closest('button, a, input, select, textarea, [role="button"]')
      ) {
        return
      }
      if (activeFeedback) {
        e.preventDefault()
        handleNextQuestion()
        return
      }
      if (currentQuestion?.type === 'mini-write') {
        e.preventDefault()
        handleSubmitMiniWrite()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, activeFeedback, currentQuestion, handleNextQuestion, handleSubmitMiniWrite])

  // INTRO SCREEN
  if (phase === 'intro') {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <section className="washi-card rounded-3xl p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FDECEF] text-[#B52B1E] text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5" />
                Ujian Kenaikan Level
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E2438]">
                Ulangan {currentLevel.numberLabel}: {currentLevel.title}
              </h2>
              <p className="text-sm text-[#4F5873]">
                30 soal acak bertingkat susah menggabungkan materi {currentLevel.numberLabel} dan seluruh level sebelumnya.
              </p>
            </div>

            {levelRecord?.passed && (
              <HankoStamp label="合格" sublabel={`TERBAIK ${levelRecord.bestPercent}%`} />
            )}
          </div>

          {/* Level selector */}
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <label htmlFor="quiz-level-select" className="text-sm font-bold text-[#1E2438]">
              Pilih Level Ulangan:
            </label>
            <select
              id="quiz-level-select"
              value={levelId}
              onChange={(e) => {
                playClick()
                const next = Number(e.target.value)
                onSelectLevel(next)
              }}
              className="rounded-xl border border-[#DECBB0] bg-white px-3.5 py-2.5 text-sm font-bold text-[#1E2438]"
            >
              {openLevels.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.numberLabel}: {lvl.title}
                </option>
              ))}
            </select>
          </div>

          {/* Exam Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3.5 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Jumlah Soal</div>
              <div className="text-xl font-extrabold text-[#1E2438] mt-1">30 Soal</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3.5 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Syarat Lulus</div>
              <div className="text-xl font-extrabold text-[#2E7D5B] mt-1">80% (24/30)</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3.5 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Timer / Soal</div>
              <div className="text-xl font-extrabold text-[#D93829] mt-1">12–18 dtk</div>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-3.5 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Rekor Terbaik</div>
              <div className="text-xl font-extrabold text-[#1E2438] mt-1">
                {levelRecord ? `${levelRecord.bestScore}/30` : 'Belum ada'}
              </div>
            </div>
          </div>

          {/* Format List */}
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#4F5873]">
              Variasi Tipe Soal di Dalam Ujian
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-[#1E2438]">
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D93829]" />
                Kombinasi 2–4 huruf Hiragana kumulatif
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#2B5B84]" />
                Audio-only (tebak suara tanpa melihat teks)
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D98E26]" />
                Jebakan huruf mirip (あ/お, め/ぬ, る/ろ, dll.)
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#2E7D5B]" />
                Ketik romaji kata & 6 soal menulis mini kanvas
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                playClick()
                onGoToLevel(levelId)
              }}
              className="px-4 py-3 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] text-sm font-bold text-[#1E2438] active:scale-95 transition"
            >
              Kembali Pelajari Huruf
            </button>
            <button
              type="button"
              data-magnetic
              onClick={startQuiz}
              className="magnetic-btn inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm sm:text-base font-extrabold shadow-md transition-colors"
            >
              Mulai Ulangan 30 Soal
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>
    )
  }

  // REVIEW SCREEN
  if (phase === 'review') {
    const correctCount = answers.filter((a) => a.isCorrect).length
    const wrongCount = answers.length - correctCount
    const percent = Math.round((correctCount / Math.max(1, answers.length)) * 100)
    const passed = correctCount >= 24
    const nextLevelExists = levelId < 12

    const displayedAnswers =
      reviewFilter === 'wrong'
        ? answers.filter((a) => !a.isCorrect)
        : answers

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Summary Card */}
        <section
          className={`rounded-3xl border-2 p-5 sm:p-7 space-y-5 shadow-sm ${
            passed
              ? 'bg-gradient-to-br from-[#F3FBF6] to-[#FFFDF8] border-[#78C29E]'
              : 'bg-gradient-to-br from-[#FEF4F3] to-[#FFFDF8] border-[#F0A39C]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {passed ? (
                  <Award className="w-6 h-6 text-[#2E7D5B]" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-[#D93829]" />
                )}
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    passed ? 'text-[#2E7D5B]' : 'text-[#D93829]'
                  }`}
                >
                  {passed ? 'SELAMAT! LULUS ULANGAN' : 'BELUM MENCAPAI BATAS LULUS (80%)'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E2438]">
                Skor Anda: {correctCount} / {answers.length} ({percent}%)
              </h2>
              <p className="text-sm text-[#4F5873]">
                {passed
                  ? nextLevelExists
                    ? `Hebat! Level ${levelId + 1} kini telah terbuka dan siap dipelajari.`
                    : 'Luar biasa! Anda telah menaklukkan seluruh level tertinggi Hiragana Dojo!'
                  : `Dibutuhkan minimal 24 jawaban benar (80%) untuk membuka level berikutnya. Tinjau ${wrongCount} soal yang salah di bawah lalu coba lagi!`}
              </p>
            </div>

            {passed && <HankoStamp label="合格" sublabel={`${percent}%`} variant="master" />}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={startQuiz}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm font-bold active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Coba Ulang (Soal Acak Baru)
            </button>
            {passed && nextLevelExists && (
              <button
                type="button"
                onClick={() => {
                  playClick()
                  onGoToLevel(levelId + 1)
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E7D5B] hover:bg-[#246549] text-white text-sm font-bold active:scale-95 transition"
              >
                Lanjut ke Level {levelId + 1}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playClick()
                onGoToLevel(levelId)
              }}
              className="px-4 py-2.5 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] text-sm font-bold text-[#1E2438] active:scale-95 transition"
            >
              Kembali ke Materi
            </button>
          </div>
        </section>

        {/* Detailed Answer Review */}
        <section className="washi-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5D9C5]">
            <h3 className="text-lg font-extrabold text-[#1E2438]">
              Pembahasan Lengkap Ulangan
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playClick()
                  setReviewFilter('wrong')
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  reviewFilter === 'wrong'
                    ? 'bg-[#D93829] border-[#D93829] text-white'
                    : 'bg-white border-[#E5D9C5] text-[#4F5873]'
                }`}
              >
                Jawaban Salah ({wrongCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  playClick()
                  setReviewFilter('all')
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  reviewFilter === 'all'
                    ? 'bg-[#1E2438] border-[#1E2438] text-white'
                    : 'bg-white border-[#E5D9C5] text-[#4F5873]'
                }`}
              >
                Semua Soal ({answers.length})
              </button>
            </div>
          </div>

          {displayedAnswers.length === 0 ? (
            <div className="py-8 text-center text-sm font-bold text-[#2E7D5B]">
              Sempurna! Tidak ada satu pun jawaban yang salah!
            </div>
          ) : (
            <div className="space-y-3">
              {displayedAnswers.map((entry) => (
                <div
                  key={entry.question.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    entry.isCorrect
                      ? 'bg-[#F6FBF8] border-[#B4DFC9]'
                      : 'bg-[#FEF4F3] border-[#F3B0AA]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {entry.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-[#2E7D5B] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#D93829] shrink-0" />
                      )}
                      <span className="text-xs font-extrabold text-[#1E2438]">
                        Soal #{entry.question.index} • {QUESTION_TYPE_LABELS[entry.question.type]}
                      </span>
                    </div>
                    {entry.question.audioText && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick()
                          speakJapanese(entry.question.audioText!, 1.0)
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DECBB0] text-xs font-bold text-[#D93829]"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Dengar
                      </button>
                    )}
                  </div>

                  <div className="text-sm font-bold text-[#1E2438]">
                    {entry.question.promptTitle}{' '}
                    {entry.question.type !== 'lookalike' &&
                      entry.question.type !== 'mini-write' && (
                        <span className={`${fontClass} text-lg ml-1 text-[#D93829]`}>
                          {entry.question.targetKana}
                        </span>
                      )}
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    <span
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        entry.isCorrect
                          ? 'bg-[#2E7D5B]/15 text-[#1D543C]'
                          : 'bg-[#D93829]/15 text-[#8E241C]'
                      }`}
                    >
                      Jawaban Anda: <strong>{entry.userAnswer}</strong>
                    </span>
                    {!entry.isCorrect && (
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-[#B4DFC9] font-semibold text-[#1D543C]">
                        Jawaban Benar:{' '}
                        <strong className={fontClass}>{entry.question.correctAnswer}</strong>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#4F5873] leading-relaxed">
                    {entry.question.explanation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    )
  }

  // ACTIVE QUESTION SCREEN
  if (!currentQuestion) return null
  const correctSoFar = answers.filter((a) => a.isCorrect).length
  const timerPercent = Math.max(
    0,
    Math.min(100, (timeLeft / currentQuestion.timeLimitSeconds) * 100)
  )
  const targetKanaItem = KANA_BY_CHAR[currentQuestion.targetKana]

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Exam Top Bar */}
      <div className="washi-card rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#1E2438] text-white">
              Soal {currentIdx + 1} / {questions.length}
            </span>
            <span className="text-[#4F5873]">
              Benar: <strong className="text-[#2E7D5B]">{correctSoFar}</strong>
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-extrabold ${
              timeLeft <= 4
                ? 'bg-[#D93829] text-white animate-pulse'
                : 'bg-[#FAF6EE] border border-[#E5D9C5] text-[#1E2438]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{timeLeft} dtk</span>
          </div>
        </div>

        {/* Question & Timer Progress Bars */}
        <div className="grid grid-cols-2 gap-2">
          <div className="h-2 rounded-full bg-[#EFE5D5] overflow-hidden">
            <div
              className="h-full bg-[#2E7D5B] transition-all duration-300"
              style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
            />
          </div>
          <div className="h-2 rounded-full bg-[#EFE5D5] overflow-hidden">
            <div
              className={`h-full transition-all duration-700 ${
                timeLeft <= 4 ? 'bg-[#D93829]' : 'bg-[#D98E26]'
              }`}
              style={{ width: `${timerPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Question Card */}
      <section className="washi-card rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full bg-[#FDECEF] text-[#B52B1E] text-xs font-extrabold">
            {QUESTION_TYPE_LABELS[currentQuestion.type]}
          </span>
          <span className="text-xs font-semibold text-[#4F5873]">
            {currentLevel.numberLabel}
          </span>
        </div>

        <div className="text-center space-y-2">
          <h3 className="text-lg sm:text-xl font-extrabold text-[#1E2438]">
            {currentQuestion.promptTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[#4F5873]">
            {currentQuestion.promptSubtitle}
          </p>
        </div>

        {/* Target Display Area */}
        {currentQuestion.type === 'combo-romaji' ||
        currentQuestion.type === 'type-romaji' ? (
          <div className="py-4 flex flex-col items-center gap-2">
            <div className="px-4 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-[#FAF6EE] border-2 border-[#E5D9C5] max-w-full overflow-hidden">
              <span
                className={`${fontClass} text-3xl sm:text-5xl font-bold text-[#1E2438] tracking-wide sm:tracking-wider break-keep`}
              >
                {currentQuestion.targetKana}
              </span>
            </div>
          </div>
        ) : null}

        {currentQuestion.type === 'audio-only' && (
          <div className="py-3 flex flex-col items-center gap-3">
            {(!ttsStatus.supported || !ttsStatus.hasJapaneseVoice) && (
              <div className="text-xs text-[#8F5D0B] bg-[#FFF6E5] border border-[#F2CF8A] rounded-xl px-3 py-2 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Voice ja-JP tidak terdeteksi penuh di perangkat ini; jika audio tidak berbunyi, gunakan tombol Ulang Suara atau periksa pengaturan TTS browser.
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  playClick()
                  speakJapanese(currentQuestion.audioText ?? currentQuestion.targetKana, 1.0)
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm font-bold shadow-sm active:scale-95 transition"
              >
                <Volume2 className="w-5 h-5" />
                Putar Audio (1.0x)
              </button>
              <button
                type="button"
                onClick={() => {
                  playClick()
                  speakJapanese(currentQuestion.audioText ?? currentQuestion.targetKana, 0.7)
                }}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#FAF6EE] border border-[#DECBB0] hover:bg-[#F2EADB] text-[#1E2438] text-sm font-bold active:scale-95 transition"
              >
                <Volume2 className="w-4 h-4 text-[#2E7D5B]" />
                Pelan (0.7x)
              </button>
            </div>
          </div>
        )}

        {/* Multiple-choice Options (combo-romaji, audio-only, lookalike) */}
        {currentQuestion.options && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt) => {
              const revealed = activeFeedback !== null
              const isSelected = activeFeedback?.userAnswer === opt.id
              const isCorrectOpt = opt.id === currentQuestion.correctAnswer
              const isKanaOpt = currentQuestion.type !== 'combo-romaji'

              let cls =
                'bg-white border-[#E5D9C5] hover:border-[#D93829] text-[#1E2438]'
              if (revealed && isCorrectOpt) {
                cls = 'bg-[#EEF8F2] border-[#2E7D5B] text-[#1D543C] ring-2 ring-[#2E7D5B]/25'
              } else if (revealed && isSelected && !isCorrectOpt) {
                cls = 'bg-[#FEF2F1] border-[#D93829] text-[#8E241C]'
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleOptionSelect(opt.id)}
                  className={`py-4 px-4 rounded-2xl border-2 text-center transition active:scale-95 ${cls}`}
                >
                  <span
                    className={
                      isKanaOpt
                        ? `${fontClass} text-3xl sm:text-4xl font-bold`
                        : 'text-xl font-extrabold'
                    }
                  >
                    {opt.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {/* Type Romaji Input */}
        {currentQuestion.type === 'type-romaji' && (
          <form onSubmit={handleSubmitTypedRomaji} className="max-w-md mx-auto space-y-3">
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={typedInput}
                disabled={activeFeedback !== null}
                onChange={(e) => setTypedInput(e.target.value)}
                aria-label="Ketik pelafalan romaji"
                placeholder="Ketik romaji (contoh: sakana)"
                autoComplete="off"
                autoCapitalize="none"
                className="flex-1 rounded-xl border-2 border-[#DECBB0] bg-white px-4 py-3 text-base font-bold text-[#1E2438] focus:border-[#D93829] focus:outline-none"
              />
              <button
                type="submit"
                disabled={activeFeedback !== null || !typedInput.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] disabled:opacity-40 text-white text-sm font-bold active:scale-95 transition"
              >
                <Send className="w-4 h-4" />
                Kirim
              </button>
            </div>
          </form>
        )}

        {/* Mini Canvas Rapid Writing */}
        {currentQuestion.type === 'mini-write' && (
          <div className="flex flex-col items-center space-y-3">
            <WritingCanvas
              ref={canvasRef}
              targetChar={currentQuestion.targetKana}
              strokesGuide={targetKanaItem?.strokes ?? []}
              expectedStrokeCount={targetKanaItem?.strokeCount ?? 2}
              font={preferredFont}
              isDakutenOrHandakuten={isVoicedOrSemiVoicedKana(currentQuestion.targetKana)}
              strictness="standar"
              size={212}
              compact={true}
              initialShowGuide={false}
              lockGuideToggle={true}
              hideActionRow={true}
              resetKey={currentQuestion.id}
              onStrokesChange={setCanvasStrokeCount}
            />
            {!activeFeedback && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => canvasRef.current?.clear()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] text-xs sm:text-sm font-bold text-[#1E2438]"
                >
                  <Eraser className="w-4 h-4 text-[#D93829]" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => canvasRef.current?.undo()}
                  disabled={canvasStrokeCount === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DECBB0] bg-white hover:bg-[#FAF6EE] disabled:opacity-40 text-xs sm:text-sm font-bold text-[#4F5873]"
                >
                  <RotateCcw className="w-4 h-4" />
                  Undo
                </button>
                <button
                  type="button"
                  data-magnetic
                  onClick={handleSubmitMiniWrite}
                  className="magnetic-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
                >
                  <PenTool className="w-4 h-4" />
                  Kirim Tulisan
                </button>
              </div>
            )}
          </div>
        )}

        {/* Per-question immediate feedback & Next button */}
        {activeFeedback && (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              activeFeedback.isCorrect
                ? 'bg-[#EEF8F2] border-[#9AD2B7] text-[#1D543C]'
                : 'bg-[#FEF2F1] border-[#F4B4AE] text-[#8E241C]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                {activeFeedback.isCorrect ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
                {activeFeedback.isCorrect
                  ? 'Jawaban Tepat!'
                  : activeFeedback.timedOut
                    ? 'Waktu Habis!'
                    : 'Jawaban Kurang Tepat'}
              </div>
              {currentQuestion.type === 'mini-write' && (
                <span className={`${fontClass} text-2xl font-bold px-2.5 py-0.5 rounded-lg bg-white/80`}>
                  {currentQuestion.targetKana}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">
              {currentQuestion.explanation}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNextQuestion}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E2438] hover:bg-[#2B3452] text-white text-sm font-bold active:scale-95 transition"
              >
                {currentIdx + 1 >= questions.length
                  ? 'Lihat Hasil Ulangan'
                  : 'Soal Berikutnya'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
