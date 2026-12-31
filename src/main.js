import { Actor, log } from "apify";
import { fetchClinicalTrials } from "./trials.js";

await Actor.init();

try {
  const input = (await Actor.getInput()) || {};
  const condition = String(input.condition || "").trim();
  const intervention = String(input.intervention || "").trim();
  const sponsor = String(input.sponsor || "").trim();
  const location = String(input.location || "").trim();
  const statuses = Array.isArray(input.statuses) && input.statuses.length ? input.statuses : ["RECRUITING", "NOT_YET_RECRUITING"];
  const onlyIndustrySponsors = Boolean(input.onlyIndustrySponsors);
  const onlyWithContactEmail = input.onlyWithContactEmail !== false;
  const maxResults = Math.max(1, Math.min(1000, Number(input.maxResults) || 50));

  log.info(`Querying ClinicalTrials.gov v2 (cond="${condition}", loc="${location}", industryOnly=${onlyIndustrySponsors}, emailOnly=${onlyWithContactEmail}, max=${maxResults})...`);
  const trials = await fetchClinicalTrials({
    condition, intervention, sponsor, location, statuses, onlyIndustrySponsors, onlyWithContactEmail, maxResults,
  });
  log.info(`Matched ${trials.length} live clinical trial lead(s).`);

  let pushed = 0;
  for (let i = 0; i < trials.length; i += 1) {
    const rec = { ...trials[i], fetchedAt: new Date().toISOString() };
    try {
      const chargeRes = await Actor.charge({
        eventName: "trial-lead",
        count: 1,
        idempotencyKey: `ct-${rec.nctId || i}`,
      });
      await Actor.pushData(rec);
      pushed += 1;
      if (chargeRes?.eventChargeLimitReached) {
        log.info("Max charge limit reached; stopping cleanly.");
        break;
      }
    } catch (err) {
      log.warning(`Stopped at record ${i}: ${err?.message || err}`);
      break;
    }
  }
  log.info(`Pushed ${pushed} ClinicalTrials.gov lead record(s).`);
} finally {
  await Actor.exit();
}
