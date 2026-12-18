import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-8 max-w-md text-center">
          <h1 className="text-xl font-bold text-white mb-2">Something went wrong</h1>
          <p className="text-slate-400 text-sm mb-5">The page hit an unexpected error. Your data is safe: InsightFlow is read-only.</p>
          <button className="btn btn-primary" onClick={() => { this.setState({ err: null }); location.assign('/'); }}>Back to home</button>
        </div>
      </div>
    );
  }
}
