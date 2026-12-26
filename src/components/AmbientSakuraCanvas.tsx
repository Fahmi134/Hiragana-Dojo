import React, { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../motion'

interface AmbientPetal {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  depth: number
  rot: number
  vRot: number
  flipPhase: number
  flipSpeed: number
  alpha: number
  swayPhase: number
  color: string
}

const PETAL_COLORS = ['#F4A2B2', '#F9C6CF', '#FAD6DC', '#F5B5C3']

export const AmbientSakuraCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion()) return

    let rafId: number | null = null
    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(2, window.devicePixelRatio || 1)

    const targetCount = width >= 768 ? 22 : 12

    const createPetal = (randomY: boolean): AmbientPetal => {
      const depth = 0.4 + Math.random() * 0.75
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -20 - Math.random() * 40,
        vx: 0.18 + Math.random() * 0.35,
        vy: 0.45 + Math.random() * 0.65 * depth,
        size: 5 + Math.random() * 6 * depth,
        depth,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.025,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 0.025 + Math.random() * 0.03,
        alpha: 0.16 + Math.random() * 0.18,
        swayPhase: Math.random() * Math.PI * 2,
        color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
      }
    }

    const petals: AmbientPetal[] = Array.from({ length: targetCount }, () =>
      createPetal(true)
    )

    const cursor = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      normX: 0,
      normY: 0,
      active: false,
    }

    let parallaxX = 0
    let parallaxY = 0

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    resize()

    const onPointerMove = (e: PointerEvent) => {
      if (cursor.active) {
        cursor.vx = Math.max(-18, Math.min(18, e.clientX - cursor.x))
        cursor.vy = Math.max(-18, Math.min(18, e.clientY - cursor.y))
      }
      cursor.x = e.clientX
      cursor.y = e.clientY
      cursor.normX = width > 0 ? e.clientX / width - 0.5 : 0
      cursor.normY = height > 0 ? e.clientY / height - 0.5 : 0
      cursor.active = true
    }

    const onPointerLeave = () => {
      cursor.active = false
      cursor.vx = 0
      cursor.vy = 0
    }

    const drawPetal = (ctx: CanvasRenderingContext2D, p: AmbientPetal, px: number, py: number) => {
      const flipScale = 0.35 + 0.65 * Math.abs(Math.cos(p.flipPhase))
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(p.rot)
      ctx.scale(flipScale, 1)
      ctx.globalAlpha = p.alpha
      ctx.fillStyle = p.color

      ctx.beginPath()
      ctx.moveTo(0, p.size)
      ctx.bezierCurveTo(
        -p.size * 0.72,
        p.size * 0.2,
        -p.size * 0.62,
        -p.size * 0.85,
        0,
        -p.size
      )
      ctx.bezierCurveTo(
        p.size * 0.62,
        -p.size * 0.85,
        p.size * 0.72,
        p.size * 0.2,
        0,
        p.size
      )
      ctx.fill()
      ctx.restore()
    }

    const tick = () => {
      if (document.hidden) {
        rafId = null
        return
      }

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        rafId = null
        return
      }

      parallaxX += (cursor.normX * 12 - parallaxX) * 0.05
      parallaxY += (cursor.normY * 12 - parallaxY) * 0.05
      cursor.vx *= 0.86
      cursor.vy *= 0.86

      ctx.save()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i]
        p.swayPhase += 0.02
        p.flipPhase += p.flipSpeed
        p.rot += p.vRot

        const baseVx = 0.16 + Math.sin(p.swayPhase) * 0.22
        p.vx += (baseVx - p.vx) * 0.03
        p.vy += (0.45 + 0.5 * p.depth - p.vy) * 0.03

        if (cursor.active) {
          const dx = p.x + parallaxX * p.depth - cursor.x
          const dy = p.y + parallaxY * p.depth - cursor.y
          const dist = Math.hypot(dx, dy)
          if (dist < 135 && dist > 0.5) {
            const force = (1 - dist / 135) * 0.95
            p.vx += (dx / dist) * force + cursor.vx * 0.035 * force
            p.vy += (dy / dist) * force + cursor.vy * 0.035 * force
            p.vRot += (cursor.vx * 0.002 - p.vRot) * 0.1
          }
        }

        p.x += p.vx
        p.y += p.vy

        if (p.y > height + 30) {
          petals[i] = createPetal(false)
          continue
        }
        if (p.x > width + 30) p.x = -20
        if (p.x < -30) p.x = width + 20

        drawPetal(ctx, p, p.x + parallaxX * p.depth, p.y + parallaxY * p.depth)
      }

      ctx.restore()
      rafId = requestAnimationFrame(tick)
    }

    const onVisibilityChange = () => {
      if (!document.hidden && rafId === null) {
        rafId = requestAnimationFrame(tick)
      }
    }

    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerleave', onPointerLeave)
    document.addEventListener('visibilitychange', onVisibilityChange)

    rafId = requestAnimationFrame(tick)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="ambient-sakura-canvas fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  )
}
