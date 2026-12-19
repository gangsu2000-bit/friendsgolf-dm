# Friends Golf 球友會 — LINE 웹앱 설치 가이드

회원이 LINE 안에서 바로 여는 웹앱(LIFF)입니다. 앱스토어 등록이 필요 없습니다.

```
회원 LINE ──► LIFF 웹앱 (Vercel, app/ 폴더)
                 │  LINE 로그인 토큰
                 ▼
            Supabase Edge Function (supabase/functions/api)
                 │                    │
                 ▼                    ▼
            Postgres DB          LINE 공식계정 @005viumy 푸시 알림
```

- **비용:** 회원 1,500명 규모에서는 Supabase, Vercel, LINE 모두 무료 플랜으로 충분합니다.
- **푸시 한도:** LINE 푸시 메시지는 무료 플랜 기준 월 200건입니다. 초과하면 공식계정 플랜 업그레이드가 필요합니다.
- **소요 시간:** 처음 한 번 설정에 약 1시간이 걸립니다.

## 0. 먼저 해볼 것 — 데모 모드

`app/config.js`의 두 값이 비어 있으면 서버 없이 **데모 모드**로 동작합니다.
- 데이터는 브라우저(localStorage)에만 저장됩니다.
- 아무 09로 시작하는 10자리 번호로 들어가며, 데모 계정은 관리자 권한을 가집니다.

## 1. Supabase (DB + 서버)

1. https://supabase.com 에서 가입한 뒤 **New project**를 만듭니다. 리전은 **Northeast Asia (Tokyo)** 또는 Singapore를 권장합니다.
2. 왼쪽 메뉴 **SQL Editor**에서 `supabase/migrations/001_init.sql` → `002_manner.sql` 순서로 내용을 붙여넣고 각각 **Run**을 누릅니다.
3. 터미널에서 Supabase CLI로 함수를 배포합니다. CLI 설치: https://supabase.com/docs/guides/cli
   ```bash
   supabase login
   supabase link --project-ref <프로젝트ID>
   supabase secrets set LINE_LOGIN_CHANNEL_ID=<2단계 Channel ID> \
                        LINE_MESSAGING_TOKEN=<2단계 Channel access token> \
                        APP_URL=https://liff.line.me/<LIFF ID> \
                        ALLOWED_ORIGIN=https://<vercel 주소>
   supabase functions deploy api --no-verify-jwt
   ```
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`는 Supabase가 자동으로 넣어 주므로 설정하지 않습니다.
   - 배포가 끝나면 함수 주소 `https://<프로젝트ID>.supabase.co/functions/v1/api`를 메모해 둡니다.

> 보안: DB의 모든 테이블은 RLS가 켜져 있고 정책이 없습니다. 브라우저에서는 DB에 직접 접근할 수 없고, 반드시 Edge Function이 LINE 토큰을 검증한 뒤에만 읽고 씁니다. service role 키는 절대 `config.js`나 깃에 넣지 마세요.

## 2. LINE Developers

https://developers.line.biz/console/ 에서 진행합니다. 공식계정과 같은 Provider를 사용하세요.

**A. Messaging API 채널** — 푸시 알림용

1. 기존 공식계정 **@005viumy**를 연결합니다. LINE Official Account Manager → 설정 → Messaging API → 사용.
2. Messaging API 탭에서 **Channel access token (long-lived)**을 발급합니다. 이 값이 `LINE_MESSAGING_TOKEN`입니다.

**B. LINE Login 채널** — 회원 로그인 + LIFF

1. 같은 Provider 아래에서 **Create a new channel**을 누르고 **LINE Login**을 선택합니다.
2. Basic settings의 **Channel ID**가 `LINE_LOGIN_CHANNEL_ID`입니다.
3. **Linked LINE Official Account**에 @005viumy를 연결합니다. 친구 추가가 되어 있어야 푸시가 갑니다.
4. **LIFF** 탭에서 **Add**를 누르고 다음과 같이 설정합니다.
   - Size: **Full**
   - Endpoint URL: 3단계의 Vercel 주소 (예: `https://friendsgolf-club.vercel.app`)
   - Scopes: **openid**, **profile**
   - Add friend option: **On (Aggressive)** — 처음 들어올 때 공식계정 친구 추가를 유도합니다.
   - 생성된 **LIFF ID**(예: `2001234567-AbCdEfGh`)를 메모합니다.
5. 채널을 **Published** 상태로 바꿉니다. Developing 상태에서는 테스터만 로그인할 수 있습니다.

## 3. Vercel (웹앱 호스팅)

1. https://vercel.com 에서 GitHub로 로그인한 뒤 **Add New → Project**에서 이 저장소를 선택합니다.
2. **Root Directory**를 `app`으로 설정하고, Framework는 **Other**로 둔 채 Deploy합니다.
3. `app/config.js`를 다음과 같이 채워 커밋하면 자동으로 재배포됩니다.
   ```js
   window.FG_CONFIG = {
     LIFF_ID: '2001234567-AbCdEfGh',
     API_URL: 'https://<프로젝트ID>.supabase.co/functions/v1/api'
   };
   ```
   이 두 값은 공개되어도 괜찮습니다. 비밀키가 아닙니다.

## 4. 회원 명단 넣기 (17fit)

명단에 있는 휴대폰 번호만 가입할 수 있습니다. 회원은 처음 한 번 번호를 입력하면 LINE 계정과 연결되고, 이후에는 자동으로 로그인됩니다.

1. **첫 관리자 지정:** 먼저 본인이 웹앱에 들어갈 수 있어야 하므로 Supabase SQL Editor에서 실행합니다.
   ```sql
   insert into members (phone, name, is_admin) values ('09xxxxxxxx', '사장님 이름', true);
   ```
2. LINE에서 `https://liff.line.me/<LIFF ID>`를 열고 위 번호로 인증합니다.
3. **我的 → 店家管理**에서 17fit에서 내보낸 엑셀의 **手機, 姓名** 두 열을 복사해 붙여넣고 匯入을 누릅니다.
   - 이미 있는 번호는 이름만 갱신되므로 여러 번 올려도 안전합니다.
4. 같은 화면에서 회원별 **모의기(시뮬레이터) 평균타수**를 입력하면 칸을 벗어날 때 저장됩니다.
5. 관리자를 더 지정하려면 SQL을 사용합니다: `update members set is_admin = true where phone = '09xxxxxxxx';`

## 5. 오픈 후 홍보

- LINE 공식계정 **리치메뉴**에 `https://liff.line.me/<LIFF ID>` 버튼을 추가합니다.
- 매장 카운터에 QR코드(같은 주소)를 비치합니다.
- 회원이 球局을 만들고 **分享到 LINE**을 누르면 단톡방에 링크가 공유됩니다. 링크를 누른 회원에게는 해당 球局이 바로 열립니다.

## 매너온도(球品溫度) 정책

36.5°에서 시작하고, 범위는 0~99.9°입니다.

| 상황 | 변동 |
|---|---|
| 球局 한 번 완주 (노쇼 신고 없음) | +0.5 |
| 같은 조 회원의 好評 (라운드 후 7일 이내, 1인 1회) | +0.2 |
| 참가 확정 후 티오프 48시간 이내 이탈 | −3 |
| 주최자가 티오프 48시간 이내 球局 취소 | −3 |
| 노쇼 (주최자가 라운드 후 3일 이내 신고) | −5, 해당 라운드 완주 점수 회수 |

- **30° 미만:** 신청과 球局 만들기가 정지됩니다. 매장에서 확인한 뒤 店家管理 회원표의 「溫度」 칸에서 값을 수정하면 풀립니다.
- **감점 없음:** 48시간 전 이탈, 신청 대기 중 취소, 거절당한 경우는 감점하지 않습니다.
- **기록:** 모든 변동은 `manner_log` 테이블에 남습니다. 오신고 등은 관리자가 수정합니다.

## 알림이 가는 경우 (LINE 푸시)

| 상황 | 받는 사람 |
|---|---|
| 누군가 내 球局에 신청 | 주최자 |
| 주최자가 수락/거절 | 신청자 |
| 참가자가 球局에서 나감 | 주최자 |
| 주최자가 球局 취소 | 참가 확정된 회원 전원 |
| 활동(이벤트) 신청 | 신청자 본인(확인 메시지) |
| 노쇼 신고 | 신고된 회원 |

## 파일 구조

| 경로 | 내용 |
|---|---|
| `app/index.html`, `app.js`, `style.css` | 웹앱 화면 |
| `app/config.js` | LIFF ID / API 주소 (비어 있으면 데모 모드) |
| `app/courses.js` | 대만 전국 55개 운영 중 골프장(군 골프장 제외), 지역·현별 분류 |
| `app/mock.js` | 데모 모드용 가짜 서버 |
| `supabase/migrations/001_init.sql` | DB 테이블 |
| `supabase/migrations/002_manner.sql` | 매너온도(球品溫度) 기록·계산 |
| `supabase/functions/api/index.ts` | 서버 API (LINE 토큰 검증, 푸시 알림) |
