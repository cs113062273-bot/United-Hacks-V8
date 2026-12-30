import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { height } from './engine.js'

const vec = (x, y, z) => new T.Vector3(x, y, z)
function paint(w, h, fn) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  fn(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
function backdrop(title) {
  return paint(1600, 640, (c, w, h) => {
    const ink = c.createLinearGradient(0, 0, 1450, 620)
    ink.addColorStop(0, '#0d2259')
    ink.addColorStop(0.52, '#294aa4')
    ink.addColorStop(1, '#102556')
    c.fillStyle = ink
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 33; i++) {
      c.strokeStyle = i % 4 ? '#617dcc' : '#9bbafc'
      c.lineWidth = 2.3
      c.beginPath()
      c.moveTo(-150, 110 + i * 12)
      c.bezierCurveTo(310, 110 + i * 12, 195, 640 + i * 4, 850, 690 + i * 6)
      c.stroke()
      c.beginPath()
      c.moveTo(1000 + i * 16, -60)
      c.bezierCurveTo(1470 + i * 7, 145, 1170 + i * 6, 575, 1700, 540 + i * 12)
      c.stroke()
    }
    c.fillStyle = '#f8ce77'
    c.save()
    c.translate(800, 93)
    if (title === 'Class of 2027') {
      c.beginPath()
      c.moveTo(-92, 0)
      c.lineTo(0, -35)
      c.lineTo(92, 0)
      c.lineTo(0, 35)
      c.fill()
      c.beginPath()
      c.moveTo(-56, 20)
      c.lineTo(0, 42)
      c.lineTo(56, 20)
      c.lineTo(56, 48)
      c.quadraticCurveTo(0, 80, -56, 48)
      c.fill()
      c.fillRect(76, 0, 5, 52)
      c.fillRect(73, 47, 11, 18)
    } else
      for (let i = 0; i < 16; i++) {
        c.rotate(Math.PI / 8)
        c.fillRect(-3, 15, 6, 34)
      }
    c.restore()
    c.fillStyle = '#fffaf1'
    c.textAlign = 'center'
    c.font = 'bold 121px Georgia'
    c.fillText(title, 800, 287, 1160)
    c.fillStyle = '#f8ce77'
    c.fillRect(667, 344, 266, 4)
  })
}
const shadow = () =>
  paint(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 3, 64, 64, 63)
    g.addColorStop(0, '#271f17a6')
    g.addColorStop(0.45, '#2617094a')
    g.addColorStop(1, '#43372b00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
const wood = () =>
  paint(1024, 512, (c, w, h) => {
    c.fillStyle = '#e2ba8f'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 3 ? '#ffedd321' : '#99644513'
      c.fillRect((i * 937) % w, (i * 135.43) % h, (i * 153) % 310, 0.6)
    }
    for (let i = 0; i < 16; i++) {
      c.fillStyle = '#83582f50'
      c.fillRect(0, i * 32, w, 1)
      c.fillRect((i * 375) % w, i * 32, 1, 32)
    }
  })
export class Hall {
  constructor(canvas, thumb, onPick) {
    this.el = canvas
    this.thumb = thumb
    this.full = true
    this.spot = document.querySelector('#spot')
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.cam = new T.OrthographicCamera(-8, 8, 8, -8, 0.1, 130)
    this.eye = new T.PerspectiveCamera(42, 1, 0.1, 60)
    this.controls = new OrbitControls(this.cam, canvas)
    Object.assign(this.controls, {
      enablePan: false,
      minZoom: 0.55,
      maxZoom: 3.8,
      minPolarAngle: 0.1,
      maxPolarAngle: 1.45,
      rotateSpeed: 0.65,
    })
    this.controls.addEventListener('change', () => {
      this.spot.hidden = true
      this.queue()
    })
    this.markers = document.querySelector('#markers')
    this.textures = [shadow(), wood()]
    this.ray = new T.Raycaster()
    let down
    canvas.onpointerdown = (e) => (down = [e.clientX, e.clientY])
    const pick = (e) => {
      if (this.mode !== 'hall') return
      const b = canvas.getBoundingClientRect()
      this.ray.setFromCamera(
        { x: (2 * (e.clientX - b.left)) / b.width - 1, y: 1 - (2 * (e.clientY - b.top)) / b.height },
        this.cam,
      )
      const obj = this.ray.intersectObjects(this.pickables, false)[0]
      if (obj) return this.seatIds[obj.instanceId]
    }
    canvas.onpointerup = (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) {
        let id = pick(e)
        if (id) onPick(id)
      }
      down = null
    }
    canvas.onpointermove = (e) => {
      if (down) return
      const id = pick(e)
      canvas.style.cursor = id ? 'pointer' : this.mode === 'hall' ? 'grab' : 'default'
      this.locate(id)
    }
    canvas.onpointerleave = () => {
      down = null
      this.locate()
    }
    new ResizeObserver(() => this.queue(true)).observe(canvas.parentElement)
  }
  locate(id) {
    if (this.mode !== 'hall') return
    const seat = this.room.byId[id]
    if (!seat) {
      this.spot.hidden = true
      return
    }
    const v = vec(seat.x, this.tops[id] ?? 0.95, seat.z).project(this.cam)
    const blocked = this.report.ids.includes(id)
    const targets = this.report.fields.filter((f) => f.counts.has(id)).map((f) => f.target.name)
    this.spot.textContent = id + (blocked ? ' · ' + targets.join(' + ') : '')
    this.spot.style.left = (v.x + 1) * 50 + '%'
    this.spot.style.top = (1 - v.y) * 50 + '%'
    this.spot.classList.toggle('left', v.x > 0)
    this.spot.classList.toggle('obstacle', blocked)
    this.spot.hidden = false
  }
  queue(refresh = false) {
    this.refresh ||= refresh
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        this.draw()
      })
  }
  home() {
    const { end } = this.room
    this.controls.target.set(0, 1.89, (end - 1.65) / 2)
    this.cam.position.copy(this.controls.target).add(vec(8, 14, 21))
    this.cam.zoom = 1
    this.controls.update()
    this.queue()
  }
  zoom(scale) {
    this.cam.zoom = T.MathUtils.clamp(this.cam.zoom * scale, 0.55, 3.8)
    this.queue()
  }
  update(state, room, report, mode) {
    this.spot.hidden = true
    this.tops = {}
    if (this.scene) {
      this.scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
        if (o.isInstancedMesh) o.dispose()
      })
      this.scene.clear()
      this.light.shadow.dispose()
      this.screen.dispose()
    }
    const reframe = !this.room || this.room.width !== room.width || this.room.end !== room.end
    const moving =
      this.mode === mode &&
      this.up !== state.up &&
      !reframe &&
      (mode === 'hall' || mode === 'eye') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    this.up = state.up
    this.motion = moving ? { parts: [], start: 0 } : null
    this.room = room
    this.mode = mode
    this.controls.enabled = mode === 'hall'
    const { p, up, held, stay, locked } = state
    const scene = (this.scene = new T.Scene()),
      { width: W, end, seats } = room
    const eyeOnly = (this.eyeOnly = new T.Group()),
      hallOnly = (this.hallOnly = new T.Group())
    const shell = (this.shell = new T.Group())
    scene.add(shell, eyeOnly, hallOnly, new T.HemisphereLight(0xe0edff, 0xffd6ca, 1.47))
    const sun = (this.light = new T.DirectionalLight(0xfff2dd, 2.06))
    sun.position.set(-6, 15, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const size = Math.max(12, end + 2)
    Object.assign(sun.shadow.camera, { left: -size, right: size, bottom: -size, top: size, far: 55 })
    sun.shadow.bias = -0.00028
    sun.shadow.normalBias = 0.012
    sun.shadow.radius = 4
    sun.shadow.camera.updateProjectionMatrix()
    const rim = new T.DirectionalLight(0xb4d6ff, 0.87)
    rim.position.set(4, 5, -7)
    scene.add(sun, rim)
    for (const { target } of report.fields) {
      const spot = new T.SpotLight(0xffedd4, 21, 7, 0.42, 0.88)
      spot.position.set(target.x * 0.78, p.stage + 4.1, 1.1)
      spot.target.position.set(target.x, p.stage + 0.8, target.z)
      scene.add(spot, spot.target)
    }
    const batches = new Map()
    let pose
    function item(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, group = scene) {
      const key = shape + '-' + group.id
      if (!batches.has(key)) batches.set(key, { shape, group, items: [] })
      const mat = new T.Matrix4().compose(
        vec(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
        vec(w, h, d),
      )
      batches.get(key).items.push([mat, new T.Color(color), pose])
    }
    const box = (...a) => item('box', ...a),
      soft = (...a) => item('soft', ...a),
      oval = (...a) => item('oval', ...a),
      cyl = (...a) => item('cyl', ...a)
    const blob = (x, y, z, w, d) => item('shade', 0xffffff, x, y + 0.009, z, w, 1, d)
    const deck = p.stage
    // The cutaway hides the roof and walls in the overhead view.
    const roof = deck + 4.82
    box(0x232f4a, 0, roof / 2, -2.98, W + 0.8, roof, 0.18, 0, 0, 0, shell)
    for (const dir of [-1, 1]) {
      box(0x334261, dir * (W / 2 + 0.24), roof / 2, end / 2, W * 0.012, roof, end + 6, 0, 0, 0, shell)
      for (let z = -2.4; z < end; z += 0.25)
        box(0x605047, dir * (W / 2 + 0.116), roof / 2, z, 0.09, roof, 0.136, 0, 0, 0, shell)
    }
    for (let z = -2.86; z < end + 1; z += 0.34)
      box(0x38435b, 0, roof, z, W + 0.55, 0.12, 0.31, 0, 0, 0, shell)
    for (let x = -Math.floor(W / 3) * 1.5; x < W / 2; x += 1.5) {
      box(0x354261, x, deck + 4.12, -2.82, 1.466, 1.02, 0.14, 0, 0, 0, shell)
      cyl(0x151d34, x, deck + 4.39, -2.04, 0.167, 0.34, 0.167, 0.46, 0, 0, shell)
      cyl(0xead097, x, deck + 4.24, -2.115, 0.145, 0.023, 0.145, 0.46, 0, 0, shell)
    }
    box(0x182134, 0, deck + 4.62, -2.04, W + 0.3, 0.093, 0.09, 0, 0, 0, shell)
    const maple = 0xd5a372,
      metal = 0x263348
    box(0xdddcd8, 0, -0.155, (end - 1.62) / 2, W, 0.29, end + 4.18)
    box(0xf7f5ee, 0, -0.018, (end - 1.62) / 2, W + 0.025, 0.054, end + 4.2)
    const runner = p.aisle - 0.12
    box(0x344c86, 0, 0.012, (end + 1.22) / 2, runner, 0.018, end + 1.18)
    for (const side of [-1, 1]) {
      box(0xd8b16a, side * (runner / 2 - 0.073), 0.022, (end + 1.22) / 2, 0.023, 0.004, end + 1.18)
      box(0x243869, side * (runner / 2 - 0.035), 0.022, (end + 1.22) / 2, 0.028, 0.004, end + 1.18)
    }
    box(0x9e7351, 0, deck / 2, -1.4, W - 0.28, deck, 2.8)
    for (let x = -W / 2 + 0.23; x < W / 2 - 0.14; x += 0.115)
      box(maple, x, deck / 2, 0, 0.099, deck - 0.09, 0.04)
    item('wood', 0xffffff, 0, deck - 0.023, -1.38, W - 0.14, 0.064, 2.89)
    box(0x584d48, 0, deck + 1.76, -2.73, W - 0.22, 3.55, 0.2)
    for (let i = 0; i < Math.floor((W - 0.36) / 0.159); i++) {
      box(
        [0xc99970, 0xd2a67f, 0xd6aa80][i % 3],
        -W / 2 + 0.24 + i * 0.159,
        deck + 1.76,
        -2.54,
        0.138,
        3.52,
        0.216,
      )
    }
    box(0xb47e51, 0, deck + 3.56, -2.63, W - 0.2, 0.075, 0.48)
    box(0x674733, 0, deck + 3.48, -2.41, W - 0.23, 0.1, 0.08)
    box(0xffdf96, 0, deck + 3.47, -2.36, W - 0.26, 0.035, 0.04)
    box(0x956244, 0, deck - 0.035, 0.055, W - 0.14, 0.094, 0.073)
    box(0xffdf96, 0, deck - 0.06, 0.095, W - 0.14, 0.023, 0.031)
    const sw = Math.min(W - 2.66, 7.3)
    box(0x222632, 0, deck + 1.92, -2.32, sw + 0.09, sw * 0.4 + 0.09, 0.14)
    this.screen = backdrop(p.name === 'Graduation hall' ? 'Class of 2027' : p.name)
    const panel = new T.Mesh(
      new T.PlaneGeometry(sw, sw * 0.4),
      new T.MeshBasicMaterial({ map: this.screen }),
    )
    panel.position.set(0, deck + 1.92, -2.22)
    scene.add(panel)
    for (const side of [-1, 1]) {
      if (W - sw > 3.9) {
        const flagX = side * (sw / 2 + (W - sw) * 0.215)
        const flagWidth = Math.min(0.77, (W - sw) * 0.155)
        box(0x182f6a, flagX, deck + 2.5, -2.34, flagWidth, 1.82, 0.045)
        cyl(0xeac679, flagX, deck + 3.4, -2.31, 0.036, flagWidth + 0.2, 0.036, 0, 0, Math.PI / 2)
        for (const dx of [-1, 1]) {
          box(0xf4cd72, flagX + dx * (flagWidth / 2 - 0.05), deck + 2.5, -2.31, 0.022, 1.78, 0.02)
          box(0xffcf68, flagX, deck + 2.75, -2.3, 0.23, 0.23, 0.02, 0, 0, dx * 0.39)
        }
        for (let j = 0; j < 2; j++)
          box(0xe4b554, flagX, deck + 1.67 + j * 0.105, -2.3, flagWidth, 0.045, 0.02)
      }
      const x = side * (W / 2 - 0.77)
      for (let i = 0; i < 4; i++)
        box(0xe3b78a, x, (deck * (4 - i)) / 10, 0.16 + i * 0.27, 1.14, (deck * (4 - i)) / 5, 0.29)
      box(0x242c3b, x, deck + 2.22, -2.15, 0.39, 0.86, 0.36)
      for (let i = 0; i < 2; i++) oval(0x151c2d, x, deck + 2.04 + i * 0.38, -1.96, 0.147, 0.147, 0.02)
      const px = side * (W / 2 - 1.48)
      blob(px, deck + 0.01, -1.18, 1.25, 1.12)
      cyl(0xf1ece0, px, deck + 0.23, -1.18, 0.245, 0.45, 0.245)
      for (let j = 0; j < 21; j++) {
        const a = j * 2.4,
          r = 0.05 + 0.037 * (j % 7)
        oval(
          [0x376552, 0x53784a, 0x657d48, 0x274e3d][j % 4],
          px + Math.sin(a) * r,
          deck + 0.99 - r,
          -1.18 + Math.cos(a) * r,
          0.085,
          0.42,
          0.04,
          0,
          a,
          -r * 3.6,
        )
      }
    }
    const limb = (x, y, z, b, c, d, r, color) => {
      const a = vec(x, y, z),
        v = vec(b, c, d).sub(a),
        m = v.clone().multiplyScalar(0.5).add(a)
      const rot = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), v.clone().normalize()),
      )
      cyl(color, m.x, m.y, m.z, r, v.length(), r, rot.x, rot.y, rot.z)
    }
    for (const [i, f] of report.fields.entries()) {
      const { z } = f.target
      const x = f.target.x + (report.pose?.role === i ? report.pose.drift : 0)
      const coat = i ? 0x202d45 : 0x395fba,
        skin = i ? 0xc98862 : 0xe0a47a
      blob(x, deck + 0.01, z, 1, 0.73)
      for (const side of [-1, 1]) {
        const dx = side * 0.115
        soft(metal, x + dx, deck + 0.48, z, 0.154, 0.88, 0.19)
        soft(0x222335, x + dx, deck + 0.065, z + 0.045, 0.156, 0.103, 0.305)
        const a = x + side * 0.219,
          b = deck + (i ? 1.12 : 0.974)
        limb(a, deck + 1.369, z, a + side * 0.06, b, z + 0.075, 0.063, coat)
        limb(
          a + side * 0.06,
          b,
          z + 0.075,
          x + side * 0.112,
          deck + (i ? 1.36 + side * 0.065 : 1.18),
          z + 0.23,
          0.055,
          coat,
        )
        oval(
          skin,
          x + side * 0.112,
          deck + (i ? 1.36 + side * 0.065 : 1.18),
          z + 0.23,
          0.06,
          0.083,
          0.05,
        )
        oval(0x251d1a, x + side * 0.041, deck + 1.593, z + 0.115, 0.009, 0.012, 0.007)
        oval(skin, x + side * 0.118, deck + 1.57, z, 0.016, 0.028, 0.017)
      }
      soft(coat, x, deck + 1.14, z, 0.427, 0.598, 0.25)
      cyl(skin, x, deck + 1.46, z, 0.075, 0.17, 0.07)
      oval(skin, x, deck + 1.596, z, 0.118, 0.146, 0.122)
      oval(0x372725, x, deck + 1.683, z - 0.022, 0.126, 0.087, 0.125)
      if (!i) {
        box(0xf4f5fa, x, deck + 1.33, z + 0.13, 0.083, 0.19, 0.014)
        box(0x192850, x, deck + 1.345, z + 0.143, 0.037, 0.139, 0.013)
      }
      if (i) oval(0x372725, x, deck + 1.669, z - 0.133, 0.09, 0.092, 0.082)
      if (!i) {
        box(0x916242, x, deck + 0.565, z + 0.34, 0.47, 1.1, 0.238)
        box(0xdcb18a, x, deck + 1.13, z + 0.34, 0.66, 0.08, 0.45, 0.14)
        box(0x203670, x, deck + 0.82, z + 0.47, 0.345, 0.532, 0.023)
        cyl(metal, x + 0.19, deck + 1.254, z + 0.37, 0.012, 0.22, 0.012)
        oval(metal, x + 0.19, deck + 1.38, z + 0.37, 0.035, 0.052, 0.035)
      }
    }
    const origin = report.o
    this.seatIds = seats.map((s) => s.id)
    for (const s of seats) {
      const { x, z, id, bay } = s
      const chosen = id === report.seat.id,
        block = report.ids.includes(id)
      const empty = held.includes(id),
        volunteer = stay.includes(id)
      const fabric = block
        ? 0xf4732b
        : empty
          ? 0xdadada
          : volunteer
            ? 0x26aa91
            : locked.includes(id)
              ? 0x68508d
              : s.companion
                ? 0x7792c9
                : 0x4e6385
      blob(x, 0.015, z, 0.97, 1.06)
      const witness = report.pose?.id === id ? report.pose : null
      const H = witness?.height ?? height(p, s, up && !volunteer)
      const top = (this.tops[id] = !empty && !chosen && (block || this.full) ? H : 1)
      item('hit', 0xffffff, x, top / 2, z, bay ? 0.95 : 0.54, top, 0.48)
      if (!bay) {
        for (const a of [-0.25, 0.25]) {
          box(metal, x + a, 0.284, z, 0.04, 0.51, 0.36)
          soft(0x263348, x + a, 0.598, z, 0.07, 0.064, 0.438)
          box(metal, x + a, 0.043, z, 0.077, 0.06, 0.43)
        }
        soft(fabric, x, 0.46, z - 0.04, 0.465, 0.121, 0.47)
        soft(fabric, x, 0.75, z + 0.2, 0.487, 0.535, 0.12, 0.118)
        soft(fabric, x, 0.75, z + 0.146, 0.433, 0.466, 0.12, 0.118)
      } else {
        const blue = chosen ? 0x1853fb : 0x547dcc
        box(chosen ? 0x628bff : 0xbacded, x, 0.027, z, 0.92, 0.031, 1.16)
        soft(blue, x, 0.709, z + 0.17, 0.453, 0.47, 0.084)
        soft(blue, x, 0.51, z - 0.085, 0.47, 0.095, 0.446)
        for (const dir of [-1, 1]) {
          const xx = x + 0.279 * dir
          item('wheel', metal, xx, 0.339, z + 0.079, 0.291, 0.291, 0.291, 0, Math.PI / 2)
          item('wheel', 0xb8c3c9, xx + 0.02 * dir, 0.339, z + 0.079, 0.251, 0.251, 0.251, 0, Math.PI / 2)
          for (let j = 0; j < 6; j++)
            box(0x6b7887, xx, 0.339, z + 0.079, 0.018, 0.016, 0.55, (Math.PI * j) / 6)
          cyl(metal, xx, 0.139, z - 0.321, 0.082, 0.059, 0.082, 0, 0, Math.PI / 2)
          box(metal, xx, 0.309, z - 0.291, 0.035, 0.35, 0.036, -0.26)
          box(metal, xx, 0.671, z, 0.035, 0.052, 0.412)
        }
      }
      if (!empty && !chosen) {
        const x = witness?.x ?? s.x
        const group = block ? scene : eyeOnly
        const hue = (s.r * 11 + Number(id.slice(1))) % 4
        const col = block
          ? 0xff8a37
          : bay
            ? 0x5985ef
            : volunteer
              ? 0x29a889
              : [0xadbdd6, 0x859abd, 0xc6cfe2, 0x98acc2][hue]
        const upright = up && !volunteer && !bay && !s.companion
        const bottom = upright ? Math.max(0.54, H - 0.895) : 0.48
        const oldH = height(p, s, !up && !volunteer)
        const oldBottom = up ? 0.48 : Math.max(0.54, oldH - 0.895)
        const easePart = (part) => {
          pose =
            moving && !bay && !s.companion && !volunteer
              ? { part, dy: oldH - H, db: oldBottom - bottom, lag: s.r * 8 + hue * 17 }
              : null
        }
        if (!bay)
          for (const dir of [-1, 1]) {
            const xx = x + dir * 0.092
            const trouser = block ? 0xb25a31 : 0x485875
            easePart('leg')
            soft(trouser, xx, bottom / 2 + 0.03, z - 0.06, 0.16, bottom, 0.155, 0, 0, 0, group)
            pose = null
            soft(0x293242, xx, 0.07, z - 0.112, 0.154, 0.11, 0.25, 0, 0, 0, group)
          }
        const h = H - 0.235 - bottom
        easePart('shirt')
        item('body', col, x, bottom + h / 2, z, 0.182, h, 0.129, 0, 0, 0, group)
        for (const dir of [-1, 1]) {
          const sleeve = new T.Color(col).multiplyScalar(0.84)
          item(
            'body',
            sleeve,
            x + dir * 0.166,
            bottom + h / 2,
            z - 0.005,
            0.052,
            h,
            0.073,
            0,
            0,
            0,
            group,
          )
        }
        easePart('head')
        cyl(col, x, H - 0.24, z, 0.072, 0.074, 0.07, 0, 0, 0, group)
        oval(block ? 0xffaf68 : 0xd6dbe4, x, H - 0.135, z, 0.105, 0.135, 0.105, 0, 0, 0, group)
        oval(
          block ? 0xc36127 : volunteer ? 0x267766 : [0x626e89, 0x556685, 0x818da2, 0x657592][hue],
          x,
          H - 0.105,
          z + 0.009,
          0.104,
          0.104,
          0.096,
          0,
          0,
          0,
          group,
        )
        pose = null
      }
    }
    this.pickables = []
    for (const { shape, items, group } of batches.values()) {
      const geo =
        shape === 'soft'
          ? new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
          : shape === 'oval'
            ? new T.SphereGeometry(1, 36, 26)
            : shape === 'cyl'
              ? new T.CylinderGeometry(1, 1, 1, 32)
              : shape === 'body'
                ? new T.LatheGeometry(
                    [
                      [0, -0.5],
                      [0.95, -0.5],
                      [0.91, -0.12],
                      [1, 0.37],
                      [0.99, 0.412],
                      [0.95, 0.444],
                      [0.84, 0.47],
                      [0.52, 0.49],
                      [0.38, 0.5],
                      [0, 0.5],
                    ].map((a) => new T.Vector2(...a)),
                    36,
                  )
                : shape === 'wheel'
                  ? new T.TorusGeometry(1, 0.065, 8, 32)
                  : shape === 'shade'
                    ? new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
                    : new T.BoxGeometry()
      const mat =
        shape === 'shade'
          ? new T.MeshBasicMaterial({ transparent: true, map: this.textures[0], depthWrite: false })
          : new T.MeshStandardMaterial({
              roughness: 0.78,
              map: shape === 'wood' ? this.textures[1] : null,
            })
      const mesh = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([m, c, part], i) => {
        if (part) this.motion.parts.push({ mesh, m, i, ...part })
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.receiveShadow = mesh.castShadow = shape !== 'shade'
      if (group === shell) mesh.castShadow = false
      if (group === eyeOnly) mesh.castShadow = !!this.full
      if (shape === 'hit') {
        mesh.visible = false
        this.pickables.push(mesh)
      }
      group.add(mesh)
    }
    for (const f of report.fields) {
      // Aim the guide at a blocked sample if the center ray happens to pass.
      const sample = f.rays
        .filter((r) => r.hits.length)
        .sort(
          (a, b) =>
            Math.hypot(a.t.x - f.target.x, a.t.y - f.target.y) -
            Math.hypot(b.t.x - f.target.x, b.t.y - f.target.y),
        )[0]
      const point = sample?.t ?? f.contacts?.[0]?.target ?? f.target
      const a = vec(origin.x, origin.y, origin.z),
        b = vec(point.x, point.y, point.z)
      const color = f.counts.size ? 0xff6700 : 0x00936d
      const line = new T.Mesh(
        new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.024, 8, false),
        new T.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
      )
      line.renderOrder = 4
      hallOnly.add(line)
      const tip = new T.Mesh(new T.SphereGeometry(0.074), new T.MeshBasicMaterial({ color }))
      tip.position.copy(b)
      hallOnly.add(tip)
    }
    this.report = report
    if (reframe) this.home()
    this.renderer.shadowMap.needsUpdate = true
    this.queue(true)
  }
  compare(views, root = document.querySelector('#twins')) {
    const frame = root.querySelector('.compare-photo')
    if (!frame.clientHeight || !frame.clientWidth) return
    const aspect = frame.clientWidth / frame.clientHeight
    const bounds = views.map(({ report }) => {
      const { o, fields } = report
      const [a, b] = fields.map((f) => f.target)
      const camera = this.eye
      camera.position.set(o.x, o.y, o.z)
      camera.lookAt((a.x + b.x) / 2, (a.y + b.y) / 2, -0.8)
      camera.updateMatrixWorld()
      let extent = 0
      for (const t of [a, b])
        for (const dx of [-1, 1])
          for (const dy of [-1, 1]) {
            const v = vec(t.x + (dx * t.w) / 2, t.y + (dy * t.h) / 2, t.z).applyMatrix4(
              camera.matrixWorldInverse,
            )
            extent = Math.max(extent, Math.abs(v.x / v.z) / aspect / 0.79, Math.abs(v.y / v.z) / 0.72)
          }
      return (2 * Math.atan(extent) * 180) / Math.PI
    })
    this.comparisonFov = Math.max(23, ...bounds)
    views.forEach(({ data, room, report }, i) => {
      this.update(data, room, report, 'compare')
      this.draw(root.querySelectorAll('.compare-pane')[i])
    })
  }
  draw(panel) {
    if (this.mode === 'compare' && !panel) return
    const { el, thumb, renderer: r, scene, cam, eye, report } = this
    const w = el.clientWidth,
      h = el.clientHeight
    if (!w || !h || !scene) return
    const ratio = Math.min(devicePixelRatio, 1.7)
    const rw = Math.round(w * ratio),
      rh = Math.round(h * ratio)
    if (this.motion) {
      const now = performance.now()
      this.motion.start ||= now
      let active = false
      const temp = new T.Matrix4()
      for (const { mesh, m, i, part, dy, db, lag } of this.motion.parts) {
        const t = Math.min(1, Math.max(0, (now - this.motion.start - lag) / 465))
        if (t < 1) active = true
        const f = 1 - t * t * (3 - 2 * t)
        const matrix = temp.copy(m)
        if (part === 'leg') {
          matrix.elements[5] += db * f
          matrix.elements[13] += (db * f) / 2
        } else if (part === 'shirt') {
          matrix.elements[5] += (dy - db) * f
          matrix.elements[13] += ((dy + db) * f) / 2
        } else matrix.elements[13] += dy * f
        mesh.setMatrixAt(i, matrix)
        mesh.instanceMatrix.needsUpdate = true
      }
      if (!active) {
        this.motion = null
        r.shadowMap.needsUpdate = true
      } else this.queue(true)
    }
    const seatView = (width, height) => {
      const { o, fields } = report
      const [a, b] = fields.map((f) => f.target)
      eye.position.set(o.x, o.y, o.z)
      eye.aspect = width / height
      eye.lookAt((a.x + b.x) / 2, (a.y + b.y) / 2, -0.8)
      eye.fov = Math.max(
        27,
        (2 * Math.atan((Math.abs(a.x - b.x) / 2 + 1.25) / ((o.z + 0.8) * eye.aspect)) * 180) / Math.PI,
      )
      eye.updateProjectionMatrix()
      this.hallOnly.visible = false
      this.shell.visible = true
      this.eyeOnly.visible = true
      r.setSize(width, height, false)
      r.setClearColor(0xf0f1f4, 1)
      if (!panel) r.render(scene, eye)
    }
    // With an oblique view the two extreme corners can be on the same edge.
    const outline = (t) => {
      const pts = [-1, 1].flatMap((dx) =>
        [-1, 1].map((dy) => vec(t.x + (dx * t.w) / 2, t.y + (dy * t.h) / 2, t.z).project(eye)),
      )
      const xx = pts.map((v) => (1 + v.x) * 50),
        yy = pts.map((v) => (1 - v.y) * 50)
      const x = Math.min(...xx),
        y = Math.min(...yy)
      return `left:${x}%;top:${y}%;width:${Math.max(...xx) - x}%;height:${Math.max(...yy) - y}%`
    }
    if (panel) {
      // The two pictures use the same lens. Render both from the actual eye
      // points into separate buffers before replacing the scene.
      const out = panel.querySelector('canvas')
      const box = out.parentElement
      const width = Math.round(box.clientWidth * ratio),
        height = Math.round(box.clientHeight * ratio)
      if (!width || !height) return
      seatView(width, height)
      eye.fov = this.comparisonFov
      eye.updateProjectionMatrix()
      r.render(scene, eye)
      out.width = width
      out.height = height
      out.getContext('2d').drawImage(el, 0, 0)
      panel.querySelectorAll('.frame').forEach((element, i) => {
        element.style.cssText = outline(report.fields[i].target)
      })
      const dot = panel.querySelector('.impact-point')
      if (dot && report.pose) {
        const { x, y, z } = report.pose.point
        const v = vec(x, y, z).project(eye)
        dot.style.left = (1 + v.x) * 50 + '%'
        dot.style.top = (1 - v.y) * 50 + '%'
      }
      return
    }
    if (this.refresh && thumb.isConnected) {
      seatView(840, 420)
      thumb.width = 840
      thumb.height = 420
      thumb.getContext('2d').drawImage(el, 0, 0)
      this.refresh = false
    }
    if (this.mode === 'eye') {
      seatView(rw, rh)
      const annotations = document.querySelector('#targets')
      annotations.replaceChildren()
      for (const [i, { target: t, counts }] of report.fields.entries()) {
        const el = document.createElement('button')
        el.dataset.action = 'target' + i
        el.className = 'outline ' + (counts.size ? 'obstructed' : '')
        el.style.cssText = outline(t)
        const label = document.createElement('span')
        label.textContent = t.name
        el.append(label)
        annotations.append(el)
      }
      return
    }
    const e = this.room.end
    const k =
      Math.max(
        (((this.room.width * 0.94 + (e + 4.2) * 0.36) * h) / w) * 1.095,
        (((e + 4.2) * 0.526 + this.room.width * 0.19 + 3.64) * h) / (h - 144),
      ) * 0.5
    Object.assign(cam, { top: k, bottom: -k, left: (-k * w) / h, right: (k * w) / h })
    cam.updateProjectionMatrix()
    this.eyeOnly.visible = !!this.full
    this.shell.visible = false
    this.hallOnly.visible = true
    r.setSize(rw, rh, false)
    r.setClearColor(0xffffff, 0)
    r.render(scene, cam)
    const cast = document.querySelector('#cast')
    const anchors = report.fields.map(({ target: t }, i) =>
      vec(t.x, t.y + (i ? 0.23 : 0), t.z).project(cam),
    )
    Array.from(cast.children).forEach((label, i) => {
      const v = anchors[i]
      const side = anchors[0].x <= anchors[1].x === (i === 0) ? -1 : 1
      label.style.left = (v.x + 1) * 50 + '%'
      label.style.top = (1 - v.y) * 50 + '%'
      label.classList.toggle('west', side < 0)
      label.hidden = ((1 - v.y) * h) / 2 < 155 || Math.abs(v.x) > 0.77
    })
    for (const b of this.markers.children) {
      const s = this.room.byId[b.dataset.bay]
      const q = vec(s.x, 1.15, s.z).project(cam)
      b.style.left = (q.x + 1) * 50 + '%'
      b.style.top = (1 - q.y) * 50 + '%'
    }
  }
}
