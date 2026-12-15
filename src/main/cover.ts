import { nativeImage, net } from 'electron'
import { log } from './log'

/**
 * Carátulas de Spotify.
 *
 * La que Spotify da al control multimedia de Windows lleva una franja negra abajo con su logo
 * («Spotify») que tapa parte de la portada. Por eso se busca la portada limpia por título y
 * artista (buscador público de iTunes, sin claves) y, si no aparece, se recorta esa franja de la
 * que da Windows.
 */

const found = new Map<string, Promise<string | null>>()

/** «Canción (feat. X) - Remastered 2011» → «cancion». */
function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\s-\s.*$/, '')
    .replace(/[^a-z0-9]/g, '')
}

const firstArtist = (a: string): string => norm(a.split(/,|&|\sfeat\.?\s|\sft\.?\s|\sx\s/i)[0] ?? a)

interface ItunesSong {
  trackName?: string
  artistName?: string
  artworkUrl100?: string
}

async function lookup(title: string, artist: string): Promise<string | null> {
  const term = `${artist.split(',')[0]} ${title.replace(/\s-\s.*$/, '')}`.trim()
  const res = await net.fetch(
    `https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${encodeURIComponent(term)}`
  )
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const songs = ((await res.json()) as { results?: ItunesSong[] }).results ?? []
  const t = norm(title)
  const a = firstArtist(artist)
  const byArtist = songs.filter((s) => s.artworkUrl100 && a && norm(s.artistName ?? '').includes(a))
  const hit =
    byArtist.find((s) => norm(s.trackName ?? '') === t) ??
    byArtist.find((s) => {
      const n = norm(s.trackName ?? '')
      return !!n && !!t && (n.startsWith(t) || t.startsWith(n))
    })
  if (!hit?.artworkUrl100) return null
  const img = await net.fetch(hit.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.'))
  if (!img.ok) throw new Error(`carátula HTTP ${img.status}`)
  const type = img.headers.get('content-type') || 'image/jpeg'
  const data = Buffer.from(await img.arrayBuffer())
  return `data:${type};base64,${data.toString('base64')}`
}

/** La portada limpia de una canción (data: URL), o null si no se encuentra. */
export function cleanCover(title: string, artist: string): Promise<string | null> {
  const key = `${title}|${artist}`
  let p = found.get(key)
  if (p) return p
  p = lookup(title, artist).catch((err: unknown) => {
    log('música', 'sin portada online', (err as Error).message)
    found.delete(key) // sin red: se vuelve a intentar con la próxima canción
    return null
  })
  found.set(key, p)
  if (found.size > 60) found.delete(found.keys().next().value as string)
  return p
}

/**
 * Quita la franja de abajo con el logo de Spotify de su carátula, y deja la portada cuadrada.
 * Si no ve la franja, la devuelve tal cual.
 */
export function cropSpotifyBand(dataUrl: string): string {
  try {
    const img = nativeImage.createFromDataURL(dataUrl)
    const { width: W, height: H } = img.getSize()
    if (W < 32 || H < 32) return dataUrl
    const px = img.toBitmap() // BGRA
    const row = (y: number): { dark: number; bright: number } => {
      let dark = 0
      let bright = 0
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4
        const max = Math.max(px[o], px[o + 1], px[o + 2])
        if (max < 60) dark++
        else if (max > 150) bright++
      }
      return { dark: dark / W, bright }
    }
    // Filas casi negras desde abajo (el logo ocupa poco de cada fila).
    let top = H
    let bright = 0
    for (let y = H - 1; y >= Math.floor(H * 0.65); y--) {
      const r = row(y)
      if (r.dark < 0.6) break
      top = y
      bright += r.bright
    }
    const band = H - top
    // Una franja de verdad: lo bastante alta y con el logo dentro (no una portada oscura).
    if (band < H * 0.06 || bright < W * band * 0.002) return dataUrl
    const side = Math.min(W, top)
    const x = Math.floor((W - side) / 2)
    const y = Math.floor((top - side) / 2)
    return img.crop({ x, y, width: side, height: side }).toDataURL()
  } catch {
    return dataUrl
  }
}
