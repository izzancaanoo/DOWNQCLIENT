import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PropertyBinding,
  Vector3,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  type AnimationClip,
  type Material,
  type Object3D
} from 'three'
import { loadChampModel } from './champModel'
import { parseSkl, type Skl } from './skl'

/**
 * Modelo 3D de un aspecto concreto a partir de los archivos del juego que publica
 * CommunityDragon: la malla (.skn), los datos del aspecto (.bin.json: qué textura lleva cada
 * pieza y cuáles van ocultas) y las texturas (.png).
 *
 * CommunityDragon no publica los esqueletos ni las animaciones de cada aspecto, así que se
 * usan los del modelo base del campeón: la malla del aspecto se «cose» a sus huesos (cada hueso
 * del aspecto va con el hueso del base que mueve esa misma zona del cuerpo) y así el aspecto
 * hace las mismas animaciones en vez de quedarse con los brazos en cruz.
 */

interface Submesh {
  name: string
  startVertex: number
  vertexCount: number
  startIndex: number
  indexCount: number
}

interface Skn {
  submeshes: Submesh[]
  indices: Uint16Array
  positions: Float32Array
  uvs: Float32Array
  /** 4 huesos por vértice (índices del esqueleto del aspecto) */
  bones: Uint8Array
  weights: Float32Array
}

/** Lee un .skn (versiones 1, 2 y 4). */
export function parseSkn(buf: Uint8Array): Skn {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let o = 0
  const u16 = (): number => ((o += 2), v.getUint16(o - 2, true))
  const u32 = (): number => ((o += 4), v.getUint32(o - 4, true))
  if (u32() !== 0x00112233) throw new Error('no es un .skn')
  const major = u16()
  u16() // versión menor
  const submeshes: Submesh[] = []
  if (major > 0) {
    const count = u32()
    for (let i = 0; i < count; i++) {
      let name = ''
      for (let k = 0; k < 64; k++) {
        const c = buf[o + k]
        if (!c) break
        name += String.fromCharCode(c)
      }
      o += 64
      submeshes.push({
        name,
        startVertex: u32(),
        vertexCount: u32(),
        startIndex: u32(),
        indexCount: u32()
      })
    }
  }
  if (major === 4) u32() // flags
  const indexCount = u32()
  const vertexCount = u32()
  let vertexSize = 52
  if (major === 4) {
    vertexSize = u32()
    u32() // tipo de vértice
    o += 6 * 4 + 4 * 4 // caja y esfera envolventes
  }
  const indices = new Uint16Array(indexCount)
  for (let i = 0; i < indexCount; i++) indices[i] = u16()
  const positions = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)
  const bones = new Uint8Array(vertexCount * 4)
  const weights = new Float32Array(vertexCount * 4)
  for (let i = 0; i < vertexCount; i++) {
    const base = o + i * vertexSize
    // Posición (3 floats), huesos (4 bytes), pesos (4 floats), normal (3 floats), UV (2 floats).
    positions[i * 3] = v.getFloat32(base, true)
    positions[i * 3 + 1] = v.getFloat32(base + 4, true)
    positions[i * 3 + 2] = v.getFloat32(base + 8, true)
    for (let k = 0; k < 4; k++) {
      bones[i * 4 + k] = v.getUint8(base + 12 + k)
      weights[i * 4 + k] = v.getFloat32(base + 16 + k * 4, true)
    }
    uvs[i * 2] = v.getFloat32(base + 44, true)
    uvs[i * 2 + 1] = v.getFloat32(base + 48, true)
  }
  if (!submeshes.length)
    submeshes.push({ name: 'base', startVertex: 0, vertexCount, startIndex: 0, indexCount })
  return { submeshes, indices, positions, uvs, bones, weights }
}

type BinObject = Record<string, unknown>

interface SkinLook {
  skn: string
  /** esqueleto (.skl) que usa el aspecto */
  skl?: string
  /** textura por defecto y por pieza */
  texture?: string
  overrides: Map<string, string>
  hidden: Set<string>
}

const lower = (s: string): string => s.toLowerCase()
const png = (path: string): string => lower(path).replace(/\.(tex|dds)$/, '.png')

/** Textura principal de un material del .bin: la de color del personaje, no máscaras ni efectos. */
function materialTexture(bin: Record<string, BinObject>, name: string): string | undefined {
  const m = bin[name] ?? Object.entries(bin).find(([k]) => lower(k) === lower(name))?.[1]
  type Sampler = {
    textureName?: string
    TextureName?: string
    samplerName?: string
    SamplerName?: string
    texturePath?: string
  }
  const samplers = ((m?.samplerValues ?? []) as Sampler[]).filter((x) => x.texturePath)
  // Según la versión del .bin el nombre viene con mayúscula o sin ella.
  const label = (x: Sampler): string =>
    `${x.textureName ?? x.TextureName ?? ''} ${x.samplerName ?? x.SamplerName ?? ''}`
  const junk =
    /shared\/materials|particles|black|white|mask|noise|ramp|normal|gradient|_fx|glow|emissive|flame|rainbow/i
  const s =
    samplers.find((x) => /diffuse|main|color|base/i.test(label(x)) && !junk.test(x.texturePath!)) ??
    samplers.find((x) => /_tx_cm\.|_cm\./i.test(x.texturePath!)) ??
    samplers.find((x) => !junk.test(x.texturePath!)) ??
    samplers[0]
  return s?.texturePath
}

function readLook(bin: Record<string, BinObject>, key: string): SkinLook | null {
  const entry =
    bin[key] ??
    Object.entries(bin).find(([k]) => lower(k) === lower(key))?.[1] ??
    // Algunos .bin guardan el aspecto con otra clave: el primero que tenga malla.
    Object.values(bin).find((x) => (x as BinObject)?.skinMeshProperties)
  const props = (entry as BinObject | undefined)?.skinMeshProperties as BinObject | undefined
  const skn = props?.simpleSkin as string | undefined
  if (!props || !skn) return null
  // Como en el juego: si hay material manda el material; «texture» es lo antiguo.
  const texture =
    (props.material ? materialTexture(bin, props.material as string) : undefined) ??
    (props.Material ? materialTexture(bin, props.Material as string) : undefined) ??
    (props.texture as string | undefined)
  const overrides = new Map<string, string>()
  for (const o of (props.materialOverride ?? []) as BinObject[]) {
    const sub = o.submesh as string | undefined
    const tex =
      (o.material ? materialTexture(bin, o.material as string) : undefined) ??
      (o.Material ? materialTexture(bin, o.Material as string) : undefined) ??
      (o.texture as string | undefined)
    // Si una pieza sale repetida, vale la primera (la segunda suele ser un material genérico).
    if (sub && tex && !overrides.has(lower(sub))) overrides.set(lower(sub), tex)
  }
  const hidden = new Set(
    String(props.initialSubmeshToHide ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(lower)
  )
  const skl = (props.skeleton as string | undefined) || undefined
  return { skn, skl, texture, overrides, hidden }
}

async function file(path: string): Promise<Uint8Array> {
  const data = await window.downq?.models?.file(path)
  if (!data) throw new Error(`no se pudo descargar ${path}`)
  return data
}

async function texture(path: string): Promise<Texture> {
  const data = await file(png(path))
  const bitmap = await createImageBitmap(new Blob([data as BlobPart], { type: 'image/png' }), {
    imageOrientation: 'none'
  })
  const t = new Texture(bitmap)
  t.flipY = false
  t.colorSpace = SRGBColorSpace
  t.needsUpdate = true
  return t
}

async function skinLook(alias: string, skinId: number): Promise<SkinLook> {
  const num = skinId % 1000
  const binBytes = await file(`data/characters/${lower(alias)}/skins/skin${num}.bin.json`)
  const bin = JSON.parse(new TextDecoder().decode(binBytes)) as Record<string, BinObject>
  const look = readLook(bin, `Characters/${alias}/Skins/Skin${num}`)
  if (!look) throw new Error('aspecto sin malla')
  return look
}

/** Descarga los archivos de un aspecto (sin crear nada en la GPU) para que luego cargue al momento. */
export async function prefetchSkin(alias: string, skinId: number): Promise<void> {
  if (!alias || skinId % 1000 === 0) return
  const look = await skinLook(alias, skinId)
  await Promise.all(
    [look.skn, look.texture, ...look.overrides.values()]
      .filter((x): x is string => !!x)
      .map((x) => window.downq?.models?.file(x.endsWith('.skn') ? lower(x) : png(x)))
  )
}

/** Solo las piezas visibles, con sus vértices (las ocultas descuadrarían el encuadre). */
function visibleGeometry(
  skn: Skn,
  look: SkinLook
): { geometry: BufferGeometry; parts: Submesh[]; vertexMap: Int32Array } {
  const parts = skn.submeshes.filter((s) => !look.hidden.has(lower(s.name)))
  const total = skn.positions.length / 3
  // Vértices usados por las piezas visibles, renumerados.
  const vertexMap = new Int32Array(total).fill(-1)
  let count = 0
  for (const s of parts)
    for (let i = s.startIndex; i < s.startIndex + s.indexCount; i++) {
      const vi = skn.indices[i]
      if (vertexMap[vi] < 0) vertexMap[vi] = count++
    }
  const pos = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  for (let vi = 0; vi < total; vi++) {
    const n = vertexMap[vi]
    if (n < 0) continue
    pos.set(skn.positions.subarray(vi * 3, vi * 3 + 3), n * 3)
    uv.set(skn.uvs.subarray(vi * 2, vi * 2 + 2), n * 2)
  }
  const indexTotal = parts.reduce((a, s) => a + s.indexCount, 0)
  const index = count > 65535 ? new Uint32Array(indexTotal) : new Uint16Array(indexTotal)
  const geometry = new BufferGeometry()
  let at = 0
  parts.forEach((s, gi) => {
    for (let i = 0; i < s.indexCount; i++) index[at + i] = vertexMap[skn.indices[s.startIndex + i]]
    geometry.addGroup(at, s.indexCount, gi)
    at += s.indexCount
  })
  geometry.setAttribute('position', new BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setIndex(new BufferAttribute(index, 1))
  return { geometry, parts, vertexMap }
}

/** El aspecto no encaja con el esqueleto del modelo base (está en otra postura). */
export class PoseMismatch extends Error {
  constructor(
    readonly mean: number,
    reason = 'postura distinta del modelo base'
  ) {
    super(`${reason} (${(mean * 100).toFixed(1)} %)`)
  }
}

/** Rejilla para buscar los vértices más cercanos del modelo base. */
function nearFinder(
  points: Float32Array
): (x: number, y: number, z: number, k: number) => { i: number; d: number }[] {
  const cell = 6
  const total = points.length / 3
  const grid = new Map<string, number[]>()
  for (let i = 0; i < total; i++) {
    const k = `${Math.floor(points[i * 3] / cell)},${Math.floor(points[i * 3 + 1] / cell)},${Math.floor(points[i * 3 + 2] / cell)}`
    let list = grid.get(k)
    if (!list) grid.set(k, (list = []))
    list.push(i)
  }
  const dist = (i: number, x: number, y: number, z: number): number =>
    Math.hypot(points[i * 3] - x, points[i * 3 + 1] - y, points[i * 3 + 2] - z)
  return (x, y, z, k) => {
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    const cz = Math.floor(z / cell)
    const found: { i: number; d: number }[] = []
    let extra = -1
    // Anillos de celdas cada vez más lejanos; al tener bastantes, uno más por si hay alguno
    // más cerca en la celda de al lado.
    for (let r = 0; r <= 8; r++) {
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++)
          for (let dz = -r; dz <= r; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue
            const list = grid.get(`${cx + dx},${cy + dy},${cz + dz}`)
            if (list) for (const i of list) found.push({ i, d: dist(i, x, y, z) })
          }
      if (found.length >= k && extra < 0) extra = r + 1
      if (extra >= 0 && r >= extra) break
    }
    // Piezas muy alejadas del cuerpo base: búsqueda completa (pasa con pocos vértices).
    if (!found.length) for (let i = 0; i < total; i++) found.push({ i, d: dist(i, x, y, z) })
    return found.sort((a, b) => a.d - b.d).slice(0, k)
  }
}

/** Posiciones, huesos y pesos de todas las mallas del modelo base, juntos. */
function baseVertices(bases: SkinnedMesh[]): {
  pos: Float32Array
  joints: Uint16Array
  weights: Float32Array
} {
  const total = bases.reduce((a, b) => a + b.geometry.getAttribute('position').count, 0)
  const pos = new Float32Array(total * 3)
  const joints = new Uint16Array(total * 4)
  const weights = new Float32Array(total * 4)
  let at = 0
  for (const b of bases) {
    const p = b.geometry.getAttribute('position')
    const j = b.geometry.getAttribute('skinIndex')
    const w = b.geometry.getAttribute('skinWeight')
    if (!j || !w) continue
    for (let v = 0; v < p.count; v++, at++) {
      pos[at * 3] = p.getX(v)
      pos[at * 3 + 1] = p.getY(v)
      pos[at * 3 + 2] = p.getZ(v)
      for (let c = 0; c < 4; c++) {
        joints[at * 4 + c] = j.getComponent(v, c)
        weights[at * 4 + c] = w.getComponent(v, c)
      }
    }
  }
  return { pos: pos.subarray(0, at * 3), joints, weights }
}

/** Altura del modelo base (para medir distancias en proporción). */
function heightOf(pos: Float32Array): number {
  let ymin = Infinity
  let ymax = -Infinity
  for (let i = 1; i < pos.length; i += 3) {
    ymin = Math.min(ymin, pos[i])
    ymax = Math.max(ymax, pos[i])
  }
  return Math.max(1, ymax - ymin)
}

/**
 * Cuánto se separa una malla de la del modelo base: distancia media de cada vértice al más
 * cercano del base (en proporción a la altura) y parte de vértices muy alejados.
 */
function poseGap(
  points: Float32Array,
  basePos: Float32Array,
  near = nearFinder(basePos)
): { mean: number; far: number } {
  const height = heightOf(basePos)
  const total = points.length / 3
  // Con una muestra basta (las mallas tienen decenas de miles de vértices).
  const step = Math.max(1, Math.floor(total / 4000))
  let sum = 0
  let far = 0
  let n = 0
  for (let i = 0; i < total; i += step, n++) {
    const d = (near(points[i * 3], points[i * 3 + 1], points[i * 3 + 2], 1)[0]?.d ?? 0) / height
    sum += d
    if (d > 0.08) far++
  }
  return { mean: sum / Math.max(1, n), far: far / Math.max(1, n) }
}

const jointKey = (name: string): string => PropertyBinding.sanitizeNodeName(name).toLowerCase()

/**
 * Aspectos con esqueleto propio (muchos vienen modelados en cruz): con su .skl y el del base
 * (leídos de tu instalación de LoL) se recoloca la malla en la postura del modelo base y se
 * engancha a sus huesos por nombre, con los pesos originales del aspecto. Cada hueso que el base
 * no tiene (adornos propios del aspecto) va pegado a su antecesor más cercano que sí está.
 * Devuelve null si no se puede (sin juego instalado, huesos que no casan, postura que no cuadra).
 */
async function rigTransfer(
  alias: string,
  look: SkinLook,
  skn: Skn,
  vertexMap: Int32Array,
  count: number,
  bases: SkinnedMesh[]
): Promise<{ positions: Float32Array; index: Uint16Array; weight: Float32Array } | null> {
  const api = window.downq?.models
  if (!look.skl || !api?.skeleton) return null
  const baseLook = await skinLook(alias, 0).catch(() => null)
  if (!baseLook?.skl || lower(baseLook.skl) === lower(look.skl)) return null
  const [skinBytes, baseBytes] = await Promise.all([
    api.skeleton(alias, look.skl),
    api.skeleton(alias, baseLook.skl)
  ])
  if (!skinBytes || !baseBytes) return null
  let skin: Skl
  let base: Skl
  try {
    skin = parseSkl(skinBytes)
    base = parseSkl(baseBytes)
  } catch {
    return null
  }

  const glbIndex = new Map<string, number>()
  bases[0].skeleton.bones.forEach((b, i) => glbIndex.set(jointKey(b.name), i))
  const baseByName = new Map<string, number>()
  base.joints.forEach((j, i) => baseByName.set(jointKey(j.name), i))

  // Por cada hueso del aspecto: matriz que lo lleva de su postura a la del base y hueso del
  // modelo animado que lo moverá.
  const repose: (Matrix4 | null)[] = []
  const target: number[] = []
  let matched = 0
  for (let js = 0; js < skin.joints.length; js++) {
    let a = js
    for (let guard = 0; a >= 0 && guard < 256; guard++) {
      const k = jointKey(skin.joints[a].name)
      if (baseByName.has(k) && glbIndex.has(k)) break
      a = skin.joints[a].parent
    }
    if (a < 0 || a >= skin.joints.length) {
      repose.push(null)
      target.push(0)
      continue
    }
    if (a === js) matched++
    const k = jointKey(skin.joints[a].name)
    repose.push(
      new Matrix4().multiplyMatrices(
        base.joints[baseByName.get(k)!].bind,
        skin.joints[a].inverseBind
      )
    )
    target.push(glbIndex.get(k)!)
  }
  // Esqueletos que no tienen nada que ver (nombres distintos): mejor no intentarlo.
  if (matched < Math.min(base.joints.length, skin.joints.length) * 0.5) return null

  // Por si el .skl usa el eje X al revés que la malla, se prueba también reflejado.
  const flip = new Matrix4().makeScale(-1, 1, 1)
  const basePos = baseVertices(bases).pos
  const near = nearFinder(basePos)
  for (const mirrored of [false, true]) {
    const mats = mirrored
      ? repose.map((m) => m && new Matrix4().multiplyMatrices(flip, m).multiply(flip))
      : repose
    const positions = new Float32Array(count * 3)
    const index = new Uint16Array(count * 4)
    const weight = new Float32Array(count * 4)
    const p = new Vector3()
    const out = new Vector3()
    const acc = new Vector3()
    const total = skn.positions.length / 3
    let orphan = 0
    for (let vi = 0; vi < total; vi++) {
      const n = vertexMap[vi]
      if (n < 0) continue
      p.set(skn.positions[vi * 3], skn.positions[vi * 3 + 1], skn.positions[vi * 3 + 2])
      acc.set(0, 0, 0)
      const joints = new Map<number, number>()
      let wsum = 0
      for (let c = 0; c < 4; c++) {
        const w = skn.weights[vi * 4 + c]
        if (w <= 0) continue
        const js = skin.influences[skn.bones[vi * 4 + c]]
        const m = js === undefined ? null : mats[js]
        if (!m) continue
        acc.addScaledVector(out.copy(p).applyMatrix4(m), w)
        wsum += w
        joints.set(target[js], (joints.get(target[js]) ?? 0) + w)
      }
      if (wsum <= 0) {
        orphan++
        acc.copy(p)
        joints.set(0, 1)
      } else acc.multiplyScalar(1 / wsum)
      positions[n * 3] = acc.x
      positions[n * 3 + 1] = acc.y
      positions[n * 3 + 2] = acc.z
      const top = [...joints.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4)
      const tot = top.reduce((x, [, w]) => x + w, 0) || 1
      top.forEach(([j, w], k) => {
        index[n * 4 + k] = j
        weight[n * 4 + k] = w / tot
      })
    }
    if (orphan > count * 0.02) return null

    // Comprobación final: recolocado, el aspecto tiene que quedar encima del cuerpo del base.
    const gap = poseGap(positions, basePos, near)
    window.downq?.win.log(
      'aspecto 3D: esqueleto propio',
      `${alias} ${look.skl.split('/').pop()}${mirrored ? ' (reflejado)' : ''}`,
      `huesos ${matched}/${skin.joints.length}`,
      `separación ${(gap.mean * 100).toFixed(1)}% lejos ${(gap.far * 100).toFixed(1)}%`
    )
    if (gap.mean <= 0.04 && gap.far <= 0.12) return { positions, index, weight }
  }
  return null
}

/**
 * Cose la malla del aspecto al esqueleto del modelo base.
 *
 * - Lo que coincide con el cuerpo del base (casi todo): cada vértice toma los huesos y pesos de
 *   los vértices del base que tiene más cerca, mezclados según la distancia.
 * - Lo que el base no tiene (armas distintas, adornos…): buscar «lo más cerca» lo pegaría a la
 *   parte del cuerpo que pase por al lado (una pierna, la cola) y al animarse se retorcería.
 *   Así que cada pieza (los vértices que mueve un mismo hueso del aspecto) se engancha entera,
 *   rígida, a la parte del cuerpo que toca: un arma, a la mano que la sujeta.
 */
function skinAttributes(
  skn: Skn,
  vertexMap: Int32Array,
  count: number,
  bases: SkinnedMesh[]
): { index: Uint16Array; weight: Float32Array; drop?: Uint8Array } {
  const base = baseVertices(bases)
  const bp = base.pos
  const near = nearFinder(bp)
  const total = skn.positions.length / 3
  const height = heightOf(bp)
  const index = new Uint16Array(count * 4)
  const weight = new Float32Array(count * 4)
  const dist = new Float32Array(count)
  const source = new Int32Array(count)
  let sum = 0
  let far = 0
  for (let vi = 0; vi < total; vi++) {
    const n = vertexMap[vi]
    if (n < 0) continue
    source[n] = vi
    const list = near(
      skn.positions[vi * 3],
      skn.positions[vi * 3 + 1],
      skn.positions[vi * 3 + 2],
      6
    )
    const d0 = list[0]?.d ?? 0
    dist[n] = d0 / height
    sum += d0 / height
    if (d0 / height > 0.08) far++
    // Mismo vértice que el base: sus pesos tal cual. Si no, mezcla de los más cercanos.
    const pick = d0 < 0.01 ? list.slice(0, 1) : list
    const acc = new Map<number, number>()
    for (const { i, d } of pick) {
      const f = 1 / Math.pow(d + height * 0.004, 2)
      for (let c = 0; c < 4; c++) {
        const w = base.weights[i * 4 + c]
        if (w < 0.005) continue
        const j = base.joints[i * 4 + c]
        acc.set(j, (acc.get(j) ?? 0) + w * f)
      }
    }
    const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const tot = top.reduce((a, [, w]) => a + w, 0) || 1
    top.forEach(([j, w], k) => {
      index[n * 4 + k] = j
      weight[n * 4 + k] = w / tot
    })
    if (!top.length) weight[n * 4] = 1
  }
  // Si el aspecto está modelado en otra postura (p. ej. en cruz y el base con el arco en la
  // mano), los huesos del base lo deformarían: mejor no animarlo con ellos.
  const mean = sum / Math.max(1, count)
  if (mean > 0.03 || far / Math.max(1, count) > 0.15) throw new PoseMismatch(mean)

  // Piezas que no están en el base, agrupadas por el hueso del aspecto que más las mueve.
  const LOOSE = 0.03
  const dominant = (vi: number): number => {
    let c = 0
    for (let k = 1; k < 4; k++) if (skn.weights[vi * 4 + c] < skn.weights[vi * 4 + k]) c = k
    return skn.bones[vi * 4 + c]
  }
  interface Piece {
    all: number[]
    loose: number
    rigid: boolean
    min: Vector3
    max: Vector3
  }
  const pieces = new Map<number, Piece>()
  for (let n = 0; n < count; n++) {
    const vi = source[n]
    const g = dominant(vi)
    let pc = pieces.get(g)
    if (!pc)
      pieces.set(
        g,
        (pc = {
          all: [],
          loose: 0,
          rigid: true,
          min: new Vector3(Infinity, Infinity, Infinity),
          max: new Vector3(-Infinity, -Infinity, -Infinity)
        })
      )
    pc.all.push(n)
    if (dist[n] > LOOSE) pc.loose++
    if (Math.max(...skn.weights.subarray(vi * 4, vi * 4 + 4)) < 0.99) pc.rigid = false
    const p = new Vector3(
      skn.positions[vi * 3],
      skn.positions[vi * 3 + 1],
      skn.positions[vi * 3 + 2]
    )
    pc.min.min(p)
    pc.max.max(p)
  }
  // Una pieza es «suelta» si casi toda ella está fuera del cuerpo del base; entonces se trata
  // entera (si no, media arma iría con la pierna que tiene al lado y la otra media con la mano).
  const loosePieces = [...pieces.values()].filter((pc) => pc.loose > pc.all.length * 0.5)
  const inPiece = new Uint8Array(count)
  for (const pc of loosePieces) for (const n of pc.all) inPiece[n] = 1
  // Las piezas rígidas sueltas que están juntas forman un conjunto (un arma suele ser varias
  // piezas, un hueso por tramo) y van enteras a un mismo hueso, para que no se partan.
  const rigid = loosePieces.filter((pc) => pc.rigid)
  const parent = rigid.map((_, k) => k)
  const root = (k: number): number => (parent[k] === k ? k : (parent[k] = root(parent[k])))
  const margin = height * 0.1
  const touch = (a: Piece, b: Piece): boolean =>
    a.min.x - margin <= b.max.x &&
    b.min.x - margin <= a.max.x &&
    a.min.y - margin <= b.max.y &&
    b.min.y - margin <= a.max.y &&
    a.min.z - margin <= b.max.z &&
    b.min.z - margin <= a.max.z
  for (let a = 0; a < rigid.length; a++)
    for (let b = a + 1; b < rigid.length; b++)
      if (touch(rigid[a], rigid[b])) parent[root(a)] = root(b)
  const assemblies = new Map<number, Piece[]>()
  rigid.forEach((pc, k) => {
    const r = root(k)
    assemblies.set(r, [...(assemblies.get(r) ?? []), pc])
  })

  interface Group {
    list: number[]
    /** conjunto de piezas rígidas: tiene que engancharse claramente a un sitio */
    strict: boolean
    center?: Vector3
  }
  const groups: Group[] = []
  for (const parts of assemblies.values()) {
    const min = new Vector3(Infinity, Infinity, Infinity)
    const max = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const pc of parts) {
      min.min(pc.min)
      max.max(pc.max)
    }
    groups.push({
      list: parts.flatMap((pc) => pc.all),
      strict: true,
      center: min.add(max).multiplyScalar(0.5)
    })
  }
  for (const pc of loosePieces) if (!pc.rigid) groups.push({ list: pc.all, strict: false })
  // El resto de vértices sueltos (bordes de piezas del cuerpo): por hueso del aspecto.
  const byBone = new Map<number, number[]>()
  const anchored: number[] = []
  for (let n = 0; n < count; n++) {
    if (inPiece[n]) continue
    if (dist[n] <= LOOSE) {
      anchored.push(n)
      continue
    }
    const g = dominant(source[n])
    let list = byBone.get(g)
    if (!list) byBone.set(g, (list = []))
    list.push(n)
  }
  for (const list of byBone.values()) groups.push({ list, strict: false })
  const drop = new Uint8Array(count)
  if (!groups.length || !anchored.length) return { index, weight, drop }

  // Vértices del aspecto que sí coinciden con el base: ahí se buscan los puntos de enganche.
  const anchorPos = new Float32Array(anchored.length * 3)
  anchored.forEach((n, k) => {
    const vi = source[n]
    anchorPos.set(skn.positions.subarray(vi * 3, vi * 3 + 3), k * 3)
  })
  const nearAnchor = nearFinder(anchorPos)
  const mainJoint = (n: number): number => {
    let c = 0
    for (let k = 1; k < 4; k++) if (weight[n * 4 + k] > weight[n * 4 + c]) c = k
    return index[n * 4 + c]
  }
  let unplaced = 0
  for (const g of groups) {
    // Los puntos que más rozan el cuerpo deciden a qué hueso va.
    const contacts = g.list
      .map((n) => {
        const vi = source[n]
        const hit = nearAnchor(
          skn.positions[vi * 3],
          skn.positions[vi * 3 + 1],
          skn.positions[vi * 3 + 2],
          1
        )[0]
        return hit ? { a: anchored[hit.i], d: hit.d } : null
      })
      .filter((x): x is { a: number; d: number } => !!x)
      .sort((x, y) => x.d - y.d)
      .slice(0, g.strict ? 24 : 12)
    const votes = new Map<number, number>()
    for (const { a } of contacts) votes.set(mainJoint(a), (votes.get(mainJoint(a)) ?? 0) + 1)
    const [joint, top] = [...votes.entries()].sort((x, y) => y[1] - x[1])[0] ?? []
    if (joint === undefined) continue
    // Un conjunto que toca el cuerpo por todas partes (atraviesa piernas y cadera…) o que está
    // en el origen no está en su sitio: es su propio hueso el que lo coloca (p. ej. el arma de
    // PROJECT: Renekton está tumbada en la cadera y va a la mano). Sin su esqueleto no se puede.
    if (
      g.strict &&
      (top! < contacts.length * 0.6 || (g.center && g.center.length() < height * 0.08))
    ) {
      for (const n of g.list) drop[n] = 1
      unplaced += g.list.length
      continue
    }
    for (const n of g.list) {
      index.fill(0, n * 4, n * 4 + 4)
      weight.fill(0, n * 4, n * 4 + 4)
      index[n * 4] = joint
      weight[n * 4] = 1
    }
  }
  if (unplaced) {
    window.downq?.win.log(
      'aspecto 3D: piezas sin colocar (necesitan el esqueleto del aspecto)',
      `${unplaced} de ${count} vértices`
    )
    // Si es algo grande (un arma), mejor la imagen que el aspecto a medias.
    if (unplaced > count * 0.03)
      throw new PoseMismatch(unplaced / count, 'piezas que solo coloca su propio esqueleto')
  }
  return { index, weight, drop }
}

/** Quita los triángulos que usan vértices marcados (piezas que no se pueden colocar). */
function dropTriangles(geometry: BufferGeometry, drop: Uint8Array): void {
  if (!drop.some((x) => x)) return
  const index = geometry.getIndex()!
  const src = index.array
  const keep: number[] = []
  const groups = geometry.groups.map((g) => ({ ...g }))
  geometry.clearGroups()
  for (const g of groups) {
    const start = keep.length
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const a = src[i]
      const b = src[i + 1]
      const c = src[i + 2]
      if (drop[a] || drop[b] || drop[c]) continue
      keep.push(a, b, c)
    }
    geometry.addGroup(start, keep.length - start, g.materialIndex)
  }
  const out = src instanceof Uint32Array ? new Uint32Array(keep) : new Uint16Array(keep)
  geometry.setIndex(new BufferAttribute(out, 1))
}

export interface SkinModel {
  root: Object3D
  /** animaciones del modelo base (vacío si no se pudo cargar) */
  animations: AnimationClip[]
}

/**
 * El modelo de un aspecto (o croma). `alias` es el de Riot («Ahri») y `skinId` el id completo
 * (103014 → aspecto 14 de Ahri). Si está el modelo base, va animado con sus huesos; si no,
 * quieto en su pose de referencia.
 */
export async function loadSkinModel(alias: string, skinId: number): Promise<SkinModel> {
  const [look, gltf] = await Promise.all([
    skinLook(alias, skinId),
    loadChampModel(alias, 20_000).catch(() => null)
  ])
  const skn = parseSkn(await file(lower(look.skn)))
  const { geometry, parts, vertexMap } = visibleGeometry(skn, look)

  // Una textura por ruta, compartida entre piezas.
  const texCache = new Map<string, Promise<Texture | null>>()
  const getTex = (path?: string): Promise<Texture | null> => {
    if (!path) return Promise.resolve(null)
    const k = png(path)
    let p = texCache.get(k)
    if (!p) {
      p = texture(path).catch(() => null)
      texCache.set(k, p)
    }
    return p
  }
  const materials: Material[] = await Promise.all(
    parts.map(async (s) => {
      const map = await getTex(look.overrides.get(lower(s.name)) ?? look.texture)
      return new MeshBasicMaterial({
        map,
        color: map ? 0xffffff : 0x8a8f9c,
        side: DoubleSide,
        alphaTest: 0.3,
        transparent: false
      })
    })
  )

  const bases: SkinnedMesh[] = []
  gltf?.scene.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) bases.push(o as SkinnedMesh)
  })
  const base = bases[0]
  if (gltf && base?.geometry.getAttribute('skinIndex')) {
    const count = geometry.getAttribute('position').count
    // Primero con su propio esqueleto (si está el juego instalado); si no, con los pesos del base.
    const rig = await rigTransfer(alias, look, skn, vertexMap, count, bases).catch((err) => {
      window.downq?.win.log('aspecto 3D: esqueleto propio falló', alias, String(err))
      return null
    })
    if (rig) geometry.setAttribute('position', new BufferAttribute(rig.positions, 3))
    const attrs = rig ?? skinAttributes(skn, vertexMap, count, bases)
    const { index, weight } = attrs
    if ('drop' in attrs && attrs.drop) dropTriangles(geometry, attrs.drop)
    geometry.setAttribute('skinIndex', new BufferAttribute(index, 4))
    geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4))
    const mesh = new SkinnedMesh(geometry, materials)
    mesh.position.copy(base.position)
    mesh.quaternion.copy(base.quaternion)
    mesh.scale.copy(base.scale)
    mesh.frustumCulled = false
    base.parent!.add(mesh)
    mesh.bind(base.skeleton, base.bindMatrix)
    // El cuerpo del modelo base ya no se ve (se libera su malla).
    for (const b of bases) {
      b.removeFromParent()
      b.geometry.dispose()
      for (const m of Array.isArray(b.material) ? b.material : [b.material]) {
        for (const v of Object.values(m))
          if ((v as Texture | null)?.isTexture) (v as Texture).dispose()
        m.dispose()
      }
    }
    return { root: gltf.scene, animations: gltf.animations }
  }

  const mesh = new Mesh(geometry, materials)
  // El juego usa el eje X al revés que three.js (como hace lol2gltf al convertir).
  mesh.scale.x = -1
  const group = new Group()
  group.add(mesh)
  return { root: group, animations: [] }
}
