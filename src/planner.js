import { targets, overlaps, height, eyeLevel, layout, rowsOf, inspect } from './engine.js'

// Each person on stage has a separate visibility problem. Collapse offsets
// with identical required seat changes before combining the two roles.
// Earlier suggestions stay in place while they still protect a view. The
// plan lists the ones that no longer do in "free". A suggested volunteer
// who would block a view even while seated gives way to an empty seat.
export function solve(
  p,
  room,
  {
    held = [],
    locked = [],
    stay = [],
    suggested = [],
    views = [
      [0, 1, 2, 3],
      [0, 1, 2, 3],
    ],
    memo = new Map(),
    fixed = false,
    sameOrder = false,
    limit = Infinity,
  } = {},
) {
  const empty = new Set(held),
    seated = new Set(stay),
    prior = new Set(suggested)
  const subjects = room.seats.filter((s) => !empty.has(s.id) || prior.has(s.id))
  const paths = room.bays.map((b) => ({
    o: { x: b.x, y: eyeLevel(p, b), z: b.z },
    seats: subjects.filter((s) => s.r < b.r),
  }))
  // Views list the spaces to protect for the speaker and the interpreter.
  function profiles(target, range, spaces) {
    const name = target.name + spaces
    if (memo.has(name)) return memo.get(name)
    const cm = new Set([Math.round(target.x * 100)])
    if (!fixed) for (let x = -range; x <= range; x++) cm.add(x)
    const groups = new Map()
    const meets = (o, t, s, standing) =>
      overlaps(o, t, s, height(p, s, standing), s.bay ? 0 : p.margin, s.bay ? 0 : p.sway)
    // Drop guests who miss the whole strip that the marks can cover.
    const left = Math.min(...cm) / 100,
      right = Math.max(...cm) / 100
    const strip = { ...target, x: (left + right) / 2, w: right - left + target.w + 1e-6 }
    const near = spaces.map((i) => {
      const { o, seats } = paths[i]
      return { o, seats: seats.filter((s) => meets(o, strip, s, true) || meets(o, strip, s, false)) }
    })
    for (const x of cm) {
      const t = { ...target, x: x / 100 }
      const down = new Set(),
        up = new Set(),
        needed = new Set()
      for (const { o, seats } of near)
        for (const s of seats) {
          const { id } = s
          const low = meets(o, t, s, false)
          if (!low && seated.has(id) && !prior.has(id)) continue
          if (!low && !meets(o, t, s, true)) continue
          if (prior.has(id)) needed.add(id)
          if (empty.has(id)) continue
          if (low) down.add(id)
          else if (!seated.has(id)) up.add(id)
        }
      for (const id of down) up.delete(id)
      const key = [down, up, needed].map((set) => [...set].join()).join('|')
      if (!groups.has(key)) groups.set(key, { down, up, needed, offsets: [] })
      groups.get(key).offsets.push(x)
    }
    memo.set(name, [...groups.values()])
    return memo.get(name)
  }
  const [face, signing] = targets(p)
  const speakers = profiles(face, 120, views[0]),
    interpreters = profiles(signing, 270, views[1])
  const separation = 110 + Math.round(p.drift * 200)
  const startX = Math.round(face.x * 100),
    startY = Math.round(signing.x * 100)
  const plans = []
  for (const a of speakers)
    for (const b of interpreters) {
      let move = Infinity,
        speaker,
        signer,
        count = 0
      for (const x of a.offsets)
        for (const y of b.offsets) {
          if (Math.abs(x - y) < separation) continue
          if (sameOrder && (x - y) * (startX - startY) < 0) continue
          count++
          const cost = Math.abs(x - startX) + Math.abs(y - startY)
          if (cost < move) {
            move = cost
            speaker = x / 100
            signer = y / 100
          }
        }
      if (!count) continue
      const sitting = new Set([...a.down, ...b.down])
      const crowd = new Set([...sitting, ...a.up, ...b.up])
      const add = [],
        wait = [],
        conflicts = []
      for (const id of crowd) {
        const s = room.byId[id]
        const agreed = seated.has(id) && !prior.has(id)
        if (locked.includes(id) || agreed || s.bay || s.companion) conflicts.push(id)
        else if (sitting.has(id)) add.push(id)
        else wait.push(id)
      }
      const free = suggested.filter((id) => !a.needed.has(id) && !b.needed.has(id))
      const reopened = free.filter((id) => empty.has(id)).length
      const emptied = add.filter((id) => seated.has(id)).length
      plans.push({
        p: { ...p, speaker, signer },
        add,
        wait,
        conflicts,
        free,
        reopened,
        relieved: free.length - reopened + emptied,
        move: move / 100,
        count,
      })
    }
  return allocate(plans, limit)
}
const seatOrder = (a, b) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(1)) - Number(b.slice(1))
// Net change in empty seats, then in volunteers, then movement on stage.
export const rank = (a, b) =>
  a.conflicts.length - b.conflicts.length ||
  a.add.length - a.reopened - (b.add.length - b.reopened) ||
  a.wait.length - a.relieved - (b.wait.length - b.relieved) ||
  a.move - b.move
export function allocate(candidates, limit) {
  const plans = candidates.map((plan) =>
    plan.wait.length <= limit
      ? plan
      : { ...plan, wait: plan.wait.slice(0, limit), add: [...plan.add, ...plan.wait.slice(limit)] },
  )
  plans.sort(rank)
  if (plans.length) {
    plans[0].wait.sort(seatOrder)
    plans[0].add.sort(seatOrder)
  }
  return plans
}

export function reconsider(state, release) {
  if (!release) return state
  const retain = (id) => !state.suggested?.includes(id)
  return { ...state, held: state.held.filter(retain), stay: state.stay.filter(retain), suggested: [] }
}

// Freeze every ticket, empty place and wheelchair row. Recompute the exact
// set of seats that must stay down at each pair of marks, without assuming
// any of the original agreements will be available.
export function backupOptions(state, room = layout(state.p), sameOrder = false) {
  const { p, held, locked, stay } = state
  if (!stay.length) return []
  const options = []
  for (const plan of solve(p, room, { held, locked, sameOrder })) {
    if (plan.conflicts.length || plan.add.length) continue
    const covered = stay.filter((id) => !plan.wait.includes(id))
    if (!covered.length) continue
    const reserve = plan.wait.filter((id) => !stay.includes(id)).sort(seatOrder)
    options.push({
      p: plan.p,
      covered,
      reserve,
      required: plan.wait.slice().sort(seatOrder),
      move: plan.move,
    })
  }
  // A single set of marks can replace every covered agreement at once.
  // Ties favor fewer new agreements, then less movement on stage.
  return options.sort(
    (a, b) =>
      b.covered.length - a.covered.length || a.reserve.length - b.reserve.length || a.move - b.move,
  )
}

// Declining is not the same as leaving a seat empty. The ticket stays
// occupied and locked against future attempts to enlist the same seat.
export function decline(state, id) {
  if (!state.stay.includes(id)) throw Error('Expected an existing seated agreement')
  return {
    ...state,
    up: true,
    locked: [...state.locked, id].sort(seatOrder),
    stay: state.stay.filter((s) => s !== id),
    suggested: (state.suggested ?? []).filter((s) => s !== id),
  }
}

export function activateBackup(state, id, option) {
  if (!option.covered.includes(id)) throw Error('This alternative depends on the selected seat')
  const next = decline(state, id)
  const manual = next.stay.filter((s) => !next.suggested.includes(s))
  const stay = [...new Set([...manual, ...option.required])].sort(seatOrder)
  const suggested = [
    ...next.suggested.filter((s) => next.held.includes(s)),
    ...stay.filter((s) => !manual.includes(s)),
  ]
  return { ...next, p: option.p, stay, suggested }
}
export function applyPlan(state, plan) {
  const base = reconsider(state, plan.release)
  const keep = (id) => !plan.free.includes(id) && !plan.add.includes(id)
  const home = state.home ?? rowsOf(state.p)
  const moved = rowsOf(plan.p).some((r, i) => r !== home[i])
  return {
    ...base,
    p: plan.p,
    held: [...base.held.filter(keep), ...plan.add].sort(seatOrder),
    stay: [...base.stay.filter(keep), ...plan.wait].sort(seatOrder),
    suggested: [...(base.suggested ?? []).filter(keep), ...plan.add, ...plan.wait],
    home: moved ? home : undefined,
  }
}

// Same rows on both sides. The outer pairs and the aisle pairs keep their
// columns, so only the distance from the stage changes.
export function rowChoices(p) {
  const choices = []
  for (let outer = 0; outer < p.rows; outer++)
    for (let aisle = 0; aisle < p.rows; aisle++)
      if (outer !== aisle) choices.push([outer, outer, aisle, aisle])
  return choices
}
export const spread = (rows) => Math.min(Math.abs(rows[0] - rows[2]), Math.abs(rows[1] - rows[3]))
// A manual assignment cannot become a wheelchair or companion place.
export function rowPlans(p, pairs, state, fixed) {
  const base = reconsider(state, true),
    q = { ...p, pairs },
    room = layout(q)
  const taken = [...base.held, ...base.stay, ...base.locked].some(
    (id) => room.byId[id].bay || room.byId[id].companion,
  )
  return taken ? [] : solve(q, room, { ...base, fixed })
}

// With no complete plan, give up as few of the eight views as possible.
export function partial(p, room, base, fixed, limit) {
  const memo = new Map()
  const masks = Array.from({ length: 254 }, (_, i) => i + 1)
  const size = (mask) => mask.toString(2).replaceAll('0', '').length
  for (let lost = 1; lost < 8; lost++) {
    const found = []
    for (const mask of masks.filter((m) => size(m) === lost)) {
      const views = [0, 4].map((shift) => [0, 1, 2, 3].filter((i) => !(mask & (1 << (i + shift)))))
      const best = solve(p, room, { ...base, views, memo, fixed, limit })[0]
      if (!best.conflicts.length) found.push(best)
    }
    if (!found.length) continue
    const plan = found.sort(rank)[0]
    const next = applyPlan({ ...base, p }, { ...plan, release: false })
    const blocked = new Map()
    for (const up of [true, false])
      for (const r of inspect(plan.p, room, up, next.held, 0, next.stay))
        for (const f of r.fields)
          if (f.counts.size) {
            const key = r.seat.id + ' · ' + f.target.name.toLowerCase()
            blocked.set(key, [...new Set([...(blocked.get(key) ?? []), ...f.counts.keys()])])
          }
    return { ...plan, partial: true, lost: [...blocked] }
  }
  return null
}
