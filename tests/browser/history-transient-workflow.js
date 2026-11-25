async (page) => {
  const base = "http://127.0.0.1:4176/";
  const failures = [], errors = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  const navigate = async (p, view) => {
    const button = p.locator(`[data-view="${view}"]`);
    if (!(await button.isVisible())) await p.locator("#navigation-toggle").click();
    await button.click();
  };
  const partial = async (input, date) => {
    await input.fill(date);
    await input.focus();
    await input.press("ArrowLeft");
    await input.press("Backspace");
    if (!(await input.evaluate((el) => el.validity.badInput && !el.value)))
      throw Error("native partial date fixture did not retain incomplete segments");
  };
  for (const width of [390, 1440]) {
    const context = await page.context().browser().newContext({ viewport: { width, height: width === 390 ? 844 : 1000 } });
    const p = await context.newPage();
    p.on("pageerror", (error) => errors.push(error.message));
    try {
      await p.goto(base + "?demo=1#history");
      if (width === 390) await p.locator("#record-filter-toggle").click();
      await p.locator(".advanced-filters summary").click();
      const today = await p.evaluate(() => new Date().toLocaleDateString("sv-SE"));
      const from = p.locator("#filter-from"), to = p.locator("#filter-to");
      await from.fill(today);
      await p.locator("#record-review").selectOption("pending");
      await partial(from, today);
      await p.locator('[data-remove-filter="review"]').click();
      check(await p.locator("#record-review").inputValue() === "all", `review chip removes its own filter at ${width}`);
      check(await from.evaluate((el) => el.validity.badInput && !el.value), `removing another chip preserves unfinished start date at ${width}`);
      check(await p.locator("#filter-error").isVisible(), `date error remains visible after unrelated chip removal at ${width}`);
      for (const id of ["start-review-queue", "export-records", "report-records", "compare-records"])
        check(await p.locator("#" + id).isDisabled(), `${id} stays blocked until the visible date is corrected at ${width}`);

      await from.fill(today);
      await to.fill(today);
      await partial(from, today);
      await partial(to, today);
      await p.locator('[data-remove-filter="from"]').click();
      check(await from.evaluate((el) => !el.validity.badInput && !el.value), `removing start-date chip deliberately clears that date at ${width}`);
      check(await to.evaluate((el) => el.validity.badInput && !el.value), `removing start-date chip preserves unfinished end date at ${width}`);
      check(await p.locator("#report-records").isDisabled(), `other unfinished date still blocks reports at ${width}`);
      await from.fill(today);
      await to.fill(today);
      check(await p.locator("#filter-error").isHidden(), `correcting both dates clears the error at ${width}`);
      const downloaded = p.waitForEvent("download");
      await p.locator("#export-records").click();
      const stream = await (await downloaded).createReadStream();
      let csv = "";
      for await (const chunk of stream) csv += chunk.toString();
      check(csv.includes("演示叶片-01.svg") && !csv.includes("演示叶片-12.svg"), `corrected dates export only the requested range at ${width}`);
      await partial(from, today);
      await partial(to, today);
      await p.locator("#reset-filters").click();
      check(await from.evaluate((el) => !el.value && !el.validity.badInput) && await to.evaluate((el) => !el.value && !el.validity.badInput), `explicit reset clears both partial dates at ${width}`);
      check(await p.locator("#report-records").isEnabled(), `explicit reset restores batch actions at ${width}`);

      for (const kind of ["compare", "report"]) {
        await navigate(p, "assistant");
        await navigate(p, "history");
        const opener = p.locator(`#${kind}-records`);
        await opener.click();
        await p.locator("dialog[open] [data-close]").click();
        check(await opener.evaluate((el) => document.activeElement === el), `${kind} normal close restores its opener at ${width}`);
        await opener.click();
        if (kind === "report") await p.locator("#report-institution").fill("巡检课程");
        await p.goBack();
        await p.waitForURL((url) => url.hash === "#assistant");
        const closed = await p.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 1000 }).then(() => true, () => false);
        check(closed, `${kind} closes when browser Back leaves its history page at ${width}`);
        check(await p.locator(kind === "report" ? ".report-dialog" : "#compare-content").count() === 0, `${kind} removes stale content after leaving history at ${width}`);
        if (!closed) await p.keyboard.press("Escape");
        await p.locator("#helper-query").fill("报告");
        await p.locator("#helper-help-form button").click();
        check((await p.locator("#helper-help-results").textContent()).includes("导出巡检报告"), `destination helper remains usable after ${kind} dismissal at ${width}`);
        await p.goForward();
        await p.waitForURL((url) => url.hash === "#history");
        await opener.click();
        check(await p.locator("dialog[open]").count() === 1, `${kind} can reopen once after browser Forward at ${width}`);
        await p.keyboard.press("Escape");
      }
    } finally { await context.close(); }
  }
  check(!errors.length, errors.join("; "));
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: filter chips retain unrelated partial dates and keep batch actions blocked, correction/reset recover accurate exports, and report/comparison dialogs close on route disposal while normal close focus and browser Forward remain usable at 390/1440";
}
