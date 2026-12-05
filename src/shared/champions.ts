/**
 * La lista de campeones incluye variantes de modos especiales con ids altos
 * (p. ej. 60001 "Jade_Annie"). Los campeones normales tienen ids < 3000.
 */
export const isPlayableChampion = (id: number): boolean => id > 0 && id < 3000
