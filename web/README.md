# Kana Master

한국어 사용자를 위한 일본어 가나 학습 앱입니다. 밝은 연회색과 세이지 그린을 기본으로 사용하며, 모든 학습 기록은 기기 브라우저 또는 앱의 IndexedDB에 저장됩니다.

## 웹에서 실행

KanaPop 폴더에서 Node.js 24와 npm으로 실행하세요.

```powershell
cd web
npm ci
npm run dev
```

Vite가 출력한 주소를 브라우저에서 엽니다. npm이 설치되지 않은 이 작업 환경에서는 `pnpm.cmd dlx npm@11 ci`, `pnpm.cmd dlx npm@11 run dev`를 사용했습니다. Windows 실행 정책이 npm PowerShell 스크립트를 막으면 `npm.cmd`를 사용할 수 있습니다.

| 기능 | 화면 |
| --- | --- |
| 기본 92자와 확장 119자, 일본어 음성, 획순 연습 진입 | 문자표 |
| 히라가나·가타카나·단어·문장, 단어장 12개 주제 목록과 검색, 발음, 예문, 모르는 카드 반복 | 암기 카드 |
| 스와이프 카드, 객관식·듣기, 발음 직접 입력, 문자 변환, 종합 학습 | 학습 |
| 단어장 카테고리별 암기·게임 통계, 오늘의 가나 복습, 오답 노트, 능력별 숙련도 | 복습·통계 |
| 단어장 뜻 맞히기·짝 맞추기, 가나 기억력 게임, 60초 스피드 퀴즈, 유사 문자 | 게임 |
| 획순 재생, 따라 쓰기·직접 쓰기, 기초 단어 12개 | 쓰기 연습·단어 읽기 |
| 테마, 글꼴, 속도, 음성, 하루 목표, 백업·복원 | 설정 |

웹은 브라우저의 일본어 음성을, Android는 시스템 일본어 TTS를 사용합니다. 일본어 음성을 사용할 수 없으면 이유를 표시하고 듣기 문제를 건너뛸 수 있습니다. 쓰기는 필기 모양을 겹쳐 보고 스스로 비교합니다. 일본어 발음을 포함한 음성 기능의 오프라인 지원 여부는 설치된 음성 엔진에 따라 달라집니다.

## Android APK

`android/app/build/outputs/apk/debug/app-debug.apk`는 테스트 설치용 APK입니다. 설치에 필요한 최소 버전은 Android 8.0(API 26)이며, 최신 Android System WebView를 권장합니다. 현재 앱 ID는 `com.kanamaster.app`입니다.

```powershell
npm run android:apk
```

명령은 웹 빌드, Capacitor 동기화, 디버그 APK 빌드를 차례로 실행합니다. Android Studio, JDK 21 이상, Android SDK API 37이 필요합니다. 스크립트는 표준 Windows 설치 경로를 먼저 활용하며, 다른 위치를 사용한다면 `JAVA_HOME`과 `ANDROID_HOME`을 지정하세요. 에뮬레이터나 연결한 기기에 설치할 때는 다음 명령을 쓸 수 있습니다.

```powershell
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## PWA 및 호스팅

`npm run build`로 생성한 `dist/`를 서빙합니다. `npm run preview`의 localhost 주소 또는 HTTPS에서 처음 한 번 온라인으로 접속해 캐시 설치를 마치면 앱을 오프라인으로 열 수 있습니다. 지원하는 브라우저의 설치 메뉴에서 홈 화면에 추가하세요. 앱이 열려 있을 때 새 버전이 내려오면 열린 앱 탭을 모두 닫은 뒤 다시 열어 적용합니다.

Cloudflare Pages 구성은 프로젝트 루트 `web`, 빌드 명령 `npm run build`, 배포 디렉터리 `dist`입니다. 단일 페이지 앱 라우팅을 사용하고 `public/_headers`의 캐시 규칙이 빌드에 포함됩니다. 공개 배포에 사용할 계정과 URL은 별도입니다. [Cloudflare Pages 빌드 설정](https://developers.cloudflare.com/pages/configuration/build-configuration/)

## 검사 및 변경 이력

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

[개발 명세서](docs/PLAN.md) · [진행 현황과 검증 결과](docs/PROGRESS.md) · [변경 내역](docs/CHANGELOG.md) · [자산 출처 및 라이선스](public/ASSET-CREDITS.txt)
