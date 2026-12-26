import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Award,
  Mic,
  RotateCcw,
  Settings,
  Type,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { ALL_KANA, KANA_BY_CHAR } from '../data/hiraganaData'
import type { BattleDifficulty, KanaFont, UserProgress } from '../types/hiragana'
import { playClick } from '../utils/soundEffects'
import {
  getTtsSupportStatus,
  isSpeechRecognitionSupported,
  speakJapanese,
  subscribeVoicesChanged,
} from '../utils/speech'
import { AnimatedCounter } from './AnimatedCounter'

interface SettingsViewProps {
  progress: UserProgress
  onToggleFreeMode: () => void
  onToggleMuted: () => void
  onChangeFont: (font: KanaFont) => void
  onResetProgress: () => void
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  progress,
  onToggleFreeMode,
  onToggleMuted,
  onChangeFont,
  onResetProgress,
}) => {
  const { freeMode, muted, preferredFont } = progress.settings
  const [confirmReset, setConfirmReset] = useState(false)
  const [ttsStatus, setTtsStatus] = useState(() => getTtsSupportStatus())
  const micSupported = isSpeechRecognitionSupported()

  useEffect(() => {
    return subscribeVoicesChanged(() => setTtsStatus(getTtsSupportStatus()))
  }, [])

  const topMissed = Object.entries(progress.missedKanaCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  const fontClass = preferredFont === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section className="washi-card rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-[#E5D9C5]">
          <div className="w-10 h-10 rounded-2xl bg-[#FDECEF] flex items-center justify-center text-[#D93829]">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E2438]">
              Pengaturan & Progres Dojo
            </h2>
            <p className="text-xs sm:text-sm text-[#4F5873]">
              Seluruh progres belajar, skor ulangan, dan rekor permainan tersimpan otomatis di browser ini.
            </p>
          </div>
        </div>

        {/* Toggle 1: Mode Bebas */}
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Unlock className="w-5 h-5 text-[#2E7D5B] shrink-0 mt-0.5" />
            <div>
              <div id="label-mode-bebas" className="text-sm sm:text-base font-extrabold text-[#1E2438]">
                Mode Bebas / Buka Semua Level
              </div>
              <p className="text-xs text-[#4F5873] mt-0.5 leading-relaxed">
                Aktifkan untuk langsung mencoba seluruh 12 level (termasuk Level Bonus Dakuten & Yoon) tanpa harus lulus ulangan berurutan terlebih dahulu.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={freeMode}
            aria-labelledby="label-mode-bebas"
            onClick={() => {
              playClick()
              onToggleFreeMode()
            }}
            className={`relative w-14 h-8 rounded-full transition shrink-0 ${
              freeMode ? 'bg-[#2E7D5B]' : 'bg-[#D2C3AB]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                freeMode ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Toggle 2: Mute Audio Game */}
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {muted ? (
              <VolumeX className="w-5 h-5 text-[#D93829] shrink-0 mt-0.5" />
            ) : (
              <Volume2 className="w-5 h-5 text-[#D93829] shrink-0 mt-0.5" />
            )}
            <div>
              <div id="label-efek-suara" className="text-sm sm:text-base font-extrabold text-[#1E2438]">
                Efek Suara Game (Web Audio API)
              </div>
              <p className="text-xs text-[#4F5873] mt-0.5">
                Bunyi ketukan tombol, jawaban benar/salah, dan efek tebasan katana pada mini game.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            aria-labelledby="label-efek-suara"
            onClick={() => {
              onToggleMuted()
            }}
            className={`relative w-14 h-8 rounded-full transition shrink-0 ${
              !muted ? 'bg-[#D93829]' : 'bg-[#D2C3AB]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                !muted ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Selector 3: Kana Font */}
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Type className="w-5 h-5 text-[#1E2438]" />
            <span className="text-sm sm:text-base font-extrabold text-[#1E2438]">
              Gaya Huruf Hiragana
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['Klee One', 'Noto Sans JP'] as KanaFont[]).map((fontOpt) => {
              const selected = preferredFont === fontOpt
              return (
                <button
                  key={fontOpt}
                  type="button"
                  onClick={() => {
                    playClick()
                    onChangeFont(fontOpt)
                  }}
                  className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition ${
                    selected
                      ? 'bg-white border-[#D93829] ring-2 ring-[#D93829]/15'
                      : 'bg-white/70 border-[#E5D9C5] hover:border-[#D93829]/40'
                  }`}
                >
                  <div>
                    <div className="text-sm font-extrabold text-[#1E2438]">{fontOpt}</div>
                    <div className="text-xs text-[#4F5873]">
                      {fontOpt === 'Klee One'
                        ? 'Tulisan tangan kuas autentik (direkomendasikan)'
                        : 'Gaya cetak modern yang tegas'}
                    </div>
                  </div>
                  <span
                    className={`${
                      fontOpt === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'
                    } text-2xl font-bold text-[#D93829]`}
                  >
                    あきさ
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Statistics & Rekor */}
      <section className="washi-card rounded-3xl p-5 sm:p-7 space-y-4">
        <h3 className="text-lg font-extrabold text-[#1E2438] flex items-center gap-2">
          <Award className="w-5 h-5 text-[#D93829]" />
          Ringkasan Statistik & Rekor
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-3.5">
            <div className="text-xs text-[#4F5873] font-semibold">Level Terbuka</div>
            <div className="text-xl font-extrabold text-[#1E2438] mt-0.5">
              <AnimatedCounter value={progress.unlockedLevel} /> / 12
            </div>
          </div>
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-3.5">
            <div className="text-xs text-[#4F5873] font-semibold">Huruf Dikuasai</div>
            <div className="text-xl font-extrabold text-[#2E7D5B] mt-0.5">
              <AnimatedCounter value={progress.masteredKana.length} /> / {ALL_KANA.length}
            </div>
          </div>
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-3.5 col-span-2 sm:col-span-1">
            <div className="text-xs text-[#4F5873] font-semibold">Rekor Shogun (Sulit)</div>
            <div className="text-xl font-extrabold text-[#D93829] mt-0.5">
              <AnimatedCounter value={progress.minigameRecords.sulit.bestScore} /> pts
            </div>
          </div>
        </div>

        {/* Mini game per-difficulty summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['mudah', 'sedang', 'sulit'] as BattleDifficulty[]).map((diff) => {
            const rec = progress.minigameRecords[diff]
            return (
              <div
                key={diff}
                className="rounded-2xl bg-white border border-[#E5D9C5] p-3 text-xs space-y-1"
              >
                <div className="font-extrabold uppercase text-[#1E2438]">
                  Duel {diff}
                </div>
                <div className="text-[#4F5873]">
                  Menang: <strong>{rec.wins}</strong> • Kalah: <strong>{rec.losses}</strong>
                </div>
                <div className="text-[#4F5873]">
                  Skor Terbaik: <strong>{rec.bestScore}</strong> • Combo: <strong>{rec.bestCombo}x</strong>
                </div>
              </div>
            )
          })}
        </div>

        {/* Frequently missed letters */}
        {topMissed.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#4F5873]">
              Huruf yang Perlu Diulang
            </div>
            <div className="flex flex-wrap gap-2">
              {topMissed.map(([id, cnt]) => {
                const k = KANA_BY_CHAR[id]
                if (!k) return null
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      playClick()
                      speakJapanese(k.char, 1.0)
                    }}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FEF2F1] border border-[#F3B0AA] text-xs"
                  >
                    <span className={`${fontClass} text-lg font-bold text-[#1E2438]`}>
                      {k.char}
                    </span>
                    <span className="font-bold text-[#D93829]">{k.romaji}</span>
                    <span className="text-[#4F5873]">({cnt}x)</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* Device Audio & Speech Compatibility + Reset */}
      <section className="washi-card rounded-3xl p-5 sm:p-7 space-y-4">
        <h3 className="text-base font-extrabold text-[#1E2438]">
          Kompatibilitas Audio & Mikrofon Perangkat
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#FAF6EE] border border-[#E5D9C5] p-3 flex items-start gap-2.5">
            <Volume2 className="w-4 h-4 text-[#2B5B84] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#1E2438]">Text-to-Speech (ja-JP)</div>
              <div className="text-[#4F5873] mt-0.5">
                {ttsStatus.hasJapaneseVoice
                  ? `Aktif (${ttsStatus.voiceName})`
                  : ttsStatus.supported
                    ? 'Didukung, namun paket suara ja-JP belum terdeteksi.'
                    : 'Tidak didukung di browser ini.'}
              </div>
            </div>
          </div>
          <div className="rounded-xl bg-[#FAF6EE] border border-[#E5D9C5] p-3 flex items-start gap-2.5">
            <Mic className="w-4 h-4 text-[#2E7D5B] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#1E2438]">Speech Recognition (ja-JP)</div>
              <div className="text-[#4F5873] mt-0.5">
                {micSupported
                  ? 'Didukung oleh browser ini.'
                  : 'Belum didukung di browser ini (gunakan Chrome/Edge terbaru).'}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#E5D9C5] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#4F5873]">
            Ingin mengulang seluruh perjalanan belajar dari Level 1?
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => {
                playClick()
                setConfirmReset(true)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#F0A39C] bg-[#FEF2F1] text-xs font-bold text-[#D93829] hover:bg-[#FDE1DE]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Semua Progres
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#D93829]">
                <AlertTriangle className="w-4 h-4" />
                Yakin?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetProgress()
                  setConfirmReset(false)
                }}
                className="px-3 py-1.5 rounded-lg bg-[#D93829] text-white text-xs font-bold"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#DECBB0] text-xs font-bold"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
