import { motion } from 'framer-motion'
import { useLcu } from '@renderer/stores/lcu'
import { Crest } from '@renderer/components/brand/Crest'
import { Button } from '@renderer/components/ui/Button'

/** Pantalla mientras no hay cliente de LoL conectado. */
export function Connecting(): React.JSX.Element {
  const { status, setMock } = useLcu()
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-8">
      <div className="relative flex items-center justify-center">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute rounded-full border border-gold/40"
            style={{ width: 180, height: 180 }}
            animate={{ scale: [0.8, 1.9], opacity: [0.6, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.85, ease: 'easeOut' }}
          />
        ))}
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ filter: 'drop-shadow(0 0 20px rgb(226 182 92 / 0.35))' }}
        >
          <Crest size={120} />
        </motion.div>
      </div>

      <div className="text-center">
        <h1 className="font-display text-3xl font-bold tracking-[0.12em] text-gold-gradient">
          {status.mock ? 'Iniciando modo demo' : 'Buscando el cliente'}
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted">
          {status.detail ??
            'Abre League of Legends e inicia sesión. DownQ Client se conectará automáticamente.'}
        </p>
      </div>

      {!status.mock && (
        <div className="flex flex-col items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void setMock(true)}>
            Entrar en modo demo
          </Button>
          <span className="text-[11px] text-muted">
            Simula el cliente para probar la interfaz sin League of Legends.
          </span>
        </div>
      )}
    </div>
  )
}
