import type { LiveGameData, LivePlayer } from '@shared/types'

/** Partida de ejemplo para colocar el overlay cuando no se está jugando. */

const p = (
  name: string,
  champ: string,
  team: 'ORDER' | 'CHAOS',
  position: string,
  [kills, deaths, assists, creepScore]: number[],
  items: number[]
): LivePlayer => ({
  championName: champ,
  rawChampionName: `game_character_displayname_${champ}`,
  riotIdGameName: name,
  summonerName: `${name}#EUW`,
  team,
  level: 11,
  isDead: false,
  respawnTimer: 0,
  position,
  scores: { kills, deaths, assists, creepScore, wardScore: 12 },
  items: items.map((itemID, slot) => ({ itemID, displayName: '', slot }))
})

export const SAMPLE_GAME: LiveGameData = {
  activePlayer: { summonerName: 'Tú#EUW', riotId: 'Tú#EUW', level: 11, currentGold: 1240 },
  allPlayers: [
    p('Tú', 'Ahri', 'ORDER', 'MIDDLE', [5, 2, 6, 148], [1056, 3020, 6655]),
    p('Aliado1', 'Garen', 'ORDER', 'TOP', [2, 3, 1, 131], [1055, 3047, 3078]),
    p('Aliado2', 'LeeSin', 'ORDER', 'JUNGLE', [4, 2, 7, 96], [1102, 3158, 6692]),
    p('Aliado3', 'Jinx', 'ORDER', 'BOTTOM', [3, 1, 4, 162], [1055, 3006, 3031]),
    p('Aliado4', 'Thresh', 'ORDER', 'UTILITY', [0, 3, 10, 22], [3876, 3117]),
    p('Rival1', 'Darius', 'CHAOS', 'TOP', [3, 2, 0, 120], [1055, 3047, 6631]),
    p('Rival2', 'Vi', 'CHAOS', 'JUNGLE', [2, 4, 3, 88], [1102, 3111]),
    p('Rival3', 'Syndra', 'CHAOS', 'MIDDLE', [2, 4, 2, 140], [1056, 3020, 6653]),
    p('Rival4', 'Caitlyn', 'CHAOS', 'BOTTOM', [1, 2, 2, 150], [1055, 3006, 6672]),
    p('Rival5', 'Nautilus', 'CHAOS', 'UTILITY', [0, 4, 3, 18], [3876, 3047])
  ],
  events: {
    Events: [
      { EventID: 0, EventName: 'GameStart', EventTime: 0 },
      {
        EventID: 1,
        EventName: 'ChampionKill',
        EventTime: 412,
        KillerName: 'Tú',
        VictimName: 'Rival3'
      },
      {
        EventID: 3,
        EventName: 'DragonKill',
        EventTime: 540,
        KillerName: 'Aliado2',
        DragonType: 'Fire'
      },
      {
        EventID: 4,
        EventName: 'ChampionKill',
        EventTime: 790,
        KillerName: 'Rival1',
        VictimName: 'Aliado1'
      },
      {
        EventID: 5,
        EventName: 'TurretKilled',
        EventTime: 830,
        KillerName: 'Aliado3',
        TurretKilled: 'Turret_T2_R_03_A'
      },
      {
        EventID: 6,
        EventName: 'ChampionKill',
        EventTime: 905,
        KillerName: 'Tú',
        VictimName: 'Rival4'
      },
      {
        EventID: 7,
        EventName: 'ChampionKill',
        EventTime: 909,
        KillerName: 'Tú',
        VictimName: 'Rival5'
      },
      { EventID: 8, EventName: 'Multikill', EventTime: 909, KillerName: 'Tú', KillStreak: 2 }
    ]
  },
  gameData: { gameMode: 'CLASSIC', gameTime: 938, mapName: 'Map11' }
}
