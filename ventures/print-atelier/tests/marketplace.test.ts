import assert from "node:assert/strict";
import test from "node:test";

import {
  allocateWeeklyChannelBudget,
  buildListingConsentGate,
  buildListingReleaseDecisions,
  buildPayoutExceptionQueue,
  calculateCatalogSummary,
  calculateChannelScenario,
  calculateCreativeReadiness,
  calculateLaunchReadiness,
  calculatePrintEconomics,
  calculateRoomPreviewExperiment,
  compareArtistPayoutModels,
  catalogArtworks,
  generateAdCreativeConcepts,
} from "../src/lib/marketplace";

test("calculatePrintEconomics splits net profit 30/70 after fulfillment, payment, and AI costs", () => {
  const economics = calculatePrintEconomics({
    retailPrice: 100,
    fulfillmentCost: 30,
    paymentFeeRate: 0.03,
    aiComputeCost: 1,
  });

  // 3% + Stripe's $0.30 fixed fee: 3.30; 100 - 3.30 - 30 - 1 = 65.70.
  assert.equal(economics.paymentFee, 3.3);
  assert.equal(economics.netProfit, 65.7);
  assert.equal(economics.artistShare, 19.71);
  assert.equal(economics.platformShare, 45.99);
  assert.equal(economics.marginPercent, 65.7);
});

test("calculateCatalogSummary aggregates sellable catalog health from shared artworks", () => {
  const summary = calculateCatalogSummary(catalogArtworks);

  assert.equal(summary.totalArtworks, catalogArtworks.length);
  assert.equal(summary.liveArtworks, 5);
  assert.equal(summary.proofQueue, 1);
  assert.equal(summary.averageReadinessScore, 83);
  assert.equal(summary.projectedMonthlyArtistPayout, 1559.43);
});

test("calculateLaunchReadiness rewards complete metadata, mockups, and print economics", () => {
  const readyArtwork = catalogArtworks.find((artwork) => artwork.slug === "midnight-coast");
  const blockedArtwork = catalogArtworks.find((artwork) => artwork.slug === "abstract-no-4");

  assert.ok(readyArtwork);
  assert.ok(blockedArtwork);
  assert.deepEqual(calculateLaunchReadiness(readyArtwork), {
    score: 100,
    label: "Launch-ready",
    blockers: [],
  });
  assert.deepEqual(calculateLaunchReadiness(blockedArtwork), {
    score: 40,
    label: "Needs work",
    blockers: ["Approve proof", "Add room mockups", "Improve margin"],
  });
});

test("calculateChannelScenario models CAC payback from lifetime platform gross", () => {
  const scenario = calculateChannelScenario({
    retailPrice: 85,
    fulfillmentCost: 28,
    monthlyOrders: 500,
    customerAcquisitionCost: 34,
    purchasesPerCustomer: 1.8,
  });

  // Card fee 85 x 2.9% + 0.30 = 2.77; net 85 - 2.77 - 28 - 0.35 = 53.88.
  assert.equal(scenario.platformGrossPerOrder, 37.72);
  assert.equal(scenario.artistPayoutPerOrder, 16.16);
  assert.equal(scenario.lifetimePlatformGross, 67.9);
  assert.equal(scenario.profitAfterCAC, 33.9);
  assert.equal(scenario.paybackOrders, 1);
  assert.equal(scenario.ltvToCacRatio, 2);
  assert.equal(scenario.monthlyMarketingSpend, 9444.44);
  assert.equal(scenario.monthlyContributionAfterCAC, 9415.56);
  assert.equal(scenario.monthlyArtistPayout, 8080);
});

test("calculateChannelScenario flags channels that need repeat purchases to break even", () => {
  const scenario = calculateChannelScenario({
    retailPrice: 65,
    fulfillmentCost: 18,
    monthlyOrders: 300,
    customerAcquisitionCost: 90,
    purchasesPerCustomer: 1.2,
  });

  assert.equal(scenario.platformGrossPerOrder, 31.12);
  assert.equal(scenario.lifetimePlatformGross, 37.34);
  assert.equal(scenario.profitAfterCAC, -52.66);
  assert.equal(scenario.paybackOrders, 3);
  assert.equal(scenario.ltvToCacRatio, 0.41);
  assert.equal(scenario.monthlyContributionAfterCAC, -13164);
});

test("calculateCreativeReadiness rewards proofed listings with SEO copy and room mockups", () => {
  const artwork = catalogArtworks.find((item) => item.slug === "midnight-coast");

  assert.ok(artwork);
  assert.deepEqual(calculateCreativeReadiness(artwork, { baselineCAC: 68 }), {
    score: 100,
    label: "Scale paid concepts",
    similarityRisk: "Low",
    predictedCacReductionPercent: 28,
    predictedCAC: 48.96,
    blockers: [],
  });
});

test("calculateCreativeReadiness blocks spend when proof, mockups, or margin are weak", () => {
  const artwork = catalogArtworks.find((item) => item.slug === "abstract-no-4");

  assert.ok(artwork);
  const readiness = calculateCreativeReadiness(artwork, { baselineCAC: 68 });

  assert.equal(readiness.score, 33);
  assert.equal(readiness.label, "Fix before spend");
  assert.equal(readiness.similarityRisk, "High");
  assert.deepEqual(readiness.blockers, [
    "Approve artist proof",
    "Generate room mockups",
    "Raise price or reduce POD cost",
  ]);
});

test("generateAdCreativeConcepts creates distinct demand concepts from catalog tags and payout math", () => {
  const artwork = catalogArtworks.find((item) => item.slug === "urban-geometry");

  assert.ok(artwork);
  const concepts = generateAdCreativeConcepts(artwork, "paid-social");

  assert.equal(concepts.length, 3);
  assert.deepEqual(
    concepts.map((concept) => concept.format),
    ["Room mockup carousel", "Artist payout proof", "Search-intent static"],
  );
  assert.match(concepts[1].message, /\$21\.05 artist payout/);
  assert.match(concepts[2].message, /urban geometry monochrome wall art/);
});

test("calculateRoomPreviewExperiment converts preview lift into lower effective CAC", () => {
  const artwork = catalogArtworks.find((item) => item.slug === "midnight-coast");

  assert.ok(artwork);
  const experiment = calculateRoomPreviewExperiment(artwork, {
    monthlyVisitors: 10000,
    baselineConversionRate: 2,
    baselineCAC: 68,
    previewEngagementRate: 30,
    conversionLiftPercent: 50,
    purchasesPerCustomer: 1.6,
  });

  assert.equal(experiment.baselineOrders, 200);
  assert.equal(experiment.projectedOrders, 230);
  assert.equal(experiment.incrementalOrders, 30);
  assert.equal(experiment.blendedConversionRate, 2.3);
  assert.equal(experiment.adjustedCAC, 59.13);
  assert.equal(experiment.channelScenario.profitAfterCAC, 1.22);
  assert.equal(experiment.monthlyIncrementalArtistPayout, 484.8);
});

test("calculateRoomPreviewExperiment blocks uplift when mockups are missing", () => {
  const artwork = catalogArtworks.find((item) => item.slug === "abstract-no-4");

  assert.ok(artwork);
  const experiment = calculateRoomPreviewExperiment(artwork, {
    monthlyVisitors: 10000,
    baselineConversionRate: 2,
    baselineCAC: 68,
    previewEngagementRate: 40,
    conversionLiftPercent: 80,
    purchasesPerCustomer: 1.6,
  });

  assert.equal(experiment.projectedOrders, 200);
  assert.equal(experiment.incrementalOrders, 0);
  assert.equal(experiment.adjustedCAC, 68);
  assert.deepEqual(experiment.blockers, ["Generate room mockups", "Approve artist proof"]);
});

test("allocateWeeklyChannelBudget caps spend and blocks channels below contribution guardrails", () => {
  const plan = allocateWeeklyChannelBudget({
    retailPrice: 85,
    fulfillmentCost: 28,
    totalWeeklyBudget: 4000,
    minLtvToCacRatio: 1.5,
    channels: [
      {
        id: "artist-loop",
        label: "Artist community loop",
        weeklyBudgetCap: 1200,
        baselineCAC: 12,
        purchasesPerCustomer: 1.4,
        previewLiftPercent: 0,
      },
      {
        id: "paid-social",
        label: "Paid social prospecting",
        weeklyBudgetCap: 2000,
        baselineCAC: 90,
        purchasesPerCustomer: 1.3,
        previewLiftPercent: 0,
      },
      {
        id: "designer-trade",
        label: "Designer trade referrals",
        weeklyBudgetCap: 1800,
        baselineCAC: 35,
        purchasesPerCustomer: 2.4,
        previewLiftPercent: 15,
      },
    ],
  });

  const artistLoop = plan.allocations.find((channel) => channel.id === "artist-loop");
  const paidSocial = plan.allocations.find((channel) => channel.id === "paid-social");
  const designerTrade = plan.allocations.find((channel) => channel.id === "designer-trade");

  assert.equal(plan.allocatedBudget, 3000);
  assert.equal(plan.unallocatedBudget, 1000);
  assert.equal(artistLoop?.recommendedWeeklyBudget, 1200);
  assert.equal(designerTrade?.recommendedWeeklyBudget, 1800);
  assert.equal(paidSocial?.recommendedWeeklyBudget, 0);
  assert.equal(paidSocial?.eligible, false);
  assert.deepEqual(paidSocial?.blockers, ["LTV:CAC below 1.5x", "Negative contribution after CAC"]);
});

test("allocateWeeklyChannelBudget lets room-preview lift rescue an otherwise marginal paid channel", () => {
  const plan = allocateWeeklyChannelBudget({
    retailPrice: 85,
    fulfillmentCost: 28,
    totalWeeklyBudget: 2000,
    minLtvToCacRatio: 1.5,
    channels: [
      {
        id: "paid-social-preview",
        label: "Paid social with room preview",
        weeklyBudgetCap: 2000,
        baselineCAC: 68,
        purchasesPerCustomer: 1.6,
        previewLiftPercent: 50,
      },
      {
        id: "search-flat-listing",
        label: "Search flat listing",
        weeklyBudgetCap: 2000,
        baselineCAC: 42,
        purchasesPerCustomer: 1.5,
        previewLiftPercent: 0,
      },
    ],
  });

  const previewChannel = plan.allocations.find((channel) => channel.id === "paid-social-preview");
  const flatListingChannel = plan.allocations.find((channel) => channel.id === "search-flat-listing");

  assert.equal(plan.recommendedChannelId, "paid-social-preview");
  assert.equal(previewChannel?.adjustedCAC, 34);
  assert.equal(previewChannel?.recommendedWeeklyBudget, 2000);
  assert.equal(flatListingChannel?.recommendedWeeklyBudget, 0);
  assert.equal(flatListingChannel?.eligible, false);
});

test("compareArtistPayoutModels shows Print Atelier payout advantage against POD marketplace royalties", () => {
  const comparison = compareArtistPayoutModels({
    retailPrice: 100,
    fulfillmentCost: 30,
    monthlyOrders: 25,
    paymentFeeRate: 0.03,
    aiComputeCost: 1,
  });

  const society6 = comparison.models.find((model) => model.id === "society6-wall-art");
  const redbubbleStandard = comparison.models.find((model) => model.id === "redbubble-standard");

  assert.equal(comparison.printAtelier.artistPayoutPerOrder, 19.71);
  assert.equal(comparison.printAtelier.monthlyArtistPayout, 492.75);
  assert.equal(society6?.artistPayoutPerOrder, 10);
  assert.equal(redbubbleStandard?.artistPayoutPerOrder, 10);
  assert.equal(comparison.bestPodAlternative?.id, "redbubble-premium");
  assert.equal(comparison.podAdvantagePerOrder, 3.71);
  assert.equal(comparison.recommendation, "Lead with transparent payout proof");
});

test("compareArtistPayoutModels flags weak Print Atelier economics before artist outreach", () => {
  const comparison = compareArtistPayoutModels({
    retailPrice: 55,
    fulfillmentCost: 40,
    monthlyOrders: 12,
    aiComputeCost: 1.35,
  });

  assert.equal(comparison.printAtelier.artistPayoutPerOrder, 3.52);
  assert.equal(comparison.bestPodAlternative?.id, "redbubble-premium");
  assert.equal(comparison.podAdvantagePerOrder, -5.28);
  assert.deepEqual(comparison.blockers, ["Raise price or reduce POD cost before promising payout advantage"]);
  assert.equal(comparison.recommendation, "Fix economics before outreach");
});

test("buildPayoutExceptionQueue prioritizes listings where POD cost breaks the payout promise", () => {
  const queue = buildPayoutExceptionQueue(catalogArtworks, {
    monthlyOrders: 12,
    minimumArtistPayoutPerOrder: 8,
    targetPodAdvantagePerOrder: 0,
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].artwork.slug, "abstract-no-4");
  assert.equal(queue[0].severity, "critical");
  assert.equal(queue[0].currentArtistPayoutPerOrder, 3.82);
  assert.equal(queue[0].podAdvantagePerOrder, -4.98);
  assert.equal(queue[0].suggestedRetailPrice, 93);
  assert.deepEqual(queue[0].blockers, [
    "Trails Redbubble Premium by $4.98/order",
    "Artist payout below $8.00/order floor",
    "Proof is not approved",
    "Room mockups missing",
  ]);
  assert.equal("trustMessage" in queue[0], false);
  assert.match(queue[0].holdMessage, /Do not use the 30% payout promise/);
  assert.match(queue[0].nextAction, /Raise retail price to \$93/);
});

test("buildPayoutExceptionQueue creates review items when payout advantage is positive but thin", () => {
  const queue = buildPayoutExceptionQueue(catalogArtworks, {
    monthlyOrders: 20,
    targetPodAdvantagePerOrder: 4,
  });
  const springBloom = queue.find((item) => item.artwork.slug === "spring-bloom");

  assert.ok(springBloom);
  assert.equal(springBloom.severity, "review");
  assert.equal(springBloom.podAdvantagePerOrder, 2.94);
  assert.equal(springBloom.suggestedRetailPrice, 74);
  assert.match(
    springBloom.holdMessage,
    /Hold Spring Bloom until payout advantage reaches \$4\.00\/order target/,
  );
});

test("buildListingReleaseDecisions marks safe listings as ready with artist-facing payout proof", () => {
  const releaseQueue = buildListingReleaseDecisions(catalogArtworks, {
    monthlyOrders: 12,
    minimumArtistPayoutPerOrder: 8,
    targetPodAdvantagePerOrder: 0,
  });
  const midnightCoast = releaseQueue.decisions.find((decision) => decision.artwork.slug === "midnight-coast");

  assert.equal(releaseQueue.releaseReadyCount, 5);
  assert.equal(releaseQueue.holdCount, 1);
  assert.equal(releaseQueue.overrideReviewCount, 0);
  assert.ok(midnightCoast);
  assert.equal(midnightCoast.releaseStatus, "release-ready");
  assert.equal(midnightCoast.owner, "Growth");
  assert.equal(midnightCoast.canUsePayoutPromise, true);
  assert.match(midnightCoast.artistFacingCopy, /\$16\.16\/print/);
  assert.match(midnightCoast.artistFacingCopy, /beats Redbubble Premium by \$2\.56\/print/);
});

test("buildListingReleaseDecisions keeps unsafe listings on hold without leaking payout-promise copy", () => {
  const releaseQueue = buildListingReleaseDecisions(catalogArtworks, {
    monthlyOrders: 12,
    minimumArtistPayoutPerOrder: 8,
    targetPodAdvantagePerOrder: 0,
  });
  const abstractNo4 = releaseQueue.decisions.find((decision) => decision.artwork.slug === "abstract-no-4");

  assert.ok(abstractNo4);
  assert.equal(abstractNo4.releaseStatus, "hold");
  assert.equal(abstractNo4.owner, "Ops");
  assert.equal(abstractNo4.canUsePayoutPromise, false);
  assert.equal(abstractNo4.suggestedRetailPrice, 93);
  assert.deepEqual(abstractNo4.overrideReasons, []);
  assert.match(abstractNo4.operatorAction, /Raise retail price to \$93/);
  assert.doesNotMatch(abstractNo4.artistFacingCopy, /30% payout promise/);
});

test("buildListingReleaseDecisions separates finance override review from operational holds", () => {
  const releaseQueue = buildListingReleaseDecisions(catalogArtworks, {
    monthlyOrders: 20,
    targetPodAdvantagePerOrder: 4,
  });
  const springBloom = releaseQueue.decisions.find((decision) => decision.artwork.slug === "spring-bloom");

  assert.equal(releaseQueue.releaseReadyCount, 0);
  assert.equal(releaseQueue.overrideReviewCount, 5);
  assert.ok(springBloom);
  assert.equal(springBloom.releaseStatus, "override-review");
  assert.equal(springBloom.owner, "Finance");
  assert.equal(springBloom.canUsePayoutPromise, false);
  assert.equal(springBloom.suggestedRetailPrice, 74);
  assert.deepEqual(springBloom.overrideReasons, [
    "Finance may approve lower POD advantage for strategic artist or cohort test",
  ]);
});

test("buildListingConsentGate blocks release channels until license, ads, AI room scenes, and payout acknowledgement are recorded", () => {
  const consentGate = buildListingConsentGate(catalogArtworks, [
    {
      artworkSlug: "midnight-coast",
      podLicenseAccepted: true,
      paidAdRightsAccepted: true,
      aiRoomSceneAccepted: true,
      payoutAcknowledged: true,
    },
    {
      artworkSlug: "urban-geometry",
      podLicenseAccepted: true,
      paidAdRightsAccepted: false,
      aiRoomSceneAccepted: false,
      payoutAcknowledged: true,
    },
  ]);
  const midnightCoast = consentGate.items.find((item) => item.artwork.slug === "midnight-coast");
  const urbanGeometry = consentGate.items.find((item) => item.artwork.slug === "urban-geometry");
  const abstractNo4 = consentGate.items.find((item) => item.artwork.slug === "abstract-no-4");

  assert.equal(consentGate.clearedCount, 1);
  assert.equal(consentGate.blockedCount, 5);
  assert.equal(consentGate.missingConsentCount, 4);
  assert.ok(midnightCoast);
  assert.equal(midnightCoast.consentStatus, "cleared");
  assert.deepEqual(midnightCoast.allowedChannels, ["storefront", "artist-outreach", "paid-ads", "ai-room-preview"]);
  assert.ok(urbanGeometry);
  assert.equal(urbanGeometry.consentStatus, "missing-consent");
  assert.deepEqual(urbanGeometry.allowedChannels, ["storefront", "artist-outreach"]);
  assert.deepEqual(urbanGeometry.missingConsents, ["Paid advertising rights", "AI room-scene use"]);
  assert.match(urbanGeometry.operatorAction, /Collect paid advertising rights and AI room-scene use/);
  assert.ok(abstractNo4);
  assert.equal(abstractNo4.consentStatus, "release-blocked");
  assert.deepEqual(abstractNo4.allowedChannels, []);
  assert.match(abstractNo4.operatorAction, /Resolve release hold before collecting consent/);
});

// Quality re-audit 2026-12-01: a loss-making order gave the artist -$0.28.
test("calculatePrintEconomics never gives the artist a negative share", () => {
  const loss = calculatePrintEconomics({ retailPrice: 20, fulfillmentCost: 20 });
  // Card fee 20 x 2.9% + 0.30 = 0.88; 20 - 0.88 - 20 - 0.35 = -1.23.
  assert.equal(loss.netProfit, -1.23);
  assert.equal(loss.artistShare, 0);
  assert.equal(loss.platformShare, -1.23);
  const profit = calculatePrintEconomics({ retailPrice: 45, fulfillmentCost: 18 });
  assert.equal(profit.artistShare, 7.51);
  assert.equal(profit.platformShare, 17.53);
});
