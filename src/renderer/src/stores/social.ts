import { create } from 'zustand'
import type { ChatMe, ChatMessage, Friend, FriendGroup } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useUi } from './ui'
import { toastError, useToasts } from './toast'

interface SocialStore {
  me: ChatMe | null
  friends: Friend[]
  /** carpetas de amigos del cliente de LoL */
  groups: FriendGroup[]
  messages: Record<string, ChatMessage[]>
  unread: Record<string, number>
  active: string | null
  init(): void
  load(): Promise<void>
  open(friendId: string | null): Promise<void>
  send(friendId: string, text: string): Promise<void>
  setAvailability(a: string): Promise<void>
  setStatusMessage(text: string): Promise<void>
  addFriend(gameName: string, tagLine: string): Promise<void>
  remove(friendId: string): Promise<void>
}

let initialised = false
const enc = encodeURIComponent

export const useSocial = create<SocialStore>((set, get) => ({
  me: null,
  friends: [],
  groups: [],
  messages: {},
  unread: {},
  active: null,

  init() {
    if (initialised) return
    initialised = true
    onLcuEvent<ChatMe>('/lol-chat/v1/me', (e) => {
      if (e.eventType !== 'Delete') set({ me: e.data })
    })
    onLcuEvent<Friend>('/lol-chat/v1/friends/', (e) => {
      const m = /^\/lol-chat\/v1\/friends\/([^/]+)$/.exec(e.uri)
      if (!m) return
      const id = decodeURIComponent(m[1])
      if (e.eventType !== 'Delete' && !e.data?.id) return
      const friends = get().friends
      if (e.eventType === 'Delete') return set({ friends: friends.filter((f) => f.id !== id) })
      const i = friends.findIndex((f) => f.id === e.data.id)
      set({ friends: i < 0 ? [...friends, e.data] : friends.map((f, j) => (j === i ? e.data : f)) })
    })
    let groupTimer: ReturnType<typeof setTimeout> | null = null
    const reloadGroups = (): void => {
      if (groupTimer) clearTimeout(groupTimer)
      groupTimer = setTimeout(() => {
        lcuGet<FriendGroup[]>('/lol-chat/v1/friend-groups').then(
          (groups) => set({ groups }),
          () => {}
        )
      }, 300)
    }
    onLcuEvent('/lol-chat/v1/friend-groups', reloadGroups)
    onLcuEvent('/lol-chat/v1/friend-groups/', reloadGroups)
    onLcuEvent<ChatMessage>('/lol-chat/v1/conversations/', (e) => {
      const m = /^\/lol-chat\/v1\/conversations\/([^/]+)\/messages\/[^/]+$/.exec(e.uri)
      if (!m || e.eventType !== 'Create' || !e.data) return
      const cid = decodeURIComponent(m[1])
      const msg = e.data
      const list = get().messages[cid] ?? []
      if (list.some((x) => x.id === msg.id)) return
      set({ messages: { ...get().messages, [cid]: [...list, msg] } })
      const fromMe = msg.fromId === get().me?.id
      // Avisos del sistema (alguien entra o sale del grupo, etc.): nunca se muestran.
      if (msg.type === 'system' || /^(joined|left)_room$/i.test(msg.body)) return
      // Los chats de grupo (selección, salas) tienen su propia ventana: aquí solo los privados.
      if (!get().friends.some((f) => f.id === cid)) return
      const visible = get().active === cid && useUi.getState().route === 'friends'
      if (!fromMe && !visible) {
        set({ unread: { ...get().unread, [cid]: (get().unread[cid] ?? 0) + 1 } })
        const friend = get().friends.find((f) => f.id === cid)
        sfx.message()
        useToasts
          .getState()
          .push(`${friend?.gameName ?? 'Mensaje'}: ${msg.body}`, 'info', () =>
            useUi.getState().openChat(cid)
          )
      }
    })
  },

  async load() {
    const [me, friends, groups] = await Promise.allSettled([
      lcuGet<ChatMe>('/lol-chat/v1/me'),
      lcuGet<Friend[]>('/lol-chat/v1/friends'),
      lcuGet<FriendGroup[]>('/lol-chat/v1/friend-groups')
    ])
    set({
      groups: groups.status === 'fulfilled' && Array.isArray(groups.value) ? groups.value : [],
      me: me.status === 'fulfilled' ? me.value : null,
      friends: friends.status === 'fulfilled' ? friends.value : []
    })
  },

  async open(friendId) {
    set({ active: friendId })
    if (!friendId) return
    set({ unread: { ...get().unread, [friendId]: 0 } })
    try {
      const msgs = await lcuGet<ChatMessage[]>(
        `/lol-chat/v1/conversations/${enc(friendId)}/messages`
      )
      set({ messages: { ...get().messages, [friendId]: msgs } })
    } catch {
      set({ messages: { ...get().messages, [friendId]: get().messages[friendId] ?? [] } })
    }
  },

  async send(friendId, text) {
    try {
      const msg = await lcu<ChatMessage>(
        'POST',
        `/lol-chat/v1/conversations/${enc(friendId)}/messages`,
        { body: text, type: 'chat' }
      )
      const list = get().messages[friendId] ?? []
      if (msg && !list.some((x) => x.id === msg.id))
        set({ messages: { ...get().messages, [friendId]: [...list, msg] } })
    } catch (err) {
      toastError(err)
    }
  },

  setAvailability: (availability) =>
    lcu('PUT', '/lol-chat/v1/me', { availability }).then(() => undefined, toastError),
  setStatusMessage: (statusMessage) =>
    lcu('PUT', '/lol-chat/v1/me', { statusMessage }).then(() => undefined, toastError),
  addFriend: (gameName, tagLine) =>
    lcu('POST', '/lol-chat/v2/friend-requests', { gameName, tagLine }).then(() => {
      useToasts.getState().push(`Solicitud enviada a ${gameName}#${tagLine}`, 'success')
    }, toastError),
  remove: (friendId) =>
    lcu('DELETE', `/lol-chat/v1/friends/${enc(friendId)}`).then(() => undefined, toastError)
}))
