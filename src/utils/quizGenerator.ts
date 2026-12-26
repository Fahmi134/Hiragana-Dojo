import {
  KANA_BY_CHAR,
  getCompoundsUpTo,
  getCumulativeKanaUpTo,
  getKanaForLevel,
  getNormalizedRomaji,
  splitKanaWordTokens,
} from '../data/hiraganaData'
import type { KanaItem, QuizQuestion, VocabCompound } from '../types/hiragana'

function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

// Homophone-normalized sound key so じ/ぢ, ず/づ, and を/お are recognized as identical pronunciations
export function getPronunciationKey(kanaWord: string): string {
  return splitKanaWordTokens(kanaWord)
    .map((tok) => {
      if (tok === 'ぢ') return 'ji'
      if (tok === 'づ') return 'zu'
      if (tok === 'を') return 'o'
      const item = KANA_BY_CHAR[tok]
      return item ? getNormalizedRomaji(item) : tok
    })
    .join('')
}

function pickWeightedCompound(compounds: VocabCompound[], levelId: number): VocabCompound {
  const currentLevelWords = compounds.filter((w) => w.minLevelId === levelId)
  if (currentLevelWords.length > 0 && Math.random() < 0.7) {
    return pickRandom(currentLevelWords)
  }
  return pickRandom(compounds)
}

function buildSyntheticCombo(
  pool: KanaItem[],
  focusPool: KanaItem[],
  length: number
): { kana: string; romaji: string; relatedIds: string[] } {
  const chosen: KanaItem[] = [pickRandom(focusPool)]

  while (chosen.length < length) {
    chosen.push(pickRandom(pool))
  }

  const ordered = shuffle(chosen)
  if (ordered[0].char === 'ん' && ordered.length > 1) {
    const nonNIdx = ordered.findIndex((k) => k.char !== 'ん')
    if (nonNIdx > 0) {
      ;[ordered[0], ordered[nonNIdx]] = [ordered[nonNIdx], ordered[0]]
    }
  }

  return {
    kana: ordered.map((k) => k.char).join(''),
    romaji: ordered.map((k) => getNormalizedRomaji(k)).join(''),
    relatedIds: Array.from(new Set(ordered.map((k) => k.id))),
  }
}

function mutateRomajiDistractors(
  targetKana: string,
  targetRomaji: string,
  pool: KanaItem[],
  count: number
): string[] {
  const distractors = new Set<string>()
  const tokens = splitKanaWordTokens(targetKana)

  let guard = 0
  while (distractors.size < count && guard < 80) {
    guard++
    const mutated = tokens.map((ch) => {
      const item = KANA_BY_CHAR[ch]
      if (!item) return ch
      if (Math.random() < 0.55 && item.lookalikes.length > 0) {
        const lk = KANA_BY_CHAR[pickRandom(item.lookalikes)]
        if (lk && lk.levelId <= pool[pool.length - 1].levelId) {
          return getNormalizedRomaji(lk)
        }
      }
      if (Math.random() < 0.45) {
        return getNormalizedRomaji(pickRandom(pool))
      }
      return getNormalizedRomaji(item)
    })
    const joined = mutated.join('')
    if (joined && joined !== targetRomaji) {
      distractors.add(joined)
    }
  }

  const vowels = ['a', 'i', 'u', 'e', 'o']
  while (distractors.size < count) {
    const chars = targetRomaji.split('')
    const idx = Math.floor(Math.random() * chars.length)
    chars[idx] = pickRandom(vowels)
    const candidate = chars.join('')
    if (candidate !== targetRomaji) {
      distractors.add(candidate)
    }
  }

  return Array.from(distractors).slice(0, count)
}

function mutateKanaLookalikeDistractors(
  targetWord: string,
  pool: KanaItem[],
  count: number,
  avoidSamePronunciation = true
): string[] {
  const distractors = new Set<string>()
  const usedProns = new Set<string>([getPronunciationKey(targetWord)])
  const tokens = splitKanaWordTokens(targetWord)
  const maxLvl = Math.max(...pool.map((p) => p.levelId))

  let guard = 0
  while (distractors.size < count && guard < 140) {
    guard++
    const replaceIdx = Math.floor(Math.random() * tokens.length)
    const candidateTokens = [...tokens]
    const orig = KANA_BY_CHAR[tokens[replaceIdx]]
    const origLen = Array.from(tokens[replaceIdx]).length

    let replacementChar = ''
    if (orig && orig.lookalikes.length > 0 && Math.random() < 0.72) {
      const validLookalikes = orig.lookalikes.filter((lk) => {
        const lkItem = KANA_BY_CHAR[lk]
        return (
          lkItem &&
          lkItem.levelId <= maxLvl &&
          Array.from(lkItem.char).length === origLen
        )
      })
      if (validLookalikes.length > 0) {
        replacementChar = pickRandom(validLookalikes)
      }
    }

    if (!replacementChar) {
      const sameLenPool = pool.filter((p) => Array.from(p.char).length === origLen)
      replacementChar = pickRandom(sameLenPool.length > 0 ? sameLenPool : pool).char
    }

    if (replaceIdx === 0 && replacementChar === 'ん' && tokens.length > 1) {
      continue
    }

    candidateTokens[replaceIdx] = replacementChar
    const combined = candidateTokens.join('')
    const candPron = getPronunciationKey(combined)
    if (
      combined !== targetWord &&
      (!avoidSamePronunciation || !usedProns.has(candPron))
    ) {
      distractors.add(combined)
      usedProns.add(candPron)
    }
  }

  let fallbackGuard = 0
  while (distractors.size < count && fallbackGuard < 120) {
    fallbackGuard++
    const fallback = tokens
      .map((t, idx) => {
        const len = Array.from(t).length
        const sameLen = pool.filter(
          (p) =>
            Array.from(p.char).length === len &&
            (idx > 0 || tokens.length === 1 || p.char !== 'ん')
        )
        return pickRandom(sameLen.length > 0 ? sameLen : pool).char
      })
      .join('')
    const fbPron = getPronunciationKey(fallback)
    if (
      fallback !== targetWord &&
      (!avoidSamePronunciation || !usedProns.has(fbPron))
    ) {
      distractors.add(fallback)
      usedProns.add(fbPron)
    }
  }

  return Array.from(distractors).slice(0, count)
}

// Generate exactly 30 challenging cumulative questions for a given level
export function generateLevelQuiz(levelId: number): QuizQuestion[] {
  const focusPool = getKanaForLevel(levelId)
  const cumulativePool = getCumulativeKanaUpTo(levelId)
  const compounds = getCompoundsUpTo(levelId)
  const usedTargets = new Set<string>()

  const plan: Array<QuizQuestion['type']> = shuffle([
    ...Array(8).fill('combo-romaji'),
    ...Array(6).fill('audio-only'),
    ...Array(6).fill('lookalike'),
    ...Array(4).fill('type-romaji'),
    ...Array(6).fill('mini-write'),
  ])

  const questions: QuizQuestion[] = plan.map((qType, idx) => {
    const qId = `q-${levelId}-${idx}-${Math.random().toString(36).slice(2, 7)}`

    if (qType === 'combo-romaji') {
      let targetKana = ''
      let targetRomaji = ''
      let meaningHint = ''
      let relatedIds: string[] = []

      for (let attempt = 0; attempt < 15; attempt++) {
        const useRealCompound = compounds.length > 0 && Math.random() < 0.6
        if (useRealCompound) {
          const picked = pickWeightedCompound(compounds, levelId)
          targetKana = picked.kana
          targetRomaji = picked.romaji
          meaningHint = `Kosakata asli Jepang yang berarti "${picked.meaning}".`
          relatedIds = Array.from(new Set(splitKanaWordTokens(picked.kana)))
        } else {
          const len = Math.random() < 0.45 ? 2 : Math.random() < 0.8 ? 3 : 4
          const syn = buildSyntheticCombo(cumulativePool, focusPool, len)
          targetKana = syn.kana
          targetRomaji = syn.romaji
          meaningHint = 'Kombinasi acak huruf dari level ini dan level sebelumnya.'
          relatedIds = syn.relatedIds
        }
        if (!usedTargets.has(`combo:${targetKana}`)) break
      }
      usedTargets.add(`combo:${targetKana}`)

      const wrongs = mutateRomajiDistractors(targetKana, targetRomaji, cumulativePool, 3)
      const options = shuffle([targetRomaji, ...wrongs]).map((val) => ({
        id: val,
        label: val,
      }))

      return {
        id: qId,
        index: idx + 1,
        type: 'combo-romaji',
        promptTitle: 'Baca kombinasi Hiragana berikut:',
        promptSubtitle: 'Pilih pelafalan romaji yang paling tepat.',
        targetKana,
        targetRomaji,
        audioText: targetKana,
        options,
        correctAnswer: targetRomaji,
        explanation: `"${targetKana}" dibaca "${targetRomaji}". ${meaningHint}`,
        relatedKanaIds: relatedIds,
        timeLimitSeconds: 13,
      }
    }

    if (qType === 'audio-only') {
      let targetKana = ''
      let targetRomaji = ''
      let extraDesc = ''
      let relatedIds: string[] = []

      for (let attempt = 0; attempt < 15; attempt++) {
        const useWord = compounds.length > 0 && Math.random() < 0.65
        if (useWord) {
          const picked = pickWeightedCompound(compounds, levelId)
          targetKana = picked.kana
          targetRomaji = picked.romaji
          extraDesc = ` (${picked.romaji} — ${picked.meaning})`
          relatedIds = Array.from(new Set(splitKanaWordTokens(picked.kana)))
        } else {
          const syn = buildSyntheticCombo(cumulativePool, focusPool, 2)
          targetKana = syn.kana
          targetRomaji = syn.romaji
          extraDesc = ` (${syn.romaji})`
          relatedIds = syn.relatedIds
        }
        if (!usedTargets.has(`audio:${targetKana}`)) break
      }
      usedTargets.add(`audio:${targetKana}`)

      const wrongs = mutateKanaLookalikeDistractors(
        targetKana,
        cumulativePool,
        3,
        true
      )
      const options = shuffle([targetKana, ...wrongs]).map((val) => ({
        id: val,
        label: val,
      }))

      return {
        id: qId,
        index: idx + 1,
        type: 'audio-only',
        promptTitle: 'Dengarkan audio dengan saksama!',
        promptSubtitle: 'Pilih penulisan Hiragana yang sesuai dengan suara (tanpa melihat teks).',
        targetKana,
        targetRomaji,
        audioText: targetKana,
        options,
        correctAnswer: targetKana,
        explanation: `Audio mengucapkan "${targetKana}"${extraDesc}.`,
        relatedKanaIds: relatedIds,
        timeLimitSeconds: 15,
      }
    }

    if (qType === 'lookalike') {
      const withLookalikes = focusPool.filter((k) => k.lookalikes.length > 0)
      const targetItem =
        withLookalikes.length > 0
          ? pickRandom(withLookalikes)
          : pickRandom(cumulativePool)

      const targetLen = Array.from(targetItem.char).length
      const targetPron = getPronunciationKey(targetItem.char)

      const availableLookalikeChars = targetItem.lookalikes.filter((ch) => {
        const lk = KANA_BY_CHAR[ch]
        return (
          lk &&
          lk.levelId <= levelId &&
          Array.from(lk.char).length === targetLen &&
          getPronunciationKey(lk.char) !== targetPron
        )
      })

      const makeTwoCharTrap =
        Math.random() < 0.45 || availableLookalikeChars.length === 0
      if (makeTwoCharTrap) {
        const nonNCumulative = cumulativePool.filter((k) => k.char !== 'ん')
        const firstItem =
          targetItem.char === 'ん' && nonNCumulative.length > 0
            ? pickRandom(nonNCumulative)
            : targetItem
        const companion = pickRandom(cumulativePool)
        const targetCombo = firstItem.char + companion.char
        const targetRomaji =
          getNormalizedRomaji(firstItem) + getNormalizedRomaji(companion)
        const wrongs = mutateKanaLookalikeDistractors(
          targetCombo,
          cumulativePool,
          3,
          true
        )
        const options = shuffle([targetCombo, ...wrongs]).map((v) => ({
          id: v,
          label: v,
        }))

        return {
          id: qId,
          index: idx + 1,
          type: 'lookalike',
          promptTitle: `Jebakan Huruf Mirip! Pilih Hiragana untuk "${targetRomaji}"`,
          promptSubtitle: 'Perhatikan simpul, jumlah garis, dan tanda kecil dengan teliti.',
          targetKana: targetCombo,
          targetRomaji,
          audioText: targetCombo,
          options,
          correctAnswer: targetCombo,
          explanation: `Ejaan tepat untuk "${targetRomaji}" adalah "${targetCombo}". ${firstItem.lookalikeNote ?? ''}`,
          relatedKanaIds: Array.from(new Set([firstItem.id, companion.id])),
          timeLimitSeconds: 12,
        }
      }

      const distractors = new Set<string>()
      const usedProns = new Set<string>([targetPron])
      for (const lk of availableLookalikeChars) {
        const lkPron = getPronunciationKey(lk)
        if (distractors.size < 3 && lk !== targetItem.char && !usedProns.has(lkPron)) {
          distractors.add(lk)
          usedProns.add(lkPron)
        }
      }

      const sameLenDistinctPronPool = cumulativePool.filter(
        (k) =>
          k.char !== targetItem.char &&
          Array.from(k.char).length === targetLen &&
          !usedProns.has(getPronunciationKey(k.char))
      )
      const fallbackPool =
        sameLenDistinctPronPool.length >= 3
          ? sameLenDistinctPronPool
          : cumulativePool.filter(
              (k) =>
                k.char !== targetItem.char &&
                getPronunciationKey(k.char) !== targetPron
            )

      let guard = 0
      while (distractors.size < 3 && fallbackPool.length > 0 && guard < 40) {
        guard++
        const picked = pickRandom(fallbackPool)
        const pPron = getPronunciationKey(picked.char)
        if (!usedProns.has(pPron)) {
          distractors.add(picked.char)
          usedProns.add(pPron)
        }
      }

      const options = shuffle([targetItem.char, ...Array.from(distractors)]).map((v) => ({
        id: v,
        label: v,
      }))

      return {
        id: qId,
        index: idx + 1,
        type: 'lookalike',
        promptTitle: `Jebakan Huruf Mirip! Mana huruf "${getNormalizedRomaji(targetItem)}"?`,
        promptSubtitle: 'Jangan tertukar dengan huruf lain yang bentuknya sekilas mirip.',
        targetKana: targetItem.char,
        targetRomaji: getNormalizedRomaji(targetItem),
        audioText: targetItem.char,
        options,
        correctAnswer: targetItem.char,
        explanation: `"${getNormalizedRomaji(targetItem)}" adalah ${targetItem.char}. ${targetItem.lookalikeNote ?? targetItem.pronunciationTip}`,
        relatedKanaIds: [targetItem.id],
        timeLimitSeconds: 12,
      }
    }

    if (qType === 'type-romaji') {
      let targetKana = ''
      let targetRomaji = ''
      let extra = ''
      let relatedIds: string[] = []

      for (let attempt = 0; attempt < 15; attempt++) {
        const useReal = compounds.length > 0 && Math.random() < 0.65
        if (useReal) {
          const picked = pickWeightedCompound(compounds, levelId)
          targetKana = picked.kana
          targetRomaji = picked.romaji
          extra = ` (arti: ${picked.meaning})`
          relatedIds = Array.from(new Set(splitKanaWordTokens(picked.kana)))
        } else {
          const syn = buildSyntheticCombo(
            cumulativePool,
            focusPool,
            Math.random() < 0.5 ? 2 : 3
          )
          targetKana = syn.kana
          targetRomaji = syn.romaji
          relatedIds = syn.relatedIds
        }
        if (!usedTargets.has(`type:${targetKana}`)) break
      }
      usedTargets.add(`type:${targetKana}`)

      return {
        id: qId,
        index: idx + 1,
        type: 'type-romaji',
        promptTitle: 'Ketik romaji dari kata Hiragana ini:',
        promptSubtitle: 'Ketik dengan huruf kecil tanpa spasi (misal: "sakura").',
        targetKana,
        targetRomaji,
        audioText: targetKana,
        correctAnswer: targetRomaji,
        explanation: `"${targetKana}" dibaca "${targetRomaji}"${extra}.`,
        relatedKanaIds: relatedIds,
        timeLimitSeconds: 15,
      }
    }

    // mini-write (6 questions out of 30)
    let writeTarget =
      Math.random() < 0.72 ? pickRandom(focusPool) : pickRandom(cumulativePool)
    for (let attempt = 0; attempt < 10; attempt++) {
      if (!usedTargets.has(`write:${writeTarget.char}`)) break
      writeTarget =
        Math.random() < 0.72 ? pickRandom(focusPool) : pickRandom(cumulativePool)
    }
    usedTargets.add(`write:${writeTarget.char}`)

    const cleanRomaji = getNormalizedRomaji(writeTarget)

    return {
      id: qId,
      index: idx + 1,
      type: 'mini-write',
      promptTitle: `Tulis huruf Hiragana untuk bunyi "${cleanRomaji}"!`,
      promptSubtitle: 'Gambar di kanvas mini di bawah sebelum waktu habis lalu tekan "Kirim Tulisan".',
      targetKana: writeTarget.char,
      targetRomaji: cleanRomaji,
      audioText: writeTarget.char,
      correctAnswer: writeTarget.char,
      explanation: `Bunyi "${cleanRomaji}" ditulis "${writeTarget.char}". ${writeTarget.lookalikeNote ?? writeTarget.pronunciationTip}`,
      relatedKanaIds: [writeTarget.id],
      timeLimitSeconds: 18,
    }
  })

  return questions
}
