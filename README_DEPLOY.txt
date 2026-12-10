======================================================================
PC Dealer - 라이브 시세 피드 공개 저장소(pc-dealer-feed) 배포 3단계 안내
======================================================================

게임 본체 소스 코드는 비공개로 유지하고, 이 폴더(feed_repo_export)의
내용만 별도의 공개 GitHub 저장소(예: pc-dealer-feed)로 올려서
무료 Gemini API로 하루 2회(한국시간 오전 9시 / 오후 9시) 시세 피드를
자동 갱신하는 구조입니다.

[1단계] 공개 저장소(pc-dealer-feed) 생성 및 푸시
1. GitHub에서 새 공개(Public) 저장소 `pc-dealer-feed` 를 생성합니다.
   (중요: Private 저장소는 Raw URL 접근이 막히므로 반드시 Public)
2. 아래 명령어로 `feed_repo_export` 폴더 내용만 푸시합니다:
   cd G:\pc-dealer\feed_repo_export
   git init -b main
   git add .
   git commit -m "init: pc-dealer live feed"
   git remote add origin https://github.com/<본인_GitHub_ID>/pc-dealer-feed.git
   git push -u origin main

[2단계] GEMINI_API_KEY 등록 및 Actions 수동 1회 테스트
1. GitHub `pc-dealer-feed` 저장소 → Settings → Secrets and variables → Actions
2. Repository secrets → `New repository secret`:
   - Name: GEMINI_API_KEY
   - Secret: Google AI Studio 에서 발급받은 무료 Gemini API 키
   (선택) Variables 탭에 `GEMINI_MODEL` 변수를 추가해 모델을 바꿀 수 있습니다.
   (미설정 시 1순위 `gemini-4-hydrogen`, 실패 시 `gemini-3.5-flash-lite` 자동 폴백)
3. 저장소 상단 Actions 탭 → `Update PC Dealer Live Feed` 클릭 →
   우측 `Run workflow` 버튼으로 수동 1회 실행 후 `live_feed.json` 커밋 확인!

[3단계] 앱에 Raw URL 연결 및 APK 빌드
1. `G:\pc-dealer\src\services\liveFeedService.ts` 최상단의 `LIVE_FEED_URL` 을
   아래 형식으로 수정합니다:
   https://raw.githubusercontent.com/<본인_GitHub_ID>/pc-dealer-feed/main/live_feed.json
2. 수정 후 `npx tsc --noEmit` 통과 확인 뒤 Android Release APK를 다시 빌드하면,
   와이파이 연결 시 자동 동기화되고 비행기 모드에서는 `AsyncStorage` 오프라인
   캐시(`pc_dealer_live_feed_v1`)로 끊김 없이 동작합니다.
