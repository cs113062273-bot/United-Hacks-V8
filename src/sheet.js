import {inspect} from './engine'
export function printSheet(state,room,escape,offset){
  const {p,held,stay,locked}=state
  const [down,up]=[false,true].map(posture=>inspect(p,room,posture,held,0,stay))
  const sheet=document.createElement('article')
  sheet.id='sheet'
  const describe=f=>f.counts.size?[...f.counts.keys()].join(', '):'Clear'
  const list=ids=>ids.length?ids.join(', '):'None'
  sheet.innerHTML=`<h1>Rowlight / ${escape(p.name)}</h1>
    <p>${room.seats.length-held.length} places including 4 wheelchair spaces · ${p.rows} rows · ${p.pitch} m row spacing · ${p.aisle} m center aisle</p>
    <h2>Set the stage</h2><p>Facing the stage, measure from center. Platform height ${p.stage} m.</p>
    <p>Speaker <b>${offset(p.speaker)}</b>, 0.91 m back from lip. Interpreter <b>${offset(p.signer)}</b>, 0.73 m back.</p>
    <h2>Seat assignments</h2>
    <p>Ask for volunteers to stay seated at ${list(stay)}. Hold empty at ${list(held)}. Locked tickets include ${list(locked)}.</p>
    <div class="stage">Stage</div>
    <table class="map">${Array.from({length:p.rows},(_,i)=>`<tr>${room.seats.filter(s=>s.r===i).map((s,j)=>{
      const tag=s.bay?'W':s.companion?'C':held.includes(s.id)?'X':stay.includes(s.id)?'S':locked.includes(s.id)?'L':''
      return (j===p.bank?'<td></td>':'')+`<td class="${tag?'flag':''}">${s.id} ${tag}</td>`
    }).join('')}</tr>`).join('')}</table>
    <p>W wheelchair · C seated companion · S stay seated · X empty · L locked · Diagram is schematic</p>
    <h2>Check sightlines on site</h2><p>Each cell names seats that obstruct the target. Eye level ${p.eye} m. Crowd height ${p.seated} m seated and ${p.standing} m standing, plus ${p.margin} m.</p>
    <table><tr><th>Pair</th><th>To interpreter</th><th>Seated / face</th><th>Seated / signing</th><th>Standing / face</th><th>Standing / signing</th></tr>${down.map((c,i)=>`<tr><td>${c.seat.id} + ${c.seat.partner}</td><td>${Math.hypot(c.seat.x-p.signer,c.seat.z+.73).toFixed(1)} m</td>${[...c.fields,...up[i].fields].map(f=>`<td>${describe(f)}</td>`).join('')}</tr>`).join('')}</table>
    <p>Planning simulation. Verify the aisle, stage marks, lighting, signing distance, physical obstructions and volunteer agreements before opening. Recheck the plan if a volunteer cannot stay seated.</p>`
  document.querySelector('#sheet')?.remove()
  document.body.append(sheet)
  window.print()
}
