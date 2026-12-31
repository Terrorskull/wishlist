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

/** The frame every picture is drawn in. A box wider than the picture cuts off the bottom, or the top if `bottom`. */
function Art({ bottom, children }: { bottom?: boolean; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio={`xMidY${bottom ? 'Max' : 'Min'} slice`} aria-hidden="true">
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

const BLOSSOM = ['#f7a8c4', '#ffd1e0', '#ffffff']

/** A blossoming branch and drifting petals over tulips. The tulips stand clear of the title. */
function Spring() {
  return (
    <Art>
      <Sky id="blossomsky" stops={[[0, '#b5dcf2'], [1, '#e9f5ea']]} />
      <path d="M0 200C280 140 560 175 820 205s520-10 780-55v130H0z" fill="#b9dcae" />
      <g fill="none" stroke="#6b4a3a" strokeLinecap="round">
        <path d="M1620 18C1420 60 1180 20 980 52S760 66 690 40" strokeWidth="11" />
        <path d="M1330 42q-50 50-120 58M1090 40q-40 40-100 46M880 57q-30 30-80 30" strokeWidth="5" />
      </g>
      {range(90).map((i) => {
        // Blossoms sit close to the branch, thinning toward its tip.
        const x = 690 + scatter(i + 1, 900)
        const y = 22 + scatter(i * 7 + 3, 70)
        const r = 5 + scatter(i * 3 + 5, 6)
        return (
          <g key={i} transform={`translate(${x} ${y})`} fill={BLOSSOM[i % BLOSSOM.length]}>
            {range(5).map((petal) => (
              <circle key={petal} cy={-r * 0.8} r={r * 0.7} transform={`rotate(${petal * 72})`} />
            ))}
            <circle r={r * 0.45} fill="#f2c14e" />
          </g>
        )
      })}
      {range(60).map((i) => (
        <ellipse
          key={i}
          rx="7"
          ry="4"
          fill="#f29bbb"
          opacity="0.8"
          transform={`translate(${scatter(i + 41, WIDTH)} ${60 + scatter(i * 11 + 2, 160)}) rotate(${scatter(i + 17, 180)})`}
        />
      ))}
      <path d="M0 240C320 200 640 250 960 232s420-30 640-6v54H0z" fill="#eef6ee" />
      {range(12).map((i) => {
        const x = 1060 + i * 46 + scatter(i + 8, 20)
        const y = 196 + scatter(i * 5 + 1, 34)
        return (
          <g key={i}>
            <path d={`M${x} ${y}v44M${x} ${y + 40}q-4-20-18-24M${x} ${y + 40}q4-20 18-24`} fill="none" stroke="#3f7d4a" strokeWidth="4" />
            <path d={`M${x - 13} ${y - 22}l7 9 6-13 6 13 7-9v14a13 13 0 01-26 0z`} fill={['#d6336c', '#f08c2e', '#8e5bd1'][i % 3]} />
          </g>
        )
      })}
    </Art>
  )
}

/** A sun over the sea, with a beach umbrella and ball on the sand. */
function Summer() {
  return (
    <Art>
      <Sky id="summersky" stops={[[0, '#7cc6ee'], [1, '#fdf0d0']]} />
      <circle cx="990" cy="72" r="70" fill="#ffe08a" opacity="0.5" />
      <circle cx="990" cy="72" r="46" fill="#ffc83d" />
      {[[260, 60], [700, 42], [1380, 76]].map(([x, y]) => (
        <path key={x} d={`M${x} ${y}a22 22 0 0140-12 28 28 0 0150 6 18 18 0 01-4 34h-78a15 15 0 01-8-28z`} fill="#fff" opacity="0.85" />
      ))}
      <path d="M0 160h1600v120H0z" fill="#5fb6cf" />
      {[[176, '#86cbdc'], [198, '#a9dbe4']].map(([y, color]) => (
        <path
          key={y}
          d={`M0 ${y}${range(16)
            .map((i) => ` q50 ${i % 2 ? 14 : -14} 100 0`)
            .join('')}V280H0z`}
          fill={color as string}
        />
      ))}
      <path d="M0 232C300 206 640 240 960 222s440-26 640-2v60H0z" fill="#f7efe0" />
      <g transform="translate(-60 0)">
      <path d="M1180 122l26 122" stroke="#8a5a3b" strokeWidth="6" strokeLinecap="round" />
      <path d="M1080 142c6-92 176-118 204-26-20-10-34-6-48 6-16-14-36-12-52 4-14-12-34-8-48 10-16-10-36-8-56 6z" fill="#e8504f" />
      <path d="M1180 66c-30 14-48 42-48 70 14-18 34-22 48-10z M1180 66c28 8 50 30 56 56-16-14-36-12-52 4z" fill="#fff" opacity="0.9" />
      </g>
      <g transform="translate(1210 228)">
        <circle r="24" fill="#fff" />
        <path d="M0-24a24 24 0 0121 36L0 0z" fill="#e8504f" />
        <path d="M0 0l-21 12A24 24 0 01-21-12z" fill="#0a6c96" />
        <path d="M0 0l21 12A24 24 0 010 24z" fill="#ffc83d" />
      </g>
    </Art>
  )
}

const LEAVES = ['#e8702a', '#c8401f', '#f2a93b', '#9a5b1e']

/** Falling leaves over pumpkins at dusk. */
function Fall() {
  return (
    <Art>
      <Sky id="autumnsky" stops={[[0, '#8a4524'], [0.6, '#5a2e1c'], [1, '#22160f']]} />
      {range(85).map((i) => (
        <path
          key={i}
          d="M0-18C10-12 16-2 8 8 5 12 2 13 0 14c-2-1-5-2-8-6-8-10-2-20 8-26zM0-10V22"
          fill={LEAVES[i % LEAVES.length]}
          stroke={LEAVES[i % LEAVES.length]}
          strokeWidth="1.5"
          opacity={0.45 + scatter(i + 60, 0.5)}
          transform={`translate(${scatter(i + 5, WIDTH)} ${scatter(i * 9 + 4, 210)}) rotate(${scatter(i + 33, 360)}) scale(${0.45 + scatter(i + 77, 0.6)})`}
        />
      ))}
      <path d="M0 232C300 190 620 245 940 218s440-30 660 4v58H0z" fill="#3a2314" />
      {[[1075, 222, 0.6], [1170, 214, 1], [1262, 228, 0.7], [1400, 208, 0.85], [1500, 218, 0.6]].map(([x, y, size]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
          <path d="M-3-30q0-16 14-20l5 8q-10 3-9 13z" fill="#5d7a2e" />
          <ellipse cx="-20" rx="24" ry="30" fill="#d9651f" />
          <ellipse cx="20" rx="24" ry="30" fill="#d9651f" />
          <ellipse rx="24" ry="33" fill="#f08c2e" />
        </g>
      ))}
      <path d="M0 252C320 232 680 268 1000 250s400-14 600 0v30H0z" fill="#22160f" />
    </Art>
  )
}

/** The side of one square in the pixel art. */
const PX = 8

/** A small figure drawn from rows of letters, one square each. A dot is left clear. */
function Sprite({ x, y, rows, colors }: { x: number; y: number; rows: string[]; colors: Record<string, string> }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {rows.flatMap((row, r) =>
        [...row].map((key, c) =>
          key === '.' ? null : <rect key={`${r}-${c}`} x={c * PX} y={r * PX} width={PX} height={PX} fill={colors[key]} />,
        ),
      )}
    </g>
  )
}

const COIN = ['.gg.', 'glgg', 'glgg', 'glgg', 'glgg', '.gg.']
const HERO = ['..hhhh..', '.hhhhhh.', '.hssese.', '..ssss..', '.tttttt.', 'sttyytts', '..tttt..', '..b..b..', '.bb..bb.']
const SLIME = ['..mmmm..', '.mmmmmm.', 'mwemmwem', 'mmmmmmmm', 'mmmmmmmm', 'm.mm.mm.']

/**
 * A night level from a video game: ledges, coins, a hero and a slime. It is three pictures on
 * top of each other, so that a wide or short box keeps both the sky and the ground. The figures
 * stand between the ledges, never under one, and clear of the title.
 */
function Pixel() {
  return (
    <>
    <Art>
      <g shapeRendering="crispEdges">
        <Sky id="pixelsky" stops={[[0, '#2d2a6e'], [1, '#14132b']]} />
        {range(70).map((i) => (
          <rect
            key={i}
            x={Math.floor(scatter(i + 4, WIDTH) / PX) * PX}
            y={Math.floor(scatter(i + 610, 180) / PX) * PX}
            width={i % 9 ? 4 : 8}
            height={i % 9 ? 4 : 8}
            fill="#fff"
            opacity={0.3 + scatter(i + 25, 0.5)}
          />
        ))}
      </g>
    </Art>
    <Art bottom>
      <g shapeRendering="crispEdges">
        {/* Stepped hills, the far ones first. */}
        <path d="M0 208h120v-24h80v-24h120v24h80v24h240v-16h96v-24h112v24h96v16h72v-40h88v-32h112v32h88v32h144v-24h152v104H0z" fill="#25245a" />
        <path d="M0 232h240v-16h160v16h480v-24h80v-16h96v16h80v24h464v48H0z" fill="#1d4a52" />
        <pattern id="ground" width="32" height="32" patternUnits="userSpaceOnUse" y="268">
          <rect width="32" height="32" fill="#7a3f2a" />
          <path d="M0 14h32v2H0zM0 30h32v2H0zM14 0h2v14h-2zM30 16h2v14h-2z" fill="#4a2318" />
        </pattern>
        <rect y="268" width={WIDTH} height="12" fill="url(#ground)" />
        <rect y="268" width={WIDTH} height="6" fill="#63c25a" />
        <Sprite x={1144} y={196} rows={HERO} colors={{ h: '#c9a0ff', s: '#ffd3a8', e: '#2a1f33', t: '#2ec4a6', y: '#ffc83d', b: '#e8e6ff' }} />
        <Sprite x={1072} y={220} rows={SLIME} colors={{ m: '#7be07b', w: '#fff', e: '#14132b' }} />
      </g>
    </Art>
    <Art>
      <g shapeRendering="crispEdges">
        <g transform="translate(-1140 0)">
        <path d="M1456 24h48v8h16v16h8v48h-8v16h-16v8h-48v-8h-16V96h-8V48h8V32h16z" fill="#e8e6ff" />
        <path d="M1464 48h16v16h-16zM1488 80h16v16h-16zM1448 88h8v8h-8z" fill="#c4c1ee" />
        </g>
        {/* Brick ledges. The one in the middle is what a phone shows. */}
        {[[640, 64, 3], [920, 112, 3], [1224, 136, 4]].map(([x, y, count]) =>
          range(count).map((i) => (
            <g key={`${x}-${i}`} transform={`translate(${x + i * 40} ${y})`}>
              <rect width="40" height="24" fill="#c8693a" />
              <path d="M0 0h40v4H0z" fill="#eb9560" />
              <path d="M0 20h40v4H0zM36 4h4v16h-4zM18 4h4v8h-4zM0 12h40v3H0z" fill="#7a3720" />
            </g>
          )),
        )}
        {[[656, 8], [696, 8], [736, 8], [936, 56], [1000, 56], [1244, 80], [1348, 80]].map(([x, y]) => (
          <Sprite key={x} x={x} y={y} rows={COIN} colors={{ g: '#ffc83d', l: '#fff0b0' }} />
        ))}
      </g>
    </Art>
    </>
  )
}

const BEAMS: [number, number, string][] = [
  [330, 190, '#ff4fa0'],
  [640, 760, '#35c9d6'],
  [900, 830, '#ff9f1c'],
  [1130, 1040, '#8f6bff'],
  [1390, 1280, '#ff9f1c'],
]

/**
 * A club stage: colored spotlights, with a bass guitar leaning by its amp. The stage is its own
 * picture, so that a wide box keeps it. The bass is where a phone shows it, clear of the title.
 */
function Bass() {
  return (
    <>
    <Art>
      <Sky id="clubsky" stops={[[0, '#241a3a'], [1, '#0e0c14']]} />
      {BEAMS.map(([from, to, color], i) => (
        <g key={from}>
          <linearGradient id={`beam${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.6" />
            <stop offset="1" stopColor={color} stopOpacity="0.05" />
          </linearGradient>
          <path d={`M${from - 9} 34h18L${to + 75} 280h-150z`} fill={`url(#beam${i})`} />
        </g>
      ))}
      <path d={`M0 8h1600M0 28h1600M0 28${range(40).map(() => 'l20-20 20 20').join('')}`} fill="none" stroke="#4b4658" strokeWidth="3" />
      {BEAMS.map(([from, , color]) => (
        <g key={from}>
          <path d={`M${from - 10} 22h20l5 18h-30z`} fill="#2f2b39" />
          <ellipse cx={from} cy="40" rx="13" ry="4" fill={color} />
        </g>
      ))}
      {range(22).map((i) => (
        <g
          key={i}
          fill="#ffe2b8"
          opacity={0.25 + scatter(i + 12, 0.45)}
          transform={`translate(${i * 73 + scatter(i + 3, 40)} ${65 + scatter(i * 7 + 2, 110)}) rotate(${scatter(i + 30, 30) - 15}) scale(${0.7 + scatter(i + 50, 0.5)})`}
        >
          <ellipse rx="8" ry="6" transform="rotate(-20)" />
          <path d="M5-2v-30q14 4 14 18-4-9-11-9v21z" />
        </g>
      ))}
    </Art>
    <Art bottom>
      <path d="M0 240h1600v40H0z" fill="#2b2029" />
      <path d="M0 240h1600v4H0z" fill="#ff9f1c" opacity="0.7" />
      <path d="M0 262h1600M180 244v18M520 262v18M860 244v18M1240 262v18M1470 244v18" stroke="#170f16" strokeWidth="2" />

      {/* The amp: a head on a cabinet of four speakers. */}
      <g>
        <rect x="1070" y="122" width="132" height="36" rx="5" fill="#191720" stroke="#6a6478" strokeWidth="2" />
        <rect x="1078" y="130" width="116" height="20" rx="2" fill="#c9c3cf" />
        {range(6).map((i) => (
          <circle key={i} cx={1090 + i * 17} cy="140" r="5" fill="#191720" />
        ))}
        <circle cx="1188" cy="140" r="3" fill="#ff5a4f" />
        <rect x="1064" y="160" width="144" height="92" rx="6" fill="#191720" stroke="#6a6478" strokeWidth="2" />
        <rect x="1073" y="169" width="126" height="74" rx="3" fill="#2a2731" />
        {[[1105, 188], [1167, 188], [1105, 224], [1167, 224]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="17" fill="#121116" stroke="#4b4658" strokeWidth="2" />
            <circle cx={x} cy={y} r="6" fill="#4b4658" />
          </g>
        ))}
      </g>

      {/* A pedal, and its cable to the bass and on to the amp. */}
      <path d="M916 252c-40 22 30 30 60 12s30-14 40-20M928 244c30-30 10 30 80 22s40-24 58-30" fill="none" stroke="#08070a" strokeWidth="3" />
      <rect x="896" y="236" width="36" height="18" rx="3" fill="#35c9d6" />
      <circle cx="906" cy="242" r="3" fill="#121116" />
      <circle cx="922" cy="242" r="3" fill="#121116" />
      <rect x="908" y="247" width="12" height="4" fill="#e6e2ea" />

      {/* The bass, drawn upright from the bottom of its body, then leaned toward the amp. */}
      <g transform="translate(1008 253) rotate(11) scale(0.8)">
        <path d="M0 0C-24 0-34-11-32-26c1-9 11-12 11-19 0-9-12-17-9-30 3-10 14-4 20 9h20c5-9 14-12 17-4 3 9-8 17-8 25s13 9 13 22C32-8 20 0 0 0z" fill="#e8504f" stroke="#ffb3a8" strokeWidth="1.5" />
        <path d="M-14-58h24c-2 12 12 20 10 34-2 10-18 8-22 0s-18-12-12-34z" fill="#f7efe0" />
        <path d="M-5-58h10v-86H-5z" fill="#d9a066" />
        <path d="M-3.500-58h7v-86h-7z" fill="#5a3a2a" />
        <path d={range(9).map((i) => `M-3.500 ${-64 - i * 9}h7`).join('')} stroke="#d6d2da" strokeWidth="1" />
        <path d="M-5-142l-6-10v-22q0-8 9-8t8 10l-1 30z" fill="#d9a066" />
        {range(4).map((i) => (
          <g key={i} fill="#e6e2ea">
            <path d={`M-10 ${-174 + i * 8}h-7`} stroke="#e6e2ea" strokeWidth="2" />
            <circle cx="-19" cy={-174 + i * 8} r="3.500" />
          </g>
        ))}
        <path d="M-10-44h20v7h-20zM-10-30h20v7h-20z" fill="#191720" />
        <path d="M-9-15h18v6H-9z" fill="#c9c3cf" />
        <path d="M-3-12v-136M-1-12v-144M1-12v-152M3-12v-160" stroke="#fff" strokeWidth="0.7" opacity="0.85" />
      </g>
    </Art>
    </>
  )
}

const PRINTS = ['#f2a65a', '#6fb3d2', '#8fbf7f', '#c58bc9', '#e8766a']

/**
 * A mirrorless camera on a tripod at sunset, under a line of drying prints. It is four pictures on
 * top of each other, so that a wide box keeps the ground, with the prints behind the camera. The
 * camera is where a phone shows it, clear of the title.
 */
function Photo() {
  return (
    <>
    <Art>
      <Sky id="goldenhour" stops={[[0, '#1f2f4a'], [0.55, '#8a4f62'], [1, '#e8894f']]} />
    </Art>
    <Art bottom>
      <circle cx="740" cy="196" r="66" fill="#ffd27a" opacity="0.3" />
      <circle cx="740" cy="196" r="42" fill="#ffd27a" />
      <path d="M0 216l150-74 110 52 130-82 170 108 120-44 130 46 190-108 150 92 140-58 130 62 180-70v150H0z" fill="#4d3a55" />
      <path d="M0 240l200-52 170 38 210-44 220 50 190-36 230 40 200-48 180 30v62H0z" fill="#2b2a3d" />
      <path d="M0 254C300 232 640 262 940 248s420-20 660 2v30H0z" fill="#161a24" />
    </Art>
    <Art>
      <path
        d={`M0 14${range(WIDTH / SWAG)
          .map((i) => ` Q${i * SWAG + SWAG / 2} 40 ${(i + 1) * SWAG} 14`)
          .join('')}`}
        fill="none"
        stroke="#e8edf1"
        strokeWidth="2"
        opacity="0.7"
      />
      {range((WIDTH / SWAG) * 2).map((i) => {
        // Two prints hang from each swag of the line.
        const t = i % 2 ? 0.72 : 0.28
        const x = Math.floor(i / 2) * SWAG + t * SWAG
        const y = 14 + 52 * t * (1 - t)
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${scatter(i + 14, 14) - 7})`}>
            <rect x="-25" y="2" width="50" height="58" rx="2" fill="#f7f3ea" />
            <rect x="-20" y="7" width="40" height="38" fill={PRINTS[i % PRINTS.length]} />
            <circle cx={scatter(i + 8, 20) - 10} cy="18" r="5" fill="#fff3c4" />
            <path d="M-20 45v-8l13-14 10 11 7-7 10 11v7z" fill="#2b3a4a" />
            <rect x="-4" y="-4" width="8" height="13" rx="2" fill="#d9a066" />
          </g>
        )
      })}
    </Art>
    <Art bottom>
      <g stroke="#0c0e13" strokeWidth="7" strokeLinecap="round">
        <path d="M990 204l-44 62M990 204l44 62M990 204v60" />
      </g>
      <rect x="974" y="196" width="32" height="12" rx="3" fill="#0c0e13" />

      {/* The camera from the front: grip, viewfinder in the middle, orange ring at the lens mount. */}
      <g>
        <path d="M966 132l8-16h32l8 16z" fill="#1d2027" stroke="#5d7080" strokeWidth="1.500" />
        <rect x="978" y="110" width="24" height="6" rx="1" fill="#5d7080" />
        <rect x="934" y="123" width="22" height="9" rx="2" fill="#3b424d" />
        <rect x="1022" y="123" width="26" height="9" rx="2" fill="#3b424d" />
        <rect x="922" y="131" width="136" height="68" rx="9" fill="#1d2027" stroke="#5d7080" strokeWidth="1.500" />
        <rect x="922" y="131" width="30" height="68" rx="9" fill="#12141a" />
        <circle cx="937" cy="139" r="4" fill="#c9d2da" />
        <circle cx="996" cy="165" r="39" fill="#f26b21" />
        <circle cx="996" cy="165" r="35" fill="#0c0e13" />
        <circle cx="996" cy="165" r="28" fill="#20252e" stroke="#4a535f" strokeWidth="2" />
        <circle cx="996" cy="165" r="18" fill="#17304a" />
        <circle cx="996" cy="165" r="9" fill="#0a1522" />
        <ellipse cx="988" cy="156" rx="7" ry="4" fill="#cfe8ff" opacity="0.8" transform="rotate(-40 988 156)" />
      </g>

      {/* Studio lights for wider screens: a beauty dish and a softbox, both turned to the camera. */}
      <g stroke="#0c0e13" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M1160 150v108M1160 230l-28 30M1160 230l28 30" />
        <path d="M1290 160v98M1290 230l-28 30M1290 230l28 30" />
      </g>
      <g>
        <path d="M1128 146L1070 104v100z" fill="#fff3d6" opacity="0.14" />
        {/* The dish: a shallow bowl on its flash head, with the small round reflector in front. */}
        <rect x="1152" y="134" width="30" height="24" rx="5" fill="#1d2027" stroke="#5d7080" strokeWidth="1.500" />
        <path d="M1132 108Q1166 122 1166 146T1132 184z" fill="#3b424d" stroke="#8a9aa8" strokeWidth="2" />
        <ellipse cx="1132" cy="146" rx="15" ry="38" fill="#f7f3ea" stroke="#c9d2da" strokeWidth="3" />
        <path d="M1132 146h-18" stroke="#8a9aa8" strokeWidth="3" />
        <ellipse cx="1112" cy="146" rx="5" ry="13" fill="#c9d2da" stroke="#5d7080" strokeWidth="2" />
      </g>
      <g>
        <path d="M1244 112L1200 100v130l44-28z" fill="#fff3d6" opacity="0.14" />
        <path d="M1244 112l46 30v30l-46 30z" fill="#1d2027" stroke="#5d7080" strokeWidth="1.500" />
        <rect x="1284" y="144" width="24" height="26" rx="5" fill="#12141a" stroke="#5d7080" strokeWidth="1.500" />
        <path d="M1236 108l12 4v90l-12 4z" fill="#fffaf0" />
      </g>
    </Art>
    </>
  )
}

const ART: Record<Theme, () => ReactNode> = {
  lights: Lights,
  wrap: GiftWrap,
  snow: Snow,
  birthday: Birthday,
  anniversary: Anniversary,
  spring: Spring,
  summer: Summer,
  fall: Fall,
  pixel: Pixel,
  bass: Bass,
  photo: Photo,
}

/** A theme's picture on its own. An unknown theme gets the lights. */
export function ThemeArt({ theme }: { theme?: Theme }) {
  const Picture = ART[theme ?? 'lights'] ?? Lights
  return <Picture />
}

type Props = { title: string; theme?: Theme; countdown?: string | null; children?: ReactNode }

/** The top of a recipient's page: the art, with the list's title over it. */
export default function Banner({ title, theme, countdown, children }: Props) {
  return (
    <header className="banner">
      <ThemeArt theme={theme} />
      <div className="banner-text">
        <h1>{title}</h1>
        {countdown && <p className="countdown">{countdown}</p>}
        {children && <p>{children}</p>}
      </div>
    </header>
  )
}
