const { create } = require('youtube-dl-exec');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ytdlPath = process.env.YT_DLP_PATH || '/usr/local/bin/yt-dlp';
const ytdlExec = create(ytdlPath);
console.log(`📺 yt-dlp path: ${ytdlPath}`);

function loadCookies() {
    const files = [];
    for (let i = 1; i <= 10; i++) {
        const data = process.env[`YT_CK_${i}`];
        if (!data) continue;
        const p = path.join(os.tmpdir(), `yt-cookies-${i}.txt`);
        try {
            fs.writeFileSync(p, Buffer.from(data, 'base64').toString('utf8'));
            files.push({ path: p, alive: true, label: String(i) });
        } catch (err) {
            console.error(`🍪 [cookie] failed to write YT_CK_${i}:`, err.message);
        }
    }
    if (!files.length && process.env.YT_CK) {
        const p = path.join(os.tmpdir(), 'yt-cookies.txt');
        fs.writeFileSync(p, Buffer.from(process.env.YT_CK, 'base64').toString('utf8'));
        files.push({ path: p, alive: true, label: 'legacy' });
    }
    console.log(files.length
        ? `🍪 Loaded ${files.length} YouTube cookie file(s)`
        : '⚠️  [cookie] no YT_CK / YT_CK_N set — running without cookies');
    return files;
}

const cookieFiles = loadCookies();

let cookieIndex = 0;
function nextAliveCookie() {
    const alive = cookieFiles.filter(c => c.alive);
    if (!alive.length) return null;
    const c = alive[cookieIndex % alive.length];
    cookieIndex++;
    return c;
}

function getCookieStatus() {
    return cookieFiles.map(c => ({ label: c.label, alive: c.alive }));
}

const COOKIE_ERROR_PATTERNS = [
    /sign in to confirm/i,
    /confirm you.?re not a bot/i,
    /HTTP Error 403/i,
    /HTTP Error 429/i,
    /login required/i,
    /cookies? .* (expired|invalid|rejected)/i,
    /unable to extract/i,
    /Private video/i,
];

function classifyCookieError(err) {
    const text = `${err?.stderr || ''} ${err?.message || ''}`;
    for (const re of COOKIE_ERROR_PATTERNS) {
        if (re.test(text)) return re.source;
    }
    return null;
}

const proxies = process.env.YT_PROXIES
    ? process.env.YT_PROXIES.split(',').map(p => p.trim())
    : process.env.YT_PROXY
        ? [process.env.YT_PROXY]
        : [];

let proxyIndex = 0;
function getProxy() {
    if (!proxies.length) return null;
    const proxy = proxies[proxyIndex % proxies.length];
    proxyIndex++;
    return proxy;
}

// yt-dlp can hang for minutes on a slow/blocked extraction. Edge proxies
// (Cloudflare 524 etc.) give up first and answer the client with an HTML error
// page, which breaks any caller doing res.json(). Kill it ourselves instead.
const EXTRACT_TIMEOUT_MS = Number(process.env.YT_DLP_TIMEOUT_MS) || 45_000;
const EXEC_OPTS = { timeout: EXTRACT_TIMEOUT_MS, killSignal: 'SIGKILL' };

async function runYtdl(url, opts) {
    try {
        return await ytdlExec(url, opts, EXEC_OPTS);
    } catch (err) {
        if (err?.timedOut) {
            const e = new Error(`yt-dlp timed out after ${EXTRACT_TIMEOUT_MS}ms`);
            e.timedOut = true;
            throw e;
        }
        throw err;
    }
}

const YT_BASE_OPTS = {
    jsRuntimes: 'node',
    dumpJson: true,
    format: 'bestaudio/best',
    noWarnings: true,
    noCheckCertificates: true,
};

function buildOpts(extra = {}) {
    return {
        ...YT_BASE_OPTS,
        ...(proxies.length ? { proxy: getProxy() } : {}),
        ...extra,
    };
}

async function extractWithRotation(url) {
    if (!cookieFiles.length) {
        try {
            return await runYtdl(url, buildOpts());
        } catch (err) {
            const reason = classifyCookieError(err);
            if (reason) console.error(`🍪 [cookie] auth/extract failure (no cookies configured, matched: ${reason})`);
            throw err;
        }
    }

    let lastErr;
    const aliveCount = cookieFiles.filter(c => c.alive).length;
    for (let attempt = 0; attempt < aliveCount; attempt++) {
        const cookie = nextAliveCookie();
        if (!cookie) break;
        try {
            return await runYtdl(url, buildOpts({ cookies: cookie.path }));
        } catch (err) {
            lastErr = err;
            if (err?.timedOut) throw err;   // not the cookie's fault
            const reason = classifyCookieError(err);
            if (reason) {
                cookie.alive = false;
                console.warn(`🍪 [cookie] #${cookie.label} marked dead (matched: ${reason}) — trying next`);
                continue;
            }
            // non-cookie error (e.g. invalid URL) — don't retry
            throw err;
        }
    }

    console.error('🍪 [cookie] ALL cookies exhausted — refresh YT_CK_* in .env and restart');
    const err = new Error('All YouTube cookies expired — please refresh YT_CK_* in .env');
    err.cookiesExhausted = true;
    err.lastStderr = lastErr?.stderr;
    throw err;
}

module.exports = ytdlExec;
module.exports.extract = extractWithRotation;
module.exports.getCookieStatus = getCookieStatus;
module.exports.getOpts = () => {
    const cookie = nextAliveCookie();
    return buildOpts(cookie ? { cookies: cookie.path } : {});
};
