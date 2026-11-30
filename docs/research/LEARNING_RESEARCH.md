# What makes adults learn Japanese fastest: the research

Research summary for SHIZEN. Written 2026-11-30.

**How to read this.** Each claim has an evidence-strength tag:

- **Strong**: several meta-analyses or a large body of agreeing experiments.
- **Moderate**: one meta-analysis, or several good primary studies that agree.
- **Weak**: few or small studies, or indirect evidence.
- **Contested**: good studies disagree.

Citations were checked online in this session (abstract, publisher page or
repository record) unless marked *(not re-verified)*. Several effect sizes
come from abstracts or citing papers, not full texts, and are marked as such.
Most of SLA research is on **English as the target language**. Results for
Japanese are an extrapolation unless the claim says otherwise.

---

## Executive summary

1. **Vocabulary is the main bottleneck for understanding TV.** English research puts adequate TV comprehension at about 95% of words known, which is roughly the 3,000 most frequent word families plus proper nouns. 98% coverage takes about 7,000 (Webb & Rodgers 2009; van Zeeland & Schmitt 2013). No peer-reviewed equivalent exists for Japanese anime. **Strong for English, inferred for Japanese.**
2. **Retrieval beats re-reading, and spaced retrieval beats massed retrieval.** Testing vs restudy: g ≈ 0.50 (Rowland 2014). Spacing in L2 learning has a medium-to-large effect (Kim & Webb 2022). Combining the two works better than either alone (Latimier et al. 2021). **Strong.**
3. **Expanding intervals are no better than equal intervals** (g ≈ 0.03; Latimier et al. 2021; Kim & Webb 2022). What matters is spacing that grows with how long you want to remember, plus a first retrieval that is effortful. A data-fitted scheduler such as FSRS is a sound engineering choice, but its evidence is predictive benchmarks, not learning trials. **Strong (equal vs expanding); moderate (FSRS).**
4. **Watching L2 video with L2 captions helps comprehension and vocabulary.** Montero Perez et al. 2013 found g ≈ 0.99 for comprehension and 0.87 for vocabulary. Kurokawa et al. 2024 found g = 0.56 for vocabulary across 49 studies. But one episode teaches only a few words incidentally (Peters & Webb 2018). **Strong that captions help; strong that incidental gains per episode are small.**
5. **Words met in real input need deliberate follow-up.** Incidental learning depends on repetition (r ≈ .34; Uchihara et al. 2019) and is "fragile" without large volumes of input (Nation 2007). Deliberate study (flashcards, lists) gives fast, durable gains (Webb et al. 2020). Context-based and word-focused study complement each other (Vandenberghe et al. 2021). **Strong.**
6. **Explicit grammar instruction works and lasts, and it beats purely implicit exposure** (Norris & Ortega 2000; Spada & Tomita 2010). Comprehension-based grammar practice gives faster receptive gains. Production practice gives better delayed productive gains (Shintani, Li & Ellis 2013). **Strong (explicit > implicit); moderate (comprehension vs production split).**
7. **Input is necessary but not enough for speaking.** Output, interaction and corrective feedback each have reliable meta-analytic effects (Mackey & Goo 2007; Lyster & Saito 2010; Li 2010). The strong form of Krashen's "input only" claim is not supported. **Strong that production practice helps production.**
8. **Perceptual training with many voices helps L2 sound perception, and the gains last** (g ≈ 0.7–0.9; Uchihara, Karas & Thomson 2025). But transfer to new words and new talkers is small, and the benefit of more talkers is contested (Brekelmans et al. 2022). Shadowing has only weak, small-study support. **Moderate–contested.**
9. **Japanese takes an English speaker about 2,200 class hours to reach professional working proficiency** (FSI Category IV, 88 weeks full-time). Kanji, vowel/consonant length and lexical pitch accent are the documented trouble spots. **Moderate (FSI is institutional data, not an experiment).**
10. **Gamification has small-to-moderate positive effects** (Sailer & Homner 2020). No study shows punishment mechanics help. Spacing evidence favours short, frequent sessions over cramming. **Moderate.**

**The fastest path to understanding anime, in one sentence:** build high-frequency spoken vocabulary quickly with spaced retrieval, then watch a lot of *the same show* (narrow viewing) with Japanese captions, and mine and review the words it keeps using. Short, explicit grammar notes and some production practice speed this up but do not replace it. (Details: section 11.)

---

## 1. Spaced repetition, retrieval practice and schedulers

### 1.1 Spacing (distributed practice)
- **Claim:** Spreading study over time beats massing it, for verbal material and foreign-language vocabulary. **Strong.**
  Cepeda, Pashler, Vul, Wixted & Rohrer (2006) reviewed 839 assessments from 317 experiments. The best gap between sessions grows as the retention interval grows.
- **Claim:** For a fixed retention interval, too short a gap hurts and too long a gap costs little. Accuracy rises sharply as the gap grows, then declines slowly. **Strong.**
  Cepeda, Vul, Rohrer, Wixted & Pashler (2008) tested more than 1,350 people with gaps of up to 3.5 months. The often-quoted rule that "the optimal gap is 10–20% of the retention interval" comes from this line of work, but **I could not confirm that exact figure from the abstract**. Treat it as an approximation.
- **Claim (L2-specific):** In L2 learning, spacing has a medium-to-large effect. Short spacing equals long spacing on immediate tests but loses on delayed tests. **Strong.**
  Kim & Webb (2022, *Language Learning*): 98 effect sizes from 48 experiments, N = 3,411.

### 1.2 Retrieval practice (testing effect)
- **Claim:** Practising retrieval beats restudying. **Strong.**
  Rowland (2014) found g = 0.50 overall and g = 0.69 when the final test came more than a day later. Recall-type practice beat recognition-type practice. Adesope, Trevisan & Sundararajan (2017) reached the same conclusion from 118 studies; a citing review reports g ≈ 0.70, which I did not check against the paper.
- **Claim:** Spacing and retrieval combine. Spaced retrieval beats either one alone. **Strong.**
  Latimier, Peyre & Ramus (2021): 29 studies.
- **Design consequence:** Prefer **recall** (produce the meaning, or produce the Japanese) over recognition (multiple choice) whenever the learner can manage it. Recognition is fine as a scaffold for brand-new items.

### 1.3 Expanding vs equal intervals
- **Claim:** Expanding schedules are not better than uniform ones for long-term retention. **Strong.**
  Latimier et al. (2021): expanding vs uniform g = 0.034, not significant. Kim & Webb (2022): equal and expanding spacing were statistically equivalent in L2 studies. In Karpicke & Roediger (2007), expanding won on short-term tests but equal spacing won two days later. They found the key factor was **delaying the first retrieval so it is effortful**.
- **Design consequence:** Don't sell "expanding intervals" as the magic ingredient. The real ingredients are (a) spacing, (b) intervals that fit the target retention, and (c) retrieval that is effortful but usually successful.

### 1.4 FSRS-type schedulers
- **Claim:** Data-fitted memory models predict recall better than fixed rules like SM-2. **Moderate.**
  The research lineage is Ye, Su & Cao (2022, KDD), "A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling." It used 220 million review logs from MaiMemo and reported a 12.6% improvement over earlier methods. FSRS is a separate open-source algorithm by the same lead author (Jarrett Ye). Its public evidence is the open-spaced-repetition `srs-benchmark` (forum reports: FSRS-5 beats a trainable SM-2 for about 97% of users). The figures come from secondary pages; I could not load the repository directly.
- **Caveat:** These are **prediction-accuracy** benchmarks (log loss, RMSE). They are not controlled trials that show learners end up knowing more. SuperMemo disputes the metric choice; that is a vendor claim. Better prediction should mean fewer wasted reviews, but this is **weak** as a learning-outcome claim.
- **Design consequence:** FSRS (or similar) with a target retention around 0.85–0.90 is a defensible default. This is an engineering judgement, not a research finding. Don't market it as "scientifically proven to make you learn X% faster."

### 1.5 Within-session repetition
- **Claim:** Within one session, retrieving the same item over and over gives diminishing returns. Spacing the retrievals *across* sessions matters more. **Moderate.**
  Nakata (2017), "Does repeated practice make perfect?", *SSLA*, appeared in search results. I did not read its full results. *(details not re-verified)*

---

## 2. Comprehensible input vs output and interaction

- **Krashen's Input Hypothesis** (1982/1985 *(not re-verified)*): acquisition comes from understanding messages slightly above your level ("i+1"). Output is a *result* of acquisition, not a cause.
  - **Input is necessary and does a great deal.** **Strong.** Every vocabulary and listening finding below depends on large amounts of comprehensible input. Extensive reading meta-analyses show positive effects on reading proficiency, larger for adults (Jeon & Day 2016).
  - **"Input is sufficient" (strong form).** **Contested to unsupported.** Swain's (1985) Canadian immersion data showed years of input producing good comprehension but persistently non-native-like production. That led to the Output Hypothesis. *(Swain 1985/1995 primary texts not re-verified; claims taken from multiple secondary summaries.)*
- **Swain's Output Hypothesis:** producing language (1) makes you **notice gaps** in what you can say, (2) **tests hypotheses** that feedback can correct, and (3) prompts **reflection on language**. Empirical support for noticing during output is **moderate**. Whether noticing alone converts into lasting gains is **contested**: some studies show noticing without posttest gains.
- **Interaction and feedback:**
  - Mackey & Goo (2007), a meta-analysis of interaction research, found positive effects of interaction on grammar and vocabulary. **Strong.** *(effect sizes not re-verified; bibliographic details verified)*
  - Corrective feedback works. Lyster & Saito (2010): 15 classroom studies; prompts (making the learner self-correct) beat recasts (the teacher just reformulates). Li (2010) also found positive effects across lab and classroom studies. **Strong** that feedback helps; **moderate** that prompts beat recasts.
- **Comprehension-based vs production-based practice** (Shintani, Li & Ellis 2013: 35 comparisons). Both work well. Comprehension practice gives a short-term receptive advantage that fades. **Production practice is better for delayed productive knowledge.** **Moderate.**
- **Nation's "four strands"** is a design framework, not a finding. Split time roughly equally across meaning-focused input, meaning-focused output, language-focused study and fluency development. Language-focused study should be no more than about a quarter. **Weak as evidence, but widely used.**

**What this means:** For *listening*, input plus vocabulary work dominates. For *speaking*, the learner must produce, and needs feedback. A tool aimed mainly at understanding anime can put input first, but it can't skip output if "being able to say things" is a goal.

---

## 3. Lexical coverage and frequency-based vocabulary

- **Coverage thresholds** (share of running words the learner knows):
  - **Reading:** 98% is the usual target for unassisted comprehension. Nation (2006) estimates 8,000–9,000 word families for written text and 6,000–7,000 for spoken text at 98%. **Strong (English).**
  - **Listening:** van Zeeland & Schmitt (2013) found most L2 listeners did adequately at **95%** coverage, and some even at 90%. Comprehension was more consistent at 95%, so they proposed 95% as the listening criterion. That corresponds to about 2,000–3,000 word families. The authors call this a "best-case" result: short informal narratives, heard more than once. **Moderate–strong.**
  - **TV:** Webb & Rodgers (2009, *Language Learning*), 88 programs, 264,384 tokens: **3,000 word families plus proper nouns and marginal words for 95%**, and **7,000 for 98%**. Figures come from a 2022 review table; I did not see the original abstract. **Strong (English).**
- **Narrow viewing.** Episodes of the same series reuse low-frequency words more than random programs do. Watching one show lowers the vocabulary load and gives more repetitions (Rodgers & Webb 2011, *TESOL Quarterly*, details via citing papers; Webb 2011, IJES, 288 episodes). **Moderate.**
- **Japanese / anime.**
  - **I found no peer-reviewed study of the vocabulary needed for 95%/98% coverage of Japanese anime or TV.** Japanese has no "word family" unit and text must be split into words before counting, so English figures don't transfer directly.
  - Related figures: about 3,500 lemmas gave 95% coverage of a Tokyo University entrance-exam text (written, formal). Corpus work on anime scripts found more than 70% of the verbs were beginner-level (Ogawa, institutional repository; weak).
  - Hobbyist tools publish per-show coverage tables (jpdb.io, manga-kotoba.com). One manga series needed about 3,600 unique words for 95%. These are **not peer-reviewed** and their word segmentation varies.
  - **Inference (weak):** reaching 95% on a typical slice-of-life anime probably takes a few thousand of the most frequent spoken-Japanese words, *plus* the show's own recurring words (names, setting terms, catchphrases). Fantasy, sci-fi and historical shows will need more. SHIZEN can measure this directly from the learner's own subtitle files, and that measurement would be better evidence than anything in the literature.
- **Design consequence:**
  - Prioritise by **frequency in spoken/subtitle Japanese**, then by **frequency within the learner's chosen show**.
  - Show the learner the coverage they've reached for each episode. This is honest, checkable progress, and it matches the research construct.

---

## 4. Vocabulary in context vs lists, sentence mining, incidental learning from video

- **Deliberate (word-focused) study is efficient.** **Strong.**
  Webb, Yanagisawa & Uchihara (2020, *MLJ*), 22 studies on flashcards, word lists, writing and fill-in-the-blanks, found substantial gains that differed by activity (detailed percentages come from a secondary summary). Elgort (2011) showed that flashcard learning builds fast, automatic lexical knowledge ("robust lexical representations"), not just declarative memory.
- **Context and word-focused study complement each other.** Contextualised input helps meaning-related knowledge. Word-focused exercises help form and strength of knowledge (Vandenberghe, Montero Perez, Reynvoet & Desmet 2021, *SSLA*, 313 learners). **Moderate.**
- **Incidental learning from input depends on repetition.** Uchihara, Webb & Yanagisawa (2019): r = .34 between number of encounters and learning (26 studies). Adults use repetition better than children. **Strong.**
- **Task "involvement" predicts retention.** Yanagisawa & Webb (2021), 42 studies: the Involvement Load Hypothesis explains about 15% of variance on immediate tests. **Evaluation** (deciding whether a word fits a context, for example when writing your own sentence) contributes most, then **need**; **search** contributes nothing. **Moderate–strong.** This is direct support for the "create your own sentence" step.
- **Incidental learning from TV/video.**
  - Peters & Webb (2018, *SSLA*): one full-length TV program produced incidental gains in meaning recall and recognition, roughly 4 words, 8–14% of targets. Gains were higher for frequent words, cognates and learners with bigger vocabularies. **Strong.**
  - Other viewing studies report 16–30% gains (Feng & Webb 2020; Rodgers & Webb 2020, as cited). Rodgers & Webb (2019) found gains across 10 episodes of one show.
- **Captions.**
  - Montero Perez, Van Den Noortgate & Desmet (2013, *System*): captions (same-language subtitles) had large effects on comprehension (g = .99) and vocabulary (g = .87). The study count is 15 for comprehension and 10 for vocabulary per secondary reports. **Strong.**
  - Kurokawa et al. (2024, *Language Learning*): 89 effect sizes from 49 studies, captioned vs uncaptioned viewing, vocabulary g = 0.56 (medium). **Strong.**
  - Caveat for Japanese: L2 captions help partly because readers map spoken forms onto written forms. For a learner who can't yet read kanji, the help may shrink. Furigana or kana captions are a plausible fix, but this is untested. **Weak.**
- **Sentence mining** (pulling real sentences from media and making flashcards of them, with one new word per card). **I found no controlled study under that name.** It combines four supported elements: context from real input, deliberate retrieval, spacing, and self-selected (motivating) material. Whether it beats a frequency list is **untested (weak)**.
  - The "one unknown per sentence" (i+1) rule is a practitioner heuristic that fits the coverage research (a card at 95%+ known words is understandable). It has no direct trial.

---

## 5. Listening training

- **Perceptual training / HVPT (high-variability phonetic training)**
  - Uchihara, Karas & Thomson (2025, *SSLA*), 79 studies: pre-post g = 0.92 (0.71 after publication-bias adjustment); treatment vs control g = 0.67. **Gains were retained** at delayed posttest. **Strong** that it works.
  - **Generalisation to new items and new talkers was small** (gains dropped by about 0.25 g on novel talkers). **Moderate.**
  - **Number of talkers mattered only for higher-proficiency learners**, with up to about 6 talkers helping. For beginners it made no significant difference. Gains rose with training time up to about **400 minutes** total, then flattened. **Moderate.**
  - Brekelmans, Lavan, Saito, Clayards & Wonnacott (2022, *JML*), a large replication of the classic Japanese /r/-/l/ study: high- and low-variability training produced the **same** learning; any benefit for generalisation was "very small at best." **Contested overall.**
  - Perception training transfers somewhat to production (Sakai & Moorman 2018; Uchihara, Karas & Thomson 2024 for HVPT specifically). **Moderate.**
- **Implication for "many real voices"**
  - Hearing a target word or construction from **many different characters/voices** is reasonable and costs nothing extra in SHIZEN's format.
  - Don't promise that it builds a general "anime ear." The evidence says transfer to unseen words and voices is limited. Most of the gain is **item-specific**: you get better at hearing *the words you trained on*. This argues for training on the words the learner will actually meet again, which their own show provides.
- **Intensive vs extensive listening**
  - Extensive listening (lots of easy, enjoyable listening) improves listening fluency. Repeated listening and reading-while-listening help lower-level learners (Chang & Millett 2014, *ELT Journal*; Chang, Millett & Renandya 2019). **Moderate** (classroom quasi-experiments, mostly EFL in Taiwan).
  - Intensive listening (close work on short segments) has less meta-analytic coverage. **Weak–moderate.**
- **Repeated listening** to the same clip improves comprehension of that clip and supports form noticing. Evidence for long-term transfer is **weak–moderate**.
- **Shadowing** (repeating aloud just behind the speaker): Japanese EFL classroom studies (Hamada 2016 and others) report gains in bottom-up word recognition, larger for lower-proficiency learners. **No meta-analysis found; weak–moderate.**
- **Dictation:** **I found no meta-analysis.** It is plausible as a diagnostic of word segmentation (it shows where the ear fails). Evidence as a *training* method is **weak**.
- **Pronunciation instruction** (relevant to "saying things"): medium effect, d = 0.80 (Lee, Jang & Plonsky 2015, 86 studies). It works best on **specific features** with controlled practice (Saito & Plonsky 2019). **Strong.**

---

## 6. Grammar: explicit vs implicit, focus on form, noticing

- **Explicit instruction beats implicit.** Norris & Ortega (2000, 49 samples): focused instruction gives large, durable gains, and explicit > implicit. **Strong** (the conclusion has survived critiques, though the outcome measures favour explicit knowledge).
- Spada & Tomita (2010, 41 studies): explicit > implicit for **both simple and complex** features, including on measures of spontaneous use. **Strong.**
- **Focus on form** (drawing attention to form *within* meaning-focused activity) is supported by the same meta-analyses and the feedback literature. **Moderate–strong.**
- **Noticing hypothesis** (Schmidt 1990 *(not re-verified)*): you learn what you consciously attend to.
  - The weak version ("attention helps") is **strongly** supported.
  - The strong version ("no learning without awareness") is **contested**.
- **Production vs comprehension grammar practice:** see Shintani et al. 2013 in section 2.
- **Design consequence:** Give short, explicit explanations of each grammar point in the anchor sentence. Then attach them to many real examples (comprehension). Then require the learner to use them (production) with feedback. Explicit doesn't mean long: one or two sentences of rule plus examples is the norm in effective studies.

---

## 7. Generation, pushed output, desirable difficulties, interleaving

- **Generation effect:** information you generate is remembered better than information you just read. About 9 percentage points, roughly d ≈ 0.40 (Bertsch, Pesta, Wiscott & McDaniel 2007; 445 effect sizes, 86 studies). **Strong.**
- **Pretesting / errorful generation:** trying to answer *before* being taught, even when you fail, improves later learning of the answer (Kornell, Hays & Bjork 2009 *(not re-verified)*). **Moderate.**
- **Desirable difficulties** (Bjork; "new theory of disuse," Bjork & Bjork 1992): spacing, interleaving, retrieval and variation slow learning down during practice but improve retention and transfer. They must be *desirable*, meaning the learner can still succeed with effort. **Strong as a framework.**
- **Interleaving:** mixing categories during practice gives a moderate overall effect (g ≈ 0.42; Brunmair & Richter 2019, *Psych. Bulletin*). The effect is **larger when the categories are similar and easily confused** and absent or reversed for some materials, such as words in lists. Heterogeneity is high. **Moderate.**
  - Implication: interleave confusable grammar (は vs が, て-form uses, ている meanings) rather than unrelated vocabulary.
- **Pushed output:** making learners produce beyond comfort and reformulate. Supported indirectly by the output, feedback (prompts > recasts) and production-practice literature. **Moderate.**
- **Varied practice:** encountering an item in varied contexts (different sentences, voices, tasks) supports transfer. This is consistent with HVPT and context findings. **Moderate.**

---

## 8. Japanese-specific findings

- **Time cost.** The US Foreign Service Institute puts Japanese in **Category IV**: about **88 weeks / 2,200 class hours** for English speakers to reach ILR 3 ("professional working proficiency") in speaking and reading. This assumes full-time classes plus homework, with selected adult learners. **Moderate** (institutional, not experimental). One blog places Japanese in Category III; that appears to be an error.
  - Implication: understanding casual anime needs less than ILR 3, but it is still hundreds of hours, not weeks. SHIZEN's honesty rules (no fake progress) fit this.
- **Kanji.** Research on teaching kanji to L2 learners is small-scale and mostly older.
  - Learners use semantic radicals more successfully than phonetic ones (several small studies).
  - Over-elaborate mnemonics can backfire (meaning lost), and meaning-only mnemonics don't teach readings (Mori, Omori & Sato 2013 *(details from secondary source)*).
  - **Weak–moderate.** For a *listening*-first goal, kanji is not on the critical path at first, but it matters for using Japanese captions (see section 4).
- **Pitch accent.**
  - Naive English listeners can perceive the F0 cues of Tokyo pitch accent but struggle to categorise them as word-level contrasts (Shport 2011 dissertation; Shport 2015, *JASA*).
  - Training studies exist, with modest and largely item-specific gains. **Weak–moderate.**
  - Pitch accent rarely blocks *comprehension* (context resolves most minimal pairs). It matters more for sounding natural.
- **Vowel length and geminates** (おばさん/おばあさん, きて/きって). English speakers reliably have trouble with these. Training, including visual or waveform support, improves perception (Hirata & Kelly 2010; MSU dissertation 2013; Motohashi-Saigo & Hardison 2009). **Moderate.** These are good candidates for short targeted perceptual drills using real clips.
- **What else is hard for English speakers** (expert consensus, **weak–moderate** as research):
  - Head-final word order, with the verb and its meaning-changing endings at the end.
  - Heavy ellipsis of subjects and objects.
  - Particles.
  - Register and politeness systems.
  - Fast casual speech contractions (〜ちゃう, 〜てる, 〜じゃん, ん-contractions). These are exactly what anime uses and textbooks underteach.
  - Few cognates, apart from katakana loanwords. Cognates help incidental learning (Peters & Webb 2018), so katakana words are cheap early wins.

---

## 9. Motivation, consistency and gamification

- **Short, frequent sessions vs cramming.** For a fixed total time, distributed practice beats massed (section 1). **Strong.** No study I found shows a specific "optimal daily minutes."
  - Studies of single sessions show diminishing returns within a session. Fatigue and attention research suggests blocks of roughly 10–30 minutes, but that is **weak** as evidence for a specific number.
- **Gamification.** Sailer & Homner (2020), *Educational Psychology Review*: small-to-moderate positive effects on cognitive (g = .49), motivational (g = .36) and behavioural outcomes. Studies vary widely and quality is mixed. Game fiction and social interaction (competition *plus* collaboration) moderate behavioural effects. **Moderate.**
  - There is **no evidence that loss-based mechanics (hearts, streak resets) improve learning**. SHIZEN's rule against them is consistent with the research (and with self-determination theory, which is **moderate**, not re-verified here).
- **Personal-interest material.** Learning from the learner's own shows plausibly raises motivation and time-on-task. Direct experimental evidence for "your own anime vs assigned material" is **weak**. Self-selection is one of the defining principles of extensive reading programs, which do show positive effects (Jeon & Day 2016).

---

## 10. Implications for a lesson built around one real scene or sentence

The planned format:

- (a) one anchor scene or sentence from the learner's own episodes,
- (b) a breakdown of every word and grammar point,
- (c) ear training with other real lines that share those words or grammar,
- (d) the learner creating their own sentences.

The format fits the research well. It combines real context (section 4), explicit focus on form (section 6), varied real voices (section 5), and generation with high "evaluation" involvement (sections 4 and 7). The main gaps are: **no retrieval before explanation**, **no spaced return**, **no feedback on production**, and a risk of **too many new items per sentence**.

### (a) Anchor scene
- **Supported:**
  - Meaningful, self-chosen context.
  - Coverage research says the anchor should already be mostly understandable.
  - Repeated listening of one clip is cheap and helps form noticing.
- **Change:**
  1. **Choose anchors by coverage.** Pick lines where the learner already knows about 80–90%+ of tokens, with **1–3 new words and at most 1 new grammar point**. A 6-word line with 5 unknowns is not comprehensible input and overloads (b).
  2. **Start with a listen-first attempt**, before any text. Play the clip with no captions and ask for the gist or a guess at a word. This uses the pretesting/generation effect and shows where the ear fails. Then replay with Japanese captions (with furigana as needed), then with a translation.
  3. Mark the **register** of the line (casual, rough, polite…) as a fixed field, per project rules.
- **Typical size:** a clip of about 3–8 s including a little context, 2–4 plays.

### (b) Breakdown
- **Supported:**
  - Explicit, brief explanation of form and meaning beats implicit exposure (Norris & Ortega; Spada & Tomita).
  - Word-focused attention complements context (Vandenberghe et al.).
- **Change:**
  1. **Don't explain every word equally.** Collapse known words to a single line. Spend the explanation budget on the 1–3 new words and the one grammar point.
  2. **Keep explanations short.** About two sentences of rule plus the anchor example. Point out casual-speech contractions and particles explicitly, since English speakers find these hardest.
  3. **End (b) with retrieval, not reading.** Ask a quick recall question ("what does 〜ちゃった add here?" or "say the word for X") before moving on. Retrieval beats restudy even within the lesson.
  4. Show frequency honestly ("common in everyday speech", "mostly in this show") so the learner knows what is worth keeping.
- **Typical size:** 1–3 new words and 0–1 new grammar point per lesson; 2–4 minutes.

### (c) Ear training with other real lines
- **Supported:**
  - Many voices and contexts for the same item (HVPT and varied practice).
  - Repetition drives incidental and deliberate vocabulary learning (r ≈ .34).
  - L2 captions help mapping sound to word.
  - Narrow viewing: the learner's own show recycles its vocabulary.
- **Change:**
  1. **Make it a retrieval task, not passive listening.** For each line, the learner first listens **without text** and does something: tap when they hear the target, pick or type the word, or give the gist. Only then reveal the caption and translation (feedback). This is HVPT-style identification-with-feedback, which is what the effective studies used.
  2. **Mix in confusable contrasts** where relevant (interleaving works best for similar categories). Examples: ている vs てる, minimal pairs for vowel length or geminates, は vs が when the anchor has one.
  3. **Grade difficulty.** Start with lines where the target is clear and the rest is known. End with one or two harder, faster lines (desirable difficulty). Allow slow-down, but end each item at native speed.
  4. **Be honest about transfer.** These drills mainly improve recognition of *these* words and constructions. Say "you'll recognise this word in more voices," not "you'll understand all anime faster."
- **Typical size:** 6–12 clips per lesson, ideally 3+ different speakers per target item. The HVPT studies that worked used many trials across sessions (gains up to about 400 min total), so spread exposure **across lessons via the review queue** rather than packing 30 clips into one sitting.

### (d) Learner creates sentences
- **Supported:**
  - Generation effect (d ≈ 0.4).
  - Involvement load: "evaluation" is the strongest component.
  - Production practice gives better *delayed productive* knowledge (Shintani et al.).
  - Output promotes noticing gaps (Swain).
- **Change:**
  1. **Scaffold from constrained to free:**
     - cloze (fill the gap in a new real line),
     - transformation (change the anchor's subject, tense or politeness),
     - prompted translation of a short English situation,
     - free sentence about the learner's own life.
     Free production with no scaffold has the most failures and the least targeted practice for beginners.
  2. **Feedback is essential and is the weakest link.** Corrective feedback has strong effects, and prompts (asking the learner to self-correct) beat recasts.
     - Generated feedback (e.g. from an LLM) on learner Japanese is **not validated by this literature**. Show it as a suggestion, mark its register, and never present it as an authentic native quote (project rule).
     - Where possible, also show a *real* line from the corpus that uses the same pattern as the model.
  3. **Speaking, not only typing.** If "being able to say things" is a goal, include one spoken attempt (shadow the anchor, then say the learner's own sentence). Pronunciation practice on specific features works (d ≈ 0.8). Shadowing evidence is weaker but positive.
- **Typical size:** 2–4 production items per lesson, about 3–5 minutes.

### After the lesson (missing from the current plan and the most important addition)
- **Put every new word, the grammar point, and the anchor clip into the spaced-retrieval queue.**
  - Review items should be **audio-first** for listening goals: hear the clip and recall meaning, or the reverse.
  - Use different real lines over time for the same word, so practice varies.
  - Use an FSRS-type scheduler; equal-vs-expanding doesn't matter, spacing does.
  - Without this, single-lesson gains fade (Kim & Webb 2022: short spacing loses on delayed tests).
- **Send the learner back to the episode.** Show the anchor scene in the full episode, and the coverage they now have for that episode. This connects the lesson to the extensive viewing that drives incidental learning.

### Best order (recommended)
1. **Listen cold** to the anchor (gist/guess) — pretest and generation.
2. **Replay with Japanese captions, then translation** — captions and mapping.
3. **Breakdown of new items only**, with brief explicit notes, ending in a **recall check**.
4. **Ear training**: 6–12 real lines, listen-first, then reveal; a few confusable contrasts interleaved.
5. **Production**: cloze → transform → own sentence, with feedback; optionally speak it.
6. **Re-listen to the anchor at full speed** (closure, and a check that it's now understood).
7. **Queue everything for spaced review**, and link back to the full episode with updated coverage.

### Session length and load
- **Whole lesson: about 10–15 minutes**, plus a separate daily review queue of about 5–15 minutes.
  - This is inferred from the spacing literature, which favours more frequent shorter sessions for the same total time. There is no trial-based optimum.
- **New items per lesson:** 1–3 words plus at most one grammar point.
  - Over 10–20 new words a day across lessons, the review load grows quickly. Cap new items by the learner's due-review count.

---

## 11. The single fastest overall path to understanding anime

The research converges on this. Strength is **moderate** overall: no study tests the whole pipeline, and most data are from English.

1. **Front-load high-frequency spoken vocabulary with spaced retrieval.**
   - Coverage is the strongest predictor of listening comprehension.
   - Deliberate study is the fastest way to reach the roughly 95% zone.
   - Incidental learning from one episode gives only a handful of words.
   - Use audio-first cards built from real lines where possible.
2. **Learn just enough grammar explicitly**, especially casual-speech forms, particles and verb endings. Brief rules, then many real examples.
3. **Watch a lot of one show** (narrow viewing) **with Japanese captions**, and mine its recurring words into the review queue. Same-show viewing lowers the vocabulary load and multiplies repetitions. Captions add a medium-to-large boost to comprehension and word learning.
4. **Add targeted perceptual drills** only for documented weak spots: vowel length, geminates, fast contractions. Gains are real but mostly item-specific.
5. **Keep it daily and short rather than occasional and long.**

Production practice (step (d)) is **needed for speaking** and helps retention via generation. It is not the fastest lever for *listening*, so keep it small in time but don't drop it.

---

## References

Verified in this session = citation details confirmed online (abstract, publisher page, PubMed, or repository). Effect sizes taken from secondary sources are flagged in the text.

- Adesope, O. O., Trevisan, D. A., & Sundararajan, N. (2017). Rethinking the use of tests: A meta-analysis of practice testing. *Review of Educational Research, 87*(3), 659–701. https://education.wsu.edu/documents/2018/01/rethinking-use-tests.pdf/ (verified)
- Bertsch, S., Pesta, B. J., Wiscott, R., & McDaniel, M. A. (2007). The generation effect: A meta-analytic review. *Memory & Cognition, 35*(2), 201–210. https://pubmed.ncbi.nlm.nih.gov/17645161/ (verified)
- Bjork, R. A., & Bjork, E. L. (1992). A new theory of disuse and an old theory of stimulus fluctuation. In *From Learning Processes to Cognitive Processes*. (Mentioned in Bjork & Bjork's own later chapter; original not re-verified.) Overview: https://sites.lifesci.ucla.edu/psych-bjorklab/wp-content/uploads/sites/13/2020/01/BjorkBjorkEducatinMythChapterPublishedFormSept2019.pdf
- Brekelmans, G., Lavan, N., Saito, H., Clayards, M., & Wonnacott, E. (2022). Does high variability training improve the learning of non-native phoneme contrasts over low variability training? A replication. *Journal of Memory and Language*. https://ora.ox.ac.uk/objects/uuid:6d460df2-e4c8-48bc-b3ff-af4fa5c749f1 (verified)
- Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin, 145*(11), 1029–1052. https://doi.org/10.1037/bul0000209 (verified; page range from memory)
- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin, 132*(3), 354–380. https://pubmed.ncbi.nlm.nih.gov/16719566/ (verified)
- Cepeda, N. J., Vul, E., Rohrer, D., Wixted, J. T., & Pashler, H. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. *Psychological Science, 19*(11), 1095–1102. https://pubmed.ncbi.nlm.nih.gov/19076480/ (verified)
- Chang, A. C.-S., & Millett, S. (2014). The effect of extensive listening on developing L2 listening fluency: Some hard evidence. *ELT Journal, 68*(1), 31–40. https://doi.org/10.1093/elt/cct052 (verified bibliographically)
- Chang, A. C.-S., Millett, S., & Renandya, W. A. (2019). Developing listening fluency through supported extensive listening practice. *RELC Journal*. (verified bibliographically)
- Elgort, I. (2011). Deliberate learning and vocabulary acquisition in a second language. *Language Learning, 61*(2), 367–413. https://www.lextutor.ca/freq/lists_download/elgort_2011.pdf (verified)
- Foreign Service Institute, U.S. Department of State. Foreign language training: language difficulty categories (Category IV: 88 weeks / 2,200 class hours). Archived page: https://webarchive.library.unt.edu/web/20210105072258/https://www.state.gov/foreign-language-training (Category IV figure verified; Japanese's placement confirmed only via secondary sources)
- Hamada, Y. (2016). Shadowing: Who benefits and how? Uncovering a booming EFL teaching technique for listening comprehension. *Language Teaching Research*. (Title from memory, not re-verified.) Related review: https://journals.sagepub.com/doi/10.1177/0033688218771380
- Jeon, E.-Y., & Day, R. R. (2016). The effectiveness of ER on reading proficiency: A meta-analysis. *Reading in a Foreign Language, 28*(2), 246–265. https://nflrc.hawaii.edu/rfl/item/354 (verified)
- Karpicke, J. D., & Roediger, H. L. (2007). Expanding retrieval practice promotes short-term retention, but equally spaced retrieval enhances long-term retention. *JEP: Learning, Memory, and Cognition, 33*(4), 704–719. https://profiles.wustl.edu/en/publications/expanding-retrieval-practice-promotes-short-term-retention-but-eq/ (verified)
- Keck, C. M., Iberri-Shea, G., Tracy-Ventura, N., & Wa-Mbaleka, S. (2006). Investigating the empirical link between task-based interaction and acquisition: A meta-analysis. In Norris & Ortega (Eds.), *Synthesizing Research on Language Learning and Teaching* (pp. 91–131). (verified bibliographically)
- Kim, S. K., & Webb, S. (2022). The effects of spaced practice on second language learning: A meta-analysis. *Language Learning, 72*(1), 269–319. (verified via abstract/catalog)
- Kornell, N., Hays, M. J., & Bjork, R. A. (2009). Unsuccessful retrieval attempts enhance subsequent learning. *JEP: LMC, 35*(4), 989–998. (not re-verified)
- Krashen, S. D. (1985). *The Input Hypothesis: Issues and Implications.* Longman. (not re-verified)
- Kurokawa, S., et al. (2024, online). Meta-analysis of captioning effects on L2 vocabulary learning. *Language Learning, 75*(4). Full author list and exact title not verified; found via x-mol listing https://x-mol.com/paper/1867029992111013888
- Latimier, A., Peyre, H., & Ramus, F. (2021). A meta-analytic review of the benefit of spacing out retrieval practice episodes on retention. *Educational Psychology Review, 33*, 959–987. https://link.springer.com/10.1007/s10648-020-09572-8 (verified; pages from memory)
- Lee, J., Jang, J., & Plonsky, L. (2015). The effectiveness of second language pronunciation instruction: A meta-analysis. *Applied Linguistics, 36*(3), 345–366. (verified)
- Li, S. (2010). The effectiveness of corrective feedback in SLA: A meta-analysis. *Language Learning, 60*(2), 309–365. (verified bibliographically)
- Lyster, R., & Saito, K. (2010). Oral feedback in classroom SLA: A meta-analysis. *Studies in Second Language Acquisition, 32*, 265–302. https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1 (verified)
- Mackey, A., & Goo, J. (2007). Interaction research in SLA: A meta-analysis and research synthesis. In A. Mackey (Ed.), *Conversational Interaction in Second Language Acquisition* (pp. 407–453). OUP. https://eprints.lancs.ac.uk/id/eprint/59863/ (verified bibliographically)
- Montero Perez, M., Van Den Noortgate, W., & Desmet, P. (2013). Captioned video for L2 listening and vocabulary learning: A meta-analysis. *System, 41*(3), 720–739. (verified; study counts vary across secondary sources)
- Mori, Y., Omori, M., & Sato, K. (2013). Kanji learning strategies (mnemonic use). *Modern Language Journal*. (Exact title not verified; findings from a secondary summary.)
- Nakata, T. (2017). Does repeated practice make perfect? The effects of within-session repeated retrieval on second language vocabulary learning. *SSLA, 39*(4). https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/does-repeated-practice-make-perfect-the-effects-of-withinsession-repeated-retrieval-on-second-language-vocabulary-learning/F14BA8A576CD2563D14CEA46E35D842E (title verified; findings not re-verified)
- Nation, I. S. P. (2006). How large a vocabulary is needed for reading and listening? *Canadian Modern Language Review, 63*(1), 59–82. https://www.wgtn.ac.nz/__data/assets/pdf_file/0018/1626120/2006-How-large-a-vocab.pdf (verified)
- Nation, I. S. P. (2007). The four strands. *Innovation in Language Learning and Teaching, 1*(1), 2–13. https://core.ac.uk/download/357330216.pdf (verified)
- Norris, J. M., & Ortega, L. (2000). Effectiveness of L2 instruction: A research synthesis and quantitative meta-analysis. *Language Learning, 50*(3), 417–528. (verified)
- Peters, E., & Webb, S. (2018). Incidental vocabulary acquisition through viewing L2 television and factors that affect learning. *SSLA, 40*(3), 551–577. https://doi.org/10.1017/S0272263117000407 (verified)
- Rodgers, M. P. H., & Webb, S. (2011). Narrow viewing: The vocabulary in related television programs. *TESOL Quarterly, 45*(4). (Title and issue from citing papers, not verified directly.)
- Rowland, C. A. (2014). The effect of testing versus restudy on retention: A meta-analytic review of the testing effect. *Psychological Bulletin, 140*(6), 1432–1463. https://pubmed.ncbi.nlm.nih.gov/25150680/ (verified)
- Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review, 32*(1), 77–112. https://link.springer.com/article/10.1007/s10648-019-09498-w (verified)
- Saito, K., & Plonsky, L. (2019). Effects of second language pronunciation teaching revisited: A proposed measurement framework and meta-analysis. *Language Learning, 69*(3), 652–708. (verified)
- Sakai, M., & Moorman, C. (2018). Can perception training improve the production of second language phonemes? A meta-analytic review of 25 years of perception training research. *Applied Psycholinguistics, 39*(1). https://www.cambridge.org/core/product/57401D28450902EE96659AD10AA11488 (verified)
- Schmidt, R. (1990). The role of consciousness in second language learning. *Applied Linguistics, 11*(2), 129–158. (not re-verified)
- Shintani, N., Li, S., & Ellis, R. (2013). Comprehension-based versus production-based grammar instruction: A meta-analysis of comparative studies. *Language Learning, 63*(2), 296–329. https://espace.curtin.edu.au/handle/20.500.11937/54469 (verified)
- Shport, I. A. (2011). *Cross-linguistic perception and learning of Japanese lexical prosody by English listeners* (Doctoral dissertation, University of Oregon). https://scholarsbank.uoregon.edu/xmlui/handle/1794/12087 (verified). Also Shport (2015), *JASA*, perception of acoustic cues to Tokyo Japanese pitch accent (verified bibliographically).
- Spada, N., & Tomita, Y. (2010). Interactions between type of instruction and type of language feature: A meta-analysis. *Language Learning, 60*(2), 263–308. (verified; pages from memory)
- Swain, M. (1985). Communicative competence: Some roles of comprehensible input and comprehensible output in its development. In Gass & Madden (Eds.), *Input in Second Language Acquisition*. (not re-verified)
- Uchihara, T., Karas, M., & Thomson, R. I. (2025). High variability phonetic training (HVPT): A meta-analysis of L2 perceptual training studies. *SSLA, 47*(3), 794–827. https://doi.org/10.1017/S0272263125100879 (verified, full text read in part)
- Uchihara, T., Karas, M., & Thomson, R. I. (2024). Does perceptual high variability phonetic training improve L2 speech production? A meta-analysis of perception-production connection. *Applied Psycholinguistics*. https://www.cambridge.org/core/product/E38D8F5CE65DC708137B0E95F97C6BC7 (verified bibliographically)
- Uchihara, T., Webb, S., & Yanagisawa, A. (2019). The effects of repetition on incidental vocabulary learning: A meta-analysis of correlational studies. *Language Learning, 69*(3). (verified via abstract)
- Vandenberghe, B., Montero Perez, M., Reynvoet, B., & Desmet, P. (2021). Combining explicit and sensitive indices for measuring L2 vocabulary learning through contextualized input and word-focused instruction. *SSLA*. https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/combining-explicit-and-sensitive-indices-for-measuring-l2-vocabulary-learning-through-contextualized-input-and-wordfocused-instruction/6A39C54FA3C9BDF77D5CF2647C30EB0A (verified)
- van Zeeland, H., & Schmitt, N. (2013). Lexical coverage in L1 and L2 listening comprehension: The same or different from reading comprehension? *Applied Linguistics, 34*(4), 457–479. (verified; pages from memory)
- Webb, S. (2011). Selecting television programs for language learning: Investigating television programs from the same genre. *International Journal of English Studies, 11*(1). https://revistas.um.es/ijes/article/view/137131 (verified)
- Webb, S. (2015). Extensive viewing: Language learning through watching television. In Nunan & Richards (Eds.), *Language Learning Beyond the Classroom* (pp. 159–168). Routledge. (verified bibliographically)
- Webb, S., & Rodgers, M. P. H. (2009). The vocabulary demands of television programs. *Language Learning, 59*(2), 335–366. (verified; coverage figures via a 2022 Frontiers review: https://www.frontiersin.org/articles/10.3389/fpsyg.2022.831684/full)
- Webb, S., Yanagisawa, A., & Uchihara, T. (2020). How effective are intentional vocabulary-learning activities? A meta-analysis. *Modern Language Journal, 104*(4). https://doi.org/10.1111/modl.12671 (verified)
- Yanagisawa, A., & Webb, S. (2021). To what extent does the involvement load hypothesis predict incidental L2 vocabulary learning? A meta-analysis. *Language Learning, 71*(2). https://zendy.io/title/10.1111/lang.12444 (findings verified; exact title from memory)
- Ye, J., Su, J., & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *Proceedings of KDD '22*, 4381–4390. https://github.com/maimemo/ssp-mmc (verified)
- open-spaced-repetition. *srs-benchmark* (FSRS vs other schedulers). Summary page: https://expertium.github.io/Benchmark.html (non-peer-reviewed; figures from secondary pages)

### Searched for but not found or not verifiable
- A peer-reviewed lexical-coverage study for **Japanese anime/TV** (95%/98% thresholds). None found.
- A **meta-analysis of shadowing**. None found; only primary and narrative studies.
- A controlled study of **"sentence mining"** under that name. None found.
- A controlled trial showing **FSRS improves learning outcomes** (not only prediction). None found.
- The exact "**optimal gap = 10–20% of retention interval**" figure from Cepeda et al. 2008. Not confirmed from the abstract.
