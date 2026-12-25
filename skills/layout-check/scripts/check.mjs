#!/usr/bin/env node
// layout-check: opens every page of a web app at real device sizes and measures what looks wrong.
//
//   node check.mjs setup [--install]          is Playwright here? (--install adds it to this project: ask first)
//   node check.mjs login <url>                sign in by hand once; later runs reuse it
//   node check.mjs logout                     delete the saved sign-in
//   node check.mjs run <url> [options]        the check
//   node check.mjs selftest <url> [options]   breaks your pages on purpose and counts what the check notices
//   node check.mjs rules                      list the rules
//
// Options
//   --pages /a,/b        only these pages (default: follow the links from <url>)
//   --also /c,/d         these too: pages that no link leads to
//   --sizes phone,laptop only these sizes (default: all of them)
//   --open               also press every button that opens something, and measure what opens
//   --short-names        leave the data as it is (default: very long names in the first row of each list)
//   --max-pages 40       stop after this many pages (what was left out is listed)
//   --allow-post /graphql   let this address through: some apps READ their data with a POST
//   --live-ok            allow --open on a site that isn't on this computer
//   --workers 3          pages measured at the same time
//
// Nothing is saved: every request that isn't a plain read is stopped before it leaves the browser.
// Ends with 0 = clean, 1 = findings, 2 = something was NOT checked.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = '.layout-check', AUTH = join(OUT, 'auth.json'), CONFIG = 'layout-check.json'
const RULES = readFileSync(join(HERE, 'rules.js'), 'utf8')

// The space a page really gets: the screen without the browser's own bars.
const SIZES = {
  desktop: { width: 1920, height: 950 },
  laptop: { width: 1366, height: 650 },
  'laptop-small': { width: 1024, height: 700 },
  'ipad-wide': { width: 1180, height: 746, touch: true, safari: true },
  'ipad-upright': { width: 820, height: 1106, touch: true, safari: true },
  'android-wide': { width: 1280, height: 620, touch: true },
  'android-upright': { width: 800, height: 1130, touch: true },
  phone: { width: 390, height: 664, touch: true, safari: true },
  'phone-small': { width: 360, height: 640, touch: true },
}

const stop = (message, code = 2) => { console.error(message); process.exit(code) }
const [command, ...rest] = process.argv.slice(2)
const args = { _: [] }
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith('--')) { args._.push(rest[i]); continue }
  const key = rest[i].slice(2)
  args[key] = ['pages', 'also', 'sizes', 'max-pages', 'allow-post', 'workers'].includes(key) ? rest[++i] ?? stop(`--${key} needs a value`) : true
}
const KNOWN = ['_', 'pages', 'also', 'sizes', 'max-pages', 'allow-post', 'workers', 'open', 'short-names', 'live-ok', 'install']
for (const k of Object.keys(args)) if (!KNOWN.includes(k)) stop(`Unknown option --${k}. The options are at the top of check.mjs.`)
const list = (v) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean)
// Git Bash on Windows turns "/orders" into "C:/Program Files/Git/orders". Turn it back.
const paths = (v) => list(v).map((x) => '/' + x.replace(/^[A-Za-z]:[\\/](?:.*?[\\/])?Git[\\/]/, '').replace(/^\/+/, ''))

const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, '')) : {}
for (const x of config.ignore ?? []) if (!x.rule || !x.what || !x.why) stop(`${CONFIG}: every "ignore" needs "rule", "what" (the exact words from the report) and "why".`)

function playwright() {
  for (const base of [join(process.cwd(), 'package.json'), join(HERE, 'check.mjs')]) for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    try { return createRequire(base)(name) } catch { /* try the next one */ }
  }
  return null
}

async function setup() {
  const major = Number(process.versions.node.split('.')[0])
  console.log(`Node ${process.versions.node}: ${major >= 18 ? 'ok' : 'too old, 18 or newer is needed'}`)
  const steps = [], pw = playwright()
  if (!pw) steps.push('npm install --save-dev playwright', 'npx playwright install chromium webkit')
  else for (const engine of ['chromium', 'webkit']) await pw[engine].launch().then((b) => b.close(), () => steps.push(`npx playwright install ${engine}`))
  if (!steps.length) return console.log('Playwright, Chromium and WebKit (Safari): ok')
  if (!args.install) { console.log(`Missing. These change the project, so ask first:\n  ${steps.join('\n  ')}\nThen: node check.mjs setup --install`); process.exit(2) }
  for (const s of steps) execSync(s, { stdio: 'inherit' })
}

function ownFolder() { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, '.gitignore'), '*\n') }

async function login(url) {
  const pw = playwright() ?? stop('Playwright is missing. Run: node check.mjs setup'); ownFolder()
  const browser = await pw.chromium.launch({ headless: process.env.LAYOUT_CHECK_HEADLESS === '1' })
  const context = await browser.newContext({ viewport: null, ...(existsSync(AUTH) ? { storageState: AUTH } : {}) }), page = await context.newPage()
  await page.goto(url); console.log('A browser window is open. Sign in there, then close the tab. Your password is not read or stored.')
  const end = Date.now() + Number(process.env.LAYOUT_CHECK_LOGIN_SECONDS ?? 600) * 1000; let saved = false
  while (!page.isClosed() && browser.isConnected() && Date.now() < end) { saved = await context.storageState({ path: AUTH }).then(() => true, () => saved); await new Promise((r) => setTimeout(r, 1000)) }
  if (browser.isConnected()) saved = await context.storageState({ path: AUTH }).then(() => true, () => saved)
  await browser.close(); if (!saved) stop('Nothing was saved.')
  console.log(`Saved to ${AUTH}, which git ignores. It works like a password: use a test account, never share it. Delete it with: node check.mjs logout`)
}

// ---------- pages ----------
const LEAVE = /log-?out|sign-?out|log-?off|download|export|\/api\/|\.(pdf|zip|csv|xlsx?|png|jpe?g|svg|webp|mp4|xml|json|txt)$/i
const shape = (path) => path.split('?')[0].split('/').map((x) => (/^\d+$|^[0-9a-f-]{16,}$|^(?=.*\d)[\w-]{18,}$/i.test(x) ? ':id' : x)).join('/').replace(/(.)\/$/, '$1')

async function findPages(context, start, most) {
  const origin = new URL(start).origin, first = new URL(start).pathname + new URL(start).search
  const queue = [first, ...paths(args.also), ...(config.pages ?? [])], seen = new Set(), known = new Set(), use = [], left = [], perParent = {}
  while (queue.length) {
    const path = queue.shift(), key = shape(path); if (known.has(key)) continue; known.add(key)
    const parent = key.replace(/[^/]*$/, ''), asked = path === first || paths(args.also).includes(path) || (config.pages ?? []).includes(path)
    // forty blog posts look alike: three of a kind are enough
    if (!asked && parent !== '/' && (perParent[parent] = (perParent[parent] ?? 0) + 1) > 6) { left.push([path, 'like others beside it']); continue }
    if (use.length >= most) { left.push([path, `more than --max-pages ${most}`]); continue }
    const page = await context.newPage()
    const ok = await page.goto(origin + path, { waitUntil: 'load', timeout: 45000 }).catch(() => null)
    if (!ok) { left.push([path, 'did not open']); await page.close(); continue }
    await settle(page); const landed = new URL(page.url())
    if (landed.origin !== origin) { left.push([path, `goes to ${landed.origin}`]); await page.close(); continue }
    if (landed.pathname !== new URL(origin + path).pathname) { const k = shape(landed.pathname); left.push([path, `sent on to ${landed.pathname}`]); if (!known.has(k)) queue.unshift(landed.pathname + landed.search); await page.close(); continue }
    if (ok.status() >= 400 && !asked) { left.push([path, `answers ${ok.status()}`]); await page.close(); continue }
    use.push(path)
    for (const href of await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href))) {
      const u = new URL(href, origin); if (u.origin !== origin || LEAVE.test(u.pathname) || seen.has(u.pathname)) continue
      seen.add(u.pathname); queue.push(u.pathname)
    }
    await page.close()
  }
  return { use, left }
}

// Loaded, fonts in, gray stand-ins gone, and the page no longer growing.
async function settle(page) {
  await page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => {})
  return page.waitForFunction(() => {
    const busy = [...document.querySelectorAll('[aria-busy=true],[class*=skeleton],[class*=animate-pulse]')].some((e) => e.checkVisibility?.() !== false && e.getBoundingClientRect().height > 0)
    const now = `${document.documentElement.scrollHeight} ${document.querySelectorAll('*').length} ${document.body?.innerText.length}`, w = window
    if (busy || w.__was !== now) { w.__was = now; w.__same = 0 } else w.__same = (w.__same ?? 0) + 1
    return w.__same >= 3
  }, undefined, { timeout: 10000, polling: 150 }).then(() => true, () => false)
}

// ---------- measuring ----------
const key = (f) => `${f.rule}|${f.what.replace(/\d+/g, '#')}|${f.tag.replace(/\s(id|aria-\w+|style|for|name|href|value)="[^"]*"/g, '')}`
const measure = (page, longNames) => page.evaluate(({ off, skip, longNames }) => { if (longNames) window.__layoutCheckLongNames(); return window.__layoutCheck({ off, skip }) }, { off: config.off ?? [], skip: config.skip ?? [], longNames })
// Measured twice, and only what is there both times counts: a page can be caught before its styles arrive.
async function look(page, longNames = false) {
  if (!(await page.evaluate(() => !!window.__layoutCheck))) await page.evaluate(RULES)
  const once = await measure(page, longNames); if (!once.length) return []
  await page.waitForTimeout(350); const again = await measure(page, false), still = new Set(once.map(key))
  return again.filter((f) => still.has(key(f)))
}

async function picture(page, finding, file) {
  const clip = await page.evaluate((i) => {
    const e = window.__layoutCheckElements[i]; if (!e?.isConnected) return null
    window.__back = [[document.scrollingElement, scrollY]]; for (let x = e.parentElement; x; x = x.parentElement) window.__back.push([x, x.scrollTop])
    const inside = e.getBoundingClientRect(); if (inside.top < 0 || inside.bottom > innerHeight) e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    const r = e.getBoundingClientRect(), ring = Object.assign(document.createElement('div'), { id: 'layout-check-ring' })
    const l = Math.max(3, r.left - 6), t = Math.max(3, r.top - 6), w = Math.min(innerWidth - 3, r.right + 6) - l, h = Math.min(innerHeight - 3, r.bottom + 6) - t
    ring.style.cssText = `all:initial;position:fixed;box-sizing:border-box;left:${l}px;top:${t}px;width:${Math.max(16, w)}px;height:${Math.max(16, h)}px;border:3px solid #e11;border-radius:8px;z-index:2147483647;pointer-events:none`
    ;(e.closest('dialog[open]') ?? document.body).append(ring)
    const W = Math.min(innerWidth, Math.max(720, w + 160)), H = Math.min(innerHeight, Math.max(420, h + 160)), at = (mid, size, all) => Math.max(0, Math.min(all - size, mid - size / 2))
    return { x: at(l + w / 2, W, innerWidth), y: at(t + h / 2, H, innerHeight), width: W, height: H }
  }, finding.i).catch(() => null)
  if (!clip) return false
  const ok = await page.screenshot({ path: join(OUT, file), clip }).then(() => true, () => false)
  await page.evaluate(() => { document.getElementById('layout-check-ring')?.remove(); for (const [e, top] of window.__back) e.scrollTop = top }).catch(() => {})
  return ok
}

// Buttons that would leave, print or download. Everything else may be pressed: no save gets out of the browser.
const NEVER = /log ?out|sign ?out|log off|\block\b|print|download|export|share|copy/i
const nameOf = (l) => l.evaluateAll((x) => x.map((e) => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 50)))
const kind = (s) => s.replace(/\bfor .*/, 'for #').replace(/\d+/g, '#')

async function pressAll(page, path, open, keep, note) {
  const base = new Set((await look(page)).map(key)), pressed = new Set()
  const outside = page.locator('button:visible, summary:visible, [role=button]:visible, [role=tab]:visible'), names = await nameOf(outside); let n = 0
  const press = async (l) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await page.waitForTimeout(400); await settle(page); return ok && new URL(page.url()).pathname === new URL(path, page.url()).pathname }
  const take = async (steps) => { n++; await page.evaluate(RULES).catch(() => {}); for (const f of (await look(page)).filter((x) => !base.has(key(x)))) await keep(f, steps) }
  for (let i = 0; i < names.length; i++) {
    const a = names[i]; if (!a || NEVER.test(a) || pressed.has(kind(a))) continue
    pressed.add(kind(a)); if (pressed.size > 25) { note(`${path}: more than 25 kinds of button, the rest was not pressed`); break }
    if (!(await press(outside.nth(i)))) { await open(); continue }
    await take(a)
    const inside = page.locator('[role=menu] [role=menuitem]:visible, [role=dialog] button:visible, [role=alertdialog] button:visible, dialog[open] button:visible'), more = await nameOf(inside), did = new Set()
    for (let j = 0; j < more.length && did.size < 10; j++) {
      const b = more[j]; if (!b || NEVER.test(b) || /^(close|cancel|done|back|go back|×|x)$/i.test(b) || did.has(kind(b))) continue
      did.add(kind(b)); if (did.size > 1) { await open(); if (!(await press(outside.nth(i)))) break }
      if (await press(inside.nth(j))) await take(`${a} › ${b}`)
    }
    await open()
  }
  return n
}

// ---------- a browser that can only read ----------
async function start(url) {
  const pw = playwright() ?? stop('Playwright is missing. Run: node check.mjs setup')
  if (!/^https?:\/\//.test(url ?? '')) stop('Give the address of the running app, such as http://localhost:3000')
  const engines = {}, stopped = {}, allow = [...list(args['allow-post']).map((x) => x.replace(/^[A-Za-z]:[\\/](?:.*?[\\/])?Git[\\/]/, '/')), ...(config.allowPost ?? [])], state = existsSync(AUTH) ? { storageState: AUTH } : {}
  const engine = async (safari) => { const want = safari ? 'webkit' : 'chromium'; return (engines[want] ??= pw[want].launch().catch((e) => { if (safari) return null; stop(`Chromium did not start: ${e.message.split('\n')[0]}`) })) }
  const context = async (size) => {
    const s = { ...SIZES, ...config.sizes }[size] ?? stop(`No size called "${size}". There are: ${Object.keys({ ...SIZES, ...config.sizes }).join(', ')}`)
    const browser = (s.safari && (await engine(true))) || (await engine(false))
    const c = await browser.newContext({ ...state, viewport: { width: s.width, height: s.height }, hasTouch: !!s.touch, ...(s.touch ? { isMobile: true } : {}), reducedMotion: 'reduce', serviceWorkers: 'block' })
    await c.route('**/*', (r) => { const q = r.request(), read = /^(GET|HEAD|OPTIONS)$/.test(q.method()); if (read || allow.some((a) => new URL(q.url()).pathname.startsWith(a))) return r.continue(); const p = `${q.method()} ${new URL(q.url()).pathname}`; stopped[p] = (stopped[p] ?? 0) + 1; return r.abort() })
    return c
  }
  return { context, stopped, safari: async () => !!(await engine(true)), close: async () => { for (const b of Object.values(engines)) await (await b)?.close() } }
}

async function open(page, address) {
  for (let i = 0; ; i++) { const answer = await page.goto(address, { waitUntil: 'load', timeout: 45000 }).then((r) => r ?? true, (e) => (i < 1 ? null : e)); if (answer instanceof Error) throw answer; if (answer) break }
  return settle(page)
}

async function sheets(browser, sizes, shots) {
  const files = []
  for (const size of sizes) {
    const mine = shots.filter((s) => s.size === size), w = mine[0]?.width < 500 ? 300 : 620, cols = w === 300 ? 6 : 3, per = cols * 3
    for (let n = 0; n < mine.length; n += per) {
      const page = await browser.newPage({ viewport: { width: Math.min(cols, mine.length) * (w + 12) + 12, height: 100 } })
      await page.setContent(`<body style="margin:0;background:#6b706d;font:14px sans-serif;color:#fff;display:flex;flex-wrap:wrap;gap:12px;padding:12px">${mine.slice(n, n + per).map((s) => `<div style="width:${w}px"><div style="padding:2px 0 4px">${s.path.replace(/[<&]/g, '')}</div><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(join(OUT, s.file)).toString('base64')}"></div>`).join('')}`)
      const file = `sheets/${size}-${n / per + 1}.png`; await page.screenshot({ path: join(OUT, file), fullPage: true }); files.push(file); await page.close()
    }
  }
  return files
}

async function run(url) {
  const local = /^(localhost|127\.|10\.|192\.168\.|\[::1\]|0\.0\.0\.0)|\.local$|\.test$/.test(new URL(url).hostname)
  if (args.open && !local && !args['live-ok']) stop('--open presses buttons. This address is not on this computer: use a test site, or add --live-ok if the owner agreed.')
  ownFolder(); for (const d of ['pages', 'findings', 'sheets']) { rmSync(join(OUT, d), { recursive: true, force: true }); mkdirSync(join(OUT, d), { recursive: true }) }
  const began = Date.now(), b = await start(url), origin = new URL(url).origin, sizes = args.sizes ? list(args.sizes) : Object.keys({ ...SIZES, ...config.sizes }), notChecked = []
  if (sizes.some((s) => ({ ...SIZES, ...config.sizes })[s]?.safari) && !(await b.safari())) notChecked.push('Safari: WebKit is not installed, so iPad and iPhone sizes ran in Chromium (npx playwright install webkit)')

  let pages, left = []
  if (args.pages) pages = paths(args.pages)
  else { const c = await b.context(sizes[0]); ({ use: pages, left } = await findPages(c, url, Number(args['max-pages'] ?? 40))); await c.close() }
  if (!pages.length) { await b.close(); stop(`No page opened at ${url}. ${left.map(([p, why]) => `${p}: ${why}`).join('; ')}`) }
  console.log(`${pages.length} pages at ${sizes.length} sizes${left.length ? `, ${left.length} links left out (see the report)` : ''}`)

  const groups = new Map(), shots = []; let measured = 0, opened = 0, pictures = 0
  const keep = async (page, size, path, steps, f) => {
    const k = key(f), g = groups.get(k) ?? { rule: f.rule, level: f.level, what: f.what, detail: f.detail, tag: f.tag, on: [], sizes: new Set(), pages: new Set() }
    groups.set(k, g); g.sizes.add(size); g.pages.add(path); if (g.on.length < 6) g.on.push({ size, page: path, ...(steps ? { after: steps } : {}), detail: f.detail, box: f.box })
    if (!g.picture && pictures < 120) { pictures++; const file = `findings/${String(pictures).padStart(3, '0')}-${f.rule}.png`; g.picture = '…'; g.picture = (await picture(page, f, file)) ? file : undefined }
  }
  const jobs = sizes.flatMap((size) => pages.map((path) => ({ size, path }))), contexts = {}
  if (args.open) for (const size of sizes.filter((s) => ['laptop', 'android-wide', 'phone'].includes(s) || sizes.length <= 3)) for (const path of pages) jobs.push({ size, path, press: true })
  const work = async () => {
    while (jobs.length) {
      const { size, path, press } = jobs.shift(), page = await (await (contexts[size] ??= b.context(size))).newPage(), at = `${path} (${size})`
      page.on('dialog', (d) => d.dismiss().catch(() => {}))
      try {
        const load = async () => { const calm = await open(page, origin + path); await page.evaluate(RULES); return calm }
        const calm = await load(), landed = new URL(page.url()).pathname
        if (landed !== new URL(origin + path).pathname) { notChecked.push(`${at}: sent on to ${landed}. If that is a sign-in page, run: node check.mjs login ${origin}${landed}`); continue }
        if (press) { const more = await pressAll(page, path, load, (f, steps) => keep(page, size, path, steps, f), (x) => notChecked.push(`${x} (${size})`)); opened += more; continue } // not "opened += await": three workers would overwrite each other
        if (!calm) notChecked.push(`${at}: still loading after 10 seconds, measured as it was`)
        const plain = await look(page); for (const f of plain) await keep(page, size, path, '', f)
        const name = `${size}-${path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 60) || 'home'}.png`
        await page.screenshot({ path: join(OUT, 'pages', name) }); shots.push({ size, path, file: `pages/${name}`, width: page.viewportSize().width }); measured++
        if (!args['short-names']) { const had = new Set(plain.map(key)); for (const f of await look(page, true)) if (!had.has(key(f))) await keep(page, size, path, 'long names in the first row', f) }
      } catch (e) { notChecked.push(`${at}: ${e.message.split('\n')[0].slice(0, 160)}`) } finally { await page.close().catch(() => {}) }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, Number(args.workers ?? 3))) }, work))
  const order = pages.map(String); shots.sort((x, y) => order.indexOf(x.path) - order.indexOf(y.path))
  const paper = playwright().chromium, small = await paper.launch(), made = await sheets(small, sizes, shots); await small.close(); await b.close()

  const all = [...groups.values()].map((g) => ({ ...g, sizes: [...g.sizes], pages: [...g.pages] })).sort((x, y) => x.level.localeCompare(y.level) || y.sizes.length * y.pages.length - x.sizes.length * x.pages.length)
  const why = (g) => (config.ignore ?? []).find((x) => x.rule === g.rule && x.what === g.what)?.why
  const waved = all.filter(why), real = all.filter((g) => !why(g)), stale = (config.ignore ?? []).filter((x) => !all.some((g) => g.rule === x.rule && g.what === x.what))
  const verdict = notChecked.length ? 'NOT FULLY CHECKED' : real.length ? 'NOT CLEAN' : 'CLEAN'
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ url, when: new Date().toISOString(), verdict, pages, sizes, measured, opened, findings: real, ignored: waved.map((g) => ({ ...g, why: why(g) })), notChecked, leftOut: left, savesStopped: b.stopped, sheets: made }, null, 1))
  const row = (g) => `- **${g.rule}** "${g.what}": ${g.detail}\n  - ${g.sizes.join(', ')} · ${g.pages.slice(0, 5).join(' ')}${g.pages.length > 5 ? ` and ${g.pages.length - 5} more` : ''}${g.on[0].after ? ` · after: ${g.on[0].after}` : ''}\n  - \`${g.tag}\`${g.picture ? `\n  - ${g.picture}` : ''}`
  const part = (title, lines) => (lines.length ? `\n## ${title}\n\n${lines.join('\n')}\n` : '')
  writeFileSync(join(OUT, 'report.md'), `# Layout check: ${verdict}\n\n${url} · ${measured} screens measured${args.open ? ` · ${opened} things opened` : ''} · ${pages.length} pages · ${sizes.length} sizes\n\nThe rules only find what can be measured. Look at every sheet too: ${made.join(', ')}\n${part('Broken: can’t be read or reached', real.filter((g) => g.level === 'broken').map(row))}${part('Untidy: works, looks wrong', real.filter((g) => g.level === 'untidy').map(row))}${part('Not checked', notChecked.map((x) => `- ${x}`))}${part('Links left out', left.map(([p, w]) => `- ${p}: ${w}`))}${part('Saves that were stopped', Object.entries(b.stopped).map(([p, n]) => `- ${p} (${n})`))}${part('Ignored on purpose', waved.map((g) => `- ${g.rule} "${g.what}": ${why(g)}`))}${part('Ignored, but no longer there (take these out)', stale.map((x) => `- ${x.rule} "${x.what}"`))}`)
  for (const g of real) console.log(`${g.level === 'broken' ? '!!' : ' !'} ${g.rule} | ${g.what} | ${g.detail} | ${g.sizes.join(',')} | ${g.pages.slice(0, 3).join(' ')}${g.pages.length > 3 ? ` +${g.pages.length - 3}` : ''}${g.on[0].after ? ` | after: ${g.on[0].after}` : ''}${g.picture ? ` | ${g.picture}` : ''}`)
  for (const x of notChecked) console.log(` ? not checked: ${x}`)
  const saves = Object.keys(b.stopped); if (saves.length) console.log(`   stopped before they left the browser: ${saves.slice(0, 5).join(', ')}${saves.length > 5 ? ` +${saves.length - 5}` : ''}. If a page READS its data this way, pass --allow-post`)
  console.log(`${verdict}: ${real.filter((g) => g.level === 'broken').length} broken, ${real.filter((g) => g.level === 'untidy').length} untidy, ${waved.length} ignored · ${measured} screens${args.open ? `, ${opened} things opened` : ''} · ${Math.round((Date.now() - began) / 1000)}s · ${join(OUT, 'report.md')}`)
  process.exit(notChecked.length ? 2 : real.length ? 1 : 0)
}

// How good is the check on THIS app? Breaks its pages in the browser, one way at a time, and counts what gets noticed.
async function selftest(url) {
  const BREAKS = readFileSync(join(HERE, 'breaks.js'), 'utf8'); ownFolder(); rmSync(join(OUT, 'missed'), { recursive: true, force: true }); mkdirSync(join(OUT, 'missed'), { recursive: true })
  const b = await start(url), origin = new URL(url).origin, sizes = args.sizes ? list(args.sizes) : ['laptop', 'android-upright', 'phone'], c = await b.context(sizes[0])
  const pages = args.pages ? paths(args.pages) : (await findPages(c, url, Number(args['max-pages'] ?? 8))).use, tally = {}, missed = [], jobs = sizes.flatMap((size) => pages.map((path) => [size, path])), contexts = {}
  await Promise.all([1, 2, 3].map(async () => {
    while (jobs.length) {
      const [size, path] = jobs.shift(), page = await (await (contexts[size] ??= b.context(size))).newPage()
      try {
        await open(page, origin + path); await page.evaluate(RULES); await page.evaluate(BREAKS)
        const see = () => page.evaluate((o) => window.__layoutCheck(o).map((f) => [f.rule, f.what, f.detail, f.box.join()].join('|')), { off: config.off ?? [], skip: config.skip ?? [] }), before = new Set(await see())
        for (const name of await page.evaluate(() => Object.keys(window.__breaks))) {
          const what = await page.evaluate((n) => window.__break(n), name); if (what === null) continue
          await page.waitForTimeout(50); const noticed = (await see()).some((x) => !before.has(x)), t = (tally[name] ??= [0, 0]); t[1]++
          if (noticed) t[0]++; else { missed.push(`${name}: ${size} ${path} "${what}"`); await page.screenshot({ path: join(OUT, 'missed', `${missed.length}.png`) }) }
          await page.evaluate(() => window.__mend()); const back = await see(); if (back.length !== before.size || back.some((x) => !before.has(x))) { before.clear(); for (const x of back) before.add(x) } // something didn't go back: compare with the page as it is now
        }
      } catch (e) { console.log(`not checked: ${size} ${path}: ${e.message.split('\n')[0].slice(0, 140)}`) } finally { await page.close().catch(() => {}) }
    }
  }))
  await b.close(); let a = 0, n = 0
  for (const [k, [x, y]] of Object.entries(tally)) { console.log(`${String(x).padStart(3)} of ${String(y).padEnd(3)} ${k}`); a += x; n += y }
  if (!n) stop('Nothing on these pages could be broken on purpose.')
  for (const m of missed) console.log(`  missed ${m}`)
  console.log(`NOTICED ${a} of ${n} faults made on purpose (${Math.round((a / n) * 100)}%). It says nothing about faults of a kind no rule knows.${missed.length ? ` Pictures: ${join(OUT, 'missed')}` : ''}`)
}

if (command === 'setup') await setup()
else if (command === 'login') await login(args._[0] ?? stop('login needs the address of the sign-in page'))
else if (command === 'logout') { rmSync(AUTH, { force: true }); console.log('Saved sign-in deleted.') }
else if (command === 'run') await run(args._[0] ?? stop('run needs the address of the app'))
else if (command === 'selftest') await selftest(args._[0] ?? stop('selftest needs the address of the app'))
else if (command === 'rules') { const seen = new Set(); for (const [, r, l] of RULES.matchAll(/add\('([a-z-]+)', '(\w+)'/g)) if (!seen.has(r)) { seen.add(r); console.log(`${r.padEnd(20)} ${l}`) } }
else stop(readFileSync(join(HERE, 'check.mjs'), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 24).map((l) => l.slice(3)).join('\n'))
