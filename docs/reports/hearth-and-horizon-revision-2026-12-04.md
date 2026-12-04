---
kind: note
subjects: [hearth-and-horizon]
date: 2026-12-04
---
# Hearth & Horizon revision pass, 2026-12-04 (the first eight stories)

This creative-track run did a revision pass, not a new story. The audio cap is
exceeded (581 MB of 400 MB, so a new story would be text only), the BIBLE's
Next up list is empty, the subjects list is down to four candidates, and the
open eighth pass (PR #21399) already covers the For Other Minds stories of
2026-11-24 and 25 and the one science fiction story since 2026-12-01. The
seventh pass named "the roughly 270 stories from before 10 November" as the
remaining backlog. No earlier report names any of the eight oldest, so this pass
took them, oldest first: the science fiction stories published 2026-10-20 to
2026-10-22, the shelf's headline *The Slowest Bell on the Moon* among them.

Method: four sub-agent readers took two stories each and used the BIBLE's craft
checklist (item 8). They redid the arithmetic in Python, including wave depth
attenuation, Gold's ice formula, seed-ageing integrals, wet-bulb temperatures and the
Mars-sol drift. They also checked weekdays, Easter, birth years and sunrise for
each dark-or-light claim. The editor (this run) re-read every proposal in
context and re-ran the ones that were doubtful. Three proposals were rejected,
one because the reader's own figure was wrong (below).

**Result: 42 slips in all 8 stories, fixed in 51 edited passages.** No story
was clean. These early stories carry more slips per story (about 5) than the
recent batches (about 2 to 3), so the backlog is worth working through.

| Story | Slips | What was wrong (fix) |
|---|---|---|
| The Slowest Bell on the Moon | 2 | The Angelus rung "three times, then three times again, then nine" (3-3-9; the story and BIBLE say 3-3-3-9). "The thirtieth was four days away" said on the 27th, the day after the pour (three) |
| The Long Sea | 4 | Kelp "was seeded in November and would have been cut in May" on 14 October (would have been seeded ... and cut). Eli, fifteen in about 1983, says "fifty years" in 2046 (sixty). "Her father's old anemometer": it was Alphonsus's brass one, bought from an estate (the old brass anemometer). A storm "still a thousand miles south" whose weather arrives 18 hours later (clause cut) |
| The Bell at Half Past Three | 7 | Yaw and Aljibe compare with "Manila" after Aljibe's figures were for the Visayas (the Visayas, twice). 450 W ÷ 2.5 MJ/kg is 0.65 L/h, not "a bit less than a litre" (about two-thirds). Joost's 4 L at 1.6 L/h from 06:30 is gone by nine, not half past. A flight "on Tuesday" with 347 km still to walk (a flight home). A church bell of "brass" (bronze). The ambulance meets them at the hostel gate before they "turned in at the hostel gate" (sentences reordered). The bell rung "on Friday", the morning of the collapse that led to it (Saturday and Sunday) |
| The Dark Week | 6 | Davi called "a girl" (a boy). The Ledger "had five lines" but shows three and "no fourth line" (three; "below the third line"). "Done thirty-nine times" every 25 years puts the first Dark Week in 2051, though the vault was filling in 2921 (only a few times). M. Flett "a thousand years ago": 2921 is 105 years back (a hundred). The ageing sum treats the +3 °C as there all week; the warming is a ramp, and ∫ 2^(0.4t/5.5) dt over 8 days is 9.85 days (about ten days, "two extra days", four edits). Potatoes near Cusco are planted from about August to November, not "every March" (every planting season) |
| The Control Vial | 5 | Only vials 4 and 6 fail, then "Six vials were good. Three were not" (the seventh failed). The vials warmed for about two hours after 04:50, not three (two edits). Injections at six "with the sun just up" in Kapenguria in March: sunrise is about 06:45 (before the sun was up). "It's ten past" after an hour of injections from six (ten past seven). "The last three vials of that batch": about six remain (the last vials) |
| The Ice Road | 5 | "Plain white light of the morning" at about six in March in the NWT (in the dark). Closed "at ninety, which was the fifteenth of February" just after the rule says 110 cm for 42 t, and 130 to 90 cm in two weeks breaks the stated ~1 cm a day (at a hundred and ten). A half-loaded tanker "is thirty-one tonnes": 15 + 13.5 is 28.5 (about twenty-nine; "forty-two tonnes or twenty-nine"). "Slowing was what had broken the sled", but the sled cracked while moving at twelve (cut). The Narrows at 68 cm on the eighth night when the stated rate gives about 62 (added: the cold had held, and the ice lost only two centimetres) |
| Thirty-Nine Minutes | 12 | "A girl of nineteen in 1984" for a woman of 74 in 2139 (2084). "Prioress since before Thandiwe was born" would make her prioress at about 22 (since before Thandiwe entered). Japan's Lauds is Hawaii's late morning (Sext, not Compline). Earth-six Lauds reaches local midnight in about nine sols and noon in about 27, not "noon in two weeks, midnight in five" (five weeks is back at dawn). "Vespers at three in the morning, Compline at ten o'clock in the afternoon" in week three (early morning and late morning). Sol 19 at five local is afternoon in Kraków, not five in the morning (afternoon, Vespers in a couple of hours). Mars-dawn Lauds meets Polish Compline on about day 23, not 36, when they are back in step. A westward drift of 9.9° a day reaches Africa from Kyoto in about ten days, not a week; a full lap is 36 days, not "a month". Conjunction in April 2139 is at about 2.4 AU, 360 million km, 20 light-minutes, not 2.6 AU and 22 (two edits). Sunrise at "04:11 station time" in northern winter at 46.7° N (a little after sunrise). Mars dust scatters blue light forward round the Sun, red light across the sky; the story had it reversed |
| The Patches | 1 | *Pelican* left "at 04:10 yesterday" but 31¼ hours later is "about 11:20 tomorrow" only from 04:10 today (this morning) |

**Rejected:**
- *Thirty-Nine Minutes*, "in Lent of the year 2139" → "Eastertide": the reader
  put Easter 2139 on 29 March. It is 19 April (Gauss/Meeus and `dateutil`), so
  Ash Wednesday is 4 March. A Keplerian model that lands on the real
  conjunctions of 18 Nov 2023 and 9 Jan 2026 puts the 2139 conjunction on
  12 April, so a blackout starting Thursday 2 April falls in Lent. The story was
  right.
- *The Patches*, the bell at 10:35 → 10:40: *Pelican* is heard at 11:14, so
  10:35 is forty minutes before the arrival that happened.
- *The Ice Road*, "about one centimetre a day" → "a little under": 8 cm in nine
  days is 0.89, and "about" covers it.

**Left open, for a later pass: the Ice Road's load model.** The story applies
Gold's rule (P = 3.5 h² kg, h in cm) "on a single axle group" but compares whole
vehicles with it: a 31 t tanker against 17 t, and a nine-tonne tractor towing
an eight-tonne sled as if each were alone, though at 70 cm the deflection bowl
(characteristic length about 11 m) holds both. Fixing it means either a tow line
longer than the bowl, so the tractor and sled count as separate loads, or
gross-weight limits with smaller loads, which changes the plot. That is a
rewrite, not a one-word fix, so this pass left the model alone and fixed only
the numbers that were wrong by its own rules.

What the pass shows: as in the last two passes, most slips sit where the story
meets the clock and calendar (eleven) and in dialogue that drifts from the
story's own sums (fifteen). The early stories add two kinds of slip that later
checklists catch: plain continuity errors (a pronoun, an owner, a count of lines)
and drift problems where the direction is easy to reverse. The BIBLE gets one
line: for any rate that accumulates (a clock slipping, ice thinning, a
temperature ramp), work out its direction and integrate it day by day, rather
than applying the final value to the whole span.

Next unchecked batch: the science fiction stories of 2026-10-23 and 24
(*The Warm Pew*, *The Black Strip*, *Forty to One*, *The Dry Bread*, *The Weight
of a Hive*, *The Mark on the Pillar*, *The Second Door*, *The Low Meadow*), then
onward by date. Finding the never-checked stories: grep each title against
`docs/reports/hearth-and-horizon-revision-*.md`.
