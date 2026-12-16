import { test, expect } from "@playwright/test";

test("lists individual open vulnerabilities with severity, scope, and days open", async ({ page }) => {
  await page.goto("/dxw");
  await page.getByRole("link", { name: "View vulnerabilities" }).click();
  await expect(page).toHaveURL(/\/dxw\/vulnerabilities$/);
  await expect(page.getByRole("heading", { name: "dxw open vulnerabilities" })).toBeVisible();
  await expect(page.getByText("Some open vulnerabilities are not listed", { exact: false })).toBeVisible();

  const grid = page.getByTestId("vulnerability-grid");
  await expect(grid.getByRole("columnheader")).toHaveText(["Repository", "Vulnerability", "Severity", "Scope", "Days open"]);
  const ages = ["2026-06-16", "2026-06-22", "2026-06-30"].map((date) =>
    String(Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 86_400_000))));
  const rows = grid.locator(".ag-row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).getByRole("gridcell")).toHaveText(["dxw/govuk-blogs", "runtime-package #1", "Critical", "Runtime", ages[0]]);
  await expect(rows.nth(1).getByRole("gridcell")).toHaveText(["dxw/govuk-blogs", "dev-package #2", "High", "Development", ages[1]]);
  await expect(rows.nth(2).getByRole("gridcell")).toHaveText(["dxw/govuk-blogs", "another-package #3", "Low", "Runtime", ages[2]]);
  await expect(rows.nth(0).getByRole("link")).toHaveAttribute("href", "https://github.com/dxw/govuk-blogs/security/dependabot/1");

  await grid.getByRole("columnheader", { name: "Days open" }).click();
  await expect(grid.locator(".ag-row[row-index='0']").getByRole("link")).toHaveText("another-package #3");

  await page.getByRole("link", { name: "Back to repository dashboard" }).click();
  await expect(page).toHaveURL(/\/dxw$/);
});

test("shows no alerts for an unknown organisation", async ({ page }) => {
  await page.goto("/dx_/vulnerabilities");

  const grid = page.getByTestId("vulnerability-grid");
  await expect(grid.getByText("No open vulnerabilities in the available alert data.")).toBeVisible();
  await expect(grid.getByRole("gridcell")).toHaveCount(0);
});
