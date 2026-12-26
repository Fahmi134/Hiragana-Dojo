import type { KanaItem } from '../types/hiragana'

export interface TtsSupportStatus {
  supported: boolean
  hasJapaneseVoice: boolean
  voiceName: string | null
}

let cachedVoices: SpeechSynthesisVoice[] = []

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return []
  }
  const voices = window.speechSynthesis.getVoices()
  if (voices.length > 0) {
    cachedVoices = voices
  }
  return cachedVoices
}

export function pickJapaneseVoice(): SpeechSynthesisVoice | null {
  const voices = refreshVoices()
  if (voices.length === 0) return null

  const exactJa = voices.filter((v) => v.lang.toLowerCase().startsWith('ja'))
  if (exactJa.length === 0) return null

  const preferred = exactJa.find((v) =>
    /google|nanami|keita|kyoko|otoya|haruka|ayumi|sayaka|natural/i.test(v.name)
  )
  return preferred ?? exactJa[0]
}

export function getTtsSupportStatus(): TtsSupportStatus {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, hasJapaneseVoice: false, voiceName: null }
  }
  const voice = pickJapaneseVoice()
  return {
    supported: true,
    hasJapaneseVoice: Boolean(voice),
    voiceName: voice ? voice.name : null,
  }
}

export function subscribeVoicesChanged(callback: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {}
  }
  const handler = () => {
    refreshVoices()
    callback()
  }
  window.speechSynthesis.addEventListener('voiceschanged', handler)
  return () => {
    window.speechSynthesis.removeEventListener('voiceschanged', handler)
  }
}

export function cancelJapaneseSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export function speakJapanese(
  text: string,
  rate: 1.0 | 0.7 = 1.0,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.()
    return false
  }

  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'ja-JP'
    utterance.rate = rate
    utterance.pitch = 1.0

    const voice = pickJapaneseVoice()
    if (voice) {
      utterance.voice = voice
    }

    utterance.onstart = () => onStart?.()
    utterance.onend = () => onEnd?.()
    utterance.onerror = () => onEnd?.()

    window.speechSynthesis.speak(utterance)
    return Boolean(voice) || refreshVoices().length === 0
  } catch {
    onEnd?.()
    return false
  }
}

export function katakanaToHiragana(input: string): string {
  return input.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  )
}

export function normalizeJapaneseTranscript(input: string): string {
  return katakanaToHiragana(input)
    .toLowerCase()
    .replace(/[\s。、．，！？!?,.'"`ー-]/g, '')
    .trim()
}

export interface SpeechRecognitionMatch {
  matched: boolean
  transcript: string
  allAlternatives: string[]
  matchReason: string
}

export function evaluateSpokenMatch(
  alternatives: string[],
  target: KanaItem
): SpeechRecognitionMatch {
  const cleanedAlts = alternatives.map((a) => normalizeJapaneseTranscript(a)).filter(Boolean)
  const rawDisplay = alternatives[0] ?? ''

  const targetChar = normalizeJapaneseTranscript(target.char)
  const targetWord = normalizeJapaneseTranscript(target.exampleWord.kana)
  const targetRomaji = target.romaji.split(' ')[0].toLowerCase()
  const aliases = (target.speechAliases ?? []).map((a) => normalizeJapaneseTranscript(a))

  for (const alt of cleanedAlts) {
    if (
      alt === targetChar ||
      alt.includes(targetWord) ||
      alt === targetRomaji ||
      aliases.some((alias) => alias && alt === alias)
    ) {
      return {
        matched: true,
        transcript: rawDisplay,
        allAlternatives: alternatives,
        matchReason: alt.includes(targetWord)
          ? `Cocok dengan kosakata contoh "${target.exampleWord.kana}"!`
          : `Pelafalan "${target.char}" (${target.romaji}) terdeteksi tepat!`,
      }
    }
    if (alt.length <= 2 && alt === targetChar) {
      return {
        matched: true,
        transcript: rawDisplay,
        allAlternatives: alternatives,
        matchReason: `Bunyi "${target.char}" terdengar jelas!`,
      }
    }
  }

  return {
    matched: false,
    transcript: rawDisplay,
    allAlternatives: alternatives,
    matchReason: rawDisplay
      ? `Terdengar "${rawDisplay}", coba ucapkan "${target.char}" atau kata "${target.exampleWord.kana} (${target.exampleWord.romaji})".`
      : 'Suara belum tertangkap jelas, coba dekatkan mikrofon dan ulangi.',
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  results: {
    length: number
    [index: number]: SpeechRecognitionResultLike
  }
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstanceLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor())
}

export function mapSpeechErrorToIndonesian(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser lalu coba lagi.'
    case 'no-speech':
      return 'Tidak ada suara yang terdeteksi. Coba ucapkan lebih jelas dan dekat ke mikrofon.'
    case 'audio-capture':
      return 'Mikrofon tidak ditemukan pada perangkat ini.'
    case 'network':
      return 'Pengenalan suara memerlukan koneksi internet yang stabil pada browser ini.'
    case 'aborted':
      return 'Perekaman suara dibatalkan.'
    default:
      return 'Gagal memproses rekaman suara. Pastikan browser mendukung pengenalan suara Jepang.'
  }
}

export function startJapaneseSpeechRecognition(callbacks: {
  onInterim?: (text: string) => void
  onResult: (alternatives: string[]) => void
  onError: (friendlyMessage: string) => void
  onEnd?: () => void
}): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor()
  if (!Ctor) {
    callbacks.onError(
      'Browser ini belum mendukung Web Speech API (SpeechRecognition). Gunakan Chrome/Edge terbaru atau lanjutkan dengan mode latihan mandiri.'
    )
    callbacks.onEnd?.()
    return null
  }

  try {
    const recognition = new Ctor()
    recognition.lang = 'ja-JP'
    recognition.interimResults = true
    recognition.maxAlternatives = 5
    recognition.continuous = false

    let finished = false
    let cancelled = false

    recognition.onresult = (event) => {
      if (cancelled) return
      const lastIdx = event.results.length - 1
      if (lastIdx < 0) return
      const result = event.results[lastIdx]
      const alternatives: string[] = []
      for (let i = 0; i < result.length; i++) {
        alternatives.push(result[i].transcript)
      }
      if (result.isFinal) {
        finished = true
        callbacks.onResult(alternatives)
      } else if (alternatives[0]) {
        callbacks.onInterim?.(alternatives[0])
      }
    }

    recognition.onerror = (event) => {
      if (cancelled) return
      finished = true
      callbacks.onError(mapSpeechErrorToIndonesian(event.error))
    }

    recognition.onend = () => {
      if (cancelled) return
      if (!finished) {
        callbacks.onError(
          'Sesi perekaman berakhir sebelum hasil final diterima. Coba ucapkan segera setelah menekan Rekam.'
        )
      }
      callbacks.onEnd?.()
    }

    recognition.start()

    return () => {
      cancelled = true
      try {
        recognition.abort()
      } catch {
        try {
          recognition.stop()
        } catch {
          // Ignore stop/abort errors if already closed
        }
      }
    }
  } catch {
    callbacks.onError('Tidak dapat memulai mikrofon pada browser ini.')
    callbacks.onEnd?.()
    return null
  }
}
