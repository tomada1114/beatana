import { expect as baseExpect, test, type Page } from "@playwright/test";

/** Waits two animation frames, so the game has handled the keys sent so far. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

test("the built game boots, starts Practice with the blade, and plays one beat", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
  });
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });

  // Every assertion names the errors collected so far, so a script error that
  // breaks boot reads as that error rather than as a bare locator timeout.
  const expect = <T>(actual: T) =>
    baseExpect(actual, `page errors so far: ${JSON.stringify(errors)}`);

  await page.goto("./");
  await expect(page.locator('body[data-ready="true"]')).toBeAttached({
    timeout: 10_000,
  });

  // Play daily is focused; one Down reaches Practice.
  // Phaser can deliver a key again on a later frame while the next key is queued
  // (a follow-up), so the focus move settles before Enter.
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await page.keyboard.press("Enter");

  // Each scene names itself once its key listener exists, so a press sent
  // after the name appears cannot fall into the fade before it.
  await expect(page.locator('body[data-scene="weapon-select"]')).toBeAttached();
  await page.keyboard.press("Enter");

  // #debug-moves is visually hidden, so read its text only. The weapon move is
  // not a beat; one Space (wait) is.
  await expect(page.locator('body[data-scene="battle"]')).toBeAttached();
  const beats = page.locator("#debug-moves");
  await expect(beats).toHaveText("0");
  await page.keyboard.press("Space");
  await expect(beats).toHaveText("1");

  baseExpect(errors).toEqual([]);
});

test("Title opens Credits, which lists the font, and Esc returns", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  await page.goto("./");
  await baseExpect(page.locator('body[data-ready="true"]')).toBeAttached({
    timeout: 10_000,
  });
  const fontLoaded = await page.evaluate(() =>
    [...document.fonts].some(
      (face) =>
        face.family.replaceAll('"', "") === "DotGothic16" && face.status === "loaded",
    ),
  );
  baseExpect(fontLoaded).toBe(true);

  // Play daily, Practice, then Credits.
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await page.keyboard.press("Enter");
  await baseExpect(page.locator('body[data-scene="credits"]')).toBeAttached();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await baseExpect(page.locator('body[data-scene="title"]')).toBeAttached();
  baseExpect(errors).toEqual([]);
});

test("a font that fails to load shows Boot's retry prompt with a warning", async ({
  page,
}) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.route("**/assets/fonts/DotGothic16-Regular.ttf", (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto("./");
  await baseExpect.poll(() => warnings).toContain("Boot: could not load DotGothic16");
  await baseExpect(page.locator('body[data-ready="true"]')).not.toBeAttached();
});
