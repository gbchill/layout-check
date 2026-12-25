// A made-up bike rental shop, to try the check on. Every name in it is invented.
//   node bike-desk.mjs [port]            the good version, on http://localhost:4100
//   node bike-desk.mjs [port] faulty     with a few faults put in
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.45 Arial,sans-serif;color:#1c1c1c;background:#fff}a{color:inherit}
nav{display:flex;gap:4px;padding:8px 16px;background:#17231c;color:#fff;flex-wrap:wrap}nav a{padding:10px 12px;text-decoration:none;border-radius:8px}
main{max-width:960px;margin:0 auto;padding:20px 16px 40px}h1{font-size:26px;margin:8px 0 16px}h2{font-size:18px;margin:0 0 8px}p{margin:0 0 8px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:1px solid #17231c;border-radius:10px;background:#fff;font:inherit;text-decoration:none;white-space:nowrap}.btn.main{background:#17231c;color:#fff}
.card{border:1px solid #d5d9d3;border-radius:12px;padding:16px;margin:0 0 12px}.row{display:flex;gap:10px;flex-wrap:wrap}.dot{width:36px;height:36px;border-radius:50%;background:#cfe6d4;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px 8px;border-bottom:1px solid #e3e6e1;overflow-wrap:anywhere}td:last-child{text-align:right}td:nth-child(2){min-width:84px}td.n{min-width:0}td.n,td:last-child{white-space:nowrap;overflow-wrap:normal}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px;margin:0 0 12px}.two label{display:block}.two input{display:block;width:100%;height:44px;font:inherit;padding:0 12px;border:1px solid #888;border-radius:8px;margin-top:4px}
.menu{position:absolute;right:0;top:48px;background:#fff;border:1px solid #888;border-radius:10px;padding:6px;width:200px;z-index:5}.menu button{display:block;width:100%;min-height:44px;border:0;background:none;font:inherit;text-align:left;padding:0 10px}`
const PEOPLE = ['Ann Lee', 'Omar Haddad', 'Priya Nair', 'Tom Becker', 'Lucia Romero', 'Ben Osei', 'Hana Sato', 'Eva Lind'], BIKES = ['Trek Marlin 7', 'Cube Aim', 'Giant Escape 3', 'Canyon Pathlite']

const page = (title, inside) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}</style><body><nav><a href="/">Home</a><a href="/customers">Customers</a><a href="/rentals">Rentals</a><a href="/settings">Settings</a><a href="/logout">Log out</a></nav><main><h1>${title}</h1>${inside}</main><script>fetch('/track',{method:'POST'}).catch(()=>{});document.addEventListener('click',(e)=>{if(e.target.closest('[data-save]'))fetch('/save',{method:'POST'}).catch(()=>{})})</script></body></html>`

export function bikeDesk({ faulty = false } = {}) {
  const asked = [], saved = []
  const pages = {
    '/': () => page('Today', `<div class="two">${[['Out now', 12], ['Due today', 4], ['Late', 2]].map(([a, n]) => `<section class="card"><h2>${a}</h2><p>${n} bikes</p></section>`).join('')}</div><section class="card"><h2>Ann Lee is waiting</h2><div class="row"><span class="dot">AL</span><a class="btn main" href="/rentals">Check a bike out</a><a class="btn" href="/customers/3">Open customer</a></div></section><p><a href="/price-list.pdf">Price list</a></p>`),
    '/customers': () => page('Customers', `<div class="card" style="position:relative"><button class="btn" aria-haspopup="menu" id="more">More</button><div id="menu" hidden role="menu" class="menu" style="${faulty ? 'position:fixed;top:auto;bottom:-80px;' : 'right:auto;left:16px;top:66px;'}"><button role="menuitem" data-save>Merge two customers</button><button role="menuitem">Show old customers</button></div></div><div class="card"><table>${PEOPLE.map((n, i) => `<tr><td><a href="/customers/${i + 1}">${n}</a></td><td class="n">${i % 3}</td><td><button class="btn" data-save>Remind</button></td></tr>`).join('')}</table></div><script>more.onclick=()=>{menu.hidden=!menu.hidden}</script>`),
    '/rentals': () => page('Rentals', `<div class="card"><table>${PEOPLE.map((n, i) => `<tr><td>${faulty ? `<div style="width:130px;overflow:hidden;white-space:nowrap">${n}</div>` : n}</td><td>${BIKES[i % 4]}</td><td><button class="btn" data-save>Return</button></td></tr>`).join('')}</table></div>`),
    '/settings': () => page('Settings', `<form class="card"><h2>Rental rules</h2><div class="two"><label>Days<input name="days"></label><label>Bikes at once<input name="most"></label></div><button type="button" class="btn main" data-save ${faulty ? 'style="padding:0 6px 0 34px"' : ''}>Save</button></form><section class="card"><h2>Card reader</h2><p>Connected</p></section>`),
    '/staff': () => page('Staff only', '<section class="card"><h2>Hours</h2><p>Nine to five</p></section>'),
    '/login': () => page('Sign in', "<section class=\"card\"><p>Made up: opening this page signs you in.</p></section><script>document.cookie='in=1;path=/'</script>"),
  }
  const server = createServer((q, a) => {
    const path = new URL(q.url, 'http://x').pathname; asked.push(`${q.method} ${path}`)
    if (q.method !== 'GET') { saved.push(path); a.writeHead(204).end(); return }
    if (path === '/staff' && !/in=1/.test(q.headers.cookie ?? '')) { a.writeHead(302, { location: '/login' }).end(); return }
    const who = path.match(/^\/customers\/(\d)$/), make = who ? () => page(PEOPLE[who[1] - 1] ?? 'Customer', `<section class="card"><h2>Rented</h2><p>${BIKES[who[1] % 4]}, since 2026-12-0${who[1]}</p><div class="row"><button class="btn main" data-save>Return</button><button class="btn" data-save>Add a day</button></div></section>`) : pages[path]
    a.writeHead(make ? 200 : 404, { 'content-type': 'text/html' }).end(make ? make() : page('Not found', '<p>Nothing here</p>'))
  })
  return { server, asked, saved, listen: (port = 0) => new Promise((r) => server.listen(port, '127.0.0.1', () => r(`http://localhost:${server.address().port}`))) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log('Open', await bikeDesk({ faulty: process.argv[3] === 'faulty' }).listen(Number(process.argv[2] ?? 4100)))
