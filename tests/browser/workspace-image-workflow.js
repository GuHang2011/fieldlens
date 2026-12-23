async (page) => {
  const failures = [];
  const check = (value, label) => { if (!value) failures.push(label); };
  page.on("pageerror", (error) => failures.push(error.message));
  const base = "http://127.0.0.1:4176/";
  const png = async () => {
    const pending = page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
    await page.locator("#export-image").click();
    const download = await pending;
    if (!download) return null;
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const center = ctx.getImageData(Math.floor(image.width / 2), Math.floor((image.height - 60) / 2), 1, 1).data;
      return [image.width, image.height, ...center];
    }, Buffer.concat(chunks).toString("base64"));
  };

  await page.route("**/specimen.svg", (route) => route.abort());
  for (const [route, selector] of [["demo", ".demo-intro img"], ["login", ".login-specimen img"], ["workspace", "#specimen"]]) {
    await page.goto(base + "#" + route);
    if (route === "workspace") await page.locator("#sample-top").click();
    check(await page.locator(selector).evaluate(async (img) => {
      await img.decode().catch(() => {});
      return img.naturalWidth === 1000 && img.naturalHeight === 680;
    }), route + " needs a separate image request");
  }
  const demo = await png();
  check(demo?.[0] === 1000 && demo[1] === 740, "sample PNG unavailable without external SVG");
  await page.goto(base + "?demo=1#workspace");
  await page.locator("#result-count").waitFor();
  check(await page.locator("#specimen").count() === 1 && await page.locator(".detection-box").count() === 3,
    "direct demo link should open the same sample as the home demo button");
  await page.locator("#specimen").evaluate((img) => img.decode());
  const readableLabels = () => page.locator(".detection-box text").evaluateAll((labels) =>
    labels.length === 3 && labels.every((label) => {
      const { a, d } = label.getScreenCTM();
      const size = parseFloat(getComputedStyle(label).fontSize) * d;
      return size >= 14 && size <= 18 && Math.abs(a - d) < 0.01;
    }));
  for (const width of [1440, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.locator("#zoom-fit").click();
    check(await readableLabels(), width + "px, labels readable at fit");
    for (let i = 0; i < 8; i++) await page.locator("#zoom-in").click();
    check(await readableLabels(), width + "px, labels readable when zoomed");
    for (const i of [1, 2, 0]) {
      await page.locator(`[data-result="${i}"]`).click();
      check(await page.locator(".detection-box.selected rect").evaluate((rect) => {
        const stage = document.querySelector("#dropzone").getBoundingClientRect();
        const box = rect.getBoundingClientRect();
        return box.x + box.width / 2 > stage.left && box.x + box.width / 2 < stage.right &&
          box.y + box.height / 2 > stage.top && box.y + box.height / 2 < stage.bottom;
      }), width + "px, selected box " + i + " outside zoomed preview");
    }
    check(await page.locator("#zoom-value").textContent() === "300%", "selection reset zoom");
  }

  await page.locator("#reset-image").click();
  await page.locator('[data-view="history"]').click();
  await page.locator('[data-view="history"][aria-current="page"]').waitFor();
  await page.locator('[data-view="workspace"]').click();
  await page.locator("#file-input").waitFor({ state: "attached" });
  check(await page.locator("#empty-upload").isVisible(), "cleared sample stays cleared after navigation");
  await page.goto(base + "#workspace");
  await page.locator("#file-input").waitFor({ state: "attached" });
  check(await page.locator("#empty-upload").isVisible(), "personal workspace should not preload a demo");
  await page.unroute("**/specimen.svg");
  await page.route("**/api/health", (route) => route.fulfill({ json: { ready: true, model: "fixture" } }));
  await page.route("**/api/detect", (route) => route.fulfill({ json: { detections: [], model: "fixture" } }));
  await page.goto("http://127.0.0.1:5176/#workspace");
  for (const [width, height] of [[6000, 1], [1, 6000], [127, 95]]) {
    const data = await page.evaluate(([w, h]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#dc2010";
      ctx.fillRect(0, 0, w, h);
      return canvas.toDataURL().split(",")[1];
    }, [width, height]);
    const name = width + "x" + height + ".png";
    await page.locator("#file-input").setInputFiles({ name, mimeType: "image/png", buffer: Buffer.from(data, "base64") });
    await page.waitForFunction((file) => document.querySelector("#file-name").textContent === file, name);
    await page.locator("#detect").click();
    const result = await png();
    check(result?.[0] === Math.max(320, Math.min(width, 2560)) && result[1] === Math.min(height, 2560) + 60 &&
      result.slice(2).join() === "220,32,16,255", name + " PNG lost source pixels " + result);
  }
  if (failures.length) throw Error(failures.join(" / "));
  return "PASS: direct demo, sample preview and PNG without network SVG, readable labels and zoomed regions on desktop and mobile, tall/wide/small PNG source pixels";
}
