import { inspect, layout } from './engine.js'
import { activateBackup, backupOptions, decline } from './planner.js'

// The selector and the printout use the same ordering, including ties.
export function recoveryDrill({
  state,
  initial,
  preview,
  open,
  close,
  draw,
  icon,
  fixIcons,
  offset,
  commit,
  toast,
}) {
  const room = layout(state.p)
  const anyOrder = backupOptions(state, room)
  let ordered,
    options = anyOrder
  const places = room.seats.length - state.held.length
  const max = Math.max(0, ...options.map((o) => o.reserve.length))
  const coverage = options[0]?.covered ?? []
  let id = initial ?? coverage[0] ?? state.stay[0]
  const names = (ids) => ids.join(', ') || 'None'
  const find = () => options.find((o) => o.covered.includes(id) && o.reserve.length <= limit)
  let limit = initial
    ? (options.find((o) => o.covered.includes(initial))?.reserve.length ?? max)
    : (options[0]?.reserve.length ?? max)
  open(
    'What if a volunteer stands?',
    `
 <div class="response-layout">
 <section class="response-left">
 <h2>Choose a seat to test</h2>
 <div class="test-ids">${state.stay.map((s) => `<button data-test-seat="${s}">${s}</button>`).join('')}</div>
 <div class="response-pictures"></div>
 <div class="failure-list"></div>
 </section>
 <section class="response-right">
 <div class="range-label"><label for="standbys">Standby limit</label><b id="limit"></b></div>
 <input type="range" id="standbys" min="0" max="${max}" value="${limit}" ${max ? '' : 'disabled'}>
 <div class="row subtle"><span>No new requests</span><span>Up to ${max} requests</span></div>
 <label class="keep-order"><input type="checkbox" id="same-order">Keep speaker and interpreter in order</label>
 <div class="backup-result" aria-live="polite"></div>
 </section></div>
 <div class="backup-footer"><p class="small"></p><button class="border" id="return-test">Back</button><button class="primary" id="accept-backup">Apply Plan B</button></div>`,
    'response',
  )
  const $ = (s) => document.querySelector('dialog ' + s)
  const ids = [...document.querySelectorAll('dialog [data-test-seat]')]
  const pictures = $('.response-pictures')
  const accept = $('#accept-backup')
  let views
  function paint() {
    if (draw && views) draw(views, pictures)
  }
  function display() {
    const failed = decline(state, id)
    const checks = inspect(state.p, room, true, failed.held, 0, failed.stay)
    const affected = checks.flatMap((r, bay) =>
      r.fields
        .filter((f) => f.counts.has(id))
        .map((f) => ({ bay, seat: r.seat.id, target: f.target.name })),
    )
    const bay = affected[0]?.bay ?? state.bay
    const option = find()
    const next = option && activateBackup(state, id, option)
    const affectedText = affected.map((f) => f.seat + ' · ' + f.target).join('   /   ')
    const make = (data) => ({
      data: { ...data, bay },
      room,
      report: inspect(data.p, room, true, data.held, 13, data.stay)[bay],
    })
    views = [make(failed), ...(next ? [make(next)] : [])]
    const primary = views[0].report
    const role = primary.fields.findIndex((f) => f.counts.has(id))
    const hit = primary.fields[role]?.contacts.find((c) => c.id === id)
    if (hit) for (const v of views) v.report.pose = { ...hit, role }
    $('#limit').textContent = limit
    $('#standbys').setAttribute('aria-valuetext', limit + ' standby volunteers')
    ids.forEach((el) => {
      const s = el.dataset.testSeat
      el.setAttribute('aria-pressed', String(id === s))
      el.classList.toggle('protected', !!option?.covered.includes(s))
    })
    pictures.classList.toggle('single', !option)
    pictures.innerHTML = views
      .map(
        ({ report }, i) => `<div class="compare-pane">
    <div class="row shotname"><span>${i ? 'Plan B' : id + ' stands'}</span><b>${report.seat.id}</b></div>
    ${
      draw
        ? `<div class="compare-photo"><canvas role="img" aria-label="Standing crowd from ${report.seat.id}"></canvas>${hit && !i ? '<i class="impact-point"></i>' : ''}
    ${report.fields.map((f) => `<i class="frame ${f.counts.size ? 'obstructed' : ''}"></i>`).join('')}</div>`
        : `<div class="fallback-maps">${report.fields.map((f) => `<div><div class="mask">${f.rays.map((r) => `<i class="${r.hits.length ? 'occluded' : ''}"></i>`).join('')}</div>${f.target.name}</div>`).join('')}</div>`
    }
    <div class="frame-result ${report.clear ? 'ok' : ''}">${icon(report.clear ? 'check-circle-2' : 'triangle-alert')}${
      report.clear
        ? 'Both targets clear'
        : report.fields
            .filter((f) => f.counts.size)
            .map((f) => f.target.name)
            .join(' + ') + ' blocked'
    }</div></div>`,
      )
      .join('')
    $('.failure-list').innerHTML = affected.length
      ? `<b>At risk if ${id} stands</b> &nbsp; ${affectedText}`
      : `${id} can already stand with the current marks.`
    if (hit) {
      const shift = (n) =>
        Math.abs(n) < 0.00001
          ? 'centered'
          : Math.abs(n * 100).toFixed(1) + ' cm ' + (n > 0 ? 'right' : 'left')
      $('.failure-list').innerHTML +=
        `<small>One blocked ray · ${id} at ${hit.height.toFixed(2)} m, ${shift(hit.shift)} · ${primary.fields[role].target.name} ${shift(hit.drift)}</small>`
    }
    const cheapest = options
      .filter((o) => o.covered.includes(id))
      .sort((a, b) => a.reserve.length - b.reserve.length)[0]
    const result = $('.backup-result')
    if (option && affected.length) {
      const released = state.stay.filter((s) => !next.stay.includes(s))
      result.innerHTML = `<div class="b-score">${icon('check-circle-2')}<div><b>All 4 spaces clear</b><small>${places} places kept · Both postures</small></div></div>
    <h2>Backup marks ${(option.p.speaker - option.p.signer) * (state.p.speaker - state.p.signer) < 0 ? '<span class="switch-sides">Swap order</span>' : ''}</h2>
    <div class="rescue-mark">${icon('mic-vocal')} Speaker <b>${offset(option.p.speaker)}</b></div>
    <div class="rescue-mark">${icon('hand')} Interpreter <b>${offset(option.p.signer)}</b></div>
    <p class="small">Measured from center, facing the stage.</p>
    <div class="roster"><span>Ask to sit</span><strong>${names(option.reserve)}</strong>
    <span>Still seated</span><strong>${names(next.stay.filter((s) => state.stay.includes(s)))}</strong>
    <span>Can stand</span><strong>${names(released)}</strong></div>
    <p class="coverage">${released.length > 1 ? 'Plan B covers ' + (released.length === 2 ? 'both' : 'all ' + released.length) + ' withdrawals at once.' : id + ' can stand with these marks.'}</p>`
      ids.forEach((el) => el.classList.toggle('protected', released.includes(el.dataset.testSeat)))
    } else {
      result.innerHTML = `<div class="b-score caution">${icon('triangle-alert')}<div><b>${!affected.length ? 'No change needed' : cheapest ? 'More standbys needed' : 'No substitute marks'}</b><small>${id} keeps the ticket</small></div></div>
    <p>${!affected.length ? 'This seat is no longer essential.' : cheapest ? 'At least ' + cheapest.reserve.length + ' new seated agreements are needed to cover ' + id + '.' : anyOrder.some((o) => o.covered.includes(id)) ? 'A backup requires the presenters to switch order. Uncheck the stage order setting to compare it.' : 'Even with other volunteers, changing stage marks alone cannot keep all four views clear with this seating layout.'}</p>
    ${affected.length && cheapest ? `<button class="border" id="need-more">Try ${cheapest.reserve.length} standbys</button>` : ''}
    ${affected.length && !cheapest ? '<p>Lock this ticket and compare wheelchair rows or empty seats before the event.</p>' : ''}`
      if ($('#need-more'))
        $('#need-more').onclick = () => {
          limit = cheapest.reserve.length
          $('#standbys').value = limit
          display()
          $('#standbys').focus()
        }
    }
    const usable = option && affected.length
    accept.hidden = preview || !affected.length || (!option && !!cheapest)
    accept.textContent = usable ? 'Apply Plan B' : 'Lock ' + id + ' and replan'
    $('#return-test').textContent = preview ? 'Back to preview' : 'Back'
    $('.backup-footer p').textContent = preview
      ? 'Rehearsal only. Apply the primary plan first to activate a backup.'
      : usable
        ? 'Confirm the new agreements and stage positions first. Applying locks ' +
          id +
          ' and keeps all tickets.'
        : !cheapest && affected.length
          ? 'Locking cancels the seated agreement at ' +
            id +
            '. The view will be blocked until replanned.'
          : 'This rehearsal does not change assignments.'
    accept.onclick = () => {
      if (preview) return
      if (usable) {
        commit({ ...next, bay })
        toast('Plan B applied. ' + id + ' can stand. All four spaces clear.')
      } else if (!cheapest && affected.length) commit({ ...failed, bay }, true)
    }
    fixIcons()
    paint()
  }
  ids.forEach(
    (el) =>
      (el.onclick = () => {
        id = el.dataset.testSeat
        display()
      }),
  )
  $('#same-order').onchange = (e) => {
    options = e.target.checked ? (ordered ??= backupOptions(state, room, true)) : anyOrder
    display()
  }
  $('#standbys').oninput = (e) => {
    limit = +e.target.value
    display()
  }
  $('#return-test').onclick = close
  display()
}
