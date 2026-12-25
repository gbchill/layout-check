// The whole thing, on the made-up bike shop. Run from a folder that has Playwright installed:  node <repo>/tests/run.mjs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bikeDesk } from './bike-desk.mjs'

const CHECK = join(dirname(fileURLToPath(import.meta.url)), '../skills/layout-check/scripts/check.mjs'), work = mkdtempSync(join(tmpdir(), 'layout-check-test-'))
let bad = 0, n = 0
const is = (what, ok, more = '') => { n++; if (!ok) { bad++; console.log(`FAIL ${what}${more ? `\n     ${more}` : ''}`) } }
// each run gets its own folder that borrows this folder's Playwright
const folder = (name) => { const d = join(work, name); mkdirSync(d, { recursive: true }); if (!existsSync(join(d, 'node_modules'))) symlinkSync(join(process.cwd(), 'node_modules'), join(d, 'node_modules'), 'junction'); writeFileSync(join(d, 'package.json'), '{}'); return d }
const check = (dir, ...a) => new Promise((done) => { const p = spawn(process.execPath, [CHECK, ...a], { cwd: dir, env: { ...process.env, LAYOUT_CHECK_HEADLESS: '1', LAYOUT_CHECK_LOGIN_SECONDS: '3' } }); let out = ''; p.stdout.on('data', (x) => (out += x)); p.stderr.on('data', (x) => (out += x)); p.on('close', (code) => done({ code, out, report: existsSync(join(dir, '.layout-check/report.json')) ? JSON.parse(readFileSync(join(dir, '.layout-check/report.json'), 'utf8')) : null })) })

const good = bikeDesk(), door = bikeDesk(), faulty = bikeDesk({ faulty: true }), G = await good.listen(), D = await door.listen(), F = await faulty.listen()
await Promise.all([
  (async () => {
    const d = folder('clean'), r = await check(d, 'run', G)
    is('the good shop is clean at every size', r.code === 0 && r.report.verdict === 'CLEAN', r.out)
    is('it finds the pages by itself, one of each kind', ['/', '/customers', '/rentals', '/settings'].every((p) => r.report?.pages.includes(p)) && r.report.pages.filter((p) => /customers\/\d/.test(p)).length === 1, r.report?.pages.join(' '))
    is('it never signs out or downloads', !good.asked.some((x) => /logout|pdf/.test(x)))
    is('no save reaches the server', good.saved.length === 0 && r.report?.savesStopped['POST /track'] > 0, good.saved.join())
    is('it makes sheets to look at', r.report?.sheets.length >= 9 && existsSync(join(d, '.layout-check', r.report.sheets[0])))
    is('its folder stays out of git', readFileSync(join(d, '.layout-check/.gitignore'), 'utf8') === '*\n')
  })(),
  (async () => {
    const d = folder('faulty'), r = await check(d, 'run', F, '--sizes', 'laptop,phone', '--open'), f = r.report?.findings ?? []
    is('faults end with 1', r.code === 1, r.out)
    is('a fault that only long names show', f.some((x) => x.rule === 'text-cut' && /long names/.test(x.on[0].after)), r.out)
    is('a menu that opens past the screen', f.some((x) => x.rule === 'popup-past-screen' && x.on[0].after === 'More'), r.out)
    is('words off center in Save', f.some((x) => x.rule === 'off-center' && x.what === 'Save'), r.out)
    is('a picture of each finding', f.length > 0 && f.every((x) => x.picture && existsSync(join(d, '.layout-check', x.picture))))
    is('buttons were pressed and nothing was saved', r.report?.opened >= 14 && faulty.saved.length === 0 && r.report.savesStopped['POST /save'] > 0, `opened ${r.report?.opened}, stopped ${JSON.stringify(r.report?.savesStopped)}, saved ${faulty.saved.join()}`)
    const save = f.find((x) => x.what === 'Save'), only = ['run', F, '--sizes', 'laptop', '--pages', 'C:/Program Files/Git/settings']
    writeFileSync(join(d, 'layout-check.json'), JSON.stringify({ ignore: [{ rule: save?.rule, what: save?.what, why: 'test' }] })); const i = await check(d, ...only)
    is('an ignored finding is waved through and still listed (and Git Bash paths work)', i.code === 0 && i.report.ignored[0]?.why === 'test', i.out)
    writeFileSync(join(d, 'layout-check.json'), JSON.stringify({ ignore: [{ rule: 'off-center', what: 'Save' }] })); is('ignoring needs a reason', (await check(d, ...only)).code === 2)
  })(),
  (async () => {
    const d = folder('signin'), before = await check(d, 'run', D, '--pages', '/staff', '--sizes', 'laptop')
    is('a page behind a sign-in is "not checked", never "clean"', before.code === 2 && /not checked.*login/.test(before.out), before.out)
    await check(d, 'login', `${D}/login`); const after = await check(d, 'run', D, '--pages', '/staff', '--sizes', 'laptop')
    is('after signing in it is checked', after.code === 0 && after.report.measured === 1, after.out)
    await check(d, 'logout'); is('logout deletes the sign-in', !existsSync(join(d, '.layout-check/auth.json')))
    const dead = await check(d, 'run', 'http://localhost:9', '--sizes', 'laptop'); is('no app running is not "clean"', dead.code === 2, dead.out)
    is('no pressing buttons on a live site by accident', (await check(d, 'run', 'https://example.com', '--open')).code === 2)
    is('a mistyped option is refused', (await check(d, 'run', G, '--opne')).code === 2)
  })(),
  (async () => { const r = await check(folder('self'), 'selftest', G), pct = Number(r.out.match(/\((\d+)%\)/)?.[1]); console.log(r.out.trim().split('\n').filter((l) => / of |missed|NOTICED/.test(l)).join('\n')); is('the self-test notices at least 90%', pct >= 90, r.out) })(),
])
good.server.close(); door.server.close(); faulty.server.close(); try { rmSync(work, { recursive: true, force: true }) } catch { /* Windows may hold on to it */ }
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0)
