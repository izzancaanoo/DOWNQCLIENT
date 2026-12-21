import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import { shell } from 'electron'
import type { MediaCommand, MediaState, MusicLink } from '../shared/types'
import { cleanCover, cropSpotifyBand } from './cover'
import { log } from './log'
import { Mpris, mprisAvailable } from './mpris'

/**
 * Control de la música: Spotify, YouTube Music o cualquier reproductor ('any').
 *
 * En Windows usa el control multimedia del sistema (el mismo que manejan las teclas ▶/⏭ del
 * teclado y el panel de volumen de Windows): no hace falta iniciar sesión, ni Spotify Premium, ni
 * claves de desarrollador. Un proceso de PowerShell lee qué suena y recibe las órdenes por stdin.
 * En Linux usa MPRIS (ver mpris.ts), que también lo implementan casi todos los reproductores.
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
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asStreamForRead = ([System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 })[0]
$dataReaderNew = ([Windows.Storage.Streams.DataReader].GetConstructors() | Where-Object { $_.GetParameters().Count -eq 1 })[0]
# Una imagen a medias (la app aún la está escribiendo) sale cortada: se espera a tenerla entera.
function Complete([byte[]]$b) {
  if (-not $b -or $b.Length -lt 8) { return $false }
  if ($b[0] -eq 0xFF -and $b[1] -eq 0xD8) {
    for ($i = $b.Length - 1; $i -ge [math]::Max(1, $b.Length - 256); $i--) {
      if ($b[$i] -eq 0xD9 -and $b[$i - 1] -eq 0xFF) { return $true }
    }
    return $false
  }
  if ($b[0] -eq 0x89 -and $b[1] -eq 0x50) {
    $tail = [System.Text.Encoding]::ASCII.GetString($b, [math]::Max(0, $b.Length - 16), [math]::Min(16, $b.Length))
    return $tail.Contains('IEND')
  }
  return $true
}
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
if (-not $mgr) { [Console]::Out.WriteLine('{"error":"sin control multimedia"}'); exit 1 }

# Volumen por aplicación (el mismo que el mezclador de volumen de Windows).
$volumeOk = $false
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DqMMDeviceEnumerator {}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqIMMDeviceEnumerator { int NotImpl1(); [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out DqIMMDevice ppDevice); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqIMMDevice { [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqIAudioSessionManager2 { int NotImpl1(); int NotImpl2(); [PreserveSig] int GetSessionEnumerator(out DqIAudioSessionEnumerator SessionEnum); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqIAudioSessionEnumerator { [PreserveSig] int GetCount(out int SessionCount); [PreserveSig] int GetSession(int SessionCount, out DqIAudioSessionControl2 Session); }
[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqIAudioSessionControl2 {
  int N0(); int N1(); int N2(); int N3(); int N4(); int N5(); int N6(); int N7(); int N8();
  int N9(); int N10(); [PreserveSig] int GetProcessId(out uint pRetVal);
}
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DqISimpleAudioVolume { [PreserveSig] int SetMasterVolume(float fLevel, ref Guid EventContext); [PreserveSig] int GetMasterVolume(out float pfLevel); }
public static class DqAppVolume {
  static List<DqISimpleAudioVolume> Find(string csv) {
    var names = new HashSet<string>(csv.ToLowerInvariant().Split(','));
    var list = new List<DqISimpleAudioVolume>();
    var en = (DqIMMDeviceEnumerator)(new DqMMDeviceEnumerator());
    DqIMMDevice dev;
    if (en.GetDefaultAudioEndpoint(0, 1, out dev) != 0) return list;
    Guid iid = typeof(DqIAudioSessionManager2).GUID;
    object o;
    if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return list;
    var mgr = (DqIAudioSessionManager2)o;
    DqIAudioSessionEnumerator se;
    if (mgr.GetSessionEnumerator(out se) != 0) return list;
    int n; se.GetCount(out n);
    for (int i = 0; i < n; i++) {
      DqIAudioSessionControl2 ctl;
      if (se.GetSession(i, out ctl) != 0 || ctl == null) continue;
      uint pid; ctl.GetProcessId(out pid);
      string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); } catch {}
      if (names.Contains(name)) list.Add((DqISimpleAudioVolume)ctl);
    }
    return list;
  }
  public static float Get(string csv) {
    foreach (var v in Find(csv)) { float f; if (v.GetMasterVolume(out f) == 0) return f; }
    return -1;
  }
  public static void Set(string csv, float level) {
    Guid g = Guid.Empty;
    foreach (var v in Find(csv)) v.SetMasterVolume(Math.Max(0f, Math.Min(1f, level)), ref g);
  }
}
'@
  $volumeOk = $true
} catch { [Console]::Out.WriteLine('{"error":"sin control de volumen"}') }

# Nombre del proceso a partir del identificador de la app (p. ej. «Spotify.exe», «SpotifyAB.SpotifyMusic_x!Spotify», «Chrome»).
function ProcOf($id) {
  if (-not $id) { return '' }
  if ($id -match '308046B0AF4A39CB') { return 'firefox' }
  $n = ($id -split '!')[-1]
  $n = ($n -split '\\')[-1]
  return ($n -replace '\.exe$', '').ToLowerInvariant()
}

function Procs {
  if ($source -eq 'spotify') { return 'spotify' }
  if ($source -eq 'any') { return (ProcOf $curApp) }
  return 'youtube music,youtube-music,ytmusic,chrome,msedge,firefox,opera,brave,vivaldi'
}

$source = ''
# [Console]::In.ReadLineAsync() bloquea en Windows PowerShell: se lee la entrada con un StreamReader propio.
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
$last = ''
$artKey = $null
$artTries = 0
$volume = $null
$tick = 0
$curApp = ''

function Pick {
  $all = @($mgr.GetSessions())
  $c = @()
  if ($source -eq 'spotify') { $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'spotify' }) }
  elseif ($source -eq 'ytmusic') {
    $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'youtube|cinhimbnkkaeohfgghhklpknlkffjgod' })
    if (-not $c.Count) { $c = @($all | Where-Object { $_.SourceAppUserModelId -match 'chrome|msedge|firefox|opera|brave|vivaldi' }) }
  }
  elseif ($source -eq 'any') {
    # Cualquier app que use el control multimedia de Windows (clientes alternativos de Spotify,
    # reproductores, navegadores…), menos el propio cliente.
    $c = @($all | Where-Object { $_.SourceAppUserModelId -notmatch 'gg\.downq\.client|electron' })
  }
  $playing = @($c | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' })
  if ($playing.Count) { return $playing[0] }
  if ($source -eq 'any') {
    # Sin nada sonando: la que Windows considera actual (la última que sonó).
    $cur = $mgr.GetCurrentSession()
    if ($cur -and $cur.SourceAppUserModelId -notmatch 'gg\.downq\.client|electron') { return $cur }
  }
  if ($c.Count) { return $c[0] }
  return $null
}

while ($true) {
  while ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) { exit 0 }
    $pending = $stdin.ReadLineAsync()
    $parts = $line.Trim().Split(' ')
    if ($parts[0] -eq 'source') { $source = $parts[1]; $last = ''; $artKey = $null; $artTries = 0; $volume = $null }
    elseif ($parts[0] -eq 'volume') {
      if ($volumeOk) {
        $lvl = [double]::Parse($parts[1], [System.Globalization.CultureInfo]::InvariantCulture)
        [DqAppVolume]::Set((Procs), [float]$lvl)
        $volume = $lvl
      }
    }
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
    if ($s.SourceAppUserModelId -ne $curApp) { $curApp = "$($s.SourceAppUserModelId)"; $volume = $null }
    $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $tl = $s.GetTimelineProperties()
    $key = "$($p.Title)|$($p.Artist)|$($p.AlbumTitle)"
    if ($p -and $key -ne $artKey) { $artKey = $key; $artTries = 0; $artDone = $false }
    # La carátula a veces tarda en estar lista: se reintenta durante unos 15 s por canción.
    if ($p -and -not $artDone -and $artTries -lt 12 -and ($tick % 3 -eq 0)) {
      $artTries++
      $art = $null
      $why = ''
      if (-not $p.Thumbnail) { $why = 'la app no da carátula' }
      else {
        $st = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if (-not $st) { $why = 'no se pudo abrir la carátula' }
        else {
          $type = if ($st.ContentType) { $st.ContentType } else { 'image/jpeg' }
          # PowerShell 5 no ve los métodos de interfaz de los objetos de Windows (__ComObject):
          # se llaman por reflexión, que sí hace la conversión (igual que Await con AsTask).
          # Forma 1: como flujo de .NET
          try {
            $net = $asStreamForRead.Invoke($null, @($st))
            $ms = New-Object System.IO.MemoryStream
            $net.CopyTo($ms)
            $bytes = $ms.ToArray()
            if (Complete $bytes) { $art = "data:$type;base64," + [Convert]::ToBase64String($bytes) }
            elseif ($ms.Length -gt 0) { $why = 'carátula a medias' }
            $ms.Dispose()
          } catch { $why = "flujo: $($_.Exception.Message)" }
          # Forma 2: con DataReader de Windows (si la primera falla)
          if (-not $art) {
            try {
              $size = [uint32]$st.Size
              if (-not $size) { $size = [uint32]4194304 }
              $dr = $dataReaderNew.Invoke(@($st))
              $got = Await ($dr.LoadAsync($size)) ([uint32])
              if ($got -gt 0) {
                $bytes = New-Object byte[] $got
                $dr.ReadBytes($bytes)
                if (Complete $bytes) { $art = "data:$type;base64," + [Convert]::ToBase64String($bytes) }
                else { $why = "$why · carátula a medias" }
              }
            } catch { $why = "$why · lector: $($_.Exception.Message)" }
          }
        }
      }
      if ($art -or $artTries -ge 12) {
        $artDone = $true
        if (-not $art) { [Console]::Out.WriteLine((@{ artError = $why } | ConvertTo-Json -Compress)) }
        [Console]::Out.WriteLine((@{ artwork = $art; app = $curApp } | ConvertTo-Json -Compress))
      }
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
      volume = $volume
      app = $curApp
    }
  }
  # Volumen de la app cada ~2 s (por si lo cambias desde Windows o desde la propia app).
  $tick++
  if ($volumeOk -and $source -and ($tick % 5 -eq 0)) {
    $v = [DqAppVolume]::Get((Procs))
    if ($v -ge 0) { $volume = [math]::Round([double]$v, 2) }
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
  updatedAt: 0,
  volume: null
}

export class MediaBridge extends EventEmitter {
  state: MediaState | null = null
  private source: MusicLink | null = null
  private ps: ChildProcessWithoutNullStreams | null = null
  /** la carátula que da Windows (en Spotify, ya sin la franja del logo) */
  private artwork: string | null = null
  /** la portada limpia buscada por título y artista (solo Spotify) */
  private cover: { key: string; art: string | null } | null = null
  private songKey = ''
  private failures = 0
  private lastApps = ''
  private bad = 0
  private sim: Simulated | Mpris | null = null
  /** identificador de la app que suena (AUMID de Windows) */
  private rawApp = ''

  /** Sin control multimedia de Windows ni MPRIS (Mac, o Linux sin busctl): se simula. */
  private get simulated(): boolean {
    return process.platform !== 'win32'
  }

  /** ¿La app que suena es el Spotify oficial? (su carátula trae la franja del logo) */
  private get isSpotify(): boolean {
    return this.source === 'spotify' || (this.source === 'any' && /spotify/i.test(this.rawApp))
  }

  /** el reproductor elegido en Ajustes → Tu música (null si ninguno) */
  get linked(): MusicLink | null {
    return this.source
  }

  link(source: MusicLink | null): void {
    if (source === this.source) return
    this.source = source
    this.artwork = null
    this.cover = null
    this.songKey = ''
    if (!source) {
      this.stop()
      this.source = null
      this.emitState(null)
      return
    }
    this.emitState({ ...EMPTY })
    if (this.simulated) {
      this.sim?.stop()
      this.sim =
        process.platform === 'linux' && mprisAvailable()
          ? new Mpris(source, (s) => this.emitState(s))
          : new Simulated((s) => this.emitState(s))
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

  /** Volumen de la app de música (0–1), en el mezclador de Windows. */
  setVolume(level: number): void {
    if (!this.source || !Number.isFinite(level)) return
    const v = Math.max(0, Math.min(1, level))
    if (this.sim) return this.sim.setVolume(v)
    this.write(`volume ${v.toFixed(2)}`)
    if (this.state) this.emitState({ ...this.state, volume: v })
  }

  open(source: MusicLink): void {
    if (source === 'any') return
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
    if (typeof d['artError'] === 'string') {
      log('música', `sin carátula: ${d['artError'] || 'motivo desconocido'}`)
      return
    }
    if ('artwork' in d) {
      if (typeof d['app'] === 'string') this.rawApp = d['app']
      const art = (d['artwork'] as string | null) ?? null
      this.artwork = art && this.isSpotify ? cropSpotifyBand(art) : art
      if (this.state) this.emitState({ ...this.state, artwork: this.shownArtwork() })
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
    if (typeof d['app'] === 'string') {
      this.rawApp = d['app']
      d['app'] = appLabel(d['app'])
    }
    if (d['active'] && this.isSpotify)
      this.findCover(String(d['title'] ?? ''), String(d['artist'] ?? ''))
    this.emitState({ ...EMPTY, ...(d as Partial<MediaState>), artwork: this.shownArtwork() })
  }

  /** La portada limpia si ya está la de esta canción; si no, la de Windows. */
  private shownArtwork(): string | null {
    return (this.cover?.key === this.songKey && this.cover.art) || this.artwork
  }

  private findCover(title: string, artist: string): void {
    const key = `${title}|${artist}`
    if (!title || key === this.songKey) return
    this.songKey = key
    void cleanCover(title, artist).then((art) => {
      if (this.songKey !== key || !this.isSpotify) return
      this.cover = { key, art }
      if (art && this.state) this.emitState({ ...this.state, artwork: art })
    })
  }
}

/** Nombre legible de la app a partir de su identificador en Windows (AUMID). */
const KNOWN_APPS: [RegExp, string][] = [
  [/spotify/i, 'Spotify'],
  [/cinhimbnkkaeohfgghhklpknlkffjgod|youtube ?music|ytmusic/i, 'YouTube Music'],
  [/308046B0AF4A39CB|firefox/i, 'Firefox'],
  [/msedge/i, 'Edge'],
  [/chrome/i, 'Chrome'],
  [/brave/i, 'Brave'],
  [/opera/i, 'Opera'],
  [/vivaldi/i, 'Vivaldi'],
  [/zunemusic|groove/i, 'Reproductor multimedia'],
  [/vlc/i, 'VLC'],
  [/foobar/i, 'foobar2000'],
  [/musicbee/i, 'MusicBee'],
  [/aimp/i, 'AIMP'],
  [/itunes|applemusic/i, 'Apple Music'],
  [/tidal/i, 'TIDAL'],
  [/deezer/i, 'Deezer'],
  [/soundcloud/i, 'SoundCloud'],
  [/amazon/i, 'Amazon Music']
]

export function appLabel(id: string): string {
  if (!id) return ''
  for (const [re, name] of KNOWN_APPS) if (re.test(id)) return name
  let n = id.split('!').pop() ?? id
  n = n.split('\\').pop() ?? n
  n = n.replace(/\.exe$/i, '')
  n = (n.split('.').pop() ?? n).replace(/[_-]+/g, ' ').trim()
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''
}

/** Reproductor de mentira para probar la interfaz fuera de Windows. */
class Simulated {
  private songs = [
    { title: 'Neon Rift', artist: 'Lumen Valley', album: 'Night Queue', duration: 192 },
    { title: 'Baron Pit', artist: 'The Wardens', album: 'River Fights', duration: 218 },
    { title: 'Last Hit', artist: 'Minion Wave', album: 'Farm Simulator', duration: 174 }
  ]
  private i = 0
  private volume = 0.7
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

  setVolume(v: number): void {
    this.volume = v
    this.push()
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
      artwork: cover(this.songs[this.i].title, this.i),
      position: this.position,
      updatedAt: this.at,
      volume: this.volume
    })
  }
}

/** Carátula de ejemplo (SVG) para el reproductor simulado. */
function cover(title: string, i: number): string {
  const hues = [280, 200, 20]
  const h = hues[i % hues.length]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,55%)"/><stop offset="1" stop-color="hsl(${h + 60},60%,18%)"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="84" cy="36" r="22" fill="hsla(${h + 30},90%,80%,0.35)"/><text x="10" y="108" font-family="sans-serif" font-size="13" font-weight="700" fill="white">${title}</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
