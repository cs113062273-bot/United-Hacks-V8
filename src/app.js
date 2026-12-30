import './style.css'
import {
  createIcons,
  ChevronDown,
  SlidersHorizontal,
  Download,
  CircleHelp,
  Box,
  Eye,
  Grid2x2,
  Minus,
  Plus,
  RotateCcw,
  Accessibility,
  ChevronRight,
  Check,
  ArrowRight,
  Armchair,
  PersonStanding,
  Scan,
  Maximize2,
  Undo2,
  Redo2,
  X,
  Copy,
  Printer,
  Users,
  TriangleAlert,
  Lock,
  CheckCircle2,
  Focus,
  ArrowLeft,
  Info,
  FileDown,
  Hand,
  MicVocal,
  ChevronLeft,
  Move3d,
} from 'lucide'
import { Hall } from './hall'
import { layout, examples, limits, inspect, firstObstruction } from './engine'
import { solve, applyPlan, allocate, reconsider } from './planner'
import { printSheet } from './sheet'
const icons = {
  ChevronDown,
  SlidersHorizontal,
  Download,
  CircleHelp,
  Box,
  Eye,
  Grid2x2,
  Minus,
  Plus,
  RotateCcw,
  Accessibility,
  ChevronRight,
  Check,
  ArrowRight,
  Armchair,
  PersonStanding,
  Scan,
  Maximize2,
  Undo2,
  Redo2,
  X,
  Copy,
  Printer,
  Users,
  TriangleAlert,
  Lock,
  CheckCircle2,
  Focus,
  ArrowLeft,
  Info,
  FileDown,
  Hand,
  MicVocal,
  ChevronLeft,
  Move3d,
}
const $ = (s) => document.querySelector(s),
  icon = (name) => `<i data-lucide="${name}"></i>`
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const button = (act, label, cls = '', attrs = '') =>
  `<button data-action="${act}" class="${cls}" ${attrs}>${label}</button>`
const tool = (act, i, label, off = false) =>
  button(act, icon(i), 'icon', `aria-label="${label}" title="${label}" ${off ? 'disabled' : ''}`)
const fixIcons = () => createIcons({ icons, attrs: { 'stroke-width': 1.85, 'aria-hidden': true } })
const dialog = $('dialog'),
  workspace = $('#workspace')
const fresh = (p) => ({ p, bay: 2, up: true, held: [], stay: [], locked: [] })
let state = fresh(examples[0]),
  mode = 'hall',
  room,
  report,
  all,
  plan,
  preview = false,
  before = false,
  policy = { fixed: false, limit: Infinity }
const historyBack = [],
  future = []
function restore(data) {
  const { p } = data
  p.spacing ??= 0.63
  p.front ??= 2.2
  p.drift ??= 0
  if (
    !p ||
    !p.name?.trim() ||
    p.name.length > 30 ||
    !Number.isInteger(data.bay) ||
    data.bay < 0 ||
    data.bay > 3 ||
    typeof data.up !== 'boolean'
  )
    throw Error()
  for (const [key, [a, b, step]] of Object.entries(limits))
    if (
      !Number.isFinite(p[key]) ||
      p[key] < a ||
      p[key] > b ||
      Math.abs(p[key] / step - Math.round(p[key] / step)) > 1e-6
    )
      throw Error()
  if (Math.abs(p.speaker - p.signer) + 1e-9 < 1.1 + 2 * p.drift || !validPairs(p)) throw Error()
  if (
    p.eyes !== undefined &&
    (!Array.isArray(p.eyes) ||
      p.eyes.length !== 4 ||
      !p.eyes.every((h) => h === null || (Number.isFinite(h) && h >= 1 && h <= 1.45)))
  )
    throw Error()
  const r = layout(p),
    seen = new Set()
  for (const group of ['stay', 'held', 'locked']) {
    if (!Array.isArray(data[group])) throw Error()
    for (const id of data[group]) {
      const s = r.byId[id]
      if (typeof id !== 'string' || !Object.hasOwn(r.byId, id) || s.bay || s.companion || seen.has(id))
        throw Error()
      seen.add(id)
    }
  }
  const suggested = data.suggested ?? []
  if (
    !Array.isArray(suggested) ||
    !suggested.every((id) => data.held.includes(id) || data.stay.includes(id))
  )
    throw Error()
  return {
    p,
    bay: data.bay,
    up: data.up,
    locked: data.locked,
    stay: data.stay,
    held: data.held,
    suggested,
  }
}
let error = false
try {
  const encoded = location.hash.substring(1) || localStorage.getItem('rowlight-1')
  if (encoded) {
    const saved = JSON.parse(decodeURIComponent(encoded))
    state = restore(saved)
    if (['plan', 'eye', 'hall'].includes(saved.view)) mode = saved.view
  }
} catch {
  error = true
}
let hall
const thumb = document.createElement('canvas')
try {
  hall = new Hall($('#scene'), thumb, pick)
} catch {
  mode = 'plan'
}
const current = () =>
  !preview
    ? state
    : before
      ? { ...state, p: { ...state.p, drift: plan.p.drift, margin: plan.p.margin } }
      : applyPlan(state, plan)
const offset = (x) => (x === 0 ? 'Center' : Math.abs(x).toFixed(2) + ' m ' + (x > 0 ? 'right' : 'left'))
const pos = (x) => (x > 0 ? '+' + x.toFixed(2) : x.toFixed(2))
let timer
function toast(msg) {
  clearTimeout(timer)
  $('#notice').textContent = msg
  timer = setTimeout(() => ($('#notice').textContent = ''), 3500)
}
function persist() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  try {
    localStorage.setItem('rowlight-1', encodeURIComponent(JSON.stringify({ ...state, view: mode })))
  } catch {}
}
function commit(next) {
  historyBack.push(state)
  future.length = 0
  state = next
  close()
  preview = false
  persist()
  render()
}
function segmented(items, active, cls = '') {
  return `<div class="segment ${cls}">${items.map(([id, i, label]) => button(id, (i ? icon(i) : '') + label, id === active ? 'selected' : '', `aria-pressed="${id === active}"`)).join('')}</div>`
}
function audience(up) {
  return segmented(
    [
      ['seated', 'armchair', 'Seated'],
      ['standing', 'person-standing', 'Standing'],
    ],
    up ? 'standing' : 'seated',
    'crowd',
  )
}
function readouts(p) {
  return report.fields
    .map((f, i) => {
      const blocked = f.counts.size > 0
      return button(
        'target' + i,
        `<span class="targeticon">${icon(i ? 'hand' : 'mic-vocal')}</span><span>${f.target.name}<small>${i ? 'Signing area' : 'Face'}</small></span>
    <span class="result ${blocked ? 'warn' : ''}">${icon(blocked ? 'triangle-alert' : 'check-circle-2')}${blocked ? 'Blocked' : 'Clear'}</span>${icon('chevron-right')}`,
        'target',
      )
    })
    .join('')
}
function bayTabs() {
  return `<div class="baytabs">${all.map((c, i) => button('bay' + i, icon('accessibility') + c.seat.id, state.bay === i ? 'active' : '', `aria-pressed="${state.bay === i}" aria-label="Space ${c.seat.id}, ${c.clear ? 'clear' : 'blocked'}"`)).join('')}</div>`
}
function render() {
  $('#notice').textContent = ''
  const data = current(),
    { p, bay, up, stay, held, locked } = data
  room = layout(p)
  all = inspect(p, room, up, held, 13, stay)
  report = all[bay]
  const { seat, ids } = report
  const both = inspect(p, room, !up, held, 0, stay)
  const good = all.filter((c, i) => c.clear && both[i].clear).length
  const distance = Math.hypot(p.signer - seat.x, seat.z + 0.73)
  $('#venue').innerHTML = escape(p.name) + icon('chevron-down')
  $('#history').innerHTML =
    tool('undo', 'undo-2', 'Undo', !historyBack.length || preview) +
    tool('redo', 'redo-2', 'Redo', !future.length || preview)
  for (const action of ['venues', 'edit', 'export'])
    $('[data-action="' + action + '"]').disabled = preview
  workspace.className = mode
  $('#view').innerHTML = segmented(
    hall
      ? [
          ['hall', 'box', '3D view'],
          ['eye', 'eye', 'Seat view'],
          ['plan', 'grid-2x2', 'Seating plan'],
        ]
      : [['plan', 'grid-2x2', 'Seating plan']],
    mode,
  )
  $('#tools').innerHTML =
    mode === 'hall'
      ? tool('out', 'minus', 'Zoom out') +
        tool('in', 'plus', 'Zoom in') +
        tool('reset', 'scan', 'Fit venue')
      : ''
  $('#markers').innerHTML = room.bays
    .map(
      (s, i) =>
        `<button class="pin ${bay === i ? 'active' : ''}" data-bay="${s.id}" data-action="bay${i}" aria-label="Select wheelchair space ${s.id}">${icon('accessibility')} ${s.id}</button>`,
    )
    .join('')
  $('#legend').innerHTML =
    mode === 'eye'
      ? `<b>${seat.id}</b> · Eye level ${report.o.y.toFixed(2)} m · ${up ? 'Standing' : 'Seated'} audience`
      : `<span><i class="dot bay"></i>Wheelchair space</span><span><i class="dot block"></i>Obstruction</span>${stay.length ? '<span><i class="dot stay"></i>Stay seated</span>' : ''}${held.length ? '<span><i class="dot held"></i>Hold empty</span>' : ''}${locked.length ? '<span><i class="dot locked"></i>Locked</span>' : ''}`
  if (mode === 'plan') floor(data)
  $('aside').innerHTML = `<div class="inspect">
    ${preview ? button('cancel', icon('arrow-left') + 'Sightline check', 'back') : ''}
    <div class="heading"><h1>${preview ? 'Review changes' : 'Sightline check'}</h1>${tool('method', 'info', 'How visibility is calculated')}</div>
    ${
      preview
        ? segmented(
            [
              ['before', '', 'Before'],
              ['after', '', 'Proposed'],
            ],
            before ? 'before' : 'after',
            'compare',
          )
        : ''
    }
    <div class="row"><h2>Wheelchair space</h2><span class="subtle">${icon('users')} Paired with ${seat.partner}</span></div>
    ${bayTabs()}
    ${hall && !preview ? button('toggle-eye', `<span class="caption">${icon('eye')} View from ${seat.id}</span><span class="expand">${icon('maximize-2')}</span>`, 'thumb', 'aria-label="Toggle full seat view"') : ''}
    <div class="row eyeheight">${button('heights', 'Eye level ' + report.o.y.toFixed(2) + ' m' + icon('chevron-down'), 'adjust', preview ? 'disabled' : '')}<span class="${distance > 10 ? 'far' : ''}">Interpreter ${distance.toFixed(1)} m away</span></div>
    ${preview ? changes() : ''}
    <h2>Audience posture</h2>${audience(up)}
    <div class="results">${readouts(p)}</div>
    ${
      preview
        ? ''
        : ids.length
          ? `<div class="note">${icon('focus')}<div>${ids.length} obstructing seat${ids.length === 1 ? '' : 's'}<div class="chips">${ids.map((id) => button('seat:' + id, id)).join('')}</div></div></div>`
          : good === 4
            ? button('agreements', icon('users') + 'Rehearse this plan', 'border wide agreements')
            : `<p class="success">Both targets are clear from ${seat.id}.</p>`
    }
  </div><div class="actions">
    <div class="row" role="status"><strong>${good} of 4 spaces clear</strong><span class="subtle">Both · height +${Math.round(p.margin * 100)} cm</span></div>
    ${
      preview
        ? button('apply', icon('check') + 'Apply changes', 'primary wide')
        : good === 4
          ? button('export', icon('download') + 'Export plan', 'primary wide')
          : button('solve', 'Find a clear view ' + icon('arrow-right'), 'primary wide')
    }
  </div>`
  if (hall) {
    $('.thumb')?.prepend(thumb)
    hall.update(data, room, report, mode)
  }
  fixIcons()
}
function floor(data) {
  const { p, held, stay, locked } = data
  $('#floor').innerHTML = `<div class="planwrap"><div class="stage">Stage</div>
    <div class="grid" style="--n:${p.bank};--gap:${p.aisle * 25}px;--dy:${p.pitch * 6}px">${room.seats
      .map((s, i) => {
        let kind = s.bay
          ? 'bay'
          : s.companion
            ? 'companion'
            : held.includes(s.id)
              ? 'held'
              : stay.includes(s.id)
                ? 'stay'
                : locked.includes(s.id)
                  ? 'locked'
                  : ''
        if (report.ids.includes(s.id)) kind += ' block'
        if (s.id === report.seat.id) kind += ' active'
        return (
          (i % (p.bank * 2) === p.bank ? '<span></span>' : '') +
          button(
            'seat:' + s.id,
            (s.bay
              ? icon('accessibility')
              : s.companion
                ? icon('users')
                : locked.includes(s.id)
                  ? icon('lock')
                  : '') + s.id,
            kind,
            `aria-label="${s.id} ${kind || 'standard'}" title="${s.id} ${kind}"`,
          )
        )
      })
      .join('')}</div>
    <p>${p.rows * p.bank * 2 - held.length} places · ${preview ? (before ? 'Original seating' : 'Proposed seating') : 'Select a seat to change its assignment.'}</p>
    ${preview ? changes() : ''}</div>`
}
function changes() {
  const { p, add, wait } = plan
  const released = plan.release
    ? state.suggested.filter((id) => !add.includes(id) && !wait.includes(id))
    : []
  return `<div class="summary"><h2>${before ? 'Proposed changes' : 'Floor crew instructions'}</h2>
    <p>Speaker <b>${offset(p.speaker)}</b> · Interpreter <b>${offset(p.signer)}</b> of center</p>
    ${p.drift || p.margin ? `<p>Stage ±${Math.round(p.drift * 100)} cm · Crowd +${Math.round(p.margin * 100)} cm</p>` : ''}
    ${wait.length ? `<p>Stay seated by agreement <b>${wait.join(', ')}</b></p>` : ''}
    ${released.length ? `<p>Return to standard <b>${released.join(', ')}</b></p>` : ''}
    <p>${add.length ? `Keep empty <b>${add.join(', ')}</b>` : 'No new empty seats needed.'}</p></div>`
}
function open(title, body, cls = '') {
  dialog.className = cls
  dialog.innerHTML = `<div class="heading"><h1>${title}</h1>${tool('close', 'x', 'Close')}</div>${body}`
  fixIcons()
  dialog.showModal()
}
function close() {
  dialog.close()
}
function seatImpact(id) {
  if (!state.stay.includes(id)) return 'Set an assignment before running the planner.'
  const standing = inspect(
    state.p,
    room,
    true,
    state.held,
    0,
    state.stay.filter((s) => s !== id),
  )
  const risks = standing.flatMap((r) =>
    r.fields.filter((f) => f.counts.has(id)).map((f) => r.seat.id + ' · ' + f.target.name.toLowerCase()),
  )
  return risks.length
    ? 'If this guest stands, they block ' +
        risks.join(', ') +
        '. Hold this seat empty or lock the ticket and replan.'
    : 'This guest can stand without blocking either target.'
}
function pick(id) {
  const s = room.byId[id]
  if (s.bay) {
    state.bay = room.bays.indexOf(s)
    persist()
    render()
    return
  }
  if (s.companion || preview) {
    toast(
      s.companion
        ? 'Companion seat for ' + room.bays.find((b) => b.partner === id).id + ' · Kept seated'
        : 'Apply or cancel the plan to edit assignments.',
    )
    return
  }
  open(
    'Seat ' + id,
    `<p>${seatImpact(id)}</p>${[
      ['auto', 'Standard', 'Follows the audience posture'],
      ['locked', 'Lock seat', 'Keep this ticket and allow standing'],
      ['stay', 'Stay seated', 'A volunteer agrees to stay seated'],
      ['held', 'Hold empty', 'Keep this seat out of circulation'],
    ]
      .map(([k, l, desc]) => {
        const active =
          k === 'auto'
            ? !['locked', 'stay', 'held'].some((a) => state[a].includes(id))
            : state[k].includes(id)
        return button(
          'assign:' + id + ':' + k,
          `<div>${l}<small>${desc}</small></div>${active ? icon('check') : ''}`,
          'option',
        )
      })
      .join('')}`,
  )
}
function propose(drift = state.p.drift, margin = state.p.margin, release = false) {
  const p = { ...state.p, drift }
  const base = reconsider(state, release)
  const levels = [...new Set([0, 0.02, 0.05, 0.08, state.p.margin, margin])].sort((a, b) => a - b)
  const variants = levels.map((level) =>
    solve({ ...p, margin: level }, room, { ...base, fixed: policy.fixed }),
  )
  const cap = Math.max(0, ...variants.map((v) => (v[0].conflicts.length ? 0 : v[0].wait.length)))
  const needed = Math.min(cap, policy.limit)
  const count = (list) => list.reduce((total, a) => total + a.count, 0).toLocaleString('en-US')
  const steps = [...new Set([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, drift])].sort((a, b) => a - b)
  open(
    'Plan for all four spaces',
    `<div class="choices">
    <section>
    <h2>Stage and seating</h2>
    <label class="toggle"><input type="checkbox" id="flex" ${!policy.fixed ? 'checked' : ''}>Allow new stage marks</label>
    <label class="toggle">Movement per mark<select id="drift">${steps.map((d) => `<option value="${d}" ${d === drift ? 'selected' : ''} ${Math.abs(p.speaker - p.signer) + 1e-9 < 1.1 + 2 * d ? 'disabled' : ''}>${d ? '±' + Math.round(d * 100) + ' cm' : 'Stand still'}</option>`).join('')}</select></label>
    ${state.suggested?.length ? `<label class="toggle"><input type="checkbox" id="release" ${release ? 'checked' : ''}>Reassign ${state.suggested.length} prior suggestions</label>` : ''}
    ${
      cap
        ? `<label class="toggle" for="vol">New volunteers available <b id="volcount">${needed}</b></label>
    <input type="range" id="vol" min="0" max="${cap}" step="1" value="${needed}">
    <div class="row subtle"><span>None</span><span>${cap} available</span></div>`
        : ''
    }
    <p class="small">Manual assignments stay fixed. All four wheelchair spaces and seated companions stay together.</p>
    </section>
    <section>
    <h2>Extra crowd height</h2>
    <p class="small">Allow each seated or standing guest to be up to this much taller. Compare the cost in seats.</p>
    <div class="bands" role="group" aria-label="Height buffer">
    <div><span>Buffer</span><span>Places kept</span><span>New volunteers</span></div>
    ${levels.map((m, i) => `<button data-band="${i}"><b>+${Math.round(m * 100)} cm</b><span></span><span></span></button>`).join('')}</div>
    </section></div>
    <div class="proposal" aria-live="polite"></div>
    <div class="decision"><p class="small" id="combos"></p>
    ${button('review', 'Preview changes' + icon('arrow-right'), 'primary')}${button('showplan', 'Review seats', 'border')}</div>`,
    'planning',
  )
  function quote() {
    const rows = variants.map((set) => allocate(set, policy.limit))
    const kept = room.seats.length - base.held.length
    document.querySelectorAll('[data-band]').forEach((el, i) => {
      const result = rows[i][0],
        bad = result.conflicts.length
      el.setAttribute('aria-pressed', String(levels[i] === margin))
      el.children[1].textContent = bad ? 'Blocked' : kept - result.add.length
      el.children[2].textContent = bad ? '—' : result.wait.length
    })
    const plans = rows[levels.indexOf(margin)]
    const best = plans[0]
    plan = { ...best, release }
    const options = plans.filter((a) => !a.conflicts.length)
    const noMove = options.find((a) => !a.move)
    const distance = Math.max(
      ...room.bays.map((b) => Math.hypot(Math.abs(best.p.signer - b.x) + drift, b.z + 0.73)),
    )
    const empty = best.add.length
    const noCost = rows.findLastIndex(
      (row) =>
        !row[0].conflicts.length &&
        row[0].add.length === empty &&
        row[0].wait.length <= best.wait.length,
    )
    const bump = levels[noCost]
    $('.proposal').innerHTML = options.length
      ? `<div><h2>${empty ? 'Hold ' + empty + ' seat' + (empty === 1 ? '' : 's') + ' empty' : 'Keep all ' + kept + ' available places'}</h2>
      <p>${best.wait.length} new seated volunteer${best.wait.length === 1 ? '' : 's'} · +${Math.round(margin * 100)} cm height buffer</p>
      ${noMove && best.move ? `<p>Original marks need ${noMove.add.length} empty seats and ${noMove.wait.length} volunteers.</p>` : ''}
      ${bump > margin ? `<p class="upgrade">+${Math.round(bump * 100)} cm is possible with the same capacity and no extra volunteers.</p>` : ''}
      ${distance > 10 ? `<p class="far">Up to ${distance.toFixed(1)} m from the interpreter. Check distance on site.</p>` : ''}</div>
      <div class="marks"><div class="row">Speaker <b>${offset(best.p.speaker)}</b></div><div class="row">Interpreter <b>${offset(best.p.signer)}</b></div></div>`
      : `<div><h2>Protected seats block every option</h2><p>Closest plan still conflicts with ${best.conflicts.join(', ')}. Review assignments or edit the venue.</p></div>`
    $('#combos').textContent =
      count(options) +
      ' of ' +
      count(plans) +
      ' layouts feasible. Ranked by fewest empty seats, then volunteers, then movement.'
    for (const action of ['review', 'showplan'])
      dialog.querySelector('[data-action="' + action + '"]').hidden =
        (action === 'review') !== !!options.length
  }
  quote()
  document.querySelectorAll('[data-band]').forEach(
    (el, i) =>
      (el.onclick = () => {
        margin = levels[i]
        quote()
      }),
  )
  if ($('#vol'))
    $('#vol').oninput = (e) => {
      policy.limit = +e.target.value
      $('#volcount').textContent = e.target.value
      quote()
    }
  $('#flex').onchange = () => {
    policy.fixed = !policy.fixed
    propose(drift, margin, release)
    $('#flex').focus()
  }
  $('#drift').onchange = (e) => {
    propose(+e.target.value, margin, release)
    $('#drift').focus()
  }
  if ($('#release'))
    $('#release').onchange = (e) => {
      propose(drift, margin, e.target.checked)
      $('#release').focus()
    }
}
function rehearse() {
  const { p, held, stay } = state
  const risk = firstObstruction(state, room)
  const margin = Math.round(p.margin * 100)
  const initial = risk?.cm ?? 12
  open(
    'Rehearse this plan',
    `<p>Keep seats and marks fixed. Test both postures in 1 cm steps above the entered heights.</p>
    <div class="rehearsal"><h2>${risk ? 'First obstruction at +' + risk.cm + ' cm' : 'Clear through +12 cm'}</h2>
    <p>Planned buffer +${margin} cm. ${risk ? 'All spaces clear through +' + (risk.cm - 1) + ' cm.' : 'No contact in the tested range.'}</p>
    <label class="row" for="stress">Test extra height <strong id="cm"></strong></label>
    <input type="range" min="0" max="12" value="${initial}" id="stress">
    <div class="row subtle"><span>Entered height</span><span>+12 cm</span></div></div>
    <div id="weakest" aria-live="polite"></div>
    ${stay.length ? `<h2>Seated agreements</h2><p>Choose a seat to see what happens if its occupant stands.</p><div class="chips">${stay.map((id) => button('seat:' + id, id)).join('')}</div>` : ''}
    <button id="replan" class="primary wide">Compare other plans</button>`,
    'drill',
  )
  function showRisk() {
    const cm = +$('#stress').value
    $('#cm').textContent = '+' + cm + ' cm'
    const q = { ...p, margin: cm / 100 }
    const risks = [true, false].flatMap((up) =>
      inspect(q, room, up, held, 25, stay).flatMap((r) =>
        r.fields.filter((f) => f.counts.size).map((f) => ({ ...f, seat: r.seat.id, up })),
      ),
    )
    const worst = risks.sort((a, b) => b.blocked - a.blocked)[0]
    const affected = new Set(risks.map((r) => r.seat))
    $('#weakest').innerHTML = !worst
      ? '<p class="success">Both targets remain clear from all four spaces.</p>'
      : `<div class="exposure"><div class="sample" aria-hidden="true">${worst.rays.map((r) => `<i class="${r.hits.length ? 'hit' : ''}"></i>`).join('')}</div>
      <div><h2>${worst.seat} · ${worst.target.name}</h2><p>${worst.up ? 'Standing' : 'Seated'} audience · blocked by ${[...worst.counts.keys()].join(', ')}</p>
      <p>${worst.blocked ? worst.blocked + ' of 625 points blocked in the most affected view.' : 'Edge contact between sample points.'}</p>
      <p class="small">Spaces affected · ${[...affected].join(', ')}</p></div></div>`
    $('#replan').textContent = 'Compare plans at +' + cm + ' cm'
  }
  $('#stress').oninput = showRisk
  showRisk()
  $('#replan').onclick = () => propose(p.drift, +$('#stress').value / 100, false)
}
function validPairs(p) {
  const v = p.pairs
  return (
    !v ||
    (Array.isArray(v) &&
      v.length === 4 &&
      v.every((r) => Number.isInteger(r) && r >= 0 && r < p.rows) &&
      v[0] !== v[2] &&
      v[1] !== v[3])
  )
}
function edit() {
  open(
    'Edit venue',
    `<form><label class="name">Venue name<input maxlength="30" required name="name" value="${escape(state.p.name)}"></label>
    <p>Flat floor with two seating blocks. All distances in meters. Facing the stage, left is negative. Drift allows each person to step sideways from their mark.</p>
    <div class="fields">${Object.entries(limits)
      .map(
        ([key, [min, max, step, label]]) =>
          `<label>${label}<input required type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${state.p[key]}"></label>`,
      )
      .join('')}</div>
    <h2 class="pairtitle">Wheelchair and companion rows</h2>
    <div class="fields">${['Outer left', 'Outer right', 'Aisle left', 'Aisle right'].map((k, i) => `<label>${k}<select name="pair${i}"></select></label>`).join('')}</div>
    <p class="small">Each space gets an adjacent companion. Changing rows, seat counts or wheelchair locations resets seat assignments and individual eye levels.</p>
    <p id="invalid" role="alert"></p><button class="primary wide">Update venue</button></form>`,
    'editor',
  )
  function rowOptions(initial = false) {
    const rows = Math.min(12, Math.max(4, Math.trunc(+$('input[name=rows]').value)))
    document.querySelectorAll('select').forEach((sel, i) => {
      sel.innerHTML = Array.from(
        { length: rows },
        (_, r) => `<option value="${r}">Row ${String.fromCharCode(65 + r)}</option>`,
      ).join('')
      sel.value = initial && state.p.pairs ? state.p.pairs[i] : i < 2 ? 1 : rows - 2
    })
  }
  rowOptions(true)
  $('input[name=rows]').oninput = () => rowOptions()
  $('form').onsubmit = (e) => {
    e.preventDefault()
    const values = new FormData(e.target),
      p = { name: values.get('name').trim() }
    for (const k in limits) p[k] = Number(values.get(k))
    if (!p.name || Math.abs(p.speaker - p.signer) + 1e-9 < 1.1 + 2 * p.drift) {
      $('#invalid').textContent =
        'Name the venue and leave 1.10 m between the marks plus room for drift on both sides.'
      return
    }
    p.pairs = [0, 1, 2, 3].map((i) => +values.get('pair' + i))
    if (!validPairs(p)) {
      $('#invalid').textContent = 'Choose separate rows for the two spaces on each side.'
      return
    }
    const previous = room.bays.map((s) => s.r)
    const moved =
      p.rows !== state.p.rows || p.bank !== state.p.bank || p.pairs.some((r, i) => r !== previous[i])
    if (!moved && state.p.eyes) p.eyes = state.p.eyes
    commit(moved ? fresh(p) : { ...state, p })
  }
}
function heights() {
  open(
    'Eye level by space',
    `<form><p>Use the distance from the floor to each viewer’s eyes in meters. Leave a box blank to use the venue default of ${state.p.eye.toFixed(2)} m.</p>
  <div class="fields">${room.bays.map((b, i) => `<label>Space ${b.id}<input type="number" name="eye${i}" min="1" max="1.45" step=".01" placeholder="${state.p.eye.toFixed(2)}" value="${state.p.eyes?.[i] ?? ''}"></label>`).join('')}</div>
  <p>Use measurements only with permission. Saved plans include these values.</p>
  <button class="primary wide">Recheck all spaces</button></form>`,
    'editor',
  )
  $('form').onsubmit = (e) => {
    e.preventDefault()
    const eyes = Array.from(e.target.querySelectorAll('input'), (el) => (el.value ? +el.value : null))
    commit({ ...state, p: { ...state.p, eyes } })
  }
  $('input[name=eye' + state.bay + ']').focus()
}
function details(i) {
  const f = report.fields[i]
  open(
    f.target.name + ' from ' + report.seat.id,
    `<p>${f.counts.size ? 'Blocked by ' + [...f.counts.keys()].join(', ') : 'Full target clear'} in the current posture.</p>
    <div class="matrix">${f.rays.map((r) => `<span class="${r.hits.length ? 'blocked' : ''}" title="${r.hits.join(', ') || 'Clear'}"></span>`).join('')}</div>
    ${f.counts.size && !f.blocked ? '<p class="far">An obstruction falls between the sample points. The full rectangle fails the check.</p>' : ''}
    <p>${f.rays.length - f.blocked} of ${f.rays.length} sampled points visible. Orange points show where the view is interrupted.</p>
    <p class="small">The planner checks the entire ${(f.target.w * 100).toFixed(0)} × ${(f.target.h * 100).toFixed(0)} cm rectangle, including the gaps between samples.</p>${button('showplan', 'Locate seats', 'border wide')}`,
  )
}
const actions = {
  agreements: rehearse,
  close,
  edit,
  heights,
  solve: propose,
  reset: () => hall.home(),
  in: () => hall.zoom(1.18),
  out: () => hall.zoom(0.85),
  'toggle-eye': () => {
    mode = mode === 'eye' ? 'hall' : 'eye'
    persist()
    render()
  },
  target0: () => details(0),
  target1: () => details(1),
  showplan: () => {
    close()
    mode = 'plan'
    render()
  },
  venues: () =>
    open(
      'Choose a venue',
      `<p>Load an example or restore a plan from this computer.</p>${examples.map((p, i) => button('load' + i, `<div>${p.name}<small>${p.rows} rows · ${p.bank * 2 * p.rows} places</small></div>` + icon('chevron-right'), 'option')).join('')}
  <label class="file">Open saved plan<input type="file" accept=".json" id="file"></label><p id="invalid" role="alert"></p>`,
    ),
  review: () => {
    close()
    preview = true
    before = false
    render()
    $('aside').scrollTop = 0
  },
  cancel: () => {
    preview = false
    render()
  },
  before: () => {
    before = true
    render()
  },
  after: () => {
    before = false
    render()
  },
  apply: () => {
    commit(applyPlan(state, plan))
    toast('Plan applied. Verify marks and volunteer agreements on site.')
  },
  undo: () => {
    future.push(state)
    state = historyBack.pop()
    persist()
    render()
  },
  redo: () => {
    historyBack.push(state)
    state = future.pop()
    persist()
    render()
  },
  guide: () =>
    open(
      'Check an audience sightline',
      `<p>Rowlight helps event crews plan views of a speaker and a sign language interpreter from four wheelchair spaces.</p><h2>1. Try a standing ovation</h2><p>Select a blue wheelchair pin. Compare seated and standing views. The overview shows only the spectators blocking that space. Seat view includes the full crowd.</p><h2>2. Protect ticket holders</h2><p>In Seating plan, lock seats you cannot change. Each companion stays seated beside their guest.</p><h2>3. Review the changes</h2><p>Find a clear view tests stage marks and seat assignments. Confirm volunteers can stay seated or set available volunteers to zero. Export a crew sheet and check the venue in person.</p>${button('method', 'See modeling assumptions', 'border wide')}`,
    ),
  method: () =>
    open(
      'How the check works',
      `<p>The model tests every line from one eye point to the speaker’s face and the interpreter’s signing area. Select either target for a sampled obstruction map.</p><p>Each spectator uses an elliptical torso and an ellipsoid head. Orange seats cross at least one sightline. The planner tests both postures, keeping wheelchair spaces and companions seated.</p><p>Seat spacing is ${Math.round(current().p.spacing * 100)} cm. The first row starts ${current().p.front.toFixed(2)} m from the stage. The height buffer covers each non-wheelchair spectator from their entered height to that height plus the buffer. The 3D view shows the upper end. Stage drift widens each target to include horizontal movement in both directions. The speaker and interpreter stand 91 and 73 cm behind its edge. We test 1 cm steps and group positions with the same obstructions.</p><p>Use this as a planning simulation. Check actual heights, fixed obstacles, routes, lighting and signing distance on site. The <a href="https://www.ungeneva.org/sites/default/files/2023-01/Sign-language-interpretation.pdf" target="_blank" rel="noopener">UN guide</a> suggests about 10 m maximum. A clear line alone cannot establish readability or legal compliance.</p>`,
    ),
  export: () =>
    open(
      'Export plan',
      `${[true, false].some((up) => inspect(state.p, room, up, state.held, 0, state.stay).some((r) => !r.clear)) ? '<p class="far">Unresolved sightlines. The crew sheet will identify blocked spaces.</p>' : ''}<p>${escape(state.p.name)} · ${room.seats.length - state.held.length} places including 4 wheelchair spaces</p>
    ${button('print', icon('printer') + 'Print crew sheet / Save PDF', 'option')}
    ${button('save', icon('file-down') + 'Download editable plan', 'option')}
    ${location.protocol === 'file:' ? '' : button('copy', icon('copy') + 'Copy view link', 'option')}
    <p class="small">${location.protocol === 'file:' ? 'The file contains eye levels and seat assignments. Share it only with your crew.' : 'The link includes eye levels, venue settings and seat assignments. It opens wherever this site is available.'}</p><div id="copyresult" role="status"></div>`,
    ),
  print: () => {
    close()
    window.print()
  },
  save: () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
    )
    link.download = 'rowlight-plan.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
    close()
  },
  copy: async () => {
    const link =
      location.href.split('#')[0] + '#' + encodeURIComponent(JSON.stringify({ ...state, view: mode }))
    try {
      await navigator.clipboard.writeText(link)
      close()
      toast('View link copied')
    } catch {
      $('#copyresult').innerHTML = '<input readonly aria-label="View link">'
      $('#copyresult input').value = link
      $('#copyresult input').select()
    }
  },
}
window.addEventListener('beforeprint', () => printSheet(current(), room, escape, offset))
document.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.action
  if (!a) return
  if (Object.hasOwn(actions, a)) actions[a]()
  else if (['hall', 'eye', 'plan'].includes(a)) {
    mode = a
    persist()
    render()
  } else if (a.startsWith('load')) {
    mode = hall ? 'hall' : 'plan'
    commit(fresh(examples[+a.at(-1)]))
  } else if (a.startsWith('seat:')) pick(a.split(':')[1])
  else if (a.startsWith('assign:')) {
    const [, id, k] = a.split(':'),
      next = { ...state, suggested: state.suggested?.filter((s) => s !== id) }
    for (const field of ['held', 'locked', 'stay'])
      next[field] =
        field === k
          ? [...state[field].filter((v) => v !== id), id]
          : state[field].filter((v) => v !== id)
    commit(next)
  } else {
    if (a.startsWith('bay')) state.bay = +a.at(-1)
    if (a === 'seated' || a === 'standing') state.up = a === 'standing'
    persist()
    render()
  }
  if (!dialog.open && e.detail === 0) {
    const next =
      a === 'review'
        ? 'before'
        : a === 'apply'
          ? 'export'
          : a.startsWith('assign:')
            ? 'seat:' + a.split(':')[1]
            : a
    const choices = [...document.querySelectorAll('button[data-action="' + next + '"]')]
    choices.find((el) => el.checkVisibility())?.focus()
  }
})
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'file' || !e.target.files.length) return
  try {
    const data = restore(JSON.parse(await e.target.files[0].text()))
    commit(data)
  } catch {
    $('#invalid').textContent = 'Choose a valid Rowlight JSON file.'
  }
})
render()
if (error) toast('Could not read the saved plan. Showing an example.')
if (!hall) toast('WebGL unavailable. Use the seating plan and target maps.')
