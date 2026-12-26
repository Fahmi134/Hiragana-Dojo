import React, { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../motion'

interface ConfettiParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vRot: number
  spinPhase: number
  spinSpeed: number
  life: number
  maxLife: number
  color: string
  kind: 'petal' | 'ribbon' | 'spark'
}

const VICTORY_COLORS = ['#F4A2B2', '#FAD57B', '#D93829', '#2E7D5B', '#FFFDF8']

export const VictoryConfettiBurst: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion()) return

    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)

    const originX = rect.width * 0.5
    const originY = rect.height * 0.34

    const particles: ConfettiParticle[] = Array.from({ length: 75 }, (_, i) => {
      const spread = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45
      const speed = 3.2 + Math.random() * 6.8
      const kinds: ConfettiParticle['kind'][] = ['petal', 'ribbon', 'spark']
      const kind = kinds[i % kinds.length]
      return {
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed - 1.5,
        size: kind === 'spark' ? 2.4 + Math.random() * 2.2 : 5 + Math.random() * 5.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16,
        spinPhase: Math.random() * Math.PI * 2,
        spinSpeed: 0.08 + Math.random() * 0.1,
        life: 130 + Math.floor(Math.random() * 65),
        maxLife: 195,
        color: VICTORY_COLORS[Math.floor(Math.random() * VICTORY_COLORS.length)],
        kind,
      }
    })

    let rafId: number | null = null

    const tick = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        rafId = null
        return
      }

      ctx.save()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, rect.width, rect.height)

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.vx *= 0.985
        p.vy = p.vy * 0.985 + 0.14
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vRot
        p.spinPhase += p.spinSpeed
        p.life -= 1

        if (p.life <= 0 || p.y > rect.height + 24) {
          particles.splice(i, 1)
          continue
        }

        const fade = Math.min(1, p.life / 45)
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(p.spinPhase)), 1)
        ctx.globalAlpha = fade * 0.92
        ctx.fillStyle = p.color

        if (p.kind === 'spark') {
          ctx.shadowBlur = 8
          ctx.shadowColor = p.color
          ctx.beginPath()
          ctx.arc(0, 0, p.size, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'ribbon') {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7)
        } else {
          ctx.beginPath()
          ctx.moveTo(0, p.size)
          ctx.bezierCurveTo(-p.size * 0.7, p.size * 0.2, -p.size * 0.6, -p.size * 0.8, 0, -p.size)
          ctx.bezierCurveTo(p.size * 0.6, -p.size * 0.8, p.size * 0.7, p.size * 0.2, 0, p.size)
          ctx.fill()
        }

        ctx.restore()
      }

      ctx.restore()

      if (particles.length === 0) {
        rafId = null
        return
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      aria-hidden="true"
    />
  )
}
