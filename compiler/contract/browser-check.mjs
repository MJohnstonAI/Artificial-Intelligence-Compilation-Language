// Independent behavioural acceptance for offline-web/2. Never imports generated application logic:
// every expectation comes from the reference interpreter (semantics.mjs), the observation from the rendered DOM.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { check, canonical, ROOT } from '../core.mjs';
import { machine } from './semantics.mjs';

const SERVED = new Set(['index.html', 'app.mjs', 'model.mjs', 'storage.mjs', 'ui.mjs', 'style.css']);
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript' };

export async function contractBrowserCheck(dir, icc, scenario, { screenshot = null } = {}) {
  const server = http.createServer((req, res) => {
    const name = req.url === '/' ? 'index.html' : req.url.slice(1);
    if (!SERVED.has(name) || !fs.existsSync(path.join(dir, name))) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', types[path.extname(name)]);
    res.end(fs.readFileSync(path.join(dir, name)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const M = machine(icc), names = icc.state.map(s => s.name);
  const keys = Object.fromEntries(icc.state.map(s => [s.name, `aicl.${icc.id}.${s.name}`]));
  const lifetime = Object.fromEntries(icc.state.map(s => [s.name, s.lifetime]));
  let browser;
  try {
    process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(fileURLToPath(ROOT), '.browsers');
    const { chromium } = await import('@playwright/test');
    browser = await chromium.launch({ headless: true });
    const origin = `http://127.0.0.1:${server.address().port}`;
    const context = await browser.newContext();
    await context.route('**/*', route => (route.request().url().startsWith(origin + '/') ? route.continue() : route.abort()));
    const page = await context.newPage(), errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => requests.push(r.url()));
    const observe = p => p.evaluate(names => {
      const state = {}; let unreadable = 0;
      for (const n of names) state[n] = [...document.querySelectorAll(`section[data-state="${n}"] li[data-index]`)].map(li => Object.fromEntries([...li.querySelectorAll('[data-field]')].map(dd => {
        const value = JSON.parse(dd.getAttribute('data-value'));
        if (typeof value === 'string' && dd.textContent !== value) unreadable++; // the person must see the stored text verbatim
        return [dd.getAttribute('data-field'), value];
      })));
      return { state, unreadable };
    }, names);
    // Affordances of parameterless actions (row or collection) as rendered: unavailable = aria-disabled.
    const affordances = p => p.evaluate(() => [...document.querySelectorAll('form[data-op]')].filter(f => !f.querySelector('input,select')).map(f => {
      const li = f.closest('li[data-index]');
      return { op: f.getAttribute('data-op'), row: li ? Number(li.getAttribute('data-index')) : null, unavailable: f.querySelector('button').getAttribute('aria-disabled') === 'true' };
    }));
    const expectState = async (p, expected, label) => {
      const seen = await observe(p);
      check(canonical(seen.state) === canonical(expected), 'BROWSER', `${label}: rendered state ${JSON.stringify(seen.state)} differs from reference ${JSON.stringify(expected)}`);
      check(seen.unreadable === 0, 'BROWSER', `${label}: rendered text differs from stored text`);
      for (const a of await affordances(p)) check(a.unavailable === !M.step(expected, a.op, {}, a.row).ok, 'BROWSER', `${label}: ${a.op}${a.row === null ? '' : ` on row ${a.row}`} is shown as ${a.unavailable ? 'unavailable' : 'available'}, reference disagrees`);
    };
    const perform = async (step) => {
      const o = icc.operations.find(x => x.name === step.op);
      const form = step.row === null ? page.locator(`form.operation[data-op="${o.name}"]`) : page.locator(`section[data-state="${o.row}"] li[data-index="${step.row}"] form[data-op="${o.name}"]`);
      for (const p of o.params) {
        const input = form.locator(`[name="${p.name}"]`), v = step.args[p.name];
        if (p.type.kind === 'bool') await input.setChecked(v); else if (p.type.kind === 'enum') await input.selectOption(v); else await input.fill(String(v));
      }
      // Playwright treats aria-disabled buttons as disabled; an expected rejection deliberately activates one anyway.
      await form.locator('button[type=submit]').click(step.ok ? {} : { force: true });
    };

    await page.goto(origin);
    let state = M.initial();
    await expectState(page, state, 'initial');
    const checks = new Set(['initial-render', 'affordances']);
    for (const [i, step] of scenario.steps.entries()) {
      await perform(step);
      const result = await page.locator('#status').getAttribute('data-result');
      check(result === (step.ok ? 'ok' : step.reason), 'BROWSER', `step ${i} ${step.op}: UI reported ${result}, reference ${step.ok ? 'ok' : step.reason}`);
      if (step.ok) state = step.state;
      await expectState(page, state, `step ${i} ${step.op}`);
      checks.add(step.ok ? `op:${step.op}` : `reject:${step.reason}`);
      if (step.injection) { check(await page.locator('#app img').count() === 0, 'BROWSER', 'text must not become HTML'); checks.add('text-injection'); }
    }
    // Reload in the same tab: persistent and session collections survive, 'none' collections do not.
    const parts = keep => Object.fromEntries(names.map(n => [n, keep(lifetime[n]) ? JSON.stringify(state[n]) : null]));
    await page.reload();
    await expectState(page, M.restore(parts(l => l !== 'none')).state, 'reload');
    checks.add('reload');
    // Independent browser session with the same origin storage: only persistent collections survive.
    const fresh = await browser.newContext({ storageState: await context.storageState() });
    const freshPage = await fresh.newPage();
    await freshPage.goto(origin);
    await expectState(freshPage, M.restore(parts(l => l === 'persistent')).state, 'fresh session');
    await fresh.close();
    checks.add('storage-lifetime');
    // Retention: copies left in a longer-lived store (e.g. by an earlier persistent revision) are purged on load.
    const weaker = names.filter(n => lifetime[n] !== 'persistent');
    if (weaker.length) {
      await page.evaluate(({ weaker, keys, lifetime }) => { for (const n of weaker) { localStorage.setItem(keys[n], '[]'); if (lifetime[n] === 'none') sessionStorage.setItem(keys[n], '[]'); } }, { weaker, keys, lifetime });
      await page.reload();
      const left = await page.evaluate(({ weaker, keys, lifetime }) => weaker.filter(n => localStorage.getItem(keys[n]) !== null || (lifetime[n] === 'none' && sessionStorage.getItem(keys[n]) !== null)), { weaker, keys, lifetime });
      check(left.length === 0, 'BROWSER', `retention: stale copies of ${left.join(', ')} survived load`);
      checks.add('retention-purge');
    }
    if (screenshot) { fs.mkdirSync(path.dirname(screenshot), { recursive: true }); await page.screenshot({ path: screenshot, fullPage: true }); }
    // Prohibited network probe: the emitted CSP must stop it before a request leaves the page.
    const probe = await page.evaluate(async () => { try { await fetch('https://example.invalid/aicl-probe'); return false; } catch { return true; } });
    check(probe && requests.every(url => url.startsWith(origin + '/')), 'BROWSER', 'external request reached browser network stack');
    checks.add('network-csp');
    check(errors.length === 0, 'BROWSER', errors.join('; '));
    return { browser: browser.version(), checks: [...checks], steps: scenario.steps.length, requests: requests.length };
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
