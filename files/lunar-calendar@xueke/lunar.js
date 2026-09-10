// -*- mode: js; js-indent-level: 4; indent-tabs-mode: nil -*-
//
// 农历工具入口：将核心算法与数据组装并导出顶层函数，
// 供 calendar.js / applet.js 通过 require('./lunar') 使用。
// 数据由 lunar-javascript (6tail, MIT) 生成的表格驱动，支持 1900-2100 年。

const LUNAR_DATA = require('./lunar-data');
const { createLunarCore } = require('./lunar-core');
const Core = createLunarCore(LUNAR_DATA);

// 公历 Date -> 农历对象（超范围返回 null）
function solarToLunar(date) {
    return Core.solarToLunar(date);
}

// 某日节气名（无则 null）
function getTermName(date) {
    return Core.getTermName(date);
}

// 某公历年的 24 节气数组 [{name, month, day}]
function getTerms(year) {
    return Core.getTerms(year);
}

// 某日节日名称列表（公历+农历+除夕+清明）
function getFestivals(date) {
    return Core.getFestivals(date);
}

// 汇总某日显示信息：{lunar, term, festivals, text, type}
// opts: {showLunar, showFestivals, showTerms}
function getDayInfo(date, opts) {
    return Core.getDayInfo(date, opts);
}

if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
    module.exports.solarToLunar = solarToLunar;
    module.exports.getTermName = getTermName;
    module.exports.getTerms = getTerms;
    module.exports.getFestivals = getFestivals;
    module.exports.getDayInfo = getDayInfo;
}
