/**
 * `@/lib/supabase/client` for demos. Historical modules import the browser client at load time (for
 * uploads or realtime sync); a demo never talks to Supabase, so every export throws only if used.
 */
module.exports = new Proxy({}, {
  get(_target, name) {
    if (name === "__esModule") return false;
    return () => {
      throw new Error("Demos don't connect to the database.");
    };
  },
});
