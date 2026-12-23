async (page) => {
  const base = "http://127.0.0.1:4176/?demo=1#";
  const failures = [];
  const check = (pass, message) => { if (!pass) failures.push(message); };
  page.on("pageerror", (error) => failures.push(error.message));
  const checked = page.locator("[data-skin-choice]:checked");
  const visibleChoice = async (step) => {
    const result = await checked.evaluate((input) => {
      const body = input.closest(".skin-body").getBoundingClientRect();
      const card = input.closest("label").getBoundingClientRect();
      return {
        value: input.value,
        focused: document.activeElement === input,
        visible: card.top >= body.top && card.bottom <= body.bottom,
      };
    });
    check(result.focused, step + " focus follows " + result.value);
    check(result.visible, step + " fully visible card " + result.value);
    return result.value;
  };

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(base + "workspace");
  await page.locator("#ui-theme").selectOption("classic");
  await page.locator(".topbar [data-skin-open]").click();
  const count = await page.locator("[data-skin-choice]").count();
  for (let i = 1; i < count; i++) {
    await page.keyboard.press("ArrowRight");
    await visibleChoice("arrow " + i);
  }
  await page.locator("#skin-reset").click();
  check(await visibleChoice("reset") === "classic", "restore classic");
  const other = await page.context().newPage();
  try {
    await other.goto(base + "workspace");
    const sync = async (theme) => {
      await other.locator("#ui-theme").selectOption(theme);
      await page.waitForFunction((id) =>
        document.querySelector("[data-skin-choice]:checked").value === id, theme);
      await page.bringToFront();
    };
    await checked.focus();
    await sync("midnight");
    await visibleChoice("cross-tab");
    await page.keyboard.press("ArrowRight");
    check(await checked.inputValue() === "system", "arrow starts at synchronized choice");
    await page.locator("#skin-done").focus();
    await sync("sand");
    check(await page.locator("#skin-done").evaluate(el => el === document.activeElement),
      "cross-tab updates preserve footer focus");
  } finally {
    await other.close();
  }
  await page.setViewportSize({ width: 1420, height: 900 });
  await page.locator('[data-skin-choice][value="midnight"]').check();
  for (const [width, height] of [[320, 568], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await visibleChoice("resize " + width);
  }
  await page.locator("#skin-done").click();

  await page.setViewportSize({ width: 1420, height: 900 });
  await page.goto(base + "dashboard");
  await page.locator("#screen-focus").click();
  await page.locator("#screen-settings-toggle").click();
  const opener = page.locator("#screen-settings [data-skin-open]");
  await opener.click();
  await page.keyboard.press("Escape");
  check(await opener.evaluate(el => el === document.activeElement),
    "Escape leaves presentation active and restores opener focus");
  check(await page.locator("#screen-focus").getAttribute("aria-pressed") === "true",
    "Escape closes only the dialog");
  await page.locator("#screen-fullscreen").click();
  await page.waitForFunction(() => !!document.fullscreenElement);
  await opener.click();
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.body.classList.contains("screen-presenting"));
  await visibleChoice("fullscreen exit");
  await page.keyboard.press("Escape");
  check(await opener.evaluate(el => el === document.activeElement),
    "focus returns to dashboard after leaving fullscreen");
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: theme keyboard navigation, reset, cross-tab focus, resize and dashboard fullscreen exit";
}
