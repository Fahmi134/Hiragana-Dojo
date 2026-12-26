import React, { useRef } from 'react'
import {
  BookOpen,
  ClipboardCheck,
  PenTool,
  Settings,
  Swords,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { ALL_KANA } from '../data/hiraganaData'
import { useElasticBar, useSlidingIndicator } from '../motion'
import type { NavTab, UserProgress } from '../types/hiragana'
import { playClick } from '../utils/soundEffects'
import { AnimatedCounter } from './AnimatedCounter'
import { DojoSealLogo } from './JapaneseArt'

interface NavigationProps {
  activeTab: NavTab
  progress: UserProgress
  onChangeTab: (tab: NavTab) => void
  onToggleMuted: () => void
  onToggleFreeMode: () => void
}

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  shortLabel: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'belajar', label: 'Belajar Level', shortLabel: 'Belajar', icon: BookOpen },
  { id: 'latihan', label: 'Latihan 3 Pilar', shortLabel: 'Latihan', icon: PenTool },
  { id: 'ulangan', label: 'Ulangan 30 Soal', shortLabel: 'Ulangan', icon: ClipboardCheck },
  { id: 'battle', label: 'Kucing vs Samurai', shortLabel: 'Battle', icon: Swords },
  { id: 'pengaturan', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
]

export const DesktopSidebar: React.FC<NavigationProps> = ({
  activeTab,
  progress,
  onChangeTab,
  onToggleMuted,
  onToggleFreeMode,
}) => {
  const { muted, freeMode } = progress.settings
  const masteredPct = Math.round((progress.masteredKana.length / ALL_KANA.length) * 100)

  const navRef = useRef<HTMLElement | null>(null)
  const pillRef = useRef<HTMLDivElement | null>(null)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  useSlidingIndicator(navRef, pillRef, activeTab, 'y')
  useElasticBar(progressBarRef, masteredPct)

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 border-r border-[#E5D9C5] bg-[#FFFDF8]/95 sticky top-0 h-screen overflow-y-auto p-5 justify-between gap-4 z-20">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <DojoSealLogo className="w-11 h-11 shrink-0" />
          <div>
            <h1 className="text-lg font-black text-[#1E2438] leading-tight">
              Hiragana Dojo
            </h1>
            <p className="text-[11px] font-semibold text-[#D93829]">
              ひらがな道場 • Belajar Interaktif
            </p>
          </div>
        </div>

        {/* Nav Links */}
        <nav ref={navRef} className="relative space-y-1.5" aria-label="Navigasi utama">
          <div
            ref={pillRef}
            data-nav-pill
            className="nav-sliding-pill opacity-0"
            aria-hidden="true"
          />
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                data-nav-id={item.id}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  playClick()
                  onChangeTab(item.id)
                }}
                className={`relative z-10 w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-colors active:scale-[0.98] ${
                  active
                    ? 'text-white'
                    : 'text-[#4F5873] hover:bg-[#FAF6EE]/70 hover:text-[#1E2438]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Status & Quick Controls */}
      <div className="space-y-3">
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5D9C5] p-3.5 space-y-2">
          <div className="flex justify-between text-xs font-bold text-[#1E2438]">
            <span>Penguasaan Total</span>
            <span className="text-[#2E7D5B]">
              <AnimatedCounter value={masteredPct} />%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#E5D9C5] overflow-hidden">
            <div
              ref={progressBarRef}
              className="w-full h-full bg-[#2E7D5B] origin-left"
            />
          </div>
          <div className="text-[11px] text-[#4F5873]">
            Level terbuka:{' '}
            <strong>
              {freeMode ? (
                'Semua (Mode Bebas)'
              ) : (
                <>
                  <AnimatedCounter value={progress.unlockedLevel} /> / 12
                </>
              )}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={!muted}
            onClick={onToggleMuted}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition ${
              muted
                ? 'bg-[#F2EADB] border-[#D9C7AE] text-[#4F5873]'
                : 'bg-white border-[#E5D9C5] text-[#1E2438] hover:border-[#D93829]'
            }`}
            title={muted ? 'Aktifkan suara game' : 'Bisukan suara game'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#D93829]" />}
            <span>{muted ? 'Bisukan' : 'Suara On'}</span>
          </button>

          <button
            type="button"
            aria-pressed={freeMode}
            onClick={() => {
              playClick()
              onToggleFreeMode()
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition ${
              freeMode
                ? 'bg-[#2E7D5B] border-[#2E7D5B] text-white'
                : 'bg-white border-[#E5D9C5] text-[#4F5873] hover:border-[#2E7D5B]'
            }`}
            title="Toggle Mode Bebas / Buka Semua Level"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Bebas</span>
          </button>
        </div>
      </div>
    </aside>
  )
}

export const MobileHeader: React.FC<NavigationProps> = ({
  progress,
  onToggleMuted,
  onToggleFreeMode,
}) => {
  const { muted, freeMode } = progress.settings

  return (
    <header className="lg:hidden sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur border-b border-[#E5D9C5] px-3.5 py-2.5 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <DojoSealLogo className="w-9 h-9 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-sm font-black text-[#1E2438] truncate">
            Hiragana Dojo
          </h1>
          <div className="text-[10px] font-bold text-[#D93829] truncate">
            {freeMode ? 'Mode Bebas Aktif' : `Level ${progress.unlockedLevel}/12`}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          aria-pressed={freeMode}
          onClick={() => {
            playClick()
            onToggleFreeMode()
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition ${
            freeMode
              ? 'bg-[#2E7D5B] border-[#2E7D5B] text-white'
              : 'bg-[#FAF6EE] border-[#E5D9C5] text-[#4F5873]'
          }`}
          aria-label="Toggle Mode Bebas"
        >
          <Unlock className="w-3.5 h-3.5" />
          <span>Bebas</span>
        </button>

        <button
          type="button"
          aria-pressed={!muted}
          onClick={onToggleMuted}
          className="p-2 rounded-xl border border-[#E5D9C5] bg-[#FAF6EE] text-[#1E2438]"
          aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-[#4F5873]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#D93829]" />
          )}
        </button>
      </div>
    </header>
  )
}

export const MobileBottomNav: React.FC<{
  activeTab: NavTab
  onChangeTab: (tab: NavTab) => void
}> = ({ activeTab, onChangeTab }) => {
  const mobileNavRef = useRef<HTMLDivElement | null>(null)
  const mobilePillRef = useRef<HTMLDivElement | null>(null)
  useSlidingIndicator(mobileNavRef, mobilePillRef, activeTab, 'x')

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF8]/98 backdrop-blur border-t-2 border-[#E5D9C5] px-1.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(30,36,56,0.08)]"
      aria-label="Navigasi bawah seluler"
    >
      <div ref={mobileNavRef} className="relative grid grid-cols-5 gap-1">
        <div
          ref={mobilePillRef}
          data-mobile-nav-pill
          className="nav-sliding-pill rounded-2xl opacity-0"
          aria-hidden="true"
        />
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              data-nav-id={item.id}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                playClick()
                onChangeTab(item.id)
              }}
              className={`relative z-10 min-h-[54px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition-colors active:scale-95 ${
                active
                  ? 'text-white'
                  : 'text-[#4F5873] hover:bg-[#FAF6EE]/70'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-extrabold leading-tight truncate max-w-full">
                {item.shortLabel}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
