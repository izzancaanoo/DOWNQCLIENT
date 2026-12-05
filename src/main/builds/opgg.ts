import { net } from 'electron'
import type { ChampionBuild, ChampionSummary } from '../../shared/types'
import type { LcuService } from '../lcu/service'
import type { Pos } from '../lcu/mock/util'
import type { BuildProvider } from './index'
import { parseCompact } from './compact'

/**
 * Builds de OP.GG a través de su servidor MCP oficial y público
 * (https://github.com/opgginc/opgg-mcp). No requiere clave.
 */
const ENDPOINT = 'https://mcp-api.op.gg/mcp'
const CLIENT_APP = 'DownQClient/1.0'
const TIMEOUT_MS = 15_000

const POSITION: Record<Pos, string> = {
  top: 'top',
  jungle: 'jungle',
  middle: 'mid',
  bottom: 'adc',
  utility: 'support'
}

const FIELDS = [
  'data.summary.average_stats.{win_rate,pick_rate,play}',
  'data.runes.{pick_rate,play,win,primary_page_id,primary_rune_ids[],secondary_page_id,secondary_rune_ids[],stat_mod_ids[]}',
  'data.summoner_spells.{ids[],pick_rate,play,win}',
  'data.starter_items.{ids[],pick_rate,play,win}',
  'data.boots.{ids[],pick_rate,play,win}',
  'data.core_items.{ids[],pick_rate,play,win}',
  'data.fourth_items[].{ids[],pick_rate,play,win}',
  'data.fifth_items[].{ids[],pick_rate,play,win}',
  'data.sixth_items[].{ids[],pick_rate,play,win}',
  'data.skill_masteries.{ids[],pick_rate,play,win}'
]

interface Pick {
  ids?: (number | string)[]
  pick_rate?: number
  play?: number
  win?: number
}
interface Analysis {
  data?: {
    summary?: { average_stats?: { win_rate?: number; pick_rate?: number; play?: number } }
    runes?: {
      primary_page_id?: number
      primary_rune_ids?: number[]
      secondary_page_id?: number
      secondary_rune_ids?: number[]
      stat_mod_ids?: number[]
      pick_rate?: number
      play?: number
      win?: number
    }
    summoner_spells?: Pick
    starter_items?: Pick
    boots?: Pick
    core_items?: Pick
    fourth_items?: Pick[]
    fifth_items?: Pick[]
    sixth_items?: Pick[]
    skill_masteries?: Pick
  }
}

/** «MonkeyKing» → «MONKEY_KING», «Kaisa» → «KAISA» (formato que espera OP.GG). */
export function opggChampionKey(alias: string): string {
  return alias
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9_]/g, '')
    .toUpperCase()
}

export class OpggProvider implements BuildProvider {
  readonly name = 'OP.GG'
  private session: string | null = null
  private seq = 1

  constructor(private readonly lcu: LcuService) {}

  async builds(championId: number, role: Pos): Promise<ChampionBuild[]> {
    const champs = await this.lcu.get<ChampionSummary[]>(
      '/lol-game-data/assets/v1/champion-summary.json'
    )
    const champ = champs.find((c) => c.id === championId)
    if (!champ) throw new Error('Campeón desconocido')
    const { text, url } = await this.callTool('lol_get_champion_analysis', {
      champion: opggChampionKey(champ.alias),
      position: POSITION[role],
      game_mode: 'ranked',
      client_app: CLIENT_APP,
      desired_output_fields: FIELDS
    })
    const parsed = parseCompact(text) as Analysis
    const d = parsed.data
    const r = d?.runes
    if (!d || !r?.primary_rune_ids?.length)
      throw new Error(`OP.GG no tiene datos de ${champ.name} en esa posición`)

    const nums = (p?: Pick): number[] =>
      (p?.ids ?? []).map(Number).filter((n) => Number.isFinite(n) && n > 0)
    // Build completa: los 3 objetos núcleo + el 4.º, 5.º y 6.º más jugados (6 con las botas).
    // El resto de opciones de esas posiciones son los situacionales.
    const boots = nums(d.boots)[0] ?? 0
    const core = nums(d.core_items).filter((id) => id !== boots)
    const slots = [d.fourth_items ?? [], d.fifth_items ?? [], d.sixth_items ?? []]
    const options = slots.map((list) =>
      [...list].sort((a, b) => (b.play ?? 0) - (a.play ?? 0)).flatMap(nums)
    )
    const target = boots ? 5 : 6
    for (const list of options) {
      const next = list.find((id) => !core.includes(id) && id !== boots)
      if (next && core.length < target) core.push(next)
    }
    for (const id of options.flat())
      if (core.length >= target) break
      else if (!core.includes(id) && id !== boots) core.push(id)
    const situational = options
      .flat()
      .filter((id, i, all) => !core.includes(id) && id !== boots && all.indexOf(id) === i)
      .slice(0, 6)
    const spells = nums(d.summoner_spells)
    const stats = d.summary?.average_stats

    return [
      {
        source: this.name,
        sample: false,
        championId,
        role,
        title: `${champ.name} · Más popular`,
        url,
        winRate: r.play ? (r.win ?? 0) / r.play : stats?.win_rate,
        pickRate: r.pick_rate ?? stats?.pick_rate,
        games: r.play ?? stats?.play,
        runes: {
          primaryStyleId: r.primary_page_id ?? 0,
          subStyleId: r.secondary_page_id ?? 0,
          selectedPerkIds: [
            ...(r.primary_rune_ids ?? []),
            ...(r.secondary_rune_ids ?? []),
            ...(r.stat_mod_ids ?? [])
          ]
        },
        spells: [spells[0] ?? 4, spells[1] ?? 14],
        items: {
          starter: nums(d.starter_items),
          core,
          boots,
          situational
        },
        skillOrder: (d.skill_masteries?.ids ?? []).map(String)
      }
    ]
  }

  // ───────────────────────── cliente MCP mínimo ─────────────────────────

  private async rpc(
    method: string,
    params: unknown,
    notify = false
  ): Promise<{ result?: unknown; error?: { message?: string } } | null> {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    try {
      const res = await net.fetch(ENDPOINT, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(this.session ? { 'mcp-session-id': this.session } : {})
        },
        body: JSON.stringify(
          notify
            ? { jsonrpc: '2.0', method, params }
            : { jsonrpc: '2.0', id: this.seq++, method, params }
        )
      })
      const sid = res.headers.get('mcp-session-id')
      if (sid) this.session = sid
      if (res.status === 404 || res.status === 400) {
        this.session = null
        throw new SessionError(`OP.GG respondió ${res.status}`)
      }
      if (!res.ok) throw new Error(`OP.GG respondió ${res.status}`)
      if (notify) return null
      const raw = await res.text()
      // Streamable HTTP puede responder en JSON o como evento SSE («data: {...}»).
      const json = raw.trimStart().startsWith('{')
        ? raw
        : (raw
            .split('\n')
            .find((l) => l.startsWith('data:'))
            ?.slice(5) ?? '{}')
      return JSON.parse(json)
    } catch (err) {
      if ((err as Error).name === 'AbortError')
        throw new Error('OP.GG no respondió a tiempo', { cause: err })
      throw err
    } finally {
      clearTimeout(t)
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.session) return
    await this.rpc('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'DownQ Client', version: '1.0.0' }
    })
    await this.rpc('notifications/initialized', {}, true).catch(() => {})
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    retry = true
  ): Promise<{ text: string; url?: string }> {
    await this.ensureSession()
    let res
    try {
      res = await this.rpc('tools/call', { name, arguments: args })
    } catch (err) {
      if (retry && err instanceof SessionError) return this.callTool(name, args, false)
      throw err
    }
    if (res?.error) throw new Error(res.error.message ?? 'Error de OP.GG')
    const content =
      (res?.result as { content?: { type: string; text?: string }[]; isError?: boolean }) ?? {}
    const texts = (content.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '')
    if (content.isError) throw new Error(texts[0] ?? 'Error de OP.GG')
    const url = texts.map((t) => /https?:\/\/op\.gg\/\S+/.exec(t)?.[0]).find(Boolean)
    const body = texts.find((t) => t.startsWith('class '))
    if (!body) throw new Error('Respuesta de OP.GG sin datos')
    return { text: body, url }
  }
}

class SessionError extends Error {}
