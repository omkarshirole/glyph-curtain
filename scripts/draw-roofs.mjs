// Draws the six roof illustrations and saves them as WebP. Run: npm run roofs
import { mkdirSync } from "node:fs"
import sharp from "sharp"

const W = 1280
const CX = W / 2
const OUT = new URL("../components/ui/roofs/", import.meta.url)

let seed = 1
const rnd = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const f = (n) => n.toFixed(1)
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** Blend two hex colours, t from 0 to 1. */
const mix = (a, b, t) => {
  const [p, q] = [rgb(a), rgb(b)]
  return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, "0")).join("")
}
const dark = (c, t) => mix(c, "#120b08", t)
const light = (c, t) => mix(c, "#fff3d6", t)

const poly = (pts, fill, extra = "") => `<path d="M${pts.map(([x, y]) => f(x) + " " + f(y)).join("L")}Z" fill="${fill}" ${extra}/>`
const line = (pts, stroke, w, extra = "") =>
  `<path d="M${pts.map(([x, y]) => f(x) + " " + f(y)).join("L")}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" ${extra}/>`
const dot = (x, y, r, fill, extra = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`
/** A rounded moulding: outline, body and a highlight along the top edge. */
const cord = (pts, c, w) =>
  line(pts, dark(c, 0.72), w) + line(pts, c, w * 0.68) + line(pts.map(([x, y]) => [x, y - w * 0.14]), light(c, 0.45), w * 0.14, 'opacity=".8"')
/** Points of a curl that starts at x,y and winds inward. dir 1 opens right. */
const curl = (x, y, r, dir, turns = 1.35) => {
  const pts = []
  for (let i = 0; i <= 40; i++) {
    const k = i / 40
    const a = Math.PI / 2 - k * turns * Math.PI * 2
    const q = r * (1 - k * 0.78)
    pts.push([x + dir * Math.cos(a) * q, y - r + Math.sin(a) * q])
  }
  return pts
}

/**
 * A tiled slope seen from the front: rows of barrel tiles between a ridge
 * (half width top) and an eave (half width bot) whose corners sweep up by lift.
 */
function slope({ y0, h, top, bot, lift, flare = 1.7, pow = 3, pitch, courses, tile, trough }) {
  const half = (s) => top + (bot - top) * s ** flare
  const y = (x, s) => y0 + h * s - lift * (Math.abs(x - CX) / bot) ** pow * s * s
  let g = ""
  const n = Math.floor(bot / pitch)
  for (let j = courses - 1; j >= 0; j--) {
    const s0 = j / courses
    const s1 = (j + 1) / courses
    for (let k = -n; k <= n; k++) {
      const x = CX + k * pitch
      if (Math.abs(x - CX) > half(s1) - pitch * 0.2) continue
      const ya = y(x, s0)
      const yb = y(x, s1) + 3
      // lit from the upper left, darker toward the right and under each course
      const c = mix(light(tile, 0.1 + rnd() * 0.12), dark(tile, 0.35), 0.18 + 0.4 * ((x - CX) / bot + 1) * 0.5 + rnd() * 0.22)
      const w = pitch * 0.34
      g += rect(x - pitch / 2, ya, pitch + 0.5, yb - ya, dark(trough, 0.1 + rnd() * 0.18))
      g += `<path d="M${f(x - w)} ${f(ya)}V${f(yb - 1)}Q${f(x)} ${f(yb + 5)} ${f(x + w)} ${f(yb - 1)}V${f(ya)}Z" fill="${c}"/>`
      g += rect(x + w * 0.35, ya, w * 0.65, yb - ya, dark(c, 0.45), 'opacity=".55"')
      g += rect(x - w * 0.6, ya + 1, w * 0.42, yb - ya - 3, light(c, 0.5), 'opacity=".55"')
      g += `<path d="M${f(x - w)} ${f(yb - 1)}Q${f(x)} ${f(yb + 5)} ${f(x + w)} ${f(yb - 1)}" fill="none" stroke="${dark(tile, 0.8)}" stroke-width="1.6" opacity=".75"/>`
    }
  }
  const edge = (dir) => Array.from({ length: 25 }, (_, i) => [CX + dir * half(i / 24), y(CX + dir * half(i / 24), i / 24)])
  const eave = Array.from({ length: 61 }, (_, i) => CX - bot + (2 * bot * i) / 60).map((x) => [x, y(x, 1)])
  const [left, right] = [edge(-1), edge(1)]
  const id = "s" + y0
  const clip = `<clipPath id="${id}">${poly([...left, ...eave.map(([x, v]) => [x, v + 9]), ...[...right].reverse()], "#000")}</clipPath>`
  const inside = (art) => clip + `<g clip-path="url(#${id})">${art}</g>`
  return { art: inside(g), inside, left, right, eave, eaveY: (x) => y(x, 1), pitch, n, bot }
}

/** The tiled slope with its shadowed soffit, rafter ends and round tile caps. */
function eaves(s, { cap, rafter, soffit, drop = 26 }) {
  const inner = s.eave.filter(([x]) => Math.abs(x - CX) < s.bot * 0.97)
  let g = poly([...inner, ...inner.map(([x, y]) => [CX + (x - CX) * 0.93, y + drop + (Math.abs(x - CX) / s.bot) ** 3 * 14]).reverse()], soffit)
  for (let k = -s.n; k <= s.n; k++) {
    const x = CX + k * s.pitch
    if (Math.abs(x - CX) > s.bot * 0.92) continue
    g += rect(x - s.pitch * 0.24, s.eaveY(x) + 9, s.pitch * 0.48, drop * 0.5, rafter, `stroke="${dark(rafter, 0.6)}" stroke-width="1.2"`)
  }
  g += line(s.eave, dark(soffit, 0.5), 7) + s.art
  for (let k = -s.n; k <= s.n; k++) {
    const x = CX + k * s.pitch
    if (Math.abs(x - CX) > s.bot - s.pitch * 0.4) continue
    const y = s.eaveY(x) + 3
    const r = s.pitch * 0.36
    g += dot(x, y, r, cap, `stroke="${dark(cap, 0.65)}" stroke-width="1.6"`) + dot(x, y, r * 0.42, dark(cap, 0.35)) + dot(x - r * 0.3, y - r * 0.35, r * 0.22, light(cap, 0.7))
  }
  return g
}

/** A painted beam with a repeating motif. The strings hang from its lower edge. */
function beam(y, w, h, ground, a, b, motif) {
  let g = rect(CX - w / 2, y, w, h, ground, `stroke="${dark(ground, 0.65)}" stroke-width="2"`)
  const n = Math.round(w / (h * 1.9))
  const step = w / n
  for (let i = 0; i < n; i++) g += motif(CX - w / 2 + step * (i + 0.5), y + h / 2, step, h, a, b)
  g += rect(CX - w / 2, y, w, h * 0.16, light(ground, 0.35), 'opacity=".6"') + rect(CX - w / 2, y + h * 0.84, w, h * 0.16, dark(ground, 0.5), 'opacity=".7"')
  return g
}
const lozenge = (x, y, w, h, a, b) =>
  poly([[x - w * 0.42, y], [x, y - h * 0.32], [x + w * 0.42, y], [x, y + h * 0.32]], a) + poly([[x - w * 0.2, y], [x, y - h * 0.16], [x + w * 0.2, y], [x, y + h * 0.16]], b)
const lotus = (x, y, w, h, a, b) =>
  [-0.26, 0, 0.26].map((d) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * 0.1)}" ry="${f(h * 0.3)}" fill="${d ? a : b}" transform="rotate(${d * 170} ${f(x)} ${f(y + h * 0.3)})"/>`).join("")

// #region roofs
/** A village hall: one broad terracotta slope with boat-prow corners. */
function vietnam() {
  const c = "#b4532f"
  const moss = "#6d7a45"
  const s = slope({ y0: 92, h: 176, top: 330, bot: 590, lift: 88, pow: 3.4, pitch: 21, courses: 11, tile: c, trough: "#5a2417" })
  let g = rect(CX - 480, 238, 960, 66, "#3a1d12") + beam(300, 984, 34, "#5b2c1b", "#d9a441", "#8f3b24", lotus)
  g += eaves(s, { cap: "#c8683c", rafter: "#8a4a2a", soffit: "#2c1610", drop: 34 })
  let lichen = ""
  for (let i = 0; i < 60; i++) {
    const x = CX + (rnd() - 0.5) * 900
    lichen += `<ellipse cx="${f(x)}" cy="${f(130 + rnd() * 120)}" rx="${f(6 + rnd() * 16)}" ry="${f(2 + rnd() * 4)}" fill="${moss}" opacity="${f(0.15 + rnd() * 0.25)}"/>`
  }
  g += s.inside(lichen)
  for (const [side, dir] of [[s.left, -1], [s.right, 1]]) {
    const [tx, ty] = side.at(-1)
    g += cord([...side, [tx + dir * 20, ty - 14], [tx + dir * 34, ty - 34]], "#c9774a", 17)
    g += cord(curl(tx + dir * 26, ty - 26, 17, -dir), "#d9a441", 8)
  }
  g += cord([[CX - 352, 74], [CX - 300, 88], [CX, 92], [CX + 300, 88], [CX + 352, 74]], "#c9774a", 26)
  for (const d of [-1, 1]) {
    g += cord(curl(CX + d * 340, 74, 26, -d), "#d9a441", 11)
    for (let i = 1; i < 6; i++) g += cord(curl(CX + d * i * 50, 80, 11, d, 0.9), "#d9a441", 5)
  }
  g += dot(CX, 54, 21, "#d9a441", 'stroke="#4a2410" stroke-width="4"') + dot(CX, 54, 11, "#b4532f") + dot(CX - 7, 46, 4, "#fff0c0")
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i * Math.PI) / 6
    g += line([[CX + Math.cos(a) * 26, 54 + Math.sin(a) * 26], [CX + Math.cos(a) * 38, 54 + Math.sin(a) * 38]], "#d9a441", 5)
  }
  return { art: g, h: 336 }
}

/** A garden pavilion: two tiers of jade glaze over vermilion beams. */
function china() {
  const jade = "#2f8268"
  const gold = "#dba640"
  const lower = slope({ y0: 296, h: 150, top: 372, bot: 600, lift: 62, pitch: 20, courses: 8, tile: jade, trough: "#143c35" })
  const upper = slope({ y0: 98, h: 126, top: 214, bot: 442, lift: 54, pitch: 20, courses: 7, tile: jade, trough: "#143c35" })
  let g = rect(CX - 466, 420, 932, 64, "#7d2015") + beam(480, 956, 38, "#b3311f", gold, "#1f5f73", lozenge)
  g += eaves(lower, { cap: gold, rafter: "#2a6f7d", soffit: "#241313", drop: 36 })
  g += rect(CX - 362, 216, 724, 84, "#a92d1d") + beam(262, 740, 30, "#1f5566", gold, "#b3311f", lozenge)
  for (let i = -4; i <= 4; i++) g += rect(CX + i * 88 - 8, 218, 16, 80, "#c43c26", 'stroke="#4b120c" stroke-width="2"')
  g += eaves(upper, { cap: gold, rafter: "#2a6f7d", soffit: "#241313", drop: 30 })
  g += cord([[CX - 376, 298], [CX + 376, 298]], gold, 18)
  for (const s of [lower, upper])
    for (const [side, dir] of [[s.left, -1], [s.right, 1]]) {
      const [tx, ty] = side.at(-1)
      g += cord([...side, [tx + dir * 16, ty - 16], [tx + dir * 20, ty - 34]], gold, 15)
      for (const i of [15, 18, 21]) {
        const [x, y] = side[i]
        g += poly([[x - dir * 7, y - 4], [x - dir * 4, y - 20], [x + dir * 5, y - 25], [x + dir * 7, y - 4]], gold, 'stroke="#5e3a10" stroke-width="2"')
      }
    }
  g += cord([[CX - 226, 92], [CX + 226, 92]], gold, 26)
  for (let i = -5; i <= 5; i++) g += dot(CX + i * 38, 91, 5.5, "#b3311f", 'stroke="#5e3a10" stroke-width="1.5"')
  for (const d of [-1, 1]) g += cord(curl(CX + d * 220, 84, 24, -d), gold, 12)
  // gourd finial
  g += dot(CX, 62, 20, gold, 'stroke="#5e3a10" stroke-width="3"') + dot(CX, 34, 13, gold, 'stroke="#5e3a10" stroke-width="3"') + poly([[CX - 5, 23], [CX, 4], [CX + 5, 23]], gold, 'stroke="#5e3a10" stroke-width="2"')
  g += dot(CX - 7, 55, 5, "#fff0c0") + dot(CX - 4, 30, 3.5, "#fff0c0")
  return { art: g, h: 520 }
}

/** A farmhouse temple: blue-grey tiles below a plastered gable. */
function japan() {
  const slate = "#5d7185"
  const wood = "#6b4530"
  const s = slope({ y0: 206, h: 170, top: 330, bot: 598, lift: 34, flare: 1.35, pow: 4, pitch: 22, courses: 9, tile: slate, trough: "#26313d" })
  let g = rect(CX - 530, 352, 1060, 52, dark(wood, 0.45)) + beam(400, 1084, 30, wood, "#c9a26a", "#3c2418", (x, y, w, h, a, b) => rect(x - w * 0.09, y - h * 0.3, w * 0.18, h * 0.6, a) + rect(x - w * 0.5, y - h * 0.5, w * 0.1, h, b))
  g += eaves(s, { cap: "#7f93a6", rafter: "#d8c3a0", soffit: "#1d1a1c", drop: 30 })
  // gable: plaster, lattice, then its own tiled slopes
  g += poly([[CX - 250, 214], [CX, 74], [CX + 250, 214]], "#ece2cc")
  g += `<clipPath id="g"><path d="M${CX - 205} 206L${CX} 92L${CX + 205} 206Z"/></clipPath><g clip-path="url(#g)">`
  for (let x = -200; x <= 200; x += 20) g += rect(CX + x - 4, 80, 8, 130, wood)
  g += rect(CX - 205, 150, 410, 9, dark(wood, 0.3)) + rect(CX - 205, 188, 410, 9, dark(wood, 0.3)) + "</g>"
  for (const d of [-1, 1]) {
    const rake = Array.from({ length: 21 }, (_, i) => [CX + d * (i / 20) * 336, 48 + 168 * (i / 20) ** 0.86 - 10 * Math.sin((i / 20) * Math.PI)])
    g += line(rake.map(([x, y]) => [x, y + 17]), dark(wood, 0.5), 20) + line(rake.map(([x, y]) => [x, y + 15]), "#8d5c3d", 13)
    g += line(rake, dark(slate, 0.7), 28) + line(rake, slate, 21)
    for (let i = 1; i < 20; i++) g += dot(rake[i][0], rake[i][1], 9, light(slate, 0.12), `stroke="${dark(slate, 0.6)}" stroke-width="2"`) + dot(rake[i][0] - 2, rake[i][1] - 3, 2.6, light(slate, 0.7))
    const side = d < 0 ? s.left : s.right
    const [tx, ty] = side.at(-1)
    g += cord([...side, [tx + d * 14, ty - 6]], "#71869a", 17) + dot(tx + d * 14, ty - 6, 12, "#8599ab", `stroke="${dark(slate, 0.7)}" stroke-width="3"`)
    g += cord(curl(CX + d * 334, 216, 15, -d, 1.1), "#8599ab", 8)
  }
  g += cord([[CX - 262, 214], [CX + 262, 214]], "#71869a", 16)
  // hanging gable pendant and ridge block
  g += `<path d="M${CX} 84C${CX + 34} 88 ${CX + 30} 124 ${CX} 142C${CX - 30} 124 ${CX - 34} 88 ${CX} 84Z" fill="#8d5c3d" stroke="#2d1a10" stroke-width="3"/>` + dot(CX, 108, 7, "#d9a441", 'stroke="#2d1a10" stroke-width="2"')
  g += rect(CX - 34, 20, 68, 38, "#71869a", `rx="8" stroke="${dark(slate, 0.75)}" stroke-width="4"`) + rect(CX - 26, 26, 52, 6, light(slate, 0.6), 'rx="3" opacity=".7"') + dot(CX, 42, 8, "#d9a441", 'stroke="#2d1a10" stroke-width="2"')
  for (const d of [-1, 1]) g += cord(curl(CX + d * 32, 24, 13, -d, 1), "#8599ab", 7)
  return { art: g, h: 430 }
}

/** A yurt crown: felt panels, woven bands and the open wooden ring on top. */
function kazakhstan() {
  const felt = "#ece0c4"
  const red = "#a8322a"
  const blue = "#22708a"
  const top = 96
  const base = 424
  const half = (k) => 128 + (585 - 128) * Math.sin((k * Math.PI) / 2) ** 1.12
  const y = (k, u) => top + (base - top) * k ** 1.25 + 26 * (1 - u * u) * (0.35 + k * 0.65)
  const at = (u, k) => [CX + u * half(k), y(k, u)]
  const span = (k, n = 48) => Array.from({ length: n + 1 }, (_, i) => at((i / n) * 2 - 1, k))
  const col = (u, a = 0, b = 1) => Array.from({ length: 25 }, (_, i) => at(u, a + ((b - a) * i) / 24))
  const dome = poly([...col(-1), ...span(1), ...col(1).reverse()], "#000")
  let g = `<clipPath id="d">${dome}</clipPath><g clip-path="url(#d)">`
  const panels = 22
  for (let i = 0; i < panels; i++) {
    const [u0, u1] = [Math.sin(((i / panels) * 2 - 1) * (Math.PI / 2)), Math.sin((((i + 1) / panels) * 2 - 1) * (Math.PI / 2))]
    const shade = 0.05 + 0.42 * ((u0 + 1) / 2) ** 1.6 + (i % 2) * 0.07
    g += poly([...col(u0), ...col(u1).reverse()], mix(felt, "#7d6647", shade))
    g += line(col(u0), "#8a7350", 2, 'opacity=".55"')
  }
  for (let i = 0; i < 900; i++) {
    const [x, yy] = at(rnd() * 2 - 1, rnd())
    g += line([[x, yy], [x + 3 + rnd() * 5, yy + rnd() * 3]], rnd() > 0.5 ? "#fffaf0" : "#8a7350", 1, 'opacity=".35"')
  }
  const band = (a, b, c) => poly([...span(a), ...span(b).reverse()], c, `stroke="${dark(c, 0.6)}" stroke-width="2"`)
  g += band(0.3, 0.42, red) + band(0.32, 0.335, "#dba640") + band(0.385, 0.4, "#dba640")
  g += band(0.74, 0.97, blue) + band(0.765, 0.785, "#dba640") + band(0.925, 0.945, "#dba640")
  // ram's-horn scrolls, narrower toward the sides as the dome turns away
  for (let i = -7; i <= 7; i++) {
    const a = (i / 8.6) * (Math.PI / 2)
    const [x, yy] = at(Math.sin(a), 0.9)
    const q = Math.max(0.22, Math.cos(a))
    const horn = [-1, 1].map((d) => line(curl(0, 0, 15, d, 1.05).map(([px, py]) => [px + d * 9, py]), felt, 6)).join("")
    g += `<g transform="translate(${f(x)} ${f(yy)}) scale(${f(q * 10) / 10} 1)">${horn}${line([[0, 4], [0, -34]], felt, 6)}${dot(0, -40, 6, "#dba640")}</g>`
  }
  for (let i = -11; i <= 11; i++) {
    const [x, yy] = at(Math.sin((i / 11.6) * (Math.PI / 2)), 0.36)
    const q = Math.max(0.2, Math.cos((i / 11.6) * (Math.PI / 2)))
    g += poly([[x - 11 * q, yy], [x, yy - 8], [x + 11 * q, yy], [x, yy + 8]], felt)
  }
  // rope and tassels at the hem
  g += "</g>" + line(col(-1), "#7d6647", 3) + line(col(1), "#6b5638", 3)
  g += cord(span(1), "#c79a55", 17)
  for (let i = -26; i <= 26; i++) {
    const [x, yy] = at(i / 26.5, 1)
    g += line([[x - 5, yy + 5], [x + 5, yy - 5]], "#6b4a20", 2.4)
    if (i % 2 === 0) g += poly([[x - 4, yy + 8], [x + 4, yy + 8], [x + 7, yy + 34], [x - 7, yy + 34]], i % 4 ? red : blue, `stroke="${dark(red, 0.6)}" stroke-width="1.5"`) + dot(x, yy + 10, 4.5, "#dba640")
  }
  // the crown ring: crossed bent poles over an open rim
  for (const d of [-1, 1])
    for (const o of [0, 34, 68]) {
      const arc = Array.from({ length: 21 }, (_, i) => [CX + d * (-118 + o + (i / 20) * (236 - o)), 98 - Math.sin((i / 20) * Math.PI) * (76 - o * 0.3)])
      g += cord(arc, "#a5622f", 11)
    }
  g += `<ellipse cx="${CX}" cy="106" rx="134" ry="22" fill="#4a2814"/><ellipse cx="${CX}" cy="101" rx="134" ry="21" fill="none" stroke="#5c3218" stroke-width="17"/><ellipse cx="${CX}" cy="99" rx="134" ry="21" fill="none" stroke="#b9713a" stroke-width="11"/>`
  for (let i = -6; i <= 6; i++) g += dot(CX + Math.sin((i / 6.6) * (Math.PI / 2)) * 134, 99 + Math.cos((i / 6.6) * (Math.PI / 2)) * 21, 4, "#ecc378")
  return { art: g, h: 490 }
}

/** A log house gable: shingles, painted fretwork and a carved attic window. */
function russia() {
  const wood = "#9c6236"
  const teal = "#2f7f86"
  const cream = "#f1e6cd"
  const apex = 92
  const foot = 640
  const wall = 520
  let g = `<clipPath id="r"><path d="M${CX - wall} ${foot}L${CX} ${apex + 30}L${CX + wall} ${foot}Z"/></clipPath><g clip-path="url(#r)">`
  for (let y = 120, i = 0; y < foot; y += 27, i++) {
    const c = mix(light(wood, 0.12), dark(wood, 0.3), rnd() * 0.6)
    g += rect(CX - wall, y, wall * 2, 27, c) + rect(CX - wall, y + 3, wall * 2, 5, light(c, 0.4), 'opacity=".6"') + rect(CX - wall, y + 20, wall * 2, 7, dark(c, 0.62))
    for (let k = 0; k < 9; k++) {
      const x = CX - wall + rnd() * wall * 2
      g += line([[x, y + 11 + rnd() * 7], [x + 30 + rnd() * 70, y + 11 + rnd() * 7]], dark(c, 0.4), 1.3, 'opacity=".6"')
    }
  }
  g += "</g>"
  // attic window with a sunburst head
  const wy = 560
  g += rect(CX - 74, 372, 148, wy - 372, cream, `stroke="${dark(wood, 0.7)}" stroke-width="4"`)
  g += `<path d="M${CX - 96} 372A96 88 0 0 1 ${CX + 96} 372Z" fill="${teal}" stroke="${dark(teal, 0.6)}" stroke-width="4"/>`
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i * Math.PI) / 8
    g += line([[CX + Math.cos(a) * 30, 368 + Math.sin(a) * 26], [CX + Math.cos(a) * 80, 368 + Math.sin(a) * 72]], cream, 7)
  }
  g += dot(CX, 366, 18, "#dba640", `stroke="${dark(wood, 0.7)}" stroke-width="3"`)
  g += rect(CX - 50, 394, 100, 140, "#28353d", `stroke="${teal}" stroke-width="9"`) + rect(CX - 4, 394, 8, 140, cream) + rect(CX - 50, 446, 100, 8, cream)
  g += poly([[CX - 44, 400], [CX - 8, 400], [CX - 44, 440]], "#7fa0a8", 'opacity=".5"')
  g += rect(CX - 92, wy - 6, 184, 20, teal, `stroke="${dark(teal, 0.6)}" stroke-width="3"`)
  for (const d of [-1, 1]) {
    // open shutters
    g += `<clipPath id="h${d}"><rect x="${d < 0 ? 0 : CX}" y="0" width="${CX}" height="720"/></clipPath><g clip-path="url(#h${d})">`
    g += rect(d < 0 ? CX - 130 : CX + 78, 388, 52, 152, teal, `stroke="${dark(teal, 0.6)}" stroke-width="3"`)
    for (const y of [426, 500]) g += poly([[CX + d * 104, y - 24], [CX + d * 120, y], [CX + d * 104, y + 24], [CX + d * 88, y]], cream)
    // shingled verge, bargeboard and fretwork down each side
    const p = (k, off = 0) => [CX + d * (k * 560 + off * 0.68), apex + k * (foot - 60 - apex) - off * 0.73 + 26 * k * k]
    const run = (off) => Array.from({ length: 31 }, (_, i) => p(i / 30, off))
    for (let i = 0; i < 34; i++) {
      const [x, y] = p((i + 0.5) / 34, -62)
      g += `<path d="M${f(x - 15)} ${f(y - 18)}H${f(x + 15)}V${f(y + 8)}Q${f(x)} ${f(y + 32)} ${f(x - 15)} ${f(y + 8)}Z" fill="${cream}" stroke="${dark(wood, 0.6)}" stroke-width="2"/>` + dot(x, y + 5, 5, teal)
    }
    g += line(run(-34), dark(teal, 0.6), 46) + line(run(-34), teal, 39) + line(run(-47), cream, 4) + line(run(-21), cream, 4)
    for (let i = 1; i < 22; i++) {
      const [x, y] = p(i / 22, -34)
      g += dot(x, y, 8, i % 2 ? "#dba640" : cream, `stroke="${dark(teal, 0.5)}" stroke-width="2"`)
    }
    g += line(run(4), "#2e1b10", 44)
    for (let i = 0; i < 40; i++) {
      const [x, y] = p((i + 0.5) / 40, 4)
      const c = mix("#8f8069", "#4d3b2c", rnd())
      g += `<g transform="translate(${f(x)} ${f(y)}) rotate(${d * 44})"><rect x="-9" y="-21" width="19" height="40" rx="5" fill="${c}" stroke="#2e1b10" stroke-width="2"/><rect x="-6" y="-17" width="4" height="30" fill="${light(c, 0.4)}" opacity=".6"/></g>`
    }
    const [ex, ey] = p(1, -34)
    g += "</g>" + dot(ex, ey, 30, teal, `stroke="${dark(teal, 0.6)}" stroke-width="4"`) + dot(ex, ey, 17, cream) + dot(ex, ey, 8, "#dba640")
  }
  // lower log and carved valance the strings hang from
  g += rect(CX - 500, foot - 22, 1000, 44, wood, `rx="20" stroke="${dark(wood, 0.7)}" stroke-width="4"`) + rect(CX - 488, foot - 15, 976, 8, light(wood, 0.5), 'rx="4" opacity=".6"')
  for (const d of [-1, 1]) g += dot(CX + d * 500, foot, 25, light(wood, 0.25), `stroke="${dark(wood, 0.7)}" stroke-width="4"`) + dot(CX + d * 500, foot, 14, "none", `stroke="${dark(wood, 0.4)}" stroke-width="3"`) + dot(CX + d * 500, foot, 5, dark(wood, 0.4))
  for (let i = 0; i < 25; i++) {
    const x = CX - 480 + i * 40
    g += `<path d="M${x - 19} ${foot + 20}H${x + 19}V${foot + 36}Q${x} ${foot + 66} ${x - 19} ${foot + 36}Z" fill="${cream}" stroke="${dark(wood, 0.6)}" stroke-width="2.5"/>` + dot(x, foot + 36, 6, i % 2 ? teal : "#a8322a")
  }
  // carved sun on the peak
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * 0.9 + (i * Math.PI * 1.2) / 12
    g += line([[CX + Math.cos(a) * 32, 72 + Math.sin(a) * 32], [CX + Math.cos(a) * 58, 72 + Math.sin(a) * 58]], dark(wood, 0.6), 12) + line([[CX + Math.cos(a) * 32, 72 + Math.sin(a) * 32], [CX + Math.cos(a) * 57, 72 + Math.sin(a) * 57]], "#dba640", 7)
  }
  g += dot(CX, 72, 34, teal, `stroke="${dark(teal, 0.65)}" stroke-width="4"`) + dot(CX, 72, 21, cream) + dot(CX, 72, 10, "#a8322a")
  return { art: g, h: 704 }
}

/** A palace pavilion: ribbed onion domes, arcades and a deep stone eave in rose sandstone. */
function india() {
  const [rose, cream, gold, blue] = ["#d2705a", "#f6e6c8", "#dba640", "#1f5f73"]
  const ink = dark(rose, 0.68)
  /** A dome of radius r on base y: gores lit from the left, cream ribs, lotus collar and gold finial. */
  const dome = (cx, y, r, h, gores) => {
    const side = Array.from({ length: 31 }, (_, i) => {
      const [t, u] = [i / 30, 1 - i / 30]
      return [r * (0.84 * u ** 3 + 3.75 * u * u * t + 1.35 * u * t * t), y - h * (1.35 * u * u * t + 2.16 * u * t * t + t ** 3)]
    })
    const at = (k) => side.map(([w, v]) => [cx + w * Math.sin((k * Math.PI) / 2), v])
    let g = ""
    for (let i = 0; i < gores; i++) {
      const [a, b] = [(2 * i) / gores - 1, (2 * (i + 1)) / gores - 1]
      const tone = (a + b) / 2 + 0.35
      g += poly([...at(a), ...at(b).reverse()], tone < 0 ? light(rose, 0.3 + tone * 0.25) : dark(rose, tone * 0.32))
    }
    for (let i = 1; i < gores; i++) g += line(at((2 * i) / gores - 1), cream, r * 0.03, 'opacity=".85"')
    g += line([...at(-1), ...at(1).reverse()], ink, 4)
    for (let i = -4; i <= 4; i++) {
      const [x, w] = [cx + i * r * 0.2, r * 0.11]
      g += `<path d="M${f(x - w)} ${f(y + 2)}Q${f(x - w)} ${f(y - r * 0.2)} ${f(x)} ${f(y - r * 0.29)}Q${f(x + w)} ${f(y - r * 0.2)} ${f(x + w)} ${f(y + 2)}Z" fill="${cream}" stroke="${ink}" stroke-width="2"/>`
    }
    const top = y - h
    const q = r * 0.1
    const rim = `stroke="${dark(gold, 0.65)}" stroke-width="2.5"`
    g += poly([[cx - q * 1.9, top + q * 1.6], [cx, top - q * 0.4], [cx + q * 1.9, top + q * 1.6]], gold, rim)
    g += dot(cx, top - q * 0.6, q * 1.05, gold, rim) + dot(cx, top - q * 2.3, q * 0.75, gold, rim) + poly([[cx - q * 0.4, top - q * 2.9], [cx, top - q * 5.4], [cx + q * 0.4, top - q * 2.9]], gold, rim)
    return g + dot(cx - q * 0.35, top - q * 0.9, q * 0.28, light(gold, 0.8))
  }
  /** A scalloped arch standing on y, w wide and h tall. */
  const arch = (x, y, w, h, fill, edge, sw) => {
    const [l, spring] = [x - w / 2, y - h * 0.55]
    return `<path d="M${f(l)} ${f(y)}V${f(spring)}q${f(w * 0.02)} ${f(-h * 0.17)} ${f(w * 0.17)} ${f(-h * 0.18)}q${f(w * 0.05)} ${f(-h * 0.16)} ${f(w * 0.33)} ${f(-h * 0.27)}q${f(w * 0.28)} ${f(h * 0.11)} ${f(w * 0.33)} ${f(h * 0.27)}q${f(w * 0.15)} ${f(h * 0.01)} ${f(w * 0.17)} ${f(h * 0.18)}V${f(y)}Z" fill="${fill}" stroke="${edge}" stroke-width="${sw}"/>`
  }
  /** A sloping stone eave from half width a at y to half width b at y + h. */
  const chhajja = (cx, y, a, b, h, seams) => {
    let g = poly([[cx - a, y], [cx + a, y], [cx + b, y + h], [cx - b, y + h]], light(rose, 0.22), `stroke="${ink}" stroke-width="3"`)
    for (let i = 1; i < seams; i++) {
      const k = (2 * i) / seams - 1
      g += line([[cx + k * a, y + 2], [cx + k * b, y + h - 2]], dark(rose, 0.25), 2, 'opacity=".6"')
    }
    return g + rect(cx - b, y + h - 2, b * 2, 9, cream, `stroke="${ink}" stroke-width="2.5"`)
  }
  const stone = (x, y, w, h, c = rose) => rect(x, y, w, h, c, `stroke="${ink}" stroke-width="3"`)
  const marigold = (x, y, w, h, a, b) => {
    let g = ""
    for (let i = 0; i < 8; i++) g += dot(x + Math.cos((i * Math.PI) / 4) * h * 0.19, y + Math.sin((i * Math.PI) / 4) * h * 0.19, h * 0.11, a)
    return g + dot(x, y, h * 0.12, b) + (x + w < CX + 505 ? poly([[x + w / 2 - 6, y], [x + w / 2, y - 6], [x + w / 2 + 6, y], [x + w / 2, y + 6]], a) : "")
  }

  // drum and great dome
  let g = dome(CX, 316, 178, 210, 14) + stone(CX - 176, 314, 352, 96)
  for (let i = -3; i <= 3; i++) g += arch(CX + i * 48, 400, 34, 74, i % 2 ? dark(blue, 0.45) : blue, cream, 4)
  g += chhajja(CX, 304, 158, 196, 12, 18)
  // the two kiosks
  for (const d of [-1, 1]) {
    const x = CX + d * 352
    g += dome(x, 266, 78, 100, 9) + rect(x - 74, 286, 148, 122, dark(blue, 0.5))
    g += arch(x, 408, 62, 104, light(blue, 0.12), cream, 4)
    for (const c of [-66, -38, 38, 66]) g += stone(x + c - 7, 286, 14, 122, light(rose, 0.18)) + stone(x + c - 10, 286, 20, 9, cream)
    g += chhajja(x, 260, 78, 108, 20, 10)
  }
  // parapet: merlons over a blind arcade
  for (let i = -16; i <= 16; i++) g += `<path d="M${CX + i * 30 - 13} 424V406Q${CX + i * 30 - 12} 394 ${CX + i * 30} 384Q${CX + i * 30 + 12} 394 ${CX + i * 30 + 13} 406V424Z" fill="${light(rose, 0.25)}" stroke="${ink}" stroke-width="2.5"/>`
  g += stone(CX - 500, 420, 1000, 70) + rect(CX - 498, 422, 996, 8, cream)
  for (let i = -11; i <= 11; i++) g += arch(CX + i * 43, 484, 29, 48, i % 2 ? dark(rose, 0.3) : blue, cream, 3)
  // corner pinnacles
  for (const d of [-1, 1]) g += stone(CX + d * 500 - 13, 372, 26, 118, light(rose, 0.15)) + dome(CX + d * 500, 372, 19, 34, 4)
  // eave on carved brackets, over the beam
  g += rect(CX - 496, 520, 992, 40, dark(rose, 0.72))
  for (let i = -13; i <= 13; i++) g += `<path d="M${CX + i * 37 - 7} 522H${CX + i * 37 + 7}V556H${CX + i * 37 - 3}Q${CX + i * 37 + 1} 540 ${CX + i * 37 - 7} 534Z" fill="${light(rose, 0.12)}" stroke="${ink}" stroke-width="2"/>`
  g += chhajja(CX, 488, 512, 584, 34, 40)
  g += beam(556, 1010, 40, "#7c2f3c", gold, cream, marigold)
  return { art: g, h: 600 }
}
// #endregion roofs

mkdirSync(OUT, { recursive: true })
for (const draw of [vietnam, china, japan, kazakhstan, russia, india]) {
  seed = 7
  const { art, h } = draw()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${art}</svg>`
  const file = new URL(draw.name + ".webp", OUT)
  const { size } = await sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(decodeURIComponent(file.pathname).replace(/^\/([A-Z]:)/i, "$1"))
  console.log(draw.name, W + "x" + h, Math.round(size / 1024) + " KB")
}
