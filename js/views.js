// Every page of the site. Each view returns HTML for the display area and, optionally, an `after`
// function that wires up anything interactive once the HTML is in place.
import { controllerMorph, startControllerMorph, controllerCredit } from './controllers.js';

export const SECTIONS = [
    { id: 'home', label: 'Home', icon: '🏠', blurb: 'Start here: who I am and what I am building', color: '#2f9e44', tile: 'Welcome' },
    { id: 'about', label: 'History', icon: '🧭', blurb: 'From FIEA to core tech: the road so far', color: '#1798a8', tile: 'About Kyle' },
    { id: 'projects', label: 'Projects', icon: '🧰', blurb: 'Personal, academic and professional work', color: '#3c7fd6', tile: 'Projects', tpl: { tile: '{projects} projects' } },
    { id: 'credits', label: 'Credits', icon: '🎮', blurb: 'Shipped games and counting', color: '#3949ab', tile: 'Shipped games', tpl: { blurb: '{games} shipped games and counting', tile: '{games} games' } },
    { id: 'blog', label: 'Blog', icon: '📝', blurb: 'AI, tools, side projects and the industry', color: '#f08c2e', tile: 'Notes & essays' },
    { id: 'trophies', label: 'Trophies', icon: '🏆', blurb: 'Achievements across Steam, PlayStation and Xbox', color: '#8650e0', tile: 'Steam · PSN · Xbox' }
];

// Totals that grow over time are counted from the data, never typed in by hand:
//   games    = every entry in data/credits.json (official, commercially released games only)
//   personal = personal and academic projects in data/projects.json with status "shipped"
//              (released on my own: the Santa sled game, Plushy Knight, ...)
//   projects = every entry in data/projects.json
// A section's `tpl` holds its text with {games}/{personal}/{projects} placeholders; loadCounts()
// fills them in once the data has loaded.
export const COUNTS = { games: null, personal: null, projects: null };
export const fillCounts = (str) => str.replace(/\{(\w+)\}/g, (m, k) => (COUNTS[k] ?? m));
export async function loadCounts() {
    const [{ credits }, { projects }] = await Promise.all([getJSON('data/credits.json'), getJSON('data/projects.json')]);
    COUNTS.games = credits.length;
    COUNTS.projects = projects.length;
    COUNTS.personal = projects.filter((p) => p.group !== 'professional' && p.status === 'shipped').length;
    for (const s of SECTIONS) for (const [k, v] of Object.entries(s.tpl || {})) s[k] = fillCounts(v);
    return COUNTS;
}

const cache = new Map();
export async function getJSON(url) {
    if (!cache.has(url)) {
        cache.set(url, fetch(url, { cache: 'no-cache' }).then((r) => {
            if (!r.ok) throw new Error(`${url}: ${r.status}`);
            return r.json();
        }).catch((e) => { cache.delete(url); throw e; }));
    }
    return cache.get(url);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STATUS = {
    active: ['Active', ''], shipped: ['Shipped', 'blue'], early: ['Early', 'gold'],
    prototype: ['Prototype', 'gray'], archived: ['Archived', 'gray']
};
const status = (key) => {
    const [label, tone] = STATUS[key] || [key, 'gray'];
    return `<span class="status ${tone ? 'status--' + tone : ''}">${esc(label)}</span>`;
};
const secHead = (icon, title, sub, tone = '') => `
    <div class="sec-head ${tone ? 'sec-head--' + tone : ''}">
        <span class="sec-head__icon ${tone ? 'sec-head__icon--' + tone : ''}" aria-hidden="true">${icon}</span>
        <div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
    </div>`;
const sideLink = (href, icon, title, sub, active, count) => `
    <a class="side-link ${active ? 'is-active' : ''}" href="${href}" ${active ? 'aria-current="page"' : ''}>
        <span class="side-link__icon" aria-hidden="true">${icon}</span>
        <span class="side-link__text"><strong>${title}</strong>${sub ? `<small>${sub}</small>` : ''}</span>
        ${count != null ? `<span class="side-link__count">${count}</span>` : ''}
    </a>`;

function greeting() {
    const h = new Date().getHours();
    if (h < 5) return 'Up late? Me too.';
    if (h < 12) return 'Good morning.';
    if (h < 17) return 'Good afternoon.';
    if (h < 22) return 'Good evening.';
    return 'Up late? Me too.';
}
function daysUntilChristmas() {
    const now = new Date();
    let xmas = new Date(now.getFullYear(), 11, 25);
    if (now > new Date(now.getFullYear(), 11, 26)) xmas = new Date(now.getFullYear() + 1, 11, 25);
    return Math.ceil((xmas - now) / 864e5);
}

function projectCard(p, { feature = false } = {}) {
    const href = p.detail ? `#/projects/${p.id}` : (p.links?.[0]?.url || null);
    const tag = href ? 'a' : 'article';
    const external = href && /^https?:/.test(href);
    const attrs = href ? `href="${esc(href)}" ${external ? 'target="_blank" rel="noopener"' : ''}` : '';
    return `
    <${tag} class="card ${feature ? 'card--feature' : ''}" data-accent="${esc(p.accent)}" ${attrs}>
        ${feature && p.image ? `<div class="card__media"><img src="${esc(p.image)}" alt="" loading="lazy"></div>` : ''}
        <div class="card__top">
            <span class="card__logo" aria-hidden="true">${p.icon || '◆'}</span>
            <div>
                <h3>${esc(p.title)}</h3>
                <div class="card__meta">${esc(p.year)} · ${esc({ personal: 'Personal', academic: 'FIEA', professional: 'Professional' }[p.group] || p.group)}</div>
            </div>
        </div>
        <p>${esc(p.summary)}</p>
        ${feature && p.highlights ? `<ul class="prose" style="margin:0;font-size:.98rem">${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
        <div class="card__foot">
            ${status(p.status)}
            <span class="tags">${(p.tags || []).slice(0, feature ? 6 : 3).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</span>
        </div>
        ${href ? `<span class="card__meta" style="font-weight:700;color:var(--green-deep)">${p.detail ? 'Read the case study →' : esc(p.links[0].label) + ' →'}</span>` : ''}
    </${tag}>`;
}

/* ------------------------------------------------------------------ home */
async function home() {
    const [{ projects }, posts] = await Promise.all([getJSON('data/projects.json'), loadPosts().catch(() => []), loadCounts()]);
    const featured = projects.filter((p) => p.featured);
    const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const dx = daysUntilChristmas();
    const latest = posts[0];
    return { html: `
    <div class="view reveal" id="view-home">
        <section class="banner">
            <span class="banner__badge" aria-hidden="true">🌙</span>
            <div>
                <h1>${greeting()} I'm Kyle.</h1>
                <p>Game developer and generalist tools engineer. I've spent most of my career in core tech: engines, pipelines, effects and the tools that let big teams ship. Off the clock I rebuild dead online services and run a small home cloud.</p>
                <div class="chips">
                    <span class="chip">📅 ${esc(date)}</span>
                    <span class="chip">🎮 ${COUNTS.games} shipped games</span>
                    <span class="chip">🕹️ ${COUNTS.personal} personal releases</span>
                    <span class="chip">🛠️ Building RestlessMoon</span>
                    ${dx <= 40 ? `<span class="chip">🎄 ${dx} days until Christmas</span>` : ''}
                </div>
            </div>
        </section>

        ${secHead('🎬', 'Latest', 'What I\'m working on and writing about')}
        <div class="strip">
            <div class="strip__head">Now building
                <span class="strip__ctrl">
                    <button class="strip__btn" type="button" data-strip="-1" aria-label="Previous">‹</button>
                    <button class="strip__btn" type="button" data-strip="1" aria-label="Next">›</button>
                </span>
            </div>
            <div class="strip__track" id="home-strip">
                ${projects.filter((p) => p.group !== 'academic').slice(0, 8).map((p) => `
                <a class="strip__item" href="${p.detail ? '#/projects/' + p.id : '#/projects'}">
                    <div class="strip__art" style="background:linear-gradient(160deg, ${accentHex(p.accent)}, #0d1020)">
                        <span aria-hidden="true">${p.icon}</span>
                    </div>
                    <div class="strip__name">${esc(p.title)}</div>
                    <div class="strip__sub">${esc(STATUS[p.status]?.[0] || p.status)} · ${esc(p.year)}</div>
                </a>`).join('')}
            </div>
        </div>
        <div class="marquee">
            <strong>Fresh off the press</strong>
            <span>${latest ? `<a href="#/blog/${esc(latest.slug)}" style="color:inherit">${esc(latest.title)}</a>` : 'First posts coming soon'}</span>
            <a class="pill-btn pill-btn--small" href="#/blog">Read the blog</a>
        </div>

        ${secHead('🧩', 'Featured work', 'Things I\'m proud of right now', 'green')}
        <div class="grid grid--wide">${featured.map((p) => projectCard(p)).join('')}</div>

        ${secHead('📈', 'At a glance', 'The short version', 'purple')}
        <div class="card" data-accent="green">
            <div class="stats">
                <div class="stat"><small>Shipped titles</small><strong>18</strong><span>21 credits on MobyGames</span></div>
                <div class="stat"><small>In the industry</small><strong>${new Date().getFullYear() - 2013}+ yrs</strong><span>Since EA Tiburon, 2013</span></div>
                <div class="stat"><small>Focus</small><strong>Core tech</strong><span>Tools, pipeline, effects</span></div>
                <div class="stat"><small>Languages</small><strong>C++ · C#</strong><span>Plus Python, JS, shaders</span></div>
            </div>
        </div>

        ${secHead('✉️', 'Say hello', 'The best ways to reach me', 'blue')}
        <div class="grid">
            <a class="card" data-accent="navy" href="https://github.com/KazeEternal" target="_blank" rel="noopener me">
                <div class="card__top"><span class="card__logo" style="background:#24292f">🐙</span><div><h3>GitHub</h3><div class="card__meta">KazeEternal</div></div></div>
                <p>Code, releases and issues for my public projects.</p>
            </a>
            <a class="card" data-accent="blue" href="https://www.mobygames.com/person/724180/kyle-a-peplow/" target="_blank" rel="noopener">
                <div class="card__top"><span class="card__logo">🗂️</span><div><h3>MobyGames</h3><div class="card__meta">Full credit list</div></div></div>
                <p>Every game I've been credited on, in one place.</p>
            </a>
            <a class="card" data-accent="orange" href="#/home" data-mail aria-label="Email me">
                <div class="card__top"><span class="card__logo">📮</span><div><h3>Email</h3><div class="card__meta"><canvas class="mail-img" aria-hidden="true"></canvas></div></div></div>
                <p>Work, collaborations, or just to talk shop.</p>
            </a>
        </div>
    </div>`, after: (root) => { wireStrip(root); wireMail(root); } };
}

// The email address never appears as text in the page or the source: it's stored scrambled, drawn
// into a canvas as a picture for people to read, and only turned into a mailto: link at the moment
// someone clicks. Scrapers reading the HTML or the DOM find nothing to harvest.
const MAIL = [70,68,72,5,71,66,74,70,76,107,92,68,71,91,78,91,5,74,5,78,71,82,64];
const unscramble = () => MAIL.map((n) => String.fromCharCode(n ^ 0x2b)).reverse().join('');
function wireMail(root) {
    const card = root.querySelector('[data-mail]');
    if (!card) return;
    const cv = card.querySelector('.mail-img');
    const draw = () => {
        const meta = getComputedStyle(cv.parentElement);
        const ratio = window.devicePixelRatio || 1;
        const g = cv.getContext('2d');
        g.font = `${meta.fontWeight} ${meta.fontSize} ${meta.fontFamily}`;
        const text = unscramble();
        const w = Math.ceil(g.measureText(text).width) + 2, h = Math.ceil(parseFloat(meta.fontSize) * 1.4);
        cv.width = w * ratio; cv.height = h * ratio;
        cv.style.width = w + 'px'; cv.style.height = h + 'px';
        g.scale(ratio, ratio);
        g.font = `${meta.fontWeight} ${meta.fontSize} ${meta.fontFamily}`;
        g.fillStyle = meta.color;
        g.textBaseline = 'middle';
        g.fillText(text, 1, h / 2);
    };
    (document.fonts?.ready || Promise.resolve()).then(draw);
    card.addEventListener('click', (e) => {
        e.preventDefault();
        location.href = ['mai', 'lto:'].join('') + unscramble();
    });
}

function wireStrip(root) {
    const track = root.querySelector('#home-strip');
    root.querySelectorAll('[data-strip]').forEach((b) => b.addEventListener('click', () => {
        track.scrollBy({ left: Number(b.dataset.strip) * track.clientWidth * 0.8, behavior: 'smooth' });
    }));
}

function accentHex(a) {
    return { green: '#2f9e44', blue: '#3b6fd8', navy: '#273a8f', orange: '#f08c2e', purple: '#7048e8', red: '#c9364a', gold: '#e0a810', teal: '#0ca678', pink: '#c2255c' }[a] || '#2f9e44';
}

/* ------------------------------------------------------------------ about */
const TIMELINE = [
    { when: 'Today', accent: '#2f9e44', title: 'Tools, core tech, and bringing games back online', text: 'Generalist tools engineering by day. By night: RestlessMoon (a replacement server for Fuse on PS3), Pond (my home platform) and a pile of automation and preservation utilities.' },
    { when: '2020 – today', accent: '#222b78', title: 'Raven Software (Activision): Call of Duty', text: 'Senior Software Engineer, and Expert Engineer since early 2024. I joined Raven in 2020, first supporting Modern Warfare (2019) after launch while getting Black Ops Cold War ready. Since then: core tech and tools across Black Ops Cold War, Vanguard, Modern Warfare II and III, Black Ops 6 and 7, Modern Warfare 4 and Warzone Mobile, plus Warzone\'s seasonal updates every year since launch. On Vanguard I owned effects tools for the gameplay runtime in support of Raven. Also credited on XDefiant.' },
    { when: '2014 – 2017', accent: '#c9364a', title: 'Iron Galaxy, Orlando', text: 'Divekick: Addition Edition (UI, graphics, tools, network, the PhyreEngine migration and Xbox One port), Killer Instinct (UI engineering, UI scripting and tools, including the store front) and tools and pipeline work on South Park: The Fractured But Whole.' },
    { when: '2013', accent: '#2f9e44', title: 'EA Tiburon', text: 'Graphics and tools engineering on Madden NFL 25, Madden NFL 15 and NCAA Football 14: my first job in the industry.' },
    { when: '2011 – 2012', accent: '#c2255c', title: 'Florida Interactive Entertainment Academy (UCF)', text: 'Camera, gameplay, cinematics and tools engineer on Plushy Knight. Also a Kinect co-op game (Run Run Run), a ray tracer, and the first version of Elemental Shards.' }
];
const SKILLS = [
    ['Languages', ['C++', 'C#', 'Python', 'JavaScript', 'HLSL / GLSL', 'Lua', 'PowerShell']],
    ['Engine & graphics', ['DirectX 9/11', 'Vulkan', 'XNA / MonoGame', 'PhyreEngine', 'Havok Vision', 'three.js']],
    ['Tools & pipeline', ['Editor tooling', 'Asset pipelines', 'Effects tools', 'Build automation', 'Avalonia / WPF']],
    ['Systems', ['Networking & protocols', 'Reverse engineering', 'Self-hosting', 'Linux', 'Docker', 'CI / GitHub Actions']]
];
async function about(sub = 'story') {
    const tabs = [
        ['story', '👋', 'My story', 'The short version'],
        ['timeline', '🗺️', 'Timeline', 'Studios and schools'],
        ['skills', '🧠', 'Skills', 'What I reach for'],
        ['play', '🎲', 'Off the clock', 'Games and hobbies']
    ];
    const body = {
        story: `
            <section class="banner banner--teal">
                <span class="banner__badge" aria-hidden="true">🧭</span>
                <div><h1>The road so far</h1><p>Game developer since 2013. Tools engineer at heart.</p></div>
            </section>
            <div class="prose">
                <p class="lead">I'm Kyle Peplow, a software engineer who has spent his career making games and, more often, making the things that make games.</p>
                <p>I started at the Florida Interactive Entertainment Academy, where I built cameras, cinematics and tools for <a href="#/projects/plushy-knight">Plushy Knight</a> and wrote my first engine on the side. From there I went to EA Tiburon on Madden and NCAA Football, then to Iron Galaxy in Orlando for Divekick, Killer Instinct and South Park. Since 2020 I've been at Raven Software, working on Call of Duty.</p>
                <p>Across all of it I've been a generalist in core tech: graphics, UI, networking, porting, effects, and above all tools. I like being the person who notices that a team does the same painful thing every day, and then makes it go away.</p>
                <p>Outside work I'm a tinkerer. I run a home platform called Pond, I write automation for everything, and lately I've been bringing a shut-down online game back to life with <a href="#/projects/restlessmoon">RestlessMoon</a>. I also play a lot of games, and I have the trophies to prove it.</p>
            </div>`,
        timeline: `
            ${secHead('🗺️', 'Timeline', 'Studios, schools and the games along the way', 'blue')}
            <div class="timeline">${TIMELINE.map((t) => `
                <article class="card tl-item" style="--accent:${t.accent}">
                    <span class="tl-when">${t.when}</span>
                    <h3>${t.title}</h3>
                    <p>${t.text}</p>
                </article>`).join('')}
            </div>`,
        skills: `
            ${secHead('🧠', 'Skills', 'The toolbox, roughly in order of how often I use it', 'purple')}
            <div class="grid grid--wide">${SKILLS.map(([k, v], i) => `
                <article class="card" data-accent="${['green', 'blue', 'orange', 'purple'][i]}">
                    <h3>${k}</h3>
                    <div class="tags">${v.map((s) => `<span class="tag">${s}</span>`).join('')}</div>
                </article>`).join('')}
            </div>`,
        play: `
            ${secHead('🎲', 'Off the clock', 'What I play, and what I tinker with', 'gold')}
            <div class="grid">
                <article class="card" data-accent="purple"><h3>Story-driven games</h3><p>The Last of Us, Uncharted, Final Fantasy, Mass Effect, Alien: Isolation.</p></article>
                <article class="card" data-accent="blue"><h3>Co-op</h3><p>Raids and endgame in Destiny, and anything I can play with friends. Fuse co-op is why RestlessMoon exists.</p></article>
                <article class="card" data-accent="red"><h3>Competitive party games</h3><p>Mario Kart, Mortal Kombat, and Killer Instinct, naturally.</p></article>
                <article class="card" data-accent="green"><h3>Home lab</h3><p>Servers, networking, backups and dashboards. Pond keeps the family's media, photos and wishlists running.</p></article>
                <article class="card" data-accent="orange"><h3>Preservation</h3><p>Emulation, save tooling, and keeping old games playable after their servers go dark.</p></article>
            </div>
            <p style="margin-top:1.5rem"><a class="pill-btn pill-btn--primary" href="#/trophies">🏆 See my trophies</a></p>`
    };
    if (!body[sub]) sub = 'story';
    return { html: `
    <div class="view view--split">
        <aside class="side">
            <div class="side__profile"><span class="side__profile-icon" aria-hidden="true">🧭</span><div><h2>About me</h2><small>Kyle A. Peplow · KazeEternal</small></div></div>
            ${tabs.map(([id, ic, t, s]) => sideLink(`#/about/${id}`, ic, t, s, id === sub)).join('')}
        </aside>
        <div class="main reveal">${body[sub]}</div>
    </div>` };
}

/* ------------------------------------------------------------------ projects */
async function projects(sub = 'featured') {
    const { projects } = await getJSON('data/projects.json');
    const detail = projects.find((p) => p.id === sub);
    if (detail?.detail) return projectDetail(detail, projects);

    const groups = [
        ['featured', '⭐', 'Featured', 'Start here', (p) => p.featured],
        ['personal', '🧪', 'Personal', 'Side projects and tools', (p) => p.group === 'personal'],
        ['professional', '🏢', 'Professional', 'Studio work', (p) => p.group === 'professional'],
        ['academic', '🎓', 'FIEA', 'Student projects', (p) => p.group === 'academic'],
        ['all', '📚', 'Everything', 'The whole shelf', () => true]
    ];
    const g = groups.find((x) => x[0] === sub) || groups[0];
    const list = projects.filter(g[4]);
    return { html: `
    <div class="view view--split">
        <aside class="side">
            <div class="side__profile"><span class="side__profile-icon" aria-hidden="true">🧰</span><div><h2>Projects</h2><small>${projects.length} things I've built</small></div></div>
            ${groups.map(([id, ic, t, s, f]) => sideLink(`#/projects/${id}`, ic, t, s, id === g[0], projects.filter(f).length)).join('')}
        </aside>
        <div class="main reveal">
            <section class="banner banner--blue">
                <span class="banner__badge" aria-hidden="true">${g[1]}</span>
                <div><h1>${g[2]} projects</h1><p>${g[0] === 'professional' ? 'Games I helped ship at EA Tiburon, Iron Galaxy and on Call of Duty. Full list on the Credits page.' : 'Things I build to learn, to fix something that annoys me, or to keep a game alive.'}</p>
                <div class="chips"><span class="chip chip--dark">${list.length} projects</span><span class="chip chip--dark">${list.filter((p) => p.status === 'active').length} active</span></div></div>
            </section>
            <div class="grid grid--wide">
                ${list.map((p) => projectCard(p, { feature: g[0] === 'featured' && p === list[0] })).join('')}
            </div>
        </div>
    </div>` };
}

async function projectDetail(p, all) {
    let body = '';
    try {
        const r = await fetch(`content/projects/${p.detail}.html`, { cache: 'no-cache' });
        if (r.ok) body = await r.text();
    } catch { /* fall through */ }
    return { html: `
    <div class="view reveal">
        <p><a class="pill-btn pill-btn--small" href="#/projects">← All projects</a></p>
        <section class="banner ${p.accent === 'navy' ? 'banner--navy' : p.accent === 'pink' ? 'banner--purple' : 'banner--blue'}">
            <span class="banner__badge" aria-hidden="true">${p.icon}</span>
            <div>
                <h1>${esc(p.title)}</h1>
                <p>${esc(p.summary)}</p>
                <div class="chips">${status(p.status)}<span class="chip chip--dark">${esc(p.year)}</span>${(p.links || []).map((l) => `<a class="chip" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>
            </div>
        </section>
        <div class="prose">${body || '<p>Case study coming soon.</p>'}</div>
    </div>` };
}

/* ------------------------------------------------------------------ credits */
async function credits(sub = 'year') {
    const data = await getJSON('data/credits.json');
    const list = [...data.credits].sort((a, b) => (b.year - a.year) || a.title.localeCompare(b.title));
    const byCat = new Map();
    list.forEach((c) => { const k = c.category || 'Other'; byCat.set(k, [...(byCat.get(k) || []), c]); });
    const rows = (items) => items.map((c, i) => {
        const bg = c.art || c.cover;
        const reveal = c.logo ? `<img class="game-cell__logo ${c.logoInvert ? 'is-invert' : ''} ${c.logoBright ? 'is-bright' : ''}" src="${esc(c.logo)}" alt="" loading="lazy" ${c.logoScale ? `style="scale:${Number(c.logoScale)}"` : ''}>`
            : c.thumb ? `<img class="game-cell__thumb" src="${esc(c.thumb)}" alt="" loading="lazy">`
            : c.cover ? `<img class="game-cell__cover" src="${esc(c.cover)}" alt="" loading="lazy">` : '';
        return `
        <tr class="credit-row" style="--i:${i}" tabindex="0">
            <td class="game-cell ${bg ? 'has-art' : 'no-art'} ${c.cover && !c.art ? 'is-cover' : ''}" style="${bg ? `--art:url('${esc(bg)}');` : ''}">
                <span class="game-cell__bg" aria-hidden="true"></span>${bg ? '' : `<span class="game-cell__mark" aria-hidden="true">${esc(c.title.replace(/^Call of Duty: /, ''))}</span>`}
                ${reveal ? `<span class="game-cell__reveal" aria-hidden="true">${reveal}</span>` : ''}
                <strong>${esc(c.title)}</strong>${c.description ? `<small>${esc(String(c.description).replace(/<br\s*\/?>/gi, ' '))}</small>` : ''}
            </td>
            <td><span class="status ${c.live ? '' : 'status--blue'}">${esc(c.yearLabel || c.year)}</span></td>
            <td>${esc(c.role)}</td>
            <td><span class="tag">${esc(c.category)}</span></td>
            <td class="mono">${esc(c.platform)}</td>
        </tr>`;
    }).join('');
    const head = '<thead><tr><th>Game</th><th>Year</th><th>Role</th><th>Area</th><th>Platforms</th></tr></thead>';
    return { html: `
    <div class="view reveal view--credits">
        <i class="credits-sentinel" aria-hidden="true"></i>
        <div class="credits-head">
        <section class="banner banner--navy">
            ${controllerMorph()}
            <div style="flex:1">
                <h1>Credits</h1>
                <div class="kicker">Shipped games · ${list[list.length - 1].year} to ${list[0].year}</div>
            </div>
            <div class="chips" style="margin:0"><span class="chip chip--dark">${list.length} credits</span><a class="chip chip--dark" href="https://www.mobygames.com/person/724180/kyle-a-peplow/" target="_blank" rel="noopener">MobyGames ↗</a></div>
        </section>
        <div class="tabs">
            <a class="pill-btn ${sub !== 'area' ? 'is-active' : ''}" href="#/credits/year">By year</a>
            <a class="pill-btn ${sub === 'area' ? 'is-active' : ''}" href="#/credits/area">By area</a>
            <span class="credits-pos" aria-hidden="true"></span>
        </div>
        </div>
        ${sub === 'area'
            ? [...byCat].map(([k, v]) => `${secHead('🗂️', esc(k), `${v.length} title${v.length > 1 ? 's' : ''}`, 'blue')}<div class="table-wrap"><table>${head}<tbody>${rows(v)}</tbody></table></div>`).join('')
            : `<div class="table-wrap"><table>${head}<tbody>${rows(list)}</tbody></table></div>`}
        <p class="photo-credit">${controllerCredit}</p>
    </div>`, after: (root) => { startControllerMorph(root); wireCredits(root); } };
}

// Credits: the banner and tabs stay pinned while the table scrolls under them (the banner slims down
// once you scroll), the first controller press lands on the top row, and the focused row gets a
// spotlight with a "3 / 18" position readout.
function wireCredits(root) {
    const view = root.querySelector('.view--credits');
    if (!view) return;
    const head = view.querySelector('.credits-head');
    const rows = [...view.querySelectorAll('.credit-row')];
    if (rows[0]) { rows[0].dataset.padStart = ''; rows[0].dataset.padUp = '.credits-head .pill-btn.is-active'; }
    const console3d = document.documentElement.dataset.mode === 'console';
    const scroller = console3d ? document.getElementById('display') : null;
    const top = console3d ? 0 : (document.querySelector('.topbar')?.offsetHeight || 0);
    view.style.setProperty('--sticky-top', top + 'px');
    const setH = () => view.style.setProperty('--credits-head-h', (head.offsetHeight + top) + 'px');
    setH();
    const ro = new ResizeObserver(setH);
    ro.observe(head);
    const io = new IntersectionObserver(([e]) => view.classList.toggle('is-scrolled', !e.isIntersecting),
        { root: scroller, rootMargin: `-${top + 1}px 0px 0px 0px` });
    io.observe(view.querySelector('.credits-sentinel'));
    const pos = view.querySelector('.credits-pos');
    view.addEventListener('focusin', (e) => {
        const i = rows.indexOf(e.target.closest?.('.credit-row'));
        pos.textContent = i >= 0 ? `${i + 1} / ${rows.length}` : '';
        pos.classList.toggle('is-on', i >= 0);
    });
    view.addEventListener('focusout', (e) => { if (!e.relatedTarget?.closest?.('.credit-row')) pos.classList.remove('is-on'); });
    const stop = () => { if (!view.isConnected) { ro.disconnect(); io.disconnect(); } else setTimeout(stop, 2000); };
    setTimeout(stop, 2000);
}

/* ------------------------------------------------------------------ blog */
// Posts are Markdown files in _posts/. GitHub Pages (Jekyll) renders them and lists them in blog/posts.json.
export async function loadPosts() {
    const r = await fetch('blog/posts.json', { cache: 'no-cache' });
    const text = await r.text();
    try { return JSON.parse(text).posts || []; } catch { throw new Error('posts.json is not built yet'); }
}
async function blog(sub) {
    let posts = [], offline = false;
    try { posts = await loadPosts(); } catch { offline = true; }
    const topics = [...new Set(posts.flatMap((p) => p.tags || []))];
    const post = sub && !sub.startsWith('tag:') && posts.find((p) => p.slug === sub);
    const tag = sub?.startsWith('tag:') ? decodeURIComponent(sub.slice(4)) : null;
    const list = tag ? posts.filter((p) => (p.tags || []).includes(tag)) : posts;
    const fmt = (d) => new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const side = `
        <aside class="side">
            <div class="side__profile"><span class="side__profile-icon" style="background:linear-gradient(#ffb35c,#e8590c)" aria-hidden="true">📝</span><div><h2>Blog</h2><small>${posts.length} post${posts.length === 1 ? '' : 's'}</small></div></div>
            ${sideLink('#/blog', '🗞️', 'All posts', 'Newest first', !post && !tag, posts.length)}
            <div class="side__label">Topics</div>
            ${topics.map((t) => sideLink(`#/blog/tag:${encodeURIComponent(t)}`, topicIcon(t), esc(t), '', tag === t, posts.filter((p) => p.tags.includes(t)).length)).join('') || '<p style="padding:0 .75rem;color:var(--ink-faint)">Topics appear as posts arrive.</p>'}
            <div class="side__label">Follow</div>
            ${sideLink('feed.xml', '📡', 'RSS / Atom feed', 'For your reader')}
        </aside>`;
    if (post) {
        return { html: `
        <div class="view view--split">${side}
            <article class="main reveal">
                <p><a class="pill-btn pill-btn--small" href="#/blog">← All posts</a></p>
                <section class="banner banner--orange">
                    <span class="banner__badge" aria-hidden="true">${topicIcon(post.tags?.[0])}</span>
                    <div><h1>${esc(post.title)}</h1><div class="chips"><span class="chip">📅 ${fmt(post.date)}</span><span class="chip">⏱️ ${post.minutes || 1} min read</span>${(post.tags || []).map((t) => `<a class="chip" href="#/blog/tag:${encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</div></div>
                </section>
                <div class="prose">${post.content}</div>
                <p style="margin-top:2rem"><a href="${esc(post.url)}">Permanent link to this post</a></p>
            </article>
        </div>` };
    }
    return { html: `
    <div class="view view--split">${side}
        <div class="main reveal">
            <section class="banner banner--orange">
                <span class="banner__badge" aria-hidden="true">📝</span>
                <div><h1>${tag ? esc(tag) : 'Notes from the toolbox'}</h1><p>Thoughts on AI-assisted development, the games industry, tools engineering and whatever I'm building at home.</p></div>
            </section>
            ${offline ? `<div class="callout"><span>⚠️</span><div><b>Posts show up once GitHub Pages builds the site.</b> They live in <code>_posts/</code> as Markdown; GitHub turns them into <code>blog/posts.json</code> on every push. To preview locally, run <code>bundle exec jekyll serve</code>.</div></div>` : ''}
            <div class="grid grid--wide">
                ${list.map((p, i) => `
                <a class="card ${i === 0 && !tag ? 'card--feature' : ''}" data-accent="${['orange', 'blue', 'purple', 'green', 'teal'][i % 5]}" href="#/blog/${esc(p.slug)}">
                    <div class="card__top"><span class="card__logo" aria-hidden="true">${topicIcon(p.tags?.[0])}</span><div><h3>${esc(p.title)}</h3><div class="card__meta">${fmt(p.date)} · ${p.minutes || 1} min read</div></div></div>
                    <p>${esc(p.excerpt)}</p>
                    <div class="card__foot">${(p.tags || []).map((t) => `<span class="tag tag--orange">${esc(t)}</span>`).join('')}</div>
                </a>`).join('')}
            </div>
        </div>
    </div>` };
}
function topicIcon(t = '') {
    t = t.toLowerCase();
    if (t.includes('ai')) return '🤖';
    if (t.includes('industry')) return '🏭';
    if (t.includes('tool')) return '🛠️';
    if (t.includes('preserv') || t.includes('restless')) return '🌙';
    if (t.includes('project')) return '🧪';
    if (t.includes('site') || t.includes('web')) return '🌐';
    return '💬';
}

/* ------------------------------------------------------------------ trophies */
const PLATFORMS = {
    steam: { name: 'Steam', icon: '🎮', accent: 'navy', color: '#1b2838' },
    psn: { name: 'PlayStation', icon: '🎮', accent: 'blue', color: '#0070d1' },
    xbox: { name: 'Xbox', icon: '🎮', accent: 'green', color: '#107c10' }
};
async function trophies() {
    let d;
    try { d = await getJSON('data/achievements.json'); } catch { d = { profiles: [], showcase: [], sample: true }; }
    const n = (v) => (v == null ? '—' : Number(v).toLocaleString());
    const prof = (p) => {
        const meta = PLATFORMS[p.platform] || { name: p.platform, accent: 'gray', color: '#495057' };
        const stats = p.platform === 'psn'
            ? `<div class="stat"><small>Level</small><strong>${n(p.level)}</strong></div>
               <div class="stat"><small>Trophies</small><strong style="font-size:1.1rem;line-height:2">
                 <span class="trophy-tier"><i class="t-plat"></i>${n(p.platinum)}</span>&nbsp;
                 <span class="trophy-tier"><i class="t-gold"></i>${n(p.gold)}</span>&nbsp;
                 <span class="trophy-tier"><i class="t-silver"></i>${n(p.silver)}</span>&nbsp;
                 <span class="trophy-tier"><i class="t-bronze"></i>${n(p.bronze)}</span></strong></div>`
            : p.platform === 'xbox'
                ? `<div class="stat"><small>Gamerscore</small><strong>${n(p.gamerscore)}</strong></div><div class="stat"><small>Achievements</small><strong>${n(p.achievements)}</strong></div>`
                : `<div class="stat"><small>Achievements</small><strong>${n(p.achievements)}</strong></div><div class="stat"><small>Perfect games</small><strong>${n(p.perfect)}</strong></div>`;
        return `
        <a class="card" data-accent="${meta.accent}" href="${esc(p.url)}" target="_blank" rel="noopener">
            <div class="card__top"><span class="card__logo" style="background:${meta.color}">${platformLogo(p.platform)}</span>
                <div><h3>${meta.name}</h3><div class="card__meta">${esc(p.name)}</div></div>
                <span style="margin-left:auto">${p.achievements != null || p.platinum != null || p.gamerscore != null ? '<span class="status">Synced</span>' : '<span class="status status--gray">Not synced</span>'}</span></div>
            <div class="stats">${stats}</div>
        </a>`;
    };
    const game = (g) => {
        const pct = g.total ? Math.round((g.earned / g.total) * 100) : 0;
        const meta = PLATFORMS[g.platform] || {};
        return `
        <article class="card" data-accent="${g.platinum ? 'gold' : meta.accent || 'purple'}">
            <div class="card__top">
                <span class="card__logo" style="background:${meta.color || '#7048e8'}">${g.art ? `<img src="${esc(g.art)}" alt="">` : '🏆'}</span>
                <div><h3>${esc(g.title)}</h3><div class="card__meta">${meta.name || ''}${g.total ? ` · ${g.earned} of ${g.total}` : ''}</div></div>
            </div>
            <div class="bar" style="--accent:${g.platinum ? 'var(--gold)' : 'var(--purple)'}"><i style="width:${pct}%"></i></div>
            <div class="card__foot">${g.platinum ? '<span class="status status--gold">Platinum</span>' : pct === 100 ? '<span class="status status--gold">100%</span>' : `<span class="status status--blue">${pct}%</span>`}
            ${g.rarest ? `<span class="tag tag--purple">Rarest: ${esc(g.rarest.name)} (${g.rarest.pct}%)</span>` : ''}</div>
        </article>`;
    };
    return { html: `
    <div class="view reveal">
        <section class="banner banner--purple">
            <span class="banner__badge" aria-hidden="true">🏆</span>
            <div><h1>Trophy case</h1><p>A career in games means a lot of research. This is the receipts: achievements and trophies from every platform I play on.</p>
            <div class="chips">${d.updated && !d.sample ? `<span class="chip">🔄 Updated ${new Date(d.updated).toLocaleDateString()}</span>` : ''}<span class="chip">KazeEternal · cruxics</span></div></div>
        </section>
        ${d.sample ? `<div class="callout callout--info" style="margin-bottom:1.5rem"><span>🔌</span><div><b>Sync not connected yet.</b> A nightly GitHub Action will fill this page from Steam, PlayStation and Xbox once its API keys are added to the repository's secrets.</div></div>` : ''}
        ${secHead('🪪', 'Profiles', 'Where the points live', 'purple')}
        <div class="grid grid--wide">${d.profiles.map(prof).join('')}</div>
        ${secHead('💎', 'Showcase', 'Platinums, 100%s and the ones I fought for', 'gold')}
        ${d.showcase.length ? `<div class="grid">${d.showcase.map(game).join('')}</div>` : '<p class="lead">Completed games and platinums appear here after the first sync.</p>'}
        ${d.recent?.length ? `${secHead('🕒', 'Recently unlocked', '', 'blue')}<div class="table-wrap"><table><thead><tr><th>Achievement</th><th>Game</th><th>Platform</th><th>When</th></tr></thead><tbody>${d.recent.map((r) => `<tr><td><strong>${esc(r.name)}</strong>${r.description ? `<small>${esc(r.description)}</small>` : ''}</td><td>${esc(r.game)}</td><td>${esc(PLATFORMS[r.platform]?.name || r.platform)}</td><td>${new Date(r.unlocked).toLocaleDateString()}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </div>` };
}
function platformLogo(p) {
    if (p === 'steam') return '<svg viewBox="0 0 32 32" width="38" height="38"><circle cx="16" cy="16" r="14" fill="#fff"/><circle cx="20.5" cy="12" r="4.2" fill="none" stroke="#1b2838" stroke-width="2.2"/><circle cx="11" cy="21" r="3.2" fill="#1b2838"/><path d="M12 20l7-6.5" stroke="#1b2838" stroke-width="2.6"/></svg>';
    if (p === 'psn') return '<svg viewBox="0 0 32 32" width="38" height="38"><g fill="#fff"><path d="M12 5l6 2v18l-4-1.3V9.6c0-.8-1-1-1 0V24l-1-.3z"/><path d="M18 11c4 1 6 2.5 6 5 0 2.6-2.4 3.4-6 2.3v-2.6c2 .6 3 .4 3-.3s-1-1-3-1.6z"/><path d="M4 22c0-1.6 3-2.6 7.6-3.4v2.4c-3 .6-4 1.2-4 1.6s1.6.5 4 0v2.2C7 25.6 4 24 4 22z"/></g></svg>';
    if (p === 'xbox') return '<svg viewBox="0 0 32 32" width="38" height="38"><circle cx="16" cy="16" r="12" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M9 9c4 2 6 5 7 7 1-2 3-5 7-7M8.5 23c2-4 5-6.5 7.5-8 2.5 1.5 5.5 4 7.5 8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
    return '🎮';
}

/* ------------------------------------------------------------------ registry */
export const VIEWS = { home, about, projects, credits, blog, trophies };
