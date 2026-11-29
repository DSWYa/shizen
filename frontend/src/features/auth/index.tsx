import { useState, type FormEvent, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../services/db';
import { useAuth } from '../../services/auth';
import { syncNow, useSyncStatus, type SyncStatus } from '../../services/sync';
import { backupFileName, exportAll, importAll } from '../../services/backup';

const input = 'w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white placeholder:text-white/40 focus:border-violet-400 focus:outline-none';
const primary = 'rounded-lg bg-violet-500 px-4 py-2 font-medium text-white hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'rounded-lg border border-white/15 px-4 py-2 text-white/90 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="mb-3 text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

function Message({ kind, children }: { kind: 'error' | 'info'; children: ReactNode }) {
  return (
    <p role={kind === 'error' ? 'alert' : 'status'}
      className={kind === 'error' ? 'mt-3 text-sm text-rose-300' : 'mt-3 text-sm text-violet-200'}>
      {children}
    </p>
  );
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setError(null); setInfo(null);
    try {
      const message = await fn();
      if (message) setInfo(message);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, info, run };
}

function PasswordForm() {
  const auth = useAuth();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, info, run } = useAction();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === 'sign-in') return auth.signInWithPassword(email, password);
      const { needsConfirmation } = await auth.signUpWithPassword(email, password);
      return needsConfirmation ? 'Account created. Open the confirmation link we emailed you, then sign in.' : undefined;
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm text-white/70">Email
        <input className={`${input} mt-1`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block text-sm text-white/70">Password
        <input className={`${input} mt-1`} type="password" required minLength={8}
          autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className={primary} disabled={busy} type="submit">{mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="text-sm text-violet-300 hover:underline"
          onClick={() => setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>
          {mode === 'sign-in' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </button>
      </div>
      {error && <Message kind="error">{error}</Message>}
      {info && <Message kind="info">{info}</Message>}
    </form>
  );
}

function EmailCodeForm() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, info, run } = useAction();

  const send = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await auth.sendEmailCode(email);
      setSent(true);
      return `We sent a 6-digit code to ${email}. It can take a minute to arrive.`;
    });
  };
  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run(() => auth.verifyEmailCode(email, code));
  };

  return (
    <div className="space-y-3">
      <form onSubmit={send} className="space-y-3">
        <label className="block text-sm text-white/70">Email
          <input className={`${input} mt-1`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button className={sent ? secondary : primary} disabled={busy} type="submit">{sent ? 'Send a new code' : 'Email me a code'}</button>
      </form>
      {sent && (
        <form onSubmit={verify} className="space-y-3">
          <label className="block text-sm text-white/70">6-digit code
            <input className={`${input} mt-1 tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
              maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button className={primary} disabled={busy || code.length !== 6} type="submit">Sign in</button>
        </form>
      )}
      <p className="text-xs text-white/50">For existing accounts only. Supabase&apos;s built-in email sends just a few messages per hour, so prefer password sign-in for everyday use.</p>
      {error && <Message kind="error">{error}</Message>}
      {info && <Message kind="info">{info}</Message>}
    </div>
  );
}

function SignInCard() {
  const [method, setMethod] = useState<'password' | 'code'>('password');
  const tab = (m: typeof method, label: string) => (
    <button type="button" role="tab" aria-selected={method === m} onClick={() => setMethod(m)}
      className={`rounded-md px-3 py-1.5 text-sm ${method === m ? 'bg-violet-500/20 text-violet-100' : 'text-white/60 hover:text-white'}`}>
      {label}
    </button>
  );
  return (
    <Card title="Sign in to sync">
      <p className="mb-4 text-sm text-white/60">
        Signing in keeps your progress in sync across devices. Anything you did while signed out is added to your account.
      </p>
      <div role="tablist" className="mb-4 flex gap-1">{tab('password', 'Password')}{tab('code', 'Email code')}</div>
      {method === 'password' ? <PasswordForm /> : <EmailCodeForm />}
    </Card>
  );
}

const STATE_TEXT: Record<SyncStatus['state'], string> = {
  'local-only': 'Saved on this device only',
  idle: 'Up to date',
  syncing: 'Syncing…',
  offline: 'Offline — changes will sync when you reconnect',
  error: 'Sync problem',
};

function SyncCard() {
  const sync = useSyncStatus();
  const openConflicts = useLiveQuery(async () => (await db.conflicts.toArray()).filter((c) => !c.resolvedAt).length, [], 0);
  const { busy, error, run } = useAction();
  return (
    <Card title="Sync">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-white/50">Status</dt><dd className="text-white">{STATE_TEXT[sync.state]}</dd>
        <dt className="text-white/50">Unsynced changes</dt><dd className="text-white">{sync.pending}</dd>
        <dt className="text-white/50">Last synced</dt>
        <dd className="text-white">{sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString() : 'Never'}</dd>
        {openConflicts > 0 && (<><dt className="text-white/50">Kept versions</dt>
          <dd className="text-amber-200">{openConflicts} local version{openConflicts === 1 ? '' : 's'} saved after edits on another device (a review screen is not built yet; they are included in backups)</dd></>)}
      </dl>
      {sync.error && <Message kind="error">{sync.error}</Message>}
      <button className={`${secondary} mt-4`} disabled={busy || sync.state === 'syncing' || sync.state === 'offline'}
        onClick={() => void run(async () => { await syncNow(); })}>
        Sync now
      </button>
      {error && !sync.error && <Message kind="error">{error}</Message>}
    </Card>
  );
}

function BackupCard() {
  const { busy, error, info, run } = useAction();
  const download = () => run(async () => {
    const blob = await exportAll();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'Backup downloaded.';
  });
  const restore = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      const r = await importAll(file);
      return `Imported ${r.inserted} new and ${r.updated} updated rows. ${r.skipped} were skipped because this device already had the same or a newer version.`;
    });
  };
  return (
    <Card title="Backup">
      <p className="mb-4 text-sm text-white/60">
        Download everything on this device as a JSON file. Importing merges a backup in and never replaces newer data.
      </p>
      <div className="flex flex-wrap gap-3">
        <button className={secondary} disabled={busy} onClick={() => void download()}>Download backup</button>
        <label className={`${secondary} cursor-pointer`}>
          Import backup
          <input type="file" accept="application/json,.json" className="sr-only" disabled={busy}
            onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {error && <Message kind="error">{error}</Message>}
      {info && <Message kind="info">{info}</Message>}
    </Card>
  );
}

export function Page() {
  const auth = useAuth();
  const { busy, error, run } = useAction();

  return (
    <div className="mx-auto max-w-lg space-y-5 text-white">
      <h1 className="text-2xl font-semibold">Account</h1>

      {!auth.configured && (
        <Card title="Sync isn't set up">
          <p className="text-sm text-white/70">
            This copy of SHIZEN was built without a Supabase project, so sign-in and sync are unavailable.
            Everything you do is saved in this browser on this device. Use a backup file to move or protect your data.
          </p>
        </Card>
      )}

      {auth.configured && auth.status === 'loading' && <p className="text-white/60">Checking sign-in…</p>}

      {auth.configured && auth.status === 'signed-out' && <SignInCard />}

      {auth.configured && auth.status === 'signed-in' && (
        <Card title="Signed in">
          <p className="text-sm text-white/70">Signed in as <span className="text-white">{auth.user?.email}</span>.</p>
          <p className="mt-2 text-xs text-white/50">Signing out keeps your data on this device. Unsynced changes sync the next time you sign in to this account.</p>
          <button className={`${secondary} mt-4`} disabled={busy} onClick={() => void run(() => auth.signOut())}>Sign out</button>
          {error && <Message kind="error">{error}</Message>}
        </Card>
      )}

      {auth.configured && auth.status === 'signed-in' && <SyncCard />}
      <BackupCard />
    </div>
  );
}
