import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import { shell } from 'electron'
import type { MediaCommand, MediaState, MusicLink } from '../shared/types'
import { log } from './log'

/**
 * Control de Spotify / YouTube Music.
 *
 * Usa el control multimedia de Windows (el mismo que manejan las teclas ▶/⏭ del teclado y el
 * panel de volumen de Windows): no hace falta iniciar sesión, ni Spotify Premium, ni claves de
 * desarrollador. Un proceso de PowerShell lee qué suena y recibe las órdenes por stdin.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' })[0]
function Await($op, [Type]$type) {
  $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $t.Wait(3000)
  if ($t.IsCompleted) { $t.Result } else { $null }
}
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
if (-not $mgr) { [Console]::Out.WriteLine('{"error":"sin control multimedia"}'); exit 1 }

$source = ''
# [Console]::In.ReadLineAsync() bloquea en Windows PowerShell: se lee la entrada con un StreamReader propio.
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
$last = ''
$artKey = $null

function Pick {
  $all = @($mgr.GetSessions())
  $c = @()
  if ($source -eq 'spotify') { $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'spotify' }) }
  elseif ($source -eq 'ytmusic') {
    $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'youtube|cinhimbnkkaeohfgghhklpknlkffjgod' })
    if (-not $c.Count) { $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'chrome|msedge|firefox|opera|brave|vivaldi' }) }
  }
  $playing = @($c | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' })
  if ($playing.Count) { return $playing[0] }
  if ($c.Count) { return $c[0] }
  return $null
}

while ($true) {
  while ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) { exit 0 }
    $pending = $stdin.ReadLineAsync()
    $parts = $line.Trim().Split(' ')
    if ($parts[0] -eq 'source') { $source = $parts[1]; $last = ''; $artKey = $null }
    else {
      $s = Pick
      if ($s) {
        switch ($parts[0]) {
          'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
          'next' { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
          'prev' { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
        }
      }
    }
  }

  $state = [ordered]@{ active = $false; apps = @($mgr.GetSessions() | ForEach-Object { $_.SourceAppUserModelId }) }
  $s = Pick
  if ($s) {
    $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $tl = $s.GetTimelineProperties()
    $key = "$($p.Title)|$($p.Artist)|$($p.AlbumTitle)"
    if ($p -and $key -ne $artKey) {
      $artKey = $key
      $art = $null
      if ($p.Thumbnail) {
        $st = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if ($st) {
          $type = if ($st.ContentType) { $st.ContentType } else { 'image/jpeg' }
          $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st)
          $ms = New-Object System.IO.MemoryStream
          $net.CopyTo($ms)
          $art = "data:$type;base64," + [Convert]::ToBase64String($ms.ToArray())
          $net.Dispose(); $ms.Dispose()
        }
      }
      [Console]::Out.WriteLine((@{ artwork = $art } | ConvertTo-Json -Compress))
    }
    $state = [ordered]@{
      active = $true
      playing = ($s.GetPlaybackInfo().PlaybackStatus -eq 'Playing')
      title = "$($p.Title)"
      artist = "$($p.Artist)"
      album = "$($p.AlbumTitle)"
      position = [double]$tl.Position.TotalSeconds
      duration = [double]($tl.EndTime - $tl.StartTime).TotalSeconds
      updatedAt = [double]$tl.LastUpdatedTime.ToUnixTimeMilliseconds()
    }
  }
  $json = $state | ConvertTo-Json -Compress
  if ($json -ne $last) { $last = $json; [Console]::Out.WriteLine($json) }
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 400
}
`

const EMPTY: MediaState = {
  active: false,
  playing: false,
  title: '',
  artist: '',
  album: '',
  artwork: null,
  position: 0,
  duration: 0,
  updatedAt: 0
}

export class MediaBridge extends EventEmitter {
  state: MediaState | null = null
  private source: MusicLink | null = null
  private ps: ChildProcessWithoutNullStreams | null = null
  private artwork: string | null = null
  private failures = 0
  private lastApps = ''
  private bad = 0
  private sim: Simulated | null = null

  /** En Linux/Mac (desarrollo) no hay control multimedia de Windows: se simula. */
  private get simulated(): boolean {
    return process.platform !== 'win32'
  }

  link(source: MusicLink | null): void {
    if (source === this.source) return
    this.source = source
    this.artwork = null
    if (!source) {
      this.stop()
      this.source = null
      this.emitState(null)
      return
    }
    this.emitState({ ...EMPTY })
    if (this.simulated) {
      this.sim ??= new Simulated((s) => this.emitState(s))
      return
    }
    this.failures = 0
    this.lastApps = ''
    log('música', `vinculado ${source}`)
    this.ensure()
    this.write(`source ${source}`)
  }

  command(cmd: MediaCommand): void {
    if (!this.source) return
    if (this.sim) return this.sim.command(cmd)
    this.write(cmd)
  }

  open(source: MusicLink): void {
    if (source === 'spotify')
      shell.openExternal('spotify:').catch(() => shell.openExternal('https://open.spotify.com'))
    else void shell.openExternal('https://music.youtube.com')
  }

  stop(): void {
    this.source = null
    this.sim?.stop()
    this.sim = null
    if (this.ps) {
      this.ps.removeAllListeners()
      this.ps.kill()
      this.ps = null
    }
  }

  private emitState(s: MediaState | null): void {
    this.state = s
    this.emit('state', s)
  }

  private write(line: string): void {
    try {
      this.ps?.stdin.write(`${line}\n`)
    } catch {
      /* el proceso se está cerrando */
    }
  }

  private ensure(): void {
    if (this.ps) return
    const ps = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        Buffer.from(SCRIPT, 'utf16le').toString('base64')
      ],
      { windowsHide: true }
    )
    this.ps = ps
    ps.stdin.on('error', () => {})
    let buf = ''
    ps.stdout.setEncoding('utf8')
    ps.stdout.on('data', (chunk: string) => {
      buf += chunk
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (line) this.onLine(line)
      }
    })
    let errors = 0
    ps.stderr.on('data', (d: Buffer) => {
      if (errors++ < 5) log('música', 'powershell', d.toString().slice(0, 300))
    })
    ps.on('error', (err) => log('música', 'no se pudo abrir powershell', err.message))
    ps.on('exit', (code) => {
      if (this.ps !== ps) return
      this.ps = null
      log('música', `el lector se cerró (${code})`)
      // Se reintenta unas pocas veces (p. ej. si Windows tardó en responder).
      if (this.source && ++this.failures <= 3) {
        setTimeout(() => {
          if (!this.source || this.ps) return
          this.ensure()
          this.write(`source ${this.source}`)
        }, 2000 * this.failures)
      }
    })
  }

  private onLine(line: string): void {
    let d: Record<string, unknown>
    try {
      d = JSON.parse(line.replace(/^\uFEFF/, ''))
    } catch {
      if (this.bad++ < 5) log('música', 'salida no reconocida', line.slice(0, 200))
      return
    }
    if (typeof d['error'] === 'string') {
      log('música', d['error'])
      return
    }
    if ('artwork' in d) {
      this.artwork = (d['artwork'] as string | null) ?? null
      if (this.state) this.emitState({ ...this.state, artwork: this.artwork })
      return
    }
    this.failures = 0
    // Diagnóstico: qué apps ve Windows cuando no encuentra la elegida.
    const apps = Array.isArray(d['apps']) ? d['apps'].join(', ') : ''
    if (!d['active'] && apps !== this.lastApps) {
      this.lastApps = apps
      log('música', `no suena ${this.source}; apps con sonido en Windows: ${apps || 'ninguna'}`)
    }
    if (d['active'] && this.state && !this.state.active)
      log('música', `detectado: ${String(d['title'])} · ${String(d['artist'])}`)
    delete d['apps']
    this.emitState({ ...EMPTY, ...(d as Partial<MediaState>), artwork: this.artwork })
  }
}

/** Reproductor de mentira para probar la interfaz fuera de Windows. */
class Simulated {
  private songs = [
    { title: 'Neon Rift', artist: 'Lumen Valley', album: 'Night Queue', duration: 192 },
    { title: 'Baron Pit', artist: 'The Wardens', album: 'River Fights', duration: 218 },
    { title: 'Last Hit', artist: 'Minion Wave', album: 'Farm Simulator', duration: 174 }
  ]
  private i = 0
  private playing = true
  private position = 0
  private at = Date.now()
  private timer: NodeJS.Timeout

  constructor(private readonly emit: (s: MediaState) => void) {
    this.timer = setInterval(() => {
      if (this.now() >= this.songs[this.i].duration) this.go(1)
    }, 1000)
    this.push()
  }

  command(cmd: MediaCommand): void {
    if (cmd === 'toggle') {
      this.position = this.now()
      this.at = Date.now()
      this.playing = !this.playing
      this.push()
    } else this.go(cmd === 'next' ? 1 : -1)
  }

  stop(): void {
    clearInterval(this.timer)
  }

  private now(): number {
    return this.position + (this.playing ? (Date.now() - this.at) / 1000 : 0)
  }

  private go(step: number): void {
    this.i = (this.i + step + this.songs.length) % this.songs.length
    this.position = 0
    this.at = Date.now()
    this.playing = true
    this.push()
  }

  private push(): void {
    this.emit({
      ...this.songs[this.i],
      active: true,
      playing: this.playing,
      artwork: null,
      position: this.position,
      updatedAt: this.at
    })
  }
}
