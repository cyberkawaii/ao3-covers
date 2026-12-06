#!/bin/bash
# Sull'emulatore: installa l'APK e lo apre. Con SEED_MB > 0 lo riempie anche con una libreria grande
# (dati inventati, vedi seed.mjs), lo riapre e aspetta il backup automatico. Fallisce se l'app si chiude da sola.
set -u
PKG=io.github.cyberkawaii.ao3covers
APK=android/app/build/outputs/apk/release/app-release.apk
MB=${SEED_MB:-150}
DIR="/sdcard/Documents/AO3 Covers/Backup"

pid() { adb shell pidof "$PKG" | tr -d '\r'; }
report() {
  adb logcat -d > logcat.txt
  echo "----- logcat (errors) -----"
  grep -E "FATAL EXCEPTION|OutOfMemory|AndroidRuntime|has died|Render process|Capacitor/Console|Capacitor/Plugin|E Capacitor" logcat.txt | tail -80
  grep -A40 "FATAL EXCEPTION" logcat.txt | head -120
}

adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 20
P=$(pid)
echo "Process after opening: '$P'"
if [ -z "$P" ]; then echo "RESULT: the app closed right after opening"; report; exit 1; fi

# SEED_MB=0: basta che si apra e resti aperta (la prova fatta prima di ogni versione)
if [ "$MB" = "0" ]; then
  sleep 15
  [ -n "$(pid)" ] || { echo "RESULT: the app closed by itself after opening"; report; exit 1; }
  echo "RESULT: OK, the app opens and stays open"
  report
  exit 0
fi

SOCK=$(adb shell cat /proc/net/unix | grep -o "webview_devtools_remote_$P" | head -1)
echo "DevTools socket: '$SOCK'"
adb forward tcp:9222 "localabstract:$SOCK"
node .github/emulator/seed.mjs "$MB" || { echo "RESULT: could not fill the app"; report; exit 1; }

# il backup deve arrivare almeno a questa grandezza (le foto diventano testo: circa 4/3)
WANT=$(( MB * 1048576 * 13 / 10 ))
for i in $(seq 1 60); do
  sleep 5
  if [ -z "$(pid)" ]; then echo "RESULT: the app closed by itself $((i * 5)) s after reopening"; report; exit 1; fi
  SIZE=$(adb shell "stat -c %s \"$DIR\"/ao3-covers-backup-*.json 2>/dev/null" | tr -d '\r' | head -1)
  echo "$((i * 5)) s: backup size ${SIZE:-none}"
  if [ -n "$SIZE" ] && [ "$SIZE" -ge "$WANT" ]; then
    sleep 5
    adb shell ls -l "$DIR/"
    [ -n "$(pid)" ] || { echo "RESULT: the app closed by itself after the backup"; report; exit 1; }
    echo "RESULT: OK, the app is still open and the backup is complete"
    report
    exit 0
  fi
done
echo "RESULT: the backup did not finish in 5 minutes"
report
exit 1
