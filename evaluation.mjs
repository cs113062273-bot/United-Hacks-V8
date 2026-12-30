import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { examples, layout, targets, overlaps, height, inspect, eyeLevel, rowsOf } from './src/engine.js'
import {
  solve,
  allocate,
  applyPlan,
  rowChoices,
  rowPlans,
  spread,
  rank,
  partial,
} from './src/planner.js'
import { activateBackup, backupOptions, decline } from './src/planner.js'

// A separate finite-segment test for one ray and one upright, fixed body.
function crosses(o, t, s, H) {
  const x = o.x - s.x,
    z = o.z - s.z,
    u = t.x - o.x,
    v = t.z - o.z,
    d = t.y - o.y
  const h = o.y - H + 0.135,
    k = (0.105 / 0.135) ** 2
  const f = Math.max(0, Math.min(1, -(x * u + z * v + k * h * d) / (u * u + v * v + k * d * d)))
  if ((x + u * f) ** 2 + (z + v * f) ** 2 + k * (h + d * f) ** 2 <= 0.105 ** 2) return true
  const top = H - 0.235
  if (Math.min(o.y, t.y) > top) return false
  const l = (0.218 / 0.129) ** 2
  const m = -(x * u + l * z * v) / (u * u + l * v * v)
  const cut = d === 0 ? 1 : (top - o.y) / d
  const g = Math.max(d < 0 ? Math.max(0, cut) : 0, Math.min(d > 0 ? Math.min(1, cut) : 1, m))
  return (x + u * g) ** 2 + l * (z + v * g) ** 2 <= 0.218 ** 2
}
const seeded = (seed) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const start = (p) => ({ p, held: [], stay: [], locked: [], suggested: [] })
const apply = (p, plan) => applyPlan(start(p), { ...plan, release: false })
const clear = ({ p, held, stay }) =>
  [false, true].every((up) => inspect(p, layout(p), up, held, 0, stay).every((r) => r.clear))
// Every assignment must protect at least one view.
function necessary(state) {
  for (const id of state.suggested) {
    const less = (list) => list.filter((s) => s !== id)
    assert.ok(!clear({ ...state, held: less(state.held), stay: less(state.stay) }), id)
  }
}
// Give each guest their own height and sideways position inside the allowed
// range, then trace a 33 by 33 grid of rays with the separate test above.
function trace({ p, held, stay }, random) {
  const room = layout(p)
  let rays = 0
  for (const b of room.bays)
    for (const up of [false, true]) {
      const o = { x: b.x, y: eyeLevel(p, b), z: b.z }
      const bodies = room.seats
        .filter((s) => s.r < b.r && !held.includes(s.id))
        .map((s) => {
          const H = height(p, s, up && !stay.includes(s.id))
          if (s.bay) return [s, H]
          return [{ x: s.x + (2 * random() - 1) * p.sway, z: s.z }, H - random() * p.margin]
        })
      for (const t of targets(p))
        for (let i = 0; i <= 32; i++)
          for (let j = 0; j <= 32; j++) {
            const point = { x: t.x + t.w * (i / 32 - 0.5), y: t.y + t.h * (j / 32 - 0.5), z: t.z }
            rays++
            assert.ok(!bodies.some(([s, H]) => crosses(o, point, s, H)))
          }
    }
  return rays
}
const allowances = { drift: 0.1, margin: 0.02, sway: 0.03 }
function* venues() {
  for (const rows of [5, 7, 9])
    for (const bank of [4, 6])
      for (const aisle of [1.25, 1.75])
        for (const stage of [0.45, 0.8])
          for (const eye of [1.06, 1.22])
            for (const standing of [1.68, 1.88])
              yield { ...examples[0], ...allowances, rows, bank, aisle, stage, eye, standing }
}
function study(p, seed) {
  const room = layout(p),
    random = seeded(seed)
  const fixed = solve(p, room, { fixed: true }),
    moved = solve(p, room)
  const far = rowChoices(p).filter((rows) => spread(rows) >= spread(rowsOf(p)))
  const sets = far.map((pairs) => rowPlans(p, pairs, start(p), false))
  const rows = (limit) => sets.map((set) => allocate(set, limit)[0]).sort(rank)[0]
  const plans = {
    'Fixed marks, no volunteers': allocate(fixed, 0)[0],
    'Movable marks, no volunteers': allocate(moved, 0)[0],
    'Movable marks and rows, no volunteers': rows(0),
    'Fixed marks, volunteers': fixed[0],
    'Movable marks, volunteers': moved[0],
    'Movable marks and rows, volunteers': rows(Infinity),
  }
  let rays = 0
  const result = { initially: +clear(start(p)), plans: {} }
  for (const [name, plan] of Object.entries(plans)) {
    if (plan.conflicts.length) continue
    const state = apply(p, plan)
    assert.ok(clear(state))
    necessary(state)
    if (plan === moved[0] || name.includes('rows')) rays += trace(state, random)
    result.plans[name] = [plan.add.length, plan.wait.length]
  }
  result.rays = rays
  const main = apply(p, plans['Movable marks and rows, volunteers'])
  const options = backupOptions(main)
  let rescued = 0,
    reserve = 0
  for (const id of main.stay) {
    const failed = decline(main, id)
    assert.ok(!clear(failed))
    const hall = layout(main.p)
    for (const r of inspect(main.p, hall, true, failed.held, 3, failed.stay))
      for (const f of r.fields)
        for (const hit of f.contacts) {
          assert.equal(hit.id, id)
          assert.ok(crosses(r.o, hit.target, hit, hit.height))
          assert.ok(Math.abs(hit.shift) <= main.p.sway + 1e-9)
          assert.ok(Math.abs(hit.drift) <= main.p.drift + 1e-9)
          assert.ok(
            Math.abs(hit.target.x - hit.drift - f.target.x) <= f.target.w / 2 - main.p.drift + 1e-9,
          )
          assert.ok(Math.abs(hit.target.y - f.target.y) <= f.target.h / 2 + 1e-9)
          assert.ok(
            hit.height >= main.p.standing - 1e-9 && hit.height <= main.p.standing + main.p.margin + 1e-9,
          )
        }
    const best = options.find((q) => q.covered.includes(id))
    if (!best) continue
    const next = activateBackup(main, id, best)
    assert.ok(clear(next) && next.locked.includes(id) && !next.stay.includes(id))
    assert.deepEqual(next.held, main.held)
    assert.deepEqual(rowsOf(next.p), rowsOf(main.p))
    for (const standBy of best.reserve) assert.ok(!clear(decline(next, standBy)))
    rescued++
    reserve += best.reserve.length
  }
  result.backup = { cases: main.stay.length, rescued, reserve, one: options[0]?.covered.length ?? 0 }
  // Plan with no allowances, then add one source of movement at a time.
  const bare = { ...p, drift: 0, margin: 0, sway: 0 }
  const exact = apply(bare, solve(bare, room)[0])
  assert.ok(clear(exact))
  result.fragile = Object.fromEntries(
    [
      ['drift', 0.1],
      ['margin', 0.02],
      ['sway', 0.01],
      ['sway', 0.03],
    ].map(([key, value]) => [key + value, +clear({ ...exact, p: { ...exact.p, [key]: value } })]),
  )
  // Raise the buffer after the first plan has been accepted.
  const first = apply(p, moved[0])
  const taller = { ...first.p, margin: 0.05 }
  const second = solve(taller, room, first)[0]
  if (!second.conflicts.length) {
    const next = applyPlan(first, { ...second, release: false })
    assert.ok(clear(next))
    necessary(next)
    const spare = second.free.filter((id) => first.stay.includes(id)).length
    result.replan = [second.free.length - spare, spare, next.stay.length]
  }
  return result
}

if (!isMainThread) {
  const list = [...venues()]
  parentPort.postMessage(workerData.map((i) => study(list[i], i + 1)))
} else {
  // One body can sit anywhere in its range. If a fixed body at any sampled
  // position blocks a ray, the continuous swept check must report it.
  const random = seeded(11)
  let sampled = 0
  for (let i = 0; i < 30000; i++) {
    const o = { x: random() * 8 - 4, y: 1 + random() * 0.45, z: 5 + random() * 10 }
    const s = { x: o.x + (random() - 0.5) * 2, z: 2 + random() * (o.z - 3) }
    const t = { x: random() * 4 - 2, y: 1.7 + random(), z: -0.73, w: 0, h: 0 }
    const H = 1.2 + random() * 0.8,
      rise = random() * 0.12,
      sway = random() * 0.1
    let hit = false
    for (let a = 0; a <= 6 && !hit; a++)
      for (let b = -3; b <= 3 && !hit; b++)
        hit = crosses(o, t, { x: s.x + (b / 3) * sway, z: s.z }, H - (a / 6) * rise)
    sampled += hit
    if (hit) assert.ok(overlaps(o, t, s, H, rise, sway))
    if (crosses(o, t, s, H)) assert.ok(overlaps(o, t, s, H))
  }
  const eye = { x: 0.104, y: 1.335, z: 2 },
    point = { ...eye, z: -2, w: 0, h: 0 },
    body = { x: 0, z: 0 }
  assert.deepEqual(
    [1.44, 1.5, 1.47].map((H) => overlaps(eye, point, body, H)),
    [false, false, true],
  )
  assert.ok(overlaps(eye, point, body, 1.5, 0.06))
  const witness = {}
  assert.ok(overlaps(eye, point, body, 1.5, 0.06, 0, witness))
  assert.ok(
    witness.height > 1.44 &&
      witness.height < 1.5 &&
      crosses(eye, witness.target, witness, witness.height),
  )

  const threads = Math.max(1, Math.min(8, availableParallelism() >> 1)),
    size = [...venues()].length
  const work = Promise.all(
    Array.from(
      { length: threads },
      (_, k) =>
        new Promise((done, fail) => {
          const mine = Array.from({ length: size }, (_, i) => i).filter((i) => i % threads === k)
          new Worker(new URL(import.meta.url), { workerData: mine })
            .on('message', done)
            .on('error', fail)
        }),
    ),
  )
  // Graduation hall, shown in the product.
  const p = examples[0],
    room = layout(p)
  for (const margin of [0, 0.02, 0.05, 0.08])
    for (const pairs of [rowsOf(p), [0, 0, 3, 3]]) {
      const q = { ...p, margin, pairs }
      const best = solve(q, layout(q))[0]
      console.log({ margin, rows: pairs, empty: best.add.length, volunteers: best.wait.length })
    }
  for (const limit of [0, 4, Infinity])
    console.log({
      limit,
      ...Object.fromEntries(
        [
          ['fixed', solve(p, room, { fixed: true, limit })],
          ['moved', solve(p, room, { limit })],
          ['rows', allocate(rowPlans(p, [0, 0, 3, 3], start(p), false), limit)],
        ].map(([name, [a]]) => [name, `${a.add.length} empty, ${a.wait.length} volunteers`]),
      ),
      marks: [solve(p, room, { limit })[0].p].map((a) => [a.speaker, a.signer])[0],
    })
  for (let gap = 1; gap < p.rows; gap++) {
    const [best] = rowChoices(p)
      .filter((rows) => spread(rows) === gap)
      .map((pairs) => ({ pairs, plan: rowPlans(p, pairs, start(p), false)[0] }))
      .sort((a, b) => rank(a.plan, b.plan))
    console.log({
      gap,
      rows: best.pairs,
      empty: best.plan.add.length,
      volunteers: best.plan.wait.length,
    })
  }
  // Compare the grouped search with every admissible pair of marks.
  for (const pairs of [rowsOf(p), [0, 0, 3, 3]]) {
    const q = { ...p, pairs },
      hall = layout(q)
    const at = (index, x) => {
      const mark = index ? { signer: x / 100, speaker: 9 } : { speaker: x / 100, signer: 9 }
      const ids = (up) =>
        inspect({ ...q, ...mark }, hall, up, [], 0).flatMap((r) => [...r.fields[index].counts.keys()])
      return { x, down: ids(false), crowd: ids(true) }
    }
    const range = (n) => Array.from({ length: 2 * n + 1 }, (_, i) => i - n)
    const speakers = range(120).map((x) => at(0, x)),
      signers = range(270).map((x) => at(1, x))
    let tested = 0,
      best = null
    for (const a of speakers)
      for (const b of signers) {
        if (Math.abs(a.x - b.x) < 130) continue
        tested++
        const down = new Set([...a.down, ...b.down])
        const crowd = new Set([...down, ...a.crowd, ...b.crowd])
        if ([...crowd].some((id) => hall.byId[id].bay || hall.byId[id].companion)) continue
        const score =
          down.size * 1e6 + (crowd.size - down.size) * 1e3 + Math.abs(a.x + 90) + Math.abs(b.x - 240)
        if (!best || score < best.score) best = { score, speaker: a.x, signer: b.x }
      }
    const found = solve(q, hall),
      top = found[0]
    assert.equal(
      tested,
      found.reduce((n, a) => n + a.count, 0),
    )
    assert.equal(best.score, top.add.length * 1e6 + top.wait.length * 1e3 + Math.round(top.move * 100))
    // Score every alternate placement directly from the two sets of
    // obstruction IDs. No grouping or planner ranking in this reference.
    const base = apply(q, top)
    for (const sameOrder of [false, true]) {
      const options = backupOptions(base, hall, sameOrder)
      const reference = new Map()
      const key = (n, k, m) => n * 1e6 + k * 1e3 + m
      for (const a of speakers)
        for (const b of signers) {
          if (Math.abs(a.x - b.x) < 130) continue
          if (sameOrder && (a.x - b.x) * (base.p.speaker - base.p.signer) < 0) continue
          if ([...a.down, ...b.down].some((id) => !base.held.includes(id))) continue
          const need = new Set([...a.crowd, ...b.crowd].filter((id) => !base.held.includes(id)))
          if ([...need].some((id) => hall.byId[id].bay || hall.byId[id].companion)) continue
          const extra = [...need].filter((id) => !base.stay.includes(id)).length
          const move =
            Math.abs(a.x - Math.round(base.p.speaker * 100)) +
            Math.abs(b.x - Math.round(base.p.signer * 100))
          const n = base.stay.filter((id) => need.has(id)).length
          for (const id of base.stay)
            if (!need.has(id)) {
              const tag = id + '/' + extra
              reference.set(tag, Math.min(reference.get(tag) ?? Infinity, key(n, extra, move)))
            }
        }
      for (const id of base.stay)
        for (let budget = 0; budget <= hall.seats.length; budget++) {
          const expected = Math.min(
            ...Array.from({ length: budget + 1 }, (_, k) => reference.get(id + '/' + k) ?? Infinity),
          )
          const got = options.find((x) => x.covered.includes(id) && x.reserve.length <= budget)
          assert.equal(
            got
              ? key(
                  base.stay.length - got.covered.length,
                  got.reserve.length,
                  Math.round(got.move * 100),
                )
              : Infinity,
            expected,
          )
        }
      if (pairs[0] === 0 && !sameOrder) {
        assert.deepEqual(options[0].covered, ['A6', 'A8', 'B6', 'B8'])
        assert.deepEqual(options[0].reserve, ['A5', 'A7', 'B5', 'B7'])
        const manual = { ...base, suggested: base.suggested.filter((id) => id !== 'B6') }
        assert.ok(activateBackup(manual, 'A6', options[0]).stay.includes('B6'))
        assert.ok(backupOptions({ ...base, locked: ['A5'] }).every((o) => !o.required.includes('A5')))
      }
    }
    console.log({ rows: pairs, tested, groups: found.length, best })
  }
  for (const locked of [['D6'], ['D6', 'D7']]) {
    const base = { ...start(p), locked }
    assert.ok(solve(p, room, base).every((a) => a.conflicts.length))
    const some = partial(p, room, base, false, Infinity)
    console.log({
      locked,
      empty: some.add.length,
      volunteers: some.wait.length,
      lost: some.lost.map(([k]) => k),
    })
  }
  const eyes = [1.12, 1.25, 1.06, 1.22],
    mixed = solve({ ...p, eyes }, room)[0],
    old = apply(p, solve(p, room)[0])
  console.log({
    eyes,
    oldStillClear: clear({ ...old, p: { ...old.p, eyes } }),
    empty: mixed.add.length,
    volunteers: mixed.wait.length,
  })

  const halls = (await work).flat()
  const names = Object.keys(halls.find((h) => Object.keys(h.plans).length === 6).plans)
  const common = halls.filter((h) => Object.keys(h.plans).length === 6)
  const sum = (list, f) => list.reduce((n, h) => n + f(h), 0)
  console.log({ halls: size, initiallyClear: sum(halls, (h) => h.initially), comparable: common.length })
  console.log(
    'Single volunteer withdrawals on row plans',
    Object.fromEntries(Object.keys(halls[0].backup).map((k) => [k, sum(halls, (h) => h.backup[k])])),
  )
  console.table(
    names.map((name) => ({
      strategy: name,
      solved: halls.filter((h) => h.plans[name]).length,
      empty: sum(common, (h) => h.plans[name][0]),
      volunteers: sum(common, (h) => h.plans[name][1]),
      noEmpty: common.filter((h) => h.plans[name][0] === 0).length,
    })),
  )
  console.log('Clear with one allowance after planning with none', {
    ...Object.fromEntries(
      Object.keys(halls[0].fragile).map((key) => [key, sum(halls, (h) => h.fragile[key])]),
    ),
  })
  const replanned = halls.filter((h) => h.replan)
  console.log('Raise the buffer to 5 cm after accepting a plan', {
    halls: replanned.length,
    reopenedSeats: sum(replanned, (h) => h.replan[0]),
    releasedVolunteers: sum(replanned, (h) => h.replan[1]),
    volunteersKept: sum(replanned, (h) => h.replan[2]),
  })
  console.log({ rays: sum(halls, (h) => h.rays), sweptSamples: sampled })
}
