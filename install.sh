#!/usr/bin/env bash
# 安装 / 卸载 农历日历 Cinnamon 小工具
set -euo pipefail

UUID="lunar-calendar@xueke"
ORIGIN_UUID="calendar@cinnamon.org"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/files/$UUID"
DEST="$HOME/.local/share/cinnamon/applets/$UUID"

usage() {
    cat <<EOF
用法: $0 [install|uninstall|reload|replace-calendar]

  install           安装（或覆盖更新）小工具到 $DEST
  uninstall         从 $DEST 删除小工具
  reload            重启 Cinnamon 以加载改动（仅 X11 会话有效）
  replace-calendar  面板上用本工具替换原版日历 calendar@cinnamon.org（保留位置）
EOF
}

do_install() {
    [ -d "$SRC" ] || { echo "错误：找不到源目录 $SRC" >&2; exit 1; }
    mkdir -p "$(dirname "$DEST")"
    rm -rf "$DEST"
    cp -r "$SRC" "$DEST"
    echo "已安装到 $DEST"
    echo "接下来：重启 Cinnamon（Alt+F2 输入 r 回车），然后在"
    echo "  系统设置 → 小程序 → 手动安装 中启用 “Calendar (Lunar 中文日历)”。"
    echo "或直接执行 ./$0 replace-calendar 自动替换原版日历。"
}

do_uninstall() {
    rm -rf "$DEST"
    echo "已删除 $DEST"
}

do_reload() {
    if [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
        echo "Wayland 会话下无法热重启 Cinnamon，请注销后重新登录。" >&2
        exit 1
    fi
    cinnamon --replace > /dev/null 2>&1 &
    echo "已请求重启 Cinnamon。"
}

# 用本工具替换面板上的原版日历（位置保持不变）
do_replace_calendar() {
    python3 - "$UUID" "$ORIGIN_UUID" <<'PYEOF'
import ast, subprocess, sys

uuid, origin = sys.argv[1], sys.argv[2]
raw = subprocess.check_output(
    ["gsettings", "get", "org.cinnamon", "enabled-applets"], text=True).strip()
items = ast.literal_eval(raw)

def uuid_of(entry):
    return entry.split(":")[3]

if any(uuid_of(x) == uuid for x in items):
    print("农历日历已在面板上，无需替换。")
    sys.exit(0)

slot = None
rest = []
for x in items:
    if uuid_of(x) == origin:
        slot = x.rsplit(":", 1)[0]      # panel1:right:11
    else:
        rest.append(x)

if slot is None:
    print("面板上没有找到原版 %s，请通过 系统设置 → 小程序 手动添加。" % origin)
    sys.exit(1)

max_id = max((int(x.rsplit(":", 1)[1]) for x in items if x.rsplit(":", 1)[1].isdigit()), default=0)
rest.append("%s:%d" % (slot, max_id + 1))
subprocess.check_call(
    ["gsettings", "set", "org.cinnamon", "enabled-applets", str(rest)])
print("已用 %s 替换面板上的 %s（Cinnamon 会即时生效）。" % (uuid, origin))
PYEOF
}

case "${1:-install}" in
    install)          do_install ;;
    uninstall)        do_uninstall ;;
    reload)           do_reload ;;
    replace-calendar) do_replace_calendar ;;
    -h|--help)        usage ;;
    *)                usage; exit 1 ;;
esac
