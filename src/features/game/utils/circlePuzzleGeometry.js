// Circular jigsaw generator: concentric rings, staggered cuts, round-knob tabs.
// Output: [{ path, center }] in a coordinate space centred on (0, 0).

const TAU = Math.PI * 2

// ---- Tweak these ---------------------------------------------------------
const CENTER_RADIUS = 36 // radius of the middle piece
const OUTER_RADIUS = 180 // radius of the whole puzzle
const RING_COUNT = 4 // rings around the centre (more rings = more pieces)
const PIECE_ASPECT = 1.2 // piece length vs ring thickness (lower = more pieces)
const DEFAULT_SEED = 7 // same seed = same puzzle on every client
// --------------------------------------------------------------------------

const circlePoint = (radius, angle, tangentOffset = 0) => [
  radius * Math.cos(angle) - tangentOffset * Math.sin(angle),
  radius * Math.sin(angle) + tangentOffset * Math.cos(angle),
]

const fmt = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`
const normalize = (angle) => ((angle % TAU) + TAU) % TAU
const angularDistance = (a, b) => {
  const d = Math.abs(a - b) % TAU
  return Math.min(d, TAU - d)
}

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Mushroom knob as 6 cubic segments, in [along, out] units relative to the
// tab centre (multiplied by the tab size k). Starts at (-0.16, 0), ends at (0.16, 0).
const TAB = [
  [-0.09, 0], [-0.06, 0.03], [-0.06, 0.08],
  [-0.06, 0.11], [-0.11, 0.12], [-0.11, 0.17],
  [-0.11, 0.231], [-0.0608, 0.28], [0, 0.28],
  [0.0608, 0.28], [0.11, 0.231], [0.11, 0.17],
  [0.11, 0.12], [0.06, 0.11], [0.06, 0.08],
  [0.06, 0.03], [0.09, 0], [0.16, 0],
]
const TAB_HALF = 0.16

// Cubic control points that follow a circular arc exactly.
function arcCubic(radius, from, to) {
  const handle = (4 / 3) * Math.tan((to - from) / 4) * radius
  const p0 = circlePoint(radius, from)
  const p3 = circlePoint(radius, to)
  return [
    [p0[0] - handle * Math.sin(from), p0[1] + handle * Math.cos(from)],
    [p3[0] + handle * Math.sin(to), p3[1] - handle * Math.cos(to)],
    p3,
  ]
}

// Curved edge (along a ring boundary), canonical direction = increasing angle.
// sign: +1 knob points outward, -1 knob points inward, 0 = plain arc.
function arcEdge(radius, from, to, sign, rand, thickness) {
  const length = radius * (to - from)
  const start = circlePoint(radius, from)
  const k = Math.min(thickness * 1.4 * (0.92 + rand() * 0.16), length * 1.6)
  if (!sign || k < thickness * 0.8) return [start, ...arcCubic(radius, from, to)]

  const slack = length / 2 - TAB_HALF * k
  const middle = (from + to) / 2 + ((rand() - 0.5) * slack * 0.5) / radius
  const a1 = middle - (TAB_HALF * k) / radius
  const a2 = middle + (TAB_HALF * k) / radius

  const points = [start, ...arcCubic(radius, from, a1)]
  for (const [along, out] of TAB) {
    points.push(circlePoint(radius + sign * out * k, middle + (along * k) / radius))
  }
  points.push(...arcCubic(radius, a2, to))
  return points
}

// Straight edge (radial cut), canonical direction = inner -> outer.
// sign: +1 knob points toward increasing angle, -1 the other way.
function radialEdge(inner, outer, angle, sign, rand) {
  const length = outer - inner
  const k = length * 1.4 * (0.92 + rand() * 0.16)
  const middle = length / 2 + (rand() - 0.5) * (length / 2 - TAB_HALF * k) * 0.5
  const at = (along, out = 0) => circlePoint(inner + along, angle, sign * out)
  const line = (a, b) => [at(a + (b - a) / 3), at(a + ((b - a) * 2) / 3), at(b)]

  const points = [at(0), ...line(0, middle - TAB_HALF * k)]
  for (const [along, out] of TAB) points.push(at(middle + along * k, out * k))
  points.push(...line(middle + TAB_HALF * k, length))
  return points
}

const reversed = (points) => points.slice().reverse()

// points[0] is assumed to be the current pen position.
function curves(points) {
  let d = ''
  for (let i = 1; i < points.length; i += 3) {
    d += ` C ${fmt(points[i])} ${fmt(points[i + 1])} ${fmt(points[i + 2])}`
  }
  return d
}

export function createCirclePuzzlePieces(seed = DEFAULT_SEED) {
  const rand = mulberry32(seed)
  const thickness = (OUTER_RADIUS - CENTER_RADIUS) / RING_COUNT
  const radii = Array.from({ length: RING_COUNT + 1 }, (_, i) => CENTER_RADIUS + i * thickness)

  // 1) Cut angles for every ring (staggered, slightly jittered, and snapped to
  //    the previous ring's cuts when they'd be almost aligned anyway).
  const rings = [[]] // rings[0] = centre piece (no cuts)
  for (let ring = 1; ring <= RING_COUNT; ring++) {
    const mid = (radii[ring - 1] + radii[ring]) / 2
    const count = Math.max(6, Math.round((TAU * mid) / (thickness * PIECE_ASPECT)))
    const step = TAU / count
    const offset = rand() * step
    const previous = rings[ring - 1]
    const angles = Array.from({ length: count }, (_, j) => {
      const angle = normalize(offset + j * step + (rand() - 0.5) * step * 0.18)
      const near = previous.find((p) => angularDistance(angle, p) < step * 0.3)
      return near === undefined ? angle : near
    }).sort((x, y) => x - y)
    rings.push(angles)
  }

  // 2) Ring boundaries. Neighbouring rings have different piece counts, so each
  //    boundary circle is split wherever EITHER ring has a cut, and every
  //    sub-arc gets its own knob/socket (shared exactly by both pieces).
  const boundaries = radii.map((radius, b) => {
    const inner = rings[b] || []
    const outer = rings[b + 1] || []
    const breaks = [...new Set([...inner, ...outer])].sort((x, y) => x - y)
    const arcs = breaks.map((from, i) => {
      const to = i < breaks.length - 1 ? breaks[i + 1] : breaks[0] + TAU
      const sign = b === RING_COUNT ? 0 : rand() < 0.5 ? 1 : -1 // outer edge stays a clean circle
      return { from, to, points: arcEdge(radius, from, to, sign, rand, thickness) }
    })
    return { breaks, arcs }
  })

  const collectArcs = (boundary, a, b) => {
    const { breaks, arcs } = boundaries[boundary]
    let index = breaks.indexOf(a)
    const result = []
    let covered = 0
    while (covered < b - a - 1e-7) {
      const arc = arcs[index]
      result.push(arc)
      covered += arc.to - arc.from
      index = (index + 1) % arcs.length
    }
    return result
  }

  // 3) Radial cuts (one shared edge per cut).
  const radial = rings.map((angles, ring) =>
    ring === 0
      ? []
      : angles.map((angle) =>
          radialEdge(radii[ring - 1], radii[ring], angle, rand() < 0.5 ? 1 : -1, rand),
        ),
  )

  // 4) Build the pieces.
  const pieces = []

  // Centre piece: the whole inner boundary circle, knobs and all.
  const centreArcs = boundaries[0].arcs
  pieces.push({
    path: `M ${fmt(centreArcs[0].points[0])}${centreArcs.map((arc) => curves(arc.points)).join('')} Z`,
    center: [0, 0],
  })

  for (let ring = 1; ring <= RING_COUNT; ring++) {
    const angles = rings[ring]
    const count = angles.length
    for (let j = 0; j < count; j++) {
      const a = angles[j]
      const b = j + 1 < count ? angles[j + 1] : angles[0] + TAU

      const startEdge = radial[ring][j] // inner -> outer at angle a
      const endEdge = reversed(radial[ring][(j + 1) % count]) // outer -> inner at angle b
      const outerArcs = collectArcs(ring, a, b) // increasing angle
      const innerArcs = collectArcs(ring - 1, a, b).reverse().map((arc) => reversed(arc.points))

      const path =
        `M ${fmt(startEdge[0])}` +
        curves(startEdge) +
        outerArcs.map((arc) => curves(arc.points)).join('') +
        curves(endEdge) +
        innerArcs.map(curves).join('') +
        ' Z'

      pieces.push({
        path,
        center: circlePoint((radii[ring - 1] + radii[ring]) / 2, (a + b) / 2),
      })
    }
  }

  return pieces
}