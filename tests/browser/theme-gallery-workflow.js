async (page) => {
  const base = "http://127.0.0.1:4176/";
  const added = ["lake", "clay", "midnight", "orchid"];
  const failures = [];
  const check = (pass, message) => { if (!pass) failures.push(message); };
  page.on("pageerror", error => failures.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "#workspace");
  await page.locator("#sample-top").click();
  const draft = "巡检草稿，保留原图与输入";
  await page.locator("#inspection-note").fill(draft);
  const image = await page.locator("#specimen").getAttribute("src");
  const open = page.locator(".topbar [data-skin-open]");
  const select = page.locator("#ui-theme");
  const selected = () => page.locator("[data-skin-choice]:checked").inputValue();
  await open.focus();
  await page.keyboard.press("Enter");
  await page.locator(".skin-dialog").waitFor();
  const options = await page.locator("[data-skin-choice]").evaluateAll(nodes => nodes.map(n => n.value));
  for (const id of ["classic", "field", "dark", "sand", "system", ...added])
    check(options.includes(id), "missing picker choice " + id);
  await page.locator("[data-skin-choice]:checked").focus();
  const previous = await selected();
  await page.keyboard.press("ArrowRight");
  check(await selected() !== previous && await select.inputValue() === await selected(), "arrow-key preview synchronizes the selector");
  await page.keyboard.press("Escape");
  check(await open.evaluate(el => document.activeElement === el), "Escape restores picker focus");
  await open.click();
  const palettes = new Set();
  for (const theme of added) {
    await page.locator(`[data-skin-choice][value="${theme}"]`).check();
    const isDark = theme === "midnight";
    const root = page.locator("html");
    check(await root.getAttribute("data-ui-theme") === theme, "live preview " + theme);
    check(await root.evaluate(el => el.dataset.tone === "dark") === isDark, "dark surfaces " + theme);
    check(await select.inputValue() === theme, "selector follows picker " + theme);
    check(await page.locator("#inspection-note").inputValue() === draft, "draft survives " + theme);
    check(await page.locator("#specimen").getAttribute("src") === image, "image survives " + theme);
    const palette = el => {
      const style = getComputedStyle(el);
      return ["--ui-page", "--ui-accent", "--ui-surface"].map(name => style.getPropertyValue(name)).join("/");
    };
    const actual = await root.evaluate(palette);
    const preview = page.locator(`.skin-preview[data-palette="${theme}"]`).first();
    check(await preview.isVisible() && await preview.evaluate(palette) === actual, "preview colors match " + theme);
    palettes.add(actual);
  }
  check(palettes.size === added.length, "each new theme renders its own palette");
  for (const [width, height] of [[320, 568], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.locator(".skin-dialog").evaluate(dialog => {
      const box = dialog.getBoundingClientRect();
      return box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1 &&
        [dialog, dialog.querySelector(".skin-body")].every(el => el.scrollWidth <= el.clientWidth + 1);
    });
    check(fits, "picker fits " + width);
  }
  await page.locator("#skin-done").click();
  await page.reload();
  check(await select.inputValue() === added.at(-1), "new preference survives reload");

  // Resolve CSS Color 4 values and translucent layers in the browser's sRGB canvas.
  const inspect = async () => {
    await Promise.all(document.getAnimations()
      .filter(a => a.effect?.getTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => {})));
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    function luminance() {
      const pixel = ctx.getImageData(0, 0, 1, 1).data;
      return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
        const c = pixel[i] / 255;
        return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      }, 0);
    }
    const paint = color => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
    };
    const ratios = [];
    for (const selector of [".home-button", ".home-intro", ".page-heading p", ".field-label",
      ".button.primary:not(:disabled)", "[data-skin-open]", "#screen-settings [data-skin-open]",
      "#records-table td", ".helper-quick .button"]) {
      const el = [...document.querySelectorAll(selector)].find(e => e.getClientRects().length);
      if (!el) continue;
      const layers = [];
      for (let node = el; node; node = node.parentElement)
        layers.unshift(getComputedStyle(node).backgroundColor);
      paint("white");
      layers.forEach(paint);
      const bg = luminance();
      paint(getComputedStyle(el).color);
      const fg = luminance();
      ratios.push([selector, (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)]);
    }
    return { ratios, overflow: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.uiTheme };
  };
  let layouts = 0, samples = 0;
  for (const route of ["home", "workspace", "history", "dashboard", "assistant", "demo", "guide", "login", "about"]) {
    await page.goto(base + "?demo=1#" + route);
    await page.locator("#main :is(h1,h2):visible").first().waitFor();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
      await page.mouse.move(0, 0);
      for (const theme of added) {
        await page.locator(route === "home" ? "#home-theme" : "#ui-theme").selectOption(theme);
        const result = await page.evaluate(inspect);
        const label = `${route}/${theme}/${width}`;
        check(result.theme === theme && result.overflow <= 1, `layout ${label} (+${result.overflow}px)`);
        for (const [selector, ratio] of result.ratios)
          check(ratio >= 4.5, `${label} ${selector} contrast ${ratio.toFixed(2)}`);
        samples += result.ratios.length;
        layouts++;
      }
    }
  }
  await page.goto(base + "?demo=1#workspace");
  await open.click();
  await page.locator("#skin-reset").click();
  check(await selected() === "classic", "reset restores default");
  await page.locator("#skin-done").click();
  await page.reload();
  check(await select.inputValue() === "classic", "reset persists");
  if (failures.length) throw Error(failures.join("\n"));
  return `PASS: picker preview, keyboard, draft retention, persistence and reset, ${layouts} themed layouts and ${samples} contrast checks`;
}
