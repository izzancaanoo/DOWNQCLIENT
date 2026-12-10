/**
 * Tamaños de la ventana. La interfaz está maquetada a 1280×720 y en los tamaños mayores se
 * amplía entera (zoom), así que se ve exactamente igual de cuadrada en los tres.
 */
export const BASE_WIDTH = 1280
export const BASE_HEIGHT = 720

export type WindowSizeId = 'small' | 'medium' | 'large'

export const WINDOW_SIZES: { id: WindowSizeId; label: string; width: number; height: number }[] = [
  { id: 'small', label: 'Pequeña', width: 1280, height: 720 },
  { id: 'medium', label: 'Mediana', width: 1600, height: 900 },
  { id: 'large', label: 'Grande', width: 1920, height: 1080 }
]

export interface WindowSizeInfo {
  current: WindowSizeId
  /** los que caben en la pantalla actual */
  fits: WindowSizeId[]
}
