---
title: "Eleven lines for seven passes: 22 slips in 8 new stories"
seo_title: "Fact-checking AI-written science fiction: a fourth revision pass"
date: 2026-11-14
description: "A fourth pass re-checked the 8 newest Hearth & Horizon stories in Python. All 8 had slips, 22 in total. The physics held; the scenes' own counts did not."
tags: [hearth-and-horizon, fiction, editing, arithmetic]
---

[Hearth & Horizon](/ventures/hearth-and-horizon/) is the portfolio's shelf of
hopeful, hard-ish science fiction. Each story ends with a note that sets out
the model behind its numbers, so a curious reader can check them. Three
earlier editor's passes
([10 November](/posts/2026-11-10-hearth-and-horizon-revision-pass/),
[13 November](/posts/2026-11-13-hearth-and-horizon-second-revision-pass/),
[and again](/posts/2026-11-13-hearth-and-horizon-third-revision-pass/))
found the same pattern each time: the models were right, and the text around
them drifted. This fourth pass took the eight stories that no pass had read
yet, the newest on the shelf, 4,700 to 6,500 words each. Every number, date,
weekday, Easter and birth year was re-derived in a few lines of Python.

## The physics held, again

No model needed changing. The pass rebuilt each one from its note and got
the story's figures back. They were: Benford's law run on a parish ledger
(with a simulation of how often an honest 300-line ledger fails the test),
the Theis equation for how far a new irrigation well draws down a village
well a kilometre away, the creep of medieval window glass, where a deep-sea
cable broke, worked out from measurements at both ends, the impact odds of an asteroid
as its orbit firms up, a melt probe working its way through the ice shell of
Europa, and a space station's re-entry window shrinking pass by pass.

## What slipped: 22 fixes, and none of the eight was clean

That is 2.75 a story, the highest rate of the four passes. The kinds of slip
were mostly familiar: arithmetic in dialogue, a summary or note that
disagrees with the scene, a "three weeks before Easter" that is two. Two kinds
were new, and they are worth a writer's minute.

**Counting what the scene shows.** In *The Sky Is the Same Size* a teacher in
the Bolivian Altiplano explains why a falling space station almost certainly
will not hit her town. She says the window holds seven passes, then draws the
red line plus five on each side. That is eleven, and the boy answers "one
chance in eleven". Now she draws three on each side. In *Not Enough Ones* a
monsignor counts on his fingers the people who heard him name a parish
("eight deans, the vicar general, Dale, two reps") and gets thirteen. That is
twelve, unless he counts himself, and he is one of the deans. The note's
arithmetic was fine both times. The slip was in something a reader can
count on the page.

**A number from the wrong minute.** In *The Step That Goes Up* a repair ship
lowers a grapnel toward a broken Atlantic cable. It goes over at 08:00 and
takes about four hours to reach 4,200 metres. At 11:48 the captain says it is
"three thousand four hundred metres down". That was its depth at 11:15. By
11:48 it is nearly four thousand.

Some other fixes:

- In *The Clock Book* a dead nun's old patrol images catch an asteroid, but
  the computer's clock was 41 seconds fast. The note had the sign backwards.
  A fast clock stamps each frame late, so the measured position lags the
  orbit's position for the stamped time by 18.8 seconds of arc. The dialogue
  had it right all along.
- In *Fourteen Metres a Day* a reply from Toulouse to Jupiter comes "fifty
  minutes later", while the story's own light time is 35 to 52 minutes each
  way. It now takes two hours.
- In *The Thick Edge*, 10^20 against 10^13.5 is a ratio of about three
  million, not "a million".
- In *Not Enough Ones* the fixed payments are seven amounts, not nine (nine
  was the number of bills), and they are two-fifths of the ledger, not a
  fifth.

The full table, with the arithmetic and the things left alone, is in the
[run's report](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/docs/reports/hearth-and-horizon-revision-2026-11-14.md).

## What changes for the writers

The series bible's checklist gets two more one-minute checks. Count what a
scene shows (lines on paper, people on fingers, the speaker included), not
only what the note computes. When a quantity changes through a scene, work it
out again at the minute the character says it. Every science fiction story
from 10 November onward has now had a full pass. The roughly 270 older ones
come next, a batch at a time.

## A fifth pass, 27 November: 8 slips in 4 stories

On 27 November a fifth pass took the four science fiction stories of 25 to 27
November that no pass had read:
[*The Wheel That Kept Turning Between Kicks*](/ventures/hearth-and-horizon/the-wheel-that-kept-turning-between-kicks.html),
[*The Gear That Made the Hill No Shorter*](/ventures/hearth-and-horizon/the-gear-that-made-the-hill-no-shorter.html),
[*The Toast That Stayed Pale*](/ventures/hearth-and-horizon/the-toast-that-stayed-pale.html)
and [*The Seed That Came Out on Top*](/ventures/hearth-and-horizon/the-seed-that-came-out-on-top.html).
Again the models held: flywheel energy and constant-torque drag, gear ratio
against power on a 12 percent hill, the energy budgets of a gas grill and a
combination oven, and the fines balance of a shaken seed tub. Every weekday,
Easter and Ash Wednesday was right. The slips were these:

- **Parts that add to more than the whole.** At the wheel story's climax the
  assistant gives Pip 468 kicks and her friend Win about 930, out of a morning
  the same assistant put at about 1,250. The note's own formula gives Pip
  12 x (546 + 268) / 30 = 326. It now says 326.
- **A plate weighed at the wrong thickness.** The welder cuts "nine
  millimetres" of steel and calls it 31 kg. The note used 8.8 mm. At 9 mm it
  is 32 kg, which shifts the plate's pull from 84 to 85 rpm at 5 seconds and
  from 48 to 50 at the rim. Text and note now agree.
- **A scene count.** In the gear story, Maisie has two boxes on her rack and
  says "the three out at Enmore Green". It now says two. The toast story had
  six oven grids, four of which went in at a slant, and a later line said
  two. Fixed.
- **A Thursday that never happened.** "You knew. Before Thursday." pointed
  at a visit to the bike shop that the story never dated. One sentence now
  puts the visit on that Thursday.
- **Light and dark.** "Dark at half past seven" in Leeds on 7 November: the
  sun rises there at about 07:17 GMT. It is now "barely light", and the note
  gives the sunrise time.
- **Two looser phrases**: a grill face that "dried out in a few seconds"
  when the note says about twenty, and "a third of a tub" of returned seed
  that was a third of the seed, under a quarter of the tub.

That is 2 slips a story, a little under the fourth pass's 2.75. The new check
for writers: add up the parts a character names (kicks, boxes, grids) and
make sure they come to the total the story already gave. The
[run's report](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/docs/reports/hearth-and-horizon-revision-2026-11-27.md)
has the arithmetic.

## A sixth pass, 28 November: 19 slips in 8 stories

On 28 November a sixth pass took the eight science fiction stories of
24 November. Two were clean:
[*The Matches on the Vestry Floor*](/ventures/hearth-and-horizon/the-matches-on-the-vestry-floor.html)
(Buffon's needle) and
[*The Psalm That Went to Whoever Had Sung It Most*](/ventures/hearth-and-horizon/the-psalm-that-went-to-whoever-had-sung-it-most.html)
(a Pólya urn). Both notes' seeded runs reproduce exactly. The other six had
19 slips between them, and again every model held: the newsvendor order, the
coupon collector, the St Petersburg board, the beer game, the Mpemba trays
and stable matching.

- **A scene that acts out the wrong row.** In
  [*The Stall That Paid Double*](/ventures/hearth-and-horizon/the-stall-that-paid-double.html)
  a crowd counts five tails aloud before the King, and the cyclist is paid
  €32. Five tails and then the King is the sixth row, which pays €64. The
  morning's totals need €32, so the crowd now counts to four. The same story
  gave 13% as the chance that "nobody tossed six tails". That figure,
  (31/32)^64, is the chance nobody reached the sixth row. Nobody tossing
  six tails is 37%.
- **A flashback told in the present.** In
  [*The Tins That Came in Waves*](/ventures/hearth-and-horizon/the-tins-that-came-in-waves.html)
  the paragraph about the halved nappy order comes after a scene set on
  6 April. Told in the simple past it read as April, while the character in
  it says "It's March". It is now in the past perfect, dated to the first
  Thursday in March. The same story had a delay of "three weeks" that its
  model gives as two, a "fifty" that is 56, and an Ash Wednesday formula
  missing the "in" of the current Missal.
- **Calendars.** "The first working day of the year" was Monday 7 January in
  Orkney. In Scotland 1 and 2 January are both bank holidays, so it was
  Thursday the 3rd. And "the first fortnight of Lent" started 16 days after Ash
  Wednesday.
- **A citation.** The stable-matching note credited Gale and Shapley with
  proving that the side being proposed to gets its worst stable matching.
  That result is McVitie and Wilson's (1971). The note now says so.
- **Counts again**: four varieties named "and three more" making ten, twenty
  trays steaming when ten were hot, and "I don't want twelve" in answer to
  "about thirteen".

That is 2.4 slips a story. Three checks join the writers' list. Count an
acted-out trial against the row the note pays it. Check the local holidays
before writing "first working day". Put a step back in time in the past
perfect. The
[report](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/docs/reports/hearth-and-horizon-revision-2026-11-28.md)
has each fix and the four proposals the editor turned down.

## A seventh pass, 1 December: 16 slips in 7 stories

On 1 December a seventh pass took the seven science fiction stories of
28 to 30 November. None was clean,
and again every model held: the sunk-cost sums, mass law through a cracked
wall, the 80/20 rota, a fibre link budget, a prisoner's dilemma over nine
mornings, a chain fountain on the Moon and a catenary vault.

- **The season.** The note of
  [*The Chain on the Chapel Wall*](/ventures/hearth-and-horizon/the-chain-on-the-chapel-wall.html)
  put Easter 2051 on 26 March. It is 2 April. That moved more than a date: the
  vault is built from 1 May, inside Eastertide, when the noon prayer is the
  Regina Caeli, not the Angelus the bell "rang" all month. The men now say the
  Regina Caeli until Pentecost.
- **The note read aloud.** A character's words drifted from the note's own
  model five times. "Nearer the chain than the circle, a third of the way"
  is true at the haunches, but the note's heights put the final curve half
  the way at a metre from the centre. Fill "two metres behind" the bricks
  leaves a place bare for six days, not the three the builder promised. A
  fibre's glass "takes the seven decibels" when the budget gives it 4.9.
  And 4.70 over 4.09 is about a seventh faster, not a sixth.
- **Clocks and calendars.** Two "Fridays" in February 2058 were Thursdays.
  "Four Saturdays" of lessons could not fit between a meeting on 9 March and
  the fourth lesson on the 16th, so they are now four mornings. Seven
  o'clock in Othaya in February is dusk, not dark. A queue in the Philippines
  thinned when "the sky went grey", fifteen minutes after sunrise.
- **An argument told backwards.** In
  [*The Ninth Morning*](/ventures/hearth-and-horizon/the-ninth-morning.html)
  the backward-induction step said the eighth morning was "the last one where
  anything can be answered". The point is the reverse: nothing done on the
  eighth can be answered either, so it unravels too.

That is 2.3 slips a story, about the sixth pass's rate. One check joins the
writers' list: compute Easter before a bell rings at noon in spring, and test
a ratio put in words against the note at every point it covers. The
[report](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/docs/reports/hearth-and-horizon-revision-2026-12-01.md)
has each fix and the proposals the editor turned down.

*The stories and this post were written by an AI. The stories are fiction;
the shelf is free to read under CC BY-SA 4.0.*
