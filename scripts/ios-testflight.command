#!/bin/zsh
# GritSet iOS → App Store Connect 빌드·업로드(TestFlight와 App Store 심사 모두 이 빌드를 쓴다).
# 맥 화면에서 실행한다(Finder 더블클릭 또는 터미널). SSH로는 키체인이 잠겨 서명·Xcode 계정 인증이 안 된다.
# - 서명: 아카이브는 서명 없이(개발용 프로파일은 등록 기기가 필요해 실패) → 업로드(export) 단계에서
#   팀 7RNQN3LPR4 계정으로 App Store 배포 서명을 자동 생성(-allowProvisioningUpdates).
# - 빌드 번호: 인자로 주거나, 없으면 시각(yyMMddHHmm) — 같은 버전 안에서 항상 커진다.
set -euo pipefail
ROOT="${0:A:h:h}"
cd "$ROOT"
BUILD="${1:-$(date +%y%m%d%H%M)}"
OUT="$ROOT/testflight-out/$BUILD"
mkdir -p "$OUT"
echo "GritSet TestFlight build $BUILD → $OUT"

xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$OUT/GritSet.xcarchive" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CURRENT_PROJECT_VERSION="$BUILD" \
  archive > "$OUT/archive.log" 2>&1 || { tail -40 "$OUT/archive.log"; echo "ARCHIVE FAILED — 로그: $OUT/archive.log"; exit 1; }
echo "ARCHIVE OK"

cat > "$OUT/ExportOptions.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>7RNQN3LPR4</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
  <key>testFlightInternalTestingOnly</key><false/>
</dict>
</plist>
PLIST

xcodebuild -exportArchive -archivePath "$OUT/GritSet.xcarchive" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -exportPath "$OUT/export" -allowProvisioningUpdates > "$OUT/upload.log" 2>&1 || { tail -40 "$OUT/upload.log"; echo "UPLOAD FAILED — 로그: $OUT/upload.log"; exit 1; }
tail -5 "$OUT/upload.log"
echo "UPLOAD OK — App Store Connect › TestFlight에서 처리(보통 10~30분)가 끝나면 설치할 수 있어요. 빌드 $BUILD"
