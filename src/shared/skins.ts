import type { CarouselSkin } from './types'

/** Aspecto tal y como lo manda la LCU: el cliente real usa `childSkins` y `ownership`. */
type RawSkin = Partial<CarouselSkin> & {
  childSkins?: RawSkin[]
  ownership?: { owned?: boolean }
  chromaPreviewPath?: string | null
  colors?: string[]
}

const owned = (s: RawSkin): boolean => Boolean(s.unlocked ?? s.ownership?.owned)

/** Pasa la lista de la LCU (real o demo) a un formato seguro para la interfaz. */
export function normalizeSkins(raw: unknown): CarouselSkin[] {
  if (!Array.isArray(raw)) return []
  return (raw as RawSkin[])
    .filter((s) => s && typeof s.id === 'number' && !s.disabled)
    .map((s) => ({
      id: s.id!,
      championId: s.championId ?? Math.floor(s.id! / 1000),
      name: s.name ?? '',
      unlocked: owned(s),
      splashPath: s.splashPath || undefined,
      chromas: (Array.isArray(s.chromas)
        ? s.chromas
        : Array.isArray(s.childSkins)
          ? s.childSkins
          : []
      )
        .filter((c) => c && typeof c.id === 'number' && !(c as RawSkin).disabled)
        .map((c) => ({
          id: c.id!,
          name: c.name ?? '',
          chromaPreviewPath: c.chromaPreviewPath ?? null,
          unlocked: owned(c as RawSkin),
          colors: Array.isArray(c.colors) ? c.colors : undefined
        }))
    }))
}
