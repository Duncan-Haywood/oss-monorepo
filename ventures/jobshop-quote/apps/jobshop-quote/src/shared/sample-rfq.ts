// The sample RFQ: what a new shop can open on an empty RFQ list to see the whole path (RFQ in, parts
// read, quote priced from the rate card, PDF out) before its first real customer email. Everything in
// it is invented: the customer, the contact, the parts. The address is on example.com, which RFC 2606
// reserves, so an email "sent" to it reaches no one. It is written in the labelled form the rule reader
// reads (shared/rule-reader.ts), so it works on a deployment with no AI key, and it is read by those
// rules even where AI is on: a sample never costs a model call or the plan's RFQ allowance.

import { addDays } from "./time-zone";

export const SAMPLE_SUBJECT = "Sample RFQ - brackets and spacers (not a real customer)";

/** Days from the shop's today to the sample's "Need by" date. */
export const SAMPLE_LEAD_DAYS = 21;

/** The sample RFQ email, its due date three weeks after the shop's today (YYYY-MM-DD). */
export function sampleRfqText(today: string): string {
  return `From: Sam Rivera <sam.rivera@example.com>
Company: Sample Fluid Power Co.
Subject: ${SAMPLE_SUBJECT}

This is a sample RFQ made by Job Shop Quote. The customer and the parts are invented.

Hi, please quote the two parts below. Drawings to follow.

Part number: SMP-1001 Rev A
Description: Valve mounting bracket
Material: 6061-T6 aluminum plate
Qty: 10, 50, 100
Finish: Clear anodize Type II
Tolerances: +/- .005 unless noted
Need by ${addDays(today, SAMPLE_LEAD_DAYS)}

Part number: SMP-2002
Description: Spacer, 0.75 OD x 0.50 long
Material: 303 stainless bar
Qty: 250
Finish: Passivate

Thanks,
Sam`;
}
