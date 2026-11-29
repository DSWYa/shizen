# SHIZEN 自然

A personal, adaptive Japanese-learning environment: authentic media, practical communication,
contextual spaced repetition, handwriting, writing and speaking practice.

- Live: https://dswya.github.io/shizen/
- Architecture: [ARCHITECTURE.md](ARCHITECTURE.md) · Status: [PROJECT_STATUS.md](PROJECT_STATUS.md) · Media to get: [MEDIA_WISHLIST.md](MEDIA_WISHLIST.md)

## Develop
```
pnpm install
cp .env.example frontend/.env.local   # fill in public Supabase URL + publishable key
pnpm dev                              # http://localhost:5173/shizen/
pnpm test && pnpm typecheck && pnpm build
```
The app works without Supabase configured (local-only mode).
