import { targets, overlaps, height, eyeLevel } from './engine.js'

// Each person on stage has a separate visibility problem. Collapse offsets
// with identical required seat changes before combining the two roles.
export function solve(
  p,
  room,
  {
    held = [],
    locked = [],
    stay = [],
    fixed = false,
    limit = Infinity,
    step = 1,
    intersects = overlaps,
  } = {},
) {
  const subjects = room.seats.filter((s) => !held.includes(s.id))
  const paths = room.bays.map((b) => ({
    o: { x: b.x, y: eyeLevel(p, b), z: b.z },
    seats: subjects.filter((s) => s.r < b.r),
  }))
  function profiles(target, range) {
    const cm = new Set([Math.round(target.x * 100)])
    if (!fixed) for (let x = -range; x <= range; x += step) cm.add(x)
    const groups = new Map()
    for (const x of cm) {
      const t = { ...target, x: x / 100 }
      const down = new Set(),
        up = new Set()
      for (const { o, seats } of paths)
        for (const s of seats) {
          if (intersects(o, t, s, height(p, s, false), s.bay ? 0 : p.margin)) down.add(s.id)
          else if (!stay.includes(s.id) && intersects(o, t, s, height(p, s, true), s.bay ? 0 : p.margin))
            up.add(s.id)
        }
      for (const id of down) up.delete(id)
      const key = [...down].join() + '|' + [...up].join()
      if (!groups.has(key)) groups.set(key, { down, up, offsets: [] })
      groups.get(key).offsets.push(x)
    }
    return [...groups.values()]
  }
  const [face, signing] = targets(p)
  const speakers = profiles(face, 120),
    interpreters = profiles(signing, 270)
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
        if (locked.includes(id) || stay.includes(id) || s.bay || s.companion) conflicts.push(id)
        else if (sitting.has(id)) add.push(id)
        else wait.push(id)
      }
      plans.push({ p: { ...p, speaker, signer }, add, wait, conflicts, move: move / 100, count })
    }
  return allocate(plans, limit)
}
const seatOrder = (a, b) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(1)) - Number(b.slice(1))
export function allocate(candidates, limit) {
  const plans = candidates.map((plan) =>
    plan.wait.length <= limit
      ? plan
      : { ...plan, wait: plan.wait.slice(0, limit), add: [...plan.add, ...plan.wait.slice(limit)] },
  )
  plans.sort(
    (a, b) =>
      a.conflicts.length - b.conflicts.length ||
      a.add.length - b.add.length ||
      a.wait.length - b.wait.length ||
      a.move - b.move,
  )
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
export function applyPlan(state, plan) {
  const base = reconsider(state, plan.release)
  return {
    ...base,
    p: plan.p,
    held: [...base.held, ...plan.add],
    stay: [...base.stay, ...plan.wait],
    suggested: [...(base.suggested ?? []), ...plan.add, ...plan.wait],
  }
}
