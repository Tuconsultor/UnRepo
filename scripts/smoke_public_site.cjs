#!/usr/bin/env node
"use strict";
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const BASE = (process.env.NEXUS_BASE_URL || "https://tuconsultor.github.io/UnRepo/").replace(/\/?$/, "/");
const REPORT = "artifacts/browser-smoke";
const MIN_RESOURCES = Number(process.env.NEXUS_MIN_RESOURCES || 375);
const MIN_REPOS = Number(process.env.NEXUS_MIN_REPOS || 267);
const PREVIEW_MODE = process.env.NEXUS_PREVIEW === "1";
// Check stable destinations in the candidate and after public byte parity.
const REVIEWED_PROJECTS = [
  ["WhatsApp OSINT", "kinghacker0/WhatsApp-OSINT"],
  ["Blackbird", "antoniaci/blackbird"],
  ["Maigret", "soxoj/maigret"],
  ["SpiderFoot", "smicallef/spiderfoot"],
  ["theHarvester", "laramies/theHarvester"],
  ["Shodan Python", "achillean/shodan-python"],
  ["Agency Agents", "msitarzewski/agency-agents"],
  ["Wshobson Agents", "wshobson/agents"],
  ["Anthropic Knowledge Work Plugins", "anthropics/knowledge-work-plugins"],
  ["Claude Quickstarts", "anthropics/claude-quickstarts"],
  ["Addy Osmani Agent Skills", "addyosmani/agent-skills"],
  ["find-skills", "vercel-labs/skills"],
  ["yt-dlp", "yt-dlp/yt-dlp"],
  ["AutoClip", "zhouxiaoka/autoclip"],
  ["Chrome DevTools MCP", "ChromeDevTools/chrome-devtools-mcp"],
  ["Cua Driver", "trycua/cua"],
  ["memory-curator", "Rick-newbit/memory-curator"],
  ["Muse Video", "LuoJiangYong/muse-video-skill"],
  ["MediaMTX", "bluenviron/mediamtx"],
  ["Awesome Prompt Engineering", "promptslab/Awesome-Prompt-Engineering"],
  ["Rizin", "https://rizin.re/"]
].map(([query, repo]) => [query, repo.startsWith("https://") ? repo : "https://github.com/" + repo]);
const ACCESS_NOTICES = [
  ["Collapse OS", "https://collapseos.org/why.html", "ensayo completo"],
  ["ST04-014", "https://www.cisa.gov/tips/st04-014", "URL vigente"],
  ["Microcorruption", "https://microcorruption.com/", "texto legible"],
  ["TASVideos", "https://tasvideos.org/ES/WelcomeToTASVideos", "acceso directo"]
];
const PREVIEW_COHORT = [
  ["cantools", "https://github.com/cantools/cantools"],
  ["evcc", "https://github.com/evcc-io/evcc"],
  ["Zigbee2MQTT", "https://github.com/Koenkk/zigbee2mqtt"],
  ["fq", "https://github.com/wader/fq"],
  ["Legacy Update", "https://github.com/LegacyUpdate/LegacyUpdate"]
];
const NEW_REPOS = [
  "diggerhq/opencomputer", "ysunyang4/nexus", "facebookresearch/demucs",
  "facebookresearch/audiocraft", "swivid/f5-tts", "audacity/audacity",
  "kde/kdenlive", "olive-editor/olive", "breakthrough/pyscenedetect",
  "zulko/moviepy", "subtitleedit/subtitleedit", "k4yt3x/video2x",
  "handbrake/handbrake", "obsproject/obs-studio"
];
async function retry(fn, label, attempts = 8, delayMs = 15000) {
  let problem;
  for (let n = 1; n <= attempts; n++) {
    try { return await fn(); }
    catch (e) {
      problem = e;
      console.warn(label + " attempt " + n + "/" + attempts + ": " + e.message);
      if (n < attempts) await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  throw new Error(label + ": " + problem.message);
}
(async () => {
  fs.mkdirSync(REPORT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "es-MX" });
  const jsErrors = [];
  page.on("pageerror", e => jsErrors.push(e.message));
  try {
    await retry(async () => {
      const response = await page.goto(BASE + "?audit=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 30000 });
      assert.equal(response && response.status(), 200, "Site did not return HTTP 200");
      await page.waitForFunction(min => Number(document.querySelector("#totalStat")?.textContent) >= min, MIN_RESOURCES, {timeout: 12000});
      assert.ok(await page.locator("#catalog > *").count() > 0, "Catalog has no rendered cards");
      for (const category of ["sound", "editing", "delivery"]) {
        assert.equal(await page.locator('#category option[value="' + category + '"]').count(), 1);
      }
    }, "Live homepage");
    console.log("PASS homepage: " + MIN_RESOURCES + "+ resources, filter controls and rendered cards");

    // A pull request must prove its proposed changes work in a real browser,
    // not just prove that the already deployed public site still works.
    if (PREVIEW_MODE) {
      // Stage 1 UX invariants: the search must precede all five unchanged guide/lab blocks.
      const discovery = await page.evaluate(() => {
        const pos = selector => {
          const node = document.querySelector(selector);
          return node ? node.getBoundingClientRect().top + window.scrollY : NaN;
        };
        return {
          resources: Number(document.querySelector("#totalStat").textContent),
          searchTop: pos(".search-panel"),
          guideTop: pos(".knowledge-hub"),
          resultsTop: pos('#resultsTitle'),
          guideCount: document.querySelectorAll(".knowledge-hub > .resilience-banner").length,
          filterOpen: document.querySelector("#advancedFilters").open,
        };
      });
      const shadow = JSON.parse(fs.readFileSync("data/catalog.json", "utf8"));
      const lab = await page.request.get(BASE+"data/intelligence/latest.json");
      assert.equal(lab.status(),200);
      assert.deepEqual(await lab.json(),JSON.parse(fs.readFileSync("data/intelligence/latest.json","utf8")));
      assert.ok(Array.isArray(shadow.resources) && shadow.resources.length >= MIN_RESOURCES, "Versioned catalog missing or below baseline");
      assert.equal(shadow.resource_count, shadow.resources.length, "Versioned count mismatch");
      assert.equal(discovery.resources, shadow.resources.length, "Stage 1 modified the complete catalog");
      const actualInventory = await page.evaluate(() => resources.map(r => ({title:r.title, url:r.url, desc:r.desc, category:r.category, tag:r.tag})));
      assert.deepEqual(actualInventory, shadow.resources.map(r => ({title:r.title,url:r.id,desc:r.description,category:r.category,tag:r.tags[0]})), "Browser catalog differs from versioned inventory");
      assert.equal(discovery.guideCount, 5, "Guide and laboratory links were lost");
      assert.ok(discovery.searchTop < discovery.guideTop && discovery.guideTop < discovery.resultsTop,
        "Discovery-first visual ordering failed");
      assert.equal(discovery.filterOpen, true, "Desktop advanced filters must remain visible");
      console.log("PASS Stage 1 desktop hierarchy, catalog preservation and five guide blocks");
      // Stage 2: each card keeps complete factual copy, source URL and advisories.
      const integrity = await page.evaluate(() => {
        const failures = [];
        const links = new Set();
        for (const item of resources) {
          const rendered = card(item);
          const meta = metadataFor(item);
          const val = (selector) => rendered.querySelector(selector)?.textContent || "";
          const permalink = rendered.querySelector(".nx-permalink")?.href;
          if (!permalink || !/#ficha=[0-9a-f]{8}$/.test(permalink) || links.has(permalink)
              || !rendered.querySelector(".nx-copy-reference")) failures.push(item.url + ": reference");
          links.add(permalink);
          if (meta.sharing && !val(".nx-reference").includes(meta.sharing.guidance)) failures.push(item.url + ": guidance");
          if (val("h3") !== item.title) failures.push(item.url + ": title");
          if (val(".resource-desc") !== (item.desc || "Recurso disponible en su sitio original.")) failures.push(item.url + ": description");
          if (rendered.querySelector("a.external")?.getAttribute("href") !== (meta.destination || item.url)) failures.push(item.url + ": destination");
          if (meta.estimated || !meta.example || !val(".doc-example").includes(meta.example)) failures.push(item.url + ": example");
          if (!val(".doc-state").includes(meta.reviewed || "pendiente")) failures.push(item.url + ": review");
          if (meta.document && rendered.querySelector(".doc-evidence")?.getAttribute("href") !== meta.document) failures.push(item.url + ": evidence");
          if (val(".resource-caution") !== "Precaución: " + meta.caution) failures.push(item.url + ": caution");
          if (!val(".card-type") || !val(".card-details-toggle").includes("precauciones")) failures.push(item.url + ": discoverability");
          if (rendered.querySelectorAll(".resource-facts-primary .fact").length !== 2) failures.push(item.url + ": primary facts");
          const primary = val(".resource-facts-primary");
          if (!primary.includes("Nivel") || !primary.includes(meta.level) ||
              !primary.includes("Licencia") || !primary.includes(meta.license)) failures.push(item.url + ": level/license");
          if (rendered.querySelector(".card-details")?.open) failures.push(item.url + ": disclosure initial state");
        }
        return {total: resources.length, failures: failures.slice(0,12), failuresCount: failures.length};
      });
      assert.equal(integrity.total, shadow.resources.length, "Stage 2 catalog count changed");
      assert.deepEqual(integrity.failures, [], "Stage 2 card invariants failed: " + integrity.failuresCount);
      assert.equal(integrity.failuresCount, 0, "Stage 2 contains altered resource content");
      for (const [query, count] of [["SatNOGS", 1], ["__ARGOS_NO_MATCH__", 0]]) {
        await page.locator("#search").fill(query);
        await page.waitForFunction(n => document.querySelectorAll("#catalog article").length === n, count);
        const more = page.locator("#loadMore");
        assert.ok(await more.isHidden() && await more.isDisabled(), "Pagination must end for " + query);
        assert.ok(!(await more.textContent()).includes("-"), "Negative remaining count");
      }
      await page.locator("#search").fill("");
      await page.waitForFunction(() => document.querySelectorAll("#catalog article").length >= 24);
      assert.ok(await page.locator("#loadMore").isVisible());
      assert.ok(await page.locator("#catalog .card .card-details").count() >= 24, "Cards lack semantic disclosure");
      await page.locator("#catalog .card .card-details summary").first().click();
      assert.equal(await page.locator("#catalog .card .card-details").first().evaluate(el => el.open), true,
        "Stage 2 details cannot be opened");
      assert.ok(await page.locator("#catalog .card .resource-caution").first().isVisible(),
        "Stage 2 caution inaccessible after disclosure");
      await page.locator("#catalog .card .card-details summary").first().press("Enter");
      assert.equal(await page.locator("#catalog .card .card-details").first().evaluate(el => el.open), false,
        "Stage 2 disclosure cannot be closed with keyboard");
      for (const width of [320, 375, 768, 1024, 1440]) {
        await page.setViewportSize({width, height:900});
        const geometry = await page.evaluate(() => ({
          documentWidth:document.documentElement.scrollWidth,
          viewportWidth:window.innerWidth,
          cardWidth:document.querySelector("#catalog .card").getBoundingClientRect().width,
          cardScrollWidth:document.querySelector("#catalog .card").scrollWidth,
          intelligencePosition:getComputedStyle(document.querySelector(".intelligence-cta")).position,
          intelligenceRight:document.querySelector(".intelligence-cta").getBoundingClientRect().right
        }));
        assert.ok(geometry.documentWidth <= geometry.viewportWidth + 2,
          "Stage 2 horizontal overflow at " + width + "px: " + JSON.stringify(geometry));
        assert.ok(geometry.cardScrollWidth <= geometry.cardWidth + 2,
          "Stage 2 card content overflow at " + width + "px: " + JSON.stringify(geometry));
        assert.notEqual(geometry.intelligencePosition, "fixed",
          "Intelligence Lab still obstructs cards at " + width + "px");
        assert.ok(geometry.intelligenceRight <= geometry.viewportWidth + 2,
          "Intelligence Lab link falls outside viewport at " + width + "px");
        await page.locator("#catalog .card").first().screenshot({path: REPORT + "/stage2-card-" + width + ".png"});
      }
      await page.setViewportSize({width:1280, height:800});
      console.log("PASS Stage 2 cards: " + integrity.total + "/" + shadow.resources.length + " titles, descriptions, licenses, sources and cautions; disclosure + 5 widths");
      // Native UX: verify actual interactions, not just DOM presence.
      if (await page.locator("#nxCommandOpen").count()) {
        await page.locator("#search").focus();
        await page.keyboard.press("Control+k");
        await page.locator("#nxCommand").waitFor({state:"visible"});
        assert.equal(await page.locator("#nxCommandInput").evaluate(el => el === document.activeElement),true);
        await page.keyboard.press("ArrowDown");
        assert.equal(await page.locator("#nxCommandList button").first().evaluate(el => el === document.activeElement),true);
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("Escape");
        await page.locator("#nxCommand").waitFor({state:"hidden"});
        assert.equal(await page.locator("#search").evaluate(el => el === document.activeElement),true,"Command focus not restored");
        await page.locator("#nxCommandOpen").click();
        await page.locator("#nxCommandInput").fill("AudioCraft");
        await page.locator("#nxCommandList button").filter({hasText:"AudioCraft"}).first().click();
        assert.equal(await page.locator("#search").inputValue(),"AudioCraft");
        assert.ok((await page.locator("#catalog").textContent()).includes("AudioCraft"));
        await page.locator("#clearFilters").click();
        await page.locator("#catalog .card .card-details summary").first().click();
        await page.locator("#catalog .card .favorite").first().click();
        assert.ok((await page.locator("#nxToast").textContent()).includes("Guardado"));
        assert.equal(await page.locator("#catalog .card .card-details").first().evaluate(el=>el.open),true);
        assert.equal(await page.locator("#catalog .card .favorite").first().evaluate(el=>el===document.activeElement),true);
        await page.locator("#catalog .card .favorite").first().click();
        await page.locator("#catalog .card .card-details summary").first().click();
        await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:new URL(BASE).origin});
        const firstUrl=await page.locator("#catalog .card a.external").first().getAttribute("href");
        await page.locator("#catalog .card .nx-copy").first().click();
        await page.waitForFunction(()=>document.querySelector("#nxToast").textContent.includes("copiado"));
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),firstUrl);
        await page.emulateMedia({reducedMotion:"reduce"});
        await page.locator("#sort").selectOption("name");
        assert.equal(await page.locator("#catalog .card").first().evaluate(el=>el.getAnimations().length),0,"Reduced motion not respected");
        await page.locator("#sort").selectOption("original");
        await page.emulateMedia({reducedMotion:"no-preference"});
        console.log("PASS Native UX: shortcut, keyboard, focus, search, favorite feedback, disclosure, real clipboard and reduced motion");
      }
      for (const [query, canonicalUrl] of PREVIEW_COHORT) {
        await page.locator("#search").fill(query);
        const links = await page.locator("#catalog .card a.external").evaluateAll(
          anchors => anchors.map(anchor => anchor.href)
        );
        assert.ok(links.includes(canonicalUrl), "Preview search omitted " + canonicalUrl);
      }
      await page.locator("#clearFilters").click();
      console.log("PASS proposed cohort: five independently reviewed cards are searchable and link to sources");
      // OSINT Lab must be functional in PR preview, not merely present in HTML.
      assert.equal(await page.locator('#category option[value="osint"]').count(), 1);
      assert.equal(await page.locator("#osintLabOpen").count(), 1);
      await page.locator("#osintLabOpen").click();
      assert.equal(await page.locator("#category").inputValue(), "osint", "OSINT Lab entrypoint did not select the category");
      const osintUrls = await page.locator("#catalog .card a.external").evaluateAll(
        anchors => anchors.map(a => a.href)
      );
      const expectedOsint = [
        "https://github.com/tyrasd/overpass-turbo",
        "https://github.com/smicallef/spiderfoot",
        "https://github.com/exiftool/exiftool",
        "https://github.com/kinghacker0/WhatsApp-OSINT",
        "https://github.com/antoniaci/blackbird",
        "https://github.com/laramies/theHarvester",
        "https://github.com/achillean/shodan-python"
      ];
      assert.deepEqual(osintUrls.slice().sort(), expectedOsint.slice().sort(), "OSINT category cards or canonical destinations differ");
      await page.locator("#search").fill("ExifTool");
      assert.equal(await page.locator("#catalog .card").count(), 1, "OSINT search did not narrow the results");
      assert.ok((await page.locator("#catalog").textContent()).includes("ExifTool"));
      await page.locator("#clearFilters").click();
      console.log("PASS OSINT Lab: visible entrypoint, " + expectedOsint.length + " cards, canonical links and working search/filter");

      // Open Silicon Lab is verified against the proposed PR build, not production.
      assert.equal(await page.locator('#category option[value="silicon"]').count(), 1, "Missing silicon category");
      assert.equal(await page.locator("#siliconLabOpen").count(), 1, "Missing silicon entrypoint");
      await page.locator("#category").selectOption("silicon");
      const siliconUrls = await page.locator("#catalog .card a.external").evaluateAll(
        anchors => anchors.map(anchor => anchor.href)
      );
      const expectedSilicon = [
        "https://github.com/YosysHQ/yosys",
        "https://github.com/librelane/librelane",
        "https://github.com/The-OpenROAD-Project/OpenROAD",
        "https://www.tinytapeout.com/",
        "https://github.com/newaetech/chipwhisperer"
      ];
      assert.deepEqual(siliconUrls.slice().sort(), expectedSilicon.slice().sort(), "Silicon links or cards differ");
      await page.locator("#search").fill("Yosys");
      assert.equal(await page.locator("#catalog .card").count(), 1, "Silicon search must return a single matching card");
      await page.locator("#clearFilters").click();
      const siliconGuide = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "es-MX" });
      const guideResponse = await siliconGuide.goto(BASE + "silicon-lab.html", { waitUntil: "domcontentloaded" });
      assert.equal(guideResponse && guideResponse.status(), 200, "Silicon Lab guide failed HTTP");
      assert.ok((await siliconGuide.locator("h1").textContent()).includes("un chip de verdad"));
      assert.equal(await siliconGuide.locator(".flow .step").count(), 4, "Missing four design steps");
      await siliconGuide.locator(".faq summary").first().click();
      assert.equal(await siliconGuide.locator(".faq details[open]").count(), 1, "Native FAQ interaction failed");
      await siliconGuide.close();
      console.log("PASS Open Silicon Lab: five cards, sources, filter/search and guide interaction");
      // Open Space Lab must be verifiably interactive and have four unique source cards.
      assert.equal(await page.locator('#category option[value="space"]').count(), 1, "Missing space category");
      assert.equal(await page.locator('#spaceLabOpen[href="./space-lab.html"]').count(), 1, "Missing space lab entrypoint");
      await page.locator("#category").selectOption("space");
      const spaceUrls = await page.locator("#catalog .card a.external").evaluateAll(
        anchors => anchors.map(anchor => anchor.href)
      );
      const expectedSpace = [
        "https://network.satnogs.org/",
        "https://github.com/CS-SI/Orekit",
        "https://github.com/nasa/openmct",
        "https://github.com/nasa/cFS"
      ];
      assert.deepEqual(spaceUrls.slice().sort(), expectedSpace.slice().sort(), "Space catalog cards or source URLs differ");
      await page.locator("#search").fill("Orekit");
      assert.equal(await page.locator("#catalog .card").count(), 1, "Space category search failed");
      await page.locator("#clearFilters").click();

      const spacePage = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "es-MX" });
      const spaceResponse = await spacePage.goto(BASE + "space-lab.html", { waitUntil: "domcontentloaded" });
      assert.equal(spaceResponse && spaceResponse.status(), 200, "Space Lab guide failed HTTP");
      assert.ok((await spacePage.locator("h1").textContent()).includes("El espacio"));
      assert.equal(await spacePage.locator(".path article").count(), 4, "Missing four space learning steps");
      assert.ok((await spacePage.locator("#periodOut").textContent()).includes("min"), "Simulator not initialized");
      const basePeriod = Number((await spacePage.locator("#periodOut").textContent()).split(" ")[0].replace(",", "."));
      await spacePage.locator("#altitude").evaluate(el => { el.value = "1000"; el.dispatchEvent(new Event("input", { bubbles: true })); });
      const higherPeriod = Number((await spacePage.locator("#periodOut").textContent()).split(" ")[0].replace(",", "."));
      assert.ok(higherPeriod > basePeriod && basePeriod > 80, "Circular orbit period must increase with altitude");
      assert.equal(await spacePage.locator("#preset").inputValue(), "custom", "Manual control did not select custom profile");
      await spacePage.locator("#toggleMotion").click();
      assert.equal(await spacePage.locator("#toggleMotion").getAttribute("aria-pressed"), "false", "Motion pause button failed");
      await spacePage.locator("#resetOrbit").click();
      assert.equal(await spacePage.locator("#altitudeOut").textContent(), "420 km", "Reset did not restore LEO profile");
      assert.equal(await spacePage.locator('a[href="https://network.satnogs.org/observations/"]').count(), 1, "Real observations source missing");
      const spaceMobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
      await spaceMobile.goto(BASE + "space-lab.html", { waitUntil: "domcontentloaded" });
      assert.ok((await spaceMobile.locator("#periodOut").textContent()).includes("min"), "Mobile simulator did not initialize");
      assert.ok(await spaceMobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), "Space Lab mobile overflow");
      await spaceMobile.close();
      await spacePage.close();
      console.log("PASS Open Space Lab: four cards, search, math controls, pause/reset, source attribution and mobile viewport");


    }

    await retry(async () => {
      const response = await page.request.get(BASE + "data/github-metadata.json?audit=" + Date.now());
      assert.equal(response.status(), 200, "Metadata HTTP failed");
      const data = await response.json();
      assert.equal(data.schema, 1);
      assert.ok(Object.keys(data.repos || {}).length >= MIN_REPOS, "Missing GitHub metadata records");
      for (const repo of NEW_REPOS) {
        assert.ok(data.repos[repo] && data.repos[repo].status !== "not_verified", "Missing metadata: " + repo);
      }
      assert.equal(data.repos["facebookresearch/demucs"].status, "archived");
    }, "Public GitHub metadata");
    console.log("PASS public metadata: 267+ GitHub records, all 14 new projects");

    await page.locator("#search").fill("AudioCraft");
    await page.waitForFunction(() => { const text = document.querySelector("#catalog")?.textContent || ""; return text.includes("AudioCraft") && !text.includes("OpenComputer"); }, null, {timeout: 10000});
    console.log("PASS search");

    await page.locator("#clearFilters").click();
    await page.locator("#category").selectOption("sound");
    const sound = await page.locator("#catalog").textContent();
    for (const name of ["Demucs", "AudioCraft", "F5-TTS", "Audacity"]) {
      assert.ok(sound.includes(name), "Sound filter missing " + name);
    }
    console.log("PASS category filtering");

    // Verify order, pagination, favorites and persistence without changing production data.
    await page.locator("#clearFilters").click();
    await page.locator("#sort").selectOption("name");
    const sortedNames = await page.locator("#catalog .card h3").allTextContents();
    assert.ok(sortedNames.length >= 2 && sortedNames.every((name, i) => i === 0 || sortedNames[i - 1].localeCompare(name, "es") <= 0), "Name sort is not ascending");
    await page.locator("#sort").selectOption("original");
    assert.equal(await page.locator("#catalog .card").count(), 24, "Initial page size changed");
    await page.locator("#loadMore").click();
    assert.equal(await page.locator("#catalog .card").count(), 48, "Load more failed");
    await page.locator("#catalog .card .favorite").first().click();
    assert.equal(await page.locator("#savedStat").textContent(), "1", "Favorite not saved");
    await page.reload({waitUntil: "domcontentloaded"});
    await page.waitForFunction(min => Number(document.querySelector("#totalStat")?.textContent) >= min, MIN_RESOURCES);
    assert.equal(await page.locator("#savedStat").textContent(), "1", "Favorite did not persist on reload");
    await page.locator("#favToggle").click();
    assert.equal(await page.locator("#catalog .card").count(), 1, "Favorites filter failed");
    await page.locator("#favToggle").click();
    await page.locator("#catalog .card .favorite").first().click();
    assert.equal(await page.locator("#savedStat").textContent(), "0", "Favorite cleanup failed");
    await page.locator("#search").fill("__NEXUS_NO_RESULTS_TEST__");
    assert.equal(await page.locator("#catalog .empty").count(), 1, "Empty result state missing");
    await page.locator("#clearFilters").click();
    console.log("PASS sorting, incremental loading, favorites persistence and empty state");

    await page.locator("#clearFilters").click();
    await page.locator("h1#page-title").click();
    await page.keyboard.type("xus");
    await page.locator("#nexusSecret").waitFor({ state: "visible", timeout: 10000 });
    assert.equal(await page.locator('#nexusSecret a[href="https://github.com/Tuconsultor/HUB-NFC"]').count(), 1);
    assert.equal(await page.locator('#nexusSecret a[href="https://rentahuman.ai/humans/yJ4sM0eBbL5ZW2WpSpOn"]').count(), 1);
    await page.locator("#nexusSecretClose").click();
    await page.locator("#nexusSecret").waitFor({ state: "hidden", timeout: 10000 });
    console.log("PASS desktop Easter egg and private routes");

    const mobile = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true});
    await mobile.goto(BASE, {waitUntil: "domcontentloaded", timeout: 30000});
    await mobile.waitForFunction(min => Number(document.querySelector("#totalStat")?.textContent) >= min, MIN_RESOURCES);
    if (PREVIEW_MODE) {
      assert.equal(await mobile.locator("#advancedFilters").evaluate(el => el.open), false,
        "Mobile advanced filters should start collapsed");
      await mobile.locator("#advancedFilters summary").click();
      assert.equal(await mobile.locator("#advancedFilters").evaluate(el => el.open), true,
        "Mobile advanced filters did not expand");
      await mobile.locator("#advancedFilters summary").click();
      assert.equal(await mobile.locator("#sidebar").getAttribute("aria-hidden"), "true",
        "Closed mobile navigation must be hidden to assistive technology");
      assert.equal(await mobile.locator("#sidebar").evaluate(el => el.inert), true,
        "Closed mobile navigation must be inert");
      await mobile.locator("#menuBtn").click();
      assert.equal(await mobile.locator("#sidebar").getAttribute("aria-hidden"), "false");
      await mobile.keyboard.press("Escape");
      assert.equal(await mobile.locator("#menuBtn").getAttribute("aria-expanded"), "false",
        "Escape did not close the mobile drawer");
      assert.equal(await mobile.locator("#sidebar").evaluate(el => el.inert), true);
      assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
        "Stage 1 caused mobile horizontal page overflow");
      if (await mobile.locator("#nxCommandOpen").count()) {
        await mobile.locator("#nxCommandOpen").click();
        await mobile.locator("#nxCommand").waitFor({state:"visible"});
        assert.ok(await mobile.locator("#nxCommand").evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}),"Mobile command dialog overflow");
        await mobile.locator("#nxCommandInput").fill("AudioCraft");
        await mobile.locator("#nxCommandList button").first().click();
        assert.equal(await mobile.locator("#search").inputValue(),"AudioCraft");
        await mobile.locator("#advancedFilters summary").click();
        await mobile.locator("#clearFilters").click();
        await mobile.locator("#advancedFilters summary").click();
        console.log("PASS Native UX mobile command dialog and search");
      }
      console.log("PASS Stage 1 mobile disclosure, accessible drawer and no page overflow");
    }
    await mobile.locator("#menuBtn").click();
    // Visibility is not enough: the responsive sidebar animates in from offscreen.
    // Wait for the logo's bounding box to enter the viewport before real pointer clicks.
    await mobile.waitForFunction(() => {
      const el = document.querySelector("#brand .logo");
      if (!el) return false;
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.left >= 0 && box.right <= window.innerWidth;
    }, null, {timeout: 10000});
    for (let n = 0; n < 5; n++) await mobile.locator("#brand .logo").click({timeout:3000});
    await mobile.locator("#nexusSecret").waitFor({state:"visible", timeout:10000});
    await mobile.locator("#nexusSecretClose").click();
    // The app closes the sidebar on pointerdown outside it (including modal close).
    assert.equal(await mobile.locator("#menuBtn").getAttribute("aria-expanded"), "false", "Mobile sidebar remained open unexpectedly");
    await mobile.locator("#category").selectOption("sound");
    assert.ok((await mobile.locator("#catalog .card").count()) >= 4, "Mobile category filter returned too few cards");
    await mobile.locator("#search").fill("AudioCraft");
    assert.ok((await mobile.locator("#catalog").textContent()).includes("AudioCraft"), "Mobile search failed");
    await mobile.close();
    console.log("PASS mobile menu, Easter egg, search and category filter");

    if ((PREVIEW_MODE && fs.existsSync("frontier.html")) || process.env.NEXUS_EXPECT_FRONTIER === "1") {
      // Require exact public bytes before exercising the deployed feature.
      if (!PREVIEW_MODE) {
        await retry(async () => {
          for (const rel of ["index.html","assets/js/catalog-reference.js","assets/js/catalog-details.js","frontier.html","assets/js/frontier-explorer.js","EPISTEMIC-INDEPENDENCE.md","data/catalog.json","data/catalog.schema.json","data/knowledge-v2.json","data/knowledge-v2.schema.json"]) {
            const response=await page.request.get(BASE+rel+"?frontier="+Date.now(),{timeout:30000});
            assert.equal(response.status(),200,"Missing published file: "+rel);
            assert.ok((await response.body()).equals(fs.readFileSync(rel)),"Public bytes differ: "+rel);
          }
        }, "Frontier production parity", 32, 15000);
        await page.goto(BASE+"?frontier="+Date.now(),{waitUntil:"domcontentloaded"});
        console.log("PASS Frontier public parity: ten exact files");
      }
      {
        assert.ok(await page.locator('a[href="./frontier.html"]').count(),"Frontier entrypoint missing");
        // Exercise canonical links and notices after the production parity check.
        for (const width of [1280, 390]) {
          await page.setViewportSize({width, height: 844});
          for (const [query, url] of REVIEWED_PROJECTS) {
            await page.locator("#search").fill(query);
            const links = await page.locator("#catalog .card a.external").evaluateAll(as => as.map(a => a.href));
            assert.equal(links.filter(href => href === url).length, 1, "Catalog search: " + query);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "Overflow: " + query);
          }
          for (const [query, url, phrase] of ACCESS_NOTICES) {
            await page.locator("#search").fill(query);
            const item = page.locator(`#catalog article[data-nx-key="${url}"]`);
            assert.equal(await item.count(), 1, "Missing or duplicate card: " + query);
            assert.equal(await item.locator("details[open]").count(), 0);
            const warning = item.locator(".resource-caution");
            assert.ok(await warning.isVisible(), "Hidden notice: " + query);
            assert.ok((await warning.textContent()).includes(phrase), "Missing qualification: " + query);
            assert.equal(await item.locator("a.external").getAttribute("href"), url);
            assert.ok(await item.evaluate(el => el.scrollWidth <= el.clientWidth + 2), "Overflow: " + query);
          }
          await page.locator("#search").fill("SatNOGS");
          assert.equal(await page.locator("#catalog article").count(), 1);
          const manual = page.locator("#catalog a.resource-reference");
          assert.ok(await manual.isVisible());
          assert.equal(await manual.getAttribute("href"), "https://wiki.satnogs.org/Operation");
        }
        console.log("PASS visible access notices and SatNOGS manual at 1280px and 390px");
        await page.locator("#search").fill("");
        await page.setViewportSize({width: 1280, height: 800});
        console.log("PASS reviewed projects: " + REVIEWED_PROJECTS.length + " canonical results at 1280px and 390px");
        const frontierPage = await browser.newPage({viewport:{width:1280,height:800},locale:"es-MX"});
        const frontierErrors=[];
        frontierPage.on("pageerror",e=>frontierErrors.push(e.message));
        try {
          const response=await frontierPage.goto(BASE+"frontier.html",{waitUntil:"domcontentloaded"});
          assert.equal(response.status(),200);
          await frontierPage.waitForFunction(()=>document.querySelector("#results-section").getAttribute("aria-busy")==="false");
          const expected=JSON.parse(fs.readFileSync("data/catalog.json","utf8")).resource_count;
          const overlay=JSON.parse(fs.readFileSync("data/knowledge-v2.json","utf8"));
          assert.equal(Number(await frontierPage.locator("#total").textContent()),expected);
          assert.equal(Number(await frontierPage.locator("#reviewed").textContent()),overlay.annotations.length);
          assert.equal(Number(await frontierPage.locator("#pending").textContent()),expected-overlay.annotations.length);
          assert.equal(await frontierPage.locator("#taxonomy > div").count(),8);
          for (const [query, url] of REVIEWED_PROJECTS) {
            await frontierPage.locator("#query").fill(query);
            const links = await frontierPage.locator("#cards a").evaluateAll(as => as.map(a => a.href));
            assert.ok(links.includes(url), "Missing Frontier resource: " + query);
            const entry = overlay.annotations.find(a => a.resource_id === url);
            assert.ok(entry?.sources.length && entry.sources.every(s => links.includes(s.url)), "Missing sources: " + query);
          }
          await frontierPage.locator("#query").fill("");
          console.log("PASS Frontier: documentary sources for all " + REVIEWED_PROJECTS.length + " reviewed projects");
          await frontierPage.locator("#more").click();
          assert.equal(await frontierPage.locator("#cards > article").count(),48);
          await frontierPage.locator("#status").selectOption("documentary_review");
          assert.equal(await frontierPage.locator("#cards > article").count(),Math.min(24,overlay.annotations.length));
          assert.ok((await frontierPage.locator("#state").textContent()).includes(String(overlay.annotations.length)));
          await frontierPage.locator("#frontier").selectOption("F06");
          assert.equal(await frontierPage.locator("#cards > article").count(),overlay.annotations.filter(x=>x.frontier.some(f=>f.code==="F06")).length);
          await frontierPage.locator("#cards summary").first().click();
          assert.ok((await frontierPage.locator("#cards").textContent()).includes("Contexto jurídico: No evaluado."));
          assert.ok(await frontierPage.getByRole("link",{name:"Documento primario ↗"}).first().isVisible());
          await frontierPage.locator("#reset").click();
          await frontierPage.locator("#query").fill("síntesis");
          assert.ok((await frontierPage.locator("#cards").textContent()).includes("Yosys"));
          await frontierPage.locator("#query").fill("__NEXUS_FRONTIER_NO_MATCH__");
          assert.equal(await frontierPage.locator("#cards > article").count(),0);
          await frontierPage.locator("#reset").click();
          if(PREVIEW_MODE){
            const all=JSON.parse(fs.readFileSync("data/catalog.json","utf8")).resources;
            for(const status of ["reviewed","pending","partial","documented"]){
              await frontierPage.locator("#rights").selectOption(status);
              const rights=all.filter(r=>status==="reviewed"?r.sharing:r.sharing?.rights_status===status);
              assert.ok(rights.length>0 && (await frontierPage.locator("#state").textContent()).startsWith(rights.length+" "));
            }
            await frontierPage.locator("#reset").click();
            for(const kind of ["primary_documentation","publisher_page","indexed_publication"]){
              await frontierPage.locator("#evidence").selectOption(kind);
              const count=overlay.annotations.filter(x=>x.sources[0]?.kind===kind).length;
              assert.ok((await frontierPage.locator("#state").textContent()).startsWith(count+" "));
            }
            await frontierPage.locator("#reset").click();
          }
          if(PREVIEW_MODE || process.env.NEXUS_EXPECT_FRONTIER==="1"){
            const book="Understanding Deep Learning";
            await page.locator("#search").fill(book);
            const perm=await page.locator("#catalog .nx-permalink").first().getAttribute("href");
            assert.ok(perm.startsWith(BASE+"frontier.html#ficha="));
            await page.locator("#search").fill("");
            await frontierPage.goto(perm);
            await frontierPage.reload({waitUntil:"domcontentloaded"});
            await frontierPage.locator("#cards.focused article").waitFor();
            assert.equal(await frontierPage.locator("#cards article").count(),1);
            assert.equal(await frontierPage.locator("#cards article > h3").textContent(),book);
            assert.ok(await frontierPage.locator("#cards details[open] .rights-links a").first().isVisible());
            await frontierPage.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:new URL(BASE).origin});
            await frontierPage.bringToFront();
            await frontierPage.locator(".nx-copy-reference").click();
            await frontierPage.locator(".nx-reference [role=status]").filter({hasText:"copiada"}).waitFor();
            const copied=await frontierPage.evaluate(()=>navigator.clipboard.readText());
            for(const fragment of [perm,book,"MIT Press","Precaución","CC BY-NC-ND","Condiciones parciales"])assert.ok(copied.includes(fragment),fragment);
            await frontierPage.setViewportSize({width:320,height:850});
            assert.ok(await frontierPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
            await frontierPage.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:undefined,configurable:true}));
            await frontierPage.locator(".nx-copy-reference").click();
            assert.ok(await frontierPage.locator(".nx-reference textarea").isVisible());
            assert.equal(await frontierPage.locator(".nx-reference textarea").inputValue(),copied);
            await frontierPage.locator("#back-to-list").click();
            assert.equal(await frontierPage.locator("#cards article").count(),24);
            await frontierPage.goto(BASE+"frontier.html#ficha=invalid");
            await frontierPage.locator("#state").filter({hasText:"No se encontró"}).waitFor();
            assert.equal(await frontierPage.locator("#cards article").count(),0);
            await frontierPage.locator("#back-to-list").click();
            assert.equal(await frontierPage.evaluate(()=>location.hash),"");
            console.log("PASS shareable card: stable link, citation, scope, mobile, manual copy and invalid hash");
          }
          await frontierPage.locator("#status").selectOption("pending_review");
          assert.ok((await frontierPage.locator("#state").textContent()).includes(String(expected-overlay.annotations.length)));
          for(const width of [320,390,768,1440]){
            await frontierPage.setViewportSize({width,height:850});
            assert.ok(await frontierPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Frontier overflow at "+width);
          }
          assert.deepEqual(frontierErrors,[]);
          await frontierPage.screenshot({path:REPORT+"/frontier.png"});
        }finally{await frontierPage.close()}
        const unavailable=await browser.newPage();
        await unavailable.route("**/data/knowledge-v2.json",route=>route.abort());
        await unavailable.goto(BASE+"frontier.html",{waitUntil:"domcontentloaded"});
        await unavailable.waitForFunction(()=>document.querySelector("#results-section").getAttribute("aria-busy")==="false");
        assert.ok((await unavailable.locator("#state").textContent()).includes("No se pudo cargar"));
        assert.equal(await unavailable.locator("#query").isDisabled(),true);
        await unavailable.close();
        console.log("PASS Frontier: inventory, documentary filters, evidence, search, pagination, four viewports and data failure");
      }

    }

    if ((PREVIEW_MODE && fs.existsSync("atlas.html")) || process.env.NEXUS_EXPECT_ATLAS === "1") {
      if (!PREVIEW_MODE) {
        await retry(async()=>{
          for(const rel of ["atlas.html","assets/js/atlas-explorer.js","data/atlas.json","data/atlas.schema.json"]){
            const response=await page.request.get(BASE+rel+"?atlas="+Date.now());
            assert.equal(response.status(),200,"Atlas file missing: "+rel);
            assert.ok((await response.body()).equals(fs.readFileSync(rel)),"Atlas file mismatch: "+rel);
          }
        },"Atlas public parity",32,15000);
        console.log("PASS Atlas public parity: four exact files");
      }
      assert.ok(await page.locator('a[href="./atlas.html"]').count(),"Atlas entrypoint missing");
      const ap=await browser.newPage({viewport:{width:1280,height:800},locale:"es-MX"});
      const errors=[];ap.on("pageerror",e=>errors.push(e.message));
      try{
        const response=await ap.goto(BASE+"atlas.html",{waitUntil:"domcontentloaded"});
        assert.equal(response.status(),200);
        await ap.waitForFunction(()=>Number(document.querySelector("#atlas-resources").textContent)>0);
        const catalog=JSON.parse(fs.readFileSync("data/catalog.json","utf8")), knowledge=JSON.parse(fs.readFileSync("data/knowledge-v2.json","utf8")), atlas=JSON.parse(fs.readFileSync("data/atlas.json","utf8"));
        assert.equal(Number(await ap.locator("#atlas-resources").textContent()),catalog.resource_count);
        assert.equal(Number(await ap.locator("#atlas-docs").textContent()),knowledge.annotations.reduce((n,a)=>n+a.relations.length,0));
        assert.equal(Number(await ap.locator("#atlas-hyp").textContent()),atlas.editorial_edges.length);
        await ap.locator("#atlas-mode").selectOption("source_documented");
        for (const [query, url] of REVIEWED_PROJECTS) {
          const relations = knowledge.annotations.find(a => a.resource_id === url).relations;
          if (!relations.length) continue;
          await ap.locator("#atlas-query").fill(query);
          const title = catalog.resources.find(r => r.id === url).title;
          await ap.getByRole("button", {name: title, exact: true}).click();
          const links = await ap.locator("#atlas-links a").evaluateAll(as => as.map(a => a.href));
          for (const rel of relations) {
            assert.ok(links.includes(rel.target_id) && links.includes(rel.evidence_url), "Missing Atlas evidence: " + query);
          }
        }
        console.log("PASS Atlas: reviewed relationships, targets and primary evidence");
        await ap.locator("#atlas-query").fill("warcio");
        await ap.locator("#atlas-choices button").filter({hasText:"warcio"}).first().click();
        await ap.locator("#atlas-mode").selectOption("source_documented");
        assert.ok((await ap.locator("#atlas-links").textContent()).includes("pywb"));
        assert.ok(await ap.locator("#atlas-links a").count()>=1);
        await ap.locator("#atlas-mode").selectOption("hypothesis_not_tested");
        assert.ok((await ap.locator("#atlas-links").textContent()).includes("Hipótesis no probada"));
        assert.equal(await ap.locator("#atlas-graph [data-neighbor]").count(),2);
        await ap.locator("#atlas-links button").first().click();
        assert.ok((await ap.locator("#atlas-title").textContent()).length>0);
        await ap.locator("#atlas-query").fill("__ATLAS_NO_MATCH__");
        assert.equal(await ap.locator("#atlas-choices button").count(),0);
        await ap.locator("#atlas-query").fill("");
        await ap.locator("#atlas-more").click();
        assert.equal(await ap.locator("#atlas-choices button").count(),24);
        for(const width of [320,390,768,1440]){await ap.setViewportSize({width,height:850});assert.ok(await ap.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Atlas overflow: "+width)}
        assert.deepEqual(errors,[]);
        await ap.screenshot({path:REPORT+"/atlas.png"});
      }finally{await ap.close()}
      const broken=await browser.newPage();
      await broken.route("**/data/atlas.json",route=>route.abort());
      await broken.goto(BASE+"atlas.html",{waitUntil:"domcontentloaded"});
      await broken.waitForFunction(()=>document.querySelector("#atlas-query").disabled);
      assert.ok((await broken.locator("#atlas-state").textContent()).includes("No se pudo"));
      await broken.close();
      console.log("PASS Atlas: counts, provenance, typed relationships, navigation, search, pagination, four viewports and load failure");
    }

    if ((PREVIEW_MODE && fs.existsSync("oraculo.html")) || process.env.NEXUS_EXPECT_ORACULO === "1") {
      if(!PREVIEW_MODE) {
        await retry(async()=>{
          for(const rel of ["oraculo.html","assets/js/oraculo-engine.js","assets/js/oraculo-explorer.js","data/oraculo-eval-v1.json"]){
            const response=await page.request.get(BASE+rel+"?oracle="+Date.now());
            assert.equal(response.status(),200,"Oracle asset missing: "+rel);
            assert.ok((await response.body()).equals(fs.readFileSync(rel)),"Oracle bytes differ: "+rel);
          }
        },"Oracle public parity",32,15000);
        console.log("PASS Oracle public parity: four exact files");
      }
      assert.ok(await page.locator('a[href="./oraculo.html"]').count(),"Oracle entrypoint missing");
      if(PREVIEW_MODE){
        const cases=JSON.parse(fs.readFileSync("data/oraculo-eval-v1.json","utf8")).cases;
        const baseline=await page.evaluate(cases=>{
          const prior={...state};
          try{
            Object.assign(state,{category:"all",tag:"all",level:"all",license:"all",favoritesOnly:false,sort:"default"});
            return cases.filter(t=>!t.expect_abstain).map(t=>{
              state.search=t.query;
              const found=results().slice(0,5).map(r=>r.url);
              return {id:t.id,expected:t.relevant_ids,found,hits:t.relevant_ids.filter(id=>found.includes(id)).length};
            });
          }finally{Object.assign(state,prior)}
        },cases);
        const hits=baseline.reduce((n,t)=>n+t.hits,0),relevant=baseline.reduce((n,t)=>n+t.expected.length,0);
        fs.writeFileSync(REPORT+"/oraculo-baseline.json",JSON.stringify({method:"Existing homepage results() with default filters and catalog order",hits,relevant,recall_at_5:hits/relevant,results:baseline},null,2));
        console.log("ORACULO_BASELINE "+JSON.stringify({hits,relevant,recall_at_5:hits/relevant}));
      }

      const op=await browser.newPage({viewport:{width:1280,height:800},locale:"es-MX",acceptDownloads:true});
      const errors=[],external=[];op.on("pageerror",e=>errors.push(e.message));op.on("request",r=>{if(!r.url().startsWith(BASE)&&!r.url().startsWith("blob:"))external.push(r.url())});
      try{
        assert.equal((await op.goto(BASE+"oraculo.html",{waitUntil:"domcontentloaded"})).status(),200);
        await op.waitForFunction(()=>!document.querySelector("#oracle-query").disabled);
        const catalog=JSON.parse(fs.readFileSync("data/catalog.json","utf8"));
        assert.ok((await op.locator("#oracle-state").textContent()).includes(String(catalog.resource_count)));
        for (const [query, url] of REVIEWED_PROJECTS) {
          await op.locator("#oracle-query").fill(query);
          await op.locator("#oracle-submit").click();
          const links = await op.locator("#oracle-results article > a").evaluateAll(as => as.map(a => a.href));
          assert.ok(links.includes(url), "Missing Oracle result: " + query);
        }
        console.log("PASS Oracle: all " + REVIEWED_PROJECTS.length + " reviewed projects retrieved");
        await op.locator("#oracle-query").fill("warcio");
        await op.locator("#oracle-expand").check();
        await op.locator("#oracle-submit").click();
        assert.ok((await op.locator("#oracle-results article").first().textContent()).includes("warcio"));
        await op.locator("#oracle-results details summary").first().click();
        assert.ok(await op.getByRole("link",{name:"Documento primario ↗"}).first().isVisible());
        const downloadPromise=op.waitForEvent("download");await op.locator("#oracle-export").click();const download=await downloadPromise;
        const dossier=JSON.parse(fs.readFileSync(await download.path(),"utf8"));assert.equal(dossier.indexed_count,catalog.resource_count);assert.equal(dossier.candidates[0].resource_id,"https://github.com/webrecorder/warcio");
        await op.locator("#oracle-query").fill("motor antigravedad probado para automóviles");await op.locator("#oracle-submit").click();
        assert.ok((await op.locator("#oracle-state").textContent()).includes("Evidencia insuficiente"));
        await op.locator("#oracle-query").fill("zzzzunrepoimpossibleword");await op.locator("#oracle-submit").click();
        assert.equal(await op.locator("#oracle-results article").count(),0);
        await op.locator("#oracle-reset").click();assert.ok(await op.locator("#oracle-export").isDisabled());
        await op.locator("#oracle-category").selectOption("space");await op.locator("#oracle-query").fill("telemetría");await op.locator("#oracle-submit").click();
        assert.ok((await op.locator("#oracle-results").textContent()).includes("NASA Open MCT"));
        for(const width of [320,390,768,1440]){await op.setViewportSize({width,height:850});assert.ok(await op.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Oracle overflow: "+width)}
        assert.deepEqual(errors,[]);assert.deepEqual(external,[],"Oracle sent an external request");
        await op.screenshot({path:REPORT+"/oraculo.png"});
      }finally{await op.close()}
      const broken=await browser.newPage();await broken.route("**/data/knowledge-v2.json",route=>route.abort());
      await broken.goto(BASE+"oraculo.html",{waitUntil:"domcontentloaded"});
      await broken.waitForFunction(()=>document.querySelector("#oracle-state").textContent.includes("No se pudo"));
      assert.ok(await broken.locator("#oracle-query").isDisabled());await broken.close();
      console.log("PASS Oracle: local retrieval, provenance, abstention, filters, export, four viewports, no external requests and load failure");
    }

    if (PREVIEW_MODE) {
      // Stage 3: test the proposed shared stylesheet and six specialist pages,
      // not just the previously deployed public site.
      const specialistRoutes = [
        ["rea-roadmap.html","rea"], ["intelligence.html","intelligence"],
        ["resiliencia-agentes.html","resilience"], ["soporte-remoto-windows.html","windows"],
        ["silicon-lab.html","silicon"], ["space-lab.html","space"]
      ];
      for (const [relative,scope] of specialistRoutes) {
        const specialist = await browser.newPage({viewport:{width:1024,height:900},locale:"es-MX"});
        const errors = [];
        specialist.on("pageerror", e => errors.push(e.message));
        try {
          const response = await specialist.goto(BASE + relative, {waitUntil:"domcontentloaded",timeout:30000});
          assert.equal(response && response.status(),200,"Stage 3 page unavailable: " + relative);
          await specialist.waitForFunction(() => {
            const sheet = document.querySelector('link[rel="stylesheet"][href="./assets/css/nexus-stage3.css"]');
            return Boolean(sheet?.sheet && getComputedStyle(document.body).getPropertyValue("--nx-bg").trim() === "#0a0e17");
          },null,{timeout:10000});
          const scopeActual = await specialist.locator("body").getAttribute("data-nexus-page");
          assert.equal(scopeActual,scope,"Stage 3 wrong design scope in "+relative);
          assert.ok((await specialist.locator("h1").count())>=1,"Stage 3 primary heading missing in "+relative);
          for (const width of [320,375,768,1024,1440]) {
            await specialist.setViewportSize({width,height:900});
            const geometry = await specialist.evaluate(() => ({
              documentWidth:document.documentElement.scrollWidth,
              viewportWidth:window.innerWidth,
              bodyWidth:document.body.getBoundingClientRect().width,
              accent:getComputedStyle(document.body).getPropertyValue("--nx-accent").trim(),
              headingWidth:document.querySelector("h1")?.getBoundingClientRect().width
            }));
            assert.equal(geometry.accent,"#58e5e0","Stage 3 accent mismatch in "+relative);
            assert.ok(geometry.documentWidth<=geometry.viewportWidth+2,
              "Stage 3 horizontal overflow "+relative+" at "+width+"px: "+JSON.stringify(geometry));
            if(width===375||width===1440) {
              await specialist.screenshot({path:REPORT+"/stage3-"+scope+"-"+width+".png"});
            }
          }
          if(scope==="rea") {
            const first=specialist.locator('[data-step]').first();
            assert.ok(await first.count(),"REA steps missing");
            await first.check();
            assert.ok((await specialist.locator("#progressText").textContent()).includes("1 de"),"REA progress not updated");
            await specialist.locator("#resetSteps").click();
            assert.ok((await specialist.locator("#progressText").textContent()).includes("0 de"),"REA reset failed");
          }
          if(scope==="windows") {
            const q=specialist.locator("#q");
            assert.ok(await specialist.locator(".resource").count()===250,"Windows source inventory changed");
            await q.fill("__NEXUS_STAGE3_NO_MATCH__");
            assert.ok((await specialist.locator(".resource:not(.none)").count())===0,"Windows search did not filter");
            await q.fill("");
            assert.equal(await specialist.locator(".resource:not(.none)").count(),250,"Windows filter did not restore 250 resources");
          }
          if(scope==="silicon") {
            await specialist.locator(".faq summary").first().click();
            assert.equal(await specialist.locator(".faq details[open]").count(),1,"Silicon FAQ interaction failed");
          }
          if(scope==="space") {
            assert.ok((await specialist.locator("#periodOut").textContent()).includes("min"),"Space simulator stopped");
          }
          assert.deepEqual(errors,[],"Stage 3 page JavaScript errors: "+relative);
          console.log("PASS Stage 3 "+relative+": stylesheet, five viewports, interactions");
        } finally {
          await specialist.close();
        }
      }
    }

    for (const relative of ["rea-roadmap.html", "intelligence.html", "resiliencia-agentes.html", "soporte-remoto-windows.html", "assets/social/unrepo-icon-2026.png", ...(PREVIEW_MODE ? ["silicon-lab.html", "space-lab.html", "assets/css/nexus-stage3.css"] : [])]) {
      const response = await page.request.get(BASE + relative);
      assert.equal(response.status(), 200, "Broken internal file: " + relative);
    }
    console.log("PASS internal pages and icon");
    if(PREVIEW_MODE){
      const limited=await browser.newPage({viewport:{width:390,height:844}});
      await limited.route("**/assets/js/catalog-details.js**",route=>route.abort());
      await limited.goto(BASE,{waitUntil:"domcontentloaded"});
      assert.equal(await limited.locator("#catalog article").count(),24);
      assert.ok(await limited.locator("#catalog .doc-example a").first().count());
      assert.ok(!(await limited.locator("#catalog").textContent()).includes("undefined"));
      await limited.locator("#search").fill("Google One Tools");
      assert.ok((await limited.locator("#catalog .resource-caution").first().textContent()).includes("deshabilitó"));
      await limited.locator("#search").fill("Cal.diy");
      assert.equal(await limited.locator("#catalog a.external").first().getAttribute("href"),"https://github.com/calcom/cal.diy");
      await limited.close();
      console.log("PASS: catalog, notices and corrected destinations without deferred details");
    }
    const noCachePage = await browser.newPage({viewport:{width:1280,height:800}});
    await noCachePage.route("**/data/github-metadata.json**", route => route.abort());
    await noCachePage.goto(BASE, {waitUntil:"domcontentloaded", timeout:30000});
    await noCachePage.waitForFunction(min => Number(document.querySelector("#totalStat")?.textContent) >= min, MIN_RESOURCES);
    assert.ok(await noCachePage.locator("#catalog .card").count() > 0, "Missing metadata interrupted catalog rendering");
    await noCachePage.close();
    console.log("PASS graceful behavior when GitHub metadata is unavailable");
    assert.deepEqual(jsErrors, [], "Uncaught JavaScript errors");
    await page.screenshot({path: REPORT + "/success.png"});
    fs.writeFileSync(REPORT + "/result.json", JSON.stringify({status:"passed", at:new Date().toISOString(), site:BASE}, null, 2));
    console.log("SUCCESS: public site interaction checked in real Chromium");
  } catch (error) {
    console.error("FAILED:", error.stack || error);
    try { await page.screenshot({path:REPORT + "/failure.png", fullPage:true}); } catch (_) {}
    fs.writeFileSync(REPORT + "/result.json", JSON.stringify({status:"failed", at:new Date().toISOString(), error:String(error.stack || error)}, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
