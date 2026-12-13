#!/usr/bin/env bash
# Constrói o APK só com o SDK Android, sem Gradle:
#   aapt2 compile/link → javac → d8 → junta classes.dex → zipalign → apksigner
# Requisitos: JDK 17 (Temurin), SDK com build-tools 34.0.0 e platforms;android-34.
# Uso: ENDERECO=<endereço do portátil>:3000 bash build.sh → out/arlekin.apk (assinado com a chave de debug ~/.android/debug.keystore)
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK_ROOT:-$LOCALAPPDATA/Android/Sdk}"
BT="$SDK/build-tools/34.0.0"
PLAT="$SDK/platforms/android-34/android.jar"
if [ -z "${JAVA_HOME:-}" ]; then
    # Temurin instalado pelo winget, ou o zip portátil em %LOCALAPPDATA%\Programs\jdk-17 (caminhos POSIX para o PATH do Git Bash)
    for c in "/c/Program Files/Eclipse Adoptium/jdk-17"* "$(cygpath -u "$LOCALAPPDATA")/Programs/jdk-17"; do
        if [ -x "$c/bin/java.exe" ]; then JAVA_HOME="$c"; break; fi
    done
fi
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
KS="$HOME/.android/debug.keystore"
OUT="$AQUI/out"
VC="${VERSION_CODE:-2}"
VN="${VERSION_NAME:-1.1}"

win() { cygpath -w "$1"; }

echo "== JDK: $(java -version 2>&1 | head -1)"
echo "== SDK: $SDK"
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

# O endereço do portátil do barco com que a aplicação arranca à primeira (muda-se depois no telemóvel).
# Vem de fora (ENDERECO=... bash build.sh) e vai só para out/, que não se grava no repositório.
cp -r "$AQUI/res" "$OUT/res"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="endereco_inicial">%s</string>\n</resources>\n' "${ENDERECO:-}" > "$OUT/res/values/endereco.xml"

echo "== aapt2 compile"
"$BT/aapt2.exe" compile --dir "$(win "$OUT/res")" -o "$(win "$OUT/res.zip")"

echo "== aapt2 link"
"$BT/aapt2.exe" link -o "$(win "$OUT/base.apk")" -I "$(win "$PLAT")" \
    --manifest "$(win "$AQUI/AndroidManifest.xml")" \
    --java "$(win "$OUT/gen")" --min-sdk-version 26 --target-sdk-version 34 \
    --replace-version --version-code "$VC" --version-name "$VN" "$(win "$OUT/res.zip")"

echo "== javac"
find "$AQUI/src" "$OUT/gen" -name '*.java' | while read -r f; do win "$f"; done > "$OUT/fontes.txt"
javac --release 11 -encoding UTF-8 -Xlint:deprecation -d "$(win "$OUT/classes")" -cp "$(win "$PLAT")" @"$(win "$OUT/fontes.txt")"

echo "== d8"
(cd "$OUT/classes" && jar cf ../classes.jar .)
"$BT/d8.bat" --release --min-api 26 --lib "$(win "$PLAT")" --output "$(win "$OUT/dex")" "$(win "$OUT/classes.jar")"

echo "== classes.dex para dentro do APK"
cp "$OUT/base.apk" "$OUT/semalinhar.apk"
python - "$OUT/semalinhar.apk" "$OUT/dex/classes.dex" <<'EOF'
import sys, zipfile
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, 'a', compression=zipfile.ZIP_DEFLATED) as z:
    z.write(dex, 'classes.dex')
EOF

echo "== zipalign"
"$BT/zipalign.exe" -f -p 4 "$(win "$OUT/semalinhar.apk")" "$(win "$OUT/alinhado.apk")"

if [ ! -f "$KS" ]; then
    echo "== a criar chave de debug em $KS"
    mkdir -p "$HOME/.android"
    keytool -genkeypair -v -keystore "$(win "$KS")" -storepass android -alias androiddebugkey -keypass android \
        -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi

echo "== apksigner"
"$BT/apksigner.bat" sign --ks "$(win "$KS")" --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias androiddebugkey --out "$(win "$OUT/arlekin.apk")" "$(win "$OUT/alinhado.apk")"
"$BT/apksigner.bat" verify --print-certs "$(win "$OUT/arlekin.apk")" | head -3
ls -la "$OUT/arlekin.apk"
echo "== APK pronto: $OUT/arlekin.apk"
