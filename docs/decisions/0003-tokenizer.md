# ADR 0003: Japanese tokenization
Status: proposed (2026-11-29)

kuromoji.js is unmaintained. The plan:
1. **Browser:** longest-match against the SHIZEN lexicon, plus wanakana. This is
   enough to link subtitle text to known items.
2. **Optional in-browser full tokenizer:** lindera-wasm with a self-hosted IPADIC
   dictionary of about 10.5 MB, lazy-loaded only on the Media pages.
3. **Local PC pipeline:** SudachiPy in `scripts/media/` produces token-annotated
   import bundles.
The media workstream will confirm the choice once it has prototyped it.
