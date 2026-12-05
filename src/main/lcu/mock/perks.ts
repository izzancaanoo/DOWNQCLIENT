import type { RunePage } from '../../../shared/types'
import type { World } from './world'
import { fail, noContent, ok, route, type Res, type Route } from './util'

/** Páginas de runas del invocador simulado. */
export class PerksModule {
  private pages: RunePage[] = [
    page(
      1,
      'Precisión · Conquistador',
      8000,
      8400,
      [8010, 9111, 9104, 8299, 8444, 8242, 5005, 5008, 5011],
      true
    ),
    page(
      2,
      'Dominación · Electrocutar',
      8100,
      8300,
      [8112, 8139, 8140, 8135, 8345, 8347, 5008, 5008, 5011]
    ),
    page(
      3,
      'Brujería · Cometa arcano',
      8200,
      8300,
      [8229, 8226, 8210, 8237, 8345, 8347, 5008, 5008, 5011]
    ),
    page(
      4,
      'Valor · Garras del inmortal',
      8400,
      8000,
      [8437, 8446, 8444, 8451, 9111, 8299, 5005, 5008, 5011]
    )
  ]
  private nextId = 5

  constructor(private readonly w: World) {}

  routes(): Route[] {
    return [
      route('GET', '/lol-perks/v1/pages', () => ok(this.pages)),
      route('GET', '/lol-perks/v1/currentpage', () =>
        ok(this.pages.find((p) => p.current) ?? null)
      ),
      route('PUT', '/lol-perks/v1/currentpage', ({ body }) => this.setCurrent(Number(body))),
      route('POST', '/lol-perks/v1/pages', ({ body }) => this.create(body as Partial<RunePage>)),
      route('PUT', '/lol-perks/v1/pages/:id', ({ params, body }) =>
        this.update(Number(params[0]), body as Partial<RunePage>)
      ),
      route('DELETE', '/lol-perks/v1/pages/:id', ({ params }) => this.remove(Number(params[0])))
    ]
  }

  private emit(): void {
    this.w.emit('/lol-perks/v1/pages', this.pages)
    this.w.emit('/lol-perks/v1/currentpage', this.pages.find((p) => p.current) ?? null)
  }

  private setCurrent(id: number): Res {
    if (!this.pages.some((p) => p.id === id)) return fail(404, 'Página no encontrada')
    this.pages = this.pages.map((p) => ({ ...p, current: p.id === id }))
    this.emit()
    return noContent()
  }

  private create(body: Partial<RunePage>): Res {
    if (this.pages.length >= 20) return fail(400, 'Has alcanzado el máximo de páginas')
    const p = page(
      this.nextId++,
      body.name ?? 'Nueva página',
      body.primaryStyleId ?? 8000,
      body.subStyleId ?? 8100,
      body.selectedPerkIds ?? []
    )
    this.pages.push(p)
    if (body.current !== false)
      this.pages = this.pages.map((x) => ({ ...x, current: x.id === p.id }))
    this.emit()
    return ok(p)
  }

  private update(id: number, body: Partial<RunePage>): Res {
    const i = this.pages.findIndex((p) => p.id === id)
    if (i < 0) return fail(404, 'Página no encontrada')
    this.pages[i] = { ...this.pages[i], ...body, id }
    if (body.current) this.pages = this.pages.map((p) => ({ ...p, current: p.id === id }))
    this.emit()
    return ok(this.pages[i])
  }

  private remove(id: number): Res {
    const p = this.pages.find((x) => x.id === id)
    if (!p) return fail(404, 'Página no encontrada')
    this.pages = this.pages.filter((x) => x.id !== id)
    if (p.current && this.pages[0]) this.pages[0].current = true
    this.emit()
    return noContent()
  }
}

function page(
  id: number,
  name: string,
  primary: number,
  sub: number,
  perks: number[],
  current = false
): RunePage {
  return {
    id,
    name,
    isEditable: true,
    isDeletable: true,
    current,
    primaryStyleId: primary,
    subStyleId: sub,
    selectedPerkIds: perks
  }
}
