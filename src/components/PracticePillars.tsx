import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Ear,
  Mic,
  MicOff,
  PenTool,
  RefreshCw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react'
import {
  LEVELS,
  getKanaForLevel,
  getLevelById,
  getNormalizedRomaji,
  isVoicedOrSemiVoicedKana,
} from '../data/hiraganaData'
import type { KanaItem, PracticePillar, RasterMatchResult, UserProgress } from '../types/hiragana'
import { getPronunciationKey } from '../utils/quizGenerator'
import { playClick, playCorrect, playWrong } from '../utils/soundEffects'
import {
  evaluateSpokenMatch,
  getTtsSupportStatus,
  isSpeechRecognitionSupported,
  speakJapanese,
  startJapaneseSpeechRecognition,
  subscribeVoicesChanged,
  type SpeechRecognitionMatch,
} from '../utils/speech'
import { WritingCanvas } from './WritingCanvas'

interface PracticePillarsProps {
  progress: UserProgress
  selectedLevelId: number
  selectedKanaId?: string
  onSelectLevel: (levelId: number) => void
  onSelectKana: (kanaId: string) => void
  onRecordWriting: (kanaId: string, score: number, passed: boolean) => void
  onRecordSpeaking: (kanaId: string) => void
  onRecordListening: (kanaId: string) => void
}

interface ListeningQuizState {
  target: KanaItem
  mode: 'kana-from-audio' | 'romaji-from-audio'
  options: KanaItem[]
  selectedId: string | null
  isCorrect: boolean | null
}

function buildListeningDrill(levelKana: KanaItem[], prevId?: string): ListeningQuizState {
  const candidates =
    levelKana.length > 1 && prevId
      ? levelKana.filter((k) => k.id !== prevId)
      : levelKana
  const target = candidates[Math.floor(Math.random() * candidates.length)]
  const targetPron = getPronunciationKey(target.char)
  const others = [
    ...levelKana.filter(
      (k) => k.id !== target.id && getPronunciationKey(k.char) !== targetPron
    ),
  ].sort(() => Math.random() - 0.5)
  const options = [target, ...others.slice(0, 3)].sort(() => Math.random() - 0.5)
  const mode = Math.random() < 0.55 ? 'kana-from-audio' : 'romaji-from-audio'
  return { target, mode, options, selectedId: null, isCorrect: null }
}

export const PracticePillars: React.FC<PracticePillarsProps> = ({
  progress,
  selectedLevelId,
  selectedKanaId,
  onSelectLevel,
  onSelectKana,
  onRecordWriting,
  onRecordSpeaking,
  onRecordListening,
}) => {
  const [activePillar, setActivePillar] = useState<PracticePillar>('menulis')
  const { freeMode, preferredFont } = progress.settings
  const fontClass = preferredFont === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  const openLevels = useMemo(
    () => LEVELS.filter((l) => freeMode || l.id <= progress.unlockedLevel),
    [freeMode, progress.unlockedLevel]
  )

  const currentLevel = getLevelById(selectedLevelId)
  const levelKana = useMemo(() => getKanaForLevel(currentLevel.id), [currentLevel.id])

  const activeKana = useMemo(() => {
    return (
      levelKana.find((k) => k.id === selectedKanaId) ??
      levelKana[0]
    )
  }, [levelKana, selectedKanaId])

  // TTS status tracking
  const [ttsStatus, setTtsStatus] = useState(() => getTtsSupportStatus())
  useEffect(() => {
    return subscribeVoicesChanged(() => setTtsStatus(getTtsSupportStatus()))
  }, [])

  // Speaking state
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), [])
  const [isRecording, setIsRecording] = useState(false)
  const [interimText, setInterimText] = useState('')
  const [speechMatch, setSpeechMatch] = useState<SpeechRecognitionMatch | null>(null)
  const [speechError, setSpeechError] = useState<string | null>(null)
  const stopRecognitionRef = useRef<(() => void) | null>(null)
  const speechSessionRef = useRef(0)

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      speechSessionRef.current += 1
      stopRecognitionRef.current?.()
      stopRecognitionRef.current = null
    }
  }, [])

  const resetSpeakingState = () => {
    speechSessionRef.current += 1
    stopRecognitionRef.current?.()
    stopRecognitionRef.current = null
    setIsRecording(false)
    setInterimText('')
    setSpeechMatch(null)
    setSpeechError(null)
  }

  // Listening drill state keyed by level id
  const [drillState, setDrillState] = useState<{
    levelId: number
    quiz: ListeningQuizState
    correct: number
    total: number
  }>(() => ({
    levelId: currentLevel.id,
    quiz: buildListeningDrill(levelKana),
    correct: 0,
    total: 0,
  }))

  const drill =
    drillState.levelId === currentLevel.id
      ? drillState.quiz
      : buildListeningDrill(levelKana)
  const drillScore =
    drillState.levelId === currentLevel.id
      ? { correct: drillState.correct, total: drillState.total }
      : { correct: 0, total: 0 }

  const handleWritingResult = (result: RasterMatchResult) => {
    if (result.passed) {
      playCorrect()
    } else {
      playWrong()
    }
    onRecordWriting(activeKana.id, result.score, result.passed)
  }

  const handleStartMic = () => {
    playClick()
    if (isRecording) {
      speechSessionRef.current += 1
      stopRecognitionRef.current?.()
      stopRecognitionRef.current = null
      setIsRecording(false)
      return
    }
    const sessionId = speechSessionRef.current + 1
    speechSessionRef.current = sessionId
    const targetSnapshot = activeKana

    setSpeechError(null)
    setSpeechMatch(null)
    setInterimText('')
    setIsRecording(true)

    stopRecognitionRef.current = startJapaneseSpeechRecognition({
      onInterim: (text) => {
        if (speechSessionRef.current !== sessionId) return
        setInterimText(text)
      },
      onResult: (alts) => {
        if (speechSessionRef.current !== sessionId) return
        setIsRecording(false)
        const res = evaluateSpokenMatch(alts, targetSnapshot)
        setSpeechMatch(res)
        if (res.matched) {
          playCorrect()
          onRecordSpeaking(targetSnapshot.id)
        } else {
          playWrong()
        }
      },
      onError: (msg) => {
        if (speechSessionRef.current !== sessionId) return
        setIsRecording(false)
        setSpeechError(msg)
      },
      onEnd: () => {
        if (speechSessionRef.current !== sessionId) return
        setIsRecording(false)
      },
    })
  }

  const handleSelectDrillOption = (opt: KanaItem) => {
    if (drill.selectedId) return
    const ok = opt.id === drill.target.id
    if (ok) {
      playCorrect()
      onRecordListening(drill.target.id)
    } else {
      playWrong()
    }
    setDrillState({
      levelId: currentLevel.id,
      quiz: { ...drill, selectedId: opt.id, isCorrect: ok },
      correct: drillScore.correct + (ok ? 1 : 0),
      total: drillScore.total + 1,
    })
  }

  const handleNextDrill = () => {
    playClick()
    const next = buildListeningDrill(levelKana, drill.target.id)
    setDrillState({
      levelId: currentLevel.id,
      quiz: next,
      correct: drillScore.correct,
      total: drillScore.total,
    })
    speakJapanese(next.target.char, 1.0)
  }

  return (
    <div className="space-y-5">
      {/* Top Level & Character Selector Card */}
      <section className="washi-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E2438]">
              Tiga Pilar Latihan Interaktif
            </h2>
            <p className="text-xs sm:text-sm text-[#4F5873]">
              Pilih level dan huruf yang ingin dilatih melalui Menulis, Pengucapan, dan Pendengaran.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="practice-level-select" className="text-xs font-bold text-[#4F5873]">
              Level:
            </label>
            <select
              id="practice-level-select"
              value={currentLevel.id}
              onChange={(e) => {
                playClick()
                const nextLvlId = Number(e.target.value)
                const nextLevelKana = getKanaForLevel(nextLvlId)
                onSelectLevel(nextLvlId)
                if (nextLevelKana[0]) onSelectKana(nextLevelKana[0].id)
                resetSpeakingState()
                setDrillState({
                  levelId: nextLvlId,
                  quiz: buildListeningDrill(nextLevelKana),
                  correct: 0,
                  total: 0,
                })
              }}
              className="rounded-xl border border-[#DECBB0] bg-white px-3 py-2 text-sm font-bold text-[#1E2438] focus:outline-none focus:ring-2 focus:ring-[#D93829]/30"
            >
              {openLevels.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.numberLabel}: {lvl.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Character Selector Strip */}
        <div className="flex flex-wrap gap-2">
          {levelKana.map((k) => {
            const isSelected = k.id === activeKana.id
            const isMastered = progress.masteredKana.includes(k.id)
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  playClick()
                  resetSpeakingState()
                  onSelectKana(k.id)
                }}
                className={`relative min-w-[54px] px-3 py-2 rounded-xl border text-center transition active:scale-95 ${
                  isSelected
                    ? 'bg-[#D93829] border-[#D93829] text-white shadow-sm'
                    : 'bg-white border-[#E5D9C5] text-[#1E2438] hover:border-[#D93829]/50'
                }`}
              >
                <div className={`${fontClass} text-lg font-bold leading-none`}>{k.char}</div>
                <div
                  className={`text-[10px] font-bold mt-1 ${
                    isSelected ? 'text-white/90' : 'text-[#4F5873]'
                  }`}
                >
                  {getNormalizedRomaji(k)}
                </div>
                {isMastered && (
                  <span
                    className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border border-white ${
                      isSelected ? 'bg-[#FAD57B]' : 'bg-[#2E7D5B]'
                    }`}
                    title="Sudah dikuasai"
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* 3 Pillar Tabs */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1" role="tablist" aria-label="Pilar latihan">
          {[
            { id: 'menulis' as const, label: 'Menulis', icon: PenTool },
            { id: 'pengucapan' as const, label: 'Pengucapan', icon: Mic },
            { id: 'pendengaran' as const, label: 'Pendengaran', icon: Ear },
          ].map((tab) => {
            const Icon = tab.icon
            const active = activePillar === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playClick()
                  resetSpeakingState()
                  setActivePillar(tab.id)
                }}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-2.5 px-1.5 sm:px-3 rounded-2xl border text-[11px] sm:text-sm font-bold transition active:scale-95 min-w-0 ${
                  active
                    ? 'bg-[#1E2438] border-[#1E2438] text-white shadow-sm'
                    : 'bg-[#FAF6EE] border-[#E5D9C5] text-[#4F5873] hover:text-[#1E2438]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* PILLAR 1: MENULIS */}
      {activePillar === 'menulis' && (
        <section className="washi-card rounded-3xl p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Info Column */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-[#FAF6EE] border-2 border-[#E5D9C5] flex items-center justify-center shrink-0">
                  <span
                    className={`${fontClass} font-semibold text-[#1E2438] ${
                      Array.from(activeKana.char).length >= 2 ? 'text-3xl' : 'text-5xl'
                    }`}
                  >
                    {activeKana.char}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#D93829]">
                    Target Menulis
                  </div>
                  <div className="text-3xl font-extrabold text-[#1E2438]">
                    {activeKana.romaji}
                  </div>
                  <div className="text-xs font-semibold text-[#4F5873] mt-0.5">
                    {activeKana.strokeCount} goresan • {activeKana.rowName}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 space-y-2">
                <div className="text-xs font-extrabold text-[#1E2438]">
                  Cara Baca & Bentuk Huruf
                </div>
                <p className="text-sm text-[#4F5873] leading-relaxed">
                  {activeKana.pronunciationTip}
                </p>
                {activeKana.lookalikeNote && (
                  <p className="text-xs font-semibold text-[#B52B1E] bg-[#FDECEF] rounded-xl px-3 py-2">
                    Tips Anti-Tertukar: {activeKana.lookalikeNote}
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-[#E5D9C5] p-4 space-y-2">
                <div className="text-xs font-extrabold text-[#4F5873]">
                  Contoh Kata
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className={`${fontClass} text-lg font-bold text-[#1E2438]`}>
                      {activeKana.exampleWord.kana}
                    </span>{' '}
                    <span className="text-sm font-bold text-[#D93829]">
                      ({activeKana.exampleWord.romaji})
                    </span>
                    <div className="text-xs text-[#4F5873]">
                      Arti: {activeKana.exampleWord.meaning}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playClick()
                      speakJapanese(activeKana.exampleWord.kana, 1.0)
                    }}
                    className="p-2.5 rounded-xl bg-[#FAF6EE] border border-[#E5D9C5] text-[#D93829] hover:bg-[#FDECEF] active:scale-95"
                    aria-label="Putar contoh kata"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Interactive Canvas Column */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="mb-2 text-xs font-semibold text-[#4F5873] text-center">
                Gambar huruf mengikuti nomor urutan goresan. Validasi mengecek kelengkapan dan ketepatan jalur piksel.
              </div>
              <WritingCanvas
                targetChar={activeKana.char}
                strokesGuide={activeKana.strokes}
                expectedStrokeCount={activeKana.strokeCount}
                font={preferredFont}
                isDakutenOrHandakuten={isVoicedOrSemiVoicedKana(activeKana.char)}
                strictness="standar"
                size={280}
                initialShowGuide={true}
                onResult={handleWritingResult}
              />
            </div>
          </div>
        </section>
      )}

      {/* PILLAR 2: PENGUCAPAN (SPEAKING) */}
      {activePillar === 'pengucapan' && (
        <section className="washi-card rounded-3xl p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            {/* Articulation Guide */}
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-[#FAF6EE] border-2 border-[#E5D9C5] flex items-center justify-center shrink-0">
                  <span
                    className={`${fontClass} font-semibold text-[#1E2438] ${
                      Array.from(activeKana.char).length >= 2 ? 'text-3xl' : 'text-5xl'
                    }`}
                  >
                    {activeKana.char}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#2E7D5B]">
                    Panduan Artikulasi
                  </div>
                  <div className="text-3xl font-extrabold text-[#1E2438]">
                    {activeKana.romaji}
                  </div>
                  <div className="text-xs text-[#4F5873] mt-0.5">
                    Kata target: <strong className="text-[#1E2438]">{activeKana.exampleWord.kana}</strong> ({activeKana.exampleWord.romaji})
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 space-y-2.5">
                <h4 className="text-sm font-extrabold text-[#1E2438]">
                  Posisi Lidah & Bibir
                </h4>
                <p className="text-sm text-[#4F5873] leading-relaxed">
                  {activeKana.articulationDetail}
                </p>
                <div className="pt-2 border-t border-[#E5D9C5] text-xs text-[#4F5873]">
                  <strong>Tips khusus huruf mirip bunyi:</strong> Perhatikan perbedaan{' '}
                  <span className="font-bold text-[#1E2438]">つ (tsu)</span> dengan{' '}
                  <span className="font-bold text-[#1E2438]">す (su)</span>,{' '}
                  <span className="font-bold text-[#1E2438]">ふ (fu)</span> yang meniup lembut dua bibir, serta baris{' '}
                  <span className="font-bold text-[#1E2438]">ら (ra)</span> dengan ketukan lidah ringan.
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.char, 1.0)
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#DECBB0] hover:border-[#D93829] text-xs sm:text-sm font-bold text-[#1E2438] active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4 text-[#D93829]" />
                  Dengar "{activeKana.char}" (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.exampleWord.kana, 0.7)
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#DECBB0] hover:border-[#D93829] text-xs sm:text-sm font-bold text-[#1E2438] active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4 text-[#2E7D5B]" />
                  Dengar "{activeKana.exampleWord.kana}" (0.7x)
                </button>
              </div>
            </div>

            {/* Speech Recognition Panel */}
            <div className="rounded-2xl bg-white border border-[#E5D9C5] p-5 flex flex-col items-center text-center space-y-4">
              <div>
                <h4 className="text-base font-extrabold text-[#1E2438]">
                  Uji Pengucapan Mikrofon (ja-JP)
                </h4>
                <p className="text-xs text-[#4F5873] mt-1">
                  Tekan tombol rekam lalu ucapkan bunyi <strong>"{activeKana.romaji}"</strong> atau kosakata{' '}
                  <strong>"{activeKana.exampleWord.romaji}"</strong> ({activeKana.exampleWord.kana}) agar lebih akurat terdeteksi.
                </p>
              </div>

              {!speechSupported ? (
                <div className="w-full rounded-2xl bg-[#FFF6E5] border border-[#F2CF8A] p-4 text-left space-y-2.5">
                  <div className="flex items-start gap-2 text-[#8F5D0B]">
                    <MicOff className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold">
                        Mikrofon Web Speech Belum Didukung di Browser Ini
                      </div>
                      <p className="text-xs mt-1 leading-relaxed">
                        Gunakan Google Chrome / Microsoft Edge terbaru di Android atau PC untuk verifikasi suara otomatis. Kamu tetap bisa berlatih menirukan audio referensi di samping.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playCorrect()
                      onRecordSpeaking(activeKana.id)
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#2E7D5B] text-white text-xs font-bold active:scale-95 transition"
                  >
                    Tandai Sudah Latih Pengucapan Mandiri
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleStartMic}
                    className={`w-24 h-24 rounded-full flex flex-col items-center justify-center gap-1 text-white font-bold shadow-md transition active:scale-95 ${
                      isRecording
                        ? 'bg-[#D93829] ring-4 ring-[#D93829]/30 animate-pulse'
                        : 'bg-[#1E2438] hover:bg-[#D93829]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-6 h-6" />
                        <span className="text-[11px]">Berhenti</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-7 h-7" />
                        <span className="text-[11px]">Rekam</span>
                      </>
                    )}
                  </button>

                  {isRecording && (
                    <div className="text-xs font-bold text-[#D93829]">
                      Mendengarkan bahasa Jepang... {interimText ? `"${interimText}"` : ''}
                    </div>
                  )}

                  {speechError && (
                    <div className="w-full rounded-xl bg-[#FFF6E5] border border-[#F2CF8A] p-3 text-left text-xs text-[#8F5D0B] space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{speechError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playCorrect()
                          onRecordSpeaking(activeKana.id)
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#2E7D5B] text-white font-bold"
                      >
                        Tandai Latihan Mandiri
                      </button>
                    </div>
                  )}

                  {speechMatch && (
                    <div
                      className={`w-full rounded-xl border p-3 text-left text-xs sm:text-sm ${
                        speechMatch.matched
                          ? 'bg-[#EEF8F2] border-[#9AD2B7] text-[#1D543C]'
                          : 'bg-[#FEF2F1] border-[#F4B4AE] text-[#8E241C]'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        {speechMatch.matched ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                        {speechMatch.matched ? 'Pengucapan Tepat!' : 'Coba Ucapkan Ulang'}
                      </div>
                      <p className="mt-1">{speechMatch.matchReason}</p>
                    </div>
                  )}
                </>
              )}

              {progress.speakingDone.includes(activeKana.id) && (
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E7D5B]">
                  <CheckCircle2 className="w-4 h-4" />
                  Latihan pengucapan huruf {activeKana.char} tercatat selesai
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* PILLAR 3: PENDENGARAN (LISTENING) */}
      {activePillar === 'pendengaran' && (
        <section className="space-y-5">
          {/* TTS Status Alert if Japanese voice is missing */}
          {(!ttsStatus.supported || !ttsStatus.hasJapaneseVoice) && (
            <div className="rounded-2xl bg-[#FFF6E5] border border-[#F2CF8A] p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-[#8F5D0B]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <strong>Info Suara Perangkat:</strong>{' '}
                {!ttsStatus.supported
                  ? 'Browser ini tidak mendukung Web Speech Synthesis.'
                  : 'Voice bahasa Jepang (ja-JP) belum terdeteksi pada sistem perangkat ini. Jika suara terdengar beraksen standar atau tidak muncul, silakan pasang paket suara Jepang di pengaturan perangkat Anda.'}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Reference Audio Player */}
            <div className="lg:col-span-5 washi-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#2B5B84]">
                  Dengar & Bandingkan
                </span>
                {ttsStatus.voiceName && (
                  <span className="text-[10px] font-semibold text-[#4F5873] truncate max-w-[160px]">
                    Voice: {ttsStatus.voiceName}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] flex items-center justify-center shrink-0">
                  <span
                    className={`${fontClass} font-semibold text-[#1E2438] ${
                      Array.from(activeKana.char).length >= 2 ? 'text-3xl' : 'text-5xl'
                    }`}
                  >
                    {activeKana.char}
                  </span>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#1E2438]">
                    {activeKana.romaji}
                  </div>
                  <div className="text-xs text-[#4F5873]">
                    Kata: {activeKana.exampleWord.kana} ({activeKana.exampleWord.meaning})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.char, 1.0)
                  }}
                  className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-xs sm:text-sm font-bold active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4" />
                  Normal (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.char, 0.7)
                  }}
                  className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[#1E2438] hover:bg-[#2B3452] text-white text-xs sm:text-sm font-bold active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4" />
                  Pelan (0.7x)
                </button>
              </div>

              <div className="pt-2 border-t border-[#E5D9C5] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.exampleWord.kana, 1.0)
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-white border border-[#DECBB0] hover:border-[#D93829] text-xs font-bold text-[#1E2438] active:scale-95 transition"
                >
                  Kata 1.0x ({activeKana.exampleWord.kana})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(activeKana.exampleWord.kana, 0.7)
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-white border border-[#DECBB0] hover:border-[#D93829] text-xs font-bold text-[#1E2438] active:scale-95 transition"
                >
                  Kata 0.7x
                </button>
              </div>
            </div>

            {/* Interactive Tebak Suara Quiz */}
            <div className="lg:col-span-7 washi-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base sm:text-lg font-extrabold text-[#1E2438]">
                    Latihan Tebak Suara ({currentLevel.numberLabel})
                  </h4>
                  <p className="text-xs text-[#4F5873]">
                    {drill.mode === 'kana-from-audio'
                      ? 'Putar audio lalu pilih huruf Hiragana yang tepat!'
                      : 'Putar audio lalu pilih ejaan romaji yang tepat!'}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#FAF6EE] border border-[#E5D9C5] text-xs font-extrabold text-[#1E2438]">
                  Skor: {drillScore.correct}/{drillScore.total}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(drill.target.char, 1.0)
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm font-bold active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4" />
                  Putar Suara (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    speakJapanese(drill.target.char, 0.7)
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF6EE] border border-[#DECBB0] hover:bg-[#F2EADB] text-[#1E2438] text-sm font-bold active:scale-95 transition"
                >
                  <Volume2 className="w-4 h-4 text-[#2E7D5B]" />
                  Versi Pelan (0.7x)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {drill.options.map((opt) => {
                  const chosen = drill.selectedId === opt.id
                  const isAnswer = opt.id === drill.target.id
                  const revealed = drill.selectedId !== null

                  let cardStyle =
                    'bg-white border-[#E5D9C5] hover:border-[#D93829] text-[#1E2438]'
                  if (revealed && isAnswer) {
                    cardStyle = 'bg-[#EEF8F2] border-[#2E7D5B] text-[#1D543C] ring-2 ring-[#2E7D5B]/25'
                  } else if (revealed && chosen && !isAnswer) {
                    cardStyle = 'bg-[#FEF2F1] border-[#D93829] text-[#8E241C]'
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleSelectDrillOption(opt)}
                      className={`py-4 px-3 rounded-2xl border-2 text-center transition active:scale-95 ${cardStyle}`}
                    >
                      {drill.mode === 'kana-from-audio' ? (
                        <span className={`${fontClass} text-3xl font-bold`}>
                          {opt.char}
                        </span>
                      ) : (
                        <span className="text-xl font-extrabold">{opt.romaji}</span>
                      )}
                      {revealed && (
                        <div className="text-xs font-semibold mt-1 opacity-80">
                          {opt.char} ({opt.romaji})
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              {drill.selectedId && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span
                    className={`text-sm font-bold ${
                      drill.isCorrect ? 'text-[#2E7D5B]' : 'text-[#D93829]'
                    }`}
                  >
                    {drill.isCorrect
                      ? `Tepat! Itu bunyi ${drill.target.char} (${drill.target.romaji}).`
                      : `Kurang tepat. Suara tadi adalah ${drill.target.char} (${drill.target.romaji}).`}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextDrill}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E2438] text-white text-xs sm:text-sm font-bold active:scale-95 transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Soal Berikutnya
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
