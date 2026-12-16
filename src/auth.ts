// Google sign-in (through Supabase Auth) for real research runs.
// Sign-in is switched on only when SUPABASE_URL and SUPABASE_ANON_KEY are set.

export interface AuthConfig {
  url: string;
  anonKey: string;
  /** Lower-case emails allowed to run real research. Empty means any signed-in Google account. */
  allowedEmails: string[];
  /** Real research runs each person may start per day (UTC). */
  dailyLimit: number;
}

export interface AuthUser {
  id: string;
  email: string;
}

/** Counts each person's runs per day. Netlify Blobs in production, a Map locally. */
export interface UsageStore {
  get(key: string): Promise<number>;
  set(key: string, count: number): Promise<void>;
}

export function authConfigFrom(env: (name: string) => string | undefined): AuthConfig | null {
  const url = env("SUPABASE_URL")?.trim().replace(/\/+$/, "");
  const anonKey = env("SUPABASE_ANON_KEY")?.trim();
  if (!url || !anonKey) return null;
  const allowedEmails = (env("ALLOWED_EMAILS") ?? "")
    .split(/[,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const limit = Number.parseInt(env("DAILY_RUN_LIMIT") ?? "", 10);
  return { url, anonKey, allowedEmails, dailyLimit: Number.isFinite(limit) && limit > 0 ? limit : 3 };
}

/** What the page may know: the public Supabase URL and anon key, never anything secret. */
export function publicAuthSettings(cfg: AuthConfig | null) {
  return cfg ? { auth: { url: cfg.url, anonKey: cfg.anonKey }, dailyLimit: cfg.dailyLimit } : { auth: null };
}

/** Asks Supabase who owns this access token. Returns null for a missing, expired or forged token. */
export async function verifyUser(cfg: AuthConfig, token: unknown, fetchImpl: typeof fetch = fetch): Promise<AuthUser | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return null;
  try {
    const res = await fetchImpl(`${cfg.url}/auth/v1/user`, {
      headers: { apikey: cfg.anonKey, authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: unknown; email?: unknown };
    if (typeof user.id !== "string" || typeof user.email !== "string") return null;
    return { id: user.id, email: user.email.toLowerCase() };
  } catch {
    return null;
  }
}

/**
 * Decides whether this request may start a real research run.
 * Returns null when it may, or a message for the traveler when it may not.
 */
export async function checkLiveAccess(opts: {
  cfg: AuthConfig;
  token: unknown;
  usage: UsageStore;
  now?: Date;
  fetchImpl?: typeof fetch;
}): Promise<string | null> {
  const { cfg, usage } = opts;
  const user = await verifyUser(cfg, opts.token, opts.fetchImpl);
  if (!user) return "Please sign in with Google to run real research. Demo flights don't need an account.";
  if (cfg.allowedEmails.length > 0 && !cfg.allowedEmails.includes(user.email)) {
    return `Real research on this site is invite-only, and ${user.email} isn't on the list. Demo flights are open to everyone.`;
  }
  const day = (opts.now ?? new Date()).toISOString().slice(0, 10);
  const key = `${user.id}/${day}`;
  const used = await usage.get(key);
  if (used >= cfg.dailyLimit) {
    return `You've used all ${cfg.dailyLimit} real research trips for today. Come back tomorrow, or try a demo flight.`;
  }
  await usage.set(key, used + 1);
  return null;
}

export function memoryUsage(): UsageStore {
  const map = new Map<string, number>();
  return {
    async get(key) {
      return map.get(key) ?? 0;
    },
    async set(key, count) {
      map.set(key, count);
    },
  };
}
