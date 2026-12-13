import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Credentials } from './http'

/** Rutas típicas de instalación; la primera que tenga lockfile gana. */
const DEFAULT_INSTALL_DIRS = [
  'C:\\Riot Games\\League of Legends',
  'D:\\Riot Games\\League of Legends',
  'C:\\Program Files\\Riot Games\\League of Legends',
  'C:\\Program Files (x86)\\Riot Games\\League of Legends'
]

/** Directorio detectado a partir del proceso, para no lanzar PowerShell cada vez. */
let knownInstallDir: string | null = null

/** Formato del lockfile: `LeagueClient:<pid>:<port>:<password>:<protocol>` */
export function parseLockfile(content: string): Credentials | null {
  const parts = content.trim().split(':')
  if (parts.length < 5) return null
  const [, pid, port, password] = parts
  const portNum = Number(port)
  if (!portNum || !password) return null
  return { pid: Number(pid), port: portNum, password }
}

/** Carpeta de instalación de LoL (la del lockfile que funcionó o la del proceso). */
let lockfileDir: string | null = null
export function leagueInstallDir(): string | null {
  return knownInstallDir ?? lockfileDir
}

async function fromLockfile(dir: string): Promise<Credentials | null> {
  try {
    const creds = parseLockfile(await readFile(join(dir, 'lockfile'), 'utf8'))
    if (creds) lockfileDir = dir
    return creds
  } catch {
    return null
  }
}

/** Lee la línea de comandos de LeagueClientUx.exe (contiene puerto y token). */
function fromProcess(): Promise<Credentials | null> {
  if (process.platform !== 'win32') return Promise.resolve(null)
  const script =
    'Get-CimInstance Win32_Process -Filter "Name=\'LeagueClientUx.exe\'" | Select-Object -ExpandProperty CommandLine'
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 6000 },
      (err, stdout) => {
        if (err || !stdout) return resolve(null)
        const port = /--app-port=(\d+)/.exec(stdout)?.[1]
        const password = /--remoting-auth-token=([\w-]+)/.exec(stdout)?.[1]
        const pid = /--app-pid=(\d+)/.exec(stdout)?.[1]
        const dir = /--install-directory=([^"]+?)"?\s--/.exec(stdout)?.[1]
        if (dir) knownInstallDir = dir.replace(/\//g, '\\')
        if (!port || !password) return resolve(null)
        resolve({ port: Number(port), password, pid: pid ? Number(pid) : undefined })
      }
    )
  })
}

/**
 * Busca las credenciales de la LCU: primero lockfiles conocidos (barato),
 * después la línea de comandos del proceso del cliente.
 */
export async function findCredentials(extraDirs: string[] = []): Promise<Credentials | null> {
  const dirs = [
    ...extraDirs,
    ...(knownInstallDir ? [knownInstallDir] : []),
    ...DEFAULT_INSTALL_DIRS
  ]
  for (const dir of dirs) {
    const creds = await fromLockfile(dir)
    if (creds) return creds
  }
  return fromProcess()
}
