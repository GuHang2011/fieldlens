async (page) => {
  const base = "http://127.0.0.1:4176/";
  const failures = [], errors = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  for (const width of [390, 650, 651, 1440]) {
    const context = await page.context().browser().newContext({ viewport: { width, height: width <= 650 ? 844 : 1000 } });
    const p = await context.newPage();
    p.on("pageerror", error => errors.push(error.message));
    try {
      await p.goto(base + "?demo=1#dashboard");
      for (const theme of ["classic", "field", "dark", "sand"]) {
        if (width <= 650) await p.locator("#navigation-toggle").click();
        const navigationBefore = await p.locator("[data-view]").evaluateAll(buttons => buttons.filter(button => button.getClientRects().length).map(button => button.dataset.view));
        await p.locator("#ui-theme").selectOption(theme);
        for (const exit of ["button", "escape"]) {
          const label = `${width}/${theme}/${exit}`;
          await p.locator("#screen-focus").click();
          check(await p.locator("#screen-focus").getAttribute("aria-pressed") === "true", `presentation activates at ${label}`);
          check(await p.locator(".sidebar").isHidden(), `presentation hides the entire navigation at ${label}`);
          check(await p.locator(".topbar").isHidden(), `presentation hides the topbar at ${label}`);
          check(await p.locator(".page-footer").isHidden(), `presentation hides the application footer at ${label}`);
          check(await p.locator("#screen-focus").isVisible(), `presentation exit remains available at ${label}`);
          check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `presentation has no horizontal overflow at ${label}`);
          if (exit === "button") await p.locator("#screen-focus").click();
          else await p.keyboard.press("Escape");
          check(await p.locator("#screen-focus").getAttribute("aria-pressed") === "false", `presentation exits at ${label}`);
          check(await p.locator(".sidebar").isVisible() && await p.locator(".topbar").isVisible(), `application navigation returns at ${label}`);
          const navigationAfter = await p.locator("[data-view]").evaluateAll(buttons => buttons.filter(button => button.getClientRects().length).map(button => button.dataset.view));
          check(JSON.stringify(navigationAfter) === JSON.stringify(navigationBefore), `original navigation expansion survives at ${label}`);
          check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `restored application has no horizontal overflow at ${label}`);
          check(await p.locator("#screen-focus").evaluate(el => document.activeElement === el), `exit preserves keyboard focus at ${label}`);
        }
        await p.locator('[data-view="assistant"]').click();
        await p.locator("#helper-query").fill("报告");
        await p.locator("#helper-help-form button").click();
        check((await p.locator("#helper-help-results").textContent()).includes("导出巡检报告"), `restored navigation is usable at ${width}/${theme}`);
        await p.locator('[data-view="dashboard"]').click();
      }
    } finally { await context.close(); }
  }
  check(!errors.length, errors.join("; "));
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: presentation hides navigation/topbar/footer and restores the original usable navigation via button and Escape in four themes at 390/650/651/1440, with retained keyboard focus and no horizontal overflow";
}
