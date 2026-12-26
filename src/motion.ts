import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

export type GsapTarget = Element | object | string | NodeListOf<Element> | Element[]

export interface GsapVars {
  [key: string]: unknown
}

export interface GsapTween {
  kill: () => void
}

export interface GsapTimeline {
  to: (target: GsapTarget, vars: GsapVars, position?: number | string) => GsapTimeline
  fromTo: (
    target: GsapTarget,
    fromVars: GsapVars,
    toVars: GsapVars,
    position?: number | string
  ) => GsapTimeline
  kill: () => void
}

export interface GsapContext {
  revert: () => void
}

export type QuickToFunc = (value: number, start?: number) => GsapTween

export interface GsapGlobal {
  to: (target: GsapTarget, vars: GsapVars) => GsapTween
  from: (target: GsapTarget, vars: GsapVars) => GsapTween
  fromTo: (target: GsapTarget, fromVars: GsapVars, toVars: GsapVars) => GsapTween
  set: (target: GsapTarget, vars: GsapVars) => GsapTween
  timeline: (vars?: GsapVars) => GsapTimeline
  context: (func: () => void, scope?: Element | RefObject<Element | null>) => GsapContext
  quickTo: (target: GsapTarget, property: string, vars?: GsapVars) => QuickToFunc
  killTweensOf: (target: GsapTarget) => void
}

declare global {
  interface Window {
    gsap?: GsapGlobal
  }
}

export function getGsap(): GsapGlobal | null {
  if (typeof window !== 'undefined' && window.gsap) {
    return window.gsap
  }
  return null
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches)
}

export function useSlidingIndicator(
  navRef: RefObject<HTMLElement | null>,
  pillRef: RefObject<HTMLDivElement | null>,
  activeId: string,
  axis: 'y' | 'x' = 'y'
): void {
  const initializedRef = useRef(false)

  useLayoutEffect(() => {
    const nav = navRef.current
    const pill = pillRef.current
    if (!nav || !pill) return

    const syncPill = (animate: boolean) => {
      const btn = nav.querySelector<HTMLElement>(`[data-nav-id="${activeId}"]`)
      if (!btn || btn.offsetWidth === 0 || btn.offsetHeight === 0) return

      const x = btn.offsetLeft
      const y = btn.offsetTop
      const width = btn.offsetWidth
      const height = btn.offsetHeight
      const gsap = getGsap()
      const reduced = prefersReducedMotion()

      if (gsap) {
        if (!animate || !initializedRef.current || reduced) {
          gsap.set(pill, { x, y, width, height, opacity: 1 })
        } else {
          gsap.to(pill, {
            x,
            y,
            width,
            height,
            opacity: 1,
            duration: 0.44,
            ease: 'power3.out',
            overwrite: 'auto',
          })
        }
      } else {
        pill.style.transition =
          animate && initializedRef.current && !reduced
            ? 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), width 0.35s ease, height 0.35s ease'
            : 'none'
        pill.style.width = `${width}px`
        pill.style.height = `${height}px`
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`
        pill.style.opacity = '1'
      }
      initializedRef.current = true
    }

    syncPill(true)

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      syncPill(false)
    })
    observer.observe(nav)

    return () => {
      observer.disconnect()
    }
  }, [navRef, pillRef, activeId, axis])
}

export function usePageTransition(
  stageRef: RefObject<HTMLDivElement | null>,
  activeKey: string
): void {
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const gsap = getGsap()
    if (!gsap || prefersReducedMotion()) {
      stage.style.opacity = '1'
      stage.style.transform = ''
      return
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        stage,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.38,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          overwrite: 'auto',
        }
      )
    }, stageRef)

    return () => ctx.revert()
  }, [stageRef, activeKey])
}

export function useStaggerReveal(
  containerRef: RefObject<HTMLElement | null>,
  selector: string,
  triggerKey: string | number
): void {
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const items = container.querySelectorAll<HTMLElement>(selector)
    if (items.length === 0) return

    const gsap = getGsap()
    if (!gsap || prefersReducedMotion()) {
      items.forEach((el) => {
        el.style.opacity = '1'
        el.style.transform = ''
      })
      return
    }

    const ctx = gsap.context(() => {
      const targets = container.querySelectorAll<HTMLElement>(selector)
      if (targets.length === 0) return
      gsap.fromTo(
        targets,
        { opacity: 0, y: 16, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.46,
          stagger: 0.04,
          ease: 'back.out(1.4)',
          clearProps: 'transform,opacity',
          overwrite: 'auto',
        }
      )
    }, containerRef)

    return () => ctx.revert()
  }, [containerRef, selector, triggerKey])
}

interface TiltCtrl {
  rx: QuickToFunc
  ry: QuickToFunc
  y: QuickToFunc
}

interface MagCtrl {
  x: QuickToFunc
  y: QuickToFunc
}

export function useDojoInteractiveEffects(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const tiltMap = new WeakMap<HTMLElement, TiltCtrl>()
    const magMap = new WeakMap<HTMLElement, MagCtrl>()

    let activeTiltEl: HTMLElement | null = null
    let activeMagEl: HTMLElement | null = null

    const getTiltCtrl = (el: HTMLElement): TiltCtrl | null => {
      const gsap = getGsap()
      if (!gsap) return null
      let ctrl = tiltMap.get(el)
      if (!ctrl) {
        gsap.set(el, { transformPerspective: 850 })
        ctrl = {
          rx: gsap.quickTo(el, 'rotationX', { duration: 0.32, ease: 'power3.out' }),
          ry: gsap.quickTo(el, 'rotationY', { duration: 0.32, ease: 'power3.out' }),
          y: gsap.quickTo(el, 'y', { duration: 0.32, ease: 'power3.out' }),
        }
        tiltMap.set(el, ctrl)
      }
      return ctrl
    }

    const resetTilt = (el: HTMLElement) => {
      const ctrl = tiltMap.get(el)
      if (ctrl) {
        ctrl.rx(0)
        ctrl.ry(0)
        ctrl.y(0)
      }
      el.style.setProperty('--glare-opacity', '0')
      el.style.removeProperty('--tilt-shadow-x')
      el.style.removeProperty('--tilt-shadow-y')
    }

    const getMagCtrl = (el: HTMLElement): MagCtrl | null => {
      const gsap = getGsap()
      if (!gsap) return null
      let ctrl = magMap.get(el)
      if (!ctrl) {
        ctrl = {
          x: gsap.quickTo(el, 'x', { duration: 0.32, ease: 'power3.out' }),
          y: gsap.quickTo(el, 'y', { duration: 0.32, ease: 'power3.out' }),
        }
        magMap.set(el, ctrl)
      }
      return ctrl
    }

    const resetMag = (el: HTMLElement) => {
      const gsap = getGsap()
      if (gsap) {
        gsap.to(el, {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration: 0.5,
          ease: 'elastic.out(1, 0.45)',
          overwrite: 'auto',
        })
      } else {
        el.style.transform = ''
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      const fine = isFinePointer() && !prefersReducedMotion()

      const tiltEl = target?.closest<HTMLElement>('[data-tilt-card]') ?? null
      if (activeTiltEl && activeTiltEl !== tiltEl) {
        resetTilt(activeTiltEl)
      }
      activeTiltEl = tiltEl

      if (tiltEl && fine) {
        const rect = tiltEl.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const px = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5))
          const py = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5))
          const ctrl = getTiltCtrl(tiltEl)
          if (ctrl) {
            ctrl.rx(-py * 14)
            ctrl.ry(px * 14)
            ctrl.y(-3)
          }
          tiltEl.style.setProperty('--glare-x', `${(px + 0.5) * 100}%`)
          tiltEl.style.setProperty('--glare-y', `${(py + 0.5) * 100}%`)
          tiltEl.style.setProperty('--glare-opacity', '1')
          tiltEl.style.setProperty('--tilt-shadow-x', `${(-px * 14).toFixed(1)}px`)
          tiltEl.style.setProperty('--tilt-shadow-y', `${(12 - py * 10).toFixed(1)}px`)
        }
      }

      const magEl = target?.closest<HTMLElement>('[data-magnetic]') ?? null
      if (activeMagEl && activeMagEl !== magEl) {
        resetMag(activeMagEl)
      }
      activeMagEl = magEl

      if (magEl && fine && !(magEl as HTMLButtonElement).disabled) {
        const rect = magEl.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const relX = (e.clientX - rect.left) / rect.width - 0.5
          const relY = (e.clientY - rect.top) / rect.height - 0.5
          const dx = Math.max(-6, Math.min(6, relX * 14))
          const dy = Math.max(-4, Math.min(4, relY * 10))
          const ctrl = getMagCtrl(magEl)
          if (ctrl) {
            ctrl.x(dx)
            ctrl.y(dy)
          }
        }
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion()) return
      const target = e.target as HTMLElement | null
      const magEl = target?.closest<HTMLElement>('[data-magnetic]') ?? null
      if (!magEl || (magEl as HTMLButtonElement).disabled) return

      const gsap = getGsap()
      if (gsap) {
        gsap.to(magEl, {
          scaleX: 1.05,
          scaleY: 0.92,
          duration: 0.09,
          ease: 'power2.out',
          overwrite: 'auto',
        })
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      if (prefersReducedMotion()) return
      const target = e.target as HTMLElement | null
      const magEl = target?.closest<HTMLElement>('[data-magnetic]') ?? activeMagEl
      if (!magEl || (magEl as HTMLButtonElement).disabled) return

      const gsap = getGsap()
      if (gsap) {
        gsap.to(magEl, {
          scaleX: 1,
          scaleY: 1,
          duration: 0.48,
          ease: 'elastic.out(1.15, 0.4)',
          overwrite: 'auto',
        })
      }
    }

    const onRootLeave = () => {
      if (activeTiltEl) {
        resetTilt(activeTiltEl)
        activeTiltEl = null
      }
      if (activeMagEl) {
        resetMag(activeMagEl)
        activeMagEl = null
      }
    }

    root.addEventListener('pointermove', onPointerMove, { passive: true })
    root.addEventListener('pointerdown', onPointerDown, { passive: true })
    root.addEventListener('pointerup', onPointerUp, { passive: true })
    root.addEventListener('pointercancel', onPointerUp, { passive: true })
    root.addEventListener('pointerleave', onRootLeave)

    return () => {
      root.removeEventListener('pointermove', onPointerMove)
      root.removeEventListener('pointerdown', onPointerDown)
      root.removeEventListener('pointerup', onPointerUp)
      root.removeEventListener('pointercancel', onPointerUp)
      root.removeEventListener('pointerleave', onRootLeave)
      if (activeTiltEl) resetTilt(activeTiltEl)
      if (activeMagEl) resetMag(activeMagEl)
    }
  }, [rootRef])
}

export function useCountUp(
  spanRef: RefObject<HTMLSpanElement | null>,
  targetValue: number
): void {
  const prevValueRef = useRef(targetValue)

  useEffect(() => {
    const el = spanRef.current
    if (!el) return

    const gsap = getGsap()
    const startVal = prevValueRef.current
    prevValueRef.current = targetValue

    if (!gsap || prefersReducedMotion() || startVal === targetValue) {
      el.textContent = String(targetValue)
      return
    }

    const proxy = { val: startVal }
    const tween = gsap.to(proxy, {
      val: targetValue,
      duration: 0.7,
      ease: 'power3.out',
      onUpdate: () => {
        el.textContent = String(Math.round(proxy.val))
      },
      onComplete: () => {
        el.textContent = String(targetValue)
      },
    })

    return () => tween.kill()
  }, [spanRef, targetValue])
}

export function useElasticBar(
  barRef: RefObject<HTMLDivElement | null>,
  percent: number
): void {
  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const clamped = Math.max(0, Math.min(100, percent))
    const gsap = getGsap()

    if (!gsap || prefersReducedMotion()) {
      bar.style.transformOrigin = '0% 50%'
      bar.style.transform = `scaleX(${clamped / 100})`
      return
    }

    gsap.set(bar, { transformOrigin: '0% 50%' })
    const tween = gsap.to(bar, {
      scaleX: clamped / 100,
      duration: 0.85,
      ease: 'elastic.out(1, 0.6)',
      overwrite: 'auto',
    })

    return () => tween.kill()
  }, [barRef, percent])
}

export interface PlayerAttackMotionParams {
  catEl: HTMLElement | null
  samuraiEl: HTMLElement | null
  arenaEl: HTMLElement | null
  hpBarEl: HTMLElement | null
  hpGhostEl: HTMLElement | null
  nextHpPct: number
  isCrit: boolean
}

export function animatePlayerAttack(params: PlayerAttackMotionParams): { kill: () => void } | null {
  const { catEl, samuraiEl, arenaEl, hpBarEl, hpGhostEl, nextHpPct, isCrit } = params
  const gsap = getGsap()

  if (!gsap || prefersReducedMotion()) {
    if (hpBarEl) hpBarEl.style.width = `${nextHpPct}%`
    if (hpGhostEl) hpGhostEl.style.width = `${nextHpPct}%`
    return null
  }

  const tl = gsap.timeline()

  if (catEl) {
    tl.to(catEl, {
      x: -12,
      scaleX: 0.93,
      scaleY: 1.06,
      duration: 0.09,
      ease: 'power2.out',
    })
      .to(catEl, {
        x: 72,
        y: -8,
        rotation: 6,
        scaleX: 1.1,
        scaleY: 0.92,
        duration: 0.16,
        ease: 'power3.out',
      })
      .to(catEl, {
        x: 0,
        y: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        duration: 0.34,
        delay: 0.06,
        ease: 'back.out(1.4)',
        clearProps: 'transform',
      })
  }

  if (samuraiEl) {
    tl.fromTo(
      samuraiEl,
      { x: 16, rotation: 7, filter: 'brightness(2.3)' },
      {
        x: 0,
        rotation: 0,
        filter: 'brightness(1)',
        duration: 0.42,
        ease: 'elastic.out(1, 0.35)',
        clearProps: 'transform,filter',
      },
      0.18
    )
  }

  if (arenaEl) {
    const mag = isCrit ? 9 : 5
    tl.to(arenaEl, { x: -mag, y: mag * 0.5, duration: 0.045 }, 0.18)
      .to(arenaEl, { x: mag, y: -mag * 0.5, duration: 0.045 })
      .to(arenaEl, { x: -mag * 0.7, y: -mag * 0.4, duration: 0.045 })
      .to(arenaEl, { x: mag * 0.7, y: mag * 0.4, duration: 0.045 })
      .to(arenaEl, { x: -mag * 0.4, y: 2, duration: 0.045 })
      .to(arenaEl, { x: 0, y: 0, duration: 0.06, clearProps: 'transform' })
  }

  if (hpBarEl) {
    tl.to(
      hpBarEl,
      {
        width: `${nextHpPct}%`,
        duration: 0.18,
        ease: 'power2.out',
      },
      0.18
    )
  }

  if (hpGhostEl) {
    tl.to(
      hpGhostEl,
      {
        width: `${nextHpPct}%`,
        duration: 0.62,
        delay: 0.34,
        ease: 'power3.out',
      },
      0.18
    )
  }

  return { kill: () => tl.kill() }
}

export interface SamuraiCounterMotionParams {
  samuraiEl: HTMLElement | null
  catEl: HTMLElement | null
  arenaEl: HTMLElement | null
  vignetteEl: HTMLElement | null
  hpBarEl: HTMLElement | null
  hpGhostEl: HTMLElement | null
  nextHpPct: number
}

export function animateSamuraiCounter(
  params: SamuraiCounterMotionParams
): { kill: () => void } | null {
  const { samuraiEl, catEl, arenaEl, vignetteEl, hpBarEl, hpGhostEl, nextHpPct } = params
  const gsap = getGsap()

  if (!gsap || prefersReducedMotion()) {
    if (hpBarEl) hpBarEl.style.width = `${nextHpPct}%`
    if (hpGhostEl) hpGhostEl.style.width = `${nextHpPct}%`
    return null
  }

  const tl = gsap.timeline()

  if (samuraiEl) {
    tl.to(samuraiEl, {
      x: 12,
      scaleX: 0.93,
      scaleY: 1.06,
      duration: 0.09,
      ease: 'power2.out',
    })
      .to(samuraiEl, {
        x: -72,
        y: -7,
        rotation: -6,
        scaleX: 1.1,
        scaleY: 0.92,
        duration: 0.16,
        ease: 'power3.out',
      })
      .to(samuraiEl, {
        x: 0,
        y: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        duration: 0.36,
        delay: 0.06,
        ease: 'back.out(1.4)',
        clearProps: 'transform',
      })
  }

  if (catEl) {
    tl.fromTo(
      catEl,
      { x: -14, rotation: -6, filter: 'brightness(2.1)' },
      {
        x: 0,
        rotation: 0,
        filter: 'brightness(1)',
        duration: 0.42,
        ease: 'elastic.out(1, 0.35)',
        clearProps: 'transform,filter',
      },
      0.18
    )
  }

  if (arenaEl) {
    tl.to(arenaEl, { x: 5, y: -3, duration: 0.045 }, 0.18)
      .to(arenaEl, { x: -5, y: 3, duration: 0.045 })
      .to(arenaEl, { x: 3, y: -2, duration: 0.045 })
      .to(arenaEl, { x: -3, y: 2, duration: 0.045 })
      .to(arenaEl, { x: 0, y: 0, duration: 0.06, clearProps: 'transform' })
  }

  if (vignetteEl) {
    tl.fromTo(
      vignetteEl,
      { opacity: 0 },
      { opacity: 0.95, duration: 0.14, ease: 'power2.out' },
      0.16
    ).to(vignetteEl, { opacity: 0, duration: 0.42, ease: 'power2.inOut' })
  }

  if (hpBarEl) {
    tl.to(
      hpBarEl,
      {
        width: `${nextHpPct}%`,
        duration: 0.18,
        ease: 'power2.out',
      },
      0.18
    )
  }

  if (hpGhostEl) {
    tl.to(
      hpGhostEl,
      {
        width: `${nextHpPct}%`,
        duration: 0.62,
        delay: 0.34,
        ease: 'power3.out',
      },
      0.18
    )
  }

  return { kill: () => tl.kill() }
}
