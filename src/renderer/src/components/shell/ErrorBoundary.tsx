import { Component, type ReactNode } from 'react'

interface State {
  error: Error | null
}

/**
 * Si una pantalla falla al dibujarse, muestra el error (y lo apunta en downq.log) en vez de
 * dejar la ventana en negro. Se reinicia al cambiar `resetKey` (p. ej. al cambiar de pantalla).
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  State & { key: string }
> {
  state = { error: null as Error | null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(
    props: { resetKey: string },
    state: State & { key: string }
  ): Partial<State & { key: string }> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    window.downq.win.log(
      'error de interfaz',
      `${error.name}: ${error.message}`,
      (error.stack ?? '').split('\n').slice(0, 4).join(' | '),
      (info.componentStack ?? '').split('\n').slice(0, 6).join(' | ')
    )
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="font-display text-2xl text-loss">Algo ha fallado en esta pantalla</div>
        <div className="max-w-lg font-mono text-xs text-muted">{this.state.error.message}</div>
        <button
          onClick={() => this.setState({ error: null })}
          className="rounded-full border border-gold/50 px-5 py-2 font-ui text-xs uppercase tracking-widest text-gold-hi hover:bg-gold/10"
        >
          Reintentar
        </button>
        <div className="font-ui text-[11px] text-muted">
          Queda apuntado en el registro (icono de documento de la barra de título).
        </div>
      </div>
    )
  }
}
