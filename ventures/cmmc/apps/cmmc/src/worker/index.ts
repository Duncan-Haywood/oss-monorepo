import { createApp } from "./app";
import { createAppContext } from "./context";
import type { Env } from "./env";
import { remindAffirmationsDue } from "./services/affirmations/reminders";
import { remindGettingStarted } from "./services/getting-started/reminders";
import { remindSuspectReportsDue } from "./services/suspect-parts/reminders";

const app = createApp();

export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  // The only cron (wrangler.jsonc, daily at 11:23 UTC, after midnight in every US time zone): the
  // affirmation reminder email 60 and 7 days before a date falls due, and once after it passes (services/affirmations/reminders.ts),
  // then the two getting-started reminders for new organizations (services/getting-started/reminders.ts),
  // then the suspect parts report-date email (services/suspect-parts/reminders.ts).
  scheduled: (controller, env, ctx) => {
    const now = new Date(controller.scheduledTime);
    const app = createAppContext(env, { now: () => now });
    ctx.waitUntil(
      remindAffirmationsDue(app)
        .then(() => remindGettingStarted(app))
        .then(() => remindSuspectReportsDue(app))
        .then(() => undefined),
    );
  },
} satisfies ExportedHandler<Env>;
