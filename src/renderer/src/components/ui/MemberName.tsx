import type { LobbyMember } from '@shared/types'
import { useMemberName } from '@renderer/lib/names'

/** Nombre de un miembro de la sala (lo busca si el cliente de LoL no lo manda). */
export function MemberName({
  m,
  tag = false
}: {
  m: LobbyMember
  tag?: boolean
}): React.JSX.Element {
  const { name, tag: t } = useMemberName(m)
  return (
    <>
      {name}
      {tag && t && <span className="font-normal text-muted">#{t}</span>}
    </>
  )
}
