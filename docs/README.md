# Documentation Index

`uxml-preview` 문서 색인. 각 문서의 역할과 최신 여부를 구분해서 둔다.

## 1. 사용자·검증 문서 (현재 정본)

| 문서 | 언어 | 역할 |
|---|---|---|
| [accuracy.md](accuracy.md) / [accuracy.en.md](accuracy.en.md) | 한 / 영 | **대외 정확도 수치의 유일한 정본.** 6.7 런타임, 6.3 회귀, 에디터 테마, 텍스트 코호트, 템플릿 코호트를 합산 없이 분리 기록 |
| [supported.md](supported.md) / [supported.en.md](supported.en.md) | 한 / 영 | 지원 컨트롤(15종)·USS 속성(127개)·의사 상태·버전·근거(측정/문서/추론) |
| [api.md](api.md) / [api.en.md](api.en.md) | 한 / 영 | 공개 API 호출 순서, 소유권, 훅 계약, 경고 18종(`reason`, `subject`) 읽는 법 |
| [uss-vs-css.md](uss-vs-css.md) / [uss-vs-css.ko.md](uss-vs-css.ko.md) | 영 / 한 | CSS와 다른 USS 동작 및 놀이터 예제 링크 |
| [static-svg.md](static-svg.md) | 영 | `uxml-preview/svg`(`prepareSvg`) 정적 SVG 검사 계약·제한·6000.7.0f1 측정 절차 |

## 2. 설계·참조 문서

| 문서 | 언어 | 역할 |
|---|---|---|
| [architecture.md](architecture.md) | 한 | 0.9.0 기준 데이터 흐름(7단계 `render()`), 3개 패키지 진입점, `src/` 28파일, 불변식과 호스트 통합 |
| [uss-reference.md](uss-reference.md) | 한 | HTML/CSS → UXML/USS 이식성 등급표(A/B/C/D)와 변환 함정 |

## 3. 살아 있는 장부

| 문서 | 언어 | 역할 |
|---|---|---|
| [progress.md](progress.md) | 한 | 세션별 진행 기록과 설계 결정 기록(append-only) |
| [backlog.md](backlog.md) | 한 | 현재 스코프 밖 이월 항목과 미해결 조사 목록 |

## 4. 동결된 기록 (당시 시점 보존)

| 문서 | 비고 |
|---|---|
| [ROADMAP.md](ROADMAP.md) | v0.1 초기 로드맵(동결) |
| [S1-renderer-capability.md](S1-renderer-capability.md) | 0.1.0 시점 렌더러 역량 기록(동결; 최신 수치는 `accuracy.md`) |
| [visual-check.md](visual-check.md) | 2026-08 대표 화면 1회 육안 대조 기록(동결) |
| `design/0.7.0-design.md`, `design/0.7.0-bundle-A-plan.md`, `design/0.7.0-handoff.md` | 0.7.0 설계·인계 기록 및 비교 스크린샷(`design/0.7.0-*-shots/`) |
