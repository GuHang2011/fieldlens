async (page) => {
  const { pathToFileURL } = await import("node:url");
  const { resolve } = await import("node:path");
  const { installCameraFixture } = await import(
    pathToFileURL(resolve("tests/browser/camera-fixture.js")).href
  );
  await installCameraFixture(page);
  const check = (pass, message) => {
    if (!pass) throw Error(message);
  };
  const phase = (name) =>
    page.locator(`.camera-dialog[data-phase="${name}"]`).waitFor();
  async function visibleInBody(selector) {
    return page.locator(selector).evaluate((node) => {
      const box = node.getBoundingClientRect();
      const body = document.querySelector(".camera-body").getBoundingClientRect();
      return (
        box.height > 0 &&
        box.top >= body.top &&
        box.bottom <= body.bottom &&
        box.left >= body.left &&
        box.right <= body.right
      );
    });
  }
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("http://127.0.0.1:4176/#workspace");
  await page.locator("#camera-open").click();
  await phase("ready");
  for (const [width, height] of [[568, 320], [667, 375], [844, 390], [320, 568]]) {
    await page.setViewportSize({ width, height });
    check(
      (await visibleInBody(".camera-stage")) &&
        (await visibleInBody("#camera-status")),
      `the viewfinder and instructions fit without scrolling at ${width}×${height}`,
    );
  }

  await page.locator("#camera-device").selectOption("front-test");
  await phase("ready");
  await page.evaluate(() => {
    navigator.mediaDevices.enumerateDevices = async () => {
      throw Error("No device list");
    };
    const track = cameraTest.streams.at(-1).getVideoTracks()[0];
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await phase("error");
  await page.locator("#camera-retry").click();
  await phase("ready");
  check(
    await page.evaluate(() => {
      const device = document.querySelector("#camera-device");
      const track = cameraTest.streams.at(-1).getVideoTracks()[0];
      return (
        track.getSettings().deviceId === "rear-test" &&
        device.disabled &&
        device.value === "" &&
        device.options.length === 1
      );
    }),
    "retry must not display the disconnected front camera for a rear stream",
  );

  await page.setViewportSize({ width: 568, height: 320 });
  await page.locator("#camera-shutter").click();
  await phase("review");
  const photo = page.locator("#camera-photo");
  await photo.evaluate((image) => image.decode());
  check(await visibleInBody("#camera-photo"), "photo fits in landscape");
  const original = await photo.getAttribute("src");
  const picker = page.waitForEvent("filechooser");
  await page.locator("#camera-fallback").click();
  await picker;
  await page.locator("#camera-native-file").dispatchEvent("cancel");
  check(
    (await page.locator("#camera-use").isVisible()) &&
      (await page.locator("#camera-use").isEnabled()) &&
      (await photo.getAttribute("src")) === original,
    "cancelling the picker must leave the original shot usable",
  );
  await page.locator("#camera-use").click();
  await page.waitForFunction(() =>
    document.querySelector("#file-name")?.textContent.startsWith("fieldlens-photo-"),
  );
  check(
    await page.evaluate(() =>
      cameraTest.streams.every((s) =>
        s.getTracks().every((track) => track.readyState === "ended"),
      ),
    ),
    "using the preserved photo leaves no active camera stream",
  );

  await page.evaluate(() => (cameraTest.mode = "denied"));
  await page.locator("#camera-open").click();
  await phase("error");
  for (const [width, height] of [[568, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    check(
      (await visibleInBody("#camera-status")) &&
        (await visibleInBody("#camera-fallback")),
      "permission error and fallback action must be visible together",
    );
  }
  await page.locator("#camera-close").click();
  return "PASS: camera recovery, cancelled native picker and short-screen framing";
}
