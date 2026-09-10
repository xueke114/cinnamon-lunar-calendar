// 农历核心算法（纯 JS，无环境依赖，可被 node 与 Cinnamon 共用）
// 数据结构 LUNAR_DATA:
//   lunarInfo: Array<int>  每个农历年(1900+i)一个整数：低4位=闅月月份(0=无闰)，其后每位=该月是否30天(1)/29天(0)
//   termDays:  Array<str>  每个公历年(1900+i)一个48字符hex串，每2字符=该年第n个节气(n=0..23: 小寒..冬至)的"日"(1-31)

const LUNAR_YEAR_MIN = 1900;
const LUNAR_YEAR_MAX = 2100;

const LUNAR_MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
const LUNAR_DAYS = [
    '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];
const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const TERMS = [
    '小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
    '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑',
    '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'
];

// 公历节日 (月-日 -> 名称)
const SOLAR_FESTIVALS = {
    '1-1': '元旦',
    '3-8': '妇女节',
    '3-12': '植树节',
    '5-1': '劳动节',
    '5-4': '青年节',
    '6-1': '儿童节',
    '7-1': '建党节',
    '8-1': '建军节',
    '9-10': '教师节',
    '10-1': '国庆节'
};

// 农历节日 (月-日 -> 名称)，除夕单独判断
const LUNAR_FESTIVALS = {
    '1-1': '春节',
    '1-15': '元宵节',
    '2-2': '龙抬头',
    '3-3': '上巳节',
    '5-5': '端午节',
    '7-7': '七夕节',
    '7-15': '中元节',
    '8-15': '中秋节',
    '9-9': '重阳节',
    '12-8': '腊八节'
};

function createLunarCore(LUNAR_DATA) {

    function leapMonth(y) {
        if (y < LUNAR_YEAR_MIN || y > LUNAR_YEAR_MAX) return 0;
        return LUNAR_DATA.lunarInfo[y - LUNAR_YEAR_MIN] & 0xF;
    }

    function monthBit(y, index) {
        return (LUNAR_DATA.lunarInfo[y - LUNAR_YEAR_MIN] >> (4 + index)) & 0x1;
    }

    function monthIndex(y, m, isLeap) {
        const L = leapMonth(y);
        if (isLeap) return L;
        return m - 1 + (L > 0 && m > L ? 1 : 0);
    }

    function lunarMonthDays(y, m, isLeap) {
        return monthBit(y, monthIndex(y, m, isLeap)) ? 30 : 29;
    }

    function lunarYearDays(y) {
        let sum = 0;
        for (let m = 1; m <= 12; m++) sum += lunarMonthDays(y, m, false);
        if (leapMonth(y)) sum += lunarMonthDays(y, leapMonth(y), true);
        return sum;
    }

    function dayNumber(y, m, d) {
        return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    }

    // 公历 Date -> 农历。超出支持范围返回 null
    function solarToLunar(date) {
        const y0 = date.getFullYear(), m0 = date.getMonth() + 1, d0 = date.getDate();
        const offset = dayNumber(y0, m0, d0) - dayNumber(1900, 1, 31);
        if (offset < 0) return null;

        let y = LUNAR_YEAR_MIN;
        let rest = offset;
        while (y <= LUNAR_YEAR_MAX) {
            const yd = lunarYearDays(y);
            if (rest < yd) break;
            rest -= yd;
            y++;
        }
        if (y > LUNAR_YEAR_MAX || (y === LUNAR_YEAR_MAX && rest >= lunarYearDays(y))) return null;

        const L = leapMonth(y);
        let m = 1, isLeap = false;
        while (true) {
            const md = lunarMonthDays(y, m, isLeap);
            if (rest < md) break;
            rest -= md;
            if (!isLeap && m === L) {
                isLeap = true;
            } else {
                m++;
                isLeap = false;
            }
        }

        const gz = (y - 4) % 10, zz = (y - 4) % 12;
        return {
            year: y,
            month: m,
            day: rest + 1,
            isLeap: isLeap,
            yearCn: GAN[gz] + ZHI[zz] + '年',
            zodiac: ZODIAC[zz],
            monthCn: (isLeap ? '闰' : '') + LUNAR_MONTHS[m - 1] + '月',
            dayCn: LUNAR_DAYS[rest]
        };
    }

    // 某公历年的24节气 [{name, month, day}]，n=0..23 -> 月 = floor(n/2)+1
    function getTerms(y) {
        if (y < LUNAR_YEAR_MIN || y > LUNAR_YEAR_MAX) return [];
        const s = LUNAR_DATA.termDays[y - LUNAR_YEAR_MIN];
        const terms = [];
        for (let n = 0; n < 24; n++) {
            terms.push({
                name: TERMS[n],
                month: Math.floor(n / 2) + 1,
                day: parseInt(s.substr(n * 2, 2), 16)
            });
        }
        return terms;
    }

    // 该日节气名（无则 null）
    function getTermName(date) {
        const y = date.getFullYear();
        if (y < LUNAR_YEAR_MIN || y > LUNAR_YEAR_MAX) return null;
        const s = LUNAR_DATA.termDays[y - LUNAR_YEAR_MIN];
        const m = date.getMonth() + 1, d = date.getDate();
        for (let n = (m - 1) * 2; n <= (m - 1) * 2 + 1; n++) {
            if (parseInt(s.substr(n * 2, 2), 16) === d) return TERMS[n];
        }
        return null;
    }

    // 该日节日列表（公历 + 农历 + 除夕；清明按节日处理）
    function getFestivals(date) {
        const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
        const res = [];
        if (y >= LUNAR_YEAR_MIN && y <= LUNAR_YEAR_MAX) {
            const sf = SOLAR_FESTIVALS[m + '-' + d];
            if (sf) res.push(sf);
            const lunar = solarToLunar(date);
            if (lunar) {
                if (!lunar.isLeap) {
                    const lf = LUNAR_FESTIVALS[lunar.month + '-' + lunar.day];
                    if (lf) res.push(lf);
                    if (lunar.month === 12 && lunar.day === lunarMonthDays(lunar.year, 12, false)) {
                        res.push('除夕');
                    }
                }
                const term = getTermName(date);
                if (term === '清明') res.push('清明节');
            }
        }
        return res;
    }

    // 汇总信息，供日历格与浮层使用
    // opts: {showLunar, showFestivals, showTerms}
    function getDayInfo(date, opts) {
        opts = opts || {};
        const lunar = solarToLunar(date);
        const term = getTermName(date);
        const festivals = getFestivals(date);
        const result = {
            lunar: lunar,
            term: term,
            festivals: festivals,
            text: '',
            type: 'lunar'
        };
        if (festivals.length && opts.showFestivals !== false) {
            result.text = festivals[0];
            result.type = 'festival';
        } else if (term && opts.showTerms !== false) {
            result.text = term;
            result.type = 'term';
        } else if (lunar && opts.showLunar !== false) {
            result.text = lunar.day === 1 ? lunar.monthCn : lunar.dayCn;
            result.type = 'lunar';
        }
        return result;
    }

    return {
        leapMonth: leapMonth,
        lunarMonthDays: lunarMonthDays,
        lunarYearDays: lunarYearDays,
        solarToLunar: solarToLunar,
        getTerms: getTerms,
        getTermName: getTermName,
        getFestivals: getFestivals,
        getDayInfo: getDayInfo
    };
}

if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
    module.exports.createLunarCore = createLunarCore;
}
