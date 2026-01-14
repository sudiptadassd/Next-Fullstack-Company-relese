import { NextRequest, NextResponse } from 'next/server';
import whois from 'whois-json';
import https from 'https';
import { exec as execCb } from 'child_process';
import { promisify } from 'util';

const exec = promisify(execCb);

export const domainAgeCache = new Map();

async function fetchRdap(domain: string): Promise<any> {
    const url = `https://rdap.org/domain/${domain}`;
    return new Promise((resolve) => {
        const req = https.get(url, { timeout: 15_000 }, (res) => {
            let s = '';
            res.on('data', c => s += c);
            res.on('end', () => {
                try {
                    const j = JSON.parse(s);
                    const events = j.events || [];
                    const dates = [];
                    for (const ev of events) {
                        if (ev && ev.eventDate && ev.eventAction && /reg|create/i.test(ev.eventAction)) dates.push(ev.eventDate);
                    }
                    if (dates.length) {
                        dates.sort();
                        return resolve({ creationDate: dates[0], raw: s, rdap: j });
                    }
                    if (/\b(19|20)\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2}\b/.test(s)) return resolve({ raw: s, rdap: j });
                    resolve({});
                } catch (e) {
                    resolve({});
                }
            });
        });
        req.on('error', () => resolve({}));
        req.on('timeout', () => { req.destroy(); resolve({}); });
    });
}

async function fetchWaybackFirst(domain: string): Promise<any> {
    const url = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}&output=json&filter=statuscode:200&limit=1&from=1996&collapse=urlkey&sort=ascending`;
    return new Promise((resolve) => {
        const req = https.get(url, { timeout: 15_000 }, (res) => {
            let s = '';
            res.on('data', c => s += c);
            res.on('end', () => {
                try {
                    const j = JSON.parse(s);
                    if (Array.isArray(j) && j.length > 1 && Array.isArray(j[1]) && j[1].length > 1) {
                        const timestamp = j[1][1];
                        const year = Number(timestamp.slice(0, 4));
                        const month = Number(timestamp.slice(4, 6)) - 1;
                        const day = Number(timestamp.slice(6, 8));
                        const d = new Date(Date.UTC(year, month, day));
                        if (!Number.isNaN(d.getTime())) return resolve({ createdDate: d, raw: s, wayback: j });
                    }
                } catch (e) { /* ignore */ }
                resolve({});
            });
        });
        req.on('error', () => resolve({}));
        req.on('timeout', () => { req.destroy(); resolve({}); });
    });
}

async function getWaybackAge(domain: string): Promise<any> {
    try {
        const url = `https://archive.org/wayback/available?url=${encodeURIComponent(domain)}`;
        return new Promise((resolve) => {
            const req = https.get(url, { timeout: 15_000 }, (res) => {
                let s = '';
                res.on('data', c => s += c);
                res.on('end', () => {
                    try {
                        const j = JSON.parse(s);
                        const ts = j && j.archived_snapshots && j.archived_snapshots.closest && j.archived_snapshots.closest.timestamp;
                        if (!ts) return resolve(null);
                        const date = new Date(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`);
                        if (Number.isNaN(date.getTime())) return resolve(null);
                        const ageYears = (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
                        resolve({ age: Number(ageYears.toFixed(1)), ageYears: Number(ageYears.toFixed(1)), createdDate: date.toISOString(), raw: s, source: 'wayback' });
                    } catch (e) { resolve(null); }
                });
            });
            req.on('error', () => resolve(null));
            req.on('timeout', () => { req.destroy(); resolve(null); });
        });
    } catch (e) { return null; }
}

async function fetchWhoisRaw(domain: string): Promise<any> {
    try {
        const data = await whois(domain);
        if (data && Object.keys(data).length) return data;
    } catch (err) { /* ignore */ }

    try {
        const { stdout } = await exec(`whois ${domain}`, { timeout: 15_000 });
        if (stdout && stdout.length > 0) return { raw: stdout };
    } catch (err: any) {
        if (err && typeof err.stdout === 'string' && err.stdout.length > 0) return { raw: err.stdout };
    }

    try {
        const rd = await fetchRdap(domain);
        if (rd && Object.keys(rd).length) return rd;
    } catch (e) { /* ignore */ }

    return {};
}

export async function getDomainAge(websiteUrl: string, { useCache = true, cacheTTL = 24 * 60 * 60 * 1000 } = {}) {
    try {
        if (!websiteUrl || websiteUrl === "Not available") return null;

        let hostname;
        try {
            hostname = new URL(websiteUrl).hostname;
        } catch (e) {
            try {
                hostname = new URL(`http://${websiteUrl}`).hostname;
            } catch (e) {
                return null;
            }
        }

        const domain = hostname.replace(/^www\./i, "").toLowerCase();

        if (useCache) {
            const cached = domainAgeCache.get(domain);
            if (cached && cached.expires > Date.now()) return cached.info;
        }

        const data = await fetchWhoisRaw(domain);

        if (!data || Object.keys(data).length === 0) return null;

        const candidates: any[] = [];
        const keysToTry = [
            'creationDate', 'creation_date', 'created', 'createdDate', 'created_on',
            'registered', 'registrationDate', 'registeredDate', 'domainCreateDate',
            'registryCreationDate', 'created at', 'Created'
        ];
        for (const key of keysToTry) {
            if (data[key]) candidates.push(data[key]);
        }

        for (const v of Object.values(data)) {
            if (!v) continue;
            if (Array.isArray(v)) candidates.push(...v);
            else if (typeof v === 'string' && /\b(19|20)\d{2}\b/.test(v)) candidates.push(v);
        }

        if (data.raw) candidates.push(data.raw);

        function parseDateValue(val: any): Date | null {
            if (!val) return null;
            if (Array.isArray(val)) {
                const ds = val.map(parseDateValue).filter(Boolean) as Date[];
                if (!ds.length) return null;
                return new Date(Math.min(...ds.map(d => d.getTime())));
            }
            if (typeof val === 'number') {
                if (val > 0 && val < 1e12) return new Date(val * 1000);
                return new Date(val);
            }
            if (typeof val === 'string') {
                const t = Date.parse(val);
                if (!Number.isNaN(t)) {
                    const d = new Date(t);
                    if (d.getFullYear() > 1970 && d <= new Date()) return d;
                }
                const m = val.match(/(19|20)\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2}/);
                if (m) {
                    const d = new Date(m[0]);
                    if (!Number.isNaN(d.getTime()) && d <= new Date()) return d;
                }
                const y = val.match(/\b(19|20)\d{2}\b/);
                if (y) return new Date(Number(y[0]), 0, 1);
            }
            return null;
        }

        const parsed = candidates.map(parseDateValue).filter(Boolean) as Date[];

        let createdDate = null;
        let source = null;
        let raw = null;

        if (parsed.length) {
            createdDate = new Date(Math.min(...parsed.map(d => d.getTime())));
            source = data.rdap ? 'rdap' : 'whois';
            raw = data.raw || data.whois || data.rawdata || JSON.stringify(data);
        }

        if (!createdDate) {
            try {
                const wb = await getWaybackAge(domain);
                if (wb && wb.createdDate) {
                    createdDate = new Date(wb.createdDate);
                    source = 'wayback';
                    raw = wb.raw;
                } else {
                    const fb = await fetchWaybackFirst(domain);
                    if (fb && fb.createdDate) {
                        createdDate = fb.createdDate;
                        source = 'wayback';
                        raw = fb.raw;
                    }
                }
            } catch (e) { /* ignore */ }
        }

        if (!createdDate || Number.isNaN(createdDate.getTime()) || createdDate.getTime() > Date.now()) return null;

        const ageYears = (Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
        const age = Number(ageYears.toFixed(1));

        const info = { age, ageYears: Number(ageYears.toFixed(1)), source, createdDate: createdDate.toISOString(), raw };

        if (useCache) {
            domainAgeCache.set(domain, { info, expires: Date.now() + cacheTTL });
        }

        return info;
    } catch (err) {
        return null;
    }
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') || searchParams.get('domain');

    if (!q) return NextResponse.json({ error: 'query param q (domain or URL) is required' }, { status: 400 });

    let hostname;
    try { hostname = new URL(q).hostname; } catch (e) { hostname = q; }
    const domain = hostname.replace(/^www\./i, '').toLowerCase();

    const info = await getDomainAge(domain);
    if (!info) {
        return NextResponse.json({
            error: 'creation date not found for provided domain',
            manualLookup: [
                { name: 'who.is', url: `https://who.is/whois/${domain}` },
                { name: 'ICANN WHOIS', url: `https://lookup.icann.org/?name=${domain}` }
            ]
        }, { status: 404 });
    }

    return NextResponse.json({ domain, ...info });
}
