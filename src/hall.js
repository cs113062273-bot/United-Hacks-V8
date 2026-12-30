import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {height} from './engine.js'

const vec=(x,y,z)=>new T.Vector3(x,y,z)
function paint(w,h,fn){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h;fn(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}
function backdrop(title){
  return paint(1600,640,(c,w,h)=>{
    c.fillStyle='#192f76';c.fillRect(0,0,w,h)
    for(let i=0;i<33;i++){
      c.strokeStyle=i%4?'#617dcc':'#9bbafc'; c.lineWidth=2.3
      c.beginPath(); c.moveTo(-150,110+i*12)
      c.bezierCurveTo(310,110+i*12,195,640+i*4,850,690+i*6)
      c.stroke()
      c.beginPath();c.moveTo(1000+i*16,-60)
      c.bezierCurveTo(1470+i*7,145,1170+i*6,575,1700,540+i*12)
      c.stroke()
    }
    c.fillStyle='#f8ce77';c.save();c.translate(800,125)
    for(let i=0;i<16;i++){c.rotate(Math.PI/8);c.fillRect(-3,15,6,34)}c.restore()
    c.fillStyle='#fffaf1';c.textAlign='center';c.font='bold 142px Georgia'
    c.fillText(title,800,330,1290)
    c.fillStyle='#f8ce77';c.fillRect(667,393,266,4)
  })
}
const shadow=()=>paint(128,128,c=>{
  let g=c.createRadialGradient(64,64,3,64,64,63)
  g.addColorStop(0,'#271f17a6');g.addColorStop(.45,'#2617094a');g.addColorStop(1,'#43372b00')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})
const wood=()=>paint(1024,512,(c,w,h)=>{
  c.fillStyle='#e2ba8f';c.fillRect(0,0,w,h)
  for(let i=0;i<2600;i++){
    c.fillStyle=i%3?'#ffedd321':'#99644513'
    c.fillRect((i*937)%w,(i*135.43)%h,(i*153)%310,.6)
  }
  for(let i=0;i<16;i++){c.fillStyle='#83582f50';c.fillRect(0,i*32,w,1);c.fillRect(i*375%w,i*32,1,32)}
})
export class Hall{
  constructor(canvas,thumb,onPick){
    this.el=canvas;this.thumb=thumb
    this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate=false
    this.cam=new T.OrthographicCamera(-8,8,8,-8,.1,130)
    this.eye=new T.PerspectiveCamera(42,1,.03,100)
    this.controls=new OrbitControls(this.cam,canvas)
    Object.assign(this.controls,{enablePan:false,minZoom:.55,maxZoom:3.8,minPolarAngle:.1,maxPolarAngle:1.45,rotateSpeed:.65})
    this.controls.addEventListener('change',()=>this.queue())
    this.markers=document.querySelector('#markers')
    this.textures=[shadow(),wood()]
    this.ray=new T.Raycaster()
    let down
    canvas.onpointerdown=e=>down=[e.clientX,e.clientY]
    const pick=e=>{
      if(this.mode!=='hall')return
      const b=canvas.getBoundingClientRect()
      this.ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},this.cam)
      const obj=this.ray.intersectObjects(this.pickables,false)[0]
      if(obj)return this.seatIds[obj.instanceId]
    }
    canvas.onpointerup=e=>{
      if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5){let id=pick(e);if(id)onPick(id)}
      down=null
    }
    canvas.onpointermove=e=>{
      if(down)return
      const id=pick(e)
      canvas.style.cursor=id?'pointer':this.mode==='hall'?'grab':'default'
      canvas.title=id?'Seat '+id:''
    }
    new ResizeObserver(()=>this.queue(true)).observe(canvas.parentElement)
  }
  queue(refresh=false){
    this.refresh ||= refresh
    if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw()})
  }
  home(){
    const {end}=this.room
    this.controls.target.set(0,1.89,(end-1.65)/2)
    this.cam.position.copy(this.controls.target).add(vec(8,14,21))
    this.cam.zoom=1;this.controls.update();this.queue()
  }
  zoom(scale){
    this.cam.zoom=T.MathUtils.clamp(this.cam.zoom*scale,.55,3.8);this.queue()
  }
  update(state,room,report,mode){
    if(this.scene){
      this.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
      this.scene.clear();this.light.shadow.dispose();this.screen.dispose()
    }
    const reframe=!this.room||this.room.width!==room.width||this.room.end!==room.end
    this.room=room; this.mode=mode;this.controls.enabled=mode==='hall'
    const {p,up,held,stay,locked}=state
    const scene=this.scene=new T.Scene(), {width:W,end, seats}=room
    const eyeOnly=this.eyeOnly=new T.Group(), hallOnly=this.hallOnly=new T.Group()
    scene.add(eyeOnly,hallOnly,new T.HemisphereLight(0xfffcf9,0xede4de,1.88))
    const sun=this.light=new T.DirectionalLight(0xfff7e9,2.32)
    sun.position.set(-6,15,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
    const size=Math.max(12,end+2)
    Object.assign(sun.shadow.camera,{left:-size,right:size,bottom:-size,top:size,far:55})
    sun.shadow.bias=-.00028;sun.shadow.normalBias=.012;sun.shadow.radius=4
    scene.add(sun)
    const batches=new Map()
    function item(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,group=scene){
      const key=shape+'-'+group.id
      if(!batches.has(key))batches.set(key,{shape,group,items:[]})
      const mat=new T.Matrix4().compose(vec(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),vec(w,h,d))
      batches.get(key).items.push([mat,new T.Color(color)])
    }
    const box=(...a)=>item('box',...a), soft=(...a)=>item('soft',...a),oval=(...a)=>item('oval',...a),cyl=(...a)=>item('cyl',...a)
    const blob=(x,y,z,w,d)=>item('shade',0xffffff,x,y+.009,z,w,1,d)
    const deck=p.stage
    const maple=0xd5a372,metal=0x263348
    box(0xdddcd8,0,-.155,(end-1.62)/2,W,.29,end+4.18)
    box(0xf7f5ee,0,-.018,(end-1.62)/2,W+.025,.054,end+4.2)
    box(0xe6e4df,0,.01,(end+1)/2,p.aisle,.014,end+1.48)
    box(0x9e7351,0,deck/2,-1.4,W-.28,deck,2.8)
    for(let x=-W/2+.23;x<W/2-.14;x+=.115)box(maple,x,deck/2,0,.099,deck-.09,.04)
    item('wood',0xffffff,0,deck-.023,-1.38,W-.14,.064,2.89)
    box(0x584d48,0,deck+1.76,-2.73,W-.22,3.55,.2)
    for(let i=0;i<Math.floor((W-.36)/.159);i++){
      box([0xc99970,0xd2a67f,0xd6aa80][i%3],-W/2+.24+i*.159,deck+1.76,-2.54,.138,3.52,.216)
    }
    box(0xe7ba8b,0,deck+3.56,-2.63,W-.2,.075,.48)
    const sw=Math.min(W-2.66,7.3)
    box(0x222632,0,deck+1.92,-2.32,sw+.09,sw*.4+.09,.14)
    this.screen=backdrop(p.name==='Graduation hall'?'Class of 2027':p.name)
    const panel=new T.Mesh(new T.PlaneGeometry(sw,sw*.4),new T.MeshBasicMaterial({map:this.screen}))
    panel.position.set(0,deck+1.92,-2.243);scene.add(panel)
    for(const side of [-1,1]){
      const x=side*(W/2-.77)
      for(let i=0;i<4;i++)box(0xe3b78a,x,deck*(4-i)/10,.16+i*.27,1.14,deck*(4-i)/5,.29)
      box(0x242c3b,x,deck+2.22,-2.15,.39,.86,.36)
      for(let i=0;i<2;i++)oval(0x151c2d,x,deck+2.04+i*.38,-1.96,.147,.147,.02)
      const px=side*(W/2-1.48)
      blob(px,deck+.01,-1.18,1.25,1.12)
      cyl(0xf1ece0,px,deck+.23,-1.18,.245,.45,.245)
      for(let j=0;j<21;j++){
        const a=j*2.4, r=.05+.037*(j%7)
        oval([0x376552,0x53784a,0x657d48,0x274e3d][j%4],px+Math.sin(a)*r,deck+.99-r,-1.18+Math.cos(a)*r,.085,.42,.04,0,a,-r*3.6)
      }
    }
    const limb=(x,y,z,b,c,d,r,color)=>{
      const a=vec(x,y,z),v=vec(b,c,d).sub(a),m=v.clone().multiplyScalar(.5).add(a)
      const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),v.clone().normalize()))
      cyl(color,m.x,m.y,m.z,r,v.length(),r,rot.x,rot.y,rot.z)
    }
    for(const [i,f] of report.fields.entries()){
      const {x,z}=f.target
      const coat=i?0x202d45:0x395fba,skin=i?0xc98862:0xe0a47a
      blob(x,deck+.01,z,1,.73)
      for(const side of [-1,1]){
        const dx=side*.115
        soft(metal,x+dx,deck+.48,z,.154,.88,.19)
        soft(0x222335,x+dx,deck+.065,z+.045,.156,.103,.305)
        const a=x+side*.219, b=deck+(i?1.12:.974)
        limb(a,deck+1.369,z,a+side*.06,b,z+.075,.063,coat)
        limb(a+side*.06,b,z+.075,x+side*.112,deck+(i?1.36+side*.065:1.18),z+.23,.055,coat)
        oval(skin,x+side*.112,deck+(i?1.36+side*.065:1.18),z+.23,.06,.083,.05)
        oval(0x251d1a,x+side*.041,deck+1.593,z+.115,.009,.012,.007)
        oval(skin,x+side*.118,deck+1.57,z,.016,.028,.017)
      }
      soft(coat,x,deck+1.14,z,.427,.598,.25)
      cyl(skin,x,deck+1.46,z,.075,.17,.07)
      oval(skin,x,deck+1.596,z,.118,.146,.122)
      oval(0x372725,x,deck+1.683,z-.022,.126,.087,.125)
      if(!i){
        box(0xf4f5fa,x,deck+1.33,z+.13,.083,.19,.014)
        box(0x192850,x,deck+1.345,z+.143,.037,.139,.013)
      }
      if(i)oval(0x372725,x,deck+1.669,z-.133,.09,.092,.082)
      if(!i){
        box(0x916242,x,deck+.565,z+.34,.47,1.1,.238)
        box(0xdcb18a,x,deck+1.13,z+.34,.66,.08,.45,.14)
        box(0x203670,x,deck+.82,z+.47,.345,.532,.023)
        cyl(metal,x+.19,deck+1.254,z+.37,.012,.22,.012)
        oval(metal,x+.19,deck+1.38,z+.37,.035,.052,.035)
      }
    }
    const origin=report.o
    this.seatIds=seats.map(s=>s.id)
    for(const s of seats){
      const {x,z,id,bay}=s
      const chosen=id===report.seat.id,block=report.ids.includes(id)
      const empty=held.includes(id),volunteer=stay.includes(id)
      const fabric=block?0xf4732b:empty?0xdadada:volunteer?0x26aa91:locked.includes(id)?0x68508d:s.companion?0x7792c9:0x4e6385
      blob(x,.015,z,.97,1.06)
      item('hit',0xffffff,x,.505,z,bay?.95:.58,1,.67)
      if(!bay){
        for(const a of [-.25,.25]){
          box(metal,x+a,.284,z,.04,.51,.36)
          soft(0x263348,x+a,.598,z,.07,.064,.438)
          box(metal,x+a,.043,z,.077,.06,.43)
        }
        soft(fabric,x,.46,z-.04,.465,.121,.47)
        soft(fabric,x,.75,z+.2,.487,.535,.12,.118)
        soft(fabric,x,.75,z+.146,.433,.466,.12,.118)
      }else{
        const blue=chosen?0x1853fb:0x547dcc
        box(chosen?0x628bff:0xbacded,x,.027,z,.92,.031,1.16)
        soft(blue,x,.709,z+.17,.453,.47,.084)
        soft(blue,x,.51,z-.085,.47,.095,.446)
        for(const dir of [-1,1]){
          const xx=x+.279*dir
          item('wheel',metal,xx,.339,z+.079,.291,.291,.291,0,Math.PI/2)
          item('wheel',0xb8c3c9,xx+.02*dir,.339,z+.079,.251,.251,.251,0,Math.PI/2)
          for(let j=0;j<6;j++)box(0x6b7887,xx,.339,z+.079,.018,.016,.55,Math.PI*j/6)
          cyl(metal,xx,.139,z-.321,.082,.059,.082,0,0,Math.PI/2)
          box(metal,xx,.309,z-.291,.035,.35,.036,-.26)
          box(metal,xx,.671,z,.035,.052,.412)
        }
      }
      if(!empty&&!chosen){
        const H=height(p,s,up&&!volunteer)
        const group=block?scene:eyeOnly
        const col=block?0xff9246:s.bay?0x466ecb:volunteer?0x359982:0xb8c2d0
        const h=H-.235-.48
        item('body',col,x,.48+h/2,z,.218,h,.129,0,0,0,group)
        cyl(col,x,H-.24,z,.09,.074,.087,0,0,0,group)
        oval(block?0xffac66:0xc9cfd9,x,H-.135,z,.105,.135,.105,0,0,0,group)
      }
    }
    this.pickables=[]
    for(const {shape,items,group} of batches.values()){
      const geo=shape==='soft'?new RoundedBoxGeometry(1,1,1,2,.14):shape==='oval'?new T.SphereGeometry(1,18,14):
        shape==='cyl'?new T.CylinderGeometry(1,1,1,32):shape==='body'?new T.LatheGeometry(
          [[0,-.5],[.95,-.5],[.91,-.12],[1,.37],[.99,.412],[.95,.444],[.84,.47],[.52,.49],[.38,.5],[0,.5]].map(a=>new T.Vector2(...a)),36
        ):shape==='wheel'?new T.TorusGeometry(1,.065,8,32):
        shape==='shade'?new T.PlaneGeometry(1,1).rotateX(-Math.PI/2):new T.BoxGeometry()
      const mat=shape==='shade'?new T.MeshBasicMaterial({transparent:true,map:this.textures[0],depthWrite:false}):
        new T.MeshStandardMaterial({roughness:.78,map:shape==='wood'?this.textures[1]:null})
      const mesh=new T.InstancedMesh(geo,mat,items.length)
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
      mesh.receiveShadow=mesh.castShadow=shape!=='shade'
      if(group===eyeOnly)mesh.castShadow=false
      if(shape==='hit'){mesh.visible=false;this.pickables.push(mesh)}
      group.add(mesh)
    }
    for(const f of report.fields){
      // Aim the guide at a blocked sample if the center ray happens to pass.
      const sample=f.rays.filter(r=>r.hits.length).sort((a,b)=>Math.hypot(a.t.x-f.target.x,a.t.y-f.target.y)-Math.hypot(b.t.x-f.target.x,b.t.y-f.target.y))[0]
      const point=sample?.t??f.target
      const a=vec(origin.x,origin.y,origin.z),b=vec(point.x,point.y,point.z)
      const color=f.counts.size?0xff6700:0x00936d
      const line=new T.Mesh(new T.TubeGeometry(new T.LineCurve3(a,b),1,.024,8,false),new T.MeshBasicMaterial({color,depthTest:false,transparent:true}))
      line.renderOrder=4;hallOnly.add(line)
      const tip=new T.Mesh(new T.SphereGeometry(.074),new T.MeshBasicMaterial({color}))
      tip.position.copy(b);hallOnly.add(tip)
    }
    this.report=report
    if(reframe)this.home()
    this.renderer.shadowMap.needsUpdate=true; this.queue(true)
  }
  draw(){
    const {el,thumb,renderer:r,scene,cam,eye,report}=this
    const w=el.clientWidth,h=el.clientHeight
    if(!w||!h||!scene)return
    const ratio=Math.min(devicePixelRatio,1.7)
    const rw=Math.round(w*ratio),rh=Math.round(h*ratio)
    const seatView=(width,height)=>{
      const {o,fields}=report
      const [a,b]=fields.map(f=>f.target)
      eye.position.set(o.x,o.y,o.z);eye.aspect=width/height
      eye.lookAt((a.x+b.x)/2,(a.y+b.y)/2,-.8)
      eye.fov=Math.max(27,2*Math.atan((Math.abs(a.x-b.x)/2+1.25)/((o.z+.8)*eye.aspect))*180/Math.PI)
      eye.updateProjectionMatrix()
      this.hallOnly.visible=false;this.eyeOnly.visible=true
      r.setSize(width,height,false);r.setClearColor(0xf0f1f4,1);r.render(scene,eye)
    }
    if(this.refresh){
      seatView(840,420)
      thumb.width=840;thumb.height=420
      thumb.getContext('2d').drawImage(el,0,0)
      this.refresh=false
    }
    if(this.mode==='eye'){
      seatView(rw,rh)
      const annotations=document.querySelector('#targets')
      annotations.replaceChildren()
      for(const [i,{target:t,counts}] of report.fields.entries()){
        const a=vec(t.x-t.w/2,t.y+t.h/2,t.z).project(eye)
        const b=vec(t.x+t.w/2,t.y-t.h/2,t.z).project(eye)
        const el=document.createElement('button')
        el.dataset.action='target'+i
        el.className='outline '+(counts.size?'obstructed':'')
        el.style.cssText='left:'+(1+a.x)*50+'%;top:'+(1-a.y)*50+'%;width:'+(b.x-a.x)*50+'%;height:'+(a.y-b.y)*50+'%'
        const label=document.createElement('span')
        label.textContent=t.name
        el.append(label);annotations.append(el)
      }
      return
    }
    const e=this.room.end
    const k=Math.max((this.room.width*.94+(e+4.2)*.36)*h/w*1.095,
      ((e+4.2)*.526+this.room.width*.19+3.64)*h/(h-144))*.5
    Object.assign(cam,{top:k,bottom:-k,left:-k*w/h,right:k*w/h})
    cam.updateProjectionMatrix()
    this.eyeOnly.visible=false;this.hallOnly.visible=true
    r.setSize(rw,rh,false);r.setClearColor(0xffffff,0);r.render(scene,cam)
    for(const b of this.markers.children){
      const s=this.room.byId[b.dataset.bay]
      const q=vec(s.x,1.15,s.z).project(cam)
      b.style.left=(q.x+1)*50+'%';b.style.top=(1-q.y)*50+'%'
    }
  }
}
