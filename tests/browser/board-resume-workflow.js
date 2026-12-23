async (page) => {
  const base = page.url().startsWith("http")
    ? new URL(".", page.url()).href
    : "http://127.0.0.1:4176/";
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };
  const click = (selector) => page.locator(selector).click();
  const text = (selector) => page.locator(selector).innerText();
  page.on("pageerror", (error) => failures.push(error.message));
  await page.setViewportSize({ width: 1336, height: 700 });
  await page.clock.install({ time: new Date("2026-11-12T04:00:00Z") });
  await page.goto(base + "?demo=1#dashboard");
  await click(".trend-values summary");
  check((await text(".screen-legend.demo")).includes("12 条"), "demo starts with twelve records");
  // Simulate a suspended tab resuming a day later without firing its interval.
  await page.clock.setSystemTime(new Date("2026-11-13T04:00:00Z"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  check((await text(".screen-legend.demo")).includes("10 条"), "visible tab rolls the seven-day window forward");
  check((await text(".screen-stats section:last-child")).includes("逾期 2"), "overdue count refreshes immediately");
  check(await page.locator(".trend-values").evaluate((el) => el.open), "resume keeps daily details open");
  await page.locator("#screen-source").selectOption("model");
  check(await page.locator(".screen-empty-banner").isVisible(), "model-only range is empty");
  await page.locator("#screen-source").selectOption("all");
  await page.locator("#screen-days").selectOption("30");
  check((await text(".screen-legend.demo")).includes("12 条"), "longer range restores earlier records");

  await click("#screen-settings-toggle");
  await click("#screen-focus");
  await click('[data-screen-slide="followup"]');
  await page.keyboard.press("Escape");
  check(await page.locator("#screen-settings").isHidden(), "Escape restores collapsed settings");
  await click("#screen-focus");
  check(await page.locator(".screen-trend").isVisible(), "new presentation starts on the overview");
  await click('[data-screen-slide="overview"]');
  for (const fullscreen of [false, true]) {
    if (fullscreen) {
      await click("#screen-fullscreen");
      await page.waitForFunction(() => !!document.fullscreenElement);
    }
    await page.evaluate(() => {
      const scroller = document.fullscreenElement || document.scrollingElement;
      scroller.scrollTop = scroller.scrollHeight;
    });
    await click("#screen-settings-toggle");
    check(await page.locator("#screen-settings").evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top >= document.querySelector(".screen-header").getBoundingClientRect().bottom &&
        rect.bottom <= innerHeight;
    }), "sticky controls reveal settings in " + (fullscreen ? "fullscreen" : "focus mode"));
    await click("#screen-settings-toggle");
  }
  await click("#screen-fullscreen");
  await page.waitForFunction(() => !document.body.classList.contains("screen-presenting"));
  check(await page.locator("#screen-settings").isHidden(), "fullscreen exit restores collapsed settings");

  // Use actual demo records so reload also exercises normalization and storage.
  await page.evaluate(() => {
    const key = "fieldlens.demo.session.v1";
    const records = JSON.parse(sessionStorage.getItem(key));
    const detection = records[0].detections[0];
    records.forEach((record, index) => {
      record.date = new Date().toISOString();
      record.sample.plot = "地块" + index + "Z".repeat(40);
      record.detections = [{ ...detection, label: "类别" + index + "A".repeat(60) }];
      record.regionReviews = [];
    });
    sessionStorage.setItem(key, JSON.stringify(records));
  });
  await page.reload();
  await page.locator("#screen-distance").selectOption("hall");
  check((await text(".screen-plots h2")).includes("前 6"), "ranking indicates the six-plot cutoff");
  check((await text(".screen-plots h2")).includes("共 12"), "ranking indicates total plot count");
  check(await page.locator(".screen-rank li").count() === 6, "ranking remains bounded");
  check((await text(".share-legend li:last-child")).includes("50%"), "six remaining categories sum to half");
  for (const width of [320, 768, 1101, 1920, 3840]) {
    await page.setViewportSize({ width, height: width === 3840 ? 2160 : 900 });
    for (const focus of [true, false]) {
      await click("#screen-focus");
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "long labels fit at " + width + " focus=" + focus);
    }
  }
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: dashboard date rollover, source changes, sticky controls, presentation recovery, plot cutoff and long labels";
}
