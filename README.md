# Kana Master

한국어 사용자를 위한 일본어 학습 앱입니다. 히라가나·가타카나 기본 92자부터 단어 암기, 듣기, 획순 연습까지 할 수 있습니다. 학습 기록은 사용하는 브라우저나 Android 앱에 저장됩니다.

## 주요 기능

- 히라가나·가타카나 문자표, 일본어 발음 듣기, 획순 따라 쓰기
- 암기 카드의 이전·다음 이동, 응답 정정, 오답 재출제, 자동 재생
- 기초 단어장 216개와 12개 카테고리, 한글·일본어·로마자 검색, 예문과 도쿄식 높낮이
- 단어장 카테고리별 뜻 맞히기·짝 맞추기, 가나 퀴즈와 기억력 게임
- 카테고리별 암기·게임 통계, 가나 복습 일정, 학습 기록 JSON 백업·복원

## 웹에서 실행

저장소 루트에서 Node.js 24와 npm을 사용합니다.

```sh
cd web
npm ci
npm run dev
```

Vite가 출력한 주소를 브라우저에서 열고, **암기 카드 → 기초 일본어 단어장 → 목록 보기**에서 단어장을 확인할 수 있습니다.

## 테스트와 빌드

`web/`에서 실행합니다.

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

웹 빌드는 `web/dist/`에 생성됩니다. Android 디버그 APK는 JDK 21 이상과 Android SDK API 37을 설치한 뒤 같은 폴더에서 `npm run android:apk`로 빌드합니다. APK 경로는 `web/android/app/build/outputs/apk/debug/app-debug.apk`입니다.

## 프로젝트 구성

| 경로 | 역할 |
| --- | --- |
| [web/src](web/src/) | React·TypeScript 앱과 학습 데이터 |
| [web/android](web/android/) | Capacitor Android 프로젝트 |
| [web/docs](web/docs/) | 구현 계획과 변경 내역 |

[상세 실행·배포 안내](web/README.md) · [변경 내역](web/docs/CHANGELOG.md) · [자산 출처와 라이선스](web/public/ASSET-CREDITS.txt)
