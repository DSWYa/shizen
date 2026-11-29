# SHIZEN Curriculum Research

Prepared by Agent F (Research & Curriculum) on 2026-11-29.

This document is for SHIZEN's curriculum designers and seed-data engineers. It covers frequency corpora, the IRODORI textbook, open datasets and their licenses, learning-science evidence, a spec for each of the 10 milestones, and a starter vocabulary list for milestones 1–2.

**Honesty policy.** Claims marked **(verified)** were checked against a primary or official source on the research date. Claims marked **(verify)** could not be fully confirmed and must be checked before anyone relies on them, especially for licensing decisions. No frequency ranks or statistics have been invented. Where this document describes frequency qualitatively, that description is a judgment to be replaced by real corpus counts.

---

## (a) NINJAL corpora: CEJC and BCCWJ

NINJAL is the National Institute for Japanese Language and Linguistics (国立国語研究所).

### CEJC: Corpus of Everyday Japanese Conversation (日本語日常会話コーパス)

- **What it is.** A corpus of naturally occurring everyday conversation, published in March 2022. **(verified)**
  - Size: 200 hours, 577 conversations, about 2.4 million words.
  - Speakers: 1,675 conversant appearances, which correspond to about 862 distinct speakers.
  - Recording: 40 informants, balanced by gender and age, recorded their own daily lives. That accounts for 185 hours in 533 conversations; the remaining 15 hours in 44 conversations were recorded by situation.
  - A 20-hour "core" subset has extra manual annotation, such as dependency structure and dialogue acts.
  - Source: Koiso et al., "Design and Evaluation of the Corpus of Everyday Japanese Conversation," LREC 2022 (https://aclanthology.org/2022.lrec-1.599).
- **Access.** **(verified,** from https://www2.ninjal.ac.jp/conversation/cejc.html**)**
  - **Online search through 中納言 (Chūnagon):** free, but requires an application (無償・要申請). You can search by morphological information or by string and listen to the audio for each hit. You cannot download audio, and video is not available.
  - **Full data:** paid, under a usage contract. It includes audio, video, transcripts, annotations, and metadata.
  - The 2018 monitor version can no longer be used, as of April 2022.
- **Frequency data.** NINJAL publishes a CEJC **short-unit-word vocabulary list and word-count table** (短単位語彙表・語数表), version 2022.09. The lexicon covers every lemma down to frequency 1, and the files are distributed as xlsx inside a zip. A 2024 version adds 分類語彙表 (Word List by Semantic Principles) numbers. Anyone who publishes results using these lists must state the version name and cite at least one of the specified papers. **(verified,** from the list's 解説 PDF and the CEJC page**)**
- **License and redistribution: UNRESOLVED.** No explicit license (Creative Commons or other) for the CEJC vocabulary lists could be found on the pages that were fetched. The 解説 PDF could not be text-extracted during research.
  - NINJAL's 2022 dataset license policy (共同利用推進センター, effective 2022-04-01) says datasets are licensed **CC BY 4.0 in principle**. Datasets with rights issues get individual terms. **(verified** through a secondary report at current.ndl.go.jp/car/43006 and the policy PDF**)**
  - It is **not confirmed** that this policy applies to the CEJC lists.
  - **Action:** Read the license line in the downloaded 解説 PDF or README. If it is unclear, email NINJAL before redistributing.
  - **Until confirmed, SHIZEN must not ship CEJC-derived ranks or counts in its seed DB.** We may use the lists internally to *decide* priorities, and we may record a coarse band such as "high in CEJC" with a citation. That is a much smaller legal exposure than copying the list, but still confirm it.

### BCCWJ: Balanced Corpus of Contemporary Written Japanese (現代日本語書き言葉均衡コーパス)

- **What it is.** NINJAL's balanced written corpus of about 100 million words. It covers books, magazines, newspapers, white papers, Yahoo! Chiebukuro, blogs, and more. **(widely documented; verify the word count on the NINJAL site)**
- **Frequency lists.** The "BCCWJ Word List" is described as **"free for use for research or educational purposes."** **(verified,** from https://clrd.ninjal.ac.jp/bccwj/en/freq-list.html**)**
  - Downloads: short-unit list, long-unit list (v1 and v2), POS tables, and word-classification tables, as ZIPs, plus a PDF manual.
  - The v1.1 short-unit TSV (`BCCWJ_frequencylist_suw_ver1_1.tsv`) has about 185,137 rows.
- **License: restrictive, as far as could be confirmed.**
  - The v1.1 word-list 解説 document is marked **CC BY-NC-ND 3.0** (non-commercial, no derivatives). **(verified** in the search snippet; the TSV file's own license line was not seen**)**
  - The English download page names no license and says nothing about redistribution.
  - The 2022 CC BY policy *may* have superseded the older marking for some datasets, but that is not confirmed.
  - **Conclusion:** Treat BCCWJ lists as **not redistributable**, and assume "no derivatives" forbids shipping a modified or merged list. We can use them internally to inform which words we write lessons about. Our own lessons and word choices are our own work; the frequency list itself is not.
- **The 中納言 search UI** for BCCWJ is free with registration.

### Spoken versus written frequency: why it matters for SHIZEN

- **Different top words.** Spoken corpora like CEJC are dominated by items rare in writing:
  - backchannels and responses (うん, そう, ああ, ええ)
  - fillers (えーと, あの, まあ, なんか)
  - sentence-final particles (ね, よ, じゃん)
  - casual verb forms (〜てる, 〜ちゃう)
  - deictics (これ, それ, あれ)
  
  Written corpora like BCCWJ over-represent:
  - nominal and Sino-Japanese vocabulary (〜的, 〜性, 関係, 社会)
  - である-style copulas
  - formal conjunctions (しかし, また)
  
  These are expected patterns based on the corpus designs and general corpus-linguistics findings. Pull the actual ranks from the lists before quoting numbers.
- **Neither corpus covers service encounters well.** Ordering and paying phrases (お会計お願いします, 店内でお召し上がりですか) are formulaic and extremely common *for a learner's needs*. They are rare in general corpora, because CEJC samples conversations among people who know each other plus some service situations, and BCCWJ is written text.
- **Design rule.** Rank vocabulary by **usefulness for the milestone scenario first**, then by spoken frequency, then by written frequency. Store the source of each priority decision in the DB.
- **Other spoken corpus, for reference.** NINJAL's CSJ (Corpus of Spontaneous Japanese) is mostly monologue: academic and simulated presentations. It is less relevant to conversation. Licensing is paid **(verify)**.

---

## (b) IRODORI: structure and license

- **Publisher.** The Japan Foundation Japanese-Language Institute, Urawa.
- **Basis.** **JF Can-do for Life in Japan** (JF生活日本語Can-do), published in 2019. It aligns with the JF Standard, which is CEFR-like. **(verified)**
- **Levels.** **(verified)**

  | Level | CEFR-like band | Notes |
  |---|---|---|
  | Starter | A1 | 18 lessons, about 80–100 hours, about 150–180 minutes of activity per lesson. Opens with "Japanese in the classroom." |
  | Elementary 1 | A2 | 18 lessons |
  | Elementary 2 | A2 | 18 lessons |
  | Pre-Intermediate | A2/B1 | 18 lessons. First edition 31 March 2026, announced June 2026. |

  After Pre-Intermediate, JF points learners to *Marugoto*.
- **Topics.** Lessons are grouped in pairs under topics.
  - Starter Topic 1 is "Starting to Speak Japanese": L1 "Good morning!" and L2 "I'm sorry, I don't really understand." **(verified)**
  - Later Starter topics cover self, food, home and town, daily life, days off, shopping and going out, and health. That list is from general knowledge of the book and was **not verified** against the table of contents. Pull the official topic list from irodori.jpf.go.jp before mapping lessons to milestones.
- **Can-do statements.** Every lesson lists can-do statements describing tasks rather than grammar. The complete JF Can-do for Life in Japan list (341 items) is a public PDF from the Japan Foundation: https://www.jfstandard.jpf.go.jp/pdf/202310_seikatsu_cando_list_all.pdf **(verified that it exists)**. Each item carries a level, a JF number, and a skill type. JF notes that the list is still being verified and may be revised.
- **License.** **(verified,** from irodori.jpf.go.jp/en/privacy.html and the FAQ**)**
  - Allowed:
    - Private use, and use at schools or educational institutions. That includes storing files on your own device and using them in classes.
    - Adapting text for classes. You may edit, reformat, or convert it to slides (FAQ Q25–26).
    - Publishing free materials derived from IRODORI, with a source credit (Q28).
  - Not allowed:
    - Commercial use.
    - Selling derived materials.
    - Altering the illustrations (Q27).
    - Using site content to make "unrelated" educational materials.
  - JF can change the terms without notice. Contact: nc_shinkyozai＠jpf.go.jp.
- **Can SHIZEN reference or adapt IRODORI can-do statements?**
  - **Referencing is fine.** "Aligned with IRODORI Starter L3" in our docs or the UI is a citation, not reproduction.
  - **Adapting for a private, non-commercial personal app** is consistent with the personal-study allowance. For anything public, the rule that derived materials must be free and credited applies.
  - **Do not copy JF's statements verbatim into the seed DB** if SHIZEN might ever be distributed or monetized. Write SHIZEN's own can-do statements in our own words, as section (e) does, and store an optional `irodori_ref` field such as "Starter L1".
  - The JF Can-do list PDF has no explicit license that we found. Treat it the same way as IRODORI.
  - If SHIZEN goes public, email JF for permission.

---

## (c) Open data sources for seeding the database

| Source | What it contains | License | Attribution and other obligations | Fit for SHIZEN |
|---|---|---|---|---|
| **JMdict / JMdict_e** (EDRDG) | Japanese–multilingual dictionary: readings, glosses, POS, priority tags (news1, ichi1, spec1, gai1, nfXX) | **CC BY-SA 4.0** **(verified,** edrdg.org/edrdg/licence.html**)** | See note 1 below the table. | **Primary dictionary seed.** Its priority tags give a usable, legally redistributable rough frequency signal. Note they are old and derived from newspapers. |
| **KANJIDIC2** (EDRDG) | Kanji readings, meanings, stroke counts, grade, JLPT (old 4-level), frequency rank (newspaper-based) | **CC BY-SA 4.0** **(verified)**. Some contributed fields carry their own terms, for example SKIP codes. | Same as JMdict. Check field-level terms before using SKIP. | Kanji metadata. The `freq` field is a newspaper-frequency rank: written, not spoken. |
| **RADKFILE / KRADFILE** (EDRDG) | Kanji component decomposition | **CC BY-SA 4.0** **(verified)** | Same as JMdict | Handwriting and recognition aids |
| **KanjiVG** (stroke-order SVGs) | Stroke order and direction for kanji and kana | CC BY-SA 3.0 **(verify** at kanjivg.tagaini.net**)** | Attribution, share-alike | **Directly useful for the kana-writing weakness:** stroke-order animation and stroke checking |
| **Tatoeba** | Example sentences with translations; some audio | Sentences **CC BY 2.0 FR**. A **CC0** subset is downloadable separately. Many Japanese–English pairs come from the public-domain Tanaka Corpus. **(verified,** tatoeba.org/en/downloads**)** | See note 2 below the table. | Example sentences. Quality varies, so filter for native-owned Japanese sentences. Prefer the CC0 subset when attribution plumbing is hard. |
| **FrequencyWords** (hermitdave) | Word frequency from OpenSubtitles 2016/2018 | Content **CC BY-SA 4.0**, code MIT **(verified,** GitHub README**)** | Attribution, share-alike | The best openly licensed *spoken-ish* frequency list. Subtitles are scripted speech, closer to conversation than newspapers. Japanese tokenization quality is unknown and the source subtitles are noisy, so treat it as a rough signal. |
| **wordfreq** (Robyn Speer) | Multi-source frequencies for `ja`: Wikipedia, subtitles, web, Twitter, Reddit | Code Apache 2.0. Data CC BY-SA 4.0, with source-specific attribution requirements (OpenSubtitles, SUBTLEX). **(verified)** | Attribution, share-alike | Good blended signal. **Frozen:** a snapshot through about 2021 that will not be updated (SUNSET.md). |
| **CEJC vocabulary list** | Spoken frequency, the best quality available | **Unconfirmed** (see section a) | Must cite NINJAL papers. Redistribution is unknown. | Internal use only until confirmed |
| **BCCWJ word list** | Written frequency | "Free for research/educational purposes." Documentation marked CC BY-NC-ND 3.0. | Non-commercial, no derivatives (assumed) | Internal reference only. Do not ship it. |
| **JLPT-tagged word lists** (community, e.g., Jonathan Waller's) | Unofficial JLPT N5–N1 tags | Varies. Waller's lists are commonly reported as CC BY **(verify)**. The JLPT has not published official lists since 2010. | Varies | Optional level tags only. Do not treat them as authoritative. |

Notes on obligations:

1. **JMdict, KANJIDIC2, and RADKFILE/KRADFILE (EDRDG):**
   - Credit EDRDG in the documentation and on the website.
   - Ship copies of the licence and documentation files with the software, or links to them where packaging doesn't allow copies.
   - Apps must show the acknowledgement on an "About" or "Sources" screen. The launch page alone is not enough.
   - Websites with a dictionary function need an acknowledgement on each screen that shows the words.
   - Distributed derived files must be under the same or a compatible license (share-alike).
   - You must not claim copyright over EDRDG material.
   - Copies must be kept updated. The guideline for web dictionary servers is at least monthly.
   - Commercial use is OK. The software does not need to be open source.
2. **Tatoeba:**
   - CC BY means crediting Tatoeba and the sentence authors, and linking the license.
   - Each audio file has its own license. If an audio file's license field is empty, it may **not** be reused outside Tatoeba.

**Seed-DB recommendations**
1. Store `source`, `license`, and `attribution` columns on every imported row. Store a `source_version` and date as well, because EDRDG requires updates.
2. Keep CC BY-SA data (JMdict, KANJIDIC2, FrequencyWords, wordfreq) in its own tables or files. If we distribute those tables or files, they stay CC BY-SA. Our own app code is unaffected. EDRDG explicitly allows bundling with closed or sold software.
3. Build an About/Sources screen on day 1. EDRDG requires it.
4. Treat NINJAL data as internal-only until a license is confirmed in writing.
5. Do not seed from IRODORI or Japan Foundation text.

---

## (d) Learning-science evidence for design

Citations are to well-known primary papers. Bibliographic details marked **(verified)** were checked; others are standard references to re-check before publishing anything externally.

1. **Spacing effect.** Distributed practice beats massed practice for long-term retention.
   - Cepeda, Pashler, Vul, Wixted & Rohrer (2006), "Distributed practice in verbal recall tasks: A review and quantitative synthesis," *Psychological Bulletin* 132(3), 354–380.
   - Cepeda et al. (2008), *Psychological Science* 19(11), 1095–1102: the optimal gap grows with the desired retention interval.
   - **Design:** an SRS for vocabulary and phrases, with intervals that expand.
2. **Retrieval practice (the testing effect).** Recalling information strengthens memory more than re-studying it.
   - Roediger & Karpicke (2006), *Psychological Science* 17(3), 249–255.
   - Karpicke & Roediger (2008), "The critical importance of retrieval for learning," *Science* 319, 966–968 **(verified)**. The participants learned *foreign-language vocabulary*. Repeated testing produced a large benefit on delayed recall. Repeated study after an item was recalled had no effect. Learners' predictions of their own performance were uncorrelated with how they actually did.
   - Rowland (2014), meta-analysis, *Psychological Bulletin* 140(6), 1432–1463.
   - Dunlosky et al. (2013), *Psychological Science in the Public Interest* 14(1), 4–58, rates practice testing and distributed practice as "high utility."
   - **Design:** prefer production prompts (EN→JP, audio→meaning, write the kana) over recognition-only prompts. Don't trust users' self-ratings alone.
3. **FSRS versus SM-2.**
   - FSRS is the Free Spaced Repetition Scheduler, a DSR (difficulty, stability, retrievability) memory model fit to each user's review logs.
   - Ye, Su & Cao (2022), "A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling," KDD '22.
   - Open benchmark: open-spaced-repetition/srs-benchmark, summarized at expertium.github.io/Benchmark.html. It uses about 10,000 Anki collections and about 350 million reviews after filtering. The FSRS-6 variant with recency weighting achieved lower log loss than Anki's SM-2 for **99.6% of users** **(verified** on the benchmark page**)**.
   - Caveat stated by the benchmark itself: SM-2 was not designed to predict recall probability, so the comparison needed added formulas.
   - SuperMemo disputes the methodology. That is a vendor position.
   - Exact log-loss values differ across versions and snapshots. Do not quote one without checking the repository.
   - **Design:** use FSRS (open-source implementations exist, e.g., `ts-fsrs` / `py-fsrs`, **verify** current package names and licenses). Default to a target retention of about 0.9, and allow per-user parameter optimization after enough reviews.
4. **Comprehensible input.**
   - Krashen's Input Hypothesis (Krashen 1982, *Principles and Practice in Second Language Acquisition*; 1985, *The Input Hypothesis*) holds that acquisition comes from understanding messages slightly beyond your current level.
   - The theory is influential but debated: its claims are hard to falsify, and some critics argue they understate explicit learning.
   - Vocabulary-coverage research gives practical thresholds:
     - Hu & Nation (2000): about 98% known-word coverage for unassisted comprehension of written fiction.
     - Nation (2006), *Canadian Modern Language Review* 63(1): about 6,000–7,000 word families for spoken English at 98%.
     - Webb & Rodgers (2009): TV programs need about 3,000 word families for 95% coverage.
     
     These are English studies. Equivalent Japanese figures are not established here, so **do not quote Japanese thresholds** without a source.
   - **Design:** SHIZEN's importer should compute coverage of known words per subtitle or transcript, and recommend media at or above about 95% coverage, with that threshold labelled as a heuristic.
5. **Output hypothesis.**
   - Swain (1985, 1995) argues that producing language makes learners notice gaps and test hypotheses. Input alone left Canadian French-immersion students' grammar inaccurate.
   - Long's Interaction Hypothesis (1996) emphasizes negotiating meaning in conversation.
   - **Design:** each milestone ends with production tasks: role-play scripts, typed or spoken answers, and AI conversation, with feedback that focuses on form.
6. **Formulaic sequences.** Learners benefit from memorizing whole chunks for high-frequency functions (Wray 2002, *Formulaic Language and the Lexicon*). Japanese service language is highly formulaic.
   - **Design:** treat phrases like お会計お願いします as single SRS items, and add the grammar analysis later.
7. **Handwriting and recall.**
   - Longcamp, Zerbato-Poudou & Velay (2005), *Acta Psychologica* 119(1), 67–79: children who practiced letters by handwriting recognized them better than children who typed.
   - James & Engelhardt (2012), *Trends in Neuroscience and Education* 1(1): handwriting letters engaged reading-related brain networks more than typing or tracing did.
   - For logographic and Japanese scripts:
     - Naka & Naoi (1995), *Memory & Cognition* 23(2), found that repeated writing helps memory of novel graphic forms *under some conditions*, and visual study was sometimes equivalent.
     - Tan et al. (2005), *PNAS* 102(24), linked writing skill to reading ability in Chinese children.
   - The evidence is suggestive, not conclusive, for adults learning kana.
   - **Design:** for the learner's specific weakness, which is *producing* kana from memory, practice is useful exactly as recall: write from a sound prompt, then compare with the KanjiVG stroke order. Space it like any other SRS item. Do not rely on tracing, which is a weaker form of retrieval.
8. **Desirable difficulties and interleaving.** Bjork (1994) and Rohrer & Taylor (2007) found that mixing item types such as similar kana (シ/ツ, ソ/ン, ぬ/め, わ/れ/ね) improves discrimination.
   - **Design:** interleave confusable kana in writing drills.

---

## (e) Milestone specifications

Conventions:
- Can-do statements are SHIZEN's own wording, not copied from JF.
- Grammar is listed in suggested learning order.
- "Register" notes say what to say versus what you will only hear.

### Milestone 1: Introduce myself
**Can-do (measurable)**
1. Greet appropriately for the time of day and setting (おはようございます, こんにちは, こんばんは). Test: choose the correct greeting in 5 of 5 audio scenarios.
2. Give a 4-sentence self-introduction (name, where from, job or study, one hobby) in under 30 seconds without notes.
3. Understand and answer お名前は？, どちらから？, お仕事は？, and 趣味は？ when spoken at natural speed.
4. Ask the other person the same questions back (〜さんは？).
5. Handle not understanding: すみません、もう一度お願いします / ゆっくりお願いします / わかりません.
6. Close the exchange: よろしくお願いします.

**Grammar (in order)**
1. N です / N じゃないです
2. は as topic marker
3. か for questions, and question words (なん, どこ, どちら)
4. の for possession or affiliation (IT の仕事)
5. も ("also")
6. 〜から来ました (as a chunk)
7. N が好きです
8. 〜をしています for job (as a chunk)

**Scenario phrases:** はじめまして。／〜です。／アメリカから来ました。／エンジニアをしています。／趣味はゲームです。／アニメが好きです。／日本語を勉強しています。／よろしくお願いします。／〜さんは？

**Register notes**
- Use です/ます style with everyone you've just met.
- Don't use あなた to address people. Use the person's name plus さん, or leave the subject out.
- Never attach さん to your own name.
- 〜と申します is humble and formal (business). Recognize it; you don't need to say it.
- 私 (わたし) is neutral for all genders. You will hear 僕 and 俺 in anime: 俺 is too rough for introductions.

### Milestone 2: Order food and drinks
**Can-do**
1. Respond to the entrance script: understand いらっしゃいませ (no reply needed) and 何名様ですか, and answer with a number of people.
2. Order 2 or more items with quantities using 〜を(二つ)ください / 〜をお願いします, at a restaurant, café, or konbini.
3. Ask whether something exists or is recommended: 〜はありますか / おすすめは何ですか.
4. Understand the 5 most common staff questions (order ready?, eat in or take out?, hot or iced?, size?, is that all?) and answer each.
5. Ask for the bill and pay: お会計お願いします, then カード使えますか.
6. Use the meal courtesies いただきます and ごちそうさまでした.

**Grammar**
1. これ／それ／あれ + ください
2. Counters 一つ〜十 and 一人／二人／〜名
3. N を ください / N を お願いします
4. 〜は ありますか
5. 〜に します ("I'll have …")
6. で (〜で, as in カードで, 店内で)
7. Polite-question recognition: お〜ですか and 〜でよろしいですか (passive only)

**Scenario phrases:** すみません！（calling staff）／これ（を）ください。／コーヒーを二つお願いします。／おすすめは何ですか。／〜にします。／店内で。／持ち帰りで。／お会計お願いします。／カード使えますか。／ごちそうさまでした。

**Register notes**
- Staff use **sonkeigo and kenjōgo** (お召し上がり, 少々お待ちください, お待たせしました, よろしいでしょうか). Learners only need to *recognize* these.
- Customers speak plain polite ください / お願いします. Customer speech is often minimal, so a bare noun plus お願いします is natural.
- Calling すみません！ to get a server's attention is normal in Japan.

### Milestone 3: Shop and make purchases
**Can-do**
1. Ask the price (いくらですか) and understand prices up to ¥99,999 spoken aloud.
2. Ask for an item, size, or color (〜はありますか / Mサイズはありますか / 他の色はありますか).
3. Ask to try something on or look (試着してもいいですか / 見てもいいですか).
4. Handle the checkout script: bag (袋はご利用ですか), point card, receipt, tax-free (免税), and payment method (現金／カード／QR決済, as spoken).
5. Decline politely (大丈夫です / けっこうです / また来ます).

**Grammar**
1. Numbers to 10,000 plus 円
2. いくら
3. この／その／あの + N
4. い- and な-adjectives (大きい, 安い, きれい)
5. もう少し + adjective
6. 〜てもいいですか
7. 〜がいいです
8. 〜をください (review)

**Scenario phrases:** これはいくらですか。／もう少し小さいのはありますか。／試着してもいいですか。／これにします。／袋はいりません。／大丈夫です。／免税できますか。

**Register notes**
- 大丈夫です is the all-purpose "no thanks." Its meaning depends on tone and context, so teach it with examples.
- Clerks' 〜でございます is the polite equivalent of です: recognize it only.

### Milestone 4: Navigate Japan
**Can-do**
1. Ask where a place is (〜はどこですか) and follow 2-step directions (まっすぐ, 右, 左, 〜を曲がって).
2. Buy or recharge a transit ticket or IC card and read key station signs (乗り換え, 出口, 〜行き, 各駅停車, 快速). Recognition only.
3. Ask which train or platform (〜に行きたいんですが、何番線ですか).
4. Ask how long or how far (どのくらいかかりますか).
5. Understand station and train announcements for the next stop, doors, and transfers, at the level of key nouns only.

**Grammar**
1. ここ／そこ／あそこ／どこ
2. に (destination) and で (location of action)
3. へ
4. Verb ます forms: 行きます, 乗ります, 降ります
5. 〜たいです
6. 〜んですが (softened request opener)
7. Te-form for sequence (曲がって、まっすぐ行って)
8. Time and duration (〜分, 〜時間)

**Scenario phrases:** すみません、駅はどこですか。／〜に行きたいんですが。／この電車は〜に止まりますか。／何番線ですか。／どのくらいかかりますか。／ありがとうございました、助かりました。

**Register notes**
- Station announcements are formal (まもなく, 参ります, ご注意ください): recognize only.
- When asking strangers, start with すみません and use ます forms.

### Milestone 5: Casual conversation
**Can-do**
1. Switch to plain (casual) style with a peer who invites it, and switch back with strangers or seniors.
2. Use and understand backchannels (うん, そう, へえ, なるほど, そうなんだ) to keep a conversation going.
3. Talk about likes and dislikes and ask follow-ups (〜好き？ 何が好き？ どうして？).
4. Talk about recent past activities in 3 or more casual sentences (昨日ゲームした、楽しかった).
5. Understand common casual contractions (〜てる, 〜ちゃう, じゃん, って) in slow natural speech.

**Grammar**
1. Plain (dictionary) form, plain negative 〜ない, plain past 〜た／〜なかった
2. Adjective past (楽しかった, 好きだった)
3. ね／よ
4. 〜から (because)
5. 〜けど (softener and "but")
6. Casual questions without か (rising intonation)
7. 〜てる
8. 〜って (quotative, "I heard")

**Scenario phrases:** 最近どう？／そうなんだ！／へえ、いいね。／何のゲームやってる？／それ、めっちゃ面白いよ。／私も！

**Register notes**
- **This is where anime-style speech becomes a trap.** 〜だぜ, 〜わ (stylized feminine), 俺様, and ござる are character speech: recognize them, don't produce them.
- めっちゃ is common Kansai-origin slang, fine with friends.
- Never use casual style with service staff or new acquaintances who are older than you.

### Milestone 6: Make friends and arrange plans
**Can-do**
1. Invite someone (〜ない？ / 〜ませんか / 一緒に〜しよう) and respond to invitations, including a soft refusal (ちょっと…).
2. Propose and negotiate a day, time, and place (土曜日はどう？ 何時がいい？ 〜で会おう).
3. Exchange contacts (LINE交換しない？) and understand basic LINE message style.
4. Confirm and change plans (ごめん、ちょっと遅れる / 〜に変えてもいい？).
5. Thank someone and close (今日は楽しかった、またね).

**Grammar**
1. 〜ませんか / 〜ましょう / volitional 〜(よ)う
2. Days, dates, and times
3. 〜はどう？
4. 〜で会う (place で + meeting point に)
5. 〜てもいい？
6. 〜ことができる / potential form
7. Soft refusal with ちょっと + trailing off

**Scenario phrases:** 今度一緒にゲームしない？／いいね、行こう！／土曜日はちょっと…／何時にする？／駅で会おう。／LINE交換しよう。／ごめん、五分遅れる。

**Register notes**
- Refusing directly (いやです) is face-threatening. Use ちょっと… or 〜はちょっと難しいかも.
- Many people mix styles: polite to new acquaintances who are older, casual once invited (タメ口でいいよ).

### Milestone 7: Talk about daily life
**Can-do**
1. Describe a typical day with times and sequence (7時に起きて、9時から仕事して…).
2. Talk about frequency (毎日, よく, 時々, あまり〜ない, 全然〜ない).
3. Describe work or study in tech and computer terms (プログラミング, 在宅勤務, 会議, パソコン).
4. Talk about home, chores, and the neighborhood.
5. Understand a 2-minute everyday monologue at learner podcast speed (e.g., Teppei).

**Grammar**
1. Te-form chaining
2. 〜てから
3. 〜前に／〜後で
4. Frequency adverbs with negatives
5. 〜ながら
6. 〜ことがある (sometimes)
7. Transitive and intransitive pairs (つける／つく)

**Scenario phrases:** 毎朝コーヒーを飲みながらメールをチェックします。／週に二回ジムに行きます。／最近、在宅勤務が多いです。／休みの日はだいたい家でゲームしてます。

**Register notes**
- Both styles are needed here: polite for colleagues, casual for friends. Drill the same content in both.

### Milestone 8: Handle common problems
**Can-do**
1. Say you're sick and describe symptoms at a pharmacy or clinic (頭が痛いです, 熱があります, 〜からです).
2. Report a lost item and describe it (財布をなくしました、黒くて小さいです).
3. Ask for help or an English speaker politely (すみません、助けてください / 英語を話せる人はいますか).
4. Handle a wrong order or a problem in a shop or hotel (これ、頼んでないんですが…).
5. Understand emergency and warning words (危ない, 止まって, 地震, 避難). Recognition only.

**Grammar**
1. 〜んです (explaining a situation)
2. 〜てしまいました
3. 〜が痛い
4. Adjective te-form for descriptions (黒くて)
5. 〜てください
6. 〜ないでください
7. 〜たほうがいい (understand advice)
8. Potential form review

**Scenario phrases:** すみません、ちょっといいですか。／財布をなくしてしまったんですが。／これ、注文と違うんですが…。／熱があって、のどが痛いです。／救急車を呼んでください。

**Register notes**
- Complaints in Japanese are indirect. 〜んですが plus trailing off is more effective than direct statements.
- Know that 119 is the number for fire and ambulance, and 110 for police.

### Milestone 9: Explain opinions and experiences
**Can-do**
1. Give an opinion with a reason (〜と思います、なぜなら／〜から).
2. Talk about past experiences (〜たことがあります) and tell a short story in 5 or more sentences with sequencing.
3. Compare things (AよりBのほうが, 一番).
4. Recommend media and explain why (このアニメ、ストーリーがいいからおすすめ).
5. Agree, disagree softly, and hedge (そうですね、でも…／〜かもしれない).

**Grammar**
1. 〜と思う
2. 〜たことがある
3. Comparatives
4. 〜し、〜し
5. 〜かもしれない／〜でしょう
6. 〜そう／〜みたい／〜らしい (appearance and hearsay)
7. Relative clauses (昨日見た映画)
8. 〜のは〜です

**Scenario phrases:** 個人的には〜と思います。／〜に行ったことがありますか。／前は〜だったけど、今は…。／それはちょっと違うかも。

**Register notes**
- Japanese opinion-giving hedges heavily. Bare assertions like 〜だ！ sound blunt.
- Anime arguments are not models for real disagreement.

### Milestone 10: Natural conversation
**Can-do**
1. Sustain a 10-minute conversation on familiar topics with natural backchanneling and turn-taking.
2. Repair breakdowns yourself: paraphrase, ask what a word means (〜ってどういう意味？), check understanding.
3. Understand a casual native-to-native exchange from TV at about 70% gist. The threshold is a SHIZEN heuristic, not a research figure.
4. Shift register appropriately within one interaction (customer to staff, friend to friend, junior to senior).
5. Use common fillers and discourse markers naturally (えーと, あの, まあ, なんか, ていうか).

**Grammar**
1. Sentence-final nuance (よね, かな, っけ, じゃない？)
2. Conditionals (たら／ば／と／なら)
3. Passive and causative (recognition, then use)
4. Basic keigo set (いらっしゃる, おっしゃる, いただく, 申す) for active use in formal settings
5. Casual elisions (〜とく, 〜なきゃ, 〜ちゃった)

**Scenario phrases:** えーと、なんていうか…／それってどういう意味？／あ、そういうことか。／〜だっけ？／じゃ、そろそろ。

**Register notes**
- Fillers and backchannels sit at the top of spoken-frequency lists (see section a). Teaching them here, or earlier for recognition, is justified by CEJC-type data.
- Learners who never use them sound robotic.

---

## (f) Initial vocabulary priority list: milestones 1–2 (81 items)

Column meanings:
- **Use:** A = active (say it), P = passive (understand it when heard), R = recognition only (read or know it exists).
- **Spoken-frequency note:** a **qualitative judgment, not measured**. "Core-spoken" means a function word or response expected to be very frequent in everyday talk. "Service-script" means very frequent in service encounters but probably rare in general corpora. "Medium" means ordinary content vocabulary. Replace these with CEJC ranks once licensing is confirmed (section a). JMdict priority tags (news1, ichi1, spec1) can be attached legally from the JMdict import.

| # | Word | Kana | Meaning | POS | MS | Use | When you'd hear it | When you'd say it | Register | Spoken-freq note |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | はじめまして | はじめまして | Nice to meet you (first meeting) | expression | 1 | A | Meeting anyone new | Start of any self-intro | Polite, neutral | Medium; formulaic |
| 2 | よろしくお願いします | よろしくおねがいします | Please treat me well / I look forward to working with you | expression | 1 | A | End of introductions, start of work | End of your self-intro; when asking favors | Polite | High in introductions and requests |
| 3 | 〜です | です | is / am (copula) | copula | 1 | A | Constantly | Constantly | Polite | Core-spoken (polite) |
| 4 | 私 | わたし | I, me | pronoun | 1 | A | Often omitted in speech | Sparingly; omit when obvious | Neutral | Medium; often dropped |
| 5 | 名前 | なまえ | name | noun | 1 | A | お名前は？ | Asking or giving names | Neutral | Medium |
| 6 | お名前は？ | おなまえは | What's your name? | expression | 1 | P/A | New acquaintances, forms, reservations | Asking someone's name | Polite | Medium |
| 7 | 〜さん | さん | Mr./Ms. (honorific suffix) | suffix | 1 | A | Constantly, with names | After others' names, never your own | Polite, neutral | Core-spoken |
| 8 | 〜と申します | ともうします | My name is… (humble) | expression | 1 | R/P | Business and phone introductions | Not needed yet | Humble (kenjōgo) | Low in casual talk |
| 9 | 〜から来ました | からきました | I came from… | expression | 1 | A | Self-intros | Saying your country or city | Polite | Medium; formulaic |
| 10 | どちらから | どちらから | Where are you from? | expression | 1 | P | Locals asking travelers | Asking others | Polite | Medium |
| 11 | アメリカ | アメリカ | America / USA | noun | 1 | A | Talking about origin | Self-intro (swap for your country) | Neutral | Medium |
| 12 | 国 | くに | country | noun | 1 | P/A | お国はどちらですか | Rarely | Neutral | Medium |
| 13 | 出身 | しゅっしん | hometown / origin | noun | 1 | P/A | ご出身は？ | 〜出身です | Neutral–polite | Medium |
| 14 | 仕事 | しごと | work, job | noun | 1 | A | お仕事は何ですか | Talking about your job | Neutral | High-medium |
| 15 | エンジニア | エンジニア | engineer | noun | 1 | A | Job talk | 〜をしています (swap for your job) | Neutral | Medium |
| 16 | 会社員 | かいしゃいん | company employee | noun | 1 | A/P | Common job answer | Generic job answer | Neutral | Medium |
| 17 | 学生 | がくせい | student | noun | 1 | A/P | Job or status talk | If studying | Neutral | Medium |
| 18 | 〜をしています | をしています | I work as / I do… | expression | 1 | A | Job answers | エンジニアをしています | Polite | Medium; chunk |
| 19 | 趣味 | しゅみ | hobby | noun | 1 | A | 趣味は何ですか | 趣味は〜です | Neutral | Medium |
| 20 | 好き | すき | like(d) | na-adjective | 1 | A | 〜が好きですか | 〜が好きです | Neutral | High |
| 21 | アニメ | アニメ | anime | noun | 1 | A | Hobby talk | Hobby talk | Neutral | Medium |
| 22 | 漫画 | まんが | manga | noun | 1 | A | Hobby talk | Hobby talk | Neutral | Medium |
| 23 | ゲーム | ゲーム | game(s) | noun | 1 | A | Hobby talk | Hobby talk | Neutral | Medium |
| 24 | 音楽 | おんがく | music | noun | 1 | A | Hobby talk | Hobby talk | Neutral | Medium |
| 25 | パソコン | パソコン | (personal) computer | noun | 1 | A | Daily life, work | Tech talk | Neutral | Medium |
| 26 | 日本語 | にほんご | Japanese language | noun | 1 | A | 日本語上手ですね | 日本語を勉強しています | Neutral | Medium |
| 27 | 英語 | えいご | English language | noun | 1 | A | 英語大丈夫ですか | 英語はできますか | Neutral | Medium |
| 28 | 勉強 | べんきょう | study | noun / する-verb | 1 | A | Talk about learning | 日本語を勉強しています | Neutral | Medium |
| 29 | 少し | すこし | a little | adverb | 1 | A | 少しだけ | 日本語は少しだけ… | Neutral–polite | High-medium |
| 30 | ちょっと | ちょっと | a bit; (soft "no") | adverb | 1 | A | Everywhere; also refusals | ちょっと待ってください | Casual–neutral | Core-spoken |
| 31 | はい | はい | yes / I'm listening | interjection | 1 | A | Constantly (also a backchannel) | Agreeing, acknowledging | Polite | Core-spoken |
| 32 | いいえ | いいえ | no | interjection | 1 | A/P | Correcting; modesty (いいえ、まだまだです) | Polite denial | Polite | Medium (often replaced by いや or other phrasing) |
| 33 | ええ | ええ | yes (softer) | interjection | 1 | P | Adults' conversation | Optional | Polite–neutral | Core-spoken |
| 34 | うん | うん | yeah | interjection | 1 | P | Friends; anime; TV | With friends (milestone 5) | Casual | Core-spoken (expected among the most frequent) |
| 35 | そうです | そうです | That's right | expression | 1 | A | Confirming | Confirming | Polite | High |
| 36 | そうですか | そうですか | I see / Is that so | expression | 1 | A | Reacting | Reacting to info | Polite | High |
| 37 | おはようございます | おはようございます | Good morning | expression | 1 | A | Mornings; also start of a work shift any time | Mornings | Polite | Medium |
| 38 | こんにちは | こんにちは | Hello (daytime) | expression | 1 | A | Daytime greetings (less with close friends) | Greeting strangers or acquaintances | Neutral | Medium |
| 39 | こんばんは | こんばんは | Good evening | expression | 1 | A | Evening | Evening | Neutral | Low-medium |
| 40 | すみません | すみません | Excuse me / sorry / thanks | expression | 1 | A | Constantly | Getting attention, apologizing, thanking | Polite | High; multi-function |
| 41 | ありがとうございます | ありがとうございます | Thank you | expression | 1 | A | Staff, everyone | Constantly | Polite | High |
| 42 | もう一度お願いします | もういちどおねがいします | One more time, please | expression | 1 | A | Teachers | When you didn't catch it | Polite | Learner-essential |
| 43 | ゆっくりお願いします | ゆっくりおねがいします | Slowly, please | expression | 1 | A | — | When speech is too fast | Polite | Learner-essential |
| 44 | わかりません | わかりません | I don't understand / know | verb (neg.) | 1 | A | — | Honest non-comprehension | Polite | High (わかる family) |
| 45 | わかりました | わかりました | Understood / OK | verb (past) | 1 | A | Staff confirming | Confirming instructions | Polite | High |
| 46 | どうぞ | どうぞ | Please (go ahead / here you are) | adverb | 1–2 | P/A | Offering, seating, handing things | Offering | Polite | High |
| 47 | 住んでいます | すんでいます | I live (in…) | verb (te-iru) | 1 | A | どこに住んでいますか | 〜に住んでいます | Polite | Medium |
| 48 | いらっしゃいませ | いらっしゃいませ | Welcome (to our store) | expression | 2 | P | Entering any shop or restaurant | **Never** (staff only); no reply needed, a nod is fine | Honorific (staff) | Service-script, extremely common |
| 49 | 何名様ですか | なんめいさまですか | How many people? | expression | 2 | P | Restaurant entrance | — | Honorific (staff) | Service-script |
| 50 | 一人 | ひとり | one person | noun (counter) | 2 | A | 何名様？ | ひとりです | Neutral | Medium |
| 51 | 二人 | ふたり | two people | noun (counter) | 2 | A | Same | ふたりです | Neutral | Medium |
| 52 | 〜人／〜名 | にん／めい | counter for people (3+) | counter | 2 | A/P | 三名様, 三人 | さんにんです | 名 is polite (staff) | Medium |
| 53 | こちらへどうぞ | こちらへどうぞ | This way, please | expression | 2 | P | Being seated | — | Polite (staff) | Service-script |
| 54 | メニュー | メニュー | menu | noun | 2 | A | メニューをどうぞ | メニューください | Neutral | Medium |
| 55 | 〜をください | をください | Please give me… | expression | 2 | A | — | Ordering, buying | Polite | High in service talk |
| 56 | これください | これください | This one, please | expression | 2 | A | — | Pointing at a menu or item | Polite (minimal) | Learner-essential |
| 57 | お願いします | おねがいします | Please (request) | expression | 2 | A | Everywhere | 〜をお願いします; also as an answer to offers | Polite | High |
| 58 | ご注文はお決まりですか | ごちゅうもんはおきまりですか | Are you ready to order? | expression | 2 | P | Server at the table | — | Honorific (staff) | Service-script |
| 59 | 〜にします | にします | I'll have / I'll go with… | expression | 2 | A | — | Choosing (カレーにします) | Polite | Medium |
| 60 | おすすめ | おすすめ | recommendation | noun | 2 | A | 本日のおすすめ | おすすめは何ですか | Neutral | Medium |
| 61 | 〜はありますか | はありますか | Do you have…? | expression | 2 | A | — | Asking for an item | Polite | High (ある family) |
| 62 | 一つ／二つ／三つ | ひとつ／ふたつ／みっつ | one / two / three (items) | numeral (native) | 2 | A | Quantity checks | Ordering quantities | Neutral | High |
| 63 | 水／お水 | みず／おみず | water | noun | 2 | A | Served free in restaurants | お水ください | お水 polite | Medium |
| 64 | お茶 | おちゃ | (green) tea | noun | 2 | A | Drinks | Ordering | Neutral–polite | Medium |
| 65 | コーヒー | コーヒー | coffee | noun | 2 | A | Cafés | Ordering | Neutral | Medium |
| 66 | ビール | ビール | beer | noun | 2 | A | Izakaya (とりあえずビール) | Ordering | Neutral | Medium |
| 67 | ホット／アイス | ホット／アイス | hot / iced (drinks) | noun | 2 | A/P | ホットとアイス、どちらにしますか | Choosing | Neutral | Service-script |
| 68 | サイズ | サイズ | size | noun | 2 | P/A | サイズはいかがなさいますか | Ｍサイズで | Neutral | Service-script |
| 69 | 少々お待ちください | しょうしょうおまちください | Please wait a moment | expression | 2 | P | Staff, constantly | — (you'd say ちょっと待ってください) | Honorific (staff) | Service-script, very common |
| 70 | お待たせしました | おまたせしました | Sorry to keep you waiting | expression | 2 | P | Food arriving; your turn at a counter | Later, if you keep a friend waiting | Polite / humble | Service-script |
| 71 | 以上でよろしいですか | いじょうでよろしいですか | Will that be all? | expression | 2 | P | End of ordering | Reply はい／大丈夫です | Honorific (staff) | Service-script |
| 72 | 店内でお召し上がりですか | てんないでおめしあがりですか | Will you eat here? | expression | 2 | P | Fast food, cafés, konbini hot food | Reply 店内で／持ち帰りで | Honorific (sonkeigo) | Service-script |
| 73 | 持ち帰り | もちかえり | take-out | noun | 2 | A | お持ち帰りですか | 持ち帰りで（お願いします） | Neutral (テイクアウト also common) | Service-script |
| 74 | 温めますか | あたためますか | Shall I heat it? | expression | 2 | P | Konbini bentō | はい／大丈夫です | Polite (staff) | Service-script (konbini) |
| 75 | お会計お願いします | おかいけいおねがいします | The bill, please | expression | 2 | A | — | Asking for the check (or at the register) | Polite | Learner-essential |
| 76 | カード | カード | (credit) card | noun | 2 | A | カードでよろしいですか | カードで（お願いします） | Neutral | Medium |
| 77 | 現金 | げんきん | cash | noun | 2 | A/P | 現金のみ (cash only) | 現金で | Neutral | Medium |
| 78 | 使えますか | つかえますか | Can I use…? | verb (potential, polite) | 2 | A | — | カード使えますか | Polite | Medium |
| 79 | 〜円 | えん | yen | counter | 2 | P/A | Totals (千二百円です) | Rarely needed | Neutral | High in transactions |
| 80 | いただきます | いただきます | (said before eating) | expression | 2 | A | Before meals | Before eating, even in restaurants (quietly) | Neutral–polite | Medium; ritual |
| 81 | ごちそうさまでした | ごちそうさまでした | Thank you for the meal | expression | 2 | A | After meals | Leaving a restaurant; after being treated | Polite | Medium; ritual |

**Backlog for milestone 2b and 3** (not ranked yet): おいしい, 大丈夫です (as "no thanks"), 別々で／一緒で (split or together), 袋 (bag), レシート／領収書, ポイントカード, お箸, 辛い, アレルギー, 大盛り, 禁煙, 予約.

---

## Sources
- CEJC: https://www2.ninjal.ac.jp/conversation/cejc.html ; Koiso et al. LREC 2022, https://aclanthology.org/2022.lrec-1.599
- CEJC vocabulary list notes (ver. 2022.09): https://www2.ninjal.ac.jp/conversation/cejc/data/0_CEJC短単位語彙表と語数表の解説_ver202209.pdf
- BCCWJ frequency list: https://clrd.ninjal.ac.jp/bccwj/en/freq-list.html ; manual: https://clrd.ninjal.ac.jp/bccwj/data-files/frequency-list/BCCWJ_frequencylist_manual_ver1_0.pdf
- NINJAL dataset license policy (2022): https://www.ninjal.ac.jp/ninjal_wp/wp-content/uploads/2022/05/license-policy-cpcr20220401.pdf ; NDL report https://current.ndl.go.jp/car/43006
- IRODORI: https://www.irodori.jpf.go.jp/en/ ; terms /en/privacy.html ; FAQ /en/faq.html ; Pre-Intermediate news https://www.jpf.go.jp/e/project/japanese/teach/tsushin/news/202606.html
- JF Can-do for Life in Japan list: https://www.jfstandard.jpf.go.jp/pdf/202310_seikatsu_cando_list_all.pdf ; https://www.jpf.go.jp/j/urawa/j_rsorcs/seikatsu.html
- EDRDG licence: https://www.edrdg.org/edrdg/licence.html
- Tatoeba downloads and licenses: https://tatoeba.org/en/downloads
- FrequencyWords: https://github.com/hermitdave/FrequencyWords ; wordfreq: https://github.com/rspeer/wordfreq
- SRS benchmark: https://expertium.github.io/Benchmark.html ; https://github.com/open-spaced-repetition/srs-benchmark
- Karpicke & Roediger 2008: https://profiles.wustl.edu/en/publications/the-critical-importance-of-retrieval-for-learning/
