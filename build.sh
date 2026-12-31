#!/usr/bin/env bash
# 番茄宠物 —— 手工构建 APK（aapt2 + javac + d8 + zipalign + apksigner）
#
# 工具链路径全部从环境变量读取，不写死本机位置：
#   ANDROID_SDK_ROOT / ANDROID_HOME  Android SDK 根目录（必填，二者取其一）
#   ANDROID_BUILD_TOOLS              build-tools 目录（可选，默认取 SDK 下版本号最大的）
#   ANDROID_PLATFORM                 平台目录名，如 android-35（可选，默认取 SDK 下版本号最大的）
#   JAVA_HOME                        JDK 根目录（可选，未设置时用 PATH 里的 java/javac/keytool）
#   PYTHON                           Python 3 可执行文件（可选，默认 python3，其次 python）
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$ROOT/android"
OUT="$ROOT/build"
ASSETS="$SRC/assets"
# 产物文件名：默认 FocusPet-v1.1.apk；出带日期标识的包时可以 APK_NAME=FocusPet-v1.1-20261231.apk bash build.sh
APK_NAME="${APK_NAME:-FocusPet-v1.1.apk}"
# 产物目录：默认仓库根目录；做打包验证时可以 APK_DIR=/tmp/xxx bash build.sh，避免覆盖仓库里的 APK
APK_DIR="${APK_DIR:-$ROOT}"
KS="$SRC/debug.keystore"

step() { printf '\n\033[1;36m== %s ==\033[0m\n' "$1"; }
die() { printf '\n\033[1;31m❌ %s\033[0m\n' "$*" >&2; exit 1; }
# Windows 下的工具带 .exe 后缀，其他平台没有
pick() { if [ -f "$1.exe" ]; then printf '%s' "$1.exe"; else printf '%s' "$1"; fi; }
latest() { ls -1 "$1" 2>/dev/null | sort -V | tail -1; }

step "0. 环境检查"

# ---------- Android SDK ----------
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
[ -n "$SDK" ] || die "未设置 Android SDK：请先把环境变量 ANDROID_SDK_ROOT（或 ANDROID_HOME）指向 SDK 根目录，例如 export ANDROID_SDK_ROOT=\"\$HOME/Android/Sdk\"，再重新运行 bash build.sh。"
[ -d "$SDK" ] || die "ANDROID_SDK_ROOT 指向的目录不存在：$SDK"

if [ -n "${ANDROID_BUILD_TOOLS:-}" ]; then
  BT="$ANDROID_BUILD_TOOLS"
else
  BT_VER="$(latest "$SDK/build-tools" || true)"
  [ -n "$BT_VER" ] || die "在 $SDK/build-tools 下没有找到任何 build-tools，请先用 sdkmanager 安装（或设置 ANDROID_BUILD_TOOLS 指向具体版本目录）。"
  BT="$SDK/build-tools/$BT_VER"
fi
[ -d "$BT" ] || die "build-tools 目录不存在：$BT"

PLATFORM_VER="${ANDROID_PLATFORM:-$(latest "$SDK/platforms" || true)}"
[ -n "$PLATFORM_VER" ] || die "在 $SDK/platforms 下没有找到任何平台，请先安装 android-34 或更高（或设置 ANDROID_PLATFORM，例如 android-35）。"
PLATFORM="$SDK/platforms/$PLATFORM_VER/android.jar"

# ---------- JDK ----------
if [ -n "${JAVA_HOME:-}" ]; then
  JAVA="$(pick "$JAVA_HOME/bin/java")"
  JAVAC="$(pick "$JAVA_HOME/bin/javac")"
  KEYTOOL="$(pick "$JAVA_HOME/bin/keytool")"
  export PATH="$JAVA_HOME/bin:$PATH"
else
  JAVA="java"; JAVAC="javac"; KEYTOOL="keytool"
fi

# ---------- Python ----------
if [ -n "${PYTHON:-}" ]; then
  PY="$PYTHON"
elif command -v python3 >/dev/null 2>&1; then
  PY="python3"
elif command -v python >/dev/null 2>&1; then
  PY="python"
else
  die "找不到 Python 3：请安装并加入 PATH，或设置 PYTHON 指向可执行文件。"
fi

AAPT2="$(pick "$BT/aapt2")"
ZIPALIGN="$(pick "$BT/zipalign")"
D8_JAR="$BT/lib/d8.jar"
APKSIGNER_JAR="$BT/lib/apksigner.jar"

for f in "$AAPT2" "$ZIPALIGN" "$D8_JAR" "$APKSIGNER_JAR" "$PLATFORM"; do
  [ -f "$f" ] || die "缺少构建所需文件: $f（请确认 Android SDK 与 build-tools 安装完整）"
done
for c in "$JAVA" "$JAVAC" "$KEYTOOL"; do
  command -v "$c" >/dev/null 2>&1 || die "找不到 $c：请安装 JDK（建议 17+）并设置 JAVA_HOME 或加入 PATH。"
done

echo "SDK: $SDK"
echo "build-tools: $BT"
echo "平台: $PLATFORM"
echo "JDK: $("$JAVA" -version 2>&1 | head -1)"
echo "Python: $("$PY" --version 2>&1)"

step "1. 同步 H5 资源 -> assets/www"
rm -rf "$ASSETS/www"
mkdir -p "$ASSETS/www/icons"
cp "$ROOT/index.html" "$ROOT/styles.css" "$ROOT/i18n.js" "$ROOT/stats.js" "$ROOT/app.js" "$ROOT/pet.js" "$ROOT/manifest.webmanifest" "$ROOT/sw.js" "$ASSETS/www/"
cp "$ROOT/icons/"*.png "$ASSETS/www/icons/"
echo "assets: $(find "$ASSETS" -type f | wc -l) 个文件"

step "2. 清理输出"
rm -rf "$OUT"
mkdir -p "$OUT/res" "$OUT/classes" "$OUT/dex" "$OUT/gen"

step "3. aapt2 compile（资源编译）"
"$AAPT2" compile --dir "$SRC/res" -o "$OUT/res/res.zip"

step "4. aapt2 link（资源链接 + R.java）"
"$AAPT2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$SRC/AndroidManifest.xml" \
  -R "$OUT/res/res.zip" \
  --java "$OUT/gen" \
  --auto-add-overlay
echo "base.apk: $(stat -c%s "$OUT/base.apk") bytes"

step "5. javac 编译 Java 源码"
# javac 是原生 Windows 程序，argfile 内的路径必须是 Windows 形式
find "$SRC/java" "$OUT/gen" -name '*.java' | sed 's|^/\([a-zA-Z]\)/|\U\1:/|' > "$OUT/sources.txt"
echo "源文件: $(wc -l < "$OUT/sources.txt") 个"
set +e
"$JAVAC" -encoding UTF-8 -nowarn \
  -source 8 -target 8 \
  -bootclasspath "$PLATFORM" -classpath "$PLATFORM" \
  -d "$OUT/classes" @"$OUT/sources.txt" > "$OUT/javac.log" 2>&1
JC=$?
set -e
grep -v "bootstrap class path" "$OUT/javac.log" || true
if [ $JC -ne 0 ]; then echo "❌ javac 失败"; exit 1; fi
find "$OUT/classes" -name '*.class' | wc -l | xargs echo "class 文件:"

step "6. d8 转 dex"
"$JAVA" -cp "$D8_JAR" com.android.tools.r8.D8 \
  --release --min-api 24 --lib "$PLATFORM" \
  --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class' | tr '\n' ' ')
ls -la "$OUT/dex/"

step "7. 打包 dex + assets"
"$PY" "$ROOT/tools/pack.py" "$OUT/base.apk" "$OUT/dex/classes.dex" "$ASSETS" "$OUT/unsigned.apk"

step "8. zipalign 4 字节对齐"
"$ZIPALIGN" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

step "9. 生成签名证书（仅首次）"
if [ ! -f "$KS" ]; then
  "$KEYTOOL" -genkeypair -v \
    -keystore "$KS" -storepass focuspet -keypass focuspet \
    -alias focuspet -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=FocusPet, OU=Dev, O=FocusPet, L=Shanghai, ST=Shanghai, C=CN" 2>&1 | tail -3
else
  echo "已存在: $KS"
fi

step "10. apksigner 签名"
mkdir -p "$APK_DIR"
"$JAVA" -jar "$APKSIGNER_JAR" sign \
  --ks "$KS" --ks-pass pass:focuspet --key-pass pass:focuspet \
  --ks-key-alias focuspet \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$APK_DIR/$APK_NAME" "$OUT/aligned.apk"

step "11. 校验"
"$JAVA" -jar "$APKSIGNER_JAR" verify --verbose "$APK_DIR/$APK_NAME" | head -12
echo
echo "✅ 构建完成: $APK_DIR/$APK_NAME"
ls -la "$APK_DIR/$APK_NAME"
