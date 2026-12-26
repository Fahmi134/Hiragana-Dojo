// Pure Web Audio API game & UI sound synthesizer (no external MP3s required)

let audioCtx: AudioContext | null = null
let isMutedGlobal = false

export function setAudioMuted(muted: boolean): void {
  isMutedGlobal = muted
}

function getContext(): AudioContext | null {
  if (isMutedGlobal || typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

function playTone(
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.14,
  delay = 0
): void {
  const ctx = getContext()
  if (!ctx) return

  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freqStart, now)
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration)
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function playClick(): void {
  // Subtle wooden hyoshigi-like tap
  playTone(540, 380, 0.055, 'triangle', 0.08)
}

export function playBrushTap(): void {
  playTone(300, 220, 0.04, 'sine', 0.04)
}

export function playCorrect(): void {
  // Bright Japanese pentatonic chime
  playTone(523.25, 523.25, 0.12, 'triangle', 0.13, 0)
  playTone(659.25, 659.25, 0.12, 'triangle', 0.13, 0.08)
  playTone(783.99, 783.99, 0.22, 'sine', 0.14, 0.16)
}

export function playWrong(): void {
  playTone(210, 145, 0.18, 'sawtooth', 0.09, 0)
  playTone(165, 115, 0.24, 'sawtooth', 0.08, 0.13)
}

export function playTick(): void {
  playTone(880, 820, 0.04, 'square', 0.045)
}

export function playSlash(): void {
  const ctx = getContext()
  if (!ctx) return

  // Filtered white-noise sword whoosh + metallic ring
  const bufferSize = Math.floor(ctx.sampleRate * 0.18)
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize)
  }

  const noise = ctx.createBufferSource()
  noise.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1400, ctx.currentTime)
  filter.frequency.exponentialRampToValueAtTime(4200, ctx.currentTime + 0.16)
  filter.Q.value = 1.6

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.18, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)

  noise.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  noise.start()

  playTone(1180, 740, 0.14, 'sine', 0.09, 0.03)
}

export function playCritical(): void {
  playSlash()
  playTone(659.25, 659.25, 0.12, 'triangle', 0.15, 0.05)
  playTone(987.77, 987.77, 0.15, 'triangle', 0.15, 0.12)
  playTone(1318.51, 1318.51, 0.28, 'sine', 0.16, 0.19)
}

export function playHit(): void {
  playTone(150, 58, 0.22, 'sawtooth', 0.14, 0)
  playTone(110, 48, 0.24, 'triangle', 0.16, 0.05)
}

export function playLevelUp(): void {
  const notes = [523.25, 587.33, 783.99, 1046.5]
  notes.forEach((n, idx) => {
    playTone(n, n, 0.22, 'triangle', 0.13, idx * 0.09)
  })
}

export function playVictory(): void {
  const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5]
  melody.forEach((freq, idx) => {
    playTone(freq, freq, idx === melody.length - 1 ? 0.42 : 0.16, 'triangle', 0.14, idx * 0.1)
  })
}

export function playDefeat(): void {
  const notes = [392.0, 349.23, 311.13, 261.63]
  notes.forEach((freq, idx) => {
    playTone(freq, freq * 0.96, 0.26, 'sawtooth', 0.08, idx * 0.15)
  })
}
