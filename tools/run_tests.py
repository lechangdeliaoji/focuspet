#!/usr/bin/env python3
"""番茄宠物 —— 网页侧回归测试一键跑。

把 tools/_test.html 的跑法固化成命令：起一个 headless 浏览器打开测试页，等页面把结果写进
<pre id="out"> 后再抓下来，统计「ok / FAIL」并给出退出码（0 全过，1 有失败）。

    python tools/run_tests.py

只用 Python 3 标准库，不联网、不下载任何依赖。浏览器默认自动找本机的
Chrome / Edge / Chromium，也可以用环境变量指定：

    FOCUSPET_BROWSER="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"

测试页本身仍然可以手动双击 tools/_test.html 打开（Chrome 需要允许本地文件互访：
--allow-file-access-from-files），脚本会自己带这个参数。
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_PAGE = os.path.join(ROOT, "tools", "_test.html")

# 页面收尾时会写这一行；等不到就说明测试没跑完（崩了 / 被拦了 / 太慢）
SUMMARY_RE = re.compile(r"SUMMARY \| pass=(\d+) fail=(\d+)")
OUT_RE = re.compile(r'<pre id="out">(.*?)</pre>', re.S)
# 结果出现前先等这么久，给 iframe 里的 boot 与各段 await 留时间（虚拟时间会加速，余量足够）
VIRTUAL_BUDGET_MS = 30000
WAIT_SECONDS = 120

CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
]
WHICH = ["chrome", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
         "msedge", "microsoft-edge"]


def find_browser():
    env = os.environ.get("FOCUSPET_BROWSER")
    if env:
        if os.path.isfile(env):
            return env
        found = shutil.which(env)
        if found:
            return found
        sys.exit("FOCUSPET_BROWSER 指向的浏览器不存在：%s" % env)
    for p in CANDIDATES:
        if p and os.path.isfile(p):
            return p
    for name in WHICH:
        found = shutil.which(name)
        if found:
            return found
    sys.exit("找不到 Chrome / Edge / Chromium。请安装一个，或用 FOCUSPET_BROWSER 指定浏览器路径。")


def page_url():
    # 统一成 file:///D:/... 形式：Windows 下 pathlib 的 as_uri 会正确处理盘符
    try:
        from pathlib import Path
        return Path(TEST_PAGE).as_uri()
    except Exception:
        return "file://" + TEST_PAGE.replace(os.sep, "/")


def kill_tree(proc):
    if proc.poll() is not None:
        return
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            proc.terminate()
    except Exception:
        pass
    try:
        proc.wait(timeout=10)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def dump(prefer_new_headless, out_path, profile_dir):
    args = [find_browser(),
            "--headless=new" if prefer_new_headless else "--headless",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-extensions",
            "--mute-audio",
            # 测试页用 iframe 读 ../index.html：不加这个参数 file:// 之间算跨域
            "--allow-file-access-from-files",
            "--user-data-dir=" + profile_dir,
            "--virtual-time-budget=%d" % VIRTUAL_BUDGET_MS,
            "--dump-dom",
            page_url()]
    with open(out_path, "wb") as sink:
        proc = subprocess.Popen(args, stdout=sink, stderr=subprocess.DEVNULL,
                                stdin=subprocess.DEVNULL)
        deadline = time.time() + WAIT_SECONDS
        html = ""
        try:
            while time.time() < deadline:
                if proc.poll() is not None:
                    break
                try:
                    with open(out_path, "r", encoding="utf-8", errors="replace") as fh:
                        html = fh.read()
                except OSError:
                    html = ""
                if "<pre id=\"out\">" in html and SUMMARY_RE.search(html):
                    # 结果已经完整落盘，浏览器可能因为页面里的常驻定时器不退出，直接收掉
                    break
                time.sleep(0.3)
        finally:
            kill_tree(proc)
    try:
        with open(out_path, "r", encoding="utf-8", errors="replace") as fh:
            return fh.read()
    except OSError:
        return ""


def parse(html):
    import html as htmllib
    m = OUT_RE.search(html)
    if not m:
        return None
    text = htmllib.unescape(m.group(1))
    return [ln.rstrip() for ln in text.splitlines() if ln.strip()]


def main():
    if not os.path.isfile(TEST_PAGE):
        sys.exit("测试页不存在：%s" % TEST_PAGE)

    tmp = tempfile.mkdtemp(prefix="focuspet-test-")
    out_path = os.path.join(tmp, "dom.html")
    profile = os.path.join(tmp, "profile")

    print("测试页：%s" % TEST_PAGE)
    browser = find_browser()
    print("浏览器：%s" % browser)

    html = dump(True, out_path, profile)
    lines = parse(html)
    if lines is None or not any(SUMMARY_RE.search(l) for l in lines):
        # 老版本 Chrome 不认 --headless=new，换回 --headless 再试一次
        shutil.rmtree(profile, ignore_errors=True)
        html = dump(False, out_path, profile)
        lines = parse(html)

    if lines is None:
        print("❌ 没有抓到测试结果（页面可能没加载起来）。")
        print("调试：%s --headless=new --allow-file-access-from-files \"%s\"" % (browser, page_url()))
        return 1

    fails, summary = [], None
    for ln in lines:
        if ln.startswith("FAIL |") or ln.startswith("FATAL |") or ln.startswith("WINDOW-ERR |"):
            fails.append(ln)
        elif ln.startswith("SUMMARY |"):
            summary = ln

    if summary is None:
        print("❌ 测试没跑完（没有 SUMMARY 行），已输出的最后几条：")
        for ln in lines[-8:]:
            print("   " + ln)
        return 1

    m = SUMMARY_RE.search(summary)
    passed, failed = int(m.group(1)), int(m.group(2))
    print("")
    for ln in lines:
        if ln.startswith("FAIL |") or ln.startswith("FATAL |") or ln.startswith("WINDOW-ERR |"):
            print(ln)
    print("")
    print("通过 %d 项，失败 %d 项（%s）" % (passed, failed, summary))
    if failed or fails:
        print("❌ 回归失败")
        return 1
    print("✅ 全部通过")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
