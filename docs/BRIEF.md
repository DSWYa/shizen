# SHIZEN product brief (condensed from the owner's master instructions, 2026-11-29)

SHIZEN is an adaptive Japanese-learning environment, not a flashcard app. It
teaches through authentic media, practical communication, listening, reading,
writing and speaking. It works on desktop and phone, is hosted on GitHub Pages
with a Supabase backend, and stays usable without Claude running.

## Core loop
Encounter authentic Japanese → understand it → identify useful vocab and grammar
→ retrieve it without looking → use it in a new context → produce original
Japanese → revisit it with spaced repetition. Every feature serves this loop.

## The learner
An adult English speaker who reads kana but can't write some kana from memory.
Interests: anime, manga, gaming, computers and tech, music, everyday life in
Japan. Preserve any earlier progress. None was found on this PC as of
2026-11-29.

## Non-negotiables
- No AI call for routine operations. Logic is deterministic and local.
- Free tiers only. Never expose the secret key. RLS on every user table. No
  secrets or media in git.
- No hearts, XP grinding, streak penalties, arbitrary quotas, giant review
  queues, forced multiple choice or unnatural textbook sentences.
- Missing a day never creates a punishing backlog.
- Never confuse recognition with production. Never use the same sentence as the
  only way to review an item.
- Label register on everything (casual, polite, rough, archaic, stylized,
  anime-specific).
- Clearly separate authentic dialogue, human-written examples and AI-generated
  practice sentences. Never invent dialogue and attribute it to a show.
- Don't bypass DRM, scrape streaming services or download copyrighted material.
- Estimated coverage is not demonstrated comprehension. Say so.
- Be honest about the limits of speech recognition and handwriting evaluation.

## Navigation
Home, Learn, Review, Media, Vocabulary, Progress, Settings.

**Home** answers: what should I learn today, how long will it take, what do I
need to review, what am I improving, and what have I learned recently. It has a
daily lesson card, quick modes, the review queue, goals, recent vocabulary, a
progress overview, recommended media and an optional consistency indicator with
no penalty. The next action is always obvious.

## Visual design
Dark by default (deep charcoal and black), purple and violet accents, subtle
Japanese-inspired details, clean type, rounded cards, subtle animation, clear
progress visuals and quality media artwork. The phone layout is designed on its
own terms, not a shrunk desktop layout.

## Daily modes
- **Low Energy (about 2 min):** a tiny listening or vocab exercise and one or
  two retrieval questions.
- **Normal (about 7 min):** one authentic encounter, a short explanation,
  comprehension questions, one production exercise and an optional review.
- **Deep Dive (about 20 min):** longer media, grammar, more listening, writing or
  speaking, and contextual exercises.

## Curriculum
Usefulness first. Priority = spoken frequency 0.30 + usefulness 0.30 + personal
interest 0.20 + lesson relevance 0.10 + media exposure 0.10. These weights are
tunable. Topics: errands (konbini, shopping, prices, paying, ordering, asking
where things are, asking for help); social (introductions, hobbies, friends,
reactions); getting around (trains, stations, directions, time, transfers);
daily life; personal interests. Later: past and future, opinions, experiences,
problems, longer conversations.

**Milestones**, each with measurable can-dos: (1) introduce myself, (2) order
food and drinks, (3) shop, (4) navigate Japan, (5) casual conversation, (6) make
friends and plans, (7) daily life, (8) handle problems, (9) opinions and
experiences, (10) natural conversation.

Sources: NINJAL CEJC (spoken), BCCWJ (written) and Japan Foundation IRODORI.
Keep spoken and written frequency separate. Anime is not representative
everyday speech. For each word, record when you'd hear it, when you'd say it, and
whether it's for comprehension, production or both. Mark each word as active,
passive or recognition.

## Media
Anime, TV, film, manga, podcasts and YouTube. Import SRT, ASS/SSA, VTT, plain
text and other transcript formats. Support local video and audio, FFmpeg,
faster-whisper and SudachiPy. Manga OCR comes later. The library shows artwork,
title, type, episode, difficulty, a coverage estimate, known grammar, new vocab,
status and whether a transcript exists, and can be filtered.

**Viewing modes:**
- **Learning:** JP subs, furigana by kanji knowledge, tap for meaning, new vocab
  highlighted.
- **Challenge:** hide what's known.
- **Listening:** no subs.
- **Exploration:** clickable transcript, explanations, line replay.

**Clips:** index timestamps and generate and cache 3–10 s clips on demand. Never
pre-render everything.

## Lesson flow (normal)
Play a clip with no subs → ask what was understood → reveal the transcript →
explain → introduce 1–3 new items → explain one grammar point at most → replay
→ comprehension questions → use it in a new sentence → optionally shadow. Teach
spoken variants (なにをしているの → なにしてるの).

## SRS
FSRS. Reviews use **different** sentences that test the same concept, kept
mostly familiar. Track separately: reading, listening, recall, written
production, spoken production and grammar application, plus handwriting.
Prioritise weaknesses. Mistakes feed reinforcement, never punishment.

## Kana and kanji
A handwriting canvas (mouse, touch, stylus): prompt "nu" → the learner writes ぬ
→ self-check. Start with weak kana. Track recognition and handwriting
separately. Teach kanji through vocabulary, with each word independent (学生 ≠
生まれる). Script progression: 0–2 recalls kana, 3–4 kana plus kanji, 5–7
furigana, 8+ no furigana (tunable). Build the kanji relationship graph
automatically.

## Writing and speaking
Translation, sentence building, personal sentences, journal prompts, situational
responses and grammar application. Move from guided to open-ended. No default
word banks. Use browser voice input where available for repeating, shadowing,
answering, original sentences and scenarios. Error correction accepts valid
alternatives and distinguishes typos, vocabulary, particles, grammar,
unnaturalness and register. It never fails the whole sentence for one part,
gives short explanations, keeps the original and corrected versions, and tracks
recurring errors.

## Conversation
Scenarios: ramen, recommendations, first meetings, hobbies, directions, plans,
shopping, lost items. Accept many valid answers (おすすめはなんですか / なにがおすすめですか
/ おすすめをおしえてください) and explain the differences.

## Immersion
Optional. Gradually replace UI labels and instructions with known Japanese, with
tap-to-translate. Never make it incomprehensible. Personalise around interests
without forcing them into every sentence.

## Progress
Real ability, not vanity metrics: per-skill mastery, kana handwriting, kanji
recognition, retention, conversation, trends, weak areas with recommended
practice, and a history of lessons, vocab, reviews, writing, conversations and
media.

## Phases
0. Environment and planning
1. Hosted foundation (UI, auth, migrations, RLS, CI deploy)
2. Vocab and curriculum
3. Daily learning
4. SRS
5. Media
6. Writing and handwriting
7. Speaking and conversation
8. Advanced immersion
9. Reliability, security, accessibility and docs

**First milestone:** a deployed HTTPS site that looks excellent on desktop and
mobile, has a working dashboard and navigation, Supabase auth, and basic data
saved and retrieved with a secure DB, deployed by Actions.

## Approval needed from the owner
Destructive operations, paid services, security-sensitive changes, and major
architecture changes.
