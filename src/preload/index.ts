import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { DownqApi } from '../shared/api'

function listen<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.off(channel, handler)
}

const api: DownqApi = {
  lcu: {
    status: () => ipcRenderer.invoke('lcu:status'),
    request: (method, path, body) => ipcRenderer.invoke('lcu:request', method, path, body),
    watch: (prefixes) => ipcRenderer.send('lcu:watch', prefixes),
    setMock: (enabled) => ipcRenderer.invoke('lcu:set-mock', enabled),
    onStatus: (cb) => listen('lcu:status', cb),
    onEvent: (cb) => listen('lcu:event', cb)
  },
  champSelect: {
    hover: (id) => ipcRenderer.invoke('cs:hover', id),
    lock: (id) => ipcRenderer.invoke('cs:lock', id)
  },
  remote: {
    info: () => ipcRenderer.invoke('remote:info'),
    start: () => ipcRenderer.invoke('remote:start'),
    stop: () => ipcRenderer.invoke('remote:stop'),
    regeneratePin: () => ipcRenderer.invoke('remote:pin'),
    onInfo: (cb) => listen('remote:info', cb)
  },
  ddq: {
    tournament: () => ipcRenderer.invoke('ddq:tournament')
  },
  builds: {
    get: (championId, role) => ipcRenderer.invoke('builds:get', championId, role)
  },
  champions: {
    positions: () => ipcRenderer.invoke('champions:positions')
  },
  serf: {
    state: () => ipcRenderer.invoke('serf:state'),
    login: (link) => ipcRenderer.invoke('serf:login', link),
    logout: () => ipcRenderer.invoke('serf:logout'),
    launch: (intento, objetivo, audio) =>
      ipcRenderer.invoke('serf:launch', intento, objetivo, audio),
    test: () => ipcRenderer.invoke('serf:test')
  },
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    install: () => ipcRenderer.send('update:install'),
    onStatus: (cb) => listen('update:status', cb)
  },
  win: {
    minimize: () => ipcRenderer.send('win:minimize'),
    toggleMaximize: () => ipcRenderer.send('win:maximize'),
    close: () => ipcRenderer.send('win:close'),
    openLog: () => ipcRenderer.send('win:open-log'),
    log: (...parts) => ipcRenderer.send('win:log', parts)
  }
}

contextBridge.exposeInMainWorld('downq', api)
