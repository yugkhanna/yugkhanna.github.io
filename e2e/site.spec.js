import { expect, test } from "@playwright/test";

test("a visitor can go from the home page to a post", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Blog" }).click();
  await expect(page.getByRole("listitem")).toHaveText([/Newer test post/, /Older test post/]);
  await page.getByRole("link", { name: "Newer test post" }).click();
  await expect(page.getByText("Newer body.")).toBeVisible();
});

test("a post opens from its own address", async ({ page }) => {
  await page.goto("/blog/older-post");
  await expect(page.getByRole("heading", { name: "Older test post" })).toBeVisible();
});
