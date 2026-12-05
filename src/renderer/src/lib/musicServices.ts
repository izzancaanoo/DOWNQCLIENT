import type { MusicLink } from '@shared/types'

export const MUSIC_SERVICES: Record<MusicLink, { name: string; color: string }> = {
  spotify: { name: 'Spotify', color: '#1ed760' },
  ytmusic: { name: 'YouTube Music', color: '#ff0033' }
}
