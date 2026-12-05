// Pulls achievement and trophy stats into data/achievements.json for the Trophies page.
// Runs nightly from .github/workflows/achievements.yml. Each platform is optional: one without
// its secret, or one that fails, keeps whatever it had last time.
//
//   STEAM_API_KEY   https://steamcommunity.com/dev/apikey   (profile must have game details public)
//   STEAM_ID        your Steam vanity name or 64-bit id      (default: cruxics)
//   PSN_NPSSO       64-char token from https://ca.account.sony.com/api/v1/ssocookie while signed in
//                   (lasts about two months; refresh it when the sync log says it expired)
//   XBL_API_KEY     key from https://xbl.io (OpenXBL), signed in with your Xbox account
//
// Run locally:  STEAM_API_KEY=... node scripts/fetch-achievements.mjs

import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../data/achievements.json', import.meta.url);
const env = process.env;
const SHOWCASE_MAX = 12, RECENT_MAX = 12, STEAM_GAMES_MAX = 60;

const data = JSON.parse(await readFile(FILE, 'utf8'));
const prev = Object.fromEntries((data.profiles || []).map((p) => [p.platform, p]));
const games = []; // { title, platform, earned, total, platinum, art, lastPlayed, rarest }
const recent = [];
let synced = 0;

async function json(url, opts = {}) {
    const r = await fetch(url, opts);
    if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`);
    return r.json();
}

/* ---------------- Steam ---------------- */
async function steam() {
    const key = env.STEAM_API_KEY;
    if (!key) return null;
    const api = 'https://api.steampowered.com';
    let id = env.STEAM_ID || 'cruxics';
    if (!/^\d{17}$/.test(id)) {
        const r = await json(`${api}/ISteamUser/ResolveVanityURL/v1/?key=${key}&vanityurl=${encodeURIComponent(id)}`);
        if (r.response.success !== 1) throw new Error(`Steam: could not resolve "${id}"`);
        id = r.response.steamid;
    }
    const [summary, level, owned] = await Promise.all([
        json(`${api}/ISteamUser/GetPlayerSummaries/v2/?key=${key}&steamids=${id}`),
        json(`${api}/IPlayerService/GetSteamLevel/v1/?key=${key}&steamid=${id}`),
        json(`${api}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${id}&include_appinfo=1&include_played_free_games=1`)
    ]);
    const player = summary.response.players[0] || {};
    const list = (owned.response.games || []).filter((g) => g.playtime_forever > 60)
        .sort((a, b) => (b.rtime_last_played || 0) - (a.rtime_last_played || 0)).slice(0, STEAM_GAMES_MAX);
    let achievements = 0, perfect = 0;
    for (const g of list) {
        try {
            const r = await json(`${api}/ISteamUserStats/GetPlayerAchievements/v1/?key=${key}&steamid=${id}&appid=${g.appid}&l=english`);
            const all = r.playerstats?.achievements || [];
            if (!all.length) continue;
            const got = all.filter((a) => a.achieved);
            achievements += got.length;
            if (got.length === all.length) perfect++;
            games.push({ title: g.name, platform: 'steam', earned: got.length, total: all.length, platinum: false,
                art: `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/capsule_184x69.jpg`, lastPlayed: (g.rtime_last_played || 0) * 1000 });
            got.forEach((a) => recent.push({ name: a.name || a.apiname, description: a.description || '', game: g.name, platform: 'steam', unlocked: new Date(a.unlocktime * 1000).toISOString() }));
        } catch { /* games without stats */ }
    }
    return { platform: 'steam', name: player.personaname || env.STEAM_ID || 'cruxics', url: player.profileurl || 'https://steamcommunity.com/id/cruxics',
        level: level.response.player_level ?? null, games: owned.response.game_count ?? null, achievements, perfect };
}

/* ---------------- PlayStation ---------------- */
async function psn() {
    const npsso = env.PSN_NPSSO;
    if (!npsso) return null;
    const psnApi = await import('psn-api');
    const code = await psnApi.exchangeNpssoForAccessCode(npsso);
    const auth = await psnApi.exchangeAccessCodeForAuthTokens(code);
    const summary = await psnApi.getUserTrophyProfileSummary(auth, 'me');
    const titles = await psnApi.getUserTitles(auth, 'me', { limit: 200 });
    for (const t of titles.trophyTitles || []) {
        const e = t.earnedTrophies, d = t.definedTrophies;
        const earned = e.bronze + e.silver + e.gold + e.platinum, total = d.bronze + d.silver + d.gold + d.platinum;
        games.push({ title: t.trophyTitleName, platform: 'psn', earned, total, platinum: e.platinum > 0,
            art: t.trophyTitleIconUrl, lastPlayed: Date.parse(t.lastUpdatedDateTime) || 0 });
    }
    const e = summary.earnedTrophies;
    return { platform: 'psn', name: env.PSN_NAME || 'KazeEternal', url: `https://psnprofiles.com/${env.PSN_NAME || 'KazeEternal'}`,
        level: Number(summary.trophyLevel) || null, platinum: e.platinum, gold: e.gold, silver: e.silver, bronze: e.bronze };
}

/* ---------------- Xbox (OpenXBL) ---------------- */
async function xbox() {
    const key = env.XBL_API_KEY;
    if (!key) return null;
    const h = { headers: { 'X-Authorization': key, Accept: 'application/json', 'Accept-Language': 'en-US' } };
    const acct = await json('https://xbl.io/api/v2/account', h);
    const settings = Object.fromEntries((acct.profileUsers?.[0]?.settings || []).map((s) => [s.id, s.value]));
    const list = await json('https://xbl.io/api/v2/achievements', h);
    let achievements = 0;
    for (const t of list.titles || []) {
        const a = t.achievement || {};
        if (!a.totalAchievements) continue;
        achievements += a.currentAchievements || 0;
        games.push({ title: t.name, platform: 'xbox', earned: a.currentAchievements || 0, total: a.totalAchievements,
            platinum: false, art: t.displayImage, lastPlayed: Date.parse(t.titleHistory?.lastTimePlayed) || 0 });
    }
    const tag = settings.Gamertag || 'KazeEternal';
    return { platform: 'xbox', name: tag, url: `https://www.xbox.com/play/user/${encodeURIComponent(tag)}`,
        gamerscore: Number(settings.Gamerscore) || null, achievements };
}

/* ---------------- run ---------------- */
const profiles = [];
for (const [name, fn] of [['steam', steam], ['psn', psn], ['xbox', xbox]]) {
    try {
        const p = await fn();
        if (p) { profiles.push(p); synced++; console.log(`${name}: ok`); }
        else { profiles.push(prev[name] || { platform: name }); console.log(`${name}: no secret, skipped`); }
    } catch (e) {
        profiles.push(prev[name] || { platform: name });
        console.warn(`${name}: failed, keeping last data. ${e.message}`);
    }
}

if (!synced) {
    console.log('Nothing synced; data/achievements.json left as it was.');
    process.exit(0);
}

const pinned = data.pinned || [];
const syncedPlatforms = new Set(profiles.filter((p) => !prev[p.platform] || p !== prev[p.platform]).map((p) => p.platform));
const kept = (data.showcase || []).filter((g) => !syncedPlatforms.has(g.platform));
const done = (g) => g.platinum || (g.total > 0 && g.earned === g.total);
const pick = [...games.filter((g) => pinned.includes(g.title)), ...games.filter((g) => !pinned.includes(g.title) && done(g)).sort((a, b) => b.lastPlayed - a.lastPlayed)];
const showcase = [...pick, ...kept].slice(0, SHOWCASE_MAX).map(({ lastPlayed, ...g }) => ({ rarest: null, ...g }));

const out = {
    _help: data._help,
    sample: false,
    updated: new Date().toISOString(),
    pinned,
    profiles,
    showcase,
    recent: recent.sort((a, b) => b.unlocked.localeCompare(a.unlocked)).slice(0, RECENT_MAX)
};
if (!recent.length && data.recent) out.recent = data.recent;
await writeFile(FILE, JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${showcase.length} showcase games, ${out.recent.length} recent unlocks.`);
