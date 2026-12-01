async (page) => {
  const base = page.url().startsWith("http")
    ? new URL(".", page.url()).href
    : "http://127.0.0.1:4176/";
  const failures = [], measurements = [], errors = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  const measure = (button) => button.evaluate((el) => {
    const rgba = (value) => {
      const parts = value.match(/[\d.]+/g).map(Number);
      return [parts[0], parts[1], parts[2], parts[3] ?? 1];
    };
    const over = (front, back) => front.slice(0, 3).map(
      (channel, i) => channel * front[3] + back[i] * (1 - front[3]),
    );
    const ancestors = [];
    for (let node = el; node; node = node.parentElement) ancestors.unshift(node);
    const background = ancestors.reduce(
      (color, node) => over(rgba(getComputedStyle(node).backgroundColor), color),
      [255, 255, 255],
    );
    const color = over(rgba(getComputedStyle(el).color), background);
    const luminance = (rgb) => rgb.map((value) => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
    const light = luminance(color), dark = luminance(background);
    return {
      color, background,
      contrast: (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05),
      fontSize: getComputedStyle(el).fontSize,
    };
  });
  for (const width of [390, 1440]) {
    const context = await page.context().browser().newContext({
      viewport: { width, height: width === 390 ? 844 : 1000 },
    });
    const p = await context.newPage();
    p.on("pageerror", (error) => errors.push(error.message));
    try {
      for (const route of ["dashboard", "workspace"]) {
        await p.goto(base + "?demo=1#" + route);
        const selector = route === "dashboard"
          ? "#screen-settings [data-skin-open]"
          : ".topbar [data-skin-open]";
        const select = route === "dashboard" ? "#screen-theme" : "#ui-theme";
        const button = p.locator(selector);
        for (const theme of ["classic", "field", "dark", "sand"]) {
          const label = `${width}/${route}/${theme}`;
          await button.click();
          check(await p.locator(".skin-dialog").isVisible(), `skin chooser opens at ${label}`);
          await p.locator(`[data-skin-choice][value="${theme}"]`).check();
          check(await p.evaluate(() => document.documentElement.dataset.uiTheme) === theme, `skin applies at ${label}`);
          await p.locator("#skin-done").click();
          check(await p.locator(select).inputValue() === theme, `theme selector synchronizes at ${label}`);
          check(await button.evaluate((el) => document.activeElement === el), `chooser restores focus at ${label}`);
          for (const state of ["default", "hover", "focus"]) {
            await p.mouse.move(0, 0);
            await button.evaluate((el) => el.blur());
            if (state === "hover") await button.hover();
            if (state === "focus") {
              await p.locator(select).focus();
              await p.keyboard.press("Tab");
              check(await button.evaluate((el) => el === document.activeElement && el.matches(":focus-visible")), `keyboard focus reaches skin button at ${label}`);
            }
            // Let color transitions finish before measuring what users see.
            await p.waitForTimeout(200);
            const value = await measure(button);
            measurements.push({ width, route, theme, state, ...value });
            check(value.contrast >= 4.5, `skin button contrast ${value.contrast.toFixed(2)} < 4.5 at ${label}/${state}`);
          }
          if (route === "workspace") {
            check(await button.evaluate((el) => {
              const probe = document.createElement("span");
              probe.style.color = "var(--ui-link)";
              el.append(probe);
              const expected = getComputedStyle(probe).color;
              probe.remove();
              return getComputedStyle(el).color === expected;
            }), `ordinary-page button retains theme link color at ${label}`);
          }
          check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no horizontal overflow at ${label}`);
        }
      }
    } finally { await context.close(); }
  }
  check(!errors.length, errors.join("; "));
  if (failures.length) {
    const error = Error(failures.join("\n"));
    error.measurements = measurements;
    error.failures = failures;
    throw error;
  }
  return { result: "PASS: dashboard and workspace skin buttons remain readable and usable in four themes at 390/1440, across default/hover/keyboard focus", measurements };
}
