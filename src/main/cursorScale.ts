import { execFile } from 'child_process'

/**
 * Cuánto amplía Windows los cursores (Accesibilidad → Puntero del mouse, tamaños 1 a 15).
 * Lo necesita el cursor propio para saber cuándo no cabe en la ventana (ver renderer/lib/cursor.ts).
 */
export function cursorScale(): Promise<number> {
  if (process.platform !== 'win32') return Promise.resolve(1)
  return new Promise((resolve) => {
    execFile(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Accessibility', '/v', 'CursorSize'],
      { windowsHide: true, timeout: 3_000 },
      (err, out) => {
        const n = err ? 1 : parseInt(/0x([0-9a-f]+)/i.exec(out)?.[1] ?? '1', 16)
        resolve(n >= 1 && n <= 15 ? 1 + (n - 1) * 0.5 : 1)
      }
    )
  })
}
