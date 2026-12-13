import { Matrix4, Quaternion, Vector3 } from 'three'

/** Un hueso del esqueleto de LoL con su postura de referencia (bind). */
export interface SklJoint {
  name: string
  parent: number
  /** transformación global en la postura de referencia */
  bind: Matrix4
  /** su inversa (del espacio de la malla al del hueso) */
  inverseBind: Matrix4
}

export interface Skl {
  joints: SklJoint[]
  /** índice de hueso del .skn → índice en `joints` */
  influences: number[]
}

function cstring(buf: Uint8Array, at: number, max = 256): string {
  let s = ''
  for (let i = at; i < Math.min(buf.length, at + max); i++) {
    if (!buf[i]) break
    s += String.fromCharCode(buf[i])
  }
  return s
}

/** Formato actual (desde 2019): cabecera con desplazamientos y huesos de 100 bytes. */
function parseModern(buf: Uint8Array, v: DataView): Skl {
  const jointCount = v.getUint16(14, true)
  const influenceCount = v.getUint32(16, true)
  const jointsOffset = v.getInt32(20, true)
  const influencesOffset = v.getInt32(28, true)
  const joints: SklJoint[] = []
  const f = (o: number): number => v.getFloat32(o, true)
  for (let i = 0; i < jointCount; i++) {
    const o = jointsOffset + i * 100
    const parent = v.getInt16(o + 4, true)
    // localT 16..28, localS 28..40, localR 40..56, invBindT 56..68, invBindS 68..80, invBindR 80..96
    const t = new Vector3(f(o + 56), f(o + 60), f(o + 64))
    const s = new Vector3(f(o + 68), f(o + 72), f(o + 76))
    const q = new Quaternion(f(o + 80), f(o + 84), f(o + 88), f(o + 92)).normalize()
    const inverseBind = new Matrix4().compose(t, q, s)
    const nameAt = o + 96 + v.getInt32(o + 96, true)
    joints.push({
      name: cstring(buf, nameAt),
      parent,
      inverseBind,
      bind: inverseBind.clone().invert()
    })
  }
  const influences: number[] = []
  for (let i = 0; i < influenceCount; i++)
    influences.push(v.getUint16(influencesOffset + i * 2, true))
  return { joints, influences }
}

/** Formato antiguo «r3d2sklt»: matrices globales 3×4 y, en la versión 2, lista de influencias. */
function parseLegacy(buf: Uint8Array, v: DataView): Skl {
  const version = v.getUint32(8, true)
  const count = v.getUint32(16, true)
  let o = 20
  const joints: SklJoint[] = []
  for (let i = 0; i < count; i++) {
    const name = cstring(buf, o, 32)
    const parent = v.getInt32(o + 32, true)
    const m: number[] = []
    for (let k = 0; k < 12; k++) m.push(v.getFloat32(o + 40 + k * 4, true))
    const bind = new Matrix4().set(
      m[0], m[1], m[2], m[3],
      m[4], m[5], m[6], m[7],
      m[8], m[9], m[10], m[11],
      0, 0, 0, 1
    ) // prettier-ignore
    joints.push({ name, parent, bind, inverseBind: bind.clone().invert() })
    o += 88
  }
  let influences = joints.map((_, i) => i)
  if (version === 2) {
    const n = v.getUint32(o, true)
    influences = []
    for (let i = 0; i < n; i++) influences.push(v.getUint32(o + 4 + i * 4, true))
  }
  return { joints, influences }
}

export function parseSkl(buf: Uint8Array): Skl {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (buf.length > 8 && cstring(buf, 0, 8) === 'r3d2sklt') return parseLegacy(buf, v)
  if (buf.length > 64 && v.getUint32(4, true) === 0x22fd4fc3) return parseModern(buf, v)
  throw new Error('no es un .skl')
}
