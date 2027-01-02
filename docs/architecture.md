# Architecture

> **0.9.0 기준 (2027-01-02 갱신).** 공개 API 계약의 정본은 [API](api.md) (`dist/*.d.ts`)다.

## 패키지 진입점 (`package.json` `exports`)

세 진입점을 분리해 메인 렌더러를 브라우저 안전하게 유지하고 선택 의존성이 번들을 부풀리지 않게 한다.

| 진입점 | 파일 | 의존성 / 환경 | 역할 |
|---|---|---|---|
| `uxml-preview` | `src/index.ts` | `yoga-layout/load` (WASM), DOM은 `render`에만 필요 | 파싱·직렬화·템플릿 전개·스타일 해석·레이아웃·페인팅·경고 |
| `uxml-preview/svg` | `src/svg.ts` | `saxes` (순수 JS, 파일/DOM 불필요) | 정적 SVG 부분집합 검사, `data:` URL 생성, `whiteOnly` 판정 (`prepareSvg`) |
| `uxml-preview/unity-project` | `src/unity-project/index.ts` | `node:fs/promises`, `node:path` (**Node 전용**) | `.meta` 기반 `buildGuidIndex`, TextCore `.asset`용 `readFontAsset` |

> 참고: `src/unity-project/font-asset.ts`의 `readFontAssetText`와 `KNOWN_FONT_ASSET_FORMATS`는 Node 의존성이 없는 순수 함수지만, 0.9.0 현재 공개 `exports`에는 Node 전용 `./unity-project`만 노출된다(브라우저 안전 재노출은 이슈 #48에서 추적).

## 데이터 흐름

### 1. 파싱·직렬화 (순수, DOM 없음)

`parse(uxml, uss?, { resolveImport })` → `UxmlDocument` → `serialize(doc)`

- 자체 스캐너(`src/parser/uxml.ts`, `src/parser/uss.ts`)를 사용한다. `DOMParser`는 소스 오프셋을 주지 않아 스팬 기반 왕복 보존이 성립하지 않는다.
- 노드마다 `openTag` / `inner` / `closeTag` 스팬을 나눠 기록해, 손대지 않은 입력은 `serialize(parse(x)) === x`로 바이트 단위 보존한다.
- `<Style src="…">`와 USS `@import`는 `resolveImport(url, from)` 훅으로만 읽는다. 상대 import는 `(url, from)` 쌍으로, 루트 고정 URL(`project://…`, `/…`)은 URL만으로 중복 제거한다.
- `<ui:Template src="…">` 선행 수집이 필요한 호스트는 `collectDependencies(source)`로 의존 URL 목록을 얻는다.

### 2. `render(doc, container, options)` — 7단계 파이프라인

```
UxmlDocument (원본 AST, 불변)
   │
   ▼  ① expandTemplates(doc)           src/template/expand.ts
   │     원본과 분리된 파생 트리에 <ui:Instance>, 슬롯(slot / slot-name),
   │     content-container, AttributeOverrides, 스코프 <Style src> 전개
   ▼  ② resolveNamespaces(...)         src/controls/namespace.ts
   │     UXML 네임스페이스/컨트롤 이름 정규화
   ▼  ③ resolveStyles(renderDoc, ...)  src/style/resolve.ts
   │     셀렉터 매칭·우선순위·상속·shorthand 전개·테마 기본값·의사 상태
   ▼  ④ resolveFonts(...)              src/render/fonts.ts
   │     -unity-font-definition → resolveFont() 훅, FaceInfo 매핑
   ▼  ⑤ resolveImages(...)             src/render/images.ts
   │     Image source / --unity-image → resolveAsset() 훅, SvgResult 처리
   ▼  ⑥ layoutDocument(...)            src/layout/yoga.ts
   │     Yoga WASM으로 좌표·컨트롤 파트·gap·aspect-ratio·텍스트 크기 계산
   ▼  ⑦ paint(...)                     src/render/paint.ts
         중첩 DOM 생성, CSS 매핑(gradient/box-shadow/z-index/tint), 경고 병합
```

- `render()`는 동기 호출이다. 호스트가 사전에 `await loadLayoutEngine()`을 한 번 호출한다.
- 반환값 `RenderResult`는 `theme`, `warnings`(18종 `WarningKind`, `oncePerDeclaration` 병합), `elements`, `boxes`, `document`(전개된 파생 트리), `styles`, `partStyles`, `dispose()`를 제공한다.
- `paint()`는 `try/catch`로 감싸 예외 시 이미 할당된 Yoga 트리를 즉시 `dispose()`한다.

## 핵심 설계 결정과 불변식

### 1. 레이아웃은 Yoga에 위임 + 명시적 소유권

- `yoga-layout` 기본 엔트리는 top-level await을 쓰므로 항상 `yoga-layout/load`를 경유한다.
- Yoga 기본값은 USS와 부분적으로만 일치한다(`flex-shrink`는 Yoga 0 / USS 1). 지원 속성은 전부 명시적으로 설정하고, enum은 숫자로 적지 않는다.
- Yoga 노드는 자동 GC되지 않는다. 호출자가 재렌더 전 `result.dispose()`(`freeRecursive()`)를 불러야 하며 `liveNodeCount()`로 누수를 검사한다.

### 2. 중첩 DOM 페인팅과 이중 부모 좌표 규칙

- 캔버스가 아니라 `position: absolute` DOM으로 트리를 중첩해 그린다. 문서 순서와 `overflow: hidden` 클리핑을 브라우저에 맡긴다.
- 모든 요소에 `box-sizing: border-box`를 적용한다.
- **부모 border 오프셋 함정:** Yoga는 부모의 **border box 원점** 기준으로 자식 좌표를 주지만, CSS `position: absolute`의 containing block은 **padding box**다. 페인팅에서 부모 좌표를 뺄 때 부모 border 폭도 함께 빼야 한다(`tests/render/border-offset.test.ts` 불변식).
- **쌓임 맥락 (0.9.0):** Unity 6.7의 정수 `z-index`는 CSS `z-index`로 출력하고(6000.7.0f1 실측이 CSS 쌓임 규칙과 일치), 패널 루트에 `isolation: isolate`를 두어 호스트 페이지로 새어 나가지 않게 한다.
- 클릭 역매핑을 위해 요소에 `NODE_ATTRIBUTE`, 컨트롤 파트에 `PART_ATTRIBUTE`·`PART_OWNER_ATTRIBUTE`를 붙인다.

### 3. 순수 모델 + 단일 캐스케이드 계산기

- **모델에는 파일에서 온 것만 넣고, 파생 데이터는 저장하지 않는다.** 계산된 스타일, 줄 번호, 펼친 shorthand, "컨트롤을 지원하는가"가 모두 모델 밖이다.
- `explainProperty()`는 `render()`가 쓰는 것과 같은 `collectCandidates` 경로를 공유해 인스펙터와 화면이 서로 다른 답을 내놓지 않는다.
- 템플릿 전개는 항상 원본 `UxmlDocument`와 분리된 파생 트리에서만 일어나므로 왕복 직렬화가 오염되지 않는다.

### 4. 호스트와 코어의 경계

- **코어:** 파싱·왕복 보존·템플릿 전개·스타일·레이아웃·페인팅·Unity 실측값·경고·순수 파일 리더.
- **호스트(놀이터, VS Code, DSH, AGY, `uxml-author`):** 파일 I/O, 감시, `collectDependencies` 기반 선행 읽기 루프, `resolveImport` / `resolveAsset` / `resolveFont` 구현, 패널 크기와 배경색, 에디터/에이전트 상호작용.
- `url()`(경로)과 `resource()`(Unity Resources 검색)는 `form: 'url' | 'resource'`로 구분해 전달한다.
- `render`는 패널 배경을 칠하지 않는다(투명). 기본 테마 `'runtime'` 글자는 어두우므로 밝은 배경은 호스트가 둔다.

### 5. 경고 정책

- 미지원 컨트롤·속성·셀렉터·값·에셋·템플릿 오류는 예외 대신 18종 `WarningKind`로 반환한다(0.9.0 U2에서 `uss-differs-from-css` 추가).
- 소비자는 `message` 문자열이 아니라 `reason`과 `subject`로 분기한다.
- 정적 SVG 거절은 원문 URL을 폴백으로 넘기지 않고 플레이스홀더와 평문 사유로 처리한다.

## 디렉토리 (`src/` 28파일)

```
src/
├── index.ts                 공개 진입점 (`parse`, `render`, `serialize`, 재노출)
├── known-divergences.ts     알려진 Unity 차이 목록 (`KNOWN_DIVERGENCES`)
├── svg.ts                   `uxml-preview/svg` 진입점 (`prepareSvg`)
├── controls/
│   ├── namespace.ts         UXML 네임스페이스·태그 정규화
│   ├── registry.ts          지원 컨트롤 15종 정의 및 폴백
│   └── theme.ts             runtime / editor 테마 측정값 (`DEFAULT_THEME`)
├── layout/
│   └── yoga.ts              Yoga WASM 브리지, 컨트롤 파트 레이아웃, `liveNodeCount`
├── model/
│   └── types.ts             AST, `Span`, `StyleOrigin`, `Warning`(18종) 타입
├── parser/
│   ├── entities.ts          XML 엔티티 디코딩(모델 외부 사용)
│   ├── uss.ts               USS 스캐너·파서
│   └── uxml.ts              UXML 스캐너·파서
├── render/
│   ├── css-map.ts           USS → CSS 변환, 이미지/그라디언트/그림자/z-index
│   ├── fonts.ts             `-unity-font-definition` 해석 및 `resolveFont`
│   ├── images.ts            `Image` / `--unity-image` 선해석 및 `SvgResult`
│   ├── measure.ts           `FaceInfo`, 텍스트 측정(`createDefaultMeasureText`, `textHeight`)
│   ├── paint.ts             중첩 DOM 페인팅, 속성 태깅, `try/catch` 안전망
│   ├── values.ts            색상·길이·함수 파싱 및 유효성 판정
│   └── visibility.ts        요소 가시성 분류기
├── serializer/
│   ├── uss.ts               스팬 기반 USS 재출력
│   └── uxml.ts              스팬 기반 UXML 재출력
├── style/
│   ├── properties.ts        속성 상속 여부·shorthand 전개
│   ├── registry.ts          Unity 6.7 기준 USS 속성 127개 등록표(버전·handling·inferred)
│   ├── resolve.ts           셀렉터 매칭·우선순위·캐스케이드·`explainProperty`
│   ├── selector.ts          USS 셀렉터 파서
│   └── specificity.ts       특이도 계산 및 비교
├── template/
│   └── expand.ts            `<ui:Template>`/`<ui:Instance>`·슬롯·`collectDependencies`
└── unity-project/
    ├── font-asset.ts        순수 TextCore `.asset` 리더(`readFontAssetText`, 포맷 표)
    └── index.ts             Node 전용 `uxml-preview/unity-project` 진입점
```
