export const examples = [
  {
    name: 'Graduation hall',
    spacing: 0.63,
    front: 2.2,
    drift: 0.1,
    sway: 0.03,
    rows: 6,
    bank: 6,
    pitch: 1.3,
    aisle: 1.6,
    stage: 0.68,
    speaker: -0.9,
    signer: 2.4,
    eye: 1.16,
    standing: 1.76,
    seated: 1.34,
    margin: 0.02,
  },
  {
    name: 'Community theatre',
    spacing: 0.63,
    front: 2.2,
    drift: 0,
    sway: 0.03,
    rows: 8,
    bank: 5,
    pitch: 1.38,
    aisle: 1.3,
    stage: 0.46,
    speaker: 0.3,
    signer: -2.1,
    eye: 1.1,
    standing: 1.84,
    seated: 1.38,
    margin: 0.04,
  },
  {
    name: 'Lecture room',
    spacing: 0.63,
    front: 2.2,
    drift: 0,
    sway: 0.03,
    rows: 5,
    bank: 4,
    pitch: 1.4,
    aisle: 1.8,
    stage: 0.86,
    speaker: -0.6,
    signer: 1.8,
    eye: 1.22,
    standing: 1.72,
    seated: 1.3,
    margin: 0,
  },
]
export const limits = {
  rows: [4, 12, 1, 'Rows'],
  bank: [4, 9, 1, 'Seats per side'],
  pitch: [1.25, 1.8, 0.01, 'Row spacing'],
  aisle: [1.1, 2.4, 0.01, 'Center aisle'],
  spacing: [0.58, 0.9, 0.01, 'Chair spacing'],
  front: [1.9, 5, 0.01, 'First row from stage lip'],
  drift: [0, 0.3, 0.01, 'Stage drift each way'],
  sway: [0, 0.1, 0.01, 'Guest sway each way'],
  stage: [0.25, 1.2, 0.01, 'Stage height'],
  speaker: [-1.2, 1.2, 0.01, 'Speaker offset'],
  signer: [-2.7, 2.7, 0.01, 'Interpreter offset'],
  eye: [1, 1.45, 0.01, 'Default eye level'],
  standing: [1.55, 2.1, 0.01, 'Standing height'],
  seated: [1.2, 1.54, 0.01, 'Seated height'],
  margin: [0, 0.12, 0.01, 'Height buffer'],
}
// Rows of the outer left, outer right, aisle left and aisle right spaces.
export const rowsOf = (p) => p.pairs ?? [1, 1, p.rows - 2, p.rows - 2]
export function layout(p) {
  const rows = rowsOf(p)
  const extra = 0.99 - p.spacing
  const seats = [],
    bays = [],
    width = 2 * (p.bank * p.spacing + extra + 1.1) + p.aisle
  const end = p.front + (p.rows - 1) * p.pitch
  for (let r = 0; r < p.rows; r++) {
    const letter = String.fromCharCode(65 + r)
    for (let j = 0; j < 2 * p.bank; j++) {
      const left = j < p.bank,
        k = left ? p.bank - 1 - j : j - p.bank
      const outer = r === rows[left ? 0 : 1],
        inner = r === rows[left ? 2 : 3]
      const bay = (outer && k === p.bank - 1) || (inner && k === 0)
      const companion = (outer && k === p.bank - 2) || (inner && k === 1)
      const x =
        (left ? -1 : 1) *
        (p.aisle / 2 +
          (k + 0.5) * p.spacing +
          (inner ? extra : 0) +
          (outer && bay ? extra / 2 : 0) -
          (inner && bay ? extra / 2 : 0))
      const seat = { id: letter + (j + 1), x, z: p.front + r * p.pitch, r, bay, companion }
      if (bay) {
        seat.partner = letter + (j + 1 + (left === outer ? 1 : -1))
        seat.index = (outer ? 0 : 2) + (left ? 0 : 1)
        bays[seat.index] = seat
      }
      seats.push(seat)
    }
  }
  return { seats, bays, width, end, byId: Object.fromEntries(seats.map((s) => [s.id, s])) }
}
// Target grids cover the speaker's face and the interpreter's signing window.
// Coordinates are in metres. The stage lip is z=0 and positive z points
// from the viewer's perspective toward the rear of the audience.
export function targets(p) {
  return [
    { name: 'Speaker', x: p.speaker, z: -0.91, y: p.stage + 1.61, w: 0.18 + 2 * p.drift, h: 0.2 },
    { name: 'Interpreter', x: p.signer, z: -0.73, y: p.stage + 1.38, w: 0.64 + 2 * p.drift, h: 0.68 },
  ]
}
export const eyeLevel = (p, s) => p.eyes?.[s.index] ?? p.eye
export const height = (p, s, up) =>
  s.bay ? eyeLevel(p, s) + 0.115 : (up && !s.companion ? p.standing : p.seated) + p.margin
// Slice the viewing pyramid by depth. In each slice, clamp the centre of
// the ellipsoid to the nearest point of the rectangular cross section.
// Each clamp switch splits a convex quadratic into analytic subproblems.
// Rise sweeps the head downward from H. Sway sweeps the whole body to both
// sides, which moves the left clamp by -sway and the right clamp by +sway.
export function overlaps(o, t, s, H, rise = 0, sway = 0, sample) {
  const dz = t.z - o.z,
    z = o.z - s.z
  const lo = (-z + 0.129) / dz,
    hi = (-z - 0.129) / dz
  const u = t.x - o.x,
    v = t.y - o.y,
    x = o.x - s.x
  const left = u - t.w / 2,
    right = u + t.w / 2,
    bottom = v - t.h / 2,
    top = v + t.h / 2
  const near = x - sway,
    far = x + sway
  if (
    Math.min(near + left * lo, near + left * hi) > 0.218 ||
    Math.max(far + right * lo, far + right * hi) < -0.218 ||
    o.y + Math.min(bottom * lo, bottom * hi) > H
  )
    return false
  function hit(head) {
    const y = o.y - H + (head ? 0.135 : 0.235)
    // y is relative to the highest possible head center. For a slice below
    // all possible centers, clamp against the lowest one instead.
    const low = head ? y + rise : y
    const cuts = [lo, hi]
    for (const f of [-near / left, -far / right, -y / bottom, -low / top])
      if (f > lo && f < hi) cuts.push(f)
    cuts.sort((a, b) => a - b)
    const rx = head ? 0.105 : 0.218,
      rz = head ? 0.105 : 0.129
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1],
        b = cuts[i],
        m = (a + b) / 2
      const sx = near + left * m > 0 ? left : far + right * m < 0 ? right : null
      const below = head && low + top * m < 0
      const sy = y + bottom * m > 0 ? bottom : below ? top : null
      if (!head && sy !== null) continue
      const X = sx === null ? 0 : (sx === left && near + left * m > 0 ? near : far) / rx,
        Y = sy === null ? 0 : (below ? low : y) / 0.135,
        Z = z / rz
      const A = sx / rx,
        B = sy / 0.135,
        C = dz / rz
      const f = Math.min(b, Math.max(a, -(X * A + Y * B + Z * C) / (A * A + B * B + C * C)))
      if ((X + A * f) ** 2 + (Y + B * f) ** 2 + (Z + C * f) ** 2 > 1 + 1e-10) continue
      // Recover one feasible ray and body pose from the minimizing slice.
      // The cone is a rectangle at f. Clamp the body center to that slice
      // and the chosen point back to the allowed motion of the body.
      if (sample) {
        const clamp = (a, v, b) => Math.max(a, Math.min(b, v))
        const px = clamp(o.x + left * f, s.x, o.x + right * f)
        const py = head ? clamp(o.y + bottom * f, H - 0.135, o.y + top * f) : o.y + bottom * f
        sample.part = head ? 'head' : 'torso'
        sample.id = s.id
        sample.x = clamp(s.x - sway, px, s.x + sway)
        sample.shift = sample.x - s.x
        sample.z = s.z
        sample.height = head ? clamp(H - rise, py + 0.135, H) : H
        sample.point = { x: px, y: py, z: o.z + f * dz }
        sample.target = { x: o.x + (px - o.x) / f, y: o.y + (py - o.y) / f, z: t.z }
      }
      return true
    }
    return false
  }
  return hit(true) || hit(false)
}
// Grid points are for display. The verdict always comes from the full target.
export function check(p, room, seat, up, held = [], grid = 7, stay = []) {
  const o = { x: seat.x, z: seat.z, y: eyeLevel(p, seat) }
  const crowd = room.seats.filter((s) => s.r < seat.r && !held.includes(s.id)).reverse()
  const meets = (t, s, sample) =>
    overlaps(
      o,
      t,
      s,
      height(p, s, up && !stay.includes(s.id)),
      s.bay ? 0 : p.margin,
      s.bay ? 0 : p.sway,
      sample,
    )
  const fields = targets(p).map((target) => {
    const blockers = crowd.filter((s) => meets(target, s))
    const counts = new Map(blockers.map((s) => [s.id, 0])),
      rays = []
    for (let j = 0; j < grid; j++)
      for (let i = 0; i < grid; i++) {
        const t = {
          x: target.x + (i / (grid - 1) - 0.5) * target.w,
          y: target.y + (0.5 - j / (grid - 1)) * target.h,
          z: target.z,
          w: 0,
          h: 0,
        }
        const hits = blockers.filter((s) => meets(t, s)).map((s) => s.id)
        for (const id of hits) counts.set(id, counts.get(id) + 1)
        rays.push({ t, hits })
      }
    const contacts = grid
      ? blockers.map((s) => {
          const sample = {}
          meets(target, s, sample)
          // Minimum movement of the presenter needed to put that point inside
          // the face or signing area, rather than just the swept envelope.
          const edge = target.w / 2 - p.drift
          const dx = sample.target.x - target.x
          sample.drift = Math.sign(dx) * Math.max(0, Math.abs(dx) - edge)
          return sample
        })
      : []
    return { target, counts, rays, contacts, blocked: rays.filter((r) => r.hits.length).length }
  })
  const ids = [...new Set(fields.flatMap((f) => [...f.counts.keys()]))]
  return { o, seat, fields, ids, clear: ids.length === 0 }
}
export const inspect = (p, room, up, held = [], grid, stay = []) =>
  room.bays.map((b) => check(p, room, b, up, held, grid, stay))

// Call on a clear plan. Each step covers the whole range up to that height.
export function firstObstruction({ p, held, stay }, room) {
  for (let cm = 1; cm <= 12; cm++) {
    const q = { ...p, margin: cm / 100 }
    for (const up of [true, false]) {
      const failures = inspect(q, room, up, held, 0, stay).filter((r) => !r.clear)
      if (failures.length) return { cm, up, failures }
    }
  }
  return null
}
// Every affected view at one extra height, largest sampled loss first.
export function exposure({ p, held, stay }, room, cm) {
  const q = { ...p, margin: cm / 100 }
  return [true, false]
    .flatMap((up) =>
      inspect(q, room, up, held, 25, stay).flatMap((r) =>
        r.fields.filter((f) => f.counts.size).map((f) => ({ ...f, seat: r.seat.id, up })),
      ),
    )
    .sort((a, b) => b.blocked - a.blocked)
}
