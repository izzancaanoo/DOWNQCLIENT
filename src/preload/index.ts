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
  overlay: {
    setGame: (visible) => ipcRenderer.send('overlay:game', visible),
    edit: (on) => ipcRenderer.send('overlay:edit', on),
    mode: () => ipcRenderer.invoke('overlay:mode'),
    onMode: (cb) => listen('overlay:mode', cb),
    onClip: (cb) => listen('overlay:clip', cb)
  },
  models: {
    get: (alias) => ipcRenderer.invoke('models:get', alias),
    prefetch: (alias) => ipcRenderer.send('models:prefetch', alias),
    file: (path) => ipcRenderer.invoke('models:file', path),
    preload: (on) => ipcRenderer.send('models:preload', on),
    preloadState: () => ipcRenderer.invoke('models:preload-state'),
    onPreload: (cb) => listen('models:preload', cb)
  },
  media: {
    link: (source) => ipcRenderer.send('media:link', source),
    command: (cmd) => ipcRenderer.send('media:command', cmd),
    setVolume: (level) => ipcRenderer.send('media:volume', level),
    open: (source) => ipcRenderer.send('media:open', source),
    state: () => ipcRenderer.invoke('media:state'),
    onState: (cb) => listen('media:state', cb)
  },
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    install: () => ipcRenderer.send('update:install'),
    onStatus: (cb) => listen('update:status', cb)
  },
  win: {
    minimize: () => ipcRenderer.send('win:minimize'),
    size: () => ipcRenderer.invoke('win:size'),
    setSize: (id) => ipcRenderer.invoke('win:set-size', id),
    close: () => ipcRenderer.send('win:close'),
    cursorScale: () => ipcRenderer.invoke('win:cursor-scale'),
    openLog: () => ipcRenderer.send('win:open-log'),
    attention: () => ipcRenderer.send('win:attention'),
    log: (...parts) => ipcRenderer.send('win:log', parts),
    dragStart: () => ipcRenderer.send('win:drag-start'),
    dragEnd: () => ipcRenderer.send('win:drag-end')
  }
}

contextBridge.exposeInMainWorld('downq', api)
