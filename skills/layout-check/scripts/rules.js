// The rules. This file runs inside the page and only measures: no AI, no screenshots, no baseline.
// window.__layoutCheck() returns [{ rule, level, what, detail, tag, box, i }], and keeps the elements
// in window.__layoutCheckElements so a picture can be taken of each one.
//
// level "broken": something can't be read or reached.   level "untidy": it works, and looks wrong.
// What each rule means, when it is a false alarm and how to fix it: references/rules.md
window.__layoutCheck = (options = {}) => {
  const off = new Set(options.off ?? [])
  const scope = options.scope ?? document.body
  const SKIP = ['script,style,noscript,template', 'nextjs-portal,vite-error-overlay,#webpack-dev-server-client-overlay', '#layout-check-ring', ...(options.skip ?? [])].join(',')
  const POPUP = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],dialog[open],[popover]'
  const CONTROL = 'button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=menuitem],[role=option]'
  const found = []
  const elements = (window.__layoutCheckElements = [])

  // ---------- helpers ----------
  const round = (x) => Math.round(x * 10) / 10
  const boxes = new Map()
  const styles = new Map()
  const now = (e) => e.getBoundingClientRect()
  const box = (e) => boxes.get(e) ?? (boxes.set(e, now(e)), boxes.get(e))
  const css = (e) => styles.get(e) ?? (styles.set(e, getComputedStyle(e)), styles.get(e))
  const clear = (color) => color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color) || /\/\s*0%?\)$/.test(color)
  const bordered = (c, side = 'Top') => parseFloat(c[`border${side}Width`]) > 0 && c[`border${side}Style`] !== 'none' && !clear(c[`border${side}Color`])
  const painted = (e) => { const c = css(e); return !clear(c.backgroundColor) || c.backgroundImage !== 'none' || bordered(c) }
  const name = (e) => (e.getAttribute?.('aria-label') || e.innerText || e.textContent || e.getAttribute?.('placeholder') || e.getAttribute?.('name') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 48)
  const up = function* (e) { for (let x = e; x && x !== document.documentElement; x = x.parentElement) yield x }
  const readerOnly = new Map() // words meant for screen readers sit in a 1px box
  const forReaders = (e) => { if (!e || e === document.body) return false; if (!readerOnly.has(e)) { const r = box(e), c = css(e); readerOnly.set(e, (r.width <= 1.5 && r.height <= 1.5 && c.overflow !== 'visible') || /inset\(50%|inset\(100%/.test(c.clipPath) || forReaders(e.parentElement)) } return readerOnly.get(e) }
  const shown = new Map()
  const visible = (e) => { if (!shown.has(e)) { const r = box(e); shown.set(e, r.width > 1 && r.height > 1 && (e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true }) ?? css(e).visibility !== 'hidden') && !e.closest(SKIP) && !forReaders(e)) } return shown.get(e) }
  const floating = (e) => { for (const x of up(e)) if (/fixed|sticky/.test(css(x).position)) return x; return null }
  const popup = (e) => e.closest(POPUP)
  const slides = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(css(x).overflowX) && x.scrollWidth > x.clientWidth + 1) return x; return null }
  const all = [...scope.querySelectorAll('*')].filter((e) => (!e.closest('svg') || e.tagName === 'svg') && visible(e))
  const add = (rule, level, e, detail, r = box(e), what = name(e)) => {
    if (off.has(rule)) return
    const tag = e.outerHTML?.match(/^<[^>]*>/)?.[0].replace(/\s+/g, ' ').slice(0, 160) ?? ''
    found.push({ rule, level, what: what || tag.slice(0, 48), detail, tag, box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(round), i: elements.push(e) - 1 })
  }

  // the part of r that no parent cuts away
  const clipped = (from, r) => {
    let { left, top, right, bottom } = r
    for (let x = from; x && x !== document.body; x = x.parentElement) {
      const c = css(x), q = box(x)
      if (c.overflowX !== 'visible') { left = Math.max(left, q.left); right = Math.min(right, q.right) }
      if (c.overflowY !== 'visible') { top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom) }
      if (c.position === 'fixed') break
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top }
  }

  // the box around what is really drawn inside e: its words, icons, pictures and dots
  const ink = (e) => {
    let b = null
    const grow = (r) => { if (r.width >= 1 && r.height >= 1) b = b ? { left: Math.min(b.left, r.left), top: Math.min(b.top, r.top), right: Math.max(b.right, r.right), bottom: Math.max(b.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
    const loose = (x) => { for (; x && x !== e; x = x.parentElement) if (/absolute|fixed/.test(css(x).position)) return true; return false }
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) { const t = walk.currentNode, p = t.parentElement; if (!t.data.trim() || !visible(p) || loose(p)) continue; const g = document.createRange(); g.selectNodeContents(t); for (const r of g.getClientRects()) grow(r) }
    for (const s of e.querySelectorAll('svg,img')) if (!s.parentElement.closest('svg') && visible(s) && !loose(s)) grow(box(s))
    for (const s of e.querySelectorAll('*')) if (!s.childNodes.length && !s.closest('svg') && s.tagName !== 'IMG' && visible(s) && box(s).width < 26 && !loose(s) && painted(s)) grow(box(s))
    return b
  }

  // every piece of text on the page, with the boxes of its lines
  const texts = []
  {
    const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const t = walk.currentNode, p = t.parentElement
      if (t.data.trim().length < 2 || !p || p.closest('svg,option,textarea') || !visible(p)) continue
      const g = document.createRange(); g.selectNodeContents(t)
      const lines = [...g.getClientRects()].filter((r) => r.width > 1)
      const parts = lines.map((r) => clipped(p, r)).filter((r) => r.width > 1 && r.height > 4)
      if (parts.length) texts.push({ t, p, lines, parts, count: new Set(lines.map((r) => Math.round(r.top))).size })
    }
  }

  // what is painted over p at this spot, or null. See-through boxes in front don't hide anything.
  const cover = (p, x, y) => {
    for (const h of document.elementsFromPoint(x, y)) {
      if (h === p || h.contains(p)) return null
      if (h.closest(SKIP)) continue
      if (p.contains(h)) { if (painted(h) && css(h).position !== 'static') return h; continue }
      if (painted(h) || /^(img|video|canvas|iframe)$/i.test(h.tagName)) return h
    }
    return null
  }

  // is this really what a person sees at that spot? Scrolls there if it has to, and puts everything back.
  const seenAt = (p, r) => {
    let x = r.left + r.width / 2, y = r.top + r.height / 2, back = null
    if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) {
      const before = now(p); back = [...up(p)].map((e) => [e, e.scrollTop, e.scrollLeft]); back.push([document.scrollingElement, scrollY, scrollX])
      p.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const after = now(p); x += after.left - before.left; y += after.top - before.top
    }
    const lid = cover(p, x, y)
    if (back) for (const [e, t, l] of back) { e.scrollTop = t; e.scrollLeft = l }
    return !lid
  }

  // ---------- centering and spacing ----------
  // Words or an icon in a button, badge or circle that is meant to be centered
  for (const e of all) {
    if (e.matches('[role=switch],input,select,textarea,tr,td,th') || !painted(e)) continue
    const c = css(e), r = box(e)
    if (r.width > 700 || r.height > 90) continue
    const flex = /flex/.test(c.display), grid = /grid/.test(c.display)
    const row = flex && !c.flexDirection.startsWith('column')
    let centered = (row && c.justifyContent === 'center') || (grid && (c.justifyItems === 'center' || c.justifyContent === 'center'))
    if (!flex && !grid && c.textAlign === 'center' && e.matches('button,a,span,[role=button],[role=tab]')) {
      const words = [e, ...e.querySelectorAll('*')].find((k) => [...k.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))
      centered = !words || (css(words).textAlign === 'center' && (words === e || !/flex|grid/.test(css(words.parentElement).display)))
    }
    if (!centered) continue
    const b = ink(e); if (!b) continue
    const dx = (b.left + b.right) / 2 - (r.left + r.width / 2), dy = (b.top + b.bottom) / 2 - (r.top + r.height / 2)
    if (b.left < r.left - 1 || b.right > r.right + 1) { add('text-spills', 'broken', e, `${round(Math.max(r.left - b.left, b.right - r.right))}px past its button`); continue }
    if (Math.abs(dx) > 1.6) add('off-center', 'untidy', e, `${round(Math.abs(dx))}px too far ${dx < 0 ? 'left' : 'right'}`)
    if (Math.abs(dy) > 2.6 && (c.alignItems === 'center' || e.matches('button,[role=button]'))) add('off-center', 'untidy', e, `${round(Math.abs(dy))}px too ${dy < 0 ? 'high' : 'low'}`)
  }

  // Same-size shapes in one row with different gaps between them
  const told = new Set()
  for (const e of all) {
    if (!/flex|grid/.test(css(e).display) || /…/.test(e.textContent)) continue
    const groups = new Map()
    for (const k of e.querySelectorAll('*')) {
      if ((k.closest('svg') && k.tagName !== 'svg') || !visible(k)) continue
      const r = box(k); if (r.height < 20 || r.height > 120) continue
      const key = `${k.tagName} ${round(r.width)} x ${round(r.height)}@${Math.round(r.top + r.height / 2)}`
      groups.set(key, [...(groups.get(key) ?? []), k])
    }
    for (const [key, g] of groups) {
      const top = g.filter((k) => !g.some((o) => o !== k && o.contains(k)))
      if (top.length < 3 || top.length > 8 || told.has(top[0])) continue
      let home = top[0]; while (home && !top.every((k) => home.contains(k))) home = home.parentElement
      if (home !== e) continue
      // an icon with its word beside it moves with the length of the word: that is not a fault
      const beside = (k) => { const item = [...e.children].find((x) => x.contains(k)), q = box(k), mid = q.top + q.height / 2; return item !== k && texts.some(({ p, parts }) => item.contains(p) && !k.contains(p) && parts.some((r) => r.top < mid && r.bottom > mid)) }
      if (top.some(beside)) continue
      const x = top.map((k) => box(k).left).sort((a, b) => a - b), gaps = x.slice(1).map((v, i) => v - x[i] - box(top[0]).width), d = Math.max(...gaps) - Math.min(...gaps)
      if (d > 2 && d < 60) { told.add(top[0]); add('uneven-gaps', 'untidy', e, `gaps of ${gaps.map(round).join(', ')}px between ${key.split('@')[0].toLowerCase()}`) }
    }
  }

  // A thin line that should run through the middle of the circle beside it
  const circles = all.filter((e) => { const r = box(e); return r.width >= 20 && r.width <= 60 && Math.abs(r.width - r.height) <= 1 && parseFloat(css(e).borderTopLeftRadius) >= r.width / 2 - 1 })
  if (circles.length) for (const e of all) {
    const r = box(e); if (r.height > 3 || r.width < 14 || r.width > 400 || !painted(e)) continue
    for (const o of circles) {
      const q = box(o), gap = Math.max(q.left - r.right, r.left - q.right), d = r.top + r.height / 2 - (q.top + q.height / 2)
      if (gap >= 0 && gap <= 40 && Math.abs(d) > 1.5 && Math.abs(d) < q.height / 2) { add('line-not-level', 'untidy', e.parentElement, `line sits ${round(Math.abs(d))}px ${d < 0 ? 'above' : 'below'} the middle of the circle`); break }
    }
  }

  // ---------- words ----------
  // A few letters on each line. One whole word per line is narrow, not broken.
  for (const { t, p, count } of texts) { const letters = t.data.trim().length, words = t.data.trim().split(/\s+/).length; if (count >= 3 && letters / count < 5 && count > words) add('squeezed-text', 'broken', p, `${letters} letters on ${count} lines`) }

  // Words printed on other words
  {
    const lines = texts.flatMap((x) => x.parts.map((r) => ({ ...x, r }))).sort((a, b) => a.r.top - b.r.top), hit = new Set()
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom - 3; j++) {
      const a = lines[i], b = lines[j]; if (a.t === b.t || hit.has(a.t)) continue
      const wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), tall = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (wide <= 2 || tall <= Math.max(5, Math.min(a.r.height, b.r.height) * 0.4) || floating(a.p) !== floating(b.p) || !seenAt(a.p, a.r) || !seenAt(b.p, b.r)) continue
      hit.add(a.t); add('text-overlap', 'broken', a.p, `on top of "${name(b.p)}"`, a.r)
    }
  }

  // Words that a box cuts off, with no "…" to say so
  const hiddenWords = (e, q, mine) => {
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) { const t = walk.currentNode, p = t.parentElement; if (t.data.trim().length < 2 || !visible(p) || /absolute|fixed/.test(css(p).position)) continue; const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect(), before = mine.find(({ lines }) => lines.some((l) => l.right <= q.right + 2 && l.right > q.left && Math.abs(l.top - r.top) < 3 && r.left - l.right < 40)); if (r.width > 1 && r.left >= q.right - 2 && before) return { p: before.p, lines: [r] } }
  }
  for (const e of all) {
    const c = css(e); if (!/hidden|clip/.test(c.overflowX) || c.textOverflow === 'ellipsis' || e.scrollWidth - e.clientWidth < 3 || box(e).width < 12 || /img|video|canvas/i.test(e.tagName)) continue
    const q = box(e), mine = texts.filter(({ p }) => e.contains(p) && !popup(p) === !popup(e)), level = (r) => r.top < q.bottom && r.bottom > q.top
    const words = mine.find(({ lines }) => lines.some((r) => r.left < q.right - 2 && r.right > q.right + 2 && level(r)))
      ?? hiddenWords(e, q, mine) // the cut can fall exactly between two words
    if (words && !e.getAnimations({ subtree: true }).length) add('text-cut', 'broken', e, `${round(Math.max(...words.lines.map((r) => r.right)) - box(e).right)}px of it is hidden`, box(e), name(words.p))
  }

  // The gray hint in an empty box is longer than the box
  const pen = document.createElement('canvas').getContext('2d')
  for (const e of all) {
    if (e.tagName !== 'INPUT' || !e.placeholder || e.value) continue
    const c = css(e); if (c.textOverflow === 'ellipsis') continue
    pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`
    const room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), need = pen.measureText(e.placeholder).width
    if (need > room + 1) add('hint-cut', 'untidy', e, `needs ${round(need)}px, has ${round(room)}px`, box(e), e.placeholder)
  }

  // Shortened with "…", and nothing on the page gives the rest
  for (const e of all) if (css(e).textOverflow === 'ellipsis' && !e.matches('input,select') && e.scrollWidth > e.clientWidth + 1 && css(e).overflowX !== 'visible' && !e.closest('[title],[data-tooltip],h1')) add('shortened', 'untidy', e, `"…" hides ${round(e.scrollWidth - e.clientWidth)}px`)

  // A code, date or phone number broken over two lines
  for (const { t, p } of texts) for (const m of t.data.matchAll(/\S*\d\S*/g)) {
    if (!/-/.test(m[0]) || m[0].length > 16 || /\/\//.test(m[0])) continue
    const g = document.createRange(); g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length)
    if (new Set([...g.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top))).size > 1) add('code-split', 'untidy', p, `"${m[0]}" is on two lines`)
  }

  // Something painted lies over the start, middle or end of words
  for (const { t, p, parts } of texts) {
    const r = parts[0]; if (r.width < 24) continue
    const y = r.top + r.height / 2; if (y < 0 || y > innerHeight) continue
    for (const x of [r.right - 4, r.left + 4, r.left + r.width / 2]) {
      if (x < 0 || x > innerWidth) continue
      const lid = cover(p, x, y), same = lid && p.closest('tr,li,[role=row]')?.contains(lid)
      if (!lid || popup(lid) !== popup(p) || (!same && floating(lid) !== floating(p)) || css(lid).opacity < 0.5) continue
      add('words-covered', 'broken', p, `under "${name(lid)}"`, r, t.data.trim().slice(0, 48)); break
    }
  }

  // ---------- shapes ----------
  // Something meant to be round or square that got squashed
  const squashed = new Set()
  const squash = (e, w, h) => { if (squashed.has(e)) return; squashed.add(e); add('squashed', 'untidy', e, `${round(w)} wide, ${round(h)} tall`, box(e), name(e.closest('button,a,li,p,label') ?? e.parentElement ?? e)) }
  for (const e of all) {
    const r = box(e), c = css(e)
    if (e.tagName === 'svg') { const v = (e.getAttribute('viewBox') ?? '').split(/[ ,]+/).map(Number); if (v.length === 4 && v[2] === v[3] && r.height >= 8 && r.height <= 64 && r.width < r.height - 1.5) squash(e, r.width, r.height); continue }
    // Tailwind says what was meant: size-10, or w-10 h-10
    const m = (e.className?.toString?.() ?? '').match(/(?:^| )(?:size-([\d.]+)|w-([\d.]+) h-([\d.]+)|h-([\d.]+) w-([\d.]+))(?= |$)/)
    if (m && !/:(?:w|h|size)-/.test(e.className) && (m[1] || (m[2] && m[2] === m[3]) || (m[4] && m[4] === m[5])) && painted(e) && r.width > 3 && r.height > 3 && r.width < r.height - 1.5) { squash(e, r.width, r.height); continue }
    // a round thing that is taller than it is wide
    if (r.width >= 10 && r.height <= 80 && r.height - r.width >= 3 && r.height < r.width * 2.5 && parseFloat(c.borderTopLeftRadius) >= r.width / 2 - 1 && painted(e) && !e.matches('[role=scrollbar],[role=slider],[role=progressbar],[role=progressbar] *')) squash(e, r.width, r.height)
  }

  // A picture drawn in the wrong proportions
  for (const e of all) {
    if (e.tagName !== 'IMG' || !e.complete || !e.naturalWidth || !e.naturalHeight || css(e).objectFit !== 'fill' || e.clientWidth < 16 || e.clientHeight < 16) continue
    const own = e.naturalWidth / e.naturalHeight, drawn = e.clientWidth / e.clientHeight
    if (Math.abs(own / drawn - 1) > 0.04) add('image-stretched', 'untidy', e, `drawn ${e.clientWidth} x ${e.clientHeight}, the picture is ${e.naturalWidth} x ${e.naturalHeight}`, box(e), e.alt || e.currentSrc.split('/').pop().slice(0, 48))
  }

  // ---------- lining up ----------
  // Two controls side by side: almost the same height or almost level
  const controls = all.filter((e) => e.matches('button,a,input,select,[role=button]') && painted(e) && box(e).height >= 22 && box(e).height < 80 && !/checkbox|radio|hidden|range|file/.test(e.type ?? '') && e.getAttribute('role') !== 'switch')
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = box(controls[i]), b = box(controls[j]); if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 15) continue
    const gap = Math.max(b.left - a.right, a.left - b.right); if (gap < 0 || gap > 28 || popup(controls[i]) !== popup(controls[j]) || floating(controls[i]) !== floating(controls[j])) continue
    const tall = Math.abs(a.height - b.height), level = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)
    // a small icon button at the end of a taller box, both on one line, is a choice
    const icon = (e, r) => e.matches('button,a,[role=button]') && Math.abs(r.width - r.height) < 2 && !texts.some(({ p }) => e.contains(p))
    if (level <= 1.2 && icon(controls[i], a) !== icon(controls[j], b)) continue
    if ((tall > 1 && tall < 11) || (level > 1.2 && level < 9)) add('row-not-level', 'untidy', controls[i], `beside "${name(controls[j])}": ${round(a.height)}px and ${round(b.height)}px tall, ${round(level)}px off level`)
  }

  // Boxes to type in, side by side, one lower than the other
  const fields = all.filter((e) => (e.matches('input,select,textarea') && !/checkbox|radio|hidden|file|range/.test(e.type ?? '')) || e.getAttribute('role') === 'combobox').filter((e) => box(e).height >= 28), low = new Set()
  for (let i = 0; i < fields.length; i++) for (let j = i + 1; j < fields.length; j++) {
    const a = box(fields[i]), b = box(fields[j]), d = Math.abs(a.top - b.top)
    if (low.has(fields[j]) || d < 2 || d > 40 || (a.right > b.left && b.right > a.left) || Math.abs(a.height - b.height) > 2 || Math.max(b.left - a.right, a.left - b.right) > 80) continue
    let home = fields[i].parentElement; while (home && !home.contains(fields[j])) home = home.parentElement
    if (!home || !/grid|flex/.test(css(home).display)) continue
    const label = (e) => (e.labels?.[0]?.innerText ?? name(e)).trim().slice(0, 34); low.add(fields[j])
    add('fields-not-level', 'untidy', home, `${round(d)}px off from "${label(fields[j])}"`, { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), width: Math.max(a.right, b.right) - Math.min(a.left, b.left), height: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) }, label(fields[i]))
  }

  // In a stack, one block starts a few pixels off the line the others share
  for (const e of all) {
    if (e.tagName === 'svg') continue
    const kids = [...e.children].filter((k) => visible(k) && !/absolute|fixed/.test(css(k).position) && !/^inline/.test(css(k).display)); if (kids.length < 3) continue
    const r = kids.map(box); if (r.some((q, i) => i && q.top < r[i - 1].bottom - 2)) continue
    const count = {}; for (const q of r) count[round(q.left)] = (count[round(q.left)] ?? 0) + 1
    const [line, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0]; if (n < 2 || n < kids.length / 2) continue
    kids.forEach((k, i) => { const d = r[i].left - line; if (Math.abs(d) >= 1 && Math.abs(d) <= 7) add('off-the-line', 'untidy', k, `starts ${round(Math.abs(d))}px ${d < 0 ? 'left' : 'right'} of the blocks around it`) })
  }

  // Boxes on top of each other whose right edges miss by a little
  const cards = [], main = document.querySelector('main') ?? document.body
  const collect = (e) => { for (const k of e.children) { if (!visible(k) || /absolute|fixed|sticky/.test(css(k).position) || k.closest(`svg,${POPUP}`) || (/auto|scroll/.test(css(k).overflowX) && k.scrollWidth > k.clientWidth + 1)) continue; const r = box(k); if (painted(k) && r.width < box(main).width - 24 && r.width > 60 && r.height > 20) cards.push(k); else collect(k) } }
  if (scope === document.body) collect(main)
  for (const a of cards) for (const b of cards) {
    const p = box(a), q = box(b), gap = q.top - p.bottom
    if (a === b || gap < 0 || gap > 64 || q.width < 300 || p.width < 300 || Math.abs(p.left - q.left) >= 3 || cards.some((c) => c !== a && c !== b && box(c).left >= Math.min(p.right, q.right) - 1 && box(c).top < q.bottom && box(c).bottom > p.top)) continue
    const d = p.right - q.right; if (Math.abs(d) > 2 && Math.abs(d) < 60) add('widths-differ', 'untidy', a, `${round(Math.abs(d))}px ${d > 0 ? 'wider' : 'narrower'} than the box under it, "${name(b).slice(0, 24)}"`)
  }

  // Something sticks out of the card it is in
  for (const e of all) {
    const c = css(e), r = box(e); if (!bordered(c, 'Left') || !bordered(c, 'Right') || c.overflowX !== 'visible' || r.width < 120) continue
    const out = [...e.querySelectorAll('*')].find((k) => { if (k.closest('svg') || !visible(k)) return false; const q = box(k); if (q.right <= r.right + 1.5 && q.left >= r.left - 1.5) return false; for (let x = k; x && x !== e; x = x.parentElement) if (/absolute|fixed/.test(css(x).position) || (x !== k && css(x).overflowX !== 'visible')) return false; return true })
    if (out) add('outside-card', 'broken', out, `${round(Math.max(box(out).right - r.right, r.left - box(out).left))}px past the edge of its card`)
  }

  // The same without a border: a table, picture or painted block wider than the column it is in
  for (const e of all) {
    const p = e.parentElement; if (!p || p === document.body || !(e.matches('table,img,video,pre,input,button') || painted(e)) || !visible(p)) continue
    const c = css(e), o = css(p), r = box(e), q = box(p), past = r.right - q.right
    if (past < 3 || q.width < 160 || r.left >= q.right || /absolute|fixed|sticky/.test(c.position) || parseFloat(c.marginRight) < 0 || parseFloat(c.marginLeft) < 0 || c.transform !== 'none' || o.overflowX !== 'visible' || /inline|contents/.test(o.display) || found.some((f) => f.rule === 'outside-card' && (elements[f.i].contains(e) || e.contains(elements[f.i])))) continue
    add('outside-card', 'broken', e, `${round(past)}px past the edge of its column`)
  }

  // ---------- edges ----------
  // A list wider than its box: what is past the edge, or cut by it
  for (const e of all) {
    const c = css(e), extra = e.scrollWidth - e.clientWidth
    if (!/auto|scroll/.test(c.overflowX) || extra < 2 || e.matches('html,body,pre,code,textarea,[role=tablist]') || e.closest('[role=tablist],pre') || c.scrollSnapType !== 'none') continue
    const edge = box(e).left + e.clientLeft + e.clientWidth, inside = [...e.querySelectorAll(CONTROL)].filter(visible)
    const past = inside.filter((k) => box(k).right > edge + 2)
    if (e.querySelector('table,[role=row]') || e.tagName === 'TABLE') {
      const cut = [...e.querySelectorAll('td,th,p,span')].filter((k) => visible(k) && !k.querySelector('td,th,p,span') && k.textContent.trim() && box(k).left < edge && box(k).right > edge + 2)
      if (past.length) add('past-the-edge', 'broken', e, `${extra}px too wide; out of sight: ${[...new Set(past.map(name))].slice(0, 4).join(', ')}`)
      else if (cut.length) add('past-the-edge', 'untidy', e, `${extra}px too wide; cut at the edge: ${[...new Set(cut.map(name))].slice(0, 4).join(', ')}`)
    } else {
      // a row that slides sideways should let the next thing peek in, or nobody knows it slides
      const kids = [...e.children].length > 1 ? [...e.children] : [...(e.firstElementChild?.children ?? [])], hidden = kids.filter((k) => visible(k) && box(k).left >= edge - 8), peeks = kids.some((k) => visible(k) && box(k).left < edge - 8 && box(k).right > edge + 8)
      if (hidden.length && !peeks && matchMedia('(pointer: coarse)').matches) add('slides-unseen', 'untidy', e, `nothing shows that it slides; out of sight: ${hidden.map(name).slice(0, 3).join(', ')}`)
    }
  }

  // A button cut or lost at an edge that can't be scrolled to
  for (const e of scope.querySelectorAll('button,a[href],[role=button],[role=tab]')) {
    if (!visible(e) || slides(e) || (e.tagName === 'A' && !painted(e))) continue
    const r = box(e), q = clipped(e.parentElement, r), left = Math.max(q.left, 0), right = Math.min(q.right, innerWidth), lost = r.width - Math.max(0, right - left)
    if (lost <= 3 || (document.documentElement.scrollWidth > innerWidth + 1 && r.right > innerWidth && q.width >= r.width - 3)) continue
    if (right - left <= 0) { const home = box(e.parentElement), pushed = r.left >= innerWidth - 1 && home.left >= -1 && home.right <= innerWidth + 1 && home.width > 1 && !/absolute|fixed/.test(css(e).position); if (!pushed && (home.right <= 0 || home.left >= innerWidth || home.width < 1 || ![...e.parentElement.children].some((k) => k !== e && visible(k) && box(k).left >= 0 && box(k).right <= innerWidth))) continue } // a drawer that waits off the screen
    if (box(e).bottom < 0 && scrollY === 0) continue
    add('button-cut', 'broken', e, `${round(lost)}px of ${round(r.width)}px can't be seen`)
  }

  // A pop-up or menu with parts no scrolling can reach
  const reachable = (e) => { for (const x of up(e)) if (/auto|scroll/.test(css(x).overflowY) && x.scrollHeight > x.clientHeight + 1) return true; return false }
  for (const e of document.querySelectorAll(POPUP)) {
    if (!visible(e) || off.has('popup-past-screen')) continue
    const r = box(e); if (r.height > innerHeight * 2 || (css(e).position === 'absolute' && !floating(e) && document.scrollingElement.scrollHeight > innerHeight + 1 && r.bottom + scrollY <= document.scrollingElement.scrollHeight + 1)) continue
    const lost = [...e.querySelectorAll(`${CONTROL},h1,h2`)].filter((k) => visible(k) && (box(k).bottom > innerHeight + 2 || box(k).top < -2) && !reachable(k))
    if (lost.length) add('popup-past-screen', 'broken', e, `out of reach: ${[...new Set(lost.map(name))].slice(0, 3).join(', ')}`)
    else if (r.right > innerWidth + 1 || r.left < -1) add('popup-past-screen', 'broken', e, `${round(Math.max(r.right - innerWidth, -r.left))}px past the side`)
  }

  // A bar stuck to the screen that lies over a button, or over the menu
  const bars = [...document.querySelectorAll('*')].filter((e) => css(e).position === 'fixed' && visible(e) && !popup(e) && !e.querySelector('[role=dialog],[role=alertdialog],dialog[open]') && box(e).height < innerHeight * 0.6 && box(e).height > 20 && box(e).top > innerHeight / 2 && css(e).pointerEvents !== 'none')
  if (bars.length && !document.querySelector('[aria-modal=true],dialog[open]')) {
    const pane = [...document.querySelectorAll('main,[class*=overflow],body *')].filter((e) => /auto|scroll/.test(css(e).overflowY) && e.scrollHeight > e.clientHeight + 40 && e.clientHeight > innerHeight * 0.6 && e.clientWidth > innerWidth * 0.5)[0], page = document.scrollingElement
    const before = [[page, page.scrollTop], ...(pane ? [[pane, pane.scrollTop]] : [])]
    for (const [x] of before) x.scrollTo({ top: x.scrollHeight, behavior: 'instant' })
    const under = (k) => { const q = now(k), x = q.left + q.width / 2, y = q.top + q.height / 2; if (q.width < 2 || y < 0 || y > innerHeight || x < 0 || x > innerWidth) return null; const h = document.elementFromPoint(x, y); return h && bars.find((f) => f.contains(h) && !f.contains(k)) }
    for (const k of document.querySelectorAll('main button,main a[href],main input,main select,footer a[href]')) { const bar = visible(k) && !(floating(k) && css(floating(k)).position === 'fixed') && under(k); if (bar) { add('bar-over-button', 'broken', k, `under the bar "${name(bar).slice(0, 28)}", with nothing left to scroll`, now(k)); break } }
    for (const k of document.querySelectorAll('nav a,nav button,aside a,aside button')) { const bar = visible(k) && !k.closest('main') && floating(k) && under(k); if (bar) add('bar-over-menu', 'broken', k, `under the bar "${name(bar).slice(0, 28)}"`, now(k)) }
    for (const [x, top] of before) x.scrollTo({ top, behavior: 'instant' })
  }

  // The whole page slides sideways
  if (scope === document.body) {
    const d = document.documentElement, side = Math.max(d.scrollWidth - d.clientWidth, main.tagName === 'MAIN' && /auto|scroll/.test(css(main).overflowX) ? main.scrollWidth - main.clientWidth : 0)
    const locked = [d, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowX))
    if (side > 1 && !locked) { const wide = all.filter((e) => box(e).right > innerWidth + 1 && !slides(e)).sort((a, b) => box(b).right - box(a).right || (a.contains(b) ? 1 : -1))[0] ?? main; add('page-slides', 'broken', wide, `the page is ${side}px wider than the screen`) }
  }
  return found
}

// Long but believable data in the first row of every list, so a page is tested with the longest name and not the shortest.
// Words that are the same in every row ("Edit", "Available") are labels and stay as they are.
window.__layoutCheckLongNames = () => {
  const LONG = { person: 'Maximiliana Vandenberghe-Whittington', word: 'Vandenberghe-Whittington', email: 'maximiliana.vandenberghe-whittington@longcompanyname.example', money: '128,450.00', count: '12,480' }
  const words = (e) => { const out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.trim() && !w.currentNode.parentElement.closest('button,[role=button],label,th,time,option,svg,script,style')) out.push(w.currentNode); return out }
  let changed = 0
  for (const list of document.querySelectorAll('tbody,ul,ol,[role=list],[role=rowgroup],main div')) {
    if (list.closest('nav,header,footer,[role=tablist],[role=menu]')) continue
    const rows = [...list.children].filter((e) => e.checkVisibility?.() !== false && e.getBoundingClientRect().height > 0)
    if (rows.length < 3 || !rows.every((r) => r.tagName === rows[0].tagName) || (list.tagName === 'DIV' && new Set(rows.map((r) => r.className)).size > 2) || rows[0].dataset.longNames) continue
    const data = rows.slice(0, 8).map(words), first = data[0]
    // plain divs count as a list only when they look like data: the same shape, with a number, date or email in them
    if (list.tagName === 'DIV' && !(first.length > 1 && first.some((t) => /[\d@]/.test(t.data)) && data.every((d) => d.length && Math.abs(d.length - first.length) <= 2))) continue
    first.forEach((t, i) => {
      const own = t.data.trim(), others = data.slice(1).map((d) => d[i]?.data.trim())
      if (others.every((o) => o === undefined || o === own)) return
      // a column of names has a different one in most rows; a column of statuses ("Not needed", "Late") repeats itself
      const names = new Set([own, ...others]).size > (others.length + 1) * 0.6
      const next = /@/.test(own) ? LONG.email : /^\D?\d[\d,]*\.\d\d$/.test(own) ? own.replace(/\d[\d,.]*/, LONG.money) : /^\d{1,4}$/.test(own) ? LONG.count : names && /^\p{Lu}[\p{L}'.-]+( \p{Lu}[\p{L}'.-]+){1,2}$/u.test(own) && own.length < 28 ? LONG.person : names && /^\p{Lu}[\p{L}'-]+$/u.test(own) ? LONG.word : null
      if (next && next.length > own.length) { t.data = t.data.replace(own, next); changed++ }
    })
    rows[0].dataset.longNames = '1'
  }
  return changed
}
