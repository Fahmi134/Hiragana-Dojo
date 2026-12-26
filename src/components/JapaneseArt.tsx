import React, { useId } from 'react'

export type ActorVisualState = 'idle' | 'attack' | 'hit' | 'victory' | 'defeat'

export const DojoSealLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <rect x="4" y="4" width="56" height="56" rx="15" fill="#D93829" />
    <rect
      x="9"
      y="9"
      width="46"
      height="46"
      rx="11"
      fill="none"
      stroke="#FAF6EE"
      strokeWidth="2"
      strokeDasharray="4 2"
      opacity="0.65"
    />
    {/* Subtle torii top bar */}
    <path d="M16 17 Q32 21 48 17" stroke="#FAF6EE" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.85" />
    <text
      x="32"
      y="45"
      textAnchor="middle"
      fill="#FAF6EE"
      fontSize="30"
      fontWeight="600"
      style={{ fontFamily: '"Klee One", "Noto Sans JP", serif' }}
    >
      あ
    </text>
  </svg>
)

export const HankoStamp: React.FC<{
  label?: string
  sublabel?: string
  variant?: 'pass' | 'master'
  className?: string
}> = ({ label = '合格', sublabel = 'LULUS', variant = 'pass', className = '' }) => {
  const color = variant === 'master' ? '#2E7D5B' : '#D93829'
  return (
    <div
      className={`inline-flex flex-col items-center justify-center rounded-xl border-2 px-2.5 py-1 rotate-[-5deg] select-none ${className}`}
      style={{ borderColor: color, color, backgroundColor: 'rgba(255,253,248,0.85)' }}
    >
      <span className="font-kana-klee text-sm font-bold leading-none">{label}</span>
      <span className="text-[9px] font-extrabold tracking-widest leading-tight mt-0.5">{sublabel}</span>
    </div>
  )
}

export const SakuraAccent: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
    {[0, 72, 144, 216, 288].map((angle) => (
      <path
        key={angle}
        d="M20 20 C15 11, 16 4, 20 3 C24 4, 25 11, 20 20 Z"
        fill="#F4A2B2"
        stroke="#E47A92"
        strokeWidth="0.8"
        transform={`rotate(${angle} 20 20)`}
      />
    ))}
    <circle cx="20" cy="20" r="3" fill="#FAD57B" />
  </svg>
)

function getActorAnimClass(
  state: ActorVisualState,
  isCat: boolean,
  suppressTransformAnim = false
): string {
  switch (state) {
    case 'attack':
      if (suppressTransformAnim) return ''
      return isCat ? 'anim-cat-attack' : 'anim-samurai-attack'
    case 'hit':
      return suppressTransformAnim ? '' : 'anim-hit'
    case 'victory':
      return 'anim-victory'
    case 'defeat':
      return 'anim-defeat'
    default:
      return 'anim-idle-sway'
  }
}

export const KucingPendekarSvg: React.FC<{
  state?: ActorVisualState
  className?: string
  afterimage?: boolean
  suppressTransformAnim?: boolean
  style?: React.CSSProperties
}> = ({
  state = 'idle',
  className = 'w-28 h-28 sm:w-36 sm:h-36',
  afterimage = false,
  suppressTransformAnim = false,
  style,
}) => {
  const animClass = afterimage ? '' : getActorAnimClass(state, true, suppressTransformAnim)

  return (
    <svg
      viewBox="0 0 180 180"
      className={`origin-bottom ${className} ${animClass}`}
      style={{ transformOrigin: '50% 100%', ...style }}
      aria-label={afterimage ? undefined : 'Kucing Pendekar'}
      aria-hidden={afterimage || undefined}
    >
      {/* Ground shadow */}
      <ellipse cx="86" cy="162" rx="46" ry="9" fill="#1E2438" opacity="0.14" />

      {/* Swishing tail */}
      <path
        d="M48 134 C22 130, 14 102, 29 88 C36 81, 45 87, 39 97 C32 108, 38 122, 54 123"
        fill="#F7D59C"
        stroke="#1E2438"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Samurai Hakama & Haori (Indigo + Vermilion trim) */}
      <path
        d="M52 108 L120 108 L128 154 L46 154 Z"
        fill="#273252"
        stroke="#1E2438"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Vermilion obi sash */}
      <rect x="52" y="114" width="68" height="12" rx="4" fill="#D93829" stroke="#1E2438" strokeWidth="2.5" />
      {/* White kimono collar */}
      <path d="M68 104 L86 121 L104 104" fill="#FFFDF8" stroke="#1E2438" strokeWidth="3" strokeLinejoin="round" />

      {/* Paws */}
      <circle cx="56" cy="154" r="8" fill="#FFFDF8" stroke="#1E2438" strokeWidth="3" />
      <circle cx="114" cy="154" r="8" fill="#FFFDF8" stroke="#1E2438" strokeWidth="3" />

      {/* Cat Head */}
      <path
        d="M46 66 C44 42, 62 34, 86 34 C110 34, 128 42, 126 66 C128 92, 110 106, 86 106 C62 106, 44 92, 46 66 Z"
        fill="#FFF7E8"
        stroke="#1E2438"
        strokeWidth="3.5"
      />

      {/* Left & Right Cat Ears */}
      <path d="M48 53 L41 22 L68 38 Z" fill="#F2AA52" stroke="#1E2438" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M51 47 L47 29 L62 39 Z" fill="#F4A2B2" />
      <path d="M124 53 L131 22 L104 38 Z" fill="#3B425C" stroke="#1E2438" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M121 47 L125 29 L110 39 Z" fill="#F4A2B2" />

      {/* Calico Forehead Patch */}
      <path d="M92 35 C110 35, 123 44, 124 58 C108 58, 96 49, 92 35 Z" fill="#F2AA52" opacity="0.85" />

      {/* Vermilion Hachimaki Headband + flowing tails */}
      <path d="M45 55 Q86 48 127 55 L127 66 Q86 59 45 66 Z" fill="#D93829" stroke="#1E2438" strokeWidth="2.8" />
      <path d="M45 60 L24 52 L28 63 Z" fill="#D93829" stroke="#1E2438" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M45 64 L22 69 L30 76 Z" fill="#B52B1E" stroke="#1E2438" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Gold crest on headband */}
      <circle cx="86" cy="57" r="6" fill="#FAD57B" stroke="#1E2438" strokeWidth="2" />

      {/* Expressive Eyes based on state */}
      {state === 'hit' || state === 'defeat' ? (
        <>
          <path d="M62 72 L72 80 M72 72 L62 80" stroke="#1E2438" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M100 72 L110 80 M110 72 L100 80" stroke="#1E2438" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : state === 'victory' ? (
        <>
          <path d="M60 77 Q68 69 76 77" fill="none" stroke="#1E2438" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M96 77 Q104 69 112 77" fill="none" stroke="#1E2438" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="68" cy="76" rx="6.5" ry="7.5" fill="#1E2438" />
          <circle cx="70" cy="73" r="2.3" fill="#FFFDF8" />
          <ellipse cx="105" cy="76" rx="6.5" ry="7.5" fill="#1E2438" />
          <circle cx="107" cy="73" r="2.3" fill="#FFFDF8" />
          {/* Determined brow */}
          <path d="M58 67 L75 70" stroke="#1E2438" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M115 67 L98 70" stroke="#1E2438" strokeWidth="2.8" strokeLinecap="round" />
        </>
      )}

      {/* Blush & Whiskers */}
      <ellipse cx="56" cy="85" rx="5" ry="3" fill="#F4A2B2" opacity="0.8" />
      <ellipse cx="116" cy="85" rx="5" ry="3" fill="#F4A2B2" opacity="0.8" />
      <path d="M36 78 L52 80 M35 86 L52 85" stroke="#1E2438" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M136 78 L120 80 M137 86 L120 85" stroke="#1E2438" strokeWidth="2.2" strokeLinecap="round" />

      {/* Nose & Cat Mouth */}
      <polygon points="83,82 89,82 86,86" fill="#E47A92" />
      <path d="M79 89 Q83 93 86 87 Q89 93 93 89" fill="none" stroke="#1E2438" strokeWidth="2.5" strokeLinecap="round" />

      {/* Golden Collar Bell */}
      <circle cx="86" cy="112" r="6" fill="#FAD57B" stroke="#1E2438" strokeWidth="2.4" />

      {/* Brush Katana in Right Hand */}
      <g transform={state === 'attack' ? 'rotate(28 126 116)' : 'rotate(-14 126 116)'}>
        {/* Blade */}
        <path
          d="M124 114 L158 56 Q165 49 167 56 L133 118 Z"
          fill="#E8EEF5"
          stroke="#1E2438"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Tsuba guard */}
        <rect x="119" y="112" width="16" height="5" rx="2" fill="#D98E26" stroke="#1E2438" strokeWidth="2" />
        {/* Handle */}
        <rect x="122" y="117" width="8" height="17" rx="2" fill="#D93829" stroke="#1E2438" strokeWidth="2.5" />
        {/* Holding paw */}
        <circle cx="126" cy="122" r="8" fill="#FFFDF8" stroke="#1E2438" strokeWidth="3" />
      </g>
    </svg>
  )
}

export const SamuraiSvg: React.FC<{
  state?: ActorVisualState
  className?: string
  afterimage?: boolean
  suppressTransformAnim?: boolean
  style?: React.CSSProperties
}> = ({
  state = 'idle',
  className = 'w-28 h-28 sm:w-36 sm:h-36',
  afterimage = false,
  suppressTransformAnim = false,
  style,
}) => {
  const animClass = afterimage ? '' : getActorAnimClass(state, false, suppressTransformAnim)

  return (
    <svg
      viewBox="0 0 180 180"
      className={`origin-bottom ${className} ${animClass}`}
      style={{ transformOrigin: '50% 100%', ...style }}
      aria-label={afterimage ? undefined : 'Samurai Besi'}
      aria-hidden={afterimage || undefined}
    >
      {/* Ground shadow */}
      <ellipse cx="94" cy="162" rx="48" ry="9" fill="#1E2438" opacity="0.14" />

      {/* Cape */}
      <path
        d="M124 88 L152 146 L120 150 Z"
        fill="#8E2420"
        stroke="#1E2438"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Samurai Armor Body */}
      <path
        d="M58 100 L130 100 L136 154 L52 154 Z"
        fill="#2B3452"
        stroke="#1E2438"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Armor lamellae plates */}
      <path d="M58 118 L130 118 M56 132 L132 132 M54 144 L134 144" stroke="#D98E26" strokeWidth="2.5" />
      {/* Shoulder pauldrons (Sode) */}
      <rect x="46" y="96" width="22" height="26" rx="6" fill="#B52B1E" stroke="#1E2438" strokeWidth="3" />
      <rect x="120" y="96" width="22" height="26" rx="6" fill="#B52B1E" stroke="#1E2438" strokeWidth="3" />

      {/* Kabuto Helmet Dome */}
      <path
        d="M52 72 C52 44, 72 34, 94 34 C116 34, 136 44, 136 72 L148 88 L40 88 Z"
        fill="#1E2438"
        stroke="#1E2438"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Kabuto neck guards */}
      <path d="M48 78 L140 78" stroke="#D93829" strokeWidth="4" />

      {/* Golden Crescent Crest (Kuwagata) */}
      <path
        d="M94 46 C80 34, 65 26, 62 12 C74 20, 84 26, 94 35 C104 26, 114 20, 126 12 C123 26, 108 34, 94 46 Z"
        fill="#FAD57B"
        stroke="#1E2438"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="94" cy="43" r="5" fill="#D93829" stroke="#1E2438" strokeWidth="2" />

      {/* Face & Menpo Mask */}
      <rect x="66" y="64" width="56" height="34" rx="14" fill="#F8D8BA" stroke="#1E2438" strokeWidth="3" />
      {/* Menpo lower mask */}
      <path
        d="M67 84 Q94 92 121 84 L118 99 Q94 107 70 99 Z"
        fill="#394263"
        stroke="#1E2438"
        strokeWidth="2.8"
      />

      {/* Samurai Eyes */}
      {state === 'hit' || state === 'defeat' ? (
        <>
          <path d="M75 72 L83 79 M83 72 L75 79" stroke="#1E2438" strokeWidth="3" strokeLinecap="round" />
          <path d="M105 72 L113 79 M113 72 L105 79" stroke="#1E2438" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="79" cy="75" r="4.2" fill="#1E2438" />
          <circle cx="109" cy="75" r="4.2" fill="#1E2438" />
          <path d="M71 69 L86 73" stroke="#1E2438" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M117 69 L102 73" stroke="#1E2438" strokeWidth="3.2" strokeLinecap="round" />
        </>
      )}

      {/* Katana held forward on left */}
      <g transform={state === 'attack' ? 'rotate(-32 54 114)' : 'rotate(12 54 114)'}>
        <path
          d="M52 112 L18 52 Q13 46 11 54 L45 116 Z"
          fill="#DDE6F0"
          stroke="#1E2438"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <rect x="43" y="111" width="16" height="5" rx="2" fill="#FAD57B" stroke="#1E2438" strokeWidth="2" />
        <rect x="48" y="116" width="8" height="16" rx="2" fill="#1E2438" />
        <circle cx="52" cy="120" r="8" fill="#394263" stroke="#1E2438" strokeWidth="3" />
      </g>
    </svg>
  )
}

const SPEED_LINES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i * (Math.PI * 2)) / 14 + (i % 2 === 0 ? 0.08 : -0.05)
  const rInner = 28 + (i % 3) * 8
  const rOuter = 98 + (i % 2) * 18
  return {
    x1: Number((100 + Math.cos(angle) * rInner).toFixed(1)),
    y1: Number((100 + Math.sin(angle) * rInner).toFixed(1)),
    x2: Number((100 + Math.cos(angle) * rOuter).toFixed(1)),
    y2: Number((100 + Math.sin(angle) * rOuter).toFixed(1)),
  }
})

const NORMAL_SLASH_PATHS = [
  'M 10 170 Q 100 95 195 25',
  'M 0 140 Q 95 80 190 5',
]

const CRIT_SLASH_PATHS = [
  'M 10 170 Q 100 95 195 25',
  'M 0 140 Q 95 80 190 5',
  'M 20 20 Q 100 110 190 185',
]

export const AnimeSlashEffect: React.FC<{
  isCrit?: boolean
  direction: 'right' | 'left'
  variant: 'player' | 'enemy'
}> = ({ isCrit = false, direction, variant }) => {
  const rawId = useId()
  const glowId = `${rawId.replace(/:/g, '')}-glow`
  const paths = isCrit ? CRIT_SLASH_PATHS : NORMAL_SLASH_PATHS
  const glowColor =
    variant === 'enemy' ? '#D93829' : isCrit ? '#FFB020' : '#FAD57B'

  const content = (
    <>
      {/* Radial Speed Lines */}
      <g
        style={{
          transformOrigin: '100px 100px',
          transformBox: 'view-box',
          animation: 'speedLines 0.45s ease-out forwards',
        }}
      >
        {SPEED_LINES.map((ln, idx) => (
          <line
            key={idx}
            x1={ln.x1}
            y1={ln.y1}
            x2={ln.x2}
            y2={ln.y2}
            stroke="#FFFDF8"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.7"
          />
        ))}
      </g>

      {/* Multi-line glowing slashes with bright white cores */}
      {paths.map((d, i) => {
        const dashStyle = {
          '--len': 280,
          strokeDashoffset: 280,
          animation:
            'slashDraw 0.16s ease-out forwards, slashFade 0.55s ease-out forwards',
          animationDelay: `${i * 55}ms`,
          transformOrigin: '100px 100px',
          transformBox: 'view-box',
        } as React.CSSProperties

        return (
          <g key={i}>
            <path
              d={d}
              fill="none"
              stroke={glowColor}
              strokeWidth={isCrit ? 12 : 10}
              strokeLinecap="round"
              strokeDasharray={280}
              opacity="0.88"
              filter={`url(#${glowId})`}
              style={dashStyle}
            />
            <path
              d={d}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={isCrit ? 4 : 3.5}
              strokeLinecap="round"
              strokeDasharray={280}
              style={dashStyle}
            />
          </g>
        )
      })}

      {/* 8-point Impact Flash Star */}
      <polygon
        points="100,56 110,86 140,76 114,98 144,114 110,112 118,144 98,116 74,142 86,110 56,110 86,96 62,72 90,84"
        fill="#FFFDF8"
        filter={`url(#${glowId})`}
        style={{
          transformOrigin: '100px 100px',
          transformBox: 'view-box',
          animation: 'impactFlash 0.4s ease-out 120ms forwards',
          opacity: 0,
        }}
      />
    </>
  )

  return (
    <svg
      viewBox="0 0 200 200"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {direction === 'left' ? (
        <g transform="translate(200 0) scale(-1 1)">{content}</g>
      ) : (
        content
      )}

      {/* Critical Hit Kanji Pop (unmirrored so text reads cleanly) */}
      {isCrit && (
        <g
          style={{
            transformOrigin: '100px 100px',
            transformBox: 'view-box',
            animation: 'kanjiPop 0.9s ease-out forwards',
          }}
        >
          <text
            x="100"
            y="108"
            textAnchor="middle"
            fontSize="60"
            fontWeight="700"
            fill="#D93829"
            stroke="#FFFDF8"
            strokeWidth="5"
            paintOrder="stroke"
            style={{ fontFamily: '"Klee One", "Noto Sans JP", serif' }}
          >
            会心
          </text>
          <text
            x="100"
            y="132"
            textAnchor="middle"
            fontSize="16"
            fontWeight="900"
            letterSpacing="2"
            fill="#FAD57B"
            stroke="#1E2438"
            strokeWidth="3.5"
            paintOrder="stroke"
          >
            CRITICAL!
          </text>
        </g>
      )}
    </svg>
  )
}

export const ScreenFlash: React.FC<{ color?: string }> = ({ color }) => (
  <div
    className="absolute inset-0 z-30 pointer-events-none"
    style={{
      background: color ?? 'rgba(255, 253, 248, 0.9)',
      animation: 'screenFlash 0.35s ease-out forwards',
    }}
    aria-hidden="true"
  />
)

const PETAL_SPECS = [
  { left: '8%', duration: '8.5s', delay: '0s', size: 12 },
  { left: '21%', duration: '10.2s', delay: '2.4s', size: 14 },
  { left: '34%', duration: '7.6s', delay: '4.8s', size: 10 },
  { left: '47%', duration: '11.4s', delay: '1.2s', size: 15 },
  { left: '60%', duration: '9.0s', delay: '3.6s', size: 11 },
  { left: '73%', duration: '10.8s', delay: '0.6s', size: 13 },
  { left: '85%', duration: '8.1s', delay: '5.2s', size: 16 },
  { left: '93%', duration: '9.6s', delay: '2.0s', size: 12 },
]

export const SakuraPetalsLayer: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
    {PETAL_SPECS.map((petal, idx) => (
      <svg
        key={idx}
        viewBox="0 0 24 24"
        className="sakura-petal"
        style={{
          left: petal.left,
          width: petal.size,
          height: petal.size,
          animationDuration: petal.duration,
          animationDelay: petal.delay,
        }}
      >
        <path
          d="M12 22 C6 13, 7 3, 12 2 C17 3, 18 13, 12 22 Z"
          fill="#F4A2B2"
          opacity="0.7"
        />
      </svg>
    ))}
  </div>
)
