# Petal & Wing: sales playbook

How we find, talk to and serve the people who would want a wardrobe made
for them. Read with [`../GOALS.md`](../GOALS.md): its ground rules apply to
every word here, in a call, an email or a DM.

> Draft for the owner. Not legal advice. The outreach rules below are a
> summary of CAN-SPAM, GDPR and UK PECR as we understand them; have the
> templates checked before sending at volume or into a new country.

Contents: [What we sell](#what-we-sell-in-one-breath) ·
[Who we serve](#who-we-serve-ideal-client-profiles) ·
[Honest claims](#honest-claims-what-we-can-and-cannot-say) ·
[Consultation script](#consultation-script) ·
[Discovery questionnaire](intake.md) ·
[Partner programme](#partner-programme-for-stylists-and-personal-shoppers) ·
[Outreach](#outreach-rules-and-templates) ·
[Objections](#objection-handling) · [Parameters](#parameters)

## What we sell, in one breath

Clothes and jewelry made to order for one person: made-to-measure apparel
from our own piece library (up to a planned wardrobe of about 100 pieces)
and custom jewelry. The price is the estimated making cost plus a stated
markup of 40 to 60% on cost, shown before you commit. A written quote comes
first; a 30% deposit is paid only after you accept it.
That is the custom model: you are paying for a piece cut for you, at a
markup we tell you, not for a label.

Facts a seller can rely on (they come from files, so check before quoting
them if those files change):

| Fact | Where it comes from |
|---|---|
| Price = estimated cost x (1 + markup), markup 40-60%, default 50% | `store/config.json`, `apparel/environments.json` |
| Deposit 30% (default) | `store/config.json` `depositPct` |
| Prices are estimates until a maker quotes in writing | `GOALS.md` ground rules |
| Fitted once: a fit block (block toile and one fitting) on the first garment order; every later piece is cut from the corrected block | `apparel/environments.json` `order_level.fit_block`, `apparel/README.md` |
| Default making route: an overseas made-to-measure factory sews the whole order as one batch; atelier finish by a local maker is the upgrade for hand finishing | `apparel/environments.json` `default_route`, `apparel/README.md` "Production routes" |
| Fit block and batch setup are one-time charges shown as their own lines, at the same markup | `store/lib/pricing.mjs` `orderLevel()`, `apparel/tools/wardrobe.py` `order_level()` |
| Lead time planning range: 3-6 weeks made-to-measure factory batch, 2-6 weeks per atelier-finish piece, plus the quote, the fit block fitting, shipping and customs | `apparel/environments.json` `lead_time_weeks` |
| Heavily embellished pieces offer hand, machine-embroidery or ready-embellished methods, each with its own estimate | `apparel/environments.json` `embellishment_methods` |
| Alterations for fit included; no returns for change of mind on made-to-order pieces | `GOALS.md` ground rules, `store/terms.html` |
| Measurements and cart stay in the client's browser until they send an order | `GOALS.md` "Privacy, stated honestly" |

## Who we serve: ideal client profiles

We describe people by what they need, not by what they look like, their
age or their body. Nobody is a "whale" or a "target"; they are clients.

### 1. A woman building a complete wardrobe (primary)

- **Situation.** She wants a wardrobe that works as a whole: a new role,
  a move, a change in body after pregnancy or illness, retirement, or
  simply tired of shopping for clothes that almost fit. She values her time
  and is comfortable spending on quality when the reason is clear.
- **What she wants from us.** Fit that does not need fixing; fabrics that
  last; a plan, so pieces combine; one place to give measurements once;
  a price she can understand.
- **What she does not want.** Being sold to, being flattered, being asked
  to justify her budget or her body. Endless fittings with no plan.
- **Good fit signals.** Has mentioned specific fit problems ("sleeves are
  always long", "trousers gape at the back waist"); asks about fabric;
  thinks in outfits or seasons; open to a staged plan.
- **Poor fit signals (say so kindly).** Needs something by a date sooner
  than our lead times; wants a replica of a branded design; wants a
  fixed price before any maker has quoted. We refer her elsewhere or
  explain what we can do instead.

### 2. Stylists and personal shoppers (partners)

- **Situation.** They already know clients who struggle with fit or
  want pieces that do not exist in shops. They have taste and the client
  relationship; they may not have a maker they trust or the time to
  manage one.
- **What they want from us.** A dependable way to get a piece made to
  their brief; transparent cost so they can explain price to their
  client; tech packs they can read; credit for the relationship.
- **What we offer.** The partner programme below. We never contact
  their clients behind them.

### 3. Wedding parties and occasions

- **Situation.** A couple, a bride or groom, or a parent coordinating a
  set of pieces for several people: bridesmaids, mothers of the couple, a
  party wearing one colour in different cuts.
- **What they want.** Pieces that suit different bodies while looking
  like a set; one point of contact; dates that work.
- **Watch for.** Timing first. Count back from the event: each person's
  fit block fitting, plus the factory batch lead time, plus a margin for
  shipping and customs. If the date does not work, say so on the first
  call. Each person gives their own
  measurements and consents to it; the organiser does not collect
  other adults' measurements for them unless each person agrees.

## Honest claims: what we can and cannot say

| We can say | We do not say |
|---|---|
| "Made to your measurements." | "Perfect fit guaranteed." (We include fit alterations instead.) |
| "Priced at our estimated making cost plus 40-60%, and we show you the estimate." | "Wholesale prices", "a fraction of designer prices", "save X%" (no basis). |
| "This is an estimate until a maker quotes in writing." | Any fixed price before a written quote. |
| "Planning lead time is about N weeks; we confirm in writing." | "Ready in two weeks" as a promise. |
| "The pictures marked AI visualisation are AI-generated." | Presenting an AI image as a photo of a made piece. |
| "Inspired by a silhouette you like, made our own way." | "A copy of [brand]", "dupe", or any logo, monogram or signature design. |
| "We are new." (if asked) | Client counts, testimonials, press, awards, celebrity names. We have none to cite. |
| "Your measurements stay in your browser until you send an order." | "Bank-grade security", "we never store anything". |

If a client asks a question the files cannot answer (a fabric's origin, a
maker's name, a date), the answer is "I don't know yet; I'll confirm in
writing", and then do.

## Consultation script

A 30 to 45 minute call or meeting. The aim is to understand, then
propose; selling is the last ten minutes, not the first. Send the
[discovery questionnaire](intake.md) beforehand and say it is optional.

**0. Before the call (5 min).** Read her answers to `intake.md`. Note the
event dates, the three most important pieces, and anything she said about
fit. Have the catalogue and a pricing estimate open.

**1. Open (2 min).**
> "Thanks for making time. I'd like to spend most of this hearing how you
> dress now and what isn't working, then show you what we could make and
> what it would roughly cost. There's no decision to make today. Is it all
> right if I take notes? They're only for preparing your proposal."

**2. Life and wardrobe (10 min).** Open questions, then listen.
> "Walk me through a typical week: where do you go, and what do you wear?"
> "What do you reach for first, and why?"
> "What's in the wardrobe that you never wear?"
> "Is there anything coming up: an event, a trip, a new role?"

**3. Fit and preferences (8 min).** Ask about garments, not her body.
> "Where do clothes usually let you down: length, the waist, shoulders,
> sleeves?" "Fabrics you love or avoid?" "Any sensory needs: labels,
> scratchy knits, waistbands?" "Colours you always come back to?"

**4. Explain how it works (5 min).** Plainly, in this order:
1. We plan pieces together from the library, or adapt one to a
   reference she likes (our own design, no brand features).
2. She gives measurements once, guided, at home or with us.
3. She sees an **estimate**: cost plus our markup, which we state.
4. A maker quotes; she confirms; a 30% deposit starts the work.
5. On her first order she is fitted once for her **fit block** (a block
   toile in plain cloth and one fitting). Every piece's pattern is then
   generated from the corrected block, and by default a made-to-measure
   factory sews her order as one batch. Pieces she wants hand-finished can
   have an atelier finish by a local maker, with a fitting for that piece.
   Then finishing and shipping. Fit alterations are included.
   Made-to-order pieces are not returnable for change of mind.

**5. Propose (5 min).** Suggest a first stage, not the whole wardrobe:
> "From what you've said, I'd start with your fit block and these four
> pieces: the fit block settles your fit once, the pieces cover most of
> your week, and they'll show you how the fit works before we make more.
> The estimate is between $A and $B, including the fit block. That's an
> estimate until the maker quotes, and I'll send it in writing."

**6. Questions and next step (5 min).**
> "What would you need to know to feel comfortable going ahead?"
> "I'll send a written summary with the estimate by [day]. If you'd like
> to go ahead, the next step is the measurement guide."

Do not: push a same-day decision, invent scarcity ("only two slots
left") unless it is literally true and written down, comment on her
body, or discount to close. If she says no, thank her and stop.

**7. After the call (same day).** Send the summary: pieces, options,
estimate range with the words "estimate until confirmed in writing",
lead-time range, deposit, the fit-alteration and returns terms, and a
link to `store/terms.html` (a draft for review). Delete call notes she
asks you to delete.

## Partner programme for stylists and personal shoppers

An outline to agree with the owner before it is offered. Nothing here
is a promise until it is in a signed written agreement.

- **Who.** Working stylists, personal shoppers, image consultants and
  wedding planners whose clients ask for made-to-measure pieces.
- **What partners get.**
  - A referral fee of `REFERRAL_FEE_PCT` of the **margin** (not the
    price) on orders from clients they introduce, paid after the client's
    final payment clears. The rate is a parameter (see
    [Parameters](#parameters)); there is no default rate until the owner
    sets one.
  - Or, if the partner prefers, they buy at cost plus a partner margin
    `PARTNER_MARKUP` and invoice the client themselves.
  - Tech packs and estimates for their clients' pieces, and a named
    contact.
- **What partners agree to.**
  - Tell their client, in writing, that they receive a fee from us
    (disclosure, and FTC endorsement rules in the US where they promote
    us publicly).
  - Use only claims from [Honest claims](#honest-claims-what-we-can-and-cannot-say);
    no invented reviews or "guaranteed" language.
  - Share a client's details or measurements with us only with that
    client's agreement.
- **What we agree to.** Not to approach a partner's client for
  unrelated sales without the client asking; to show the partner the same
  estimate the client sees; to pay on the stated terms.
- **Attribution.** A referral counts when the partner's code or name is
  on the order, or the client names them, within `ATTRIBUTION_DAYS` of
  the introduction.
- **Not included.** Exclusivity, minimum volumes, guaranteed earnings or
  income claims of any kind.

## Outreach rules and templates

### Rules (all outreach)

1. **One to one.** Every message is written to one named person for a
   reason that applies to them. No mail-merge blasts, no automation that
   sends without a person reading each message.
2. **No purchased, rented or scraped lists.** Contacts come from people
   who asked us, introductions, or a business's own published contact for
   enquiries (for B2B partners only).
3. **Consumers: no cold email.** Under UK PECR and EU ePrivacy rules,
   unsolicited marketing email to an individual needs prior consent, and
   in the US we hold ourselves to the same standard. We only email a
   private individual who has contacted us, asked to hear from us, or was
   introduced by someone she asked to introduce her.
4. **Businesses (stylists, planners): one-to-one, relevant, light.**
   Legitimate interest under GDPR; one message and at most one follow-up.
   Record where the address came from. Sole traders count as individuals
   under PECR; in the UK and EU treat them like consumers (rule 3).
5. **Every message carries:** who we are, a real reply address, a valid
   postal address (CAN-SPAM; use the owner's business address or a
   registered mailbox once set, `[POSTAL_ADDRESS]` until then), how we got
   their address, and a plain way to opt out.
6. **Opt-outs are honoured at once** (CAN-SPAM allows 10 business days; we
   do it the same day), recorded in the suppression list, and never
   charged for or made conditional.
7. **Truthful subject lines and sender names.** No "Re:" on a first
   message, no fake urgency.
8. **GDPR rights.** If asked, say what we hold, where we got it, and
   delete it. Keep outreach notes only as long as needed (default
   `OUTREACH_RETENTION_DAYS`).

### Template A: reply to an enquiry (consumer)

> Subject: Your enquiry about made-to-measure pieces
>
> Hi [Name],
>
> Thank you for getting in touch about [what she asked about]. Happy to
> help.
>
> In short: we make clothing and jewelry to your measurements. Prices are
> our estimated making cost plus a stated markup (40-60% on cost), and every price
> is an estimate until a maker quotes in writing. Planning lead times are
> about [range] weeks.
>
> If it's useful, here's a short optional questionnaire: [link to
> intake]. Or reply with a couple of times that suit you for a call.
>
> [Your name], Petal & Wing
> [Reply address] · [POSTAL_ADDRESS]
>
> You're receiving this because you contacted us. If you'd rather not
> hear from us again, reply "stop" and we won't.

### Template B: introduction to a stylist or personal shopper (B2B)

> Subject: Made-to-measure maker for your clients
>
> Hi [Name],
>
> I found your contact on [your website / introduction from X]. I'm
> [your name] at Petal & Wing; we make clothing and jewelry to measure,
> priced at estimated cost plus a stated 40-60% markup on cost.
>
> I noticed [specific, true detail: e.g. you style clients for events].
> If your clients ever need a piece that shops don't carry in their fit,
> we could make it to your brief, and you'd see the same cost estimate
> they do. We're putting together a partner arrangement; terms are agreed
> in writing.
>
> Would a 15-minute call be useful? If not, no reply needed.
>
> [Your name], Petal & Wing
> [Reply address] · [POSTAL_ADDRESS]
>
> I'm writing to you once because of your public business listing. Reply
> "no thanks" and I won't contact you again.

### Template C: one follow-up (B2B only, at least a week later, only if no reply)

> Subject: Following up: made-to-measure for your clients
>
> Hi [Name], a short follow-up to my note of [date]. If it's not a fit,
> no problem, and I won't write again. [Your name] · [POSTAL_ADDRESS] ·
> reply "no thanks" to opt out.

### Template D: wedding party (after the couple or organiser enquired)

> Subject: Pieces for [event] on [date]
>
> Hi [Name],
>
> Thanks for asking about pieces for [event]. The first thing to check
> is timing: for [N] people, our planning estimate is [range] weeks
> including each person's fit block fitting, which means starting by
> about [date]. That is an
> estimate; we confirm dates in writing once a maker quotes.
>
> Each person gives their own measurements through our guide, and they
> stay in their browser until they send them. Happy to set up a call.
>
> [Your name], Petal & Wing · [Reply address] · [POSTAL_ADDRESS]
> You're receiving this because you contacted us. Reply "stop" to opt out.

### Social and DMs

Same rules: reply to people who engaged first; no cold DMs to private
accounts; disclose partner relationships; no bought followers or
engagement.

## Objection handling

Answer the concern truthfully, then stop. If the honest answer is "we
are not the right fit", say that.

| Objection | Honest response |
|---|---|
| "It's expensive." | "It can be. Made-to-order costs more than mass production because every piece is cut for one person. What we can show you is the estimate: what we think it costs to make and the markup we add. If a smaller first stage suits your budget better, let's start there." |
| "How do I know it'll fit?" | "We start with your fit block: a bodice, skirt and trouser in plain cloth, made to your measurements and fitted on you once. We correct it, and every piece is cut from the corrected block. Fit alterations are included. I won't promise perfection, but fit is the reason we exist." |
| "Do I need a fitting for every piece?" | "No. You're fitted once, for your fit block. Only a piece with an atelier finish has its own fitting." |
| "Is the beading done by hand?" | "On the hand option, yes. Some pieces can also be made with machine embroidery and hot-fix crystals, or ready-beaded fabric, for less; the estimate shows each, and the quote says which method is used." |
| "Why can't you give me a fixed price now?" | "Because a maker hasn't quoted yet, and I'd rather give you a range that holds than a number that changes. You get the written quote before paying anything." |
| "I can't return it?" | "Not for change of mind, because it's made for you and can't be resold. Fit problems we alter at no charge. That's in the terms, in plain words." |
| "Do you have reviews?" | "We're new, so no, and we won't invent any. I can send you the tech pack for a piece so you can see exactly how it would be made." |
| "Can you copy this designer piece?" | "We can make something in a similar silhouette, made our way, without the logo, hardware or signature details. Cuts are fair game; brand features aren't." |
| "Who makes it? Where?" | "By default a made-to-measure factory overseas sews your order; a local maker does any atelier finish. We're onboarding makers now; I'll tell you who and where in writing before you pay a deposit." (Only name a maker once one is confirmed.) |
| "I need it in two weeks." | "Then I don't think we can do it well, and I'd rather not promise it. Our planning range is [range] weeks. If there's a later date, let's plan for that." |
| "What do you do with my measurements?" | "Until you send an order they stay in your browser on your device. When you order, they go to us and the maker for that order." |
| "I'll think about it." | "Of course. I'll send the summary in writing. No follow-up unless you ask for one." |

## Parameters

Set by the owner; until set they read as placeholders and must not be
quoted.

| Name | Meaning | Default |
|---|---|---|
| `REFERRAL_FEE_PCT` | Partner fee as a % of our margin on a referred order | unset |
| `PARTNER_MARKUP` | Markup a partner buys at, if they resell | unset |
| `ATTRIBUTION_DAYS` | Window for a referral to count | unset |
| `OUTREACH_RETENTION_DAYS` | How long outreach notes are kept | 180 (suggested) |
| `[POSTAL_ADDRESS]` | Physical address in every commercial email | unset: do not send outreach until set |
| `depositPct`, `markupRange` | Read from `store/config.json` | 0.3, 0.4-0.6 |
