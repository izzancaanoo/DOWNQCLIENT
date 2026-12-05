import type { DownqApi } from '../shared/api'

declare global {
  interface Window {
    downq: DownqApi
  }
}
