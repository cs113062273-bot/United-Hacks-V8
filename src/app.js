import './style.css'
import './studio.css'
import './recovery.css'
import { recoveryDrill } from './recovery'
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
  Columns2,
} from 'lucide'
import { Hall } from './hall'
import { layout, examples, limits, inspect, firstObstruction, exposure, rowsOf } from './engine'
import {
  solve,
  applyPlan,
  allocate,
  reconsider,
  rowChoices,
  rowPlans,
  spread,
  partial,
  backupOptions,
} from './planner'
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
  Columns2,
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
  p.sway ??= 0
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
  if (data.home !== undefined && (!data.home || !validPairs({ ...p, pairs: data.home }))) throw Error()
  return {
    p,
    bay: data.bay,
    up: data.up,
    locked: data.locked,
    stay: data.stay,
    held: data.held,
    suggested,
    home: data.home,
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
  if (preview) return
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
function signal(f, i, side = '') {
  const blocked = f.counts.size > 0
  const label = blocked
    ? f.blocked === f.rays.length
      ? 'Blocked'
      : f.blocked
        ? 'Partial'
        : 'Edge'
    : 'Clear'
  const cells = f.rays.map((r) => `<i class="${r.hits.length ? 'occluded' : ''}"></i>`).join('')
  return button(
    side + 'target' + i,
    `<span class="mask" aria-hidden="true">${cells}</span><span>${f.target.name}<small>${i ? 'Signing area' : 'Face'}</small></span>
  <span class="result ${blocked ? 'warn' : ''}">${icon(blocked ? 'triangle-alert' : 'check-circle-2')}${label}</span>${icon('chevron-right')}`,
    'target',
  )
}
function snapshot(data) {
  const { p, held, stay, up, bay } = data
  const room = layout(p)
  const all = inspect(p, room, up, held, 13, stay)
  const other = inspect(p, room, !up, held, 0, stay)
  return { data, room, report: all[bay], good: all.filter((c, i) => c.clear && other[i].clear).length }
}
let comparison,
  previewOrigin,
  priorMode = 'hall'
const backupButton = () =>
  button('backup', icon('users') + 'What if a volunteer stands?' + icon('chevron-right'), 'backup-link')
function backup(initial) {
  const data = preview ? applyPlan(state, plan) : state
  recoveryDrill({
    state: data,
    initial,
    preview,
    open,
    close,
    icon,
    fixIcons,
    offset,
    toast,
    draw:
      hall &&
      ((views, root) => {
        hall.compare(views, root)
        if (mode !== 'compare') hall.update(current(), room, report, mode)
      }),
    commit: (next, replan) => {
      commit(next)
      if (replan) propose({ tab: 'rows' })
      else $('aside .actions button').focus()
    },
  })
}
function compareViews() {
  const start = { ...state, p: { ...state.p, drift: plan.p.drift, margin: plan.p.margin } }
  const end = applyPlan(state, plan)
  comparison = [snapshot(start), snapshot(end)]
  const [a, b] = comparison
  const { up, bay } = end
  $('#twins').innerHTML = comparison
    .map(
      ({ report }, i) => `<section class="compare-pane">
    <div class="row shotname"><span>${i ? 'Proposed' : 'Before'} <b>${report.seat.id}</b></span><small>${report.o.y.toFixed(2)} m eye level</small></div>
    <div class="compare-photo"><canvas role="img" aria-label="View from ${report.seat.id}"></canvas>
    ${report.fields.map((f, j) => `<button class="frame ${f.counts.size ? 'obstructed' : ''}" data-action="${i ? 'new' : 'old'}target${j}" aria-label="${f.target.name} from ${report.seat.id}"></button>`).join('')}</div>
    <div class="shotdata">${report.fields.map((f, j) => signal(f, j, i ? 'new' : 'old')).join('')}</div>
  </section>`,
    )
    .join('')
  const total = room.seats.length
  const summary = (label, from, to) =>
    `<div class="compare-line"><span>${label}</span><span>${from}</span>${icon('arrow-right')}<strong>${to}</strong></div>`
  const tabs = b.room.bays.map((dest, i) => {
    const source = a.room.bays[i]
    const label = source.id === dest.id ? dest.id : source.id + ' ' + icon('arrow-right') + ' ' + dest.id
    return button('bay' + i, label, bay === i ? 'active' : '', `aria-pressed="${bay === i}"`)
  })
  $('aside').innerHTML = `<div class="inspect review">
    <div class="row">${button('adjust-plan', icon('arrow-left') + 'Adjust plan', 'back')}${button('cancel', 'Cancel', 'back')}</div>
    <div class="heading"><h1>Compare views</h1>${tool('method', 'info', 'Model assumptions')}</div>
    <h2>Wheelchair space</h2><div class="baytabs pairs">${tabs.join('')}</div>
    <h2>Audience posture</h2>${audience(up)}
    <div class="delta">${summary('Spaces clear', a.good + ' / 4', b.good + ' / 4')}${summary('Places kept', total - start.held.length, total - end.held.length)}${summary('Seated volunteers', start.stay.length, end.stay.length)}</div>
    ${changes()}
    ${b.good === 4 && end.stay.length ? backupButton() : ''}
    </div><div class="actions"><div class="row" role="status"><strong>${b.good} of 4 spaces clear</strong><span class="subtle">Seated and standing</span></div>
    ${button('apply', icon('check') + (plan.partial ? 'Apply partial plan' : 'Apply changes'), 'primary wide')}</div>`
  hall.compare(comparison)
}
new ResizeObserver(() => {
  if (preview && mode === 'compare' && comparison) hall.compare(comparison)
}).observe(workspace)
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
  $('#capacity').textContent = room.seats.length - held.length + ' places · ' + p.rows + ' rows'
  $('#cast').innerHTML =
    mode === 'hall'
      ? report.fields
          .map((f, i) => button('target' + i, icon(i ? 'hand' : 'mic-vocal') + f.target.name, 'callout'))
          .join('')
      : ''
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
          ...(preview ? [['compare', 'columns-2', 'Compare']] : []),
          ['hall', 'box', '3D hall'],
          ['eye', 'eye', 'Seat view'],
          ['plan', 'grid-2x2', 'Seating plan'],
        ]
      : [['plan', 'grid-2x2', 'Seating plan']],
    mode,
  )
  $('#crowd-view').innerHTML =
    mode === 'hall'
      ? button(
          'full',
          icon('users') + (hall.full ? 'Show blockers only' : 'Show full audience'),
          'border',
        )
      : ''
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
      ? `<div><b>${seat.id}</b> · Eye level ${report.o.y.toFixed(2)} m · ${up ? 'Standing' : 'Seated'} audience</div>`
      : `<span><i class="dot bay"></i>Wheelchair space</span><span><i class="dot block"></i>Obstruction</span>${stay.length ? '<span><i class="dot stay"></i>Stay seated</span>' : ''}${held.length ? '<span><i class="dot held"></i>Hold empty</span>' : ''}${locked.length ? '<span><i class="dot locked"></i>Locked</span>' : ''}`
  if (mode === 'plan') floor(data)
  if (mode === 'compare' && preview) {
    compareViews()
    fixIcons()
    return
  }
  $('#twins').replaceChildren()
  $('aside').innerHTML = `<div class="inspect">
    ${preview ? button('adjust-plan', icon('arrow-left') + 'Adjust plan', 'back') + button('cancel', 'Cancel', 'back') : ''}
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
    <div class="results">${report.fields.map((f, i) => signal(f, i)).join('')}</div>
    ${
      preview
        ? ''
        : ids.length
          ? `<div class="note">${icon('focus')}<div>${ids.length} obstructing seat${ids.length === 1 ? '' : 's'}<div class="chips">${ids.map((id) => button('seat:' + id, id)).join('')}</div></div></div>`
          : good === 4
            ? (stay.length ? backupButton() : '') +
              button('agreements', icon('users') + 'Rehearse this plan', 'border wide agreements')
            : `<p class="success">Both targets are clear from ${seat.id}.</p>`
    }
  </div><div class="actions">
    <div class="row" role="status"><strong>${good} of 4 spaces clear</strong><span class="subtle">Seated and standing</span></div>
    ${
      preview
        ? button(
            'apply',
            icon('check') + (plan.partial ? 'Apply partial plan' : 'Apply changes'),
            'primary wide',
          )
        : good === 4
          ? button('export', icon('download') + 'Export plan', 'primary wide')
          : button('solve', 'Find a clear view ' + icon('arrow-right'), 'primary wide')
    }
  </div>`
  if (hall) {
    $('.thumb')?.prepend(thumb)
    hall.update(data, room, report, mode)
  }
  for (const chip of document.querySelectorAll('aside .chips button')) {
    const locate = (show) => {
      if (mode === 'hall') hall.locate(show ? chip.textContent : null)
      if (mode === 'plan')
        $('#floor [data-action="seat:' + chip.textContent + '"]').classList.toggle('traced', show)
    }
    chip.onmouseenter = chip.onfocus = () => locate(true)
    chip.onmouseleave = chip.onblur = () => locate(false)
  }
  fixIcons()
}
function floor(data) {
  const { p, held, stay, locked } = data
  const mark = (f, i) => {
    const x = 50 + (100 * f.target.x) / room.width
    const start = f.target.x < report.fields[1 - i].target.x ? 24 : 76
    const ids = [...f.counts.keys()]
    const label = f.target.name + ' · ' + offset(f.target.x)
    return `<button class="stage-mark" style="left:${start}%" data-action="target${i}" aria-label="${label}. ${ids.length ? 'Blocked by ' + ids.join(', ') : 'Clear'}">${icon(i ? 'hand' : 'mic-vocal')}${label}</button>
       <svg class="leader" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M ${start} 0 L ${start} 4 L ${x} 16 L ${x} 20"/></svg>
       <span class="tape" style="left:${x}%"></span>`
  }
  $('#floor').innerHTML =
    `<div class="planwrap"><div class="stage"><span class="centerline">Stage</span>${report.fields.map(mark).join('')}</div>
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
            `aria-label="${s.id} ${kind || 'standard'}" title="${s.id} ${kind}" data-id="${s.id}"`,
          )
        )
      })
      .join('')}</div>
    <p>${p.rows * p.bank * 2 - held.length} places · ${preview ? (before ? 'Original seating' : 'Proposed seating') : 'Select a seat to change its assignment.'}</p>
    </div>`
  document.querySelectorAll('#floor .stage-mark').forEach((el, i) => {
    const link = (show) => {
      for (const seat of document.querySelectorAll('#floor .block')) {
        seat.classList.toggle('traced', show && report.fields[i].counts.has(seat.dataset.id))
      }
    }
    el.onmouseenter = el.onfocus = () => link(true)
    el.onmouseleave = el.onblur = () => link(false)
  })
}
function pairMoves(from, to) {
  const next = layout(to).bays
  return layout(from)
    .bays.map((b, i) => [b, next[i]])
    .filter(([a, b]) => a.id !== b.id)
}
function changes() {
  const { p, add, wait, free } = plan
  const released = plan.release
    ? (state.suggested ?? []).filter((id) => !add.includes(id) && !wait.includes(id))
    : free
  const agreed = plan.release
    ? 0
    : state.stay.filter((id) => !free.includes(id) && !add.includes(id)).length
  const moves = pairMoves(state.p, p)
  return `<div class="summary"><h2>${before ? 'Proposed changes' : 'Floor crew instructions'}</h2>
    <p>Speaker <b>${offset(p.speaker)}</b> · Interpreter <b>${offset(p.signer)}</b></p>
    ${moves.length ? `<p>Move each guest and companion <b>${moves.map(([a, b]) => a.id + ' → ' + b.id).join(', ')}</b></p>` : ''}
    ${wait.length ? `<p>${agreed ? 'New seated volunteers' : 'Stay seated by agreement'} <b>${wait.join(', ')}</b></p>` : ''}
    ${agreed ? `<p>Keep ${agreed} earlier agreement${agreed === 1 ? '' : 's'}</p>` : ''}
    ${released.length ? `<p>Return to standard <b>${released.join(', ')}</b></p>` : ''}
    ${add.length ? `<p>Keep empty <b>${add.join(', ')}</b></p>` : ''}
    ${plan.partial ? `<p class="far">Still blocked · ${plan.lost.map(([k, ids]) => k + ' by ' + ids.join(', ')).join('; ')}</p>` : ''}</div>`
}
function open(title, body, cls = '') {
  dialog.className = cls
  dialog.innerHTML = `<div class="heading"><h1>${title}</h1>${tool('close', 'x', 'Close')}</div>${body}`
  fixIcons()
  dialog.showModal()
}
function close() {
  job++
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
        '. Lock the ticket to keep it occupied when replanning.'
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
    `<p>${seatImpact(id)}</p>${state.stay.includes(id) && $('aside [data-action=backup]') ? button('backup:' + id, 'Test a backup for ' + id + icon('arrow-right'), 'backup-link') : ''}${[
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
const letter = (r) => String.fromCharCode(65 + r)
const rowNames = (rows) =>
  rows[0] === rows[1] && rows[2] === rows[3]
    ? letter(rows[0]) + ' and ' + letter(rows[2])
    : rows.map(letter).join(', ')
const seatsText = (n) => n + ' empty seat' + (n === 1 ? '' : 's')
const people = (n) => n + ' volunteer' + (n === 1 ? '' : 's')
let job = 0,
  rowCache = {}
function propose({
  drift = state.p.drift,
  margin = state.p.margin,
  release = false,
  pairs = rowsOf(state.p),
  tab = policy.tab ?? 'rows',
} = {}) {
  policy.tab = tab
  const now = rowsOf(state.p),
    moving = String(pairs) !== String(now)
  const p = { ...state.p, drift, ...(moving && { pairs }) }
  const place = layout(p)
  const fresh = release || moving
  const base = reconsider(state, fresh)
  const levels = [...new Set([0, 0.02, 0.05, 0.08, state.p.margin, margin])].sort((a, b) => a - b)
  const variants = levels.map((level) =>
    solve({ ...p, margin: level }, place, { ...base, fixed: policy.fixed }),
  )
  const cap = Math.max(0, ...variants.map((v) => (v[0].conflicts.length ? 0 : v[0].wait.length)))
  const maxNew = Math.max(15, cap, Number.isFinite(policy.limit) ? policy.limit : 0) + 1
  const count = (list) => list.reduce((total, a) => total + a.count, 0).toLocaleString('en-US')
  const steps = [...new Set([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, drift])].sort((a, b) => a - b)
  const again = (next) => propose({ drift, margin, release, pairs, tab, ...next })
  const total = (from, a) => ({
    kept: room.seats.length - from.held.length + a.reopened - a.add.length,
    volunteers: from.stay.length - a.relieved + a.wait.length,
  })
  open(
    'Compare seating options',
    `<div class="choices">
    <section>
    <h2>Stage and seating</h2>
    <label class="toggle"><input type="checkbox" id="flex" ${!policy.fixed ? 'checked' : ''}>Allow new stage marks</label>
    <label class="toggle">Movement per mark<select id="drift">${steps.map((d) => `<option value="${d}" ${d === drift ? 'selected' : ''} ${Math.abs(p.speaker - p.signer) + 1e-9 < 1.1 + 2 * d ? 'disabled' : ''}>${d ? '±' + Math.round(d * 100) + ' cm' : 'Stand still'}</option>`).join('')}</select></label>
    ${state.suggested?.length ? `<label class="toggle"><input type="checkbox" id="release" ${fresh ? 'checked' : ''} ${moving ? 'disabled' : ''}>Replace all ${state.suggested.length} earlier suggestions</label>` : ''}
    <label class="toggle" for="vol">New volunteer limit <b id="volcount"></b></label>
    <input type="range" id="vol" min="0" max="${maxNew}" step="1" value="${Math.min(maxNew, policy.limit)}">
    <div class="row subtle"><span>None</span><span>As many as needed</span></div>
    <div class="row-sketch"><div class="mini-label">${icon('accessibility')} Wheelchair pairs <b>${moving ? 'Proposed' : 'Current'}</b></div>
    <div class="mini"><div class="proscenium">Stage</div>${Array.from(
      { length: p.rows },
      (_, r) =>
        `<div class="mini-row"><span>${letter(r)}</span>${place.seats
          .filter((s) => s.r === r)
          .map(
            (s, i) =>
              (i === p.bank ? '<span class="walk"></span>' : '') +
              `<i class="${s.bay ? 'wheel' : s.companion ? 'partner' : ''}"></i>`,
          )
          .join('')}</div>`,
    ).join('')}</div>
    <div class="mini-key"><span>Wheelchair</span><span>Companion</span></div></div>
    </section>
    <section>
    ${segmented(
      [
        ['tab-height', '', 'Crowd height'],
        ['tab-rows', '', 'Wheelchair rows'],
      ],
      'tab-' + tab,
      'tabs',
    )}
    ${
      tab === 'height'
        ? `<p class="small">Allow each guest to be up to this much taller. Guests can also sway ±${Math.round(p.sway * 100)} cm.</p>
    <div class="bands" role="group" aria-label="Height buffer">
    <div><span>Buffer</span><span>Places kept</span><span>Volunteers</span></div>
    ${levels.map((m, i) => `<button data-band="${i}" aria-pressed="${m === margin}"><b>+${Math.round(m * 100)} cm</b><span></span><span></span></button>`).join('')}</div>`
        : `<p class="small">Select a row pair to preview the trade-off. Move guests only with their agreement. Manual seats stay fixed.</p>
    <div class="bands rows" role="group" aria-label="Wheelchair rows"></div>`
    }
    </section></div>
    <div class="proposal" aria-live="polite"></div>
    <div class="decision"><p class="small" id="combos"></p>
    ${button('showplan', 'Review seats', 'border')}${button('review', '', 'primary')}<button id="fast-preview" class="primary" hidden></button></div>`,
    'planning',
  )
  let choices = null,
    partials = {}
  const spoken = (kept, volunteers) =>
    kept === undefined ? 'No plan' : `${kept} places kept, ${people(volunteers)}`
  const rate = (c) => {
    const best = allocate(c.set, policy.limit)[0]
    return best && !best.conflicts.length
      ? {
          pairs: c.pairs,
          plan: { ...best, release: true },
          gap: spread(c.pairs),
          move: best.move,
          ...total(reconsider(state, true), best),
        }
      : null
  }
  const better = (a, b) => b.kept - a.kept || a.volunteers - b.volunteers || a.move - b.move
  function quote() {
    const rows = variants.map((set) => allocate(set, policy.limit))
    const plans = rows[levels.indexOf(margin)]
    const options = plans.filter((a) => !a.conflicts.length)
    const best = options.length
      ? plans[0]
      : (partials[policy.limit] ??= partial({ ...p, margin }, place, base, policy.fixed, policy.limit))
    plan = best && { ...best, release: fresh }
    if ($('#vol')) {
      const label = Number.isFinite(policy.limit) ? String(policy.limit) : 'No limit'
      $('#volcount').textContent = label
      $('#vol').setAttribute('aria-valuetext', label)
    }
    document.querySelectorAll('[data-band]').forEach((el, i) => {
      const result = rows[i][0],
        bad = result.conflicts.length,
        sum = total(base, result)
      el.setAttribute('aria-pressed', String(levels[i] === margin))
      el.children[1].textContent = bad ? 'No plan' : sum.kept
      el.children[2].textContent = bad ? '—' : sum.volunteers
      el.ariaLabel = `+${Math.round(levels[i] * 100)} cm buffer. ${bad ? spoken() : spoken(sum.kept, sum.volunteers)}`
    })
    const sum = best && total(base, best)
    const rated = choices?.map(rate).filter(Boolean).sort(better)
    if (tab === 'rows') {
      const line = (c, label, now = '') =>
        `<button data-rows="${c.pairs}" aria-pressed="${String(c.pairs) === String(pairs)}" aria-label="Rows ${label}${now && ', current'}. ${c.gap} row${c.gap === 1 ? '' : 's'} apart. ${spoken(c.kept, c.volunteers)}"><b>${label}${now}</b><span>${c.gap}</span><span>${c.kept ?? 'No plan'}</span><span>${c.volunteers ?? '—'}</span></button>`
      const gaps = [...new Map(rated?.toReversed().map((c) => [c.gap, c])).values()].sort(
        (a, b) => a.gap - b.gap,
      )
      if (moving && !gaps.some((c) => String(c.pairs) === String(pairs)))
        gaps.push(rated?.find((c) => String(c.pairs) === String(pairs)) ?? { pairs, gap: spread(pairs) })
      const own = moving
        ? allocate(
            solve({ ...state.p, drift, margin }, room, {
              ...reconsider(state, release),
              fixed: policy.fixed,
            }),
            policy.limit,
          )[0]
        : plans[0]
      const current = {
        pairs: now,
        gap: spread(now),
        ...(!own.conflicts.length && total(reconsider(state, release), own)),
      }
      const activeChoice = document.activeElement?.dataset.rows
      const scroll = $('.rows').scrollTop
      $('.rows').innerHTML =
        '<div><span>Outer / aisle</span><span>Rows apart</span><span>Places kept</span><span>Volunteers</span></div>' +
        line(current, rowNames(now), ' <small>Current</small>') +
        (rated
          ? gaps.map((c) => line(c, rowNames(c.pairs))).join('') ||
            '<p class="small">No alternative rows clear all views.</p>'
          : '<p class="small progress">Comparing every row…</p>')
      $('.rows').scrollTop = scroll
      if (activeChoice)
        dialog.querySelector('.rows [data-rows="' + activeChoice + '"]')?.focus({ preventScroll: true })
    }
    // Prefer rows that keep at least the present distance between pairs.
    const wins = (rated ?? []).filter(
      (c) =>
        !options.length || c.kept > sum.kept || (c.kept === sum.kept && c.volunteers < sum.volunteers),
    )
    const tip = moving ? null : (wins.find((c) => c.gap >= spread(now)) ?? wins[0])
    const tipText = tip
      ? `<button data-rows="${tip.pairs}" class="tip">${icon('accessibility')}<span><b>Rows ${rowNames(tip.pairs)} keep ${tip.kept} places with ${people(tip.volunteers)}.</b> ${tip.gap === spread(now) ? 'Still ' + tip.gap : tip.gap + ' instead of ' + spread(now)} row${tip.gap === 1 ? '' : 's'} apart.</span>See layout ${icon('arrow-right')}</button>`
      : choices || moving
        ? ''
        : '<p class="tip small">Checking whether other wheelchair rows need fewer changes…</p>'
    const noMove = options.find((a) => !a.move)
    const bump =
      levels[
        rows.findLastIndex(
          (row) =>
            options.length &&
            !row[0].conflicts.length &&
            total(base, row[0]).kept === sum.kept &&
            total(base, row[0]).volunteers <= sum.volunteers,
        )
      ]
    const distance =
      best &&
      Math.max(...place.bays.map((b) => Math.hypot(Math.abs(best.p.signer - b.x) + drift, b.z + 0.73)))
    const empties = best && base.held.length - best.reopened + best.add.length

    const marks = best
      ? `<div class="marks"><div class="row">Speaker <b>${offset(best.p.speaker)}</b></div><div class="row">Interpreter <b>${offset(best.p.signer)}</b></div></div>`
      : ''
    const previewPlan = best && applyPlan(state, plan)
    const newly = previewPlan?.stay.filter((id) => !state.stay.includes(id)).length
    $('.proposal').innerHTML = options.length
      ? `<div><h2>${empties ? 'Hold ' + empties + ' seat' + (empties === 1 ? '' : 's') + ' empty' : 'Keep all ' + sum.kept + ' places'}</h2>
      <p>${sum.volunteers} seated volunteer${sum.volunteers === 1 ? '' : 's'}${state.stay.length ? ' (' + newly + ' new)' : ''} · height buffer +${Math.round(margin * 100)} cm</p>
      ${moving ? `<p>Move the wheelchair pairs to rows ${rowNames(pairs)}.</p>` : ''}
      ${best.free.length && !fresh ? `<p>${best.free.length} earlier assignment${best.free.length === 1 ? '' : 's'} no longer needed.</p>` : ''}
      ${noMove && best.move ? `<p>Original marks need ${seatsText(base.held.length - noMove.reopened + noMove.add.length)} and ${people(total(base, noMove).volunteers)}.</p>` : ''}
      ${bump > margin ? `<p class="upgrade">+${Math.round(bump * 100)} cm costs no extra seats or volunteers.</p>` : ''}
      ${distance > 10 ? `<p class="far">Up to ${distance.toFixed(1)} m from the interpreter. Check distance on site.</p>` : ''}</div>${marks}`
      : `<div><h2>No stage marks clear all four spaces</h2>
      <p>${plans[0].conflicts.join(', ')} cannot change in these rows.</p>
      ${best ? `<p>${8 - best.lost.length} of 8 views can be clear with ${seatsText(empties)} and ${people(sum.volunteers)}. Still blocked · ${best.lost.map(([k, ids]) => k + ' by ' + ids.join(', ')).join('; ')}</p>` : ''}</div>${marks}`
    if (tipText) $('.proposal').insertAdjacentHTML('beforeend', tipText)
    const proposed = tip ? applyPlan(state, tip.plan) : previewPlan
    const standby =
      proposed?.stay.length && !policy.fixed && (tip || !plan.partial)
        ? backupOptions(proposed)[0]
        : null
    const countText = count(options) + ' of ' + count(plans) + ' stage layouts fit.'
    $('#combos').textContent = standby
      ? 'Rows ' +
        rowNames(rowsOf(proposed.p)) +
        ' · One backup covers ' +
        standby.covered.length +
        ' of ' +
        proposed.stay.length +
        ' volunteers with ' +
        standby.reserve.length +
        ' standbys.'
      : countText + ' Fewer empty seats first, then fewer volunteers and less movement.'
    $('#combos').title = countText
    const review = dialog.querySelector('[data-action="review"]')
    review.innerHTML =
      (options.length
        ? tip
          ? 'Preview ' + rowNames(now)
          : 'Preview changes'
        : 'Preview partial plan') + (tip ? '' : icon('arrow-right'))
    review.className = options.length && !tip ? 'primary' : 'border'
    const fast = $('#fast-preview')
    fast.hidden = !tip
    if (tip) {
      fast.innerHTML = 'Preview ' + rowNames(tip.pairs) + icon('arrow-right')
      fast.onclick = (e) => {
        plan = tip.plan
        policy.tab = 'rows'
        actions.review()
        if (!e.detail) $('aside [data-action="adjust-plan"]').focus()
      }
    }
    review.hidden = !best
    dialog.querySelector('[data-action="showplan"]').hidden = !!options.length
    fixIcons()
    dialog.querySelectorAll('[data-rows]').forEach((el) => {
      el.onclick = () => {
        again({ pairs: el.dataset.rows.split(',').map(Number), tab: 'rows' })
        dialog.querySelector('.rows [aria-pressed="true"]')?.focus()
      }
    })
  }
  async function compare() {
    const mine = ++job,
      key = [drift, margin, policy.fixed].join()
    if (rowCache.state !== state) rowCache = { state }
    if (!rowCache[key]) {
      const found = []
      let mark = performance.now()
      const layouts = rowChoices(p).filter((rows) => String(rows) !== String(now))
      for (const rows of layouts) {
        found.push({ pairs: rows, set: rowPlans({ ...p, margin }, rows, state, policy.fixed) })
        if (performance.now() - mark > 24) {
          const status = dialog.querySelector('.progress')
          if (status)
            status.textContent = `Checked ${found.length} of ${layouts.length} alternative row pairs…`
          await new Promise((done) => setTimeout(done))
          if (mine !== job) return
          mark = performance.now()
        }
      }
      rowCache[key] = found
    }
    choices = rowCache[key]
    quote()
  }
  quote()
  compare()
  document.querySelectorAll('[data-band]').forEach(
    (el, i) =>
      (el.onclick = () => {
        margin = levels[i]
        choices = null
        partials = {}
        quote()
        compare()
      }),
  )
  for (const name of ['height', 'rows'])
    dialog.querySelector(`[data-action="tab-${name}"]`).onclick = () => {
      again({ tab: name })
      dialog.querySelector(`[data-action="tab-${name}"]`).focus()
    }
  if ($('#vol'))
    $('#vol').oninput = (e) => {
      policy.limit = +e.target.value === maxNew ? Infinity : +e.target.value
      quote()
    }
  $('#flex').onchange = () => {
    policy.fixed = !policy.fixed
    again()
    $('#flex').focus()
  }
  $('#drift').onchange = (e) => {
    again({ drift: +e.target.value })
    $('#drift').focus()
  }
  if ($('#release'))
    $('#release').onchange = (e) => {
      again({ release: e.target.checked })
      $('#release').focus()
    }
}
function rehearse() {
  const { p, stay } = state
  const risk = firstObstruction(state, room)
  const margin = Math.round(p.margin * 100)
  const initial = risk?.cm ?? 12
  open(
    'Rehearse this plan',
    `<p>Keep seats and marks fixed. Test both postures in 1 cm steps above the entered heights.</p>
    <div class="rehearsal"><h2>${risk ? 'First contact at +' + risk.cm + ' cm' : 'Clear through +12 cm'}</h2>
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
    const risks = exposure(state, room, cm)
    const worst = risks[0]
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
  $('#replan').onclick = () => propose({ margin: +$('#stress').value / 100, tab: 'height' })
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
    <p>Flat floor with two seating blocks. All distances in meters. Facing the stage, left is negative. Drift lets each presenter step sideways from their mark. Sway lets each guest shift in their seat.</p>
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
let detailSide = ''
function details(i, source = report) {
  detailSide = source === comparison?.[0].report ? 'old' : 'new'
  const f = source.fields[i]
  open(
    f.target.name + ' from ' + source.seat.id,
    `<div class="proof-grid"><section>
    <h2>${f.counts.size ? 'Where the view is blocked' : 'Full target clear'}</h2>
    <div class="matrix">${f.rays.map((r) => `<span class="${r.hits.length ? 'blocked' : ''}" title="${r.hits.join(', ') || 'Clear'}"></span>`).join('')}<i class="impact-point" hidden></i></div>
    ${f.counts.size && !f.blocked ? '<p class="far">An obstruction falls between the sample points. The full rectangle fails the check.</p>' : ''}
    <p class="small"><strong>${f.rays.length - f.blocked} of ${f.rays.length}</strong> sampled points clear in this posture. Orange marks possible obstructions.</p></section>
    <section><h2>${f.counts.size ? 'Trace a blocked ray' : 'How this check works'}</h2>
    <div class="test-ids">${f.contacts.map((s) => `<button data-hit="${s.id}">${s.id}</button>`).join('')}</div>
    <div id="ray-detail" aria-live="polite"></div>
    <p class="small">The planner checks the entire ${(f.target.w * 100).toFixed(0)} × ${(f.target.h * 100).toFixed(0)} cm rectangle, including the gaps between samples. ${f.contacts.length ? 'The ring shows one possible hit. Orange points can involve different poses.' : ''}</p>
    ${button('showplan', 'Locate seats', 'border wide')}</section></div>`,
    'proof',
  )
  function trace(c) {
    for (const el of dialog.querySelectorAll('[data-hit]'))
      el.setAttribute('aria-pressed', String(el.dataset.hit === c.id))
    const dot = $('.matrix .impact-point'),
      { o } = source
    dot.hidden = false
    dot.style.left = 50 + (100 * (c.target.x - f.target.x)) / f.target.w + '%'
    dot.style.top = 50 - (100 * (c.target.y - f.target.y)) / f.target.h + '%'
    const scale = 360 / (o.z - f.target.z)
    const x = (z) => 27 + (o.z - z) * scale,
      y = (h) => 154 - h * 45
    const shift = (n) =>
      Math.abs(n) < 0.00001
        ? 'Centered'
        : Math.abs(n * 100).toFixed(1) + ' cm ' + (n > 0 ? 'right' : 'left')
    $('#ray-detail').innerHTML = `<svg viewBox="0 0 416 177" class="ray-trace" aria-hidden="true">
    <path d="M12 154H404" stroke="#65769c"/>
    <path d="M27 ${y(o.y)} V154 M387 ${y(f.target.y)} V154" stroke="#a9b9cf" stroke-dasharray="3 4"/>
    <rect x="${x(c.z) - 0.129 * scale}" width="${0.258 * scale}" y="${y(c.height - 0.235)}" height="${45 * (c.height - 0.235)}" rx="2" fill="#ffb784"/>
    <ellipse cx="${x(c.z)}" cy="${y(c.height - 0.135)}" rx="${scale * 0.105}" ry="6.075" fill="#e3722d"/>
    <path d="M387 ${y(f.target.y + f.target.h / 2)} v${45 * f.target.h}" stroke="#2364de" stroke-width="7"/>
    <path d="M27 ${y(o.y)} L387 ${y(c.target.y)}" stroke="#18396e" stroke-width="2"/>
    <circle cx="27" cy="${y(o.y)}" r="5" fill="#285bdf"/>
    <circle cx="${x(c.point.z)}" cy="${y(c.point.y)}" r="5" fill="#ac410b" stroke="white" stroke-width="2"/>
    <path d="M${x(c.point.z)} ${y(c.point.y) - 6} V31" stroke="#ac410b" stroke-dasharray="3 2"/>
    <g text-anchor="middle" font-size="13" font-weight="700" fill="#19335d"><text x="27" y="170">${source.seat.id}</text><text x="376" y="170">Stage</text><text x="${Math.max(45, Math.min(360, x(c.point.z)))}" y="22">${c.id} · ${c.part}</text></g></svg>
    <div class="row small">Side view · independent scales<span>${(o.z - c.point.z).toFixed(2)} m ahead</span></div>
    <div class="hit-values"><div class="row">${c.id} · top at ${c.height.toFixed(2)} m<b>${shift(c.shift)}</b></div>
    <div class="row">${f.target.name} from mark<b>${shift(c.drift)}</b></div></div>`
  }
  if (f.contacts.length) {
    trace(f.contacts[0])
    dialog.querySelectorAll('[data-hit]').forEach((el, k) => (el.onclick = () => trace(f.contacts[k])))
  }
}
const actions = {
  backup: () => backup(),
  skip: () => $('.actions button').focus(),
  agreements: rehearse,
  close,
  edit,
  heights,
  solve: () => propose(),
  full: () => {
    hall.full = !hall.full
    render()
  },
  reset: () => hall.home(),
  in: () => hall.zoom(1.18),
  out: () => hall.zoom(0.85),
  'toggle-eye': () => {
    mode = mode === 'eye' ? 'hall' : 'eye'
    persist()
    render()
  },
  oldtarget0: () => details(0, comparison[0].report),
  oldtarget1: () => details(1, comparison[0].report),
  newtarget0: () => details(0, comparison[1].report),
  newtarget1: () => details(1, comparison[1].report),
  target0: () => details(0),
  target1: () => details(1),
  showplan: () => {
    close()
    if (preview && mode === 'compare') before = detailSide === 'old'
    mode = 'plan'
    render()
  },
  venues: () =>
    open(
      'Choose a venue',
      `<p>Load an example or restore a plan from this computer.</p>${examples.map((p, i) => button('load' + i, `<div>${p.name}<small>${p.rows} rows · ${p.bank * 2 * p.rows} places</small></div>` + icon('chevron-right'), 'option')).join('')}
  <label class="file">Open saved plan<input type="file" accept=".json" id="file"></label><p id="invalid" role="alert"></p>`,
    ),
  'adjust-plan': () => {
    state = previewOrigin
    preview = false
    mode = priorMode
    render()
    // Closing the dialog returns focus here.
    $('aside .primary').focus()
    propose({
      drift: plan.p.drift,
      margin: plan.p.margin,
      pairs: rowsOf(plan.p),
      release: plan.release,
    })
  },
  review: () => {
    close()
    previewOrigin = state
    state = { ...state }
    priorMode = mode
    if (hall) mode = 'compare'
    preview = true
    before = false
    render()
    $('aside').scrollTop = 0
  },
  cancel: () => {
    state = previewOrigin
    mode = priorMode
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
    if (mode === 'compare') mode = priorMode
    const next = applyPlan(state, plan)
    state = previewOrigin
    commit(next)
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
      `<p>Rowlight helps event crews plan views of a speaker and a sign language interpreter from four wheelchair spaces.</p><h2>1. Try a standing ovation</h2><p>Select a blue wheelchair pin. Compare seated and standing views. Choose Show blockers only to isolate the people in the way. Select a colored grid to see which parts of the target are hidden.</p><h2>2. Protect ticket holders</h2><p>In Seating plan, lock seats you cannot change. Each companion stays seated beside their guest.</p><h2>3. Review the changes</h2><p>Find a clear view tests stage marks, seat assignments and wheelchair rows. Confirm volunteers can stay seated or set new volunteers to zero. Export a crew sheet and check the venue in person.</p>${button('method', 'See modeling assumptions', 'border wide')}`,
    ),
  method: () =>
    open(
      'How the check works',
      `<p>The model tests every line from one eye point to the speaker’s face and the interpreter’s signing area. Select either target for a sampled obstruction map.</p><p>Each spectator uses an elliptical torso and an ellipsoid head. Orange seats cross at least one sightline. The planner tests both postures, keeping wheelchair spaces and companions seated.</p><p>Seat spacing is ${Math.round(current().p.spacing * 100)} cm. The first row starts ${current().p.front.toFixed(2)} m from the stage. The height buffer covers each non-wheelchair spectator from their entered height to that height plus the buffer. The 3D view shows the upper end with everyone centered in their seat. Guests can sway ${Math.round(current().p.sway * 100)} cm to either side. Stage drift widens each target to include horizontal movement in both directions. The speaker and interpreter stand 91 and 73 cm behind its edge. We test 1 cm steps and group positions with the same obstructions.</p><p>Moving wheelchair pairs changes only their row. The outer and aisle columns stay the same. <a href="https://www.access-board.gov/ada/chapter/ch02/" target="_blank" rel="noopener">US standards</a> (221.2.3) ask venues to offer wheelchair spaces at different distances, with an exception for some rooms of 300 seats or fewer. Confirm local rules and let guests choose.</p><p>Use this as a planning simulation. Check actual heights, fixed obstacles, routes, lighting and signing distance on site. The <a href="https://www.ungeneva.org/sites/default/files/2023-01/Sign-language-interpretation.pdf" target="_blank" rel="noopener">UN guide</a> suggests about 10 m maximum. A clear line alone cannot establish readability or legal compliance.</p>`,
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
window.addEventListener('beforeprint', () => printSheet(current(), room, escape, offset, preview))
document.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.action
  if (!a || a.startsWith('tab-')) return
  if (Object.hasOwn(actions, a)) actions[a]()
  else if (['hall', 'eye', 'plan', 'compare'].includes(a)) {
    mode = a
    if (mode === 'compare') before = false
    if (!preview) persist()
    render()
  } else if (a.startsWith('load')) {
    mode = hall ? 'hall' : 'plan'
    policy = { fixed: false, limit: Infinity }
    commit(fresh(examples[+a.at(-1)]))
  } else if (a.startsWith('seat:')) pick(a.split(':')[1])
  else if (a.startsWith('backup:')) backup(a.split(':')[1])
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
  if (!dialog.open && e.detail === 0 && a !== 'skip') {
    const next =
      a === 'review'
        ? mode === 'compare'
          ? 'adjust-plan'
          : 'before'
        : a === 'apply'
          ? 'export'
          : a === 'cancel'
            ? 'solve'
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
    policy = { fixed: false, limit: Infinity }
    commit(data)
  } catch {
    $('#invalid').textContent = 'Choose a valid Rowlight JSON file.'
  }
})
render()
if (error) toast('Could not read the saved plan. Showing an example.')
if (!hall) toast('WebGL unavailable. Use the seating plan and target maps.')
