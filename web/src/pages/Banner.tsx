import type { ReactNode } from 'react'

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

/** The top of a recipient's page: the art, with the list's title over it. */
export default function Banner({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="banner">
      <Lights />
      <div className="banner-text">
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  )
}
