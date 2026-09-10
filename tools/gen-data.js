#!/usr/bin/env node
// 农历/节气数据生成与校验工具
//
// 用 lunar-javascript (6tail, MIT, https://github.com/6tail/lunar-javascript)
// 作为权威数据源：
//   1. 农历表：逐日扫过 1900-2100 每个农历年，编码为 lunarInfo 位表
//   2. 节气表：用库内 ShouXingUtil 天文算法（自动从 bundle 提取）算出每年 24 节气的公历日
//   3. 全量校验：73412 天的 农历转换 vs 权威库 逐日比对 + 春节/闰月/节气/节日锚点
//   4. 生成 files/lunar-calendar@xueke/lunar-data.js
//
// 用法: node tools/gen-data.js   （首次运行会自动下载库文件到 tools/.cache/）

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TOOLS_DIR = __dirname;
const CACHE_DIR = path.join(TOOLS_DIR, '.cache');
const XLET_DIR = path.join(TOOLS_DIR, '..', 'files', 'lunar-calendar@xueke');
const ORACLE_URL = 'https://raw.githubusercontent.com/6tail/lunar-javascript/master/lunar.js';

const Y0 = 1900, Y1 = 2100;
const DAY = 86400000;

// ---------- 0. 准备权威库 ----------
function ensureOracle() {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const bundle = path.join(CACHE_DIR, 'lunar6.js');
    if (!fs.existsSync(bundle) || fs.statSync(bundle).size < 100000) {
        console.log('下载 lunar-javascript ...');
        execFileSync('curl', ['-sL', '--max-time', '60', '-o', bundle, ORACLE_URL]);
    }
    // 从 bundle 中提取 ShouXingUtil（天文节气算法，库内同源）
    const extract = path.join(CACHE_DIR, 'shouxing.js');
    if (!fs.existsSync(extract)) {
        const src = fs.readFileSync(bundle, 'utf8');
        const start = src.indexOf('var ShouXingUtil = (function(){');
        const end = src.indexOf('var SolarUtil = (function(){');
        if (start === -1 || end === -1 || end <= start) throw new Error('未能从 bundle 中定位 ShouXingUtil');
        let part = src.slice(start, end);
        part = part.replace('var ShouXingUtil = (function(){', 'const ShouXingUtil = (function(){');
        // ShouXingUtil 内部只用到 Solar.J2000 常量
        part = 'const Solar = { J2000: 2451545 };\n' + part + '\nmodule.exports = ShouXingUtil;\n';
        fs.writeFileSync(extract, part);
    }
    return {
        oracle: require(bundle),
        SX: require(extract)
    };
}

const { oracle, SX } = ensureOracle();
const { Solar, Lunar } = oracle;
const { createLunarCore } = require(path.join(XLET_DIR, 'lunar-core.js'));
const J2000 = 2451545;

function toUTC(solar) {
    return Date.UTC(solar.getYear(), solar.getMonth() - 1, solar.getDay());
}
function fromUTC(ms) {
    const d = new Date(ms);
    return Solar.fromYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

// ---------- 1. 农历表：逐日扫过每个农历年 ----------
function buildLunarInfo() {
    const info = [];
    for (let y = Y0; y <= Y1; y++) {
        const start = toUTC(Lunar.fromYmd(y, 1, 1).getSolar());
        const end = toUTC(Lunar.fromYmd(y + 1, 1, 1).getSolar());
        const seq = []; // 每月 {m: 带符号月号(负=闰), days: 29|30}
        let prev = null;
        for (let t = start; t < end; t += DAY) {
            const l = fromUTC(t).getLunar();
            const m = l.getMonth();
            if (prev && prev.m === m) {
                prev.days++;
            } else {
                if (prev) {
                    if (prev.days !== 29 && prev.days !== 30) throw new Error('bad month len ' + JSON.stringify(prev));
                    seq.push(prev);
                }
                prev = { m: m, days: 1 };
            }
        }
        if (prev) seq.push(prev);

        const leap = seq.filter(s => s.m < 0).map(s => -s.m);
        const L = leap.length ? leap[0] : 0;
        if (seq.length !== (L ? 13 : 12)) throw new Error('year ' + y + ' month count ' + seq.length);
        // 顺序校验：非闰月 1..12 递增，闰月紧跟同号月
        let expect = 1;
        for (const s of seq) {
            const m = Math.abs(s.m);
            if (s.m < 0) {
                if (m !== expect - 1) throw new Error('leap order ' + y);
            } else {
                if (m !== expect) throw new Error('month order ' + y);
                expect++;
            }
        }
        let bits = 0;
        seq.forEach((s, idx) => { if (s.days === 30) bits |= (1 << (4 + idx)); });
        info.push(L | bits);
    }
    return info;
}

// ---------- 2. 节气表 ----------
// qiAccurate2 输出的 JD 已内嵌北京时间(+8h)，直接取 UTC 字段即为北京日期
function jdToBeijingYmd(jd) {
    const d = new Date((jd + J2000 - 2440587.5) * DAY);
    return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

function findWinterSolstice(y) { // 定位公历 y 年 12 月的冬至
    const jd = Math.floor((y - 2000) * 365.2422 + 355);
    let w = Math.floor((jd - 355 + 183) / 365.2422) * 365.2422 + 355;
    if (SX.calcQi(w) > jd) w -= 365.2422;
    let guard = 0;
    while (guard++ < 10) {
        const [yy, mm] = jdToBeijingYmd(SX.qiAccurate2(SX.calcQi(w)));
        if (yy === y && mm === 12) return w;
        w += (yy < y || (yy === y && mm < 12)) ? 365.2422 : -365.2422;
    }
    throw new Error('winter solstice not found for ' + y);
}

function buildTermDays() {
    const out = [];
    for (let y = Y0; y <= Y1; y++) {
        // w = y-1 年冬至；i=1..24 即为 y 年的 小寒..冬至
        const w = findWinterSolstice(y - 1);
        const days = new Array(24);
        for (let i = 1; i <= 24; i++) {
            const precise = SX.qiAccurate2(SX.calcQi(w + 15.2184 * i));
            const [yy, mm, dd] = jdToBeijingYmd(precise);
            const n = i - 1; // 0=小寒 .. 23=冬至
            const expectMonth = Math.floor(n / 2) + 1;
            if (yy !== y || mm !== expectMonth) throw new Error('term month mismatch y=' + y + ' n=' + n + ' got ' + yy + '-' + mm + '-' + dd);
            days[n] = dd;
        }
        out.push(days.map(d => d.toString(16).padStart(2, '0')).join(''));
    }
    return out;
}

// ---------- 3. 生成 + 校验 ----------
let LUNAR_DATA;
try {
    LUNAR_DATA = { lunarInfo: buildLunarInfo(), termDays: buildTermDays() };
} catch (e) {
    console.error('BUILD FAILED:', e.message, '\n', e.stack);
    process.exit(1);
}
const core = createLunarCore(LUNAR_DATA);

// 3.1 全量校验：每个农历年的每一天 core vs 权威库
let checked = 0, bad = 0;
for (let y = Y0; y <= Y1; y++) {
    const start = toUTC(Lunar.fromYmd(y, 1, 1).getSolar());
    const end = toUTC(Lunar.fromYmd(y + 1, 1, 1).getSolar());
    for (let t = start; t < end; t += DAY) {
        const solar = fromUTC(t);
        const o = solar.getLunar();
        const mine = core.solarToLunar(new Date(t));
        checked++;
        const om = o.getMonth(), od = o.getDay();
        const ok = mine && mine.year === o.getYear() &&
            mine.month === Math.abs(om) && mine.isLeap === (om < 0) && mine.day === od;
        if (!ok) {
            bad++;
            if (bad < 10) console.log('MISMATCH', solar.getYmd(), 'oracle:', o.getYear(), om, od, 'mine:', JSON.stringify(mine));
        }
    }
}
console.log('农历全量比对: ' + checked + ' 天, 不一致 ' + bad + ' 天');
if (bad > 0) process.exit(1);

// 3.2 春节锚点（公认公历日期必须对应正月初一）
const cny = {
    1994: '1994-02-10', 1995: '1995-01-31', 1996: '1996-02-19', 1997: '1997-02-07',
    1998: '1998-01-28', 1999: '1999-02-16', 2000: '2000-02-05', 2001: '2001-01-24',
    2002: '2002-02-12', 2003: '2003-02-01', 2004: '2004-01-22', 2005: '2005-02-09',
    2006: '2006-01-29', 2007: '2007-02-18', 2008: '2008-02-07', 2009: '2009-01-26',
    2010: '2010-02-14', 2011: '2011-02-03', 2012: '2012-01-23', 2013: '2013-02-10',
    2014: '2014-01-31', 2015: '2015-02-19', 2016: '2016-02-08', 2017: '2017-01-28',
    2018: '2018-02-16', 2019: '2019-02-05', 2020: '2020-01-25', 2021: '2021-02-12',
    2022: '2022-02-01', 2023: '2023-01-22', 2024: '2024-02-10', 2025: '2025-01-29',
    2026: '2026-02-17'
};
for (const [y, ds] of Object.entries(cny)) {
    const [yy, mm, dd] = ds.split('-').map(Number);
    const l = core.solarToLunar(new Date(Date.UTC(yy, mm - 1, dd)));
    if (!(l.year == y && l.month === 1 && l.day === 1 && !l.isLeap)) {
        console.error('春节锚点失败', y, ds, JSON.stringify(l));
        process.exit(1);
    }
}
console.log('春节锚点: OK (' + Object.keys(cny).length + ' 年)');

// 3.3 闰月锚点
const leapAnchors = { 1995: 8, 1998: 5, 2001: 4, 2004: 2, 2006: 7, 2009: 5, 2012: 4, 2014: 9, 2017: 6, 2020: 4, 2023: 2, 2025: 6 };
for (const [y, L] of Object.entries(leapAnchors)) {
    if (core.leapMonth(Number(y)) !== L) { console.error('闰月锚点失败', y); process.exit(1); }
}
console.log('闰月锚点: OK');

// 3.4 节气锚点
const termAnchors = [
    ['2025-02-03', '立春'], ['2025-04-04', '清明'], ['2025-12-21', '冬至'],
    ['2026-01-05', '小寒'], ['2026-01-20', '大寒'], ['2026-02-04', '立春'],
    ['2026-03-20', '春分'], ['2026-04-05', '清明'], ['2026-05-05', '立夏'],
    ['2026-08-07', '立秋'], ['2026-09-07', '白露'], ['2026-09-23', '秋分'],
    ['2026-10-23', '霜降'], ['2026-11-07', '立冬'], ['2026-12-07', '大雪'], ['2026-12-22', '冬至'],
    ['2024-12-21', '冬至'], ['2024-09-22', '秋分'], ['2023-06-21', '夏至']
];
for (const [ds, name] of termAnchors) {
    const [yy, mm, dd] = ds.split('-').map(Number);
    const got = core.getTermName(new Date(Date.UTC(yy, mm - 1, dd)));
    if (got !== name) { console.error('节气锚点失败', ds, 'got:', got, 'expect:', name); process.exit(1); }
}
console.log('节气锚点: OK (' + termAnchors.length + ' 个)');

// 3.5 节日锚点
const festChecks = [
    ['2026-09-25', '中秋节'], ['2026-06-19', '端午节'], ['2026-02-17', '春节'],
    ['2026-10-01', '国庆节'], ['2026-02-16', '除夕'], ['2025-10-06', '中秋节'],
    ['2026-10-18', '重阳节']
];
for (const [ds, name] of festChecks) {
    const [yy, mm, dd] = ds.split('-').map(Number);
    const f = core.getFestivals(new Date(Date.UTC(yy, mm - 1, dd)));
    if (!f.includes(name)) { console.error('节日锚点失败', ds, 'got:', f, 'expect:', name); process.exit(1); }
}
console.log('节日锚点: OK');

// ---------- 4. 输出 ----------
const banner = '// 由 tools/gen-data.js 自动生成，请勿手改 (数据源: lunar-javascript 6tail, MIT License)\n'
    + '// lunarInfo[i]: 农历 1900+i 年。低4位=闰月月份(0=无闰月)，第4位起按月序每1位: 1=该月30天, 0=29天\n'
    + '// termDays[i]: 公历 1900+i 年。48个hex字符，每2字符=第n个节气(小寒起)的公历日\n';
let js = banner + 'var LUNAR_DATA = {\n    lunarInfo: [\n';
for (let i = 0; i < LUNAR_DATA.lunarInfo.length; i += 10) {
    js += '        ' + LUNAR_DATA.lunarInfo.slice(i, i + 10).map(v => '0x' + v.toString(16).padStart(5, '0')).join(',') + (i + 10 < LUNAR_DATA.lunarInfo.length ? ',' : '') + '\n';
}
js += '    ],\n    termDays: [\n';
for (let i = 0; i < LUNAR_DATA.termDays.length; i += 3) {
    js += '        ' + LUNAR_DATA.termDays.slice(i, i + 3).map(s => '"' + s + '"').join(',') + (i + 3 < LUNAR_DATA.termDays.length ? ',' : '') + '\n';
}
js += '    ]\n};\n\nmodule.exports = LUNAR_DATA;\n';
fs.writeFileSync(path.join(XLET_DIR, 'lunar-data.js'), js);
console.log('已生成: ' + path.join(XLET_DIR, 'lunar-data.js') + ' (' + js.length + ' 字节)');
