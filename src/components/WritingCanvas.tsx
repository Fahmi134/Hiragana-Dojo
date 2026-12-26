import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Eraser, Eye, EyeOff, Play, RotateCcw, Sparkles } from 'lucide-react'
import { getGsap } from '../motion'
import type { KanaFont, RasterMatchResult, StrokePath } from '../types/hiragana'
import { evaluateHiraganaDrawing, type ValidationStrictness } from '../utils/rasterMatcher'
import { playBrushTap, playClick } from '../utils/soundEffects'

export interface WritingCanvasHandle {
  clear: () => void
  undo: () => void
  evaluate: () => RasterMatchResult
  hasStrokes: () => boolean
}

interface WritingCanvasProps {
  targetChar: string
  strokesGuide: StrokePath[]
  expectedStrokeCount: number
  font: KanaFont
  isDakutenOrHandakuten?: boolean
  strictness?: ValidationStrictness
  size?: number // logical CSS square px
  compact?: boolean
  initialShowGuide?: boolean
  lockGuideToggle?: boolean // e.g. in Shogun/Exam modes where guide is disabled
  resetKey?: string | number
  actionLabel?: string
  hideActionRow?: boolean
  effects?: boolean
  onResult?: (result: RasterMatchResult) => void
  onStrokesChange?: (count: number) => void
  ref?: React.Ref<WritingCanvasHandle>
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  kind?: 'dot' | 'petal'
  angle?: number
  spin?: number
}

const SPARK_COLORS = ['#FFD36B', '#FF8A4C', '#FF5A3C', '#F9A8C0', '#FFFFFF']
const GOLD_SPARK_COLORS = ['#FFD36B', '#FFFDF8', '#D98E26']
const SAKURA_SPARK_COLORS = ['#F4A2B2', '#FFB7C5']
const FAIL_SPARK_COLORS = ['#D93829', '#8B877E']

const WritingCanvasInner: React.FC<WritingCanvasProps> = ({
  targetChar,
  strokesGuide,
  expectedStrokeCount,
  font,
  isDakutenOrHandakuten = false,
  strictness = 'standar',
  size = 280,
  compact = false,
  initialShowGuide = true,
  lockGuideToggle = false,
  actionLabel = 'Cek Tulisan',
  hideActionRow = false,
  effects = true,
  onResult,
  onStrokesChange,
  ref,
}) => {
  const canvasBoxRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sparkCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [strokes, setStrokes] = useState<StrokePath[]>([])
  const strokesRef = useRef<StrokePath[]>([])
  const strokeWidthsRef = useRef<number[][]>([])
  const activeStrokeRef = useRef<StrokePath | null>(null)
  const activeWidthsRef = useRef<number[]>([])
  const lastMoveTimeRef = useRef<number>(0)
  const isDrawingRef = useRef(false)

  const sparksRef = useRef<Spark[]>([])
  const rafRef = useRef<number | null>(null)
  const tipRef = useRef<{ x: number; y: number; alpha: number } | null>(null)
  const reducedMotionRef = useRef(false)

  const [manualGuide, setManualGuide] = useState(initialShowGuide)
  const [animatingStep, setAnimatingStep] = useState<number | null>(null)
  const [lastResult, setLastResult] = useState<RasterMatchResult | null>(null)

  const showGuide = lockGuideToggle ? initialShowGuide : manualGuide

  useEffect(() => {
    reducedMotionRef.current =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [])

  const spawnSparks = useCallback(
    (
      cssX: number,
      cssY: number,
      count: number,
      speed = 2.2,
      palette: string[] = SPARK_COLORS,
      kind: 'dot' | 'petal' = 'dot'
    ) => {
      const list = sparksRef.current
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const mag = speed * (0.4 + Math.random())
        const max = kind === 'petal' ? 28 + Math.floor(Math.random() * 20) : 18 + Math.floor(Math.random() * 17)
        list.push({
          x: cssX,
          y: cssY,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag - (kind === 'petal' ? 0.6 : 0),
          life: max,
          max,
          size: kind === 'petal' ? 3.5 + Math.random() * 2.5 : 1.4 + Math.random() * 1.8,
          color: palette[Math.floor(Math.random() * palette.length)],
          kind,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.16,
        })
      }
      if (list.length > 160) {
        list.splice(0, list.length - 160)
      }
    },
    []
  )

  const ensureLoop = useCallback(() => {
    if (!effects || reducedMotionRef.current) return
    if (rafRef.current !== null) return

    const step = () => {
      const sparkCanvas = sparkCanvasRef.current
      if (!sparkCanvas) {
        rafRef.current = null
        return
      }
      const rect = sparkCanvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) {
        rafRef.current = null
        return
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const targetW = Math.round(rect.width * dpr)
      const targetH = Math.round(rect.height * dpr)
      if (sparkCanvas.width !== targetW || sparkCanvas.height !== targetH) {
        sparkCanvas.width = targetW
        sparkCanvas.height = targetH
      }

      const ctx = sparkCanvas.getContext('2d')
      if (!ctx) {
        rafRef.current = null
        return
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, rect.width, rect.height)

      const list = sparksRef.current
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i]
        const isPetal = s.kind === 'petal'
        s.vx *= isPetal ? 0.96 : 0.94
        s.vy = s.vy * (isPetal ? 0.96 : 0.94) + (isPetal ? 0.045 : 0.06)
        s.x += s.vx
        s.y += s.vy
        if (isPetal && s.angle !== undefined && s.spin !== undefined) {
          s.angle += s.spin
        }
        s.life -= 1
        if (s.life <= 0) {
          list.splice(i, 1)
          continue
        }
        const ratio = s.life / s.max

        if (isPetal) {
          ctx.save()
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = Math.min(1, ratio * 1.2)
          ctx.translate(s.x, s.y)
          ctx.rotate(s.angle ?? 0)
          ctx.fillStyle = s.color
          ctx.beginPath()
          ctx.moveTo(0, s.size)
          ctx.bezierCurveTo(
            -s.size * 0.7,
            s.size * 0.2,
            -s.size * 0.6,
            -s.size * 0.8,
            0,
            -s.size
          )
          ctx.bezierCurveTo(
            s.size * 0.6,
            -s.size * 0.8,
            s.size * 0.7,
            s.size * 0.2,
            0,
            s.size
          )
          ctx.fill()
          ctx.restore()
        } else {
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = ratio
          ctx.shadowBlur = 10
          ctx.shadowColor = s.color
          ctx.fillStyle = s.color
          ctx.beginPath()
          ctx.arc(s.x, s.y, s.size * ratio, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      const tip = tipRef.current
      if (tip && tip.alpha > 0) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = tip.alpha
        ctx.shadowBlur = 0
        const grad = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 14)
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
        grad.addColorStop(0.45, 'rgba(255, 120, 60, 0.55)')
        grad.addColorStop(1, 'rgba(255, 120, 60, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, 14, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()

        if (!isDrawingRef.current) {
          tip.alpha = Math.max(0, tip.alpha - 0.08)
          if (tip.alpha <= 0) {
            tipRef.current = null
          }
        }
      }

      ctx.restore()

      if (list.length === 0 && (!tipRef.current || tipRef.current.alpha <= 0)) {
        rafRef.current = null
        return
      }
      rafRef.current = requestAnimationFrame(step)
    }

    rafRef.current = requestAnimationFrame(step)
  }, [effects])

  const redrawCanvas = useCallback(
    (
      allStrokes: StrokePath[],
      allWidths: number[][],
      currentStroke: StrokePath | null,
      currentWidths: number[] | null
    ) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const dpr = window.devicePixelRatio || 1
      const pixelSize = Math.round(size * dpr)
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize
        canvas.height = pixelSize
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, size, size)

      const scale = size / 100
      const baseLineWidth = compact ? Math.max(8, size * 0.058) : Math.max(11, size * 0.055)

      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      const drawStrokePath = (stroke: StrokePath, widths?: number[]) => {
        if (stroke.length === 0) return
        if (stroke.length === 1) {
          const w = baseLineWidth * (widths?.[0] ?? 1.08)
          ctx.beginPath()
          ctx.arc(stroke[0].x * scale, stroke[0].y * scale, w / 2, 0, Math.PI * 2)
          ctx.fill()
          return
        }

        if (stroke.length === 2) {
          const w = baseLineWidth * (((widths?.[0] ?? 1) + (widths?.[1] ?? 1)) / 2)
          ctx.lineWidth = w
          ctx.beginPath()
          ctx.moveTo(stroke[0].x * scale, stroke[0].y * scale)
          ctx.lineTo(stroke[1].x * scale, stroke[1].y * scale)
          ctx.stroke()
          return
        }

        for (let i = 0; i < stroke.length; i++) {
          const w = baseLineWidth * (widths?.[i] ?? 1)
          ctx.lineWidth = w
          ctx.beginPath()

          if (i === 0) {
            const p0 = stroke[0]
            const p1 = stroke[1]
            ctx.moveTo(p0.x * scale, p0.y * scale)
            ctx.lineTo(((p0.x + p1.x) / 2) * scale, ((p0.y + p1.y) / 2) * scale)
          } else if (i === stroke.length - 1) {
            const prev = stroke[i - 1]
            const curr = stroke[i]
            ctx.moveTo(((prev.x + curr.x) / 2) * scale, ((prev.y + curr.y) / 2) * scale)
            ctx.lineTo(curr.x * scale, curr.y * scale)
          } else {
            const prev = stroke[i - 1]
            const curr = stroke[i]
            const next = stroke[i + 1]
            ctx.moveTo(((prev.x + curr.x) / 2) * scale, ((prev.y + curr.y) / 2) * scale)
            ctx.quadraticCurveTo(
              curr.x * scale,
              curr.y * scale,
              ((curr.x + next.x) / 2) * scale,
              ((curr.y + next.y) / 2) * scale
            )
          }
          ctx.stroke()
        }
      }

      ctx.strokeStyle = '#1E2438'
      ctx.fillStyle = '#1E2438'
      ctx.shadowBlur = 0
      for (let i = 0; i < allStrokes.length; i++) {
        drawStrokePath(allStrokes[i], allWidths[i])
      }

      if (currentStroke && currentStroke.length > 0) {
        if (effects && !reducedMotionRef.current) {
          ctx.save()
          ctx.shadowColor = 'rgba(255, 110, 60, 0.75)'
          ctx.shadowBlur = 14
          ctx.strokeStyle = '#3A2A4A'
          ctx.fillStyle = '#3A2A4A'
          drawStrokePath(currentStroke, currentWidths ?? undefined)
          ctx.restore()
        }
        ctx.strokeStyle = '#1E2438'
        ctx.fillStyle = '#1E2438'
        ctx.shadowBlur = 0
        drawStrokePath(currentStroke, currentWidths ?? undefined)
      }

      ctx.restore()
    },
    [size, compact, effects]
  )

  useEffect(() => {
    redrawCanvas(
      strokes,
      strokeWidthsRef.current,
      activeStrokeRef.current,
      activeWidthsRef.current
    )
  }, [strokes, redrawCanvas])

  // Stroke order step-by-step animation
  useEffect(() => {
    if (animatingStep === null) return
    if (animatingStep >= strokesGuide.length) {
      const doneTimer = window.setTimeout(() => setAnimatingStep(null), 700)
      return () => window.clearTimeout(doneTimer)
    }
    const timer = window.setTimeout(() => {
      setAnimatingStep((prev) => (prev === null ? null : prev + 1))
    }, 680)
    return () => window.clearTimeout(timer)
  }, [animatingStep, strokesGuide.length])

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100))
    return { x, y, cssX: e.clientX - rect.left, cssY: e.clientY - rect.top, rectWidth: rect.width }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    isDrawingRef.current = true
    const { x, y, cssX, cssY } = getNormalizedPoint(e)
    activeStrokeRef.current = [{ x, y }]
    activeWidthsRef.current = [1.14]
    lastMoveTimeRef.current = performance.now()
    setLastResult(null)
    playBrushTap()
    redrawCanvas(
      strokesRef.current,
      strokeWidthsRef.current,
      activeStrokeRef.current,
      activeWidthsRef.current
    )

    if (effects && !reducedMotionRef.current) {
      tipRef.current = { x: cssX, y: cssY, alpha: 1 }
      spawnSparks(cssX, cssY, 8, 2.2)
      ensureLoop()
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return
    e.preventDefault()
    const { x, y, cssX, cssY, rectWidth } = getNormalizedPoint(e)
    const curr = activeStrokeRef.current
    const last = curr[curr.length - 1]
    const normDist = last ? Math.hypot(x - last.x, y - last.y) : 999
    if (!last || normDist >= 0.8) {
      const now = performance.now()
      const dt = Math.max(4, now - lastMoveTimeRef.current)
      lastMoveTimeRef.current = now
      const vel = normDist / dt
      const velNorm = Math.max(0, Math.min(1, (vel - 0.02) / 0.43))
      const targetMult = 1.24 - velNorm * (1.24 - 0.56)
      const prevMult = activeWidthsRef.current[activeWidthsRef.current.length - 1] ?? 1.1
      const blended = prevMult * 0.62 + targetMult * 0.38

      curr.push({ x, y })
      activeWidthsRef.current.push(blended)
      redrawCanvas(
        strokesRef.current,
        strokeWidthsRef.current,
        curr,
        activeWidthsRef.current
      )

      if (effects && !reducedMotionRef.current) {
        const distPx = last ? normDist * (rectWidth / 100) : 0
        const count = Math.min(5, 1 + Math.floor(distPx / 6))
        tipRef.current = { x: cssX, y: cssY, alpha: 1 }
        spawnSparks(cssX, cssY, count, 2.0)
        ensureLoop()
      }
    }
  }

  const finishStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return
    isDrawingRef.current = false
    const finished = activeStrokeRef.current
    const finishedWidths = activeWidthsRef.current
    activeStrokeRef.current = null
    activeWidthsRef.current = []

    if (finished.length > 0) {
      if (finished.length > 3 && finishedWidths.length > 0) {
        const lastIdx = finishedWidths.length - 1
        finishedWidths[lastIdx] = finishedWidths[lastIdx] * 0.86
      }
      const next = [...strokesRef.current, finished]
      strokesRef.current = next
      strokeWidthsRef.current = [...strokeWidthsRef.current, finishedWidths]
      setStrokes(next)
      onStrokesChange?.(next.length)

      if (effects && !reducedMotionRef.current && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect()
        const lastPt = finished[finished.length - 1]
        const cssX = (lastPt.x / 100) * rect.width
        const cssY = (lastPt.y / 100) * rect.height
        spawnSparks(cssX, cssY, 6, 2.2)
        ensureLoop()
      }
    }
  }

  const handleClear = useCallback(() => {
    playClick()
    strokesRef.current = []
    strokeWidthsRef.current = []
    activeStrokeRef.current = null
    activeWidthsRef.current = []
    isDrawingRef.current = false
    setStrokes([])
    setLastResult(null)
    onStrokesChange?.(0)
  }, [onStrokesChange])

  const handleUndo = useCallback(() => {
    if (strokesRef.current.length === 0) return
    playClick()
    const next = strokesRef.current.slice(0, -1)
    strokesRef.current = next
    strokeWidthsRef.current = strokeWidthsRef.current.slice(0, -1)
    setStrokes(next)
    setLastResult(null)
    onStrokesChange?.(next.length)
  }, [onStrokesChange])

  const handleEvaluate = useCallback((): RasterMatchResult => {
    const result = evaluateHiraganaDrawing({
      userStrokes: strokesRef.current,
      targetChar,
      expectedStrokeCount,
      font,
      strictness,
      isDakutenOrHandakuten,
    })

    if (effects && !reducedMotionRef.current && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        if (result.passed) {
          for (const stroke of strokesRef.current) {
            for (let i = 0; i < stroke.length; i += 4) {
              const cssX = (stroke[i].x / 100) * rect.width
              const cssY = (stroke[i].y / 100) * rect.height
              spawnSparks(cssX, cssY, 2, 3.0, GOLD_SPARK_COLORS, 'dot')
              if (i % 8 === 0) {
                spawnSparks(cssX, cssY, 1, 2.1, SAKURA_SPARK_COLORS, 'petal')
              }
            }
          }
          // Border sakura confetti burst
          const borderSpots: Array<[number, number]> = [
            [rect.width * 0.15, rect.height * 0.12],
            [rect.width * 0.85, rect.height * 0.12],
            [rect.width * 0.12, rect.height * 0.85],
            [rect.width * 0.88, rect.height * 0.85],
          ]
          for (const [bx, by] of borderSpots) {
            spawnSparks(bx, by, 3, 2.4, SAKURA_SPARK_COLORS, 'petal')
          }

          const gsap = getGsap()
          if (gsap && canvasBoxRef.current) {
            gsap.fromTo(
              canvasBoxRef.current,
              { scale: 0.96 },
              {
                scale: 1,
                duration: 0.55,
                ease: 'elastic.out(1.2, 0.4)',
                clearProps: 'transform',
              }
            )
          }
        } else {
          spawnSparks(
            rect.width / 2,
            rect.height / 2,
            14,
            1.6,
            FAIL_SPARK_COLORS,
            'dot'
          )
        }
        ensureLoop()
      }
    }

    setLastResult(result)
    onResult?.(result)
    return result
  }, [
    targetChar,
    expectedStrokeCount,
    font,
    strictness,
    isDakutenOrHandakuten,
    effects,
    spawnSparks,
    ensureLoop,
    onResult,
  ])

  useImperativeHandle(
    ref,
    () => ({
      clear: handleClear,
      undo: handleUndo,
      evaluate: handleEvaluate,
      hasStrokes: () => strokesRef.current.length > 0,
    }),
    [handleClear, handleUndo, handleEvaluate]
  )

  const chars = Array.from(targetChar)
  const charLength = chars.length
  const isYoon = charLength === 2 && (chars[1] === 'ゃ' || chars[1] === 'ゅ' || chars[1] === 'ょ')
  const guideFontSize =
    charLength >= 2 ? (isYoon ? size * 0.48 : size * 0.42) : size * 0.72
  const fontClass = font === 'Klee One' ? 'font-kana-klee' : 'font-kana-noto'

  return (
    <div className="flex flex-col items-center w-full">
      {/* Canvas Box */}
      <div
        ref={canvasBoxRef}
        className="relative aspect-square w-full rounded-2xl border-2 border-[#DECBB0] koushi-grid shadow-inner overflow-hidden select-none"
        style={{ maxWidth: size }}
      >
        {/* Subtle cross diagonal guides */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
          aria-hidden="true"
        >
          <line x1="0" y1="0" x2="100" y2="100" stroke="#D93829" strokeWidth="0.4" strokeDasharray="2 2" />
          <line x1="100" y1="0" x2="0" y2="100" stroke="#D93829" strokeWidth="0.4" strokeDasharray="2 2" />
        </svg>

        {/* Ghost Character Underlay */}
        {showGuide && (
          <div
            className={`absolute inset-0 flex items-center justify-center pointer-events-none select-none ${fontClass}`}
            style={{
              fontSize: `${guideFontSize}px`,
              lineHeight: 1,
              color: 'rgba(30, 36, 56, 0.14)',
              fontWeight: 600,
            }}
            aria-hidden="true"
          >
            {targetChar}
          </div>
        )}

        {/* Stroke Order Numbers & Directional Guide SVG */}
        {(showGuide || animatingStep !== null) && strokesGuide.length > 0 && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {strokesGuide.map((path, idx) => {
              if (path.length === 0) return null
              const isHighlighted = animatingStep !== null && idx <= animatingStep
              const isActive = animatingStep === idx
              const d = path
                .map((pt, pIdx) => `${pIdx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                .join(' ')
              const start = path[0]

              return (
                <g key={idx}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isActive ? '#D93829' : isHighlighted ? '#2E7D5B' : '#D93829'}
                    strokeWidth={isActive ? '3.4' : isHighlighted ? '2.4' : '1.4'}
                    strokeDasharray={isActive || isHighlighted ? undefined : '2.2 2'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={animatingStep !== null ? (isHighlighted ? 0.88 : 0.18) : 0.45}
                  />
                  {/* Numbered start badge */}
                  <circle
                    cx={Math.max(7, Math.min(93, start.x))}
                    cy={Math.max(7, Math.min(93, start.y))}
                    r={compact ? 4.4 : 4.1}
                    fill={isActive ? '#D93829' : '#FFFDF8'}
                    stroke="#D93829"
                    strokeWidth="1"
                    opacity={animatingStep !== null && !isHighlighted ? 0.35 : 0.95}
                  />
                  <text
                    x={Math.max(7, Math.min(93, start.x))}
                    y={Math.max(7, Math.min(93, start.y)) + 1.5}
                    textAnchor="middle"
                    fontSize={compact ? '4.5' : '4.2'}
                    fontWeight="800"
                    fill={isActive ? '#FFFDF8' : '#D93829'}
                  >
                    {idx + 1}
                  </text>
                </g>
              )
            })}
          </svg>
        )}

        {/* Interactive Drawing Surface */}
        <canvas
          ref={canvasRef}
          className="drawing-canvas absolute inset-0 w-full h-full cursor-crosshair"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />

        {/* Glowing Spark & Sakura Overlay Canvas */}
        <canvas
          ref={sparkCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Stroke counter badge */}
        <div className="absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-[#FAF6EE]/90 border border-[#E5D9C5] text-[10px] font-semibold text-[#4F5873] pointer-events-none">
          {strokes.length} goresan
        </div>
      </div>

      {/* Controls */}
      {!hideActionRow && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 w-full max-w-sm">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFCBB0] bg-[#FFFDF8] hover:bg-[#F4EDE0] active:scale-95 text-xs sm:text-sm font-semibold text-[#1E2438] transition"
            title="Hapus semua goresan"
          >
            <Eraser className="w-4 h-4 text-[#D93829]" />
            Hapus
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFCBB0] bg-[#FFFDF8] hover:bg-[#F4EDE0] active:scale-95 disabled:opacity-40 text-xs sm:text-sm font-semibold text-[#1E2438] transition"
            title="Batalkan goresan terakhir"
          >
            <RotateCcw className="w-4 h-4 text-[#4F5873]" />
            Undo
          </button>

          {!lockGuideToggle && (
            <>
              <button
                type="button"
                onClick={() => {
                  playClick()
                  setManualGuide((v) => !v)
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition active:scale-95 ${
                  showGuide
                    ? 'border-[#F29CB0] bg-[#FDECEF] text-[#B52B1E]'
                    : 'border-[#DFCBB0] bg-[#FFFDF8] text-[#4F5873] hover:bg-[#F4EDE0]'
                }`}
              >
                {showGuide ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showGuide ? 'Sembunyikan' : 'Panduan'}
              </button>

              {!compact && strokesGuide.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    setAnimatingStep(0)
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFCBB0] bg-[#FFFDF8] hover:bg-[#F4EDE0] active:scale-95 text-xs sm:text-sm font-semibold text-[#2E7D5B] transition"
                  title="Putar animasi urutan goresan"
                >
                  <Play className="w-4 h-4" />
                  Urutan
                </button>
              )}
            </>
          )}

          {onResult && (
            <button
              type="button"
              data-magnetic
              onClick={handleEvaluate}
              className="magnetic-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93829] hover:bg-[#B52B1E] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              {actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Detailed Raster Feedback Card */}
      {!compact && lastResult && (
        <div
          className={`mt-3 w-full max-w-sm rounded-2xl border p-3.5 text-left transition-all ${
            lastResult.passed
              ? 'bg-[#EEF8F2] border-[#9AD2B7] text-[#1D543C]'
              : 'bg-[#FEF2F1] border-[#F4B4AE] text-[#8E241C]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm">
              {lastResult.passed ? 'Tulisan Tepat!' : 'Perlu Latihan Lagi'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                lastResult.passed
                  ? 'bg-[#2E7D5B] text-white'
                  : 'bg-[#D93829] text-white'
              }`}
            >
              Skor {lastResult.score}%
            </span>
          </div>
          <p className="text-xs sm:text-sm mt-1.5 leading-relaxed">{lastResult.feedback}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
            <div className="bg-white/70 rounded-lg px-2.5 py-1.5">
              <div className="flex justify-between font-semibold">
                <span>Kelengkapan</span>
                <span>{lastResult.coverage}%</span>
              </div>
              <div className="w-full h-1.5 bg-black/10 rounded-full mt-1 overflow-hidden">
                <div
                  className="h-full bg-[#2E7D5B] rounded-full transition-all"
                  style={{ width: `${lastResult.coverage}%` }}
                />
              </div>
            </div>
            <div className="bg-white/70 rounded-lg px-2.5 py-1.5">
              <div className="flex justify-between font-semibold">
                <span>Ketepatan Jalur</span>
                <span>{lastResult.precision}%</span>
              </div>
              <div className="w-full h-1.5 bg-black/10 rounded-full mt-1 overflow-hidden">
                <div
                  className="h-full bg-[#2B5B84] rounded-full transition-all"
                  style={{ width: `${lastResult.precision}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export const WritingCanvas: React.FC<WritingCanvasProps> = (props) => {
  const instanceKey = `${props.targetChar}::${props.resetKey ?? ''}`
  return <WritingCanvasInner key={instanceKey} {...props} />
}
