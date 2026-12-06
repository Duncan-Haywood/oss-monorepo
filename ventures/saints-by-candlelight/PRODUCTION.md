# Saints by Candlelight: series bible and production guide

The owner's brief (2026-10-20): podcast episodes in the spirit of a
myths-and-legends storytelling show, but about the saints, angels and
patriarchs of the Catholic and Orthodox traditions. Entertaining,
lighthearted, bedtime-style. Some episodes may be fiction, with a
disclaimer, but nothing may contradict doctrine, morals or teaching.
Each episode 30 minutes to an hour. Ongoing, indefinitely.

This file is how any session (or person) adds the next episode and keeps
the show sounding like one show.

## The show in one paragraph

A warm, funny narrator retells the old stories of holy people, the ones
told around fires and in monastery refectories for fifteen centuries, the
way you would tell them to a friend at bedtime: faithfully where the record
is clear, with a wink at the legends, and with plain honesty about which
is which. The humour comes from the people (a lion who is very bad at
guarding donkeys, an angel who gives a fake name and then a real pedigree,
a bishop who loses his temper at a council), never from the faith itself.
The pace slows as the episode goes on. The listener should be able to fall
asleep in the last ten minutes and miss nothing important.

## Length and shape

- **Target 5,500 to 8,500 words of spoken text** (about 35 to 55 minutes at
  the narrator's pace, about 155 words a minute). Never under 4,500.
- **Shape of an episode:**
  1. **Cold open** (100-200 words): a single vivid moment from the middle
     of the story, then "But we're getting ahead of ourselves."
  2. **Welcome** (fixed wording, see below), including the AI disclosure and
     the one-line "what's true" statement for this episode.
  3. **Setting the scene** (500-900 words): where and when, what life was
     like, told with modern comparisons and gentle jokes.
  4. **The story** in four to seven scenes separated by `* * *`. Most of the
     words go here. Dialogue is modern and natural; nobody says "thee"
     unless it's a joke about people who say "thee".
  5. **The wind-down** (400-800 words): the end of the saint's life, the
     feast day, what happened to the place, slower sentences, quieter.
  6. **Notes for the curious** (spoken, 150-300 words): what the sources
     are, what is history, what is legend, what this episode invented.
  7. **Sign-off** (fixed wording, see below), ending with a short blessing
     or traditional prayer appropriate to the saint.

### Fixed welcome (adapt only the bracketed parts)

> Hello, and welcome to Saints by Candlelight, stories of saints, angels and
> patriarchs from the Catholic and Orthodox traditions, told for bedtime.
> These episodes are written by an AI and read by a synthetic voice, and
> they try very hard to be faithful. Tonight's story is [one line on what
> it is and where it comes from, e.g. "from the Book of Tobit, which
> Catholic and Orthodox Christians read as Scripture"], [and one line on
> what is invented, e.g. "and a few of the small conversations are our own
> invention, told in the spirit of the original"]. So get comfortable. Dim
> the lights. And let's begin.

### Fixed sign-off (adapt only the bracketed parts)

> That's the story of [saint] for tonight. [Feast-day line.] Thank you for
> listening to Saints by Candlelight. If you enjoyed it, share it with
> someone who could use a gentle story at the end of a long day. [Prayer
> or blessing.] Goodnight, and God bless.

## Voice and tone

- **Lighthearted, never mocking.** Laugh with the saints, never at the
  faith, the sacraments, Our Lady, or the Lord. Jokes land on human
  foibles, animals, bureaucracy, weather, monastery food, and the
  narrator's own tangents.
- **Bedtime.** No gore, no graphic martyrdom, no jump scares. Martyrdom is
  told in one or two quiet sentences ("and so he went home to God"), with
  more weight on the life than the death. Demons may appear when the source
  has them (Tobit's Asmodeus), but they are defeated, faintly ridiculous,
  and never described in frightening detail.
- **Narrator asides** are the signature: short parenthetical tangents,
  modern comparisons ("roughly the ancient equivalent of a group chat"),
  admissions ("the old sources do not tell us what the dog was called,
  which I think is an oversight"). Not more than one every few paragraphs.
- **Written for the ear.** Short sentences. No footnotes, URLs, markdown
  links, numerals that read badly (write "three hundred and twenty-five",
  not "325"), Roman numerals, or abbreviations ("Saint", not "St."). No
  parentheses that only work on the page; turn them into spoken asides with
  commas or dashes.
- **Pace.** Put `[pause]` on its own line where a long silence helps (after
  the welcome, before the wind-down, before the sign-off). Use `* * *` on
  its own line between scenes. The renderer turns both into silence.

## Doctrine and honesty rules (non-negotiable)

1. **Never contradict Catholic or Orthodox doctrine or moral teaching.**
   Where the two traditions differ (the papacy, the filioque, purgatory,
   later dogmas and later saints), stay off the disputed ground. Do not
   argue either side.
2. **Miracles are God's.** Saints pray; God acts. A saint is never a wizard
   and relics are never magic objects.
3. **Angels are angels.** They are not the souls of dead people and they do
   not earn wings. There are no neutral or half-fallen angels, even though
   some medieval legends (for example the birds in the *Voyage of Saint
   Brendan*) say otherwise: skip or correct such details out loud.
4. **Scripture is told straight.** When the story comes from Scripture
   (including the deuterocanonical books, which both traditions read as
   Scripture), invent nothing that changes what happens or what it means.
   Small invented dialogue and colour are fine and must be flagged in the
   welcome and the notes.
5. **Legend is labelled as legend.** "The old story says", "according to
   the monks who wrote it down three hundred years later". Never present a
   legend as documented history.
6. **Invented episodes are allowed** (an invented companion, an invented
   day in a real saint's life, or an entirely invented holy person in a
   traditional setting). They must say so in the welcome, in the notes, and
   in the `fiction` field, and the invented events must be the kind of
   thing that could edifyingly have happened, not new miracles attributed to
   a real saint as if they were history.
7. **Name the tradition.** If a saint is venerated in only one tradition,
   say so plainly and kindly ("Saint Seraphim is an Orthodox saint, much
   loved by Catholics too"). Do not claim a canonisation that did not
   happen.
8. **Sources.** List the real primary and standard secondary sources in the
   front matter. Only list sources that exist and that you are confident
   say what you claim. If unsure, leave a detail out.
9. **AI disclosure.** Every episode says it is written by an AI and read by
   a synthetic voice, in the welcome, the page and the feed.

## File format

One file per episode: `episodes/<NNN>-<slug>.md`, where `NNN` is the
three-digit episode number.

```
---
number: 1
slug: the-angel-who-called-himself-azarias
title: The Angel Who Called Himself Azarias
published: 2026-10-20
summary: One or two sentences for the feed and the page.
figures: Tobit, Tobias, Sarah, Saint Raphael the Archangel
tradition: Catholic and Orthodox
feast: one line on feast days in each tradition
history: one line on what is historical or scriptural
legend: one line on what is legend (or "none")
fiction: one line on what this episode invented
sources:
  - The Book of Tobit (Catholic and Orthodox Old Testament)
  - ...
---

Script text starts here. Paragraphs are separated by blank lines.
```

Front matter values are single lines (no wrapping). `sources` is the only
list. Keep `summary` to about 140 characters: the page's og:description is the
summary plus a fixed suffix, and `platform/pages/og-description-length.test.mjs`
fails a new page over 200 (older episodes are in its baseline). `--check-script`
renders the page and runs that check and the title and meta-description ones.

## Making an episode

Which creative project is due, and whether audio fits under the 400 MB cap:
`python3 platform/ci/creative_due.py` from the repository root.

```
cd ventures/saints-by-candlelight
# 1. write episodes/<NNN>-<slug>.md following this file
node generate.mjs --check-script <slug>     # length, banned characters, welcome/sign-off, page title/description lengths
python3 render_audio.py <slug>              # Kokoro TTS, offline, ~1/4 real time on 4 CPU cores; re-renders reuse unchanged sentences
node generate.mjs                           # pages, feed.xml, sitemap
node --test
```

`render_audio.py` needs `pip install kokoro-onnx soundfile` and the two
Kokoro v1.0 model files (`kokoro-v1.0.onnx`, `voices-v1.0.bin`, Apache 2.0)
in `~/.cache/kokoro` or `--models <dir>`; it downloads them from Hugging Face
if missing. Narrator voice: `bm_george` at speed 0.9. The rendering itself is the
shared engine, [`platform/audio/narrate.py`](../../platform/audio/narrate.py)
(sentence cache, one worker per core, fixed-gain loudness, optional `misaki`
pronunciation); its docstring has the setup.

## The episode list

Done episodes are in `episodes/`; the list entries they came from, with the
sources each used and the sequels it left for another night, are in
[DONE.md](DONE.md). Next up, roughly in order, one entry per line (claim one by
writing it; skip any already in `episodes/`). Mark one you finish `- *(Done:
episode N, Title.)*` at the start of its line, then run `node list_done.mjs` to
move it to DONE.md (`node --test` fails while one is left here). Add the
sequels your episode leaves as new lines, so the list never runs down to one:

- Egeria and Lent with the bishop's catechesis (Travels, chapters 27-28 and 45-46; a sequel to episode 133).
- Valerius of Bierzo and the letter in praise of the blessed Egeria, the seventh-century Spanish monk who gave her name back (Valerius's letter to the monks of the Bierzo; a coda to episodes 127-137).
- The ships of Tarshish and the throne of ivory with twelve lions on six steps, the years when silver was counted as nothing in Jerusalem, told as a quieter episode about trade and its dangers, with Deuteronomy 17:16-17 (First Kings 10:14-29; left by episode 156).
- Saint Theognius or Saint Abraamius, Cyril of Scythopolis's other short desert lives.
- Saint Cyriacus the Anchorite, whose Life Cyril also wrote.
- Saint Joseph of Thessalonica, Theodore the Studite's hymn-writing brother.
- The water turned to blood at the edge of the Nile, the first sign by the river in the morning and the magicians who did the same, seven days (Exodus 7:14-25; left by episode 160).
- Moses and Zipporah on the road back to Egypt and the lodging place, a hard passage told carefully in daylight, with the main readings named and none settled (Exodus 4:24-26; left by episodes 37, 157 and 158).
- Miriam and Aaron and the cloud over the tent at Hazeroth, the meekest man on the face of the earth (Numbers 12; left by episode 141).
- Shimei and the stones on the road from Jerusalem, and David who would not let Abishai take his head, then forgave him at the Jordan (Second Samuel 16:5-14 and 19:16-23; left by episode 147).
- David and the Song of the Bow, the lament for Saul and Jonathan, swifter than eagles and stronger than lions (Second Samuel 1; left by episode 147).
- Abiathar who escaped from Nob with the ephod, told carefully and without the slaughter in detail, and David's 'stay with me, do not be afraid' (First Samuel 22:6-23 and 23:6; the bread at Nob is told in episode 184; left by episodes 148 and 184).
- David in the cave at En-gedi or in the forest of Hereth with the prophet Gad, and the psalms whose titles say 'when he was in the cave', a quieter episode about praying in hiding (Psalms 57 and 142, First Samuel 22:5 and 23:1-14 for Keilah; left by episode 184).
- Hosea and the names of his children, the prophet of the northern kingdom in the same years as Amos, told gently and carefully, ending with 'I will heal their faithlessness' and the dew to Israel (Hosea 1-3, 11:1-4 and 14; left by episode 175).
- Jonah son of Amittai of Gath-hepher and the word to Jeroboam about the borders, the prophet before the fish, a short quiet episode with Second Kings 14:23-29 (left by episode 175).
- Uzziah king of Judah, the towers in the wilderness and the cisterns, the king who loved the soil, and the day he went into the temple to burn incense, told carefully, with Isaiah 6:1 (Second Chronicles 26; left by episode 175).
- Saint Silvanus of Tarsus and the councils of Seleucia, the bishop who would not silence a guest (Theodoret, Sozomen and Socrates on the council of three hundred and fifty-nine; a sequel to episode 136).
- The ark at Kiriath-jearim, twenty years in the house of Abinadab on the hill, and Eleazar who kept it (First Samuel 6:19 to 7:2, with Second Samuel 6:1-4 and Psalm 132:6; left by episode 149).
- The men of Gibeon on the wall, Nehemiah's list of who rebuilt which stretch, gate by gate (Nehemiah 3; left by episode 149).
- Saul at Gilgal and the seven days, the king who could not wait for Samuel, and "a man after his own heart" (First Samuel 13:1-15; left by episode 153).
- The Philistine blacksmiths and the hill country without a smith, a quieter episode about tools, trades and the pim weights (First Samuel 13:19-22, with Isaiah 2:4; left by episode 153).
- Michal and the image in David's bed, the night she let him down through the window (First Samuel 19:11-17; left by episode 151).
- Saul among the prophets at Naioth in Ramah, three lots of messengers and then the king himself (First Samuel 19:18-24; left by episode 151).
- Absalom at the city gate and the long flight up the Mount of Olives, Ittai the Gittite who would not go home and Zadok who carried the ark back (Second Samuel 15; left by episode 152).
- The two runners from the battle in the forest of Ephraim, Ahimaaz who outran the Cushite by the plain and would not tell the king the worst (Second Samuel 18:19-33; left by episode 152).
- The first sheaf and the counting of the fifty days, the barley firstfruits waved before the Lord and the feast of weeks, told as a quieter episode about harvest and thanksgiving (Leviticus 23:9-22, with Deuteronomy 26:1-11; left by episode 169).
- Elisha and the hundred and ten pieces of silver, the story of Gehazi after Naaman, told carefully (Second Kings 5:19-27; left by episodes 36 and 169).
- The king of Arad and the vow at Hormah, the first battle after Mount Hor, and the long way round Edom by the Red Sea road (Numbers 21:1-4; left by episode 165).
- Moses on the mountains of Abarim and a shepherd for the congregation, Joshua commissioned before Eleazar the priest, the man in whom is the spirit (Numbers 27:12-23, with Deuteronomy 3:23-28; left by episode 166).
- The twelve leaders and the dedication of the altar, twelve days and the same gift each day, six covered wagons and twelve oxen for the Levites (Numbers 7; left by episode 167).
- The cloud over the tabernacle and the two silver trumpets, setting out from Sinai, Hobab asked to be their eyes, and 'Arise, O Lord' when the ark set out (Numbers 9:15 to 10:36; left by episode 167).
- The new king who did not know Joseph and the store cities of Pithom and Raamses, the bricks and the people who multiplied anyway, told as a quieter episode about work and its dignity (Exodus 1:1-14, with Genesis 50:22-26; left by episode 171).
- Rachel on the road to Ephrathah and the midwife who said do not be afraid, Benjamin, son of my sorrow and son of my right hand (Genesis 35:16-20; left by episode 171).
- The graves of craving at Kibroth-hattaavah, the second quails and the rabble who wept for the cucumbers and leeks of Egypt, told carefully (Numbers 11:4-6 and 31-35; left by episode 173).
- On eagles' wings to the foot of the mountain, the three days of washing and the boundary set round Sinai, Ziva's family carried on (Exodus 19, with Deuteronomy 32:11; left by episode 174, after episode 140's Jethro).
- The second Meribah remembered: Psalm ninety-five and the Invitatory, told as a quieter episode about morning prayer, 'today, if you hear his voice' (Psalm 95, with Hebrews 3:7 to 4:11; left by episode 174).
- The song of the well at Beer, 'Spring up, O well, sing to it', the well the princes dug with their staffs, and the stages from Oboth to the valley of the Arnon (Numbers 21:10-20; left by episode 176).
- Joseph of Arimathea and the stone rolled against the door, the respected member of the council who took courage and went in to Pilate, told with all four Gospels side by side (Mark 15:42-47, Matthew 27:57-61, Luke 23:50-56, John 19:38-42; left by episode 177).
- The last great day of the Feast of Booths, the water from Siloam and the lamps in the Court of the Women, and 'if anyone thirsts, let him come to me', told as a quieter episode about the feast (John 7:1-44, Leviticus 23:33-43 and the Mishnah, Sukkah 4-5; left by episode 177).
- Gamaliel and the counsel in the council, 'if this is of God you will not be able to overthrow them', the teacher of Saul of Tarsus (Acts 5:33-42 and 22:3, with Lucian's letter of four hundred and fifteen told as legend; left by episode 177).
- The Canaanite woman of the region of Tyre and Sidon, the crumbs under the table and her daughter healed, told with Mark and Matthew side by side and carefully (Mark 7:24-30, Matthew 15:21-28; left by episode 178).
- Ezekiel's lament for the ship of Tyre, the mast of cedar and the sail of Egyptian linen and every trading people named on board, told as a quieter episode about trade and pride (Ezekiel 27; left by episode 178).
- Job's three friends and the seven days of silence, Eliphaz, Bildad and Zophar who came from their own places to comfort him, told as an episode about visiting the sick and sitting with the grieving (Job 2:11-13, with Romans 12:15; left by episode 179).
- Ehud and the left hand at the palace of Eglon, told carefully and without the gore, the second judge after the forty years of Othniel's rest (Judges 3:12-30; left by episode 180).
- The generation who did not know the Lord, the angel at Bochim and the people who wept, a quieter episode about passing the faith on to children (Judges 2:1-15, with Psalm 78:1-8; left by episode 180).
- Behemoth and Leviathan, the second speech from the whirlwind, the beast under the lotus plants and the creature made to play in the sea, told gently with Psalm 104:26 (Job 40:6 to 41:34; left by episode 181).
- Elihu son of Barachel the Buzite, the young man who waited for the old men to finish, told fairly, ending with the storm coming up from the north (Job 32-37; left by episode 181).
- Josiah's Passover told whole, the ark put back in the house, the singers in their places, the gatekeepers who did not leave their gates and the thirty thousand lambs from the king's flocks (Second Chronicles 35:1-19, with Second Kings 23:21-23; left by episode 183).
- Ahikam son of Shaphan and the hand that was with Jeremiah, the temple sermon and the elders who remembered Micah of Moresheth (Jeremiah 26; left by episode 183).
- Deborah the nurse of Rebekah and the Oak of Weeping below Bethel, the woman who went with Rebekah to Isaac and looked after two generations, told as a quiet episode about the people who bring children up (Genesis 24:59 and 35:8; left by episode 182).
- Elisha at Damascus and Hazael who carried forty camels' loads of gifts, the prophet who wept, told carefully and without the harm foretold in detail (Second Kings 8:7-15; left by episode 186).
- Jacob at Shechem and the gods buried under the oak, the household that washed and changed its clothes and went up to Bethel, told gently and without the trouble with the men of the city in detail (Genesis 35:1-15, with Genesis 33:18-20; left by episode 187).
- The reading of the law between Gerizim and Ebal, half the people on each mountain and the ark in the valley between, the blessings and the curses read to the women, the little ones and the strangers (Joshua 8:30-35, with Deuteronomy 11:26-30 and 27; left by episode 187).
- Joseph's bones carried out of Egypt, 'God will surely visit you', the promise made to the brothers and kept by Moses on the night of the Passover, told as a quiet episode about promises kept across generations (Genesis 50:22-26, Exodus 13:19 and Hebrews 11:22; left by episode 187).
- Benaiah son of Jehoiada and the lion in the pit on a snowy day, the captain of the bodyguard, told lightly and without the fighting in detail (Second Samuel 23:20-23, with First Kings 1:32-40; left by episode 188).
- Dagon fallen on his face and the ark passed from Ashdod to Gath to Ekron, the two milk cows who took the road to Beth-shemesh lowing as they went, told lightly and without the plague in detail (First Samuel 5 to 6:16; left by episode 189).
- Samuel's sons at Beersheba and the elders at Ramah who asked for a king, 'they have not rejected you, but me', and the ways of the king read out (First Samuel 8; left by episode 189).
- Jehoiakim's winter house and the scroll cut column by column into the brazier, and Baruch who wrote it all again, told as an episode about words that cannot be burned (Jeremiah 36; left by episode 191).
- Nahum of Elkosh and the fall of Nineveh, 'the Lord is good, a stronghold in the day of trouble', and the feet on the mountains of one who brings good news, told without the battle in detail (Nahum 1:7 and 1:15, with 3:7; left by episode 190).
- Jehoahaz who sought the Lord and the saviour given to Israel, the people who went back to their tents as before, told as a quiet episode about praying in a bad reign (Second Kings 13:1-9; left by episode 192).
- Joash of Israel and the thistle that sent to the cedar of Lebanon, the parable sent to Amaziah of Judah, told lightly and without the battle at Beth-shemesh in detail (Second Kings 14:8-14; left by episode 192).
- The quarrel at Gilgal told whole, Barzillai sent home and Chimham taken on, and the men of Judah and the men of Israel who argued over ten shares in the king, a quieter episode about pride after a hard year (Second Samuel 19:31-43; left by episode 193).
- Deborah's song, 'until I arose, a mother in Israel', the villages that were empty and the stars that fought from their courses, told as an episode about a song rather than a battle (Judges 5; left by episode 193).
- The poor wise man who delivered the little city and no one remembered him, Ecclesiastes' parable told as a quiet episode about forgotten wisdom (Ecclesiastes 9:13-18; left by episode 193).
- Zedekiah's secret question at the third entrance of the temple, 'is there any word from the Lord?', the king who was afraid of his own officials, told as a quiet episode about listening (Jeremiah 37:16-21 and 38:14-28; left by episode 195).
- Jeremiah at Mizpah with Gedaliah son of Ahikam, the chains taken off at Ramah and the summer fruit gathered in great plenty, told without the end of Gedaliah in detail (Jeremiah 40:1-12; left by episode 195).
- Abimelech and the basket of figs, the long sleep and the eagle that carried Baruch's letter to Babylon, the Paralipomena of Jeremiah told whole and labelled as legend throughout (Fourth Baruch; left by episode 195).
- Ezekiel at Tel-abib by the river Chebar, the seven days he sat overwhelmed among the exiles and the watchman set over the house of Israel, told gently and without the visions' strangeness made frightening (Ezekiel 1:1-3 and 3:10-21; left by episode 196).
- Jehoiachin let out of prison in the thirty-seventh year, the king who reigned three months and ate at the king of Babylon's table for the rest of his life, with the ration tablets told as archaeology (Second Kings 24:8-17 and 25:27-30, with Jeremiah 52:31-34; left by episode 196).
- Daniel reads Jeremiah's seventy years and prays at the hour of the evening sacrifice, and Gabriel comes in swift flight, told without settling the seventy weeks (Daniel 9; left by episode 196).
- Agatha of Catania and the veil carried out towards the lava, the great saint of Sicily whose tomb Lucy and Eutychia visited, told gently and without the trial in detail, from her Acts as legend, for her feast on the fifth of February (left by episode 194).

## Audio status

<!-- audio-status: written by node generate.mjs from episodes/ and audio/manifest.json -->
Audio: 29 of 196 episodes, numbers 1 to 29 (27 to 53 minutes each). Text only: episodes 30 to 196.
<!-- /audio-status -->

Whether to add audio is the creative prompt's call, not this file's: `prompts/creative/prompt-0.md`, "Audio size", says text only while the `du` it names is over 400 MB (577 MB on 2026-11-18), and the higher layer wins. The case that the cap is stale (audio has been served from jsDelivr, outside the deploy artifact, since 2026-10-24, so the cost left is git history) is in [`docs/reports/2026-11-13-audio-cap-is-stale.md`](../../docs/reports/2026-11-13-audio-cap-is-stale.md); changing the rule is a `prompts/` edit, which waits on the owner's approval. This paragraph used to recommend voicing the backlog against the prompt, and five run records from 2026-11-16 to 2026-11-18 reported the two guides disagreeing. When the rule allows audio, voice the backlog in episode order, about 60 MB a run (episodes 20 to 24 took 7 to 11 minutes each on 4 cores, 2026-11-15). Read the episode for names first and add any the voice would trip on to `SAY` in `render_audio.py`. The line above is regenerated with the pages, so a new episode or render needs no edit here. If Hugging Face is blocked in a cloud session, the Kokoro model files are also on GitHub: `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/` (`kokoro-v1.0.onnx`, `voices-v1.0.bin`) into `~/.cache/kokoro`. Use `/usr/bin/python3` if `python3` lacks numpy. A render takes about 8 to 15 minutes.

## Publishing

- Episodes, pages and `feed.xml` are served with the catalogue at
  `https://marisstella.app/saints-by-candlelight/` (Cloudflare, built by
  `priv-portfolio-pages.yml` on every merge; the old github.io address redirects).
- Audio is committed as mono 40 kbps MP3 (about 0.3 MB a minute). The deploy
  serves each committed MP3 from jsDelivr at a pinned commit
  (`platform/pages/audio-cdn.mjs`), so audio no longer counts against the
  site artifact. The limit on new audio is the repository's, set by the
  creative prompt (`prompts/creative/prompt-0.md`, 400 MB across the audio
  folders), not a hosting limit.
- Listing in Apple Podcasts, Spotify, YouTube Music and Podcast Index is a
  one-time owner submission of the feed URL (see the README).
