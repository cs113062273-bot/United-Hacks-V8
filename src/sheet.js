import { inspect, firstObstruction, exposure, layout } from './engine'
const share = (f) => (f.blocked < 7 ? 'under 1%' : Math.round((100 * f.blocked) / 625) + '%')
const view = (f) =>
  `${[...f.counts.keys()].join(', ')} may hide ${share(f)} of the ${f.target.name === 'Speaker' ? 'speaker’s face' : 'signing area'} from ${f.seat}`
export function printSheet(state, room, escape, offset, draft) {
  const { p, held, stay, locked } = state
  const [down, up] = [false, true].map((posture) => inspect(p, room, posture, held, 0, stay))
  const blocked = down.filter((r, i) => !r.clear || !up[i].clear).map((r) => r.seat.id)
  const risk = blocked.length ? null : firstObstruction(state, room)
  const first = risk && exposure(state, room, risk.cm)[0]
  const later = risk && risk.cm < 8 && exposure(state, room, 8)[0]
  const moves = state.home
    ? layout({ ...p, pairs: state.home })
        .bays.map((b, i) => [b, room.bays[i]])
        .filter(([a, b]) => a.id !== b.id)
    : []
  const sheet = document.createElement('article')
  sheet.id = 'sheet'
  const describe = (f) => (f.counts.size ? [...f.counts.keys()].join(', ') : 'Clear')
  const unrestricted = inspect(p, room, true, held, 0, [])
  const watch = unrestricted.map((r) => r.ids.filter((id) => stay.includes(id)).join(', ') || '—')
  const tasks = [
    moves.length &&
      'Move ' +
        moves.map(([a, b]) => `${a.id} + ${a.partner} to ${b.id} + ${b.partner}`).join(', ') +
        ' with the guests’ agreement. Ticket holders in the new places take the old ones.',
    stay.length && 'Confirm seated volunteers at ' + stay.join(', ') + '. If one declines, keep that seat empty.',
    held.length && 'Keep ' + held.join(', ') + ' empty.',
    locked.length && 'Keep tickets at ' + locked.join(', ') + '.',
  ].filter(Boolean)
  sheet.innerHTML = `<h1>Rowlight / ${escape(p.name)}</h1>
    ${draft ? '<p><b>DRAFT PREVIEW. This plan has not been applied.</b></p>' : ''}
    ${blocked.length ? `<p><b>Unresolved sightlines at ${blocked.join(', ')}. Review before assigning tickets.</b></p>` : ''}
    <p>${room.seats.length - held.length} places including 4 wheelchair spaces · ${p.rows} rows · ${p.pitch} m row spacing · ${p.aisle} m center aisle · ${p.spacing} m seat spacing · Row A ${p.front} m from lip</p>
    <h2>Set the stage</h2><p>Facing the stage, measure from center. Platform height ${p.stage} m. Lateral allowance ±${Math.round(p.drift * 100)} cm per mark.</p>
    <p>Speaker <b>${offset(p.speaker)}</b>, 0.91 m back from lip. Interpreter <b>${offset(p.signer)}</b>, 0.73 m back.</p>
    <h2>Seat assignments</h2>
    <p>${tasks.join(' ') || 'No special seat assignments.'}</p>
    <div class="stage">Stage</div>
    <table class="map">${Array.from(
      { length: p.rows },
      (_, i) =>
        `<tr>${room.seats
          .filter((s) => s.r === i)
          .map((s, j) => {
            const tag = s.bay
              ? 'W'
              : s.companion
                ? 'C'
                : held.includes(s.id)
                  ? 'X'
                  : stay.includes(s.id)
                    ? 'S'
                    : locked.includes(s.id)
                      ? 'L'
                      : ''
            return (
              (j === p.bank ? '<td></td>' : '') + `<td class="${tag ? 'flag' : ''}">${s.id} ${tag}</td>`
            )
          })
          .join('')}</tr>`,
    ).join('')}</table>
    <p>W wheelchair · C seated companion · S stay seated · X empty · L locked · Diagram is schematic</p>
    <h2>Check sightlines on site</h2><p>Each cell names seats that obstruct the target. Crowd height ${p.seated} m seated and ${p.standing} m standing, up to ${Math.round(p.margin * 100)} cm taller and ${Math.round(p.sway * 100)} cm to either side.</p>
    <table><tr><th>Pair</th><th>Eye level</th><th>To interpreter</th><th>Seated / face</th><th>Seated / signing</th><th>Standing / face</th><th>Standing / signing</th></tr>${down.map((c, i) => `<tr><td>${c.seat.id} + ${c.seat.partner}</td><td>${c.o.y.toFixed(2)} m</td><td>${Math.hypot(c.seat.x - p.signer, c.seat.z + 0.73).toFixed(1)} m</td>${[...c.fields, ...up[i].fields].map((f) => `<td>${describe(f)}</td>`).join('')}</tr>`).join('')}</table>
    ${
      stay.length
        ? `<h2>Rehearse a standing ovation</h2>
    <p>Check each space with the audience standing. These volunteers need to remain seated for that view.</p>
    <table><tr>${down.map((r) => `<th>From ${r.seat.id}</th>`).join('')}</tr><tr>${watch.map((ids) => `<td>${ids}</td>`).join('')}</tr></table>`
        : ''
    }
    ${
      risk
        ? `<p><b>If guests are taller than planned.</b> From +${risk.cm} cm, ${view(first)}.${later ? ` By +8 cm, ${view(later)}.` : ''}</p>`
        : ''
    }
    <p>Planning simulation. Verify the aisle, stage marks, lighting, signing distance, physical obstructions and volunteer agreements before opening.</p>`
  document.querySelector('#sheet')?.remove()
  document.body.append(sheet)
}
