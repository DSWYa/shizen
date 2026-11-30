/**
 * The learner's own media server (`shizen-media serve` on their PC).
 *
 * It lists the episodes under media/ with signed, expiring links to each one's
 * import bundle, browser-friendly video and lesson audio. SHIZEN imports new
 * episodes from it on its own and streams video and audio from it, so files
 * never have to be added by hand, and a phone (through Tailscale) gets the same
 * episodes. Progress still syncs through Supabase; the server only serves media.
 *
 * The address and key are kept on this device only (localStorage), never synced.
 * A media item served by it has local_key "server:<episode id>".
 */

const STORAGE_KEY = 'shizen.mediaServer';
export const SERVER_KEY_PREFIX = 'server:';

export interface ServerConfig {
  url: string;
  token: string;
}

export interface ServerEpisode {
  id: string;
  title: string;
  part_label: string | null;
  media_type: string;
  machine_transcript: boolean;
  lines: number;
  fingerprint: number[];
  updated: number;
  bundle: string | null;
  video: string | null;
  audio: string | null;
}

export interface ServerLibrary {
  server: 'shizen-media';
  protocol: number;
  version: string;
  expires: number;
  episodes: ServerEpisode[];
}

export type ServerStatus =
  | { state: 'off' }
  | { state: 'checking' }
  | { state: 'ok'; episodes: number; version: string }
  | { state: 'error'; message: string };

const listeners = new Set<() => void>();
let status: ServerStatus = { state: 'off' };
let cache: { at: number; config: string; library: ServerLibrary } | null = null;
let inflight: Promise<ServerLibrary | null> | null = null;
/** Re-ask the server after this long even though its links are still valid (new episodes). */
const FRESH_MS = 60_000;

function emit() {
  for (const l of listeners) l();
}

export function subscribeServer(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getServerStatus(): ServerStatus {
  return status;
}

function setStatus(s: ServerStatus) {
  status = s;
  emit();
}

export function normaliseServerUrl(raw: string): string | null {
  const text = raw.trim().replace(/\/+$/, '');
  if (!text) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

/**
 * Pages served over https can only call an http server on this same device
 * (localhost); any other http address is blocked as mixed content.
 */
export function mixedContentProblem(url: string, pageProtocol = typeof location === 'undefined' ? 'https:' : location.protocol): string | null {
  if (pageProtocol !== 'https:') return null;
  const u = new URL(url);
  if (u.protocol === 'https:') return null;
  if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]') return null;
  return 'This address is plain http on another device, which browsers block from an https page. On a phone, use the https Tailscale address (see the setup guide).';
}

export function getServerConfig(): ServerConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ServerConfig>;
    return typeof v.url === 'string' && typeof v.token === 'string' && v.url && v.token ? { url: v.url, token: v.token } : null;
  } catch {
    return null;
  }
}

export function setServerConfig(config: ServerConfig | null): void {
  cache = null;
  if (config) localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  else localStorage.removeItem(STORAGE_KEY);
  setStatus(config ? { state: 'checking' } : { state: 'off' });
}

/**
 * Pairing: the server prints a link to the app with `#media-server=…&token=…`.
 * The fragment never reaches any server. Save it and clear it from the address bar.
 */
export function pairFromLocation(loc: Pick<Location, 'hash'> = location, clear = () => history.replaceState(null, '', location.pathname + location.search)): boolean {
  if (!loc.hash.includes('media-server=')) return false;
  const parsed = parsePairingText(loc.hash);
  clear();
  if (!parsed?.url) return false;
  setServerConfig({ url: parsed.url, token: parsed.token });
  return true;
}

/** The server's keys are 43 characters; anything much shorter was cut off while copying. */
export const MIN_TOKEN_LENGTH = 32;
const TOKEN_RE = /^[A-Za-z0-9_-]+$/;

/**
 * What the learner pasted into the Key field: a whole pairing link (address and
 * key) or just the key. Null when it can't be a key.
 */
export function parsePairingText(text: string): { url: string | null; token: string } | null {
  const raw = text.trim();
  const hashAt = raw.indexOf('#');
  if (raw.includes('media-server=') || raw.includes('token=')) {
    const params = new URLSearchParams(hashAt >= 0 ? raw.slice(hashAt + 1) : raw);
    const token = (params.get('token') ?? '').trim();
    if (token.length < MIN_TOKEN_LENGTH || !TOKEN_RE.test(token)) return null;
    return { url: normaliseServerUrl(params.get('media-server') ?? ''), token };
  }
  return raw.length >= MIN_TOKEN_LENGTH && TOKEN_RE.test(raw) ? { url: null, token: raw } : null;
}

/** A link that pairs another device with this server (the key stays in the #fragment). */
export function pairingLinkFor(config: ServerConfig, appUrl: string): string {
  return `${appUrl.split('#')[0]}#media-server=${encodeURIComponent(config.url)}&token=${encodeURIComponent(config.token)}`;
}

/** True when the address only works on the PC itself, so it can't pair another device. */
export function isLocalOnly(url: string): boolean {
  const host = new URL(url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function isLibrary(v: unknown): v is ServerLibrary {
  const o = v as ServerLibrary | null;
  return !!o && o.server === 'shizen-media' && Array.isArray(o.episodes);
}

/** The server's episode list (cached; null when no server is set up or it can't be reached). */
export async function fetchServerLibrary({ force = false } = {}): Promise<ServerLibrary | null> {
  const config = getServerConfig();
  if (!config) {
    if (status.state !== 'off') setStatus({ state: 'off' });
    return null;
  }
  const key = `${config.url}|${config.token}`;
  const now = Date.now();
  if (!force && cache && cache.config === key && now - cache.at < FRESH_MS && cache.library.expires - now > 5 * 60_000) return cache.library;
  if (inflight) return inflight;
  inflight = (async () => {
    if (status.state !== 'ok') setStatus({ state: 'checking' });
    try {
      const res = await fetch(`${config.url}/api/library`, { headers: { Authorization: `Bearer ${config.token}` }, cache: 'no-store' });
      if (res.status === 401) throw new Error('The server rejected the key. On a device that works, use Settings → Media server → "Copy link for another device", or paste the whole pairing link under Change. A link copied from the server window can get cut off.');
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const body: unknown = await res.json();
      if (!isLibrary(body)) throw new Error("That address answered, but it isn't a SHIZEN media server.");
      // File links are signed by path; point them at the address this device uses for the
      // server (behind Tailscale the server may only know itself as localhost).
      const rebase = (u: string | null) => {
        if (!u) return null;
        const parsed = new URL(u, config.url);
        return `${config.url}${parsed.pathname}${parsed.search}`;
      };
      body.episodes = body.episodes.map((e) => ({ ...e, bundle: rebase(e.bundle), video: rebase(e.video), audio: rebase(e.audio) }));
      cache = { at: Date.now(), config: key, library: body };
      setStatus({ state: 'ok', episodes: body.episodes.length, version: body.version });
      return body;
    } catch (e) {
      const message =
        e instanceof TypeError
          ? "Can't reach the media server. Is it running on your PC (and Tailscale on, if you're on your phone)?"
          : e instanceof Error ? e.message : 'The media server could not be reached.';
      setStatus({ state: 'error', message });
      // Keep using links we already have while they're valid (e.g. a short network blip).
      return cache && cache.config === key && cache.library.expires > Date.now() ? cache.library : null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function serverEpisodeId(localKey: string | null | undefined): string | null {
  return localKey?.startsWith(SERVER_KEY_PREFIX) ? localKey.slice(SERVER_KEY_PREFIX.length) : null;
}

/** A streaming URL for a server-backed media item's video or lesson audio. */
export async function serverFileUrl(localKey: string | null | undefined, kind: 'video' | 'audio' | 'bundle'): Promise<string | null> {
  const id = serverEpisodeId(localKey);
  if (!id) return null;
  const lib = await fetchServerLibrary();
  return lib?.episodes.find((e) => e.id === id)?.[kind] ?? null;
}
