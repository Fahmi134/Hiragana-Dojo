import type { KanaFont, RasterMatchResult, StrokePath } from '../types/hiragana'

const EVAL_SIZE = 128

export type ValidationStrictness = 'mudah' | 'standar' | 'sulit'

interface StrictnessConfig {
  haloRadius: number
  coverDilation: number
  passThreshold: number
}

const STRICTNESS_MAP: Record<ValidationStrictness, StrictnessConfig> = {
  mudah: { haloRadius: 9, coverDilation: 6, passThreshold: 55 },
  standar: { haloRadius: 7, coverDilation: 5, passThreshold: 64 },
  sulit: { haloRadius: 5, coverDilation: 4, passThreshold: 72 },
}

function createMask(size: number): Uint8Array {
  return new Uint8Array(size * size)
}

function dilateMask(src: Uint8Array, size: number, radius: number): Uint8Array {
  const dst = new Uint8Array(size * size)
  const rCeil = Math.ceil(radius)
  const rSq = radius * radius

  const offsets: Array<[number, number]> = []
  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        offsets.push([dx, dy])
      }
    }
  }

  for (let y = 0; y < size; y++) {
    const rowOffset = y * size
    for (let x = 0; x < size; x++) {
      if (src[rowOffset + x] === 0) continue
      for (const [dx, dy] of offsets) {
        const nx = x + dx
        const ny = y + dy
        if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
          dst[ny * size + nx] = 1
        }
      }
    }
  }
  return dst
}

function measurePathLength(strokes: StrokePath[]): number {
  let total = 0
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      const dx = stroke[i].x - stroke[i - 1].x
      const dy = stroke[i].y - stroke[i - 1].y
      total += Math.hypot(dx, dy)
    }
  }
  return total
}

function renderGlyphMask(
  char: string,
  font: KanaFont,
  fontSize: number
): {
  mask: Uint8Array
  pixelCount: number
  centerX: number
  centerY: number
} {
  const canvas = document.createElement('canvas')
  canvas.width = EVAL_SIZE
  canvas.height = EVAL_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, EVAL_SIZE, EVAL_SIZE)

  const fontFamily =
    font === 'Klee One'
      ? '"Klee One", "Noto Sans JP", serif'
      : '"Noto Sans JP", "Klee One", sans-serif'

  ctx.fillStyle = '#000000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${fontSize}px ${fontFamily}`
  ctx.fillText(char, EVAL_SIZE / 2, EVAL_SIZE / 2 + 2)

  const img = ctx.getImageData(0, 0, EVAL_SIZE, EVAL_SIZE).data
  const mask = createMask(EVAL_SIZE)

  let pixelCount = 0
  let sumX = 0
  let sumY = 0

  for (let y = 0; y < EVAL_SIZE; y++) {
    for (let x = 0; x < EVAL_SIZE; x++) {
      const alpha = img[(y * EVAL_SIZE + x) * 4 + 3]
      if (alpha > 72) {
        mask[y * EVAL_SIZE + x] = 1
        pixelCount++
        sumX += x
        sumY += y
      }
    }
  }

  return {
    mask,
    pixelCount,
    centerX: pixelCount > 0 ? sumX / pixelCount : EVAL_SIZE / 2,
    centerY: pixelCount > 0 ? sumY / pixelCount : EVAL_SIZE / 2,
  }
}

function extractDiacriticMarkMask(
  targetChar: string,
  targetMask: Uint8Array,
  font: KanaFont,
  fontSize: number
): { markMask: Uint8Array | null; markPixelCount: number } {
  const unvoicedChar = targetChar.normalize('NFD').replace(/[\u3099\u309A]/g, '')
  if (unvoicedChar === targetChar) {
    return { markMask: null, markPixelCount: 0 }
  }

  const baseGlyph = renderGlyphMask(unvoicedChar, font, fontSize)
  const dilatedBase = dilateMask(baseGlyph.mask, EVAL_SIZE, 3.2)

  const markMask = createMask(EVAL_SIZE)
  let markPixelCount = 0
  for (let i = 0; i < targetMask.length; i++) {
    if (targetMask[i] === 1 && dilatedBase[i] === 0) {
      markMask[i] = 1
      markPixelCount++
    }
  }

  return {
    markMask: markPixelCount > 0 ? markMask : null,
    markPixelCount,
  }
}

function renderUserMask(
  strokes: StrokePath[],
  lineWidth: number
): {
  mask: Uint8Array
  pixelCount: number
  centerX: number
  centerY: number
  minX: number
  maxX: number
  minY: number
  maxY: number
} {
  const canvas = document.createElement('canvas')
  canvas.width = EVAL_SIZE
  canvas.height = EVAL_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, EVAL_SIZE, EVAL_SIZE)

  ctx.strokeStyle = '#000000'
  ctx.fillStyle = '#000000'
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const scale = EVAL_SIZE / 100
  for (const stroke of strokes) {
    if (stroke.length === 0) continue
    if (stroke.length === 1) {
      ctx.beginPath()
      ctx.arc(stroke[0].x * scale, stroke[0].y * scale, lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.beginPath()
    ctx.moveTo(stroke[0].x * scale, stroke[0].y * scale)
    for (let i = 1; i < stroke.length; i++) {
      const prev = stroke[i - 1]
      const curr = stroke[i]
      const midX = ((prev.x + curr.x) / 2) * scale
      const midY = ((prev.y + curr.y) / 2) * scale
      ctx.quadraticCurveTo(prev.x * scale, prev.y * scale, midX, midY)
    }
    const last = stroke[stroke.length - 1]
    ctx.lineTo(last.x * scale, last.y * scale)
    ctx.stroke()
  }

  const img = ctx.getImageData(0, 0, EVAL_SIZE, EVAL_SIZE).data
  const mask = createMask(EVAL_SIZE)

  let pixelCount = 0
  let sumX = 0
  let sumY = 0
  let minX = EVAL_SIZE
  let maxX = 0
  let minY = EVAL_SIZE
  let maxY = 0

  for (let y = 0; y < EVAL_SIZE; y++) {
    for (let x = 0; x < EVAL_SIZE; x++) {
      const alpha = img[(y * EVAL_SIZE + x) * 4 + 3]
      if (alpha > 60) {
        mask[y * EVAL_SIZE + x] = 1
        pixelCount++
        sumX += x
        sumY += y
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  return {
    mask,
    pixelCount,
    centerX: pixelCount > 0 ? sumX / pixelCount : EVAL_SIZE / 2,
    centerY: pixelCount > 0 ? sumY / pixelCount : EVAL_SIZE / 2,
    minX,
    maxX,
    minY,
    maxY,
  }
}

export function evaluateHiraganaDrawing(params: {
  userStrokes: StrokePath[]
  targetChar: string
  expectedStrokeCount: number
  font: KanaFont
  strictness?: ValidationStrictness
  isDakutenOrHandakuten?: boolean
}): RasterMatchResult {
  const {
    userStrokes,
    targetChar,
    expectedStrokeCount,
    font,
    strictness = 'standar',
    isDakutenOrHandakuten = false,
  } = params

  const cfg = STRICTNESS_MAP[strictness]
  const chars = Array.from(targetChar)
  const isDoubleGlyph = chars.length >= 2
  const isYoon = isDoubleGlyph && (chars[1] === 'ゃ' || chars[1] === 'ゅ' || chars[1] === 'ょ')
  const isTwoKanaCombo = isDoubleGlyph && !isYoon

  const fontSize = isTwoKanaCombo ? 54 : isDoubleGlyph ? 60 : 92
  const userLineWidth = isDoubleGlyph ? 5.4 : 7.2
  const haloRadius = isTwoKanaCombo
    ? Math.max(5.5, cfg.haloRadius)
    : isDoubleGlyph
      ? Math.max(4, cfg.haloRadius * 0.78)
      : cfg.haloRadius
  const coverDilation = isDoubleGlyph
    ? Math.max(3.5, cfg.coverDilation * 0.82)
    : cfg.coverDilation
  const effectivePassThreshold = isTwoKanaCombo
    ? Math.min(cfg.passThreshold, 62)
    : cfg.passThreshold

  if (userStrokes.length === 0) {
    return {
      score: 0,
      passed: false,
      coverage: 0,
      precision: 0,
      areaRatio: 0,
      feedback: 'Kanvas masih kosong. Gambar huruf Hiragana terlebih dahulu.',
    }
  }

  const totalPathLength = measurePathLength(userStrokes)
  if (totalPathLength < 12) {
    return {
      score: 5,
      passed: false,
      coverage: 4,
      precision: 10,
      areaRatio: 0.05,
      feedback: 'Goresan masih terlalu pendek. Tulis huruf dengan ukuran yang jelas.',
    }
  }

  const target = renderGlyphMask(targetChar, font, fontSize)
  const user = renderUserMask(userStrokes, userLineWidth)

  if (target.pixelCount === 0 || user.pixelCount === 0) {
    return {
      score: 0,
      passed: false,
      coverage: 0,
      precision: 0,
      areaRatio: 0,
      feedback: 'Tidak ada goresan yang terbaca di kanvas.',
    }
  }

  const bboxW = user.maxX - user.minX
  const bboxH = user.maxY - user.minY
  if (Math.max(bboxW, bboxH) < EVAL_SIZE * 0.18) {
    return {
      score: 12,
      passed: false,
      coverage: 10,
      precision: 15,
      areaRatio: user.pixelCount / target.pixelCount,
      feedback: 'Tulisan terlalu kecil! Manfaatkan kotak panduan agar bentuk huruf terbaca jelas.',
    }
  }

  const areaRatio = user.pixelCount / Math.max(1, target.pixelCount)
  if (areaRatio > 2.95) {
    return {
      score: 14,
      passed: false,
      coverage: 55,
      precision: 12,
      areaRatio,
      feedback: 'Coretan terlalu penuh atau menumpuk! Hindari mencoret-coret kanvas secara acak.',
    }
  }

  const targetHalo = dilateMask(target.mask, EVAL_SIZE, haloRadius)
  const userDilated = dilateMask(user.mask, EVAL_SIZE, coverDilation)

  const rawDx = Math.round(Math.max(-12, Math.min(12, target.centerX - user.centerX)))
  const rawDy = Math.round(Math.max(-12, Math.min(12, target.centerY - user.centerY)))

  const candidateOffsets: Array<[number, number]> = [
    [0, 0],
    [rawDx, rawDy],
    [Math.round(rawDx / 2), Math.round(rawDy / 2)],
    [rawDx, 0],
    [0, rawDy],
  ]

  let bestCoverage = 0
  let bestPrecision = 0
  let bestRawBlend = -1
  let bestOffset: [number, number] = [0, 0]

  for (const [dx, dy] of candidateOffsets) {
    let coveredTarget = 0
    for (let y = 0; y < EVAL_SIZE; y++) {
      const uy = y - dy
      if (uy < 0 || uy >= EVAL_SIZE) continue
      for (let x = 0; x < EVAL_SIZE; x++) {
        if (target.mask[y * EVAL_SIZE + x] === 0) continue
        const ux = x - dx
        if (ux >= 0 && ux < EVAL_SIZE && userDilated[uy * EVAL_SIZE + ux] === 1) {
          coveredTarget++
        }
      }
    }
    const coverage = (coveredTarget / target.pixelCount) * 100

    let insideHalo = 0
    for (let y = 0; y < EVAL_SIZE; y++) {
      const ty = y + dy
      if (ty < 0 || ty >= EVAL_SIZE) continue
      for (let x = 0; x < EVAL_SIZE; x++) {
        if (user.mask[y * EVAL_SIZE + x] === 0) continue
        const tx = x + dx
        if (tx >= 0 && tx < EVAL_SIZE && targetHalo[ty * EVAL_SIZE + tx] === 1) {
          insideHalo++
        }
      }
    }
    const precision = (insideHalo / user.pixelCount) * 100

    const blend = coverage * 0.48 + precision * 0.52
    if (blend > bestRawBlend) {
      bestRawBlend = blend
      bestCoverage = coverage
      bestPrecision = precision
      bestOffset = [dx, dy]
    }
  }

  // Exact diacritic check for Dakuten / Handakuten (including voiced Yoon)
  let missingDiacritic = false
  if (isDakutenOrHandakuten || targetChar.normalize('NFD') !== targetChar) {
    const { markMask, markPixelCount } = extractDiacriticMarkMask(
      targetChar,
      target.mask,
      font,
      fontSize
    )
    if (markMask && markPixelCount > 0) {
      const [dx, dy] = bestOffset
      let coveredMark = 0
      for (let y = 0; y < EVAL_SIZE; y++) {
        const uy = y - dy
        if (uy < 0 || uy >= EVAL_SIZE) continue
        for (let x = 0; x < EVAL_SIZE; x++) {
          if (markMask[y * EVAL_SIZE + x] === 0) continue
          const ux = x - dx
          if (ux >= 0 && ux < EVAL_SIZE && userDilated[uy * EVAL_SIZE + ux] === 1) {
            coveredMark++
          }
        }
      }
      if (coveredMark / markPixelCount < 0.25) {
        missingDiacritic = true
      }
    }
  }

  let areaScore = 100
  if (areaRatio < 0.42) {
    areaScore = Math.max(20, (areaRatio / 0.42) * 85)
  } else if (areaRatio > 1.75) {
    areaScore = Math.max(10, 100 - (areaRatio - 1.75) * 65)
  }

  let penalty = 0
  let hintDetail: string | undefined

  if (areaRatio > 1.85) {
    penalty += (areaRatio - 1.85) * 28
  } else if (areaRatio < 0.35) {
    penalty += (0.35 - areaRatio) * 45
  }

  if (userStrokes.length > expectedStrokeCount + 3) {
    penalty += (userStrokes.length - (expectedStrokeCount + 3)) * 6
    hintDetail = `Jumlah goresan terlalu banyak (${userStrokes.length} vs panduan ${expectedStrokeCount}).`
  } else if (expectedStrokeCount >= 3 && userStrokes.length < expectedStrokeCount - 1) {
    penalty += (expectedStrokeCount - 1 - userStrokes.length) * 6
  }

  if (missingDiacritic) {
    penalty += 28
    hintDetail = 'Tanda dakuten (゛) atau handakuten (゜) belum ditulis! Pastikan dua titik atau lingkaran kecil terlihat di kanan atas.'
  }

  const minMetric = Math.min(bestCoverage, bestPrecision)
  const imbalancePenalty = minMetric < 38 ? (38 - minMetric) * 0.45 : 0

  const rawScore =
    bestCoverage * 0.44 +
    bestPrecision * 0.46 +
    areaScore * 0.1 -
    penalty -
    imbalancePenalty

  const cappedRaw = missingDiacritic
    ? Math.min(rawScore, effectivePassThreshold - 6)
    : rawScore
  const score = Math.round(Math.max(0, Math.min(100, cappedRaw)))
  const covRounded = Math.round(bestCoverage)
  const precRounded = Math.round(bestPrecision)
  const passed =
    !missingDiacritic &&
    score >= effectivePassThreshold &&
    covRounded >= 45 &&
    precRounded >= 45

  let feedback = ''
  if (score >= 85 && passed) {
    feedback = 'Luar biasa! Bentuk huruf sangat rapi dan proporsional.'
  } else if (passed) {
    feedback = 'Bagus! Huruf sudah tepat dan terbaca dengan baik.'
  } else if (hintDetail) {
    feedback = hintDetail
  } else if (precRounded < 48) {
    feedback = 'Banyak goresan keluar jalur. Perhatikan lekukan huruf atau aktifkan panduan sementara.'
  } else if (covRounded < 50) {
    feedback = 'Bentuk huruf belum lengkap (ada bagian goresan yang terlewat).'
  } else {
    feedback = 'Hampir tepat! Coba sesuaikan kembali proporsi dan arah goresan hurufnya.'
  }

  return {
    score,
    passed,
    coverage: covRounded,
    precision: precRounded,
    areaRatio: Number(areaRatio.toFixed(2)),
    feedback,
    hintDetail,
  }
}
