import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchServerLibrary, getServerConfig, getServerStatus, mixedContentProblem, normaliseServerUrl, pairFromLocation,
  isLocalOnly, pairingLinkFor, parsePairingText, serverEpisodeId, serverFileUrl, setServerConfig,
} from './media-server';

const TOKEN = 'x'.repeat(43);
const library = {
  server: 'shizen-media', protocol: 1, version: '0.1.0', expires: Date.now() + 86_400_000,
  episodes: [{ id: 'c92b05953e18aecd', title: 'Polar Bear Cafe', part_label: 'Episode 2', media_type: 'anime', machine_transcript: false, lines: 344, fingerprint: [1, 2, 3], updated: 0, bundle: 'http://localhost:8787/files/c92b05953e18aecd/bundle?exp=1&sig=a', video: 'http://localhost:8787/files/c92b05953e18aecd/video?exp=1&sig=b', audio: null }],
};

afterEach(() => {
  setServerConfig(null);
  vi.unstubAllGlobals();
});

describe('media server config', () => {
  it('normalises addresses', () => {
    expect(normaliseServerUrl('localhost:8787/')).toBe('http://localhost:8787');
    expect(normaliseServerUrl(' https://pc.tail1234.ts.net ')).toBe('https://pc.tail1234.ts.net');
    expect(normaliseServerUrl('')).toBeNull();
    expect(normaliseServerUrl('ftp://x')).toBeNull();
  });

  it('flags plain http to another device from an https page', () => {
    expect(mixedContentProblem('http://localhost:8787', 'https:')).toBeNull();
    expect(mixedContentProblem('https://pc.ts.net', 'https:')).toBeNull();
    expect(mixedContentProblem('http://192.168.1.20:8787', 'https:')).toMatch(/Tailscale/);
    expect(mixedContentProblem('http://192.168.1.20:8787', 'http:')).toBeNull();
  });

  it('pairs from the link fragment and clears it', () => {
    const clear = vi.fn();
    expect(pairFromLocation({ hash: `#media-server=${encodeURIComponent('http://localhost:8787')}&token=${TOKEN}` }, clear)).toBe(true);
    expect(clear).toHaveBeenCalled();
    expect(getServerConfig()).toEqual({ url: 'http://localhost:8787', token: TOKEN });
    expect(pairFromLocation({ hash: '#something-else' }, clear)).toBe(false);
  });

  it('reads a pasted link or a bare key, and rejects a cut-off key', () => {
    const link = pairingLinkFor({ url: 'https://pc.tail1.ts.net', token: TOKEN }, 'https://dswya.github.io/shizen/#/settings');
    expect(link).toBe(`https://dswya.github.io/shizen/#media-server=${encodeURIComponent('https://pc.tail1.ts.net')}&token=${TOKEN}`);
    expect(parsePairingText(` ${link} `)).toEqual({ url: 'https://pc.tail1.ts.net', token: TOKEN });
    expect(parsePairingText(TOKEN)).toEqual({ url: null, token: TOKEN });
    expect(parsePairingText(link.slice(0, -15))).toBeNull();
    expect(parsePairingText(TOKEN.slice(0, 20))).toBeNull();
    expect(pairFromLocation({ hash: link.slice(link.indexOf('#'), -15) }, vi.fn())).toBe(false);
  });

  it('knows which addresses only work on the PC itself', () => {
    expect(isLocalOnly('http://localhost:8787')).toBe(true);
    expect(isLocalOnly('https://pc.tail1.ts.net')).toBe(false);
  });

  it('reads server keys', () => {
    expect(serverEpisodeId('server:abc')).toBe('abc');
    expect(serverEpisodeId('local:abc')).toBeNull();
    expect(serverEpisodeId(null)).toBeNull();
  });
});

describe('fetchServerLibrary', () => {
  it('is null when no server is set up', async () => {
    expect(await fetchServerLibrary()).toBeNull();
    expect(getServerStatus().state).toBe('off');
  });

  it('sends the key and resolves file links', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(library), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    setServerConfig({ url: 'http://localhost:8787', token: TOKEN });
    const lib = await fetchServerLibrary();
    expect(lib?.episodes).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:8787/api/library', expect.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } }));
    expect(getServerStatus()).toMatchObject({ state: 'ok', episodes: 1 });
    expect(await serverFileUrl('server:c92b05953e18aecd', 'video')).toBe(library.episodes[0]!.video);
    expect(await serverFileUrl('server:c92b05953e18aecd', 'audio')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1); // cached
  });

  it('points file links at the address this device uses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(library), { status: 200 })));
    setServerConfig({ url: 'https://pc.tail1234.ts.net', token: TOKEN });
    const lib = await fetchServerLibrary();
    expect(lib?.episodes[0]!.video).toBe('https://pc.tail1234.ts.net/files/c92b05953e18aecd/video?exp=1&sig=b');
  });

  it('explains a wrong key and an unreachable server', async () => {
    setServerConfig({ url: 'http://localhost:8787', token: TOKEN });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    expect(await fetchServerLibrary({ force: true })).toBeNull();
    expect(getServerStatus()).toMatchObject({ state: 'error', message: expect.stringMatching(/key/) });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await fetchServerLibrary({ force: true })).toBeNull();
    expect(getServerStatus()).toMatchObject({ state: 'error', message: expect.stringMatching(/running on your PC/) });
  });
});
