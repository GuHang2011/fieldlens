async (page) => {
  const base = "http://127.0.0.1:4176/";
  const targets = ["#upload", "#mode", "#save", "#start-review-queue", "#screen-focus", "#helper-tab-platform"];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const click = (selector) => page.locator(selector).click();
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const focused = (selector) => page.locator(selector).evaluate((el) => document.activeElement === el);
  const reachable = (el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return x >= 0 && y >= 0 && x + width <= innerWidth + 1 && y + height <= innerHeight + 1 &&
      el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  };
  const dialog = page.locator(".onboarding-dialog");
  for (const [width, height] of [[320, 568], [568, 320], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(base + "?demo=1&width=" + width + "#workspace");
    await page.locator("#ui-theme").selectOption(width === 568 ? "midnight" : "classic");
    await click("#onboarding-open");
    for (const [i, target] of targets.entries()) {
      const context = width + "px step " + (i + 1);
      check(await dialog.evaluate((d) => d.matches(":modal") && d.scrollTop === 0), context + " starts with the instructions visible");
      for (const selector of ["#guide-close", "#guide-locate", "#guide-next"])
        check(await page.locator(selector).evaluate(reachable), context + " shows " + selector);
      await click("#guide-locate");
      await page.locator(target + ".guide-highlight").waitFor({ timeout: 3000 });
      check(await focused(target) && await page.locator(target).evaluate(reachable),
        context + " brings the actual control into view and accepts input");
      check(await dialog.evaluate((d) => !d.matches(":modal") && d.scrollWidth <= d.clientWidth &&
        document.documentElement.scrollWidth <= innerWidth), context + " has a compact non-blocking panel");
      if (width === 320 && target === "#mode") {
        await page.setViewportSize({ width: 568, height: 320 });
        await page.waitForFunction(reachable, await page.locator(target).elementHandle());
        await page.setViewportSize({ width, height });
        await page.waitForFunction(reachable, await page.locator(target).elementHandle());
        await click("#guide-locate");
        check(await focused("#guide-locate") && !(await page.locator(".guide-highlight").count()), "return to the current instructions");
        await click("#guide-locate");
      }
      if (target === "#save") {
        await page.keyboard.press("Enter");
        check(await page.locator("#save").isDisabled(), "save works while guidance stays available");
      }
      if (target === "#start-review-queue") {
        await page.keyboard.press("Enter");
        await page.locator("#record-dialog[open]").waitFor();
        await page.keyboard.press("Escape");
        await page.locator("#record-dialog").waitFor({ state: "hidden" });
        check(await dialog.isVisible(), "closing review does not dismiss the guide");
      }
      if (target === "#helper-tab-platform") {
        await page.keyboard.press("Enter");
        check(await page.locator("#helper-panel-platform").isVisible(), "can open platform details without sending a request");
      }
      if (i < targets.length - 1) await click("#guide-next");
    }
    await click("#guide-previous");
    check(await focused("#guide-previous"), "previous keeps keyboard focus");
    await page.keyboard.press("Enter");
    check((await page.locator(".onboarding-head").innerText()).includes("4 / 6"), "repeated Enter continues backwards");
    await click("#guide-locate");
    await page.locator("#start-review-queue.guide-highlight").waitFor();
    await page.keyboard.press("Escape");
    check(!(await dialog.count()) && await focused("#onboarding-open"), "Escape restores the original header button");
    await page.keyboard.press("Enter");
    await click("#guide-locate");
    await page.locator("#upload.guide-highlight").waitFor();
    await page.goBack();
    await dialog.waitFor({ state: "detached" });
    check(!(await page.locator(".guide-highlight").count()), "browser navigation cleans up guided controls");
  }
  check(!errors.length, errors.join("\n"));
  return "PASS: 24 guide targets at four sizes, rotation, keyboard navigation, live save, nested review, assistant, Escape and browser Back";
}
