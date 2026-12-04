/** The live whole-app demo: its database plus hooks the Next.js stand-ins use (refresh, navigate, notices). */
import type { DemoDatabase } from "./database";
import type { Schema } from "./postgrest";

export type DemoRuntime = {
  db: DemoDatabase;
  schema: Schema;
  refresh: () => void;
  navigate: (url: string, replace?: boolean) => void;
  notify: (text: string) => void;
};

let provide: (runtime: DemoRuntime) => void = () => {};
const ready = new Promise<DemoRuntime>((resolve) => {
  provide = resolve;
});

export function demoRuntime() {
  return ready;
}

export function provideDemoRuntime(runtime: DemoRuntime) {
  provide(runtime);
}

/** Errors that stand in for Next.js redirect() and notFound(); the renderer acts on them. */
export class DemoRedirect extends Error {
  readonly digest: string;
  constructor(readonly url: string, readonly replace = true) {
    super(`NEXT_REDIRECT ${url}`);
    this.digest = `NEXT_REDIRECT;${replace ? "replace" : "push"};${url};307;`;
  }
}

export class DemoNotFound extends Error {
  readonly digest = "NEXT_HTTP_ERROR_FALLBACK;404";
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}
