# Local media (never committed)

Put media you legally own or can legally access here. Files stay on this PC: SHIZEN only
stores the transcript text and timestamps, and plays clips straight from your file.

## Adding anime episodes

With the media server running (desktop shortcut **SHIZEN media server**, see
`docs/MEDIA_SERVER.md`), dropping the files in place is all there is to it: the
server prepares the episode within a few minutes and SHIZEN imports it the next
time it opens. The steps below are what it does for you.

1. Make a folder per show and name episodes so they sort:
   ```
   media/anime/polar-bear-cafe/ep01.mkv
   media/anime/polar-bear-cafe/ep02.mkv
   media/anime/soul-eater/ep01.mp4
   ```
   If you have a Japanese subtitle file for an episode, put it next to it with the same
   name: `ep01.ja.srt` (or `.ass` / `.vtt`). It's more accurate than speech recognition. Files from another release (e.g. Jimaku) are
   synced to your video automatically, so their timing doesn't have to match.
2. Tell Claude the episodes are in, or run it yourself from the repo root:
   `uv run --project scripts/media shizen-media process media/anime/polar-bear-cafe`
   (`--dry-run` first shows what it will do). For each episode it skips anything already
   done, then:
   - **transcribe:** only when there's no Japanese subtitle file. Uses faster-whisper
     large-v3-turbo on the CPU, roughly 15–25 min per 24-min episode. The output is a
     *machine transcript* and SHIZEN labels it that way.
   - **tokenize:** splits the Japanese into words (SudachiPy) and writes
     `generated/bundles/anime/<show>/<episode>.shizen.json`. An English subtitle file
     next to the episode is ignored.
   - **proxy:** writes a small browser-friendly copy to `generated/proxies/anime/<show>/`. Many
     downloads use HEVC/x265 video or FLAC audio, which browsers can't play.
3. In SHIZEN: **Media → Add media**. Enter the title and episode, choose the
   `.shizen.json` bundle as the transcript, and attach the video, preferably the proxy `.mp4`.
4. From then on, **Learn** opens with a real 1–8 s clip from your episodes whenever a
   word you're learning appears in one. The Media page has the full transcript and the
   viewing modes.

Encrypted "offline downloads" from streaming apps can't be used: they only play inside
the app. Clips play on this PC only; the phone can't reach this folder.
