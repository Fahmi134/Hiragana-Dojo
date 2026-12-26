import React, { useRef } from 'react'
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  PenTool,
  Sparkles,
  Swords,
  Unlock,
  Volume2,
} from 'lucide-react'
import { ALL_KANA, LEVELS, getKanaForLevel, getLevelById } from '../data/hiraganaData'
import { useStaggerReveal } from '../motion'
import type { KanaItem, UserProgress } from '../types/hiragana'
import { playClick } from '../utils/soundEffects'
import { speakJapanese } from '../utils/speech'
import { AnimatedCounter } from './AnimatedCounter'
import { HankoStamp, SakuraAccent } from './JapaneseArt'

interface LearningDashboardProps {
  progress: UserProgress
  selectedLevelId: number
  onSelectLevel: (levelId: number) => void
  onStartPractice: (levelId: number, kanaId?: string) => void
  onStartQuiz: (levelId: number) => void
  onGoToBattle: () => void
  onToggleMastered: (kanaId: string) => void
}

export const LearningDashboard: React.FC<LearningDashboardProps> = ({
  progress,
  selectedLevelId,
  onSelectLevel,
  onStartPractice,
  onStartQuiz,
  onGoToBattle,
  onToggleMastered,
}) => {
  const { freeMode, preferredFont } = progress.settings
  const fontClass = preferredFont === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  const isLevelOpen = (levelId: number) =>
    freeMode || levelId <= progress.unlockedLevel

  const currentLevel = getLevelById(selectedLevelId)
  const levelKana = getKanaForLevel(currentLevel.id)
  const currentOpen = isLevelOpen(currentLevel.id)
  const currentQuiz = progress.quizScores[currentLevel.id]

  const masteredCount = progress.masteredKana.length
  const totalKanaCount = ALL_KANA.length
  const passedLevelsCount = Object.values(progress.quizScores).filter((q) => q.passed).length

  const dashboardRef = useRef<HTMLDivElement | null>(null)
  useStaggerReveal(dashboardRef, '[data-stagger-level]', 'levels')
  useStaggerReveal(dashboardRef, '[data-stagger-kana]', selectedLevelId)

  const handlePlayAudio = (text: string, rate: 1.0 | 0.7 = 1.0) => {
    playClick()
    speakJapanese(text, rate)
  }

  return (
    <div ref={dashboardRef} className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#E5D9C5] bg-gradient-to-br from-[#FFFDF8] via-[#FAF2E5] to-[#FBE7EB] p-5 sm:p-7 shadow-sm">
        <div className="absolute -right-4 -top-4 opacity-30 pointer-events-none">
          <SakuraAccent className="w-28 h-28" />
        </div>
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FDECEF] border border-[#F3BCC8] text-[#B52B1E] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              Jalur Belajar Bertahap 12 Level
              {freeMode && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-[#2E7D5B] text-white text-[10px]">
                  Mode Bebas Aktif
                </span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E2438] tracking-tight">
              Kuasai 104 Huruf Hiragana dengan Cara Menyenangkan
            </h2>
            <p className="text-sm sm:text-base text-[#4F5873] leading-relaxed">
              Pelajari bentuk tulisan tangan autentik, latih goresan, pengucapan, dan pendengaran, lalu taklukkan ulangan 30 soal untuk membuka level berikutnya.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
            <div className="flex-1 sm:flex-initial min-w-[125px] rounded-2xl bg-white/85 border border-[#E5D9C5] px-4 py-3 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Huruf Dikuasai</div>
              <div className="text-xl sm:text-2xl font-extrabold text-[#D93829] mt-0.5">
                <AnimatedCounter value={masteredCount} />
                <span className="text-xs font-semibold text-[#4F5873]"> / {totalKanaCount}</span>
              </div>
            </div>
            <div className="flex-1 sm:flex-initial min-w-[125px] rounded-2xl bg-white/85 border border-[#E5D9C5] px-4 py-3 text-center">
              <div className="text-xs font-semibold text-[#4F5873]">Ulangan Lulus</div>
              <div className="text-xl sm:text-2xl font-extrabold text-[#2E7D5B] mt-0.5">
                <AnimatedCounter value={passedLevelsCount} />
                <span className="text-xs font-semibold text-[#4F5873]"> / 12</span>
              </div>
            </div>
            <button
              type="button"
              data-magnetic
              onClick={() => {
                playClick()
                onGoToBattle()
              }}
              className="magnetic-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl bg-[#1E2438] hover:bg-[#2B3452] text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Swords className="w-4 h-4 text-[#FAD57B] shrink-0" />
              <span>Kucing vs Samurai</span>
            </button>
          </div>
        </div>
      </section>

      {/* Level Roadmap Selector */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-[#1E2438] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#D93829]" />
            Peta Level Pembelajaran
          </h3>
          <span className="text-xs font-semibold text-[#4F5873]">
            Lulus minimal 80% (24/30) pada ulangan untuk membuka level selanjutnya
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {LEVELS.map((lvl) => {
            const open = isLevelOpen(lvl.id)
            const selected = lvl.id === selectedLevelId
            const quizRecord = progress.quizScores[lvl.id]
            const kanaInLvl = getKanaForLevel(lvl.id)
            const masteredInLvl = kanaInLvl.filter((k) =>
              progress.masteredKana.includes(k.id)
            ).length

            return (
              <button
                key={lvl.id}
                type="button"
                data-stagger-level
                data-tilt-card
                onClick={() => {
                  playClick()
                  onSelectLevel(lvl.id)
                }}
                className={`tilt-card group relative text-left rounded-2xl p-3 sm:p-3.5 border transition-colors min-w-0 ${
                  selected
                    ? 'bg-[#FFFDF8] border-[#D93829] ring-2 ring-[#D93829]/20 shadow-md'
                    : open
                      ? 'bg-[#FFFDF8] border-[#E5D9C5] hover:border-[#D93829]/50 hover:shadow-sm'
                      : 'bg-[#F2EADB]/70 border-[#DFD2BC] opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center font-bold text-white shadow-xs shrink-0 ${fontClass} ${
                        Array.from(lvl.badgeKana).length >= 2 ? 'text-xs sm:text-sm' : 'text-base sm:text-lg'
                      }`}
                      style={{ backgroundColor: open ? lvl.accentColor : '#8B877E' }}
                    >
                      {lvl.badgeKana}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide text-[#4F5873] truncate">
                          {lvl.numberLabel}
                        </span>
                        {lvl.isBonus && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FAD57B]/40 text-[#8F5D0B] text-[9px] font-extrabold shrink-0">
                            BONUS
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[#1E2438] leading-tight truncate">
                        {lvl.title}
                      </div>
                    </div>
                  </div>

                  {quizRecord?.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-[#2E7D5B] shrink-0" />
                  ) : open ? (
                    <Unlock className="w-4 h-4 text-[#8B877E] shrink-0 opacity-60" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#8B877E] shrink-0" />
                  )}
                </div>

                <div className={`mt-2.5 text-xs text-[#4F5873] truncate ${fontClass}`}>
                  {lvl.subtitle}
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[#4F5873]">
                    {masteredInLvl}/{kanaInLvl.length} dikuasai
                  </span>
                  {quizRecord ? (
                    <span
                      className={
                        quizRecord.passed ? 'text-[#2E7D5B] font-bold' : 'text-[#D93829]'
                      }
                    >
                      Ujian: {quizRecord.bestPercent}%
                    </span>
                  ) : (
                    <span className="text-[#8B877E]">
                      {open ? 'Belum ujian' : 'Terkunci'}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Selected Level Detail */}
      <section className="washi-card rounded-3xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-[#E5D9C5]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white"
                style={{ backgroundColor: currentLevel.accentColor }}
              >
                {currentLevel.numberLabel}
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#1E2438]">
                {currentLevel.title}
              </h3>
              {currentQuiz?.passed && <HankoStamp label="合格" sublabel={`${currentQuiz.bestPercent}%`} />}
            </div>
            <p className="text-sm text-[#4F5873]">{currentLevel.description}</p>
          </div>

          {currentOpen ? (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-magnetic
                onClick={() => {
                  playClick()
                  onStartPractice(currentLevel.id)
                }}
                className="magnetic-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF8] border-2 border-[#D93829] text-[#D93829] hover:bg-[#FDECEF] text-sm font-bold transition-colors"
              >
                <PenTool className="w-4 h-4" />
                Latihan 3 Pilar
              </button>
              <button
                type="button"
                data-magnetic
                onClick={() => {
                  playClick()
                  onStartQuiz(currentLevel.id)
                }}
                className="magnetic-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-sm font-bold shadow-sm transition-colors"
              >
                <ClipboardCheck className="w-4 h-4" />
                Ulangan (30 Soal)
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F2EADB] border border-[#DECBB0] text-[#4F5873] text-xs sm:text-sm font-semibold">
              <Lock className="w-4 h-4 text-[#D93829]" />
              Lulus ulangan Level {currentLevel.id - 1} (≥ 80%) atau aktifkan Mode Bebas di Pengaturan.
            </div>
          )}
        </div>

        {/* Character Cards Grid */}
        {!currentOpen ? (
          <div className="py-10 text-center space-y-3">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F2EADB] flex items-center justify-center">
              <Lock className="w-7 h-7 text-[#8B877E]" />
            </div>
            <h4 className="text-lg font-bold text-[#1E2438]">
              {currentLevel.numberLabel} Masih Terkunci
            </h4>
            <p className="text-sm text-[#4F5873] max-w-md mx-auto">
              Selesaikan ulangan Level {currentLevel.id - 1} dengan skor minimal 24/30 (80%), atau aktifkan toggle <strong>Mode Bebas / Buka Semua Level</strong> di menu Pengaturan untuk langsung mencoba level ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {levelKana.map((kana) => (
              <KanaCard
                key={kana.id}
                kana={kana}
                fontClass={fontClass}
                isMastered={progress.masteredKana.includes(kana.id)}
                bestWriteScore={progress.writingBestScores[kana.id]}
                onPlayAudio={handlePlayAudio}
                onPractice={() => {
                  playClick()
                  onStartPractice(currentLevel.id, kana.id)
                }}
                onToggleMastered={() => {
                  playClick()
                  onToggleMastered(kana.id)
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

interface KanaCardProps {
  kana: KanaItem
  fontClass: string
  isMastered: boolean
  bestWriteScore?: number
  onPlayAudio: (text: string, rate?: 1.0 | 0.7) => void
  onPractice: () => void
  onToggleMastered: () => void
}

const KanaCard: React.FC<KanaCardProps> = ({
  kana,
  fontClass,
  isMastered,
  bestWriteScore,
  onPlayAudio,
  onPractice,
  onToggleMastered,
}) => {
  return (
    <article
      data-stagger-kana
      data-tilt-card
      className={`tilt-card rounded-2xl border p-4 flex flex-col justify-between transition-colors ${
        isMastered
          ? 'bg-[#F5FBF8] border-[#A7D7BE]'
          : 'bg-white border-[#E5D9C5] hover:border-[#D93829]/45'
      }`}
    >
      <div>
        {/* Header: Big Kana + Romaji + Audio */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] flex items-center justify-center shrink-0">
              <span
                className={`${fontClass} font-semibold text-[#1E2438] leading-none ${
                  Array.from(kana.char).length >= 2 ? 'text-2xl' : 'text-4xl'
                }`}
              >
                {kana.char}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xl font-extrabold text-[#D93829]">{kana.romaji}</span>
                <span className="text-[11px] font-semibold text-[#4F5873] bg-[#F2EADB] px-2 py-0.5 rounded-full whitespace-nowrap">
                  {kana.strokeCount} goresan
                </span>
              </div>
              <div className="text-xs font-medium text-[#4F5873] mt-0.5 truncate">{kana.rowName}</div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPlayAudio(kana.char, 1.0)}
              className="p-2 rounded-xl bg-[#FAF6EE] hover:bg-[#FDECEF] border border-[#E5D9C5] text-[#D93829] active:scale-95 transition"
              title="Dengarkan huruf (1.0x)"
              aria-label={`Dengarkan ${kana.char}`}
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMastered}
              aria-pressed={isMastered}
              className={`p-2 rounded-xl border active:scale-95 transition ${
                isMastered
                  ? 'bg-[#2E7D5B] border-[#2E7D5B] text-white'
                  : 'bg-[#FAF6EE] border-[#E5D9C5] text-[#8B877E] hover:text-[#2E7D5B]'
              }`}
              title={isMastered ? 'Sudah dikuasai (klik untuk ubah)' : 'Tandai sudah dikuasai'}
              aria-label={`Tandai ${kana.char} dikuasai`}
            >
              <Award className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pronunciation Tip */}
        <p className="mt-3 text-xs sm:text-sm text-[#1E2438] leading-relaxed">
          {kana.pronunciationTip}
        </p>

        {/* Example Word Box */}
        <div className="mt-3 rounded-xl bg-[#FAF6EE] border border-[#E5D9C5] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B877E]">
              Contoh Kosakata
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
              <span className={`${fontClass} text-base font-bold text-[#1E2438]`}>
                {kana.exampleWord.kana}
              </span>
              <span className="text-xs font-semibold text-[#D93829]">
                ({kana.exampleWord.romaji})
              </span>
              <span className="text-xs text-[#4F5873]">— {kana.exampleWord.meaning}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onPlayAudio(kana.exampleWord.kana, 1.0)}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5D9C5] hover:border-[#D93829] text-xs font-bold text-[#1E2438] shrink-0 active:scale-95 transition"
            title={`Putar contoh kata ${kana.exampleWord.kana}`}
            aria-label={`Dengarkan contoh kata ${kana.exampleWord.kana} (${kana.exampleWord.romaji})`}
          >
            Dengar
          </button>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-3 pt-2.5 border-t border-[#EFE5D5] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#4F5873]">
          {typeof bestWriteScore === 'number'
            ? `Skor tulis terbaik: ${bestWriteScore}%`
            : 'Belum latihan tulis'}
        </span>
        <button
          type="button"
          onClick={onPractice}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E2438] hover:bg-[#D93829] text-white text-xs font-bold active:scale-95 transition"
        >
          <PenTool className="w-3.5 h-3.5" />
          Latih Huruf
        </button>
      </div>
    </article>
  )
}
