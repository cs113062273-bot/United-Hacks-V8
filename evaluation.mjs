import assert from 'node:assert/strict'
import { examples, layout, targets, crosses, overlaps, height, inspect, eyeLevel } from './src/engine.js'
import { solve, allocate } from './src/planner.js'

function clear(plan, room) {
  return (
    !!plan &&
    [false, true].every((up) => inspect(plan.p, room, up, plan.add, 0, plan.wait).every((r) => r.clear))
  )
}
let rays = 0
function dense(plan, room, vary = false) {
  // Does not call overlaps, check or inspect. Every point must pass the
  // independent segment predicate for every spectator in an earlier row.
  const { p, add, wait } = plan
  for (const b of room.bays)
    for (const up of [false, true]) {
      const o = { x: b.x, y: eyeLevel(p, b), z: b.z }
      const bodies = room.seats
        .filter((s) => s.r < b.r && !add.includes(s.id))
        .map((s, i) => [
          s,
          height(p, s, up && !wait.includes(s.id)) - (vary && !s.bay ? ((i % 3) * p.margin) / 2 : 0),
        ])
      for (const t of targets(p))
        for (let i = 0; i <= 32; i++)
          for (let j = 0; j <= 32; j++) {
            const point = { x: t.x + t.w * (i / 32 - 0.5), y: t.y + t.h * (j / 32 - 0.5), z: t.z }
            rays++
            for (const [s, h] of bodies)
              if (crosses(o, point, s, h)) assert.fail(JSON.stringify({ plan, o, point, s, h }))
          }
    }
}
function* venues() {
  for (const rows of [5, 7, 9])
    for (const bank of [4, 6])
      for (const aisle of [1.25, 1.75])
        for (const stage of [0.45, 0.8])
          for (const eye of [1.06, 1.22])
            for (const standing of [1.68, 1.88])
              yield { ...examples[0], drift: 0, margin: 0, rows, bank, aisle, stage, eye, standing }
}
// Endpoint checks alone miss the side of a moving ellipsoid.
const eye = { x: 0.104, y: 1.335, z: 2 },
  point = { ...eye, z: -2, w: 0, h: 0 },
  body = { x: 0, z: 0 }
for (const test of [crosses, overlaps]) {
  assert.equal(test(eye, point, body, 1.44), false)
  assert.equal(test(eye, point, body, 1.5), false)
  assert.equal(test(eye, point, body, 1.47), true)
  assert.equal(test(eye, point, body, 1.5, 0.06), true)
}
const totals = {}
const tolerance = {
  stillClear: [0, 0, 0],
  planned: 0,
  holds: 0,
  volunteers: 0,
  fixedZero: 0,
  freeZero: 0,
  comparable: 0,
  conflicts: new Set(),
}
let centerMissSigning = 0,
  centerMissFace = 0,
  roughAccept = 0
let coarseDriftHolds = 0,
  coarseDriftStay = 0,
  n = 0,
  common = 0,
  centerPass = 0,
  centerOffered = 0,
  movingPass = 0,
  driftCommon = 0,
  extraHolds = 0,
  extraStay = 0,
  baselineClear = 0
for (const p of venues()) {
  n++
  const room = layout(p)
  baselineClear += +clear({ p, add: [], wait: [] }, room)
  const center = solve(p, room, { intersects: crosses }).find((a) => !a.conflicts.length)
  centerOffered += +!!center
  centerPass += +clear(center, room)
  if (center) {
    const checks = [false, true].flatMap((up) => inspect(center.p, room, up, center.add, 3, center.wait))
    assert.ok(checks.every((r) => r.fields.every((f) => f.rays[4].hits.length === 0)))
    centerMissSigning += +checks.some((r) => r.fields[1].counts.size)
    centerMissFace += +checks.some((r) => r.fields[0].counts.size)
  }
  const fixed = solve(p, room, { fixed: true })
  const free = solve(p, room)
  const plans = {
    coarse: solve(p, room, { step: 30 })[0],
    fixedEmpty: allocate(fixed, 0)[0],
    mobileEmpty: allocate(free, 0)[0],
    fixedVolunteer: fixed[0],
    mobileFour: allocate(free, 4)[0],
    mobileVolunteer: free[0],
  }
  const shared = Object.values(plans).every((a) => !a.conflicts.length)
  common += +shared
  for (const [name, plan] of Object.entries(plans)) {
    const t = (totals[name] ??= { complete: 0, holds: 0, volunteers: 0, full: 0 })
    if (plan.conflicts.length) continue
    assert.ok(clear(plan, room))
    t.complete++
    if (shared) {
      t.holds += plan.add.length
      t.volunteers += plan.wait.length
      t.full += +(plan.add.length === 0)
    }
  }
  const q = { ...p, drift: 0.1 }
  const robust = solve(q, room)[0]
  const rough = solve(q, room, { step: 30 })[0]
  if (!rough.conflicts.length) {
    assert.ok(clear(rough, room))
    roughAccept += +clear({ ...plans.coarse, p: { ...plans.coarse.p, drift: 0.1 } }, room)
    coarseDriftHolds += rough.add.length
    coarseDriftStay += rough.wait.length
  }
  if (!free[0].conflicts.length && !robust.conflicts.length) {
    driftCommon++
    const original = free[0]
    movingPass += +clear({ ...original, p: { ...original.p, drift: 0.1 } }, room)
    assert.ok(clear(robust, room))
    extraHolds += robust.add.length - original.add.length
    extraStay += robust.wait.length - original.wait.length
    for (const [i, margin] of [0.01, 0.02, 0.05].entries()) {
      tolerance.stillClear[i] += +clear({ ...robust, p: { ...robust.p, margin } }, room)
    }
    const buffered = { ...q, margin: 0.02 }
    const choices = solve(buffered, room)
    const guarded = choices[0]
    assert.ok(clear(guarded, room))
    assert.equal(guarded.conflicts.length, 0)
    tolerance.planned++
    tolerance.holds += guarded.add.length
    tolerance.volunteers += guarded.wait.length
    const fixedZero = solve(buffered, room, { fixed: true, limit: 0 })[0]
    const freeZero = allocate(choices, 0)[0]
    assert.ok(clear(freeZero, room))
    if (fixedZero.conflicts.length) {
      for (const seat of fixedZero.conflicts) tolerance.conflicts.add(seat)
    } else {
      assert.ok(clear(fixedZero, room))
      tolerance.comparable++
      tolerance.fixedZero += fixedZero.add.length
      tolerance.freeZero += freeZero.add.length
    }
    // Vary the actual heights of different occupants within the band.
    // This independent ray pass uses static ellipsoids at the sampled heights.
    dense(guarded, room, true)
    dense(robust, room)
    dense(original, room)
  }
}
console.table(totals)
console.log({ tolerance })
console.log({ centerMissSigning, centerMissFace, roughAccept })
console.log({
  n,
  baselineClear,
  common,
  centerOffered,
  centerPass,
  movingPass,
  driftCommon,
  extraHolds,
  extraStay,
  rays,
  coarseDriftHolds,
  coarseDriftStay,
})
for (const margin of [0, 0.02, 0.05, 0.08]) {
  const example = { ...examples[0], margin }
  const best = solve(example, layout(example))[0]
  console.log({ margin, held: best.add.length, volunteers: best.wait.length })
}
const p = examples[0],
  room = layout(p)
assert.ok(solve(p, room, { locked: ['D6', 'D7'] }).every((a) => a.conflicts.length))
for (const fixed of [true, false])
  for (const limit of [0, 4, Infinity]) {
    const best = solve(p, room, { fixed, limit })[0]
    console.log({
      fixed,
      limit,
      holds: best.add.length,
      volunteers: best.wait.length,
      speaker: best.p.speaker,
      interpreter: best.p.signer,
    })
    assert.ok(clear(best, room))
    // Check necessity by releasing each intervention individually.
    for (const id of [...best.add, ...best.wait])
      assert.ok(
        !clear(
          { ...best, add: best.add.filter((x) => x !== id), wait: best.wait.filter((x) => x !== id) },
          room,
        ),
      )
  }
// Independent exhaustive search with no grouping, using all four reports for
// every admissible pair. Compare the lexicographic optimum on the main example.
const compressed = solve(p, room)
let tested = 0,
  best
for (let x = -120; x <= 120; x++)
  for (let y = -270; y <= 270; y++) {
    if (Math.abs(x - y) < 130) continue
    tested++
    const q = { ...p, speaker: x / 100, signer: y / 100 }
    const ids = (up) => inspect(q, room, up, [], 0).flatMap((r) => r.ids)
    const seats = new Set(ids(false))
    const crowd = new Set([...seats, ...ids(true)])
    if ([...crowd].some((id) => room.byId[id].bay || room.byId[id].companion)) continue
    const score =
      seats.size * 1000000 + (crowd.size - seats.size) * 1000 + Math.abs(x + 90) + Math.abs(y - 240)
    if (!best || score < best.score) best = { score, x, y }
  }
const top = compressed[0]
assert.equal(
  tested,
  compressed.reduce((n, c) => n + c.count, 0),
)
assert.equal(best.score, top.add.length * 1000000 + top.wait.length * 1000 + Math.round(top.move * 100))
console.log({ tested, profiles: compressed.length, best })
const eyes = [1.12, 1.25, 1.06, 1.22]
const mixed = solve({ ...p, eyes }, room)[0]
assert.ok(clear(mixed, room))
console.log({
  eyes,
  originalStillClear: clear({ ...top, p: { ...top.p, eyes } }, room),
  holds: mixed.add.length,
  stay: mixed.wait.length,
})
