// Keeps one broken page from blanking the whole window: a render error shows a
// friendly card with a retry button instead, and the rest of AERØ keeps working.
import { Component, type ReactNode } from "react";
import { useUi } from "@/stores/ui";
import { Icon } from "./Icon";

export function PageLoading() {
  return (
    <div className="flex h-[50vh] items-center justify-center" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-sky/40 border-t-ocean" />
    </div>
  );
}

interface State {
  error: Error | null;
}

export class PageBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[AERØ] page crashed", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <Icon name="info" size={28} className="text-ocean" />
        <div className="text-[16px] font-bold">This page hit a snag</div>
        <p className="muted max-w-sm text-[12.5px]">{this.state.error.message || "Something went wrong while drawing it."}</p>
        <div className="flex gap-2">
          <button className="gloss px-4 py-1.5" onClick={() => this.setState({ error: null })}>
            <Icon name="refresh" size={13} /> Try again
          </button>
          <button className="gloss px-4 py-1.5" onClick={() => useUi.getState().navigate({ name: "home" })}>
            Go home
          </button>
        </div>
      </div>
    );
  }
}
