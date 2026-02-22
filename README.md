# 📊 Threads 인기글 분석 툴

Threads 게시글의 인기도를 분석하고 인사이트를 제공하는 CLI 도구입니다.

## 기능

- **인기글 분석** — 엔게이지먼트 스코어 기반 랭킹
- **최적 시간대** — 가장 반응 좋은 요일/시간 분석
- **콘텐츠 분석** — 미디어 vs 텍스트, 해시태그 효과
- **트렌드 감지** — 최근 반응 상승/하락 추이
- **JSON 리포트** — 데이터 내보내기

## 설치

```bash
cd threads-analyzer
npm install
npm run build
```

## API 토큰 발급

1. [Meta for Developers](https://developers.facebook.com) 접속
2. 새 앱 생성 → "Threads API" 사용 사례 선택
3. Threads API 설정에서 액세스 토큰 발급
4. 필요 권한: `threads_basic`, `threads_content_publish`, `threads_manage_insights`

```bash
export THREADS_ACCESS_TOKEN=your_token
# 또는 .env 파일 생성
cp .env.example .env
```

## 사용법

```bash
# 전체 분석 리포트
npm run dev -- analyze

# 인기글 TOP 20
npm run dev -- top -n 20

# 키워드 검색
npm run dev -- search "#개발"

# JSON 리포트 내보내기
npm run dev -- export -o report.json

# 프로필 정보
npm run dev -- profile
```

## 엔게이지먼트 스코어

가중치 기반 점수 계산:
- 좋아요 × 1
- 답글 × 3
- 리포스트 × 5
- 인용 × 5
- 공유 × 4

## 프로젝트 구조

```
src/
├── cli.ts        # CLI 진입점
├── api.ts        # Threads API 클라이언트
├── analyzer.ts   # 분석 엔진
└── display.ts    # 터미널 출력 포매터
```
