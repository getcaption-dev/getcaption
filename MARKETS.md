# GetCaption 2.0 · 현지화 개발 기록

## 실행

- 별도 작업 폴더 getcaption-v2, 브랜치 feature/getcaption-v2. 보관함 30c71a0과 로그인 복귀 처리 7027a83을 통합했다. 운영 환경변수는 사용하지 않았다.
- npm run preview로 상위 폴더에 GetCaption-V2-Preview.html을 생성한다. 브라우저에서 파일을 열고 Translate for local markets를 선택한다. 앱에서 생성한 결과는 Localize를 누르면 원래 상품 정보를 불러온다. 기존 광고 문구 9개를 그대로 번역하는 기능은 아니다.
- 예시 상품 3개에 준비한 번역을 확인하거나 Clear brief로 입력을 비운다. 원문 언어와 판매 국가를 고른 뒤 상품명, 특징, 고객층, 카테고리를 입력한다. 원문이나 판매 국가를 바꾸면 번역 편집이 초기화된다.
- Shopify, Etsy, Instagram, TikTok, 검색용 문구와 지역별 상품 등록 초안이 제공된다. 지역별 기본 채널은 한국 네이버 스마트스토어, 일본 라쿠텐, 그 외 미국·독일·프랑스·스페인은 Amazon이다. 채널을 끄면 CSV에서도 제외된다. 번역은 보관함에 자동 저장되지 않는다.

## 번역 처리

- 예시는 미리 번역한 데이터다. 같은 언어는 원문을 쓰고, 다른 언어는 직접 입력하거나 지원 환경에서 브라우저 내장 Translator를 사용할 수 있다. 첫 사용에는 언어 팩 다운로드가 필요할 수 있다. [Chrome 번역 API 안내](https://developer.chrome.com/docs/ai/translator-api)
- 서버 AI는 일반 생성 1, 번역 2, 유료 전용 6채널 캠페인 5크레딧을 예약한다. 예약 후 모델 호출이 실패해도 차감된다. 무료는 하루 3크레딧 중 번역 1회까지, 미국과 한국에서 Listing 또는 Instagram 한 채널씩 이용한다. 다른 국가는 예시만 볼 수 있다. 자세한 기준은 BILLING-V2.md를 참조한다.
- 상품명은 원문을 사용한다. 자동 번역은 숫자와 주요 단위가 바뀌면 적용하지 않는다. 모든 단위를 판별하지는 않으며 수동 편집은 사용자가 확인한다. 해시태그는 상품 특징에서 추출한다. [Etsy 태그 한도](https://help.etsy.com/hc/en-us/articles/360000336307-How-to-Use-Tags-to-Get-Found-in-Search?segment=selling)에 맞춰 최대 13개, 태그당 20자까지 제안한다. 실제 플랫폼에 게시하거나 상품 등록 자격과 모든 정책을 검사하지 않는다.

## 검증과 출시 전 과제

npm run preview, npm run build, npm test, npm run test:browser 순서로 확인한다. 브라우저 테스트는 별도 로컬 포트에서 실행할 수 있다. 번역 엔진과 OpenAI 요청은 모의 응답으로 검증했다. 실제 언어 팩과 유료 모델 품질, 국가별 원어민 검수, 정책과 개인정보 안내 보완은 출시 전에 필요하다. 이 작업에서는 운영 도메인, 결제, 광고, 운영 DB를 변경하지 않았다.
