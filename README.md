# Cinnamon Lunar Calendar —— 支持农历、中国节日和二十四节气的日历小工具

Cinnamon 自带日历
[`calendar@cinnamon.org`](https://github.com/linuxmint/cinnamon/tree/master/files/usr/share/cinnamon/applets/calendar%40cinnamon.org)
的 **fork 增强版**：弹出日历里每个日期下方显示
**农历**，**春节 / 中秋 / 端午 / 除夕** 等中国节日红色高亮，**二十四节气**青绿色高亮；
面板上照常显示时间，悬浮提示附带"农历丙午马年 七月廿九 · 白露"这样的完整信息。

<p align="center">
  <img src="screenshots/calendar-popup.png" alt="弹出日历：日期下方显示农历，节日红色高亮，节气青绿色高亮" width="720"><br>
  <sub>弹出日历：日期下方显示农历，节日（教师节 / 中秋节 / 国庆节）红色高亮，节气（白露 / 秋分 / 寒露）青绿色高亮</sub>
</p>

数据范围 **1900 – 2100 年**，农历表与节气表全部经过权威历源**逐日全量比对**（73,412 天
0 差异，见「实现说明」）。

---

## 一、功能与设置项

| 功能 | 默认 | 说明 |
|---|---|---|
| 显示农历 | 开 | 每个日期下方显示农历日；初一显示月名（如"八月"、"闰六月"） |
| 显示中国节日 | 开 | 春节、元宵、龙抬头、上巳、端午、七夕、中元、中秋、重阳、腊八、除夕 + 元旦 / 妇女节 / 植树节 / 劳动节 / 青年节 / 儿童节 / 建党节 / 建军节 / 教师节 / 国庆节 / 清明节，红色加粗 |
| 显示二十四节气 | 开 | 小寒…冬至 24 个节气，青绿色高亮 |
| 面板显示农历 | 关 | 在面板时间文字后附加"七月廿九 / 中秋节"（使用自定义时间格式时无效） |

格子文字优先级：**节日 > 节气 > 农历日**。完整信息看弹窗头部与鼠标悬浮提示。

<p align="center">
  <img src="screenshots/panel-tooltip.png" alt="面板时间悬浮提示附带完整农历信息" width="720"><br>
  <sub>面板时间悬浮提示：附带"农历丙午马年 七月廿九 · 教师节"这样的完整信息</sub>
</p>

设置入口：右键面板图标 → 配置；所有开关即时生效。

<p align="center">
  <img src="screenshots/settings.png" alt="设置界面：农历 / Lunar calendar 四项开关" width="720"><br>
  <sub>设置界面：农历四项开关与原版设置并列，改动即时生效</sub>
</p>

## 二、项目结构

```
cinnamon-lunar-calendar/
├── README.md
├── LICENSE                            # GPL-2.0 完整文本（fork 自 Cinnamon，须继承 GPL）
├── install.sh                         # 安装 / 卸载 / 重启 Cinnamon / 替换原版日历
├── screenshots/                       # README 演示截图
│   ├── calendar-popup.png             # 弹出日历（农历 / 节日 / 节气）
│   ├── panel-tooltip.png              # 面板时间悬浮提示
│   └── settings.png                   # 设置界面（农历四项开关）
├── files/
│   └── lunar-calendar@xueke/         # 小工具本体（Cinnamon Spices 约定目录结构）
│       ├── metadata.json              # UUID、名称
│       ├── applet.js                  # fork 自原版：头部农历行、悬浮提示、面板农历
│       ├── calendar.js                # fork 自原版：日期格内渲染 农历/节日/节气 两行内容
│       ├── eventView.js               # 原版未改动的日程事件视图
│       ├── lunar.js                   # 农历工具入口（组装核心与数据，导出顶层函数）
│       ├── lunar-core.js              # 纯 JS 农历核心算法（无环境依赖，Node 可直接测试）
│       ├── lunar-data.js              # 生成的数据表（1900-2100 农历位表 + 节气表，约 13 KB）
│       ├── settings-schema.json       # 设置界面定义（原版键 + 农历四项）
│       ├── stylesheet.css             # 农历子行 / 节日红 / 节气青 样式
│       └── LICENSE                    # fork 与数据来源声明
└── tools/
    ├── gen-data.js                    # 数据生成 + 全量校验（自动下载权威库）
    └── test-cinnamon-require.js       # 模拟 Cinnamon 模块加载语义的回归测试
```

`files/<uuid>/` 这层嵌套是 Cinnamon Spices（官方小程序仓库）的约定结构，方便日后直接
提交到 [cinnamon-spices-applets](https://github.com/linuxmint/cinnamon-spices-applets)。

## 三、安装

```bash
git clone https://github.com/xueke114/cinnamon-lunar-calendar.git
cd cinnamon-lunar-calendar
./install.sh install
```

脚本做的事就一件：把 `files/lunar-calendar@xueke/` 拷到
`~/.local/share/cinnamon/applets/lunar-calendar@xueke/`。

然后任选其一：

1. **自动替换原版日历**（推荐，位置保持不变，即时生效）：

   ```bash
   ./install.sh replace-calendar
   ```

2. **手动添加**：重启 Cinnamon（`Alt+F2` → `r`，或 `./install.sh reload`），打开
   **系统设置 → 小程序 → 手动安装**，找到 **Calendar (Lunar 中文日历)** 添加到面板。

### 卸载

```bash
./install.sh uninstall
```

（先在系统设置里把它从面板移除，再执行卸载更干净。）

## 四、实现说明

**与原版的差异**：fork 基线为
[Cinnamon 6.6.9](https://github.com/linuxmint/cinnamon/tree/6.6.9/files/usr/share/cinnamon/applets/calendar%40cinnamon.org)
的 `calendar@cinnamon.org`（上游最新代码见
[master](https://github.com/linuxmint/cinnamon/tree/master/files/usr/share/cinnamon/applets/calendar%40cinnamon.org)）。
`applet.js` / `calendar.js` / `settings-schema.json` 在原版基础上做了
最小侵入修改；`eventView.js`（日程事件）与原版逐字节一致。原版的"显示事件、周数、自定义时间
格式、快捷键"等功能全部可用，跟进上游更新时以 6.6.9 为基准做 diff 即可。

**农历算法**（`lunar-core.js`）：经典的位表压缩方案。每个农历年一个整数：低 4 位是闰月
月份，其余位按月序标记每月 30/29 天。运行时以 1900-01-31（庚子年正月初一）为基准做
天数偏移推算，毫秒级完成。干支年与生肖由 `（年-4）% 10 / % 12` 推出。

**节气算法**：不使用常见的"通式寿星公式"（部分年份会差一天），而是直接用
[lunar-javascript](https://github.com/6tail/lunar-javascript)（6tail，MIT）内置的
**ShouXingUtil 天文算法**（太阳视黄经 15° 整倍数时刻，含章动与光行差修正）预算出
1900-2100 每年 24 个节气的公历日，压成 48 个 hex 字符/年。换算时刻按北京时间（UTC+8）
取日。

**数据可信度**（`tools/gen-data.js` 自动执行）：

- 农历：对 1900–2100 **每一个农历年的每一天**（共 73,412 天）与权威库逐日比对，0 差异；
- 春节：33 个年份的公认公历日期（如 2026-02-17）锚点校验；
- 闰月：1995/1998/2001/2004/2006/2009/2012/2014/2017/2020/2023/2025 年锚点校验；
- 节气：19 个公认日期锚点（含 2025-02-03 立春这类特殊年份）；
- 节日：春节/端午/中秋/重阳/除夕/国庆抽样锚点。

**为什么节日优先于节气显示**：清明既是节气又是节日，显示为红色的"清明节"；其余节气
让位于同日节日。

**Cinnamon 模块加载**：Cinnamon 6 的 `require()` 会把文件里所有顶层
`const/class/function` 自动挂到 `module.exports`（见 `js/misc/fileUtils.js`）。本项目
`lunar.js` 顶部 `const LUNAR_DATA = require('./lunar-data')` 在 Cinnamon 和 Node 里
行为一致，因此核心算法**可以在 Node 里直接做单元测试**，不用反复重启 Cinnamon。

## 五、开发与调试

改完代码后重新安装并重载：

```bash
./install.sh install && ./install.sh reload
```

看错误日志：`Alt+F2` → `lg` 打开 Melange；或 `tail -f ~/.xsession-errors`。
代码里用 `global.log()` / `global.logError()` 打日志。

不重启 Cinnamon 的快速回归：

```bash
node --check files/lunar-calendar@xueke/applet.js   # 语法自查
node tools/test-cinnamon-require.js                 # 模块导出语义 + 锚点回归
```

改动了算法或想重新生成数据表（会自动下载权威库到 `tools/.cache/` 并跑全量校验）：

```bash
node tools/gen-data.js
```

校验不过会直接退出非零，不会写出坏数据。

## 六、许可证

GPL-2.0-or-later（见根目录 LICENSE）。

- `applet.js` / `calendar.js` / `eventView.js` fork 自 Cinnamon 官方内置的
  [`calendar@cinnamon.org`](https://github.com/linuxmint/cinnamon/tree/6.6.9/files/usr/share/cinnamon/applets/calendar%40cinnamon.org)
  （**v6.6.9** 基线，GPL-2.0-or-later）；
- `lunar-data.js` 数据表由 [lunar-javascript](https://github.com/6tail/lunar-javascript)
  （MIT License）生成，生成脚本随仓库发布。

本项目 distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR
PURPOSE. See the GNU General Public License for more details.
