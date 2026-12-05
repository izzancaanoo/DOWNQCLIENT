// Genera build/icon.svg|png|ico y resources/icon.png con el escudo DownQ.
// Uso: node scripts/make-icon.mjs   (necesita rsvg-convert)
import { writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const leaves = (side) =>
  Array.from({ length: 8 }, (_, i) => {
    const t = i / 7
    const deg = 110 + t * 110
    const phi = (deg * Math.PI) / 180
    const x0 = 100 + 90 * Math.cos(phi)
    const y = 124 + 90 * Math.sin(phi) * 0.95
    const x = side === -1 ? x0 : 200 - x0
    const rot = (deg - 35) * (side === -1 ? 1 : -1)
    const s = 1 - t * 0.35
    return `<ellipse cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" rx="${(6.5 * s).toFixed(2)}" ry="${(14 * s).toFixed(2)}" transform="rotate(${rot.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})" fill="url(#g)" opacity="${(0.95 - t * 0.25).toFixed(2)}"/>`
  }).join('')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2a3"/><stop offset=".5" stop-color="#e2b65c"/><stop offset="1" stop-color="#8a6a2c"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2440"/><stop offset="1" stop-color="#070a12"/></linearGradient>
<radialGradient id="a" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5fd4e6" stop-opacity=".55"/><stop offset="1" stop-color="#5fd4e6" stop-opacity="0"/></radialGradient>
<radialGradient id="bg" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="#16203a"/><stop offset="1" stop-color="#070a12"/></radialGradient>
</defs>
<rect x="8" y="8" width="496" height="496" rx="112" fill="url(#bg)" stroke="#e2b65c" stroke-opacity=".55" stroke-width="6"/>
<g transform="translate(256 262) scale(2.05) translate(-100 -110)">
${leaves(1)}${leaves(-1)}
<path d="M70 40 L64 14 L84 27 L100 6 L116 27 L136 14 L130 40 Z" fill="url(#g)"/>
<circle cx="100" cy="8" r="3.5" fill="#ffe2a3"/><circle cx="64" cy="14" r="3" fill="#ffe2a3"/><circle cx="136" cy="14" r="3" fill="#ffe2a3"/>
<rect x="68" y="38" width="64" height="6" rx="2" fill="url(#g)"/>
<path d="M100 48 L158 64 L158 116 C158 156 132 184 100 202 C68 184 42 156 42 116 L42 64 Z" fill="url(#g)"/>
<path d="M100 57 L150 71 L150 116 C150 151 128 175 100 191 C72 175 50 151 50 116 L50 71 Z" fill="url(#s)"/>
<circle cx="100" cy="122" r="40" fill="url(#a)"/>
<path d="M100 88 L129 105 L129 139 L100 156 L71 139 L71 105 Z" fill="none" stroke="#5fd4e6" stroke-width="3" stroke-linejoin="round"/>
<path d="M84 106 L100 121 L116 106 M84 123 L100 138 L116 123" fill="none" stroke="url(#g)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
</g></svg>`

writeFileSync('build/icon.svg', svg)
execFileSync('rsvg-convert', ['-w', '512', '-h', '512', 'build/icon.svg', '-o', 'build/icon.png'])
execFileSync('rsvg-convert', ['-w', '256', '-h', '256', 'build/icon.svg', '-o', 'build/icon-256.png'])
writeFileSync('resources/icon.png', readFileSync('build/icon.png'))

// .ico con una imagen PNG de 256×256 (válido desde Windows Vista).
const png = readFileSync('build/icon-256.png')
const head = Buffer.alloc(22)
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4)
head.writeUInt8(0, 6); head.writeUInt8(0, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9)
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12)
head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18)
writeFileSync('build/icon.ico', Buffer.concat([head, png]))
console.log('Iconos generados')
