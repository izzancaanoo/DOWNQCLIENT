import { app } from 'electron'
import { appendFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Registro de diagnóstico en `downq.log` (carpeta de datos de la app; en Windows,
 * %APPDATA%\DownQ Client). Se vacía al pasar de 1 MB.
 */
let file: string | null = null
let queue = Promise.resolve()

export function logFile(): string {
  file ??= join(app.getPath('userData'), 'downq.log')
  return file
}

export function log(...parts: unknown[]): void {
  const line = `[${new Date().toISOString()}] ${parts
    .map((p) => (typeof p === 'string' ? p : p instanceof Error ? p.message : JSON.stringify(p)))
    .join(' ')}\n`
  queue = queue
    .then(async () => {
      const f = logFile()
      const size = await stat(f)
        .then((s) => s.size)
        .catch(() => 0)
      if (size > 1_000_000) await writeFile(f, '')
      await appendFile(f, line)
    })
    .catch(() => {})
}
