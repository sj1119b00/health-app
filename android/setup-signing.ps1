# FitMate 업로드 키(서명) 생성 스크립트
# 사용자는 비밀번호만 입력하면 됩니다. 비밀번호는 이 PC 안에서만 처리됩니다.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# keytool 찾기 (Adoptium JDK17 우선, 없으면 PATH)
$keytool = "C:\Program Files\Eclipse Adoptium\jdk-17.0.15.6-hotspot\bin\keytool.exe"
if (-not (Test-Path $keytool)) { $keytool = "keytool" }

if (Test-Path "upload-keystore.jks") {
  Write-Host "이미 upload-keystore.jks 가 있습니다. 새로 만들려면 기존 파일을 먼저 지우세요." -ForegroundColor Yellow
  exit 1
}

Write-Host "==== FitMate 업로드 키 생성 ====" -ForegroundColor Cyan
Write-Host "사용할 비밀번호를 정하세요. (절대 잊으면 안 됩니다! 6자 이상)" -ForegroundColor Cyan

$p1 = Read-Host "비밀번호 입력" -AsSecureString
$p2 = Read-Host "비밀번호 다시 입력" -AsSecureString
$pw1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p1))
$pw2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p2))

if ($pw1 -ne $pw2) { Write-Host "비밀번호가 일치하지 않습니다. 다시 실행하세요." -ForegroundColor Red; exit 1 }
if ($pw1.Length -lt 6) { Write-Host "비밀번호는 6자 이상이어야 합니다." -ForegroundColor Red; exit 1 }

Write-Host "키스토어 생성 중..." -ForegroundColor Cyan
& $keytool -genkeypair -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload -storepass $pw1 -keypass $pw1 -dname "CN=lumomate, O=lumomate, L=Seoul, C=KR"

if (-not (Test-Path "upload-keystore.jks")) { Write-Host "키스토어 생성 실패." -ForegroundColor Red; exit 1 }

# keystore.properties 작성 (ASCII 인코딩 — Java가 읽을 수 있게)
@"
storeFile=upload-keystore.jks
storePassword=$pw1
keyAlias=upload
keyPassword=$pw1
"@ | Out-File -FilePath "keystore.properties" -Encoding ASCII

Write-Host ""
Write-Host "완료! 다음 파일이 생성되었습니다:" -ForegroundColor Green
Write-Host "  - upload-keystore.jks  (서명 키)" -ForegroundColor Green
Write-Host "  - keystore.properties  (비밀번호 저장, git 제외됨)" -ForegroundColor Green
Write-Host ""
Write-Host "[중요] upload-keystore.jks 파일과 비밀번호를 안전한 곳에 꼭 백업하세요!" -ForegroundColor Yellow
