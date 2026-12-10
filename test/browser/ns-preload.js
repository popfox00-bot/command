// The browser tests' own setup (`npm run test:web` loads it first): every page gets web/ns.js before anything
// else, as the app's pages do, so what a test puts in localStorage or IndexedDB ahead of the app (its init
// scripts) is under the same "command:" names the app reads.
import { fileURLToPath } from 'node:url';
import pw from 'playwright';

const NS = fileURLToPath(new URL('../../web/ns.js', import.meta.url));
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...args) => {
  const browser = await launch(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...o) => { const c = await newContext(...o); await c.addInitScript({ path: NS }); return c; };
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (...o) => { const p = await newPage(...o); await p.context().addInitScript({ path: NS }); return p; };
  return browser;
};
