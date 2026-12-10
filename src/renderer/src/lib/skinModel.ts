import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  type AnimationClip,
  type Material,
  type Object3D
} from 'three'
import { loadChampModel } from './champModel'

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
  const samplers = (
    (m?.samplerValues ?? []) as {
      textureName?: string
      samplerName?: string
      texturePath?: string
    }[]
  ).filter((x) => x.texturePath)
  const label = (x: { textureName?: string; samplerName?: string }): string =>
    `${x.textureName ?? ''} ${x.samplerName ?? ''}`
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
  const texture =
    (props.texture as string | undefined) ??
    (props.material ? materialTexture(bin, props.material as string) : undefined) ??
    (props.Material ? materialTexture(bin, props.Material as string) : undefined)
  const overrides = new Map<string, string>()
  for (const o of (props.materialOverride ?? []) as BinObject[]) {
    const sub = o.submesh as string | undefined
    const tex =
      (o.texture as string | undefined) ??
      (o.material ? materialTexture(bin, o.material as string) : undefined) ??
      (o.Material ? materialTexture(bin, o.Material as string) : undefined)
    if (sub && tex) overrides.set(lower(sub), tex)
  }
  const hidden = new Set(
    String(props.initialSubmeshToHide ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(lower)
  )
  return { skn, texture, overrides, hidden }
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
  constructor(readonly mean: number) {
    super(`postura distinta del modelo base (${(mean * 100).toFixed(1)} %)`)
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

/**
 * Cose la malla del aspecto al esqueleto del modelo base: cada vértice toma los huesos y pesos
 * de los vértices del base que tiene más cerca (mezclados según la distancia). En las piezas
 * iguales que el base sale exacto, y lo que cambia (armas, capas, adornos…) sigue a la parte
 * del cuerpo que tiene al lado, sin despegarse.
 */
function skinAttributes(
  skn: Skn,
  vertexMap: Int32Array,
  count: number,
  bases: SkinnedMesh[]
): { index: Uint16Array; weight: Float32Array } {
  const base = baseVertices(bases)
  const bp = base.pos
  const near = nearFinder(bp)
  const total = skn.positions.length / 3
  let ymin = Infinity
  let ymax = -Infinity
  for (let i = 1; i < bp.length; i += 3) {
    ymin = Math.min(ymin, bp[i])
    ymax = Math.max(ymax, bp[i])
  }
  const height = Math.max(1, ymax - ymin)
  const index = new Uint16Array(count * 4)
  const weight = new Float32Array(count * 4)
  let sum = 0
  let far = 0
  let used = 0
  for (let vi = 0; vi < total; vi++) {
    const n = vertexMap[vi]
    if (n < 0) continue
    const list = near(
      skn.positions[vi * 3],
      skn.positions[vi * 3 + 1],
      skn.positions[vi * 3 + 2],
      6
    )
    const d0 = list[0]?.d ?? 0
    sum += d0 / height
    used++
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
  const mean = sum / Math.max(1, used)
  if (mean > 0.03 || far / Math.max(1, used) > 0.08) throw new PoseMismatch(mean)
  return { index, weight }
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
    const { index, weight } = skinAttributes(skn, vertexMap, count, bases)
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
