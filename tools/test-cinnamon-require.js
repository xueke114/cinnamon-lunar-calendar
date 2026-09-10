#!/usr/bin/env node
// 在 Node 里模拟 Cinnamon js/misc/fileUtils.js 的 requireModule() 行为，
// 验证 xlet 的模块链（lunar.js -> lunar-core.js / lunar-data.js）在 Cinnamon
// 的 CJS 加载语义下能正常导出。无需重启 Cinnamon 即可做回归。
//
// 用法: node tools/test-cinnamon-require.js

'use strict';

const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'files', 'lunar-calendar@xueke');

// --- fileUtils.js 的核心逻辑（简化版） ---
const IMPORT_NAMES = ['Clutter', 'Gio', 'GLib', 'Lang', 'St', 'Util', 'Mainloop', 'Signals', 'Main',
    'Settings', 'Cinnamon', 'Pango', 'Gettext_gtk30', 'Atk', 'Gtk', 'CinnamonDesktop',
    'UPowerGlib', 'Separator', 'Applet', 'PopupMenu', 'Tooltips'];

function cinnamonRequire(file, loaded) {
    if (loaded[file]) return loaded[file].exports;
    let JS = fs.readFileSync(path.join(DIR, file), 'utf8');
    const exports = {};
    const module = { exports: exports };

    JS = `'use strict';${JS};`;
    const exportsRegex = /^module\.exports(\.[a-zA-Z0-9_$]+)?\s*=/m;
    const varRegex = /^(?:'use strict';){0,}(const|var|let|function|class)\s+([a-zA-Z0-9_$]+)/gm;
    let match;
    if (!exportsRegex.test(JS)) {
        while ((match = varRegex.exec(JS)) != null) {
            if (match[2] && IMPORT_NAMES.indexOf(match[2]) === -1) {
                JS += `exports.${match[2]} = typeof ${match[2]} !== 'undefined' ? ${match[2]} : null;`;
            }
        }
    }
    JS += 'return module.exports;';

    const fn = new Function('require', 'exports', 'module', '__meta', '__dirname', '__filename', JS);
    loaded[file] = { exports: null };
    const result = fn(function (p) {
        const f = p.replace(/^\.\//, '') + '.js';
        return cinnamonRequire(f, loaded);
    }, exports, module, {}, DIR, file);
    loaded[file].exports = result;
    return result;
}
// --- end ---

let failed = 0;
function check(name, cond) {
    console.log((cond ? 'PASS' : 'FAIL') + '  ' + name);
    if (!cond) failed++;
}

const Lunar = cinnamonRequire('lunar.js', {});

check('lunar.js 导出 solarToLunar/getTermName/getFestivals/getDayInfo/getTerms',
    ['solarToLunar', 'getTermName', 'getFestivals', 'getDayInfo', 'getTerms'].every(k => typeof Lunar[k] === 'function'));

// 今天
const today = new Date();
const todayInfo = Lunar.getDayInfo(today, {});
check('今日农历可解析: ' + todayInfo.lunar.yearCn + ' ' + todayInfo.lunar.monthCn + todayInfo.lunar.dayCn,
    !!todayInfo.lunar && !!todayInfo.lunar.dayCn);

// 锚点抽样
const cny = Lunar.getDayInfo(new Date(2026, 1, 17), {});
check('2026-02-17 = 春节', cny.text === '春节' && cny.type === 'festival');
const bailu = Lunar.getDayInfo(new Date(2026, 8, 7), {});
check('2026-09-07 = 白露', bailu.text === '白露' && bailu.type === 'term');
const midAutumn = Lunar.getDayInfo(new Date(2026, 8, 25), {});
check('2026-09-25 = 中秋节', midAutumn.festivals.indexOf('中秋节') > -1);
const chuxi = Lunar.getDayInfo(new Date(2026, 1, 16), {});
check('2026-02-16 = 除夕', chuxi.text === '除夕');
const outOfRange = Lunar.getDayInfo(new Date(1899, 5, 1), {});
check('1900 年前返回 null（超出支持范围）', outOfRange.lunar === null);

// 24 节气全年覆盖
const terms2026 = Lunar.getTerms(2026);
check('2026 年 24 节气完整', terms2026.length === 24 && terms2026.every(t => t.day >= 1 && t.day <= 31));

if (failed) {
    console.error(failed + ' 项失败');
    process.exit(1);
}
console.log('全部通过 — Cinnamon 模块语义 OK');
