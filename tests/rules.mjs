// Every rule, twice: a page with the fault must be noticed, and the same page without it must stay quiet.
// Run from a folder that has Playwright installed:  node <repo>/tests/rules.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url)), SCRIPTS = join(HERE, '../skills/layout-check/scripts')
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright'), RULES = readFileSync(join(SCRIPTS, 'rules.js'), 'utf8')

const btn = (words, style = '') => `<button style="display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 16px;border:1px solid #888;background:#fff;${style}">${words}</button>`
const card = (inside, style = '') => `<div style="border:1px solid #ccc;padding:16px;width:600px;${style}">${inside}</div>`
const step = (w) => `<div style="width:${w}px;text-align:center"><div style="width:32px;height:32px;margin:auto;border-radius:50%;background:#222"></div>Step</div>`
const PIC = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="teal"/></svg>')}`
const table = (width, name = 'Ann Lee') => `<div style="width:500px;overflow-x:auto;border:1px solid #ccc"><table style="width:${width}px"><tr><td>${name}</td><td>Road bike</td><td style="text-align:right">${btn('Return')}</td></tr></table></div>`
const dialog = (top) => `<div role="dialog" aria-modal="true" style="position:fixed;top:${top}px;left:300px;width:400px;background:#fff;border:1px solid #888;padding:16px"><h2>Take payment</h2><p style="height:300px">Total 40</p>${btn('Pay now')}</div>`
const bar = (left) => `</main><nav style="position:fixed;left:0;top:0;bottom:0;width:90px;background:#111"><a href="#" style="position:absolute;bottom:16px;left:12px;color:#fff">Lock</a></nav><div style="position:fixed;left:${left}px;right:0;bottom:0;height:64px;background:#eee;padding:8px">${btn('Save')}</div><p style="margin-left:120px">New program</p>`

// rule: [with the fault, without it, touch screen?]
const CASES = {
  'off-center': [btn('Save', 'padding:0 6px 0 30px'), btn('Save')],
  'off-center (left on purpose)': [null, `<button style="display:flex;justify-content:space-between;width:240px;height:40px;border:1px solid #888">Sort by <b>Name</b></button><button style="display:flex;width:240px;height:40px;border:1px solid #888;align-items:center">Settings</button>`],
  'text-spills': [btn('Save and tell the customer', 'width:90px;white-space:nowrap;padding:0'), btn('Save and tell the customer', 'white-space:nowrap')],
  'uneven-gaps': [`<div style="display:flex">${step(60)}${step(120)}${step(60)}${step(60)}</div>`, `<div style="display:flex">${step(80)}${step(80)}${step(80)}${step(80)}</div>`],
  'uneven-gaps (icons beside words)': [null, `<div style="display:flex;gap:12px">${['Import', 'Export everything', 'Add'].map((w) => `<span style="display:flex;gap:6px;align-items:center"><svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>${w}</span>`).join('')}</div>`],
  'line-not-level': [`<div style="display:flex;align-items:center"><i style="width:40px;height:40px;border-radius:50%;background:#222"></i><i style="width:60px;height:2px;background:#222;margin:0 8px 14px"></i></div>`, `<div style="display:flex;align-items:center"><i style="width:40px;height:40px;border-radius:50%;background:#222"></i><i style="width:60px;height:2px;background:#222;margin:0 8px"></i></div>`],
  'squeezed-text': [`<p style="width:20px;overflow-wrap:anywhere">Chandler Arizona</p>`, `<p style="width:200px">Chandler Arizona</p>`],
  'text-overlap': [`<p style="margin:0">Due back tomorrow</p><p style="margin:-16px 0 0">Three days late</p>`, `<p style="margin:0">Due back tomorrow</p><p style="margin:0">Three days late</p>`],
  'text-cut': [`<div style="width:80px;overflow:hidden;white-space:nowrap">Specialized Turbo Vado</div>`, `<div style="width:280px;overflow:hidden;white-space:nowrap">Specialized Turbo Vado</div>`],
  'text-cut (exactly between two words)': [`<div style="width:50px;overflow:hidden;white-space:nowrap"><span>Marlo</span> <span style="margin-left:20px">Siberian</span></div>`, `<div style="width:250px;overflow:hidden;white-space:nowrap"><span>Marlo</span> <span style="margin-left:20px">Siberian</span></div>`],
  'hint-cut': [`<input placeholder="Search by name, bike or phone number" style="width:140px">`, `<input placeholder="Search by name, bike or phone number" style="width:400px">`],
  shortened: [`<div style="width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Specialized Turbo Vado</div>`, `<div title="Specialized Turbo Vado" style="width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Specialized Turbo Vado</div>`],
  'code-split': [`<div style="width:66px">Bike TRK-20931</div>`.replace('66', '50'), `<div style="width:240px">Bike TRK-20931</div>`],
  'words-covered': [`<ul><li style="position:relative;width:300px">Specialized Turbo Vado${btn('Return', 'position:absolute;left:110px;top:-10px')}</li></ul>`, `<ul><li style="position:relative;width:400px">Specialized Turbo Vado${btn('Return', 'position:absolute;right:0;top:-10px')}</li></ul>`],
  'words-covered (a card that is all link)': [null, `<div style="position:relative;border:1px solid #ccc;padding:20px;width:300px">Trek Marlin 7<a href="#" aria-label="Open" style="position:absolute;inset:0"></a></div>`],
  squashed: [`<div style="display:flex;width:200px"><i style="width:40px;height:40px;border-radius:50%;background:green"></i><span style="flex:0 0 174px">Bank account is connected</span></div>`, `<div style="display:flex;width:200px"><i style="width:40px;height:40px;border-radius:50%;background:green;flex-shrink:0"></i><span style="width:150px">Bank account is connected</span></div>`],
  'image-stretched': [`<img src="${PIC}" alt="Bike" style="width:120px;height:120px">`, `<img src="${PIC}" alt="Bike" style="width:120px;height:120px;object-fit:cover">`],
  'row-not-level': [`<div style="display:flex;gap:8px">${btn('Back')}${btn('Next', 'height:46px')}</div>`, `<div style="display:flex;gap:8px">${btn('Back')}${btn('Next')}</div>`],
  'row-not-level (a small icon button in a search box)': [null, `<div style="display:flex;gap:4px;align-items:center"><input style="height:48px;box-sizing:border-box;border:1px solid #888">${btn('<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="8"/></svg><span style="position:absolute;width:1px;height:1px;overflow:hidden">Filter</span>', 'width:40px;padding:0')}</div>`],
  'fields-not-level': [`<div style="display:grid;grid-template-columns:160px 160px;gap:12px"><label>Days<input style="display:block;height:40px;width:100%;box-sizing:border-box"></label><label>Most bikes per customer at once<input style="display:block;height:40px;width:100%;box-sizing:border-box"></label></div>`, `<div style="display:grid;grid-template-columns:160px 160px;gap:12px;align-items:end"><label>Days<input style="display:block;height:40px;width:100%;box-sizing:border-box"></label><label>Most bikes per customer at once<input style="display:block;height:40px;width:100%;box-sizing:border-box"></label></div>`],
  'off-the-line': [`<div><h2>Rules</h2><p style="margin-left:4px">Two weeks</p><p>Three bikes</p><p>One card</p></div>`, `<div><h2>Rules</h2><p>Two weeks</p><p>Three bikes</p><p>One card</p></div>`],
  'widths-differ': [`${card('Sign', 'width:632px;margin-bottom:12px')}${card('Print')}`, `${card('Sign', 'margin-bottom:12px')}${card('Print')}`],
  'outside-card': [card(`<div style="width:660px;background:#eee">Totals</div>`), card(`<div style="background:#eee">Totals</div>`)],
  'outside-card (a table wider than its column)': [`<div style="width:500px"><h2>Texts</h2><table style="width:560px"><tr><td>Welcome</td><td>Sent</td></tr></table></div>`, `<div style="width:500px"><h2>Texts</h2><table style="width:500px"><tr><td>Welcome</td><td>Sent</td></tr></table></div>`],
  'past-the-edge': [table(680), table(500)],
  'slides-unseen': [`<div style="display:flex;gap:0;width:300px;overflow-x:auto">${['Rent', 'Return', 'Repair'].map((w) => `<div style="flex:0 0 150px;height:60px">${w}</div>`).join('')}</div>`, `<div style="display:flex;gap:0;width:300px;overflow-x:auto">${['Rent', 'Return', 'Repair'].map((w) => `<div style="flex:0 0 120px;height:60px">${w}</div>`).join('')}</div>`, true],
  'button-cut': [`<div style="width:300px;overflow:hidden;white-space:nowrap">Turbo Vado, rented ${btn('Return the bike', 'margin-left:60px')}</div>`, `<div style="width:500px;overflow:hidden;white-space:nowrap">Turbo Vado, rented ${btn('Return the bike', 'margin-left:60px')}</div>`],
  'button-cut (pushed off the screen)': [`<div style="overflow-x:clip"><div style="display:flex">${btn('Add', 'position:relative;left:1100px')}</div></div>`, `<div style="display:flex">${btn('Add')}</div>`],
  'button-cut (a drawer that waits off the screen)': [null, `<div style="overflow-x:hidden"><aside style="position:fixed;top:0;left:0;width:240px;transform:translateX(-100%)">${btn('Customers')}${btn('Bikes')}</aside><p>Home</p></div>`],
  'popup-past-screen': [dialog(500), dialog(60)],
  'bar-over-button': [`<div style="height:1400px"></div>${btn('Remove customer')}<div style="position:fixed;left:0;right:0;bottom:0;height:80px;background:#222;color:#fff">Cookies</div>`, `<div style="height:1400px"></div>${btn('Remove customer', 'margin-bottom:120px')}<div style="position:fixed;left:0;right:0;bottom:0;height:80px;background:#222;color:#fff">Cookies</div>`],
  'bar-over-menu': [bar(0), bar(90)],
  'page-slides': [`<div style="width:1500px;background:#eee">A wide banner</div>`, `<div style="width:100%;background:#eee">A banner</div>`],
}

const b = await chromium.launch(); let bad = 0
const look = async (inside, touch) => {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 }, ...(touch ? { hasTouch: true, isMobile: true } : {}) })
  await p.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font:16px/1.4 Arial;margin:24px"><main>${inside}</main></body>`); await p.waitForTimeout(30)
  const scroll = () => p.evaluate(() => scrollY), was = await scroll(); await p.evaluate(RULES); const found = await p.evaluate(() => window.__layoutCheck())
  if ((await scroll()) !== was) { bad++; console.log('FAIL the check left the page scrolled') }
  await p.close(); return found
}
for (const [label, [fault, fine, touch]] of Object.entries(CASES)) {
  const rule = label.split(' ')[0]
  if (fault) { const f = await look(fault, touch); if (!f.some((x) => x.rule === rule)) { bad++; console.log(`FAIL ${label}: the fault was not noticed. Found: ${f.map((x) => `${x.rule} ${x.detail}`).join('; ') || 'nothing'}`) } }
  const q = await look(fine, touch); if (q.length) { bad++; console.log(`FAIL ${label}: the good page was blamed: ${q.map((x) => `${x.rule} "${x.what}" ${x.detail}`).join('; ')}`) }
}
await b.close()

// the list of rules, the guide and these tests must name the same ones
const inCode = new Set([...RULES.matchAll(/add\('([a-z-]+)', '\w+'/g)].map((m) => m[1])), tested = new Set(Object.keys(CASES).map((k) => k.split(' ')[0])), guide = new Set([...readFileSync(join(SCRIPTS, '../references/rules.md'), 'utf8').matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]))
for (const r of inCode) { if (!tested.has(r)) { bad++; console.log(`FAIL ${r} has no test`) } if (!guide.has(r)) { bad++; console.log(`FAIL ${r} is not in references/rules.md`) } }
for (const r of guide) if (!inCode.has(r)) { bad++; console.log(`FAIL references/rules.md names ${r}, which does not exist`) }
console.log(bad ? `${bad} failed` : `${inCode.size} rules: every fault noticed, every good page left alone`); process.exit(bad ? 1 : 0)
