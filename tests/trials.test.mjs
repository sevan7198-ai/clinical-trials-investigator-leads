import test from "node:test";
import assert from "node:assert/strict";
import { normalizeStudy } from "../src/trials.js";

test("normalizeStudy flattens primary investigator, verified email, phone, and interventions", () => {
  const rec = normalizeStudy({
    protocolSection: {
      identificationModule: { nctId: "NCT09991234", briefTitle: "Phase 2 Oncology Biologic Study" },
      statusModule: { overallStatus: "RECRUITING", startDateStruct: { date: "2026-11-01" } },
      sponsorCollaboratorsModule: { leadSponsor: { name: "Apex BioPharma Inc.", class: "INDUSTRY" } },
      designModule: { studyType: "INTERVENTIONAL", phases: ["PHASE2"], enrollmentInfo: { count: 240 } },
      conditionsModule: { conditions: ["Solid Tumors"] },
      armsInterventionsModule: { interventions: [{ type: "DRUG", name: "APX-402" }] },
      contactsLocationsModule: {
        centralContacts: [{ name: "Dr. Elena Vance", role: "CONTACT", phone: "617-555-0144", email: "EVance@ApexBio.com" }],
        overallOfficials: [{ name: "Dr. Marcus Chen", affiliation: "Dana-Farber Cancer Institute", role: "PRINCIPAL_INVESTIGATOR" }],
        locations: [{ facility: "Mass General", city: "Boston", state: "MA", country: "United States" }],
      },
    },
  });
  assert.equal(rec.nctId, "NCT09991234");
  assert.equal(rec.leadSponsorClass, "INDUSTRY");
  assert.equal(rec.primaryContactEmail, "evance@apexbio.com");
  assert.equal(rec.primaryContactPhone, "617-555-0144");
  assert.equal(rec.principalInvestigatorName, "Dr. Marcus Chen");
  assert.equal(rec.enrollmentCount, 240);
  assert.equal(rec.siteCount, 1);
});
