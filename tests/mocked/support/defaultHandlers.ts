import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Handler } from "./mockApi";
import { cacheKey } from "./patientCache";
import { fakeJwt } from "./token";

const FIXTURES_DIR = fileURLToPath(new URL("../fixtures", import.meta.url));

/**
 * Loads a fixture JSON, replacing date/token placeholders so the data is
 * always "fresh" relative to the moment the test runs:
 *   __FAKE_JWT__         a well-formed JWT with a far-future exp
 *   __NAMES_CACHE_KEY__  the key of the encrypted names cache (an object)
 *   __DATE_NOW__         2 hours ago (prescription release date)
 *   __DATE_EXPIRE__      22 hours from now (prescription expiration)
 *   __DATE_ADMISSION__   5 days ago
 *   __DATE_BIRTH__       a fixed adult birthdate
 */
export function loadFixture<T = unknown>(relativePath: string): T {
  const raw = fs.readFileSync(path.join(FIXTURES_DIR, relativePath), "utf-8");

  const hoursFromNow = (hours: number) =>
    new Date(Date.now() + hours * 60 * 60 * 1000).toISOString().slice(0, 19);

  const hydrated = raw
    .replaceAll("__FAKE_JWT__", fakeJwt())
    .replaceAll('"__NAMES_CACHE_KEY__"', JSON.stringify(cacheKey()))
    .replaceAll("__DATE_NOW__", hoursFromNow(-2))
    .replaceAll("__DATE_EXPIRE__", hoursFromNow(22))
    .replaceAll("__DATE_ADMISSION__", hoursFromNow(-5 * 24))
    .replaceAll("__DATE_BIRTH__", "1980-05-10T00:00:00");

  return JSON.parse(hydrated) as T;
}

const json = (relativePath: string): Handler => ({
  json: loadFixture(relativePath),
});

const emptyList: Handler = { json: { status: "success", data: [] } };

/**
 * Happy-path handlers installed for every mocked test. Override any of
 * them per test with mockApi.override().
 */
export function defaultHandlers(): Record<string, Handler> {
  return {
    // auth
    "POST /authenticate": json("auth/authenticate.json"),
    "POST /refresh-token": {
      json: { status: "success", access_token: fakeJwt() },
    },

    // getname service (proxy mode, see src/services/hospital.js)
    "POST /names": json("names/multiple.json"),
    "GET /names/:idPatient": json("names/single.json"),
    // key of the encrypted names cache (support/patientCache.ts reads it back)
    "GET /names/cache-key": { json: { status: "success", data: cacheKey() } },

    // password recovery (public endpoints: api key only, no bearer token)
    "GET /user/forget": { json: { status: "success" } },
    "POST /user/reset": { json: { status: "success" } },

    // multi-schema / context switch
    "GET /switch-schema": json("auth/switch-schema.json"),

    // base data
    "GET /segments": json("segments/list.json"),
    "GET /segments/departments": emptyList,
    "GET /memory": emptyList,
    "GET /memory/:type": emptyList,
    "GET /support/list-pending": emptyList,

    // knowledge base (/base-de-conhecimento)
    "GET /knowledge-base/articles": emptyList,
    "POST /knowledge-base/search": emptyList,

    // news (/novidades)
    "GET /news": {
      json: { status: "success", data: { news: [], hasMore: false } },
    },
    "GET /user/preferences": emptyList,

    // prioritization / screening
    "POST /prescriptions": json("prescriptions/list.json"),
    "GET /prescriptions/:id": json("prescriptions/single-199.json"),
    "GET /exams/:admissionNumber": emptyList,
    "GET /notes/:admissionNumber/v2": emptyList,
    "POST /prescriptions/status": {
      json: { status: "success", data: [199] },
    },
    "POST /prescriptions/start-evaluation": {
      json: { status: "success", data: null },
    },
    "GET /prescriptions/:id/update": { json: { status: "success", data: {} } },
    "GET /prescriptions/:id/cultures": emptyList,

    // antimicrobial timeline (/controle-infeccao/:admissionNumber), with the
    // follow-up in it: off unless a test turns it on
    "GET /infection-control/antimicrobial-timeline/:admissionNumber": json(
      "infectionControl/antimicrobialTimeline.json",
    ),
    // the follow-up alone, only loaded to retry it
    "GET /infection-control/admission/:admissionNumber": {
      json: { status: "success", data: { enabled: false, admissionNumber: 0 } },
    },
    // the status and last review the screening shows: off unless a test
    // turns it on
    "GET /infection-control/admission/:admissionNumber/summary": {
      json: { status: "success", data: { enabled: false, admissionNumber: 0 } },
    },
    // the recent cultures, loaded apart from the timeline: none by default
    "GET /infection-control/admission/:admissionNumber/cultures": {
      json: {
        status: "success",
        data: {
          admissionNumber: 0,
          releasedSince: "2026-01-01T00:00:00",
          collections: [],
          cultures: [],
        },
      },
    },
    // the interventions infection control registered for the admission, and
    // what a new one can be registered on: none by default
    "GET /infection-control/admission/:admissionNumber/interventions": {
      json: {
        status: "success",
        data: { interventions: [], targets: { drugs: [], patient: null } },
      },
    },
    // the clinical note types of a review's note: none active by default, so
    // a review is saved without a note
    "GET /infection-control/clinical-note-types": emptyList,
    // the schema's exam trigger rules: none by default, so the review shows
    // no exam trigger
    "GET /infection-control/exam-triggers": {
      json: { status: "success", data: { rules: [], exams: [] } },
    },
    "POST /infection-control/admissions": {
      json: { status: "success", data: { count: 0, admissions: [] } },
    },
    // the worklist's status refresh, when it gets the focus back
    "POST /infection-control/admissions/status": {
      json: { status: "success", data: [] },
    },
    // the infection control settings (Configuração, on the worklist): no
    // antimicrobial exempt from review, the fixed triggers all on and the
    // default timeline exams
    "GET /infection-control/review-exceptions": {
      json: {
        status: "success",
        data: {
          substances: [],
          drugs: [],
          updatedAt: null,
          updatedBy: null,
          previous: null,
        },
      },
    },
    // the fixed triggers: all on, as for a hospital that never chose
    "GET /infection-control/trigger-defaults": {
      json: {
        status: "success",
        data: {
          expired: true,
          posologyChanged: true,
          cultureResult: true,
          updatedAt: null,
          updatedBy: null,
          previous: null,
        },
      },
    },
    "GET /infection-control/timeline-exams": {
      json: {
        status: "success",
        data: {
          exams: [],
          default: true,
          updatedAt: null,
          updatedBy: null,
          previous: null,
          defaultExams: [],
          options: [],
        },
      },
    },

    // async job polling: always terminal so the UI never polls forever
    "GET /queue/status/:id": {
      json: { status: "success", data: { status: "completed", url: null } },
    },
  };
}
