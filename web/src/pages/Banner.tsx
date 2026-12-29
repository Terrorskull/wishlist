import type { ReactNode } from 'react'
import type { Theme } from '../themes'

const WIDTH = 1600
const HEIGHT = 280
const SWAG = 200
const BULBS = ['#ffd27a', '#ff8f8f', '#a8e6a3', '#9fd3ff']

/** A number from 0 to limit that is the same every time, so the art never changes. */
const scatter = (seed: number, limit: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return (x - Math.floor(x)) * limit
}

const range = (length: number) => Array.from({ length }, (_, i) => i)

/** String lights over an evening sky. */
function Lights() {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffd27a" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a2f5e" />
          <stop offset="0.6" stopColor="#7a4560" />
          <stop offset="1" stopColor="#2a1f33" />
        </linearGradient>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill="url(#dusk)" />
      {range(40).map((i) => (
        <circle
          key={i}
          cx={scatter(i + 3, WIDTH)}
          cy={60 + scatter(i * 7 + 1, 190)}
          r={8 + scatter(i * 3 + 2, 26)}
          fill="url(#glow)"
          opacity="0.3"
        />
      ))}
      <path
        d={`M0 22${range(WIDTH / SWAG)
          .map((i) => ` Q${i * SWAG + SWAG / 2} 100 ${(i + 1) * SWAG} 22`)
          .join('')}`}
        fill="none"
        stroke="#1c1422"
        strokeWidth="3"
      />
      {range((WIDTH / SWAG) * 4).map((i) => {
        // Four bulbs hang along each swag of the wire.
        const t = ((i % 4) + 0.5) / 4
        const x = Math.floor(i / 4) * SWAG + t * SWAG
        const y = 31 + 156 * t * (1 - t)
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="22" fill="url(#glow)" opacity="0.75" />
            <circle cx={x} cy={y} r="8" fill={BULBS[i % BULBS.length]} />
          </g>
        )
      })}
    </svg>
  )
}

const PARTY = ['#ff7a64', '#ffd166', '#6ee7b7', '#8ecbff', '#d6a6ff']

/** The frame every picture is drawn in. The top is kept when the sides are cut off. */
function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {children}
    </svg>
  )
}

function Sky({ id, stops }: { id: string; stops: [number, string][] }) {
  return (
    <>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        {stops.map(([offset, color]) => (
          <stop key={offset} offset={offset} stopColor={color} />
        ))}
      </linearGradient>
      <rect width={WIDTH} height={HEIGHT} fill={`url(#${id})`} />
    </>
  )
}

/** Wrapping paper with a ribbon and bow, fading into the page. */
function GiftWrap() {
  return (
    <Art>
      <pattern id="paper" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
        <rect width="90" height="90" fill="#a40d0d" />
        <path d="M22 12v20M12 22h20M15 15l14 14M29 15L15 29" stroke="#e35b5b" strokeWidth="2" strokeLinecap="round" />
        <circle cx="66" cy="66" r="5" fill="#ffd9a0" opacity="0.7" />
      </pattern>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.35" stopColor="#121010" stopOpacity="0" />
        <stop offset="1" stopColor="#121010" />
      </linearGradient>
      <rect width={WIDTH} height={HEIGHT} fill="url(#paper)" />
      <rect x="1080" width="54" height={HEIGHT} fill="#f7e7c1" />
      <rect y="70" width={WIDTH} height="40" fill="#f7e7c1" opacity="0.9" />
      <path
        d="M1107 90C1050 10 960 40 990 85c20 30 80 22 117 5zM1107 90c57-80 147-50 117-5-20 30-80 22-117 5z"
        fill="none"
        stroke="#f7e7c1"
        strokeWidth="20"
        strokeLinejoin="round"
      />
      <rect width={WIDTH} height={HEIGHT} fill="url(#fade)" />
    </Art>
  )
}

/** Falling snow over hills and firs. The firs stand clear of the title. */
function Snow() {
  return (
    <Art>
      <Sky id="winter" stops={[[0, '#9fc3e0'], [1, '#e6eef5']]} />
      <path d="M0 190C250 110 500 130 760 190s560 20 840-60v150H0z" fill="#c9dcea" />
      {range(9).map((i) => {
        const x = 1040 + i * 66 + scatter(i, 30)
        const h = 46 + scatter(i * 5 + 2, 60)
        const y = 205 + scatter(i * 3 + 1, 20)
        return (
          <path
            key={i}
            d={`M${x} ${y - h}l${h * 0.32} ${h * 0.55}h-${h * 0.14}l${h * 0.24} ${h * 0.45}h-${h * 0.84}l${h * 0.24}-${h * 0.45}h-${h * 0.14}z`}
            fill={i % 3 ? '#3f6b57' : '#2f5545'}
          />
        )
      })}
      <path d="M0 236C300 180 620 250 960 225s440-30 640 0v55H0z" fill="#e6eef5" />
      {range(120).map((i) => (
        <circle key={i} cx={scatter(i + 11, WIDTH)} cy={scatter(i * 13 + 5, 230)} r={1.5 + scatter(i * 2 + 1, 3)} fill="#fff" />
      ))}
    </Art>
  )
}

/** Bunting, confetti and balloons. */
function Birthday() {
  return (
    <Art>
      <Sky id="party" stops={[[0, '#1f6172'], [1, '#10303a']]} />
      {range(130).map((i) => {
        const x = scatter(i + 2, WIDTH)
        const y = scatter(i + 500, 250)
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width="12"
            height="5"
            rx="2"
            fill={PARTY[i % PARTY.length]}
            opacity="0.75"
            transform={`rotate(${scatter(i + 900, 180)} ${x} ${y})`}
          />
        )
      })}
      <path
        d={`M0 16${range(WIDTH / SWAG)
          .map((i) => ` Q${i * SWAG + SWAG / 2} 70 ${(i + 1) * SWAG} 16`)
          .join('')}`}
        fill="none"
        stroke="#eaf7f8"
        strokeWidth="3"
      />
      {range((WIDTH / SWAG) * 5).map((i) => {
        const t = ((i % 5) + 0.5) / 5
        const x = Math.floor(i / 5) * SWAG + t * SWAG
        const y = 16 + 108 * t * (1 - t)
        return <path key={i} d={`M${x - 15} ${y}h30l-15 34z`} fill={PARTY[i % PARTY.length]} />
      })}
      {PARTY.map((color, i) => {
        const x = 1020 + i * 74
        const y = 120 + (i % 2) * 36
        return (
          <g key={color}>
            <path d={`M${x} ${y + 40}q-14 30 4 60t-6 60`} fill="none" stroke="#a9cdd2" strokeWidth="2" />
            <ellipse cx={x} cy={y} rx="30" ry="40" fill={color} />
            <ellipse cx={x - 10} cy={y - 14} rx="7" ry="11" fill="#fff" opacity="0.35" />
          </g>
        )
      })}
    </Art>
  )
}

/** Drifting petals and two linked rings. */
function Anniversary() {
  return (
    <Art>
      <Sky id="rose" stops={[[0, '#6d2a45'], [1, '#2b1520']]} />
      {range(70).map((i) => (
        <path
          key={i}
          d="M0 0c8-12 24-6 20 6S4 20 0 24C-4 18-18 18-20 6S-8-12 0 0z"
          fill="#f29bab"
          opacity={0.12 + scatter(i + 40, 0.35)}
          transform={`translate(${scatter(i + 7, WIDTH)} ${scatter(i + 300, 240)}) rotate(${scatter(i + 70, 360)}) scale(${0.35 + scatter(i + 90, 0.6)})`}
        />
      ))}
      <g fill="none" stroke="#e8b878" strokeWidth="10">
        <circle cx="1110" cy="118" r="62" />
        <circle cx="1180" cy="118" r="62" />
      </g>
    </Art>
  )
}

const ART: Record<Theme, () => ReactNode> = {
  lights: Lights,
  wrap: GiftWrap,
  snow: Snow,
  birthday: Birthday,
  anniversary: Anniversary,
}

/** A theme's picture on its own. An unknown theme gets the lights. */
export function ThemeArt({ theme }: { theme?: Theme }) {
  const Picture = ART[theme ?? 'lights'] ?? Lights
  return <Picture />
}

type Props = { title: string; theme?: Theme; children?: ReactNode }

/** The top of a recipient's page: the art, with the list's title over it. */
export default function Banner({ title, theme, children }: Props) {
  return (
    <header className="banner">
      <ThemeArt theme={theme} />
      <div className="banner-text">
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  )
}
