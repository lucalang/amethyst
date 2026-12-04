/**
 * `@supabase/ssr` and `@supabase/supabase-js` for whole-app demos. Database calls go through the real
 * PostgrestClient into the in-browser PostgREST; the visitor is always the signed-in demo user; storage,
 * realtime and email are answered locally. Nothing here can reach a real Supabase project.
 */
import { PostgrestClient } from "@supabase/postgrest-js";
import { DEMO_DISPLAY_NAME, DEMO_USER_EMAIL, DEMO_USER_ID, type DemoRole } from "./database";
import { demoRuntime } from "./runtime";
import { handleRest } from "./postgrest";

const SERVICE_KEYS = /service|secret/i;
const now = () => new Date().toISOString();

export const DEMO_USER = {
  id: DEMO_USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: DEMO_USER_EMAIL,
  email_confirmed_at: "2026-10-01T12:00:00.000Z",
  created_at: "2026-10-01T12:00:00.000Z",
  updated_at: "2026-10-01T12:00:00.000Z",
  last_sign_in_at: now(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: DEMO_DISPLAY_NAME },
  identities: [],
  is_anonymous: false,
};

const SESSION = {
  access_token: "demo-access-token",
  refresh_token: "demo-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: DEMO_USER,
};

export class AuthError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export class AuthApiError extends AuthError {}
export class AuthSessionMissingError extends AuthError {}
export const isAuthError = (error: unknown): error is AuthError => error instanceof AuthError;
export const isAuthApiError = (error: unknown): error is AuthApiError => error instanceof AuthApiError;
export { PostgrestError } from "@supabase/postgrest-js";

const ok = <T>(data: T) => Promise.resolve({ data, error: null });
const notInDemo = (what: string) => Promise.resolve({ data: null, error: new AuthApiError(`${what} isn't part of the demo.`, 400, "demo") });

function restFetch(role: DemoRole) {
  return async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const runtime = await demoRuntime();
    const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.text();
    return handleRest(runtime.db, runtime.schema, {
      method: request.method,
      url: new URL(request.url),
      headers: request.headers,
      body: body ? JSON.parse(body) : undefined,
    }, role);
  };
}

const listeners = new Set<(event: string, session: unknown) => void>();

function auth() {
  return {
    getUser: () => ok({ user: DEMO_USER }),
    getClaims: () => ok({ claims: { sub: DEMO_USER_ID, email: DEMO_USER_EMAIL, role: "authenticated", aud: "authenticated", is_anonymous: false, user_metadata: DEMO_USER.user_metadata }, header: {}, signature: new Uint8Array() }),
    getSession: () => ok({ session: SESSION }),
    refreshSession: () => ok({ session: SESSION, user: DEMO_USER }),
    setSession: () => ok({ session: SESSION, user: DEMO_USER }),
    exchangeCodeForSession: () => ok({ session: SESSION, user: DEMO_USER }),
    verifyOtp: () => ok({ session: SESSION, user: DEMO_USER }),
    signInWithPassword: () => ok({ session: SESSION, user: DEMO_USER }),
    signInWithOtp: () => ok({ session: null, user: null }),
    signInAnonymously: () => ok({ session: SESSION, user: DEMO_USER }),
    signUp: () => ok({ session: SESSION, user: DEMO_USER }),
    signOut: () => {
      demoRuntime().then((runtime) => runtime.notify("Signing out isn't part of the demo, so you stay signed in as the demo visitor."));
      return Promise.resolve({ error: null });
    },
    updateUser: (attributes: { data?: Record<string, unknown> }) => {
      Object.assign(DEMO_USER.user_metadata, attributes?.data ?? {});
      return ok({ user: DEMO_USER });
    },
    resetPasswordForEmail: () => notInDemo("Sending email"),
    resend: () => notInDemo("Sending email"),
    reauthenticate: () => notInDemo("Sending email"),
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      listeners.add(callback);
      queueMicrotask(() => callback("INITIAL_SESSION", SESSION));
      return { data: { subscription: { id: "demo", unsubscribe: () => listeners.delete(callback) } } };
    },
    startAutoRefresh: () => Promise.resolve(),
    stopAutoRefresh: () => Promise.resolve(),
    mfa: {
      listFactors: () => ok({ all: [], totp: [], phone: [] }),
      getAuthenticatorAssuranceLevel: () => ok({ currentLevel: "aal1", nextLevel: "aal1", currentAuthenticationMethods: [] }),
    },
    admin: {
      getUserById: (id: string) => ok({ user: id === DEMO_USER_ID ? DEMO_USER : null }),
      listUsers: () => ok({ users: [DEMO_USER], aud: "authenticated" }),
      inviteUserByEmail: () => notInDemo("Inviting accounts"),
      createUser: () => notInDemo("Creating accounts"),
      deleteUser: () => notInDemo("Deleting accounts"),
      updateUserById: () => ok({ user: DEMO_USER }),
      generateLink: () => notInDemo("Sending email"),
    },
  };
}

/** Uploads stay in memory for the visit; the demo shows its sample artwork instead of real files. */
function storage() {
  const bucket = (name: string) => ({
    upload: (path: string) => ok({ path, id: path, fullPath: `${name}/${path}` }),
    update: (path: string) => ok({ path, id: path, fullPath: `${name}/${path}` }),
    remove: (paths: string[]) => ok(paths.map((path) => ({ name: path }))),
    list: () => ok([]),
    move: () => ok({ message: "moved" }),
    copy: (from: string, to: string) => ok({ path: to }),
    download: () => ok(new Blob()),
    createSignedUrl: () => ok({ signedUrl: "../_shared/cover.jpg" }),
    createSignedUrls: (paths: string[]) => ok(paths.map((path) => ({ path, signedUrl: "../_shared/cover.jpg", error: null }))),
    createSignedUploadUrl: (path: string) => ok({ signedUrl: "demo-upload://", token: "demo", path }),
    uploadToSignedUrl: (path: string) => ok({ path, fullPath: `${name}/${path}` }),
    getPublicUrl: () => ({ data: { publicUrl: "../_shared/cover.jpg" } }),
    info: () => ok(null),
    exists: () => ok(false),
  });
  return { from: bucket, listBuckets: () => ok([]), getBucket: () => ok(null), createBucket: () => ok({ name: "demo" }) };
}

/** Realtime has no other devices to sync with in a demo: channels subscribe and stay quiet. */
function channel(name: string) {
  const self = {
    topic: name,
    on: () => self,
    subscribe: (callback?: (status: string) => void) => {
      queueMicrotask(() => callback?.("SUBSCRIBED"));
      return self;
    },
    unsubscribe: () => Promise.resolve("ok"),
    send: () => Promise.resolve("ok"),
    track: () => Promise.resolve("ok"),
    untrack: () => Promise.resolve("ok"),
    presenceState: () => ({}),
  };
  return self;
}

function demoClient(key: string | undefined) {
  const role: DemoRole = key && SERVICE_KEYS.test(key) ? "service_role" : "authenticated";
  const rest = new PostgrestClient("https://demo.invalid/rest/v1", { fetch: restFetch(role) as typeof fetch });
  return {
    from: (relation: string) => rest.from(relation),
    rpc: (fn: string, args?: Record<string, unknown>, options?: Parameters<typeof rest.rpc>[2]) => rest.rpc(fn, args, options),
    schema: (name: string) => rest.schema(name),
    auth: auth(),
    storage: storage(),
    channel,
    removeChannel: () => Promise.resolve("ok"),
    removeAllChannels: () => Promise.resolve([]),
    getChannels: () => [],
    realtime: { setAuth: () => {}, channel },
    functions: { invoke: () => Promise.resolve({ data: null, error: new Error("Edge Functions aren't part of the demo.") }) },
  };
}

export type DemoSupabaseClient = ReturnType<typeof demoClient>;
export const createClient = (_url?: string, key?: string) => demoClient(key);
export const createServerClient = (_url?: string, key?: string) => demoClient(key);
export const createBrowserClient = (_url?: string, key?: string) => demoClient(key);
export class SupabaseClient {}
export const parseCookieHeader = () => [];
export const serializeCookieHeader = () => "";
