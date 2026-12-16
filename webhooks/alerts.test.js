import { describe, it } from "node:test";
import expect from "node:assert";
import { handleEvent } from "./alerts.js";

const db = {
  saveToRepository: () => {},
};

const octokit = {
  request: async () => {
    return Promise.resolve({});
  },
};

describe("handleEvent", () => {
  it("should update the Dependabot alert information in the database for the repository", async (t) => {
    const responses = {
      "/repos/{owner}/{repo}/dependabot/alerts": {
        data: [
          {
            state: "open",
            security_vulnerability: {
              severity: "critical",
            },
          },
          {
            state: "open",
            security_vulnerability: {
              severity: "high",
            },
          },
          {
            state: "open",
            security_vulnerability: {
              severity: "medium",
            },
          },
          {
            state: "open",
            security_vulnerability: {
              severity: "low",
            },
          },
        ],
      },
    };

    t.mock.method(octokit, "request", async (url) =>
      Promise.resolve(responses[url]),
    );
    t.mock.method(db, "saveToRepository");

    const payload = {
      repository: {
        name: "repo",
        full_name: "dxw/repo",
        owner: {
          login: "dxw",
        },
      },
    };

    const event = {
      payload,
      octokit,
    };

    const expected = {
      criticalSeverityAlerts: 1,
      highSeverityAlerts: 1,
      mediumSeverityAlerts: 1,
      lowSeverityAlerts: 1,
      totalOpenAlerts: 4,
      openAlertDetails: ["critical", "high", "medium", "low"].map((severity) => ({
        number: null, packageName: null, severity, scope: "runtime", createdAt: null,
      })),
      oldestOpenAlertCreatedAt: null,
      otherOpenAlerts: [],
      otherOpenAlertsCreatedAt: [],
      hasOpenAlertOlderThan14Days: false,
      runtimeAlerts: { critical: 1, high: 1, medium: 1, low: 1, total: 4 },
      devAlerts: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      hasOpenRuntimeAlertOlderThan14Days: false,
    };

    await handleEvent(event, db);

    expect.strictEqual(octokit.request.mock.callCount(), 1);

    expect.strictEqual(db.saveToRepository.mock.callCount(), 1);

    expect.deepStrictEqual(db.saveToRepository.mock.calls[0].arguments, [
      payload.repository.full_name,
      "dependabotAlerts",
      expected,
    ]);
  });
});
