import { useId, useState, useSyncExternalStore } from 'react';
import { Button, Card, Pill, SectionHeader } from '../../components';
import {
  getServerConfig, getServerStatus, isLocalOnly, MIN_TOKEN_LENGTH, mixedContentProblem, normaliseServerUrl, pairingLinkFor,
  parsePairingText, setServerConfig, subscribeServer,
} from '../../services/media-server';
import type { ServerSyncResult } from '../media/server-sync';

const inputClass = 'w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 py-2 text-washi-50 placeholder:text-washi-500';

function summary(r: ServerSyncResult): string {
  const parts = [
    r.imported.length && `added ${r.imported.length} (${r.imported.join(', ')})`,
    r.linked.length && `connected ${r.linked.length} you'd added by hand (${r.linked.join(', ')})`,
    r.removedDuplicates && `removed ${r.removedDuplicates} duplicate${r.removedDuplicates === 1 ? '' : 's'}`,
  ].filter(Boolean);
  const failed = r.failed.map((f) => `${f.title}: ${f.reason}`).join('; ');
  return (parts.length ? `Done: ${parts.join('; ')}.` : 'Your library already has every episode on the server.') + (failed ? ` Couldn't add ${failed}.` : '');
}

/** Settings → Media server: connect this browser to `shizen-media serve` on the learner's PC. */
export function MediaServerSection() {
  const status = useSyncExternalStore(subscribeServer, getServerStatus, getServerStatus);
  const config = getServerConfig();
  const [editing, setEditing] = useState(!config);
  const [url, setUrl] = useState(config?.url ?? 'http://localhost:8787');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ link: string; message: string } | null>(null);
  const urlId = useId();
  const tokenId = useId();

  const normalised = normaliseServerUrl(url);
  const problem = normalised ? mixedContentProblem(normalised) : null;
  const parsedKey = token.trim() ? parsePairingText(token) : null;
  const keyProblem = token.trim() && !parsedKey
    ? `That key is incomplete (it should be ${MIN_TOKEN_LENGTH}+ letters and numbers). Long links often get cut off when copied; paste the whole pairing link here instead.`
    : null;
  const onKeyChange = (text: string) => {
    setToken(text);
    const parsed = parsePairingText(text);
    if (parsed?.url) setUrl(parsed.url);
  };
  const copyLink = async () => {
    if (!config) return;
    const link = pairingLinkFor(config, location.origin + import.meta.env.BASE_URL);
    try {
      await navigator.clipboard.writeText(link);
      setCopied({ link, message: 'Copied. Send it to yourself (for example by email or a note to yourself) and open it on the other device.' });
    } catch {
      setCopied({ link, message: "This browser didn't allow copying. Select the whole link below and copy it." });
    }
  };

  const check = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { syncFromServer } = await import('../media/server-sync');
      const r = await syncFromServer();
      setNote(r ? summary(r) : null);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!normalised || !parsedKey) return;
    setServerConfig({ url: normalised, token: parsedKey.token });
    setToken('');
    setEditing(false);
    void check();
  };

  return (
    <Card as="section" aria-labelledby="media-server-title">
      <SectionHeader id="media-server-title" title="Media server" kanji="配信"
        description="Your PC serves your episodes to SHIZEN: new ones appear in Media on their own, and videos and real-line audio play here and on your phone without choosing files." />
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          {status.state === 'off' && <Pill tone="neutral">Not set up in this browser</Pill>}
          {status.state === 'checking' && <Pill tone="neutral">Checking…</Pill>}
          {status.state === 'ok' && <Pill tone="wakatake">Connected · {status.episodes} episode{status.episodes === 1 ? '' : 's'}</Pill>}
          {status.state === 'error' && <Pill tone="kohaku">Can't reach it</Pill>}
          {config && <span className="font-mono text-xs text-washi-400">{config.url}</span>}
        </div>
        {status.state === 'error' && <p role="alert" className="text-kohaku-300">{status.message}</p>}

        {config && !editing ? (
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check for new episodes'}</Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>Change</Button>
            {!isLocalOnly(config.url) && (
              <Button variant="secondary" onClick={() => void copyLink()}>Copy link for another device</Button>
            )}
            <Button variant="ghost" onClick={() => { setServerConfig(null); setEditing(true); setNote(null); }}>Disconnect</Button>
          </div>
        ) : (
          <div className="grid gap-3">
            <label htmlFor={urlId} className="grid gap-1 text-washi-300">
              Address
              <input id={urlId} className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://localhost:8787" autoComplete="off" spellCheck={false} />
            </label>
            {problem && <p className="text-kohaku-300">{problem}</p>}
            <label htmlFor={tokenId} className="grid gap-1 text-washi-300">
              Key (or paste the whole pairing link)
              <input id={tokenId} type="password" className={inputClass} value={token} onChange={(e) => onKeyChange(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
            {keyProblem && <p className="text-kohaku-300">{keyProblem}</p>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!normalised || !parsedKey || !!problem} onClick={save}>Connect</Button>
              {config && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
          </div>
        )}
        {note && <p role="status" className="text-washi-300">{note}</p>}
        {copied && (
          <div className="grid gap-1.5">
            <p role="status" className="text-washi-300">{copied.message} It contains the server's key, so don't post it anywhere.</p>
            <input readOnly aria-label="Pairing link for another device" className={`${inputClass} font-mono text-xs`} value={copied.link}
              onFocus={(e) => e.currentTarget.select()} />
          </div>
        )}

        <details className="max-w-prose text-washi-400">
          <summary className="cursor-pointer text-washi-300">How to set it up</summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-relaxed">
            <li>
              On your PC, double-click <span className="text-washi-200">SHIZEN media server</span> on the desktop (or run{' '}
              <code className="font-mono text-xs">pnpm media:serve</code> in the SHIZEN folder). Keep it open while you study.
            </li>
            <li>
              It prints a pairing link. Opening it in this browser fills in the address and key here. The easier way is
              that link, not typing.
            </li>
            <li>
              New episodes: put the video and its Japanese subtitle file in a folder under <code className="font-mono text-xs">media/anime/</code>.
              The server prepares it within a few minutes and SHIZEN adds it the next time you open the app.
            </li>
            <li>
              On your phone: install Tailscale on the PC and the phone, run{' '}
              <code className="font-mono text-xs">tailscale serve --bg 8787</code> on the PC, and save the https address it
              prints in <code className="font-mono text-xs">generated/server/public-url</code>. The server then prints a
              phone pairing link. Only your own devices can reach it. Full steps: docs/MEDIA_SERVER.md in the SHIZEN folder.
            </li>
          </ol>
          <p className="mt-2">
            Your progress still syncs through your account. The server only hands your own episodes to your own devices,
            and only to a browser that has its key.
          </p>
        </details>
      </div>
    </Card>
  );
}
