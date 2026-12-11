// Project a sampled headband, ear cushions and cup shells into a 2D point cloud.
type Point = [number, number, number, number]
const tau = Math.PI * 2
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function makeHeadphones() {
  const points: Point[] = []
  function dot(x: number, y: number, z: number, light: number) {
    points.push([x, y, z, light * (.72 + noise(points.length) * .28)])
  }
  for (let i = 0; i <= 168; i++) {
    const angle = -.13 + (Math.PI + .26) * i / 168
    for (let j = 0; j < 30; j++) {
      const ring = tau * j / 30
      const thickness = .055 * Math.cos(ring)
      dot((.89 + thickness) * Math.cos(angle), .04 - (1.09 + thickness) * Math.sin(angle),
        .16 * Math.sin(ring), .52 + .42 * Math.abs(Math.cos(ring)))
    }
  }
  for (const side of [-1, 1]) {
    // Each shell has a convex metal back, an ear cushion with an open centre, and a fork.
    for (let i = 0; i <= 32; i++) {
      const a = (i + .2) / 32.4 * Math.PI
      for (let j = 0; j < 94; j++) {
        const t = tau * j / 94
        dot(side * (.89 + .14 * Math.cos(a)), .49 + .43 * Math.sin(a) * Math.cos(t),
          .34 * Math.sin(a) * Math.sin(t), .44 + .46 * Math.abs(Math.sin(t)))
      }
    }
    for (let i = 0; i < 18; i++) {
      const a = tau * i / 18
      for (let j = 0; j < 92; j++) {
        const t = tau * j / 92
        dot(side * (.72 + .075 * Math.cos(a)), .49 + (.35 + .065 * Math.sin(a)) * Math.cos(t),
          (.255 + .064 * Math.sin(a)) * Math.sin(t), .5 + .35 * Math.abs(Math.cos(a)))
      }
    }
    for (let j = 0; j < 72; j++) {
      const t = Math.PI * j / 71
      for (let i = 0; i < 6; i++) {
        dot(side * (.94 + .02 * Math.cos(i)), .44 - .34 * Math.sin(t),
          .32 * Math.cos(t) + .015 * Math.sin(i), .93)
      }
    }
  }
  return points
}

let model: Point[] | undefined
const ink = ['#57518c', '#7665a5', '#9784c1', '#b7a1d2', '#d7bdd7', '#f0c3a2', '#ffe2b8']

function drawHeadphones(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number) {
  model ??= makeHeadphones()
  const scale = Math.min(w * .35, h * .30, 235)
  const rotation = -.55 + progress * tau * .89
  const sin = Math.sin(rotation), cos = Math.cos(rotation)
  const canvasY = h * .43
  for (const [x, y, z, light] of model) {
    const depth = -x * sin + z * cos
    const horizontal = x * cos + z * sin
    const vertical = y * .985 - depth * .15
    const perspective = 3.8 / (3.8 - depth * .30)
    const brightness = clamp(light * (.70 + .34 * depth) + horizontal * .15, 0, 1)
    ctx.fillStyle = ink[Math.min(6, Math.floor(brightness * 7))]
    ctx.globalAlpha = .17 + brightness * .74
    const size = Math.max(.7, scale * .0068) * (.68 + brightness * .65)
    ctx.fillRect(w * .5 + (horizontal + vertical * .10) * scale * perspective,
      canvasY + (vertical - horizontal * .10) * scale * perspective, size, size)
  }
  ctx.globalAlpha = 1
}

function drawGallery(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number) {
  const cx = w * .5, cy = h * .5
  for (let i = 0; i < 410; i++) {
    const a = noise(i + 300) * tau
    const z = (noise(i + 1400) + progress * 2.25) % 1
    const radial = .047 / (1.035 - z)
    const x = Math.cos(a) * radial * w * 1.26
    const y = Math.sin(a) * radial * h * 1.34
    ctx.globalAlpha = .18 + z * .54
    ctx.strokeStyle = i % 6 === 0 ? '#edcc9c' : '#bfb9e8'
    ctx.lineWidth = .5 + z
    ctx.beginPath()
    ctx.moveTo(cx + x, cy + y)
    ctx.lineTo(cx + x * (1.008 + z * .02), cy + y * (1.008 + z * .02))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function drawPipe(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number) {
  const neck = Math.min(w * .105, 100)
  const center = w * .5
  for (let i = 0; i < 144; i++) {
    const a = tau * i / 144 + progress * .37
    const side = Math.cos(a), depth = Math.sin(a)
    const shimmer = noise(i)
    ctx.beginPath()
    const fan = Math.max(w * .72, 360)
    for (let j = 0; j <= 76; j++) {
      const t = j / 76
      const flare = Math.pow(Math.max(0, (t - .42) / .58), 3.4)
      const x = center + Math.cos(a + t * .22) * neck + side * flare * fan
      const y = h * (-.08 + t * 1.18) + depth * flare * h * .17
      if (j === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = i % 7 === 0 ? '#e5ba88' : i % 3 === 0 ? '#b4a2f1' : '#7662aa'
    ctx.globalAlpha = .24 + (.5 + depth * .5) * .49
    ctx.lineWidth = .45 + shimmer * .8
    ctx.setLineDash([.5 + shimmer * 2.6, 2.2 + shimmer * 3])
    ctx.lineDashOffset = -progress * 125 + i * 8
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.globalAlpha = 1
}

export function paintScene(canvas: HTMLCanvasElement, scene: string, progress: number) {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const ratio = Math.min(window.devicePixelRatio || 1, 1.6)
  const width = Math.round(w * ratio), height = Math.round(h * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (scene === 'features') drawHeadphones(ctx, w, h, progress)
  else if (scene === 'gallery') drawGallery(ctx, w, h, progress)
  else drawPipe(ctx, w, h, progress)
}
