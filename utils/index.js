import { differenceInYears, formatDistance, startOfToday } from "date-fns";
import { getDependencyEndOfLifeDate, getDependencyState } from "./endOfLifeDateApi/index.js";
import { DEFAULT_DATE_STYLE, formatDate } from "./dateFormatting.js";

export const mapVulnerabilitiesFromStorageToUi = (repositories, now = Date.now()) => {
  const alerts = [];
  let hasSummaryOnlyAlerts = false;

  for (const [repository, repo] of Object.entries(repositories)) {
    const savedAlerts = repo.dependabotAlerts;
    if (!savedAlerts?.openAlertDetails) {
      hasSummaryOnlyAlerts ||= savedAlerts?.totalOpenAlerts > 0;
      continue;
    }

    const repoPath = repository.split("/").map(encodeURIComponent).join("/");
    for (const alert of savedAlerts.openAlertDetails) {
      const createdAt = alert.createdAt ? Date.parse(alert.createdAt) : NaN;
      const daysOpen = Number.isFinite(createdAt)
        ? Math.max(0, Math.floor((now - createdAt) / (24 * 60 * 60 * 1000)))
        : null;
      alerts.push({
        ...alert,
        repository,
        daysOpen,
        url: Number.isInteger(alert.number)
          ? `https://github.com/${repoPath}/security/dependabot/${alert.number}`
          : null,
      });
    }
  }

  alerts.sort((first, second) => (second.daysOpen ?? -1) - (first.daysOpen ?? -1));
  return { alerts, hasSummaryOnlyAlerts };
};

/**
 * @typedef {Object} PersistedData
 * @property {StoredRepo[]} repos - An array of repos.
 * @property {number} totalRepos - The total number of repos.
 * @property {string} org - The name of the Github organisation the repos belong to.
 */

/**
 * @typedef {PersistedData} RepoData
 * @property {UiRepo[]} repos - An array of repos.
 * @property {number} totalRepos - The total number of repos.
 * @property {string} org - The name of the Github organisation the repos belong to.
 */

/**
 * @typedef {"sky"|"amber"|"orange"|"red"} TailwindColor
 */

/**
 * @typedef {"bx-check-circle"|"bx-up-arrow-circle"|"bxs-up-arrow-circle"|"bxs-x-circle"} Boxicon
 */

/**
 * @typedef {Object} UiDependency
 * @property {string} name
 * @property {string?} version
 * @property {string?} tag
 * @property {TailwindColor} color
 * @property {Boxicon} icon
 * @property {string?} latestVersion
 * @property {Date?} endOfLifeDate
 * @property {string?} endOfLifeRelative
 * @property {boolean} isOutdated
 * @property {boolean} isOutOfSupport
 * @property {boolean} isEndOfLifeSoon
 */

const stateColors = {
  "upToDate": "sky",
  "minorUpdateAvailable": "amber",
  "majorUpdateAvailable": "orange",
  "endOfLife": "red",
};

const defaultColor = "stone";

const stateIcons = {
  "upToDate": "bx-check-circle",
  "minorUpdateAvailable": "bx-up-arrow-circle",
  "majorUpdateAvailable": "bxs-up-arrow-circle",
  "endOfLife": "bxs-x-circle",
};

const defaultIcon = "bx-question-mark";

/**
 * Maps the persisted dependency data from storage to a format suitable for the UI
 * @param {import("../model/Dependency").Dependency} dependency 
 * @param {import("./endOfLifeDateApi/fetchAllDependencyEolInfo").DependencyLifetimes[]} persistedLifetimes
 * @returns {UiDependency} 
 */
export const mapDependencyFromStorageToUi = (dependency, persistedLifetimes) => {
  const lifetimes = Object.entries(persistedLifetimes).find(([name]) => name === dependency.name)?.[1];

  const state = lifetimes === undefined ? "unknown" : getDependencyState(dependency, lifetimes.lifetimes);
  const latestVersion = lifetimes?.lifetimes[0]?.latest;

  const color = stateColors[state] ?? defaultColor;
  const icon = stateIcons[state] ?? defaultIcon;

  const endOfLifeDate = lifetimes && getDependencyEndOfLifeDate(dependency, lifetimes.lifetimes);
  const endOfLifeRelative = endOfLifeDate && formatDistance(endOfLifeDate, startOfToday(), { addSuffix: true });

  const isOutdated = state !== "upToDate" && state !== "unknown";
  const isOutOfSupport = state === "endOfLife";
  const isEndOfLifeSoon = !!endOfLifeDate && !isOutOfSupport && differenceInYears(endOfLifeDate, startOfToday()) < 1;

  return {
    name: dependency.name,
    version: dependency.version,
    tag: dependency.tag,
    color,
    icon,
    latestVersion,
    endOfLifeDate,
    endOfLifeRelative,
    isOutdated,
    isOutOfSupport,
    isEndOfLifeSoon,
  };
};

/**
 * Picks a Tailwind colour by hashing the given string.
 * @param {string} str
 * @returns {string}
 */
export const hashToTailwindColor = (str) => {
  const languageColors = [
    "red",
    "orange",
    "amber",
    "yellow",
    "lime",
    "green",
    "emerald",
    "teal",
    "cyan",
    "sky",
    "blue",
    "indigo",
    "violet",
    "purple",
    "fuchsia",
    "pink",
    "rose",
  ];

  let languageColor = undefined;
  if (str && typeof str === "string") {
    let hash = 0;
    for (const c of str) {
      hash = hash * 13 + c.charCodeAt(0) * 19;
    }
    languageColor = languageColors[hash % 17];
  }

  return languageColor;
};

/**
 * Maps the persisted repo data from storage to a format suitable for the UI
 * @param {PersistedData} persistedData
 * @param {import("./endOfLifeDateApi/fetchAllDependencyEolInfo").DependencyLifetimes[]} persistedLifetimes
 * @param {import("./dateFormatting").DateStyle} [dateStyle="MMM YYYY"]
 * @returns {RepoData}
 */
export const mapRepoFromStorageToUi = (persistedData, persistedLifetimes, dateStyle = DEFAULT_DATE_STYLE) => {
  const mappedRepos = Object.entries(persistedData)
    .filter(([, repo]) => repo.main && repo.main.name !== ".github")
    .map(([, repo]) => {
    const newDate = formatDate(repo.main.updatedAt, dateStyle);
    const dependencies = (repo.dependencies ?? []).map((dependency) => mapDependencyFromStorageToUi(dependency, persistedLifetimes));

    const mostRecentPrOpenedAtISO8601 = repo.pullRequests?.mostRecentPrOpenedAt ?? null;
    const oldestOpenPrOpenedAtISO8601 = repo.pullRequests?.oldestOpenPrOpenedAt ?? null;
    const mostRecentBotPrClosedAtISO8601 = repo.pullRequests?.mostRecentBotPrClosedAt ?? null;
    const mostRecentIssueOpenedAtISO8601 = repo.issues?.mostRecentIssueOpenedAt ?? null;
    const oldestOpenIssueOpenedAtISO8601 = repo.issues?.oldestOpenIssueOpenedAt ?? null;
    // Repos stored before commit tracking was added have no commit data until they are next refreshed
    const mostRecentNonBotCommitAtISO8601 = repo.commits?.mostRecentNonBotCommitAt ?? null;
    const mostRecentNonBotCommitAt = mostRecentNonBotCommitAtISO8601 && formatDate(mostRecentNonBotCommitAtISO8601, dateStyle);

    const languageColor = hashToTailwindColor(repo.main.language);

    return {
      ...repo.main,
      ...repo.dependabotAlerts,
      ...repo.pullRequests,
      ...repo.issues,
      updatedAt: newDate,
      updatedAtISO8601: repo.main.updatedAt,
      dependencies,
      mostRecentPrOpenedAt: mostRecentPrOpenedAtISO8601 && formatDate(mostRecentPrOpenedAtISO8601, dateStyle),
      mostRecentPrOpenedAtISO8601,
      oldestOpenPrOpenedAt: oldestOpenPrOpenedAtISO8601 && formatDate(oldestOpenPrOpenedAtISO8601, dateStyle),
      oldestOpenPrOpenedAtISO8601,
      mostRecentBotPrClosedAt: mostRecentBotPrClosedAtISO8601 && formatDate(mostRecentBotPrClosedAtISO8601, dateStyle),
      mostRecentIssueOpenedAt: mostRecentIssueOpenedAtISO8601 && formatDate(mostRecentIssueOpenedAtISO8601, dateStyle),
      mostRecentIssueOpenedAtISO8601,
      oldestOpenIssueOpenedAt: oldestOpenIssueOpenedAtISO8601 && formatDate(oldestOpenIssueOpenedAtISO8601, dateStyle),
      oldestOpenIssueOpenedAtISO8601,
      mostRecentNonBotCommitAt,
      mostRecentNonBotCommitAtISO8601,
      topCommitter: repo.commits?.topCommitter ?? null,
      languageColor,
    };
  });

  const totalRepos = mappedRepos.length;
  const org = Object.entries(persistedData)[0]?.[1]?.owner ?? "";

  const totalVulnerabilities = mappedRepos.reduce((sum, repo) => sum + (repo.totalOpenAlerts ?? 0), 0);
  const totalCriticalVulnerabilities = mappedRepos.reduce((sum, repo) => sum + (repo.criticalSeverityAlerts ?? 0), 0);

  return { org, repos: mappedRepos, totalRepos, totalVulnerabilities, totalCriticalVulnerabilities };
};

/**
 * @typedef {Object} ApiRepo
 * @property {string} name - The name of the repo Eg "dalmation".
 * @property {string} description - A brief description of the repo.
 * @property {string} html_url - The URL to the repo on GitHub for humans.
 * @property {boolean} private - Whether the repo is private.
 * @property {"public"|"private"|"internal"} [visibility] - The repo's visibility.
 * @property {string} pulls_url - The API url to get more info on pull requests for this repo.
 * @property {string} issues_url - The API url to get more info on issues for this repo.
 * @property {string} updated_at - The date the repo was last updated in ISO8601 format.
 * @property {string} language - The primary language the repo is written in.
 * @property {string[]} topics - An array of topics associated with the repo - conventially in dxw this is used to list the owners of the repo (EG govpress, delivery-plus).
 * @property {number} open_issues - The number of open issues on the repo.
 * @property {import("../model/Dependency").Dependency[]} dependencies - An array of dependencies used by the repo.
 */

/**
 * @typedef {Object} StoredRepo
 * @property {string} name - The name of the repo Eg "dalmation".
 * @property {string} description - A brief description of the repo.
 * @property {string} htmlUrl - The URL to the repo on GitHub for humans.
 * @property {string} apiUrl - The URL to the repo on GitHub for computers.
 * @property {"public"|"private"|"internal"|null} visibility - The repo's visibility, or null if GitHub didn't provide it.
 * @property {string} pullsUrl - The API url to get more info on pull requests for this repo.
 * @property {string} issuesUrl - The API url to get more info on issues for this repo.
 * @property {string} updatedAt - The date the repo was last updated in ISO8601 format.
 * @property {string} language - The primary language the repo is written in.
 * @property {string[]} topics - An array of topics associated with the repo - conventially in dxw this is used to list the owners of the repo (EG govpress, delivery-plus).
 * @property {number} openIssues - The number of open issues on the repo.
 * @property {import("../model/Dependency").Dependency[]} dependencies - An array of dependencies used by the repo.
 */

/**
 * @typedef {StoredRepo} UiRepo
 * @property {Date} date - The date the repo was last updated in JS date format.
 * @property {string} updatedAtISO8601 - The date the repo was last updated in ISO8601 format for sorting.
 */

/**
 * Some GitHub payloads only include the `private` flag, not `visibility`.
 * @param {ApiRepo} repo
 * @returns {"public"|"private"|"internal"|null}
 */
const mapVisibility = (repo) => {
  if (repo.visibility) return repo.visibility;
  if (typeof repo.private === "boolean") return repo.private ? "private" : "public";
  return null;
};

/**
 * Maps from an API repo to a StoredRepo
 * @param {ApiRepo} repo
 * @returns {StoredRepo}
 */
export const mapRepoFromApiForStorage = (repo) => ({
  name: repo.name,
  owner: repo.owner.login,
  description: repo.description,
  htmlUrl: repo.html_url,
  apiUrl: repo.url,
  visibility: mapVisibility(repo),
  pullsUrl: repo.pulls_url,
  issuesUrl: repo.issues_url,
  updatedAt: repo.updated_at,
  language: repo.language,
  topics: repo.topics,
  openIssues: repo.open_issues,
});

/**
 * Returns the list of distinct org names found in the persisted repository data.
 * @param {Object} persistedData - The object returned by db.getAllRepositories()
 * @returns {string[]}
 */
export const getOrgs = (persistedData) => {
  const orgs = new Set();
  for (const repo of Object.values(persistedData)) {
    if (repo.owner) orgs.add(repo.owner);
  }
  return [...orgs].sort();
};

