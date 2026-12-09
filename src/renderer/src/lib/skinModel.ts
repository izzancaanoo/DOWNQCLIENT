import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Texture,
  type Material
} from 'three'

/**
 * Modelo 3D de un aspecto concreto a partir de los archivos del juego que publica
 * CommunityDragon: la malla (.skn), los datos del aspecto (.bin.json: qué textura lleva cada
 * pieza y cuáles van ocultas) y las texturas (.png). CommunityDragon no publica el esqueleto
 * ni las animaciones de cada aspecto, así que la malla va en su pose de referencia.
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
  indices: Uint16Array | Uint32Array
  positions: Float32Array
  uvs: Float32Array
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
  for (let i = 0; i < vertexCount; i++) {
    const base = o + i * vertexSize
    // Posición (3 floats), huesos (4 bytes), pesos (4 floats), normal (3 floats), UV (2 floats).
    positions[i * 3] = v.getFloat32(base, true)
    positions[i * 3 + 1] = v.getFloat32(base + 4, true)
    positions[i * 3 + 2] = v.getFloat32(base + 8, true)
    uvs[i * 2] = v.getFloat32(base + 44, true)
    uvs[i * 2 + 1] = v.getFloat32(base + 48, true)
  }
  if (!submeshes.length)
    submeshes.push({ name: 'base', startVertex: 0, vertexCount, startIndex: 0, indexCount })
  return { submeshes, indices, positions, uvs }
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

/** Textura principal de un material del .bin (la del muestreador difuso o el primero). */
function materialTexture(bin: Record<string, BinObject>, name: string): string | undefined {
  const m = bin[name] ?? Object.entries(bin).find(([k]) => lower(k) === lower(name))?.[1]
  const samplers = (m?.samplerValues ?? []) as { textureName?: string; texturePath?: string }[]
  const s =
    samplers.find((x) => /diffuse|main|color|base/i.test(x.textureName ?? '') && x.texturePath) ??
    samplers.find((x) => x.texturePath)
  return s?.texturePath
}

function readLook(bin: Record<string, BinObject>, key: string): SkinLook | null {
  const entry =
    bin[key] ?? Object.entries(bin).find(([k]) => lower(k) === lower(key))?.[1] ?? undefined
  const props = entry?.skinMeshProperties as BinObject | undefined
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

/**
 * El modelo de un aspecto (o croma). `alias` es el de Riot («Ahri») y `skinId` el id completo
 * (103014 → aspecto 14 de Ahri). Devuelve un grupo centrado con los pies en el suelo.
 */
export async function loadSkinModel(alias: string, skinId: number): Promise<Group> {
  const look = await skinLook(alias, skinId)
  const skn = parseSkn(await file(lower(look.skn)))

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

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(skn.positions, 3))
  geometry.setAttribute('uv', new BufferAttribute(skn.uvs, 2))
  geometry.setIndex(new BufferAttribute(skn.indices, 1))
  const visible = skn.submeshes.filter((s) => !look.hidden.has(lower(s.name)))
  const materials: Material[] = await Promise.all(
    visible.map(async (s) => {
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
  visible.forEach((s, i) => geometry.addGroup(s.startIndex, s.indexCount, i))

  const mesh = new Mesh(geometry, materials)
  // El juego usa el eje X al revés que three.js (como hace lol2gltf al convertir).
  mesh.scale.x = -1
  const group = new Group()
  group.add(mesh)
  return group
}
