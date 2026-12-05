/**
 * Parser del formato compacto que devuelve el servidor MCP de OP.GG:
 *
 *   class Data: summary,runes
 *   class Runes: id,primary_rune_ids
 *
 *   LolGetChampionAnalysis(Data(Summary(…),Runes(8112,[8112,8139])))
 *
 * Las cabeceras `class X: a,b` dan el nombre de cada argumento posicional. Si una clase
 * no tiene cabecera (p. ej. un tipo reutilizado), sus campos salen del campo padre.
 */

type Node = number | string | boolean | null | Node[] | { call: string; args: Node[] }

export function parseCompact(text: string): unknown {
  const lines = text.split('\n')
  const classes = new Map<string, string[]>()
  let i = 0
  for (; i < lines.length; i++) {
    const m = /^class (\w+): (.*)$/.exec(lines[i].trim())
    if (!m) break
    classes.set(
      m[1],
      m[2].split(',').map((s) => s.trim())
    )
  }
  const body = lines.slice(i).join('\n').trim()
  const node = new Reader(body).value()
  return toObject(node, classes)
}

class Reader {
  private i = 0
  constructor(private readonly s: string) {}

  private ws(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++
  }

  value(): Node {
    this.ws()
    const c = this.s[this.i]
    if (c === '[') return this.list()
    if (c === '"') return this.string()
    if (c === '-' || (c >= '0' && c <= '9')) return this.number()
    const m = /^[A-Za-z_]\w*/.exec(this.s.slice(this.i))
    if (!m) throw new Error(`Formato inesperado en la posición ${this.i}`)
    this.i += m[0].length
    this.ws()
    if (this.s[this.i] === '(') {
      this.i++
      return { call: m[0], args: this.items(')') }
    }
    if (m[0] === 'True' || m[0] === 'true') return true
    if (m[0] === 'False' || m[0] === 'false') return false
    return null
  }

  private items(close: string): Node[] {
    const out: Node[] = []
    this.ws()
    if (this.s[this.i] === close) {
      this.i++
      return out
    }
    for (;;) {
      out.push(this.value())
      this.ws()
      const c = this.s[this.i++]
      if (c === close) return out
      if (c !== ',') throw new Error(`Se esperaba «,» o «${close}» en la posición ${this.i - 1}`)
    }
  }

  private list(): Node[] {
    this.i++
    return this.items(']')
  }

  private string(): string {
    const start = this.i
    this.i++
    while (this.i < this.s.length && this.s[this.i] !== '"') {
      if (this.s[this.i] === '\\') this.i++
      this.i++
    }
    this.i++
    return JSON.parse(this.s.slice(start, this.i)) as string
  }

  private number(): number {
    const m = /^-?\d+(\.\d+)?([eE][-+]?\d+)?/.exec(this.s.slice(this.i))
    if (!m) throw new Error(`Número no válido en la posición ${this.i}`)
    this.i += m[0].length
    return Number(m[0])
  }
}

function toObject(node: Node, classes: Map<string, string[]>): unknown {
  if (Array.isArray(node)) return node.map((n) => toObject(n, classes))
  if (node && typeof node === 'object') {
    const fields = classes.get(node.call)
    if (!fields) return node.args.map((n) => toObject(n, classes))
    const obj: Record<string, unknown> = {}
    fields.forEach((f, k) => (obj[f] = toObject(node.args[k] ?? null, classes)))
    return obj
  }
  return node
}
