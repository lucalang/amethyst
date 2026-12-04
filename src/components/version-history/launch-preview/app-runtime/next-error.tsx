/** `next/error` for whole-app demos: catchError() as a React error boundary (redirect/notFound pass through). */
import { Component, type ComponentType, type ReactNode } from "react";
import { DemoNotFound, DemoRedirect } from "./runtime";

export type ErrorInfo = { error: Error; retry: () => void; reset: () => void; unstable_retry?: () => void };

export function catchError<P extends object>(Fallback: (props: P, info: ErrorInfo) => ReactNode) {
  class CatchError extends Component<P & { children?: ReactNode }, { error: Error | null }> {
    state = { error: null as Error | null };
    static getDerivedStateFromError(error: Error) {
      if (error instanceof DemoRedirect || error instanceof DemoNotFound) throw error;
      return { error };
    }
    render() {
      const { error } = this.state;
      if (!error) return this.props.children;
      const retry = () => this.setState({ error: null });
      return Fallback(this.props, { error, retry, reset: retry, unstable_retry: retry });
    }
  }
  return CatchError as unknown as ComponentType<P & { children?: ReactNode }>;
}

export default function NextError({ statusCode }: { statusCode?: number }) {
  return <p className="p-6 text-center text-sm text-muted-foreground">Error {statusCode ?? ""}</p>;
}
