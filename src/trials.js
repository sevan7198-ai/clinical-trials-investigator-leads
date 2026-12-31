// Official ClinicalTrials.gov v2 API client & CRM-ready investigator lead normalizer.

export function normalizeStudy(study) {
  const p = study?.protocolSection || {};
  const idMod = p.identificationModule || {};
  const statusMod = p.statusModule || {};
  const sponsorMod = p.sponsorCollaboratorsModule || {};
  const designMod = p.designModule || {};
  const condMod = p.conditionsModule || {};
  const armsMod = p.armsInterventionsModule || {};
  const contactsMod = p.contactsLocationsModule || {};

  const nctId = String(idMod.nctId || "");
  const centralContacts = (contactsMod.centralContacts || []).map((c) => ({
    name: String(c.name || "").trim(),
    role: String(c.role || "CONTACT").trim(),
    phone: String(c.phone || "").trim(),
    email: String(c.email || "").trim().toLowerCase(),
  }));

  const overallOfficials = (contactsMod.overallOfficials || []).map((o) => ({
    name: String(o.name || "").trim(),
    affiliation: String(o.affiliation || "").trim(),
    role: String(o.role || "PRINCIPAL_INVESTIGATOR").trim(),
  }));

  const locations = contactsMod.locations || [];
  const siteContacts = [];
  const siteCities = new Set();
  const siteCountries = new Set();

  for (const loc of locations) {
    if (loc.city || loc.state) {
      siteCities.add([loc.city, loc.state, loc.country].filter(Boolean).join(", "));
    }
    if (loc.country) siteCountries.add(loc.country);
    for (const sc of loc.contacts || []) {
      if (sc.email || sc.phone || sc.name) {
        siteContacts.push({
          name: String(sc.name || "").trim(),
          role: String(sc.role || "SITE_CONTACT").trim(),
          phone: String(sc.phone || "").trim(),
          email: String(sc.email || "").trim().toLowerCase(),
          facility: String(loc.facility || "").trim(),
          city: String(loc.city || "").trim(),
          state: String(loc.state || "").trim(),
          country: String(loc.country || "").trim(),
        });
      }
    }
  }

  const allEmails = [...new Set([
    ...centralContacts.map((c) => c.email),
    ...siteContacts.map((c) => c.email),
  ].filter((e) => e && e.includes("@")))];

  const allPhones = [...new Set([
    ...centralContacts.map((c) => c.phone),
    ...siteContacts.map((c) => c.phone),
  ].filter(Boolean))];

  const primaryContact =
    centralContacts.find((c) => c.email) ||
    siteContacts.find((c) => c.email) ||
    centralContacts[0] ||
    siteContacts[0] ||
    null;

  const primaryPI = overallOfficials[0] || null;
  const interventions = (armsMod.interventions || []).map((iv) => `${iv.type || "OTHER"}: ${iv.name || ""}`).filter(Boolean);

  return {
    nctId,
    studyUrl: nctId ? `https://clinicaltrials.gov/study/${nctId}` : "",
    briefTitle: String(idMod.briefTitle || "").trim(),
    overallStatus: String(statusMod.overallStatus || ""),
    startDate: String(statusMod.startDateStruct?.date || ""),
    primaryCompletionDate: String(statusMod.primaryCompletionDateStruct?.date || ""),
    lastUpdatePostDate: String(statusMod.lastUpdatePostDateStruct?.date || ""),
    leadSponsorName: String(sponsorMod.leadSponsor?.name || "").trim(),
    leadSponsorClass: String(sponsorMod.leadSponsor?.class || "").trim(),
    collaborators: (sponsorMod.collaborators || []).map((c) => c.name).filter(Boolean),
    studyType: String(designMod.studyType || ""),
    phases: Array.isArray(designMod.phases) ? designMod.phases : [],
    enrollmentCount: Number(designMod.enrollmentInfo?.count) || 0,
    conditions: Array.isArray(condMod.conditions) ? condMod.conditions : [],
    interventions,
    primaryContactName: primaryContact?.name || "",
    primaryContactRole: primaryContact?.role || "",
    primaryContactEmail: primaryContact?.email || allEmails[0] || "",
    primaryContactPhone: primaryContact?.phone || allPhones[0] || "",
    principalInvestigatorName: primaryPI?.name || "",
    principalInvestigatorAffiliation: primaryPI?.affiliation || "",
    allContactEmails: allEmails.slice(0, 15),
    allContactPhones: allPhones.slice(0, 10),
    siteCount: locations.length,
    countries: [...siteCountries].slice(0, 20),
    sampleSites: [...siteCities].slice(0, 10),
    centralContacts,
    siteContacts: siteContacts.slice(0, 25),
  };
}

export async function fetchClinicalTrials({
  condition = "",
  intervention = "",
  sponsor = "",
  location = "",
  statuses = ["RECRUITING", "NOT_YET_RECRUITING"],
  onlyIndustrySponsors = false,
  onlyWithContactEmail = true,
  maxResults = 50,
}) {
  const results = [];
  let pageToken = "";
  let pages = 0;
  const maxPages = 25;

  while (results.length < maxResults && pages < maxPages) {
    const qs = new URLSearchParams({
      pageSize: "50",
      sort: "LastUpdatePostDate:desc",
    });
    if (statuses.length) qs.set("filter.overallStatus", statuses.join(","));
    if (condition) qs.set("query.cond", condition);
    if (intervention) qs.set("query.intr", intervention);
    if (sponsor) qs.set("query.spons", sponsor);
    if (location) qs.set("query.locn", location);
    if (pageToken) qs.set("pageToken", pageToken);

    const url = `https://clinicaltrials.gov/api/v2/studies?${qs.toString()}`;
    const res = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "ClinicalTrialsLeadsActor/1.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`ClinicalTrials.gov API responded with HTTP ${res.status}`);

    const data = await res.json();
    const studies = Array.isArray(data.studies) ? data.studies : [];
    if (!studies.length) break;

    for (const s of studies) {
      const rec = normalizeStudy(s);
      if (onlyIndustrySponsors && rec.leadSponsorClass !== "INDUSTRY") continue;
      if (onlyWithContactEmail && !rec.primaryContactEmail) continue;
      results.push(rec);
      if (results.length >= maxResults) break;
    }

    pageToken = data.nextPageToken || "";
    pages += 1;
    if (!pageToken) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  return results;
}
