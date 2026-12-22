// Run with Node.js and Playwright (Chromium). No external requests or Telegram account.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 375, height: 720}, isMobile: true, hasTouch: true});
    const errors = [];
    page.on("pageerror", err => errors.push(String(err)));
    await page.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.host !== "test.invalid" || u.pathname.startsWith("/promo.")) return route.abort();
      return route.fulfill({path: path.join(__dirname, "..", u.pathname === "/" ? "index.html" : u.pathname)});
    });
    await page.addInitScript(() => {
      window.links = [];
      window.queue = [];
      window.closedCount = 0;
      Object.defineProperty(navigator, "clipboard", {value: {
        readText: () => new Promise(resolve => window.queue.push(resolve)),
        writeText: async value => { window.copied = value; }
      }});
      window.Telegram = {WebApp: {
        initData: "mock", initDataUnsafe: {user: {language_code: "en"}}, platform: "ios",
        ready() {}, expand() {}, isVersionAtLeast: () => true,
        openTelegramLink: link => window.links.push(link), close: () => window.closedCount++,
        CloudStorage: {getItem: (key, callback) => { window.respond = callback; }, setItem() {}}
      }};
    });
    const url = page.locator("#url");
    const submit = () => page.evaluate(() => document.querySelector("#form").requestSubmit());
    const clickPaste = () => page.locator("#paste").click();
    const getLinks = () => page.evaluate(() => window.links);
    const base = "https://test.invalid/";
    const video = "https://vt.tiktok.com/ZSGvEJH1u/";
    await page.goto(base);
    await page.selectOption("#lang", "uk");
    await page.evaluate(() => respond(null, "en"));
    assert.equal(await page.getAttribute("html", "lang"), "uk");
    await url.fill("https://youtu.be/AbCdef01234");
    await clickPaste();
    await submit();
    assert.deepEqual(await getLinks(), []);
    await page.evaluate(v => queue.shift()(v), video);
    await page.locator(".go").click();
    await submit();
    assert.deepEqual(await getLinks(), ["https://t.me/dubbot_ai?start=dv1_t_ZSGvEJH1u"]);
    await page.waitForSelector("#manual", {timeout: 3500});
    assert.equal(await page.evaluate(() => window.closedCount), 0);
    assert.equal(await page.inputValue("#outgoing"), video + " #app");
    await clickPaste();
    await url.fill("https://vimeo.com/123");
    await page.evaluate(v => queue.shift()(v), video);
    assert.equal(await url.inputValue(), "https://vimeo.com/123");
    await clickPaste();
    await clickPaste();
    await page.evaluate(v => { queue.pop()(v); queue.pop()("https://vimeo.com/234"); }, video);
    assert.equal(await url.inputValue(), video);
    await clickPaste();
    await page.evaluate(() => queue.shift()(""));
    assert.equal(await url.inputValue(), video);
    assert.equal(await page.locator("#paste").isVisible(), true);
    const long = "https://vimeo.com/123?".padEnd(2000, "x");
    await clickPaste();
    await page.evaluate(v => queue.shift()(v), long + "x");
    await submit();
    assert.equal((await getLinks()).length, 1);
    assert.equal((await url.inputValue()).length, 2001);
    assert.match(await page.textContent("#msg"), /2 000/);
    await url.fill(long);
    await submit();
    await page.click("#copy");
    assert.equal(await page.evaluate(() => window.copied), long + " #app");
    await page.goto(base + "?src=Ads_edu1");
    const cases = [
      [video, "dv1_t_ZSGvEJH1u_ads_edu1"],
      ["Watch (https://vm.tiktok.com/ZSGvEJH1u/).", "dv1_m_ZSGvEJH1u_ads_edu1"],
      ["https://www.youtube.com/watch?list=XYZ&v=AbCdef01_-4", "dv1_y_AbCdef01_-4_ads_edu1"],
      ["youtu.be/AbCdef01_-4", "dv1_y_AbCdef01_-4_ads_edu1"],
      ["https://vimeo.com/123", "dv1_u_" + Buffer.from("ads_edu1 vimeo.com/123").toString("base64url")]
    ];
    for (const [value, payload] of cases) {
      await url.fill(value);
      await submit();
      assert.equal((await getLinks()).at(-1), "https://t.me/dubbot_ai?start=" + payload);
    }
    await page.evaluate(() => { Telegram.WebApp.openTelegramLink = () => { throw Error("offline"); }; });
    await url.fill(video);
    await submit();
    assert.equal(await page.inputValue("#outgoing"), video + " #app_ads_edu1");
    await page.setViewportSize({width: 320, height: 660});
    const languages = await page.locator("#lang option").evaluateAll(opts => opts.map(x => x.value));
    assert.equal(languages.length, 13);
    for (const code of languages) {
      await page.selectOption("#lang", code);
      assert.ok((await page.textContent("#manualHint")).length > 10);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    assert.deepEqual(errors, []);
    console.log("PASS: handoff, campaign, clipboard races, manual fallback, URL length, 13 languages");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
