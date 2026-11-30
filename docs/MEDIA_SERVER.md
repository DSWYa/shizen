# Media server: your PC serves your episodes

`shizen-media serve` runs on your PC. With it running:

- New episodes appear in SHIZEN → Media on their own. Put the video and its
  Japanese subtitle file in a folder under `media/anime/<show>/`. Within about
  5 minutes the server prepares the episode: it syncs the subtitles, adds
  meanings and makes a browser-friendly copy plus lesson audio. SHIZEN imports
  it the next time it opens.
- Videos and real-line audio stream from the PC, so you never choose a file in
  the browser. The phone gets the same episodes.
- Progress still syncs through your SHIZEN account (Supabase). Lessons, reviews
  and stats work even when the PC is off; only video and real-line audio need it.

## Why not drop Supabase and run everything from the PC?

The two do different jobs, and keeping both is the better setup:

- **Supabase holds your progress:** a few MB of rows. It's free, always
  online, and backed up. If the PC were the only server, you couldn't study on
  your phone while the PC is off or asleep, and losing the PC's disk would lose
  your progress.
- **The PC holds the media:** gigabytes of your own episodes. Those must never
  go to a cloud service (copyright, and the project rules), so the PC is the
  right place to serve them from.

## On this PC

1. Double-click **SHIZEN media server** on the desktop, or run `pnpm media:serve`
   in the SHIZEN folder. Keep the window open while you study.
2. The window prints a pairing link (`https://dswya.github.io/shizen/#media-server=…`).
   Open it once in Opera GX. Settings → Media server should then say
   **Connected · 3 episodes**, and your three episodes link up with their
   progress kept.
3. If Opera asks whether dswya.github.io may access devices on your local
   network, allow it. The app is reaching the server on this same PC.

The link contains the server's key. Don't post it anywhere. To make a new key
(every device must pair again), start the server with `--new-token`.

## On your phone (Tailscale)

The phone reaches the PC through [Tailscale](https://tailscale.com), a free
private network between your own devices. It gives the PC an HTTPS address,
which the app needs: browsers block plain-http addresses of other devices from
an https page. Nothing is opened to the internet.

1. Install Tailscale on the PC and on the phone, and sign in to the same account
   on both. (Account creation and sign-in are yours to do.)
2. In the Tailscale admin console → DNS, turn on **MagicDNS** and
   **HTTPS Certificates**.
3. On the PC, in a terminal: `tailscale serve --bg 8787`. It prints an address
   like `https://your-pc.your-tailnet.ts.net`.
4. Save that address so the launcher always uses it. In PowerShell, from the
   SHIZEN folder:
   `Set-Content generated\server\public-url https://your-pc.your-tailnet.ts.net`
5. Restart the media server. It now also prints a phone pairing link. Send it
   to yourself (for example in a note to yourself) and open it on the phone.
6. On the phone, sign in to SHIZEN with the same account so progress syncs.

With Tailscale on, the phone streams from the PC wherever you are, as long as
the PC is on and the server is running.

## On any device, with nothing to install (Tailscale Funnel)

This is the setup in use on this PC. Only the PC runs Tailscale. Funnel gives the
server a public https address, so any browser can pair with it:

1. Install Tailscale on the PC and sign in (`winget install Tailscale.Tailscale`).
2. `tailscale funnel --bg 8787`. The first time, it prints a link to enable
   Funnel (and HTTPS) for the tailnet. Open it and click Enable.
3. Save the address it prints in `generated\server\public-url` and restart the
   media server. It then prints a pairing link for other devices.
4. Open that link once on each computer or phone, and sign in to SHIZEN there.

The server is then reachable from the internet. The episode list needs the key,
and file links are signed and expire, but the pairing link works like a password:
don't share it. If it leaks, restart the server with `--new-token` and pair your
devices again. To turn Funnel off: `tailscale funnel --https=443 off`.

## Starting it with Windows (optional)

To have the server start when you log in, copy the desktop shortcut into your
Startup folder (Win+R → `shell:startup`).

## What it serves, and to whom

- It listens on 127.0.0.1 only (this PC). Other devices reach it only through
  `tailscale serve` (your own devices) or `tailscale funnel` (the internet).
- The episode list needs the key. File links are signed and expire after about
  a day, and only the files the library lists can be fetched (no paths).
- Only SHIZEN's own address (and the local dev server) may call it from a browser.
