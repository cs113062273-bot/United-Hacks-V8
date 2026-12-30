import './style.css'
import {createIcons,ChevronDown,SlidersHorizontal,Download,CircleHelp,Box,Eye,Grid2x2,Minus,Plus,RotateCcw,
  Accessibility,ChevronRight,Check,ArrowRight,Armchair,PersonStanding,Scan,Maximize2,Undo2,Redo2,X,Copy,Printer,
  Users,TriangleAlert,Lock,CheckCircle2,Focus,ArrowLeft,Info,FileDown,Hand,MicVocal,ChevronLeft,Move3d} from 'lucide'
import {Hall} from './hall'
import {layout,examples,limits,inspect} from './engine'
import {solve,applyPlan} from './planner'
import {printSheet} from './sheet'
const icons={ChevronDown,SlidersHorizontal,Download,CircleHelp,Box,Eye,Grid2x2,Minus,Plus,RotateCcw,
  Accessibility,ChevronRight,Check,ArrowRight,Armchair,PersonStanding,Scan,Maximize2,Undo2,Redo2,X,Copy,Printer,
  Users,TriangleAlert,Lock,CheckCircle2,Focus,ArrowLeft,Info,FileDown,Hand,MicVocal,ChevronLeft,Move3d}
const $=s=>document.querySelector(s), icon=name=>`<i data-lucide="${name}"></i>`
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(act,label,cls='',attrs='')=>`<button data-action="${act}" class="${cls}" ${attrs}>${label}</button>`
const tool=(act,i,label,off=false)=>button(act,icon(i),'icon',`aria-label="${label}" title="${label}" ${off?'disabled':''}`)
const fixIcons=()=>createIcons({icons,attrs:{'stroke-width':1.85,'aria-hidden':true}})
const dialog=$('dialog'), workspace=$('#workspace')
const fresh=p=>({p,bay:2,up:true,held:[],stay:[],locked:[]})
let state=fresh(examples[0]),mode='hall',room,report,all,plan,preview=false,before=false,policy={fixed:false,volunteers:true}
const historyBack=[],future=[]
function restore(data){
  const {p}=data
  if(!p||!p.name?.trim()||p.name.length>30||!Number.isInteger(data.bay)||data.bay<0||data.bay>3||typeof data.up!=='boolean')throw Error()
  for(const [key,[a,b,step]] of Object.entries(limits))
    if(!Number.isFinite(p[key])||p[key]<a||p[key]>b||step===1&&!Number.isInteger(p[key]))throw Error()
  if(Math.abs(p.speaker-p.signer)<1.1)throw Error()
  const r=layout(p),seen=new Set()
  for(const group of ['stay','held','locked']){
    if(!Array.isArray(data[group]))throw Error()
    for(const id of data[group]){
      const s=r.byId[id]
      if(!s||s.bay||s.companion||seen.has(id))throw Error()
      seen.add(id)
    }
  }
  return data
}
let error=false
try{
  const encoded=location.hash.substring(1)||localStorage.getItem('rowlight-1')
  if(encoded)state=restore(JSON.parse(decodeURIComponent(encoded)))
}catch{error=true}
let hall
const thumb=document.createElement('canvas')
try{hall=new Hall($('#scene'),thumb,pick)}catch{mode='plan'}
const current=()=>preview&&!before?applyPlan(state,plan):state
const offset=x=>x===0?'Center':Math.abs(x).toFixed(2)+' m '+(x>0?'right':'left')
const pos=(x)=>x>0?'+'+x.toFixed(2):x.toFixed(2)
let timer
function toast(msg){
  clearTimeout(timer);$('#notice').textContent=msg
  timer=setTimeout(()=>$('#notice').textContent='',3500)
}
function persist(){
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  try{localStorage.setItem('rowlight-1',encodeURIComponent(JSON.stringify(state)))}catch{}
}
function commit(next){
  historyBack.push(state);future.length=0;state=next
  close();preview=false;persist();render()
}
function segmented(items,active,cls=''){
  return `<div class="segment ${cls}">${items.map(([id,i,label])=>button(id,(i?icon(i):'')+label,id===active?'selected':'',`aria-pressed="${id===active}"`)).join('')}</div>`
}
function audience(up){
  return segmented([['seated','armchair','Seated'],['standing','person-standing','Standing']],up?'standing':'seated','crowd')
}
function readouts(p){
  return report.fields.map((f,i)=>{
    const blocked=f.counts.size>0
    return button('target'+i,`<span class="targeticon">${icon(i?'hand':'mic-vocal')}</span><span>${f.target.name}<small>${i?'Signing area':'Face'}</small></span>
    <span class="result ${blocked?'warn':''}">${icon(blocked?'triangle-alert':'check-circle-2')}${blocked?'Blocked':'Clear'}</span>${icon('chevron-right')}`,'target')
  }).join('')
}
function bayTabs(){
  return `<div class="baytabs">${all.map((c,i)=>button('bay'+i,icon('accessibility')+c.seat.id, state.bay===i?'active':'',`aria-pressed="${state.bay===i}" aria-label="Space ${c.seat.id}, ${c.clear?'clear':'blocked'}"`)).join('')}</div>`
}
function render(){
  const data=current(),{p,bay,up,stay,held,locked}=data
  room=layout(p);all=inspect(p,room,up,held,13,stay);report=all[bay]
  const {seat,ids}=report
  const both=inspect(p,room,!up,held,0,stay)
  const good=all.filter((c,i)=>c.clear&&both[i].clear).length
  const distance=Math.hypot(p.signer-seat.x,seat.z+.73)
  $('#venue').innerHTML=escape(p.name)+icon('chevron-down')
  $('#history').innerHTML=tool('undo','undo-2','Undo',!historyBack.length||preview)+tool('redo','redo-2','Redo',!future.length||preview)
  for(const action of ['venues','edit','export'])$('[data-action="'+action+'"]').disabled=preview
  workspace.className=mode
  $('#view').innerHTML=segmented(hall?[['hall','box','3D view'],['eye','eye','Seat view'],['plan','grid-2x2','Seating plan']]:[['plan','grid-2x2','Seating plan']],mode)
  $('#tools').innerHTML=mode==='hall'?tool('out','minus','Zoom out')+tool('in','plus','Zoom in')+tool('reset','scan','Fit venue'):''
  $('#markers').innerHTML=room.bays.map((s,i)=>`<button class="pin ${bay===i?'active':''}" data-bay="${s.id}" data-action="bay${i}" aria-label="Select wheelchair space ${s.id}">${icon('accessibility')} ${s.id}</button>`).join('')
  $('#legend').innerHTML=mode==='eye'?`<b>${seat.id}</b> · Eye level ${p.eye.toFixed(2)} m · ${up?'Standing':'Seated'} audience`:
    `<span><i class="dot bay"></i>Wheelchair space</span><span><i class="dot block"></i>Obstruction</span>${stay.length?'<span><i class="dot stay"></i>Stay seated</span>':''}${held.length?'<span><i class="dot held"></i>Hold empty</span>':''}${locked.length?'<span><i class="dot locked"></i>Locked</span>':''}`
  if(mode==='plan')floor(data)
  $('aside').innerHTML=`<div class="inspect">
    ${preview?button('cancel',icon('arrow-left')+'Sightline check','back'):''}
    <div class="heading"><h1>${preview?'Review changes':'Sightline check'}</h1>${tool('method','info','How visibility is calculated')}</div>
    ${preview?segmented([['before','','Before'],['after','','Proposed']],before?'before':'after','compare'):''}
    <div class="row"><h2>Wheelchair space</h2><span class="subtle">${icon('users')} Paired with ${seat.partner}</span></div>
    ${bayTabs()}
    ${hall?button('toggle-eye',`<span class="caption">${icon('eye')} View from ${seat.id}</span><span class="expand">${icon('maximize-2')}</span>`,'thumb','aria-label="Toggle full seat view"'):''}
    <div class="row eyeheight"><span>Eye level ${p.eye.toFixed(2)} m</span><span class="${distance>10?'far':''}">Interpreter ${distance.toFixed(1)} m away</span></div>
    <h2>Audience posture</h2>${audience(up)}
    <div class="results">${readouts(p)}</div>
    ${preview?changes():ids.length?`<div class="note">${icon('focus')}<div>${ids.length} obstructing seat${ids.length===1?'':'s'}<div class="chips">${ids.map(id=>button('seat:'+id,id)).join('')}</div></div></div>`:
       `<p class="success">${icon('check-circle-2')} Both targets are clear from ${seat.id}.</p>`}
  </div><div class="actions">
    <div class="row"><strong>${good} of 4 spaces clear</strong><span class="subtle">Both postures</span></div>
    ${preview?button('apply',icon('check')+'Apply changes','primary wide'):
      good===4?button('export',icon('download')+'Export plan','primary wide'):button('solve','Find a clear view '+icon('arrow-right'),'primary wide')}
  </div>`
  if(hall){
    $('.thumb').prepend(thumb)
    hall.update(data,room,report,mode)
  }
  fixIcons()
}
function floor(data){
  const {p,held,stay,locked}=data
  $('#floor').innerHTML=`<div class="planwrap"><div class="stage">Stage</div>
    <div class="grid" style="--n:${p.bank};--gap:${p.aisle*25}px;--dy:${p.pitch*6}px">${room.seats.map((s,i)=>{
      let kind=s.bay?'bay':s.companion?'companion':held.includes(s.id)?'held':stay.includes(s.id)?'stay':locked.includes(s.id)?'locked':''
      if(report.ids.includes(s.id))kind+=' block'
      if(s.id===report.seat.id)kind+=' active'
      return (i%(p.bank*2)===p.bank?'<span></span>':'')+button('seat:'+s.id,(s.bay?icon('accessibility'):s.companion?icon('users'):locked.includes(s.id)?icon('lock'):'')+s.id,kind,`title="${s.id} ${kind}"`)
    }).join('')}</div>
    <p>${p.rows*p.bank*2-held.length} places · ${preview?'Previewing the proposed seating':'Select a seat to change its assignment.'}</p></div>`
}
function changes(){
  const {p,add,wait}=plan
  return `<div class="summary"><h2>Floor crew instructions</h2>
    <p>Speaker <b>${offset(p.speaker)}</b> · Interpreter <b>${offset(p.signer)}</b> of center</p>
    ${wait.length?`<p>Stay seated by agreement <b>${wait.join(', ')}</b></p>`:''}
    <p>Hold empty <b>${add.join(', ')||'None'}</b></p></div>`
}
function open(title,body,cls=''){
  dialog.className=cls
  dialog.innerHTML=`<div class="heading"><h1>${title}</h1>${tool('close','x','Close')}</div>${body}`
  fixIcons();dialog.showModal()
}
function close(){dialog.close()}
function pick(id){
  const s=room.byId[id]
  if(s.bay){state.bay=room.bays.indexOf(s);persist();render();return}
  if(s.companion||preview){
    toast(s.companion?'Companion seat for '+room.bays.find(b=>b.partner===id).id+' · Kept seated':'Apply or cancel the plan to edit assignments.')
    return
  }
  open('Seat '+id,`<p>Set an assignment before running the planner.</p>${[['auto','Standard','Follows the audience posture'],['locked','Lock seat','Keep this ticket and allow standing'],['stay','Stay seated','A volunteer agrees to stay seated'],['held','Hold empty','Keep this seat out of circulation']].map(([k,l,desc])=>{
    const active=k==='auto'?!['locked','stay','held'].some(a=>state[a].includes(id)):state[k].includes(id)
    return button('assign:'+id+':'+k,`<div>${l}<small>${desc}</small></div>${active?icon('check'):''}`,'option')
  }).join('')}`)
}
function propose(){
  const plans=solve(state.p,room,{...state,...policy}),best=plans[0]
  const options=plans.filter(a=>!a.conflicts.length)
  const noMove=options.find(a=>a.move===0)
  const distance=Math.max(...room.bays.map(b=>Math.hypot(best.p.signer-b.x,b.z+.73)))
  open('Plan for all four spaces',`<p>Keep each wheelchair space and its companion together. Clear both targets for seated and standing audiences.</p>
    <label class="toggle"><input type="checkbox" id="flex" ${!policy.fixed?'checked':''}>Allow new stage marks</label>
    <label class="toggle"><input type="checkbox" id="vol" ${policy.volunteers?'checked':''}>Allow volunteers to stay seated</label>
    <div class="proposal">
    ${options.length?`<h2>${best.add.length?'Hold '+best.add.length+' seats empty':'Keep all '+(room.seats.length-state.held.length)+' available places'}</h2>
    <p>${best.wait.length?best.wait.length+' new seated volunteers needed.':'No new seated volunteers needed.'}
    ${best.move?' Reposition '+[best.p.speaker!==state.p.speaker?'the speaker':'',best.p.signer!==state.p.signer?'the interpreter':''].filter(Boolean).join(' and ')+'.':' Stage marks stay in place.'}</p>
    <div class="row">Speaker <b>${offset(best.p.speaker)}</b></div>
    <div class="row">Interpreter <b>${offset(best.p.signer)}</b></div>
    ${noMove&&best.move?`<p>Keeping current marks takes ${noMove.add.length} empty seats and ${noMove.wait.length} seated volunteers.</p>`:''}
    ${distance>10?`<p class="far">The farthest space is ${distance.toFixed(1)} m from the interpreter. Check signing distance on site.</p>`:''}`:
    `<h2>Protected seats block every option</h2><p>Closest plan still conflicts with ${best.conflicts.join(', ')}. Review locks or edit the stage position.</p>`}
    </div><p class="small">${options.length} of ${plans.length} stage layouts feasible. Ranked by fewest empty seats, then fewest volunteers, then least movement.</p>
    ${options.length?button('review','Preview changes'+icon('arrow-right'),'primary wide'):button('showplan','Review seats','border wide')}`)
  plan=best
  $('#vol').onchange=()=>{policy.volunteers=!policy.volunteers;propose()}
  $('#flex').onchange=()=>{policy.fixed=!policy.fixed;propose()}
}
function edit(){
  open('Edit venue',`<form><label class="name">Venue name<input maxlength="30" required name="name" value="${escape(state.p.name)}"></label>
    <p>Flat floor with two seating blocks. Measurements in meters. Stage offsets face the stage, with negative values to the left.</p>
    <div class="fields">${Object.entries(limits).map(([key,[min,max,step,label]])=>`<label>${label}<input required type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${state.p[key]}"></label>`).join('')}</div>
    <p class="small">Changing row or seat counts resets assignments. Wheelchair pairs sit at the outer ends of row B and at the center aisle of the penultimate row.</p>
    <p id="invalid" role="alert"></p><button class="primary wide">Update venue</button></form>`,'editor')
  $('form').onsubmit=e=>{
    e.preventDefault()
    const values=new FormData(e.target),p={name:values.get('name').trim()}
    for(const k in limits)p[k]=Number(values.get(k))
    if(!p.name||Math.abs(p.speaker-p.signer)<1.1){$('#invalid').textContent='Name the venue and leave 1.10 m between the stage marks.';return}
    commit(p.rows!==state.p.rows||p.bank!==state.p.bank?fresh(p):{...state,p})
  }
}
function details(i){
  const f=report.fields[i]
  open(f.target.name+' from '+report.seat.id,`<p>${f.counts.size?'Blocked by '+[...f.counts.keys()].join(', '):'Full target clear'} in the current posture.</p>
    <div class="matrix">${f.rays.map(r=>`<span class="${r.hits.length?'blocked':''}" title="${r.hits.join(', ')||'Clear'}"></span>`).join('')}</div>
    <p>${f.rays.length-f.blocked} of ${f.rays.length} sampled points visible. Orange points show where the view is interrupted.</p>
    <p class="small">The planner checks the entire ${(f.target.w*100).toFixed(0)} × ${(f.target.h*100).toFixed(0)} cm rectangle, including the gaps between samples.</p>${button('showplan','Locate seats','border wide')}`)
}
const actions={
  close,edit,solve:propose,reset:()=>hall.home(),in:()=>hall.zoom(1.18),out:()=>hall.zoom(.85),
  'toggle-eye':()=>{mode=mode==='eye'?'hall':'eye';render()},
  target0:()=>details(0),target1:()=>details(1),
  showplan:()=>{close();mode='plan';render()},
  venues:()=>open('Choose a venue',`<p>Load an example or restore a plan from this computer.</p>${examples.map((p,i)=>button('load'+i,`<div>${p.name}<small>${p.rows} rows · ${p.bank*2*p.rows} places</small></div>`+icon('chevron-right'),'option')).join('')}
  <label class="file">Open saved plan<input type="file" accept=".json" id="file"></label><p id="invalid" role="alert"></p>`),
  review:()=>{close();preview=true;before=false;mode='plan';render();$('aside').scrollTop=0},
  cancel:()=>{preview=false;render()},
  before:()=>{before=true;render()},after:()=>{before=false;render()},
  apply:()=>{commit(applyPlan(state,plan));toast('Plan applied. Verify marks and volunteer agreements on site.')},
  undo:()=>{future.push(state);state=historyBack.pop();persist();render()},
  redo:()=>{historyBack.push(state);state=future.pop();persist();render()},
  guide:()=>open('Check an audience sightline',`<p>Rowlight helps event crews plan views of a speaker and a sign language interpreter from four wheelchair spaces.</p><h2>1. Try a standing ovation</h2><p>Select a blue wheelchair pin. Compare seated and standing views. The overview shows only the spectators blocking that space. Seat view includes the full crowd.</p><h2>2. Protect ticket holders</h2><p>In Seating plan, lock seats you cannot change. Each companion stays seated beside their guest.</p><h2>3. Review the changes</h2><p>Find a clear view tests stage marks and seat assignments. Confirm volunteers can stay seated or turn that option off. Export a crew sheet and check the venue in person.</p>${button('method','See modeling assumptions','border wide')}`),
  method:()=>open('How the check works',`<p>The model tests every line from one eye point to the speaker’s face and the interpreter’s signing area. Select either target for a sampled obstruction map.</p><p>Each spectator uses an elliptical torso and an ellipsoid head. Orange seats cross at least one sightline. The planner tests both postures, keeping wheelchair spaces and companions seated.</p><p>Seat spacing is 63 cm. The first row starts 2.20 m from the stage. The speaker and interpreter stand 91 and 73 cm behind its edge. Alternate marks use 30 cm steps.</p><p>Use this as a planning simulation. Check actual heights, fixed obstacles, routes, lighting and signing distance on site. The <a href="https://www.ungeneva.org/sites/default/files/2023-01/Sign-language-interpretation.pdf" target="_blank" rel="noopener">UN guide</a> suggests about 10 m maximum. A clear line alone cannot establish readability or legal compliance.</p>`),
  export:()=>open('Export plan',`<p>${escape(state.p.name)} · ${room.seats.length-state.held.length} places including 4 wheelchair spaces</p>
    ${button('print',icon('printer')+'Print crew sheet / Save PDF','option')}
    ${button('save',icon('file-down')+'Download editable plan','option')}
    ${button('copy',icon('copy')+'Copy view link','option')}
    <p class="small">The link includes venue settings and seat assignments. It opens wherever this site is available.</p><div id="copyresult" role="status"></div>`),
  print:()=>{close();printSheet(state,room,escape,offset)},
  save:()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}))
    link.download='rowlight-plan.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);close()
  },
  copy:async()=>{
    const link=location.href.split('#')[0]+'#'+encodeURIComponent(JSON.stringify(state))
    try{await navigator.clipboard.writeText(link);close();toast('View link copied')}
    catch{$('#copyresult').innerHTML='<input readonly aria-label="View link">';$('#copyresult input').value=link;$('#copyresult input').select()}
  }
}
document.addEventListener('click',e=>{
  const a=e.target.closest('button')?.dataset.action
  if(!a)return
  if(Object.hasOwn(actions,a))actions[a]()
  else if(['hall','eye','plan'].includes(a)){mode=a;render()}
  else if(a.startsWith('load')){mode=hall?'hall':'plan';commit(fresh(examples[+a.at(-1)]))}
  else if(a.startsWith('seat:'))pick(a.split(':')[1])
  else if(a.startsWith('assign:')){
    const [,id,k]=a.split(':'),next={...state}
    for(const field of ['held','locked','stay'])next[field]=field===k?[...state[field].filter(v=>v!==id),id]:state[field].filter(v=>v!==id)
    commit(next)
  }else{
    if(a.startsWith('bay'))state.bay=+a.at(-1)
    if(a==='seated'||a==='standing')state.up=a==='standing'
    persist();render()
  }
  if(!dialog.open&&e.detail===0)document.querySelector('button[data-action="'+a+'"]')?.focus()
})
document.addEventListener('change',async e=>{
  if(e.target.id!=='file'||!e.target.files.length)return
  try{const data=restore(JSON.parse(await e.target.files[0].text()));commit(data)}
  catch{$('#invalid').textContent='Choose a valid Rowlight JSON file.'}
})
render()
if(error)toast('Could not read the saved plan. Showing an example.')
if(!hall)toast('WebGL unavailable. Use the seating plan and target maps.')
