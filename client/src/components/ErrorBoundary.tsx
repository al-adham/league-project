import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches render errors below it so one broken page doesn't white-screen the
 * whole app. Route changes (via `key`) reset the boundary automatically.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled render error:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="label text-orange">// System Error</div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-paper">
            Something broke
          </h1>
          <p className="font-mono text-sm text-muted">
            This page hit an unexpected error. Try reloading — if it keeps happening, let us know.
          </p>
          <button className="btn btn-accent" onClick={() => window.location.reload()}>
            <span>Reload</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
