import {marks,inspect} from './engine.js'
// For each placement every intersecting spectator must change state. The change
// is independent per chair. A seated intersection forces a hold. A standing-only
// intersection admits a volunteer. The union across bays prevents double counting.
export function solve(p,room,{held=[],locked=[],stay=[],fixed=false,grid=0,volunteers=true}={}){
  const plans=[], placements=marks(p,fixed)
  for(const q of placements){
    const sitting=new Set(inspect(q,room,false,held,grid).flatMap(r=>r.ids))
    const crowd=new Set([...sitting,...inspect(q,room,true,held,grid,stay).flatMap(r=>r.ids)])
    const add=[],wait=[],conflicts=[]
    for(const id of crowd){
      const s=room.byId[id]
      if(locked.includes(id)||s.bay||s.companion) conflicts.push(id)
      else if(sitting.has(id)||!volunteers) add.push(id)
      else wait.push(id)
    }
    const order=(a,b)=>a.localeCompare(b,'en',{numeric:true})
    plans.push({p:q,add:add.sort(order),wait:wait.sort(order),conflicts,
      move:Math.abs(q.speaker-p.speaker)+Math.abs(q.signer-p.signer)})
  }
  plans.sort((a,b)=>a.conflicts.length-b.conflicts.length||a.add.length-b.add.length||a.wait.length-b.wait.length||a.move-b.move)
  return plans
}
export function applyPlan(state,plan){
  return {...state,p:plan.p,held:[...state.held,...plan.add],stay:[...state.stay.filter(id=>!plan.add.includes(id)),...plan.wait]}
}
