import https from 'node:https'

export interface Credentials {
  port: number
  password: string
  pid?: number
}

export interface RawResponse {
  status: number
  contentType: string
  body: Buffer
}

// La LCU usa un certificado autofirmado por Riot. Este agente solo se usa
// contra 127.0.0.1, así que desactivar la verificación no expone nada externo.
const agent = new https.Agent({ keepAlive: true, rejectUnauthorized: false, maxSockets: 24 })

export function authHeader(c: Credentials): string {
  return 'Basic ' + Buffer.from(`riot:${c.password}`).toString('base64')
}

export function lcuRaw(
  c: Credentials,
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 15000
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body))
    const req = https.request(
      {
        host: '127.0.0.1',
        port: c.port,
        path,
        method,
        agent,
        timeout: timeoutMs,
        headers: {
          Authorization: authHeader(c),
          Accept: 'application/json',
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': payload.length }
            : {})
        }
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (d: Buffer) => chunks.push(d))
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            contentType: String(res.headers['content-type'] ?? ''),
            body: Buffer.concat(chunks)
          })
        )
        res.on('error', reject)
      }
    )
    req.on('timeout', () => req.destroy(new Error('La LCU no respondió a tiempo')))
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

export function parseBody(buf: Buffer): unknown {
  if (!buf.length) return null
  const text = buf.toString('utf8')
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
