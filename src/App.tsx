import { useCallback, useEffect, useRef, useState } from 'react'
import { AmbientSakuraCanvas } from './components/AmbientSakuraCanvas'
import { CatVsSamuraiGame } from './components/CatVsSamuraiGame'
import { LearningDashboard } from './components/LearningDashboard'
import { LevelQuiz } from './components/LevelQuiz'
import {
  DesktopSidebar,
  MobileBottomNav,
  MobileHeader,
} from './components/Navigation'
import { PracticePillars } from './components/PracticePillars'
import { SettingsView } from './components/SettingsView'
import { getKanaForLevel } from './data/hiraganaData'
import { useDojoInteractiveEffects, usePageTransition } from './motion'
import type { BattleDifficulty, KanaFont, NavTab, UserProgress } from './types/hiragana'
import { playClick, setAudioMuted } from './utils/soundEffects'
import { loadProgress, resetProgressStorage, saveProgress } from './utils/storage'

export function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress())
  const [activeTab, setActiveTab] = useState<NavTab>('belajar')
  const [selectedLevelId, setSelectedLevelId] = useState<number>(() =>
    Math.min(12, Math.max(1, progress.unlockedLevel))
  )
  const [selectedKanaId, setSelectedKanaId] = useState<string | undefined>(undefined)

  const appRootRef = useRef<HTMLDivElement | null>(null)
  const pageStageRef = useRef<HTMLDivElement | null>(null)
  useDojoInteractiveEffects(appRootRef)
  usePageTransition(pageStageRef, activeTab)

  useEffect(() => {
    setAudioMuted(progress.settings.muted)
    saveProgress(progress)
  }, [progress])

  useEffect(() => {
    if ('fonts' in document) {
      void document.fonts.ready
    }
  }, [])

  const handleToggleFreeMode = useCallback(() => {
    const turningOff = progress.settings.freeMode
    if (turningOff && selectedLevelId > progress.unlockedLevel) {
      const clamped = progress.unlockedLevel
      setSelectedLevelId(clamped)
      setSelectedKanaId(getKanaForLevel(clamped)[0]?.id)
    }

    setProgress((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        freeMode: !prev.settings.freeMode,
      },
    }))
  }, [progress.settings.freeMode, progress.unlockedLevel, selectedLevelId])

  const handleToggleMuted = useCallback(() => {
    const nextMuted = !progress.settings.muted
    setAudioMuted(nextMuted)
    if (!nextMuted) {
      playClick()
    }
    setProgress((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        muted: !prev.settings.muted,
      },
    }))
  }, [progress.settings.muted])

  const handleChangeFont = useCallback((font: KanaFont) => {
    setProgress((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        preferredFont: font,
      },
    }))
  }, [])

  const handleToggleMastered = useCallback((kanaId: string) => {
    setProgress((prev) => {
      const exists = prev.masteredKana.includes(kanaId)
      const nextMastered = exists
        ? prev.masteredKana.filter((id) => id !== kanaId)
        : [...prev.masteredKana, kanaId]
      return {
        ...prev,
        masteredKana: nextMastered,
      }
    })
  }, [])

  const handleRecordWriting = useCallback(
    (kanaId: string, score: number, passed: boolean) => {
      setProgress((prev) => {
        const prevBest = prev.writingBestScores[kanaId] ?? 0
        const nextBest = Math.max(prevBest, score)
        const nextMastered =
          passed && !prev.masteredKana.includes(kanaId)
            ? [...prev.masteredKana, kanaId]
            : prev.masteredKana
        return {
          ...prev,
          writingBestScores: {
            ...prev.writingBestScores,
            [kanaId]: nextBest,
          },
          masteredKana: nextMastered,
        }
      })
    },
    []
  )

  const handleRecordSpeaking = useCallback((kanaId: string) => {
    setProgress((prev) => ({
      ...prev,
      speakingDone: prev.speakingDone.includes(kanaId)
        ? prev.speakingDone
        : [...prev.speakingDone, kanaId],
    }))
  }, [])

  const handleRecordListening = useCallback((kanaId: string) => {
    setProgress((prev) => ({
      ...prev,
      listeningDone: prev.listeningDone.includes(kanaId)
        ? prev.listeningDone
        : [...prev.listeningDone, kanaId],
    }))
  }, [])

  const handleQuizCompleted = useCallback(
    (params: {
      levelId: number
      score: number
      total: number
      passed: boolean
      missedKanaIds: string[]
    }) => {
      const percent = Math.round((params.score / Math.max(1, params.total)) * 100)
      setProgress((prev) => {
        const existing = prev.quizScores[params.levelId]
        const updatedRecord = {
          bestScore: Math.max(existing?.bestScore ?? 0, params.score),
          bestPercent: Math.max(existing?.bestPercent ?? 0, percent),
          passed: Boolean(existing?.passed || params.passed),
          attempts: (existing?.attempts ?? 0) + 1,
          lastAttemptAt: new Date().toISOString(),
        }

        const nextUnlocked =
          params.passed && params.levelId === prev.unlockedLevel
            ? Math.min(12, prev.unlockedLevel + 1)
            : prev.unlockedLevel

        const nextMissed = { ...prev.missedKanaCounts }
        for (const id of params.missedKanaIds) {
          nextMissed[id] = (nextMissed[id] ?? 0) + 1
        }

        const nextMastered = [...prev.masteredKana]
        if (params.passed) {
          for (const k of getKanaForLevel(params.levelId)) {
            if (!nextMastered.includes(k.id)) {
              nextMastered.push(k.id)
            }
          }
        }

        return {
          ...prev,
          unlockedLevel: nextUnlocked,
          quizScores: {
            ...prev.quizScores,
            [params.levelId]: updatedRecord,
          },
          masteredKana: nextMastered,
          missedKanaCounts: nextMissed,
        }
      })
    },
    []
  )

  const handleFinishBattle = useCallback(
    (params: {
      difficulty: BattleDifficulty
      won: boolean
      score: number
      maxCombo: number
      accuracy: number
      missedKanaIds: string[]
    }) => {
      setProgress((prev) => {
        const prevRec = prev.minigameRecords[params.difficulty]
        const nextMissed = { ...prev.missedKanaCounts }
        for (const id of params.missedKanaIds) {
          nextMissed[id] = (nextMissed[id] ?? 0) + 1
        }

        return {
          ...prev,
          minigameRecords: {
            ...prev.minigameRecords,
            [params.difficulty]: {
              wins: prevRec.wins + (params.won ? 1 : 0),
              losses: prevRec.losses + (params.won ? 0 : 1),
              bestScore: Math.max(prevRec.bestScore, params.score),
              bestCombo: Math.max(prevRec.bestCombo, params.maxCombo),
              bestAccuracy: Math.max(prevRec.bestAccuracy, params.accuracy),
            },
          },
          missedKanaCounts: nextMissed,
        }
      })
    },
    []
  )

  const handleResetProgress = useCallback(() => {
    const fresh = resetProgressStorage()
    setAudioMuted(fresh.settings.muted)
    setProgress(fresh)
    setSelectedLevelId(1)
    setSelectedKanaId(undefined)
    setActiveTab('belajar')
  }, [])

  const handleStartPractice = (levelId: number, kanaId?: string) => {
    setSelectedLevelId(levelId)
    setSelectedKanaId(kanaId ?? getKanaForLevel(levelId)[0]?.id)
    setActiveTab('latihan')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleStartQuiz = (levelId: number) => {
    setSelectedLevelId(levelId)
    setActiveTab('ulangan')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleGoToLevel = (levelId: number) => {
    setSelectedLevelId(levelId)
    setActiveTab('belajar')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleChangeTab = (tab: NavTab) => {
    setActiveTab(tab)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div ref={appRootRef} className="relative min-h-screen washi-surface flex flex-col lg:flex-row">
      <AmbientSakuraCanvas />

      <DesktopSidebar
        activeTab={activeTab}
        progress={progress}
        onChangeTab={handleChangeTab}
        onToggleMuted={handleToggleMuted}
        onToggleFreeMode={handleToggleFreeMode}
      />

      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <MobileHeader
          activeTab={activeTab}
          progress={progress}
          onChangeTab={handleChangeTab}
          onToggleMuted={handleToggleMuted}
          onToggleFreeMode={handleToggleFreeMode}
        />

        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          <div ref={pageStageRef} className="page-transition-stage">
            {activeTab === 'belajar' && (
              <LearningDashboard
                progress={progress}
                selectedLevelId={selectedLevelId}
                onSelectLevel={setSelectedLevelId}
                onStartPractice={handleStartPractice}
                onStartQuiz={handleStartQuiz}
                onGoToBattle={() => handleChangeTab('battle')}
                onToggleMastered={handleToggleMastered}
              />
            )}

            {activeTab === 'latihan' && (
              <PracticePillars
                progress={progress}
                selectedLevelId={selectedLevelId}
                selectedKanaId={selectedKanaId}
                onSelectLevel={setSelectedLevelId}
                onSelectKana={setSelectedKanaId}
                onRecordWriting={handleRecordWriting}
                onRecordSpeaking={handleRecordSpeaking}
                onRecordListening={handleRecordListening}
              />
            )}

            {activeTab === 'ulangan' && (
              <LevelQuiz
                progress={progress}
                initialLevelId={selectedLevelId}
                onSelectLevel={setSelectedLevelId}
                onQuizCompleted={handleQuizCompleted}
                onGoToLevel={handleGoToLevel}
              />
            )}

            {activeTab === 'battle' && (
              <CatVsSamuraiGame
                progress={progress}
                selectedLevelId={selectedLevelId}
                onFinishBattle={handleFinishBattle}
              />
            )}

            {activeTab === 'pengaturan' && (
              <SettingsView
                progress={progress}
                onToggleFreeMode={handleToggleFreeMode}
                onToggleMuted={handleToggleMuted}
                onChangeFont={handleChangeFont}
                onResetProgress={handleResetProgress}
              />
            )}
          </div>
        </main>
      </div>

      <MobileBottomNav activeTab={activeTab} onChangeTab={handleChangeTab} />
    </div>
  )
}

export default App
