# Support Matrix / 지원 범위

*[English](supported.en.md) · 한국어*

> 0.9.0은 **Unity 6.7 LTS**의 USS 속성 127개를 기준으로 판정한다.
> 기존 실측 수치에는 측정 당시의 버전을 유지한다.
> 좌표 정확도의 첫 공개 수치는 6000.7.0f1 런타임 패널 측정이다. 에디터 수치(6000.0.40f1), 6.3 LTS 회귀,
> 텍스트 코호트는 [정확도](accuracy.md)에 따로 둔다. 숫자는 그 문서에만 있다.

이 문서는 무엇을 지원하는지와 함께 **각각 어디까지 확인했는지**를 적는다. 근거는 셋으로 나눈다.

- **측정** — Unity에서 직접 덤프하거나 화면을 대조했다 (`tests/golden/unity/`, `tests/layout/unity/`, `tests/text-cohort/unity/`)
- **문서** — Unity 공식 문서나 속성 참조표에서 읽었다. 틀려도 티가 나지 않으므로 측정 전까지는 이렇게 표시한다
- **추론** — 위 둘 없이 이치로 정했다. 등록표(`src/style/registry.ts`)의 `inferred: true` 행이 이것이다

## 등급

- **A** — 그대로 지원
- **B** — 대체 방식으로 근사 지원 (차이가 있음)
- **C** — 미지원. 경고를 남기고 무시
- **D** — 구조 변경 필요

## 상태 표기

- `미구현` — 시작하지 않았다
- `진행 중`
- `코드 작성` — 코드는 있고 Unity와 대조하지 않았다
- `검증됨` — Unity와 대조해 맞았다. 무엇으로 대조했는지 비고에 적는다
- `폴백` — 전용 렌더러 없이 `VisualElement`로 그린다
- `보류` — 이유를 적고 일부러 미뤘다

**`코드 작성`과 `검증됨`은 섞지 않는다.** 골든 케이스는 좌표만 비교하므로, 좌표에 드러나지 않는
것(색·테두리·폰트)은 코드가 아무리 완성돼 보여도 `코드 작성`이다.

그 대조는 Yoga가 낸 좌표까지다. 그려진 DOM이 그 좌표를 재현하는지는 Unity가 아니라 자체 불변식
검사(`tests/render/border-offset.test.ts`)로 본다. 이 구분이 왜 필요한지는 [정확도](accuracy.md)의
"이 수치가 덮는 범위" 참조.

## 컨트롤

| 타입 | 상태 | 비고 |
|---|---|---|
| `VisualElement` | 검증됨 | 골든 케이스 대부분이 이걸로 짜여 있다 (좌표, 측정) |
| `Label` | 검증됨 | 배치는 골든 케이스로, 글자 상자는 텍스트 코호트로 Unity와 대조했다(측정). 높이는 Unity의 FaceInfo 공식, 자간·어간·문단 간격은 Unity 규칙을 따른다 — 아래 "텍스트와 폰트" |
| `Button` | 검증됨 | 골든 케이스 10개 좌표 대조(측정). 라벨은 **가운데 정렬**(육안 대조로 발견). 테마의 바깥·안쪽 여백, 테두리, 색, `:hover`·`:active`·`:focus`·`:disabled` 색을 두 테마 모두 덤프 값으로 적용한다(`src/controls/theme.ts`, 0.7.0). `flex-shrink: 0` |
| `ScrollView` | 검증됨 | **암묵 계층 3층**(`unity-content-and-vertical-scroll-container` → `unity-content-viewport` → `unity-content-container`)을 재현한다. 골든 케이스 4개 좌표 대조(측정). **알려진 차이: 스크롤바는 폭만 확보하고 그리지 않는다**(폭은 에디터 테마 13px, 런타임 테마 24px, 측정). Unity가 만드는 스크롤바 부품(`unity-scroller` 이하)은 만들지 않고, 클래스 테스트와 골든 대조에서 제외한다(2026-10-18 사람 결정, 다음 버전 첫 후보 — `docs/backlog.md`). 드래그·휠·스크롤 위치는 정지 렌더 범위 밖 |
| `GroupBox` | 검증됨 | 0.7.0 묶음 B. `unity-group-box`, 바깥·안쪽 여백(두 테마, 측정). `text`가 있으면 Unity처럼 자식 앞에 제목 Label을 만든다(부품 이름 `unity-group-box__label` — Unity는 이름을 주지 않아 클래스로 부른다). 덤프 `c07-GroupBox` 두 테마의 상자·제목·resolved style 일치. `text=""`(빈 문자열)이면 제목을 만들지 않고 `text=" "`(공백)이면 만든다 — 두 버전·두 테마 측정(`r1-groupbox-empty`). 공백뿐인 제목은 6.7 런타임에서 글자 높이 17px을 차지한다(명시적 Standard와 6.3 런타임은 0). 에디터 테마는 6.3 값(15)으로 그리고 `version-dependent`(6000.0은 0). standard 생성기면 두 버전 0(`c-whitespace`). 공백뿐인 Label·Button 글자도 같은 규칙. 작성자 USS의 `.unity-group-box__label` 규칙은 제목에 닿는다(`r1-groupbox-author`) |
| `Box` | 검증됨 | 0.7.0 묶음 B. `unity-box`, 테두리 1·테두리색·배경(두 테마, 측정). 덤프 `c07-Box` 두 테마 일치 |
| `Image` | 검증됨 | 전용 렌더러(`unity-image`). 대표 화면(`inventory`)의 `Image` 6개가 좌표 24값 모두 Unity 6000.0.40f1과 같고(측정), 기본 스케일 모드 `stretch-to-fill`은 육안 대조로 확인했다([육안 대조](visual-check.md) 5번). 그림은 USS `background-image`로 들어온다 — C#에서 할당한 텍스처는 미리보기가 따라갈 경로가 없다 |
| `TextField` | 검증됨 | 0.7.0 묶음 C. 한 줄·여러 줄(`multiline`)·placeholder·비밀번호(`password`, `mask-character`, 기본 `*`)·비활성·라벨 있음/없음, 두 테마. Unity처럼 라벨(`label`이 있을 때, 부품 이름 `unity-text-field__label`), `#unity-text-input`, 여러 줄이면 `unity-base-text-field__multiline-container`, 안쪽 글자 `unity-text-element--inner-input-field-component`를 만든다. 값이 비면 placeholder 글을 그리고 그 색을 쓴다. 비밀번호는 가림 글자만 그리고 값은 DOM에 넣지 않는다. 빈 칸도 한 줄 높이. 여러 줄은 `white-space: normal`일 때만 줄을 바꾼다. 덤프 `c07-TextField`·`c-textfield`·`c-textfield-hook`(6.3) 두 테마의 상자·부품·resolved style·hover/focus 테두리 일치. 작성자 USS는 `#unity-text-input`·`.unity-text-field__input`·`.unity-text-field__label`로 닿는다(측정). **그리지 않는 것:** 커서(깜빡이는 막대), 글자 선택 표시, 입력·편집, 여러 줄의 스크롤바 — 상호작용은 0.8 후보 |
| `Toggle` / `RadioButton` | 검증됨 | 0.7.0 묶음 E. 라벨(`label`), 글자(`text`), 체크(`value="true"` → 요소와 입력 부품의 `:checked`), 비활성, 두 테마. 부품: 라벨 `unity-toggle__label`, 입력 `unity-toggle__input`, `#unity-checkmark`, 글자 `unity-toggle__text`(RadioButton은 `unity-radio-button__*`와 체크 표시 배경). 라디오 체크 표시는 꺼지면 숨고 켜지면 12×12(런타임)·6×6(에디터). 덤프 `c07-Toggle`·`c07-RadioButton`·`e-toggle`·`e-radio`(6.3) 두 테마의 상자·부품·resolved style·클래스 일치. **체크 표시 그림은 Unity 그림(`check`, `d_toggle_bg`, `d_toggle_on`)이 아니라 미리보기가 그린 표시** — 사람 대조(판정 5, `docs/design/0.7.0-bundle-E-shots/`). 에디터 테마의 Toggle 상자(Unity 그림 `d_toggle_bg`·`d_toggle_on`)는 Unity 화면에서 잰 색으로 칠한다(E2: 안 #2a2a2a, 위 테두리 #0d0d0d, 나머지 #212121, 반지름은 그림에서 어림 1–3px). 누르기는 그리지 않는다(0.8 후보). RadioButtonGroup은 폴백 |
| `ProgressBar` | 검증됨 | 0.7.0 묶음 F. 값(`value`), 범위(`low-value`·`high-value`), 제목(`title`), 비활성, 두 테마. 부품: `#unity-progress-bar`(`unity-progress-bar__container`) > 배경 `unity-progress-bar__background` > 막대 `unity-progress-bar__progress` + 제목 칸 `unity-progress-bar__title-container` > 제목 Label `unity-progress-bar__title`. 막대 폭은 Unity 코드 규칙 `floor(배경 폭 − 2) × clamp(값) / high-value`(값을 low·high 사이로 자른 뒤 high로 나눈다 — low 40·값 40은 40%, `k-progress` 측정 2026-10-21) — `f-progress` 14행(값 0–150, 범위, 폭 57–292) 두 테마·두 버전 측정과 일치. 파일 자식은 ProgressBar 자신의 자식(부품 뒤). **버전 차이:** 에디터 테마에서 빈 막대(채움 0)는 6000.0.40f1이 1px, 6.3이 0px — 6.3으로 그리고 버전 경고 |
| `TextElement` / `RepeatButton` | 검증됨 | 0.7.0 묶음 F. Unity처럼 맨 글자(테마 여백·테두리·배경 없음, `flex-shrink` 1). **RepeatButton은 버튼 모양이 아니다** — Unity 화면이 그렇다(두 테마 측정). 설계 질문 6의 결정대로 Unity처럼 맨 글자로 그린다. 파일 자식이 있으면 크기는 자식이 정한다(자기 글은 높이에 안 들어감). 강제 hover·active·focus·disabled는 아무 값도 바꾸지 않는다(`f-states`). 누르기 반복은 그리지 않는다 |
| `Slider` / `SliderInt` | 검증됨 | 0.7.0 묶음 D. 가로·세로(`direction`), 라벨, 입력 칸(`show-input-field`), 비활성, 두 테마. 라벨(`unity-slider__label`), 입력(`unity-slider__input`), `#unity-drag-container` 안의 `#unity-tracker`·`#unity-dragger-border`·`#unity-dragger`, 입력 칸이면 TextField `#unity-text-field`(값을 보여 준다). 손잡이 위치: t = clamp((value − low) / (high − low), 0, 1), 가로 translate-x = t × (끌기 칸 폭 − 손잡이 폭), 세로 translate-y = (1 − t) × (끌기 칸 높이 − 손잡이 높이) — 값 0–10 열한 단계·세로·범위 30–144·뒤집힌 범위·범위 밖 값으로 측정(`d-slider`·`d-sliderint`). 덤프 `c07-Slider`·`c07-SliderInt`·`d-*`(6.3) 두 테마의 상자·부품·resolved style·클래스 일치. Slider 안에 쓴 파일 자식은 Unity처럼 Slider 자신의 자식으로, 부품 뒤(가로면 줄 끝)에 놓인다(`d-slider-children`, 측정). **그리지 않는 것:** 끌기·값 바꾸기(상호작용, 0.8 후보) |
| `Foldout` | 폴백 | 위와 같다 |
| `DropdownField` | 폴백 | 위와 같다 |
| `ListView` | 폴백 | 미정 |

> **전용 렌더러가 없는 컨트롤은 `VisualElement`처럼 그려진다** (`폴백`).
> 자기 스타일과 자식은 정상적으로 나오고, 그 컨트롤 고유의 모양(스크롤바, 입력 필드,
> 암묵적 자식 계층)만 빠진다. 요소마다 경고가 한 건 남는다.
>
> 하위 트리를 통째로 버리던 v0.1 동작을 뒤집은 것이다. 미지원 컨트롤 하나에 화면
> 절반이 사라지는 것은 "지원 범위"가 아니라 고장이고, 그런 화면은 무엇이 맞고 무엇이
> 틀린지 판단할 근거조차 주지 않는다.
>
> 파싱은 어느 쪽이든 성공하며, 왕복 시 유실되지 않는다.

0.9.0에서도 전용 렌더러는 위 표의 컨트롤까지만 지원한다. 추가할 컨트롤은 대표 화면을 기준으로 정하며, 후보는 `docs/backlog.md`에 기록한다.

**테마 (0.7.0).** `render`의 `theme` 옵션이 `'runtime'`(기본값, 게임 화면: Unity가 새 PanelSettings에 만드는 기본 런타임 테마)과 `'editor'`(어두운 에디터 테마)를 고른다. 두 테마의 기본 글자 크기·색, Label·Button 값은 모두 덤프에서 읽었다(`tests/layout/unity/6000.3.25f1/probe-panel/`, `6000.0.40f1/probe-editor-070/`). 밝은 에디터 테마는 다루지 않는다. 코어는 패널 뒤를 칠하지 않는다(투명, Unity와 같다) — 런타임 테마의 글자는 어두운 색(#1b1b1b)이라 바탕은 화면을 보여 주는 쪽이 정한다.

## Template / Instance

| 요소 | 상태 | 비고 |
|---|---|---|
| `<ui:Template name="…" src="…">` | 검증됨 | 선언을 읽고 `resolveImport(url, from)`을 재사용해 상대 경로를 해석한다. `project://…` 및 `/…`는 프로젝트 루트 기준이다 |
| `<ui:Instance template="…">` | 검증됨 | 전개 시 불투명한 `TemplateContainer`를 만들고, Instance의 `name`·`class`·인라인 `style`을 그 컨테이너에 붙인다. 중첩 전개 상한은 32(`TEMPLATE_DEPTH_LIMIT`)다. 템플릿 내부 `Style`은 해당 컨테이너 하위로만 스코프된다 |
| `<AttributeOverrides>` | 검증됨 | `element-name`이 같은 **모든** 중복 대상의 일반 속성을 덮어쓴다. 없는 대상은 `override-target-missing`으로 실제 이름 목록과 함께 진단한다. `style` override는 `override-style-ignored`로 보고하고 적용하지 않는다 — Unity가 import에서 무시하는 동작(측정)이며 미리보기의 한계가 아니다 |
| 순환 템플릿 | 미구현 | 전개하지 않고 fail-closed로 차단하며 경로 전체를 `template-cycle`로 보고한다 |
| 슬롯 | 지원 (0.9.0) | `slot="X"` 자식은 `slot-name="X"` 요소로, 나머지 자식은 `content-container` 요소(여럿이면 첫 번째)로 간다. 없는 슬롯 이름은 Unity처럼 콘텐츠 컨테이너로 가고 `template-slot-unsupported`(`invalid-value`)로 보고한다. 6000.7.0f1 실측(`m2/g-template-slots.json`) |
| `<Template path=…>` | Unity와 같음 | 6000.7.0f1은 `path=`를 읽지 않는다. Unity처럼 `Unknown Template: '이름'` Label을 그리고 `template-not-declared`로 보고한다. 선언이 아예 없는 템플릿의 Instance는 Unity처럼 자식과 함께 빠진다(`m2/g-template-undeclared.json`) |

템플릿 `src`의 `Packages/...`는 선언 파일 기준 상대 경로로 처리되어 측정 케이스에서
실패한다. `<projectRoot>/Packages/<name>/`에 실물 디렉터리가 있는 embedded package의
UXML은 `project://database/Packages/...`로 해석된다(Unity 6000.0.40f1 측정).
코어와 호스트는 `Library/PackageCache`를 탐색하지 않는다. 그 경로에만 있는
레지스트리 패키지의 템플릿은 `package-path-not-searched`로 보고된다.

`collectDependencies(source)`로 템플릿 선언의 의존 URL을 소스 순서대로 미리 수집할 수 있다.
외부 표본 14개 문서 중 `<ui:Template>`을 쓰는 것은 1개뿐이다 — 템플릿 지원의 근거는 그 표본이
아니라 위 측정 케이스다.

이 범위에는 런타임 `binding-path`, C# `makeItem`이 정하는 `ListView`/`TreeView`
아이템 템플릿, 인스턴스별 개별 pseudo-state, 순환을 잘라 일부만 그리는 동작이
포함되지 않는다. 템플릿 편집·자동 추출·UI Builder 재현도 뷰어 코어의 비목표다.

## USS 속성

**`검증됨`은 Unity와 대조해 맞은 것만이다.** 무엇으로 대조했는지(좌표 골든 케이스, 텍스트 코호트,
값 프로브, 육안 대조)를 비고에 적는다. 속성의 존재·상속·도입 버전은 등록표
`src/style/registry.ts`가 유일한 출처다.

| 속성군 | 등급 | 상태 | 비고 |
|---|---|---|---|
| flex 계열 | A | 검증됨 | `flex-direction` 기본값 `column`, `flex-shrink` 기본값 `1` (좌표) |
| width/height/min/max | A | 검증됨 | min/max 충돌 우선순위 포함 (좌표) |
| margin / padding | A | 검증됨 | margin 상쇄 없음 (좌표) |
| position / top·left·right·bottom | A | 검증됨 | 중첩 absolute 포함 (좌표). `fixed`·`sticky`는 C |
| 박스 모델 (border-box) | A | 검증됨 | width에 padding·border 포함 (좌표) |
| `%` 크기 | A | **부분** | 부모 크기가 확정된 경우만 일치. 미확정 시 불일치 — [정확도](accuracy.md)의 알려진 불일치 |
| `aspect-ratio` (6.3+) | A | 검증됨 | Yoga에 넘겨 배치한다. 6000.3.25f1 프로브와 대조(`aspect2.json`, 측정) |
| `justify-content: space-evenly` | A | 검증됨 | 두 버전에서 동작한다(값 프로브, 측정) |
| background-color | A | 코드 작성 | 좌표 비교 대상 아님. 대표 화면 육안 대조에서 일치 |
| border-width / color / radius | A | 코드 작성 | width는 레이아웃으로 검증됨. `border-style`은 실선만 |
| opacity / visibility | A | 코드 작성 | `opacity: 50%`는 Unity가 50(불투명)으로 읽는다(측정) — 경고 `invalid-value` |
| color / font-size | A | 코드 작성 | font-size 상속은 캐스케이드 테스트로 확인 |
| `letter-spacing` / `word-spacing` | A | 검증됨 | 값은 CSS px가 아니라 **값 × 글자 크기 / 100**이다. 측정과 그리기 모두 이 규칙(간격 프로브, 측정). 아래 "텍스트와 폰트" |
| `-unity-paragraph-spacing` | A | 검증됨 | 측정과 그리기에 반영(간격 프로브, 측정) |
| `-unity-text-generator` | A | 검증됨 | `standard`와 `advanced`의 간격 규칙 차이를 측정·그리기에 반영(측정) |
| `white-space` | A | 검증됨 | Label·Button은 작성자가 쓰지 않으면 `nowrap`이다(Unity 테마, `g-clamp` 두 버전·두 테마, 0.7.0 검증 C1) — TextElement·RepeatButton은 `normal`. 공백 처리를 측정했다(아래). `pre`는 Unity도 폭에 맞춰 줄을 바꾸지 않는다(`pre-wrap2`, 두 버전·두 테마, 2026-10-16) — 0.6.0의 "Unity는 `pre`도 줄을 바꾼다"는 구분력 없는 증거에서 나온 잘못된 판정이었다 |
| `-unity-font-definition` | B | 검증됨 | 호스트가 `resolveFont` 훅으로 폰트를 넘기면 그 폰트로 재고 그린다(텍스트 코호트, 측정). 훅이 없거나 `null`이면 경고하고 브라우저 기본 폰트를 쓴다 |
| `-unity-font` | B | 코드 작성 | `-unity-font-definition`과의 우선순위는 Unity 문서를 따랐다(문서). 단독 측정은 안 했다 |
| `-unity-font-style` | B | 코드 작성 | |
| `-unity-text-align` | B | 코드 작성 | 세로+가로 조합 |
| `-unity-background-scale-mode` | A | **기본값 검증됨** | `stretch-to-fill`→`100% 100%`, `scale-and-crop`→`cover`, `scale-to-fit`→`contain`. 기본값은 육안 대조로 확인([육안 대조](visual-check.md)). 나머지 두 값은 대표 화면에 없어 **개별 미확인** |
| translate / scale / rotate | A | 코드 작성 | |
| background-image | A | 코드 작성 | `url()`/`resource()` 형식을 리졸버에 구분해 전달. `resource()`는 Resources 검색이며 에디터 내장 리소스는 디스크 호스트가 풀 수 없다; 실패 시 플레이스홀더. Unity 측정은 [정확도](accuracy.md) |
| `var()` 커스텀 속성 | A | 검증됨 | 대체값(`rgb()`·`rgba()`·`linear-gradient()`·중첩 `var()`)과 `gap`·`margin`·`padding`·`border-width`·`border-color`·`border-radius`·`flex` 안의 `var()`(6000.7.0f1 덤프) |
| `-unity-slice-*` | A | 미구현 | 경고 `not-rendered` |
| `-unity-background-image-tint-color` | A | 미구현 | CSS 대응이 없어 경고 `not-rendered` |
| `-unity-text-outline-*`, `text-shadow` | B | 미구현 | 경고 `not-rendered`. 둘 다 그림만 바꾸고 상자는 바꾸지 않는다(측정) |
| `-unity-text-auto-size` (6.3+) | A | 미구현 | 경고 `not-rendered`. Unity에서는 **상자 크기가 바뀐다**(6000.3.25f1에서 32×15 → 99×49, 측정) — 이 속성을 쓴 화면의 좌표는 Unity와 다르다 |
| transition | A | 미구현 | 값을 전개하지 않고 통째로 둔다. 정지 화면이라 그릴 것이 없다 |

## 텍스트와 폰트

0.6.0부터 글자 상자를 Unity 규칙으로 잰다. 근거는 모두 Unity 덤프다(`tests/layout/unity/`,
`tests/text-cohort/unity/`, 6000.0.40f1·6000.3.25f1·6000.7.0f1).

- **높이** — 규칙은 **테마가 아니라 해석된 `-unity-text-generator`**가 고른다. 파일이 정하지 않으면 6.7 런타임과
  6.3 에디터 모두 `advanced`다(`src/layout/yoga.ts`). `r = (ascent − descent) / pointSize`는
  Unity가 그 폰트에 대해 보고한 FaceInfo다(맞춘 값이 아니다). 문단 간격이 없을 때:
  - Standard: `floor(fs·r + (n−1)·fs·lineHeight/pointSize) + 1`(`lineHeight`는 FaceInfo 값, 없으면 ascent − descent).
    둘째 줄부터 `lineHeight`씩 내려간다(`tests/contract-070/t-standard.test.ts`, 런타임 패널 코호트)
  - Advanced: `ceil(n·fs·r)` — 여러 줄은 줄마다가 아니라 묶음 전체를 한 번 올림한다(6.3 에디터 코호트 235/235,
    `tests/contract-070/t-standard.test.ts`). 6000.0 에디터는 기본 생성기가 Standard라 다르다 — 정수가 되는 높이를 1 올리고
    둘째 줄부터 `lineHeight`로 내린다(`docs/accuracy.md` 텍스트 코호트 (a)). 에디터 테마는 6.3을 따른다
  - 6.7 런타임의 기본 라틴 글꼴은 Arial SDF 실측값을 쓴다. 첫 줄에 글자 높이, 이후 줄에 `lineHeight`를 적용하고
    전체를 한 번 올림한다. 20px에서 한 줄 23px, 세 줄 69px이다. 에디터는 Inter로 25px, 73px이다.
    브라우저에 Arial이 없으면 sans-serif를 사용하므로 폭은 기기마다 달라질 수 있다. [실측 기록](../tests/layout/unity/6000.7.0f1/README.md)
- **간격** — `letter-spacing`·`word-spacing`은 값 × 글자 크기 / 100. Advanced는 공백 옆과 마지막 글자 뒤에
  자간을 두지 않고 커닝이 있다. Standard는 공백 옆에도 자간이 붙고(마지막 글자 뒤는 없다) 커닝이 없다. 그리는 쪽도
  같은 규칙이라 그린 글자가 잰 상자에 맞는다(실제 브라우저 대조, `tests/text-cohort/paint.mjs`)
- **공백** — 연속 공백을 접는지는 **버전이 아니라 생성기**가 정한다. 6.7 런타임에서 `a     b     c`와 `a b c`의 폭은 각각 31px이다.
  Standard를 지정하면 62px과 31px이다. 6.0·6.3 런타임 Standard에서는 64 대 `a b c` 33, 6000.0 에디터(Standard) 55 대 28로 공백이 남고, 6.3 에디터 Advanced는
  28 대 28로 하나로 접는다(`r15-label-spaces`). 6.3 에디터 Advanced는 앞 공백도 버리고(`spaces.json`), `pre`·
  `pre-wrap`은 그대로 둔다(`spaces-prewrap.json`). **0.8.0부터 미리보기도 생성기를 따른다**: Standard는 `normal`·`nowrap`에서
  연속·앞 공백을 남기고 끝 공백을 버리며, Advanced는 접는다. 재는 쪽과 그리는 쪽이 같다(`tests/text-cohort/paint-spaces.mjs`).
  TextField 안 글은 두 생성기 모두 끝 공백을 센다 — Unity의 상자도 그렇다(`r15-tf-spaces` `trail     ` 49 런타임 · 43 에디터;
  "Standard는 버린다"는 `MeasureTextSize` 값이었다). Label의 끝 공백 버림과, 공백 묶음에서 꺾일 때의 너비는 측정했다
  (`r8-trail`·`r8-wrap`): 꺾인 줄 뒤의 공백은 그 뒤 글자가 들어갈 때만 너비에 든다(런타임 `alpha     beta` 39)
- **폰트** — `-unity-font-definition`의 경로를 호스트가 `resolveFont(path, form)`로 풀어 준다. 반환은
  폰트 패밀리 이름, 또는 `{ family, faceInfo }`(FaceInfo를 주면 높이가 Unity와 같아진다), 또는 `null`.
  FaceInfo는 프로젝트의 Text Core 글꼴 에셋(`.asset`)에서 `uxml-preview/unity-project`의 `readFontAsset`으로 읽을 수 있다
  (Node 전용). 6000.0.40f1·6000.3.25f1에서 `1.1.0`을, 6000.7.0f1에서 `1.2.0`을 확인했다. TextMeshPro 에셋은 읽지 않는다.
  자세한 것은 [API](api.md)
- **대체 폰트** — 폰트를 지정하지 않은 글자에 한글·한자·가나가 있으면 경고 `font-fallback`을 낸다.
  기본 폰트(에디터 패널은 Inter, 6.7 런타임 패널은 Arial SDF)에 그 글자가 없어서 Unity가 대체 폰트로 그리고, 그 상자가 1~4px 더 높게 측정됐다(한글은 두 패널 모두).
  한자·가나는 너비도 다르다 — Unity의 상자가 6~87px 좁았다(에디터 패널에서만 측정, 10~32px, 이 PC의 Chrome 기준. 미리보기 쪽 너비는 기기의
  대체 폰트에 달려 있다). **사용자 폰트에 없는 글자는 확인하지 않는다** — 폰트 파일의 글자 범위를 읽지 않기 때문이다
- **한자·가나 줄바꿈** — 0.6.1부터 한자·가나 글자 사이에서 줄을 바꾼다(한글·영문은 공백에서 나누되, 상자보다 긴 낱말은 글자 사이에서도 나눈다 — 측정, `r1w-wrap2`·`r1w-long`, 두 버전·두 테마). 폰트를 지정한
  일본어·중국어는 줄 수·높이·너비가 Unity와 맞는다(텍스트 코호트). **금칙 처리(줄 머리에 `。` 등을 두지 않기)는
  측정하지 않았고 하지 않는다** — Unity 6.3과 줄 수가 하나 다른 경우가 있다
- **리치 텍스트** — Unity는 `<b>`, `<size=…>` 같은 태그를 기본으로 해석한다. 미리보기는 태그를 글자로 그리고,
  해석되는 태그가 든 요소마다 경고한다(`enable-rich-text="false"`이면 Unity도 글자로 그리므로 경고하지 않는다)
- 텍스트 외곽선·그림자는 그리지 않는다

텍스트 코호트의 수치와 실패 분류는 [정확도](accuracy.md)에 있다.

## 미지원 (C)

`display: block/inline/inline-block`, `position: fixed/sticky`, `float`, `clear`,
`overflow-wrap`, `word-break`, `mix-blend-mode`, `clip-path`, `mask`, `outline`,
`line-height`, `text-transform`, `text-decoration`, 다중 배경, `transform: skew()`,
3D 트랜스폼, CSS `@keyframes`

Unity 6.7의 간격(`gap`, `row-gap`, `column-gap`)은 0.9.0부터 배치한다(6000.7.0f1 덤프와 0.5px 안에서 일치).
`z-index`는 0.9.0부터 6000.7.0f1 실측대로 그린다. Unity의 쌓임은 CSS 규칙과 같다: 자식의 `z-index`는 부모의 뒤 형제 위로도
올라가고, `0`은 쌓임 맥락을 만들고, 음수는 z-index가 없는 조상들의 배경 아래로 간다.
`box-shadow`는 0.9.0부터 그림자 하나를 그린다(6000.7.0f1 실측). 여러 개를 쉼표로 쓰면 `invalid-value`다.
Unity 6.7의 그리드·애니메이션 속성과 `-unity-curvature`는
`not-rendered`로 알리고 USS 원문을 보존한다. 그리드는 flex로 배치하고 그리드 경고에
`affectsLayout: true`를 표시한다. 클립은 재생하지 않는다.
Unity 6.7은 선형·방사형 배경 그라디언트를 받는다. 0.9.0부터 `linear-gradient()`를 그리고
6.0·6.3에서는 경고 아이콘이 된다는 `version-dependent` 경고를 남긴다. 정지점 5개 이상(앞의 4개만 그림, 6000.7.0f1 실측)과
매뉴얼에 없는 형식은 `invalid-value`로 알린다. `radial-gradient()`도 0.9.0부터 그린다(6000.7.0f1 실측, `circle`은 원).

단위: `em` `rem` `vh` `vw` `vmin` `vmax` `pt` `cm` `in` `calc()`

셀렉터: 형제(`+`, `~`), `:nth-child`, `:first/last-child`, `:not()`, `:has()`,
속성 셀렉터, `::before`/`::after`, `@media`, `:selected` 등 Unity가 설정하지 않는 의사 클래스

> 미지원 셀렉터 조각이 하나라도 든 규칙은 **통째로** 버리고, 그 조각을 짚는 경고를 한 번 남긴다.
> 파서는 규칙을 그대로 보관하므로 왕복에서 유실되지 않는다.

USS 속성이지만 이 미리보기가 그리지 않는 것(경고 `not-rendered`)은 등록표의 `handling: 'none'` 행이다:
`text-shadow`, 트랜지션, `-unity-text-outline*`, 9-slice, `-unity-text-auto-size`, `filter`(6.3+),
`-unity-material`(6.3+), `backdrop-filter`(6.6+) 등. 그중 Unity에서 상자를 바꾸는 것은 경고에
`affectsLayout: true`가 붙는다.

## Unity가 적용하지 못하는 값

0.6.0에서 Unity 6000.0.40f1·6000.3.25f1에 직접 넣어 본 값들이다(값 프로브, 측정). 미리보기는
작성자가 뜻한 대로 그리고 경고로 알린다. 6.7이라고 적은 행은 6000.7.0f1에서 쟀다.

| 값 | Unity에서 | 경고 |
|---|---|---|
| `hsl()` 색 | 6.3: 그 요소와 **그 뒤의 모든 요소**가 스타일을 잃는다. 6000.0: 검정으로 그린다 | `invalid-value`, `unityEffect: unstyled-from-here` |
| `cubic-bezier()` | 두 버전 모두 그 요소부터 뒤가 스타일을 잃는다 | `invalid-value`, `unityEffect: unstyled-from-here` |
| `filter` | 6000.0에는 없는 속성이라 그 요소부터 뒤가 스타일을 잃는다. 6.3에서는 정상 | `not-rendered`, `unityEffect`(6000.0) |
| USS 파일의 `var(--x, )` | 6.7: 가져오기 오류(`Empty function argument`)가 나고 **그 파일의 규칙이 하나도** 적용되지 않는다 | `invalid-value`, `unityEffect: sheet-not-imported` |
| 인라인 `style`의 단위 오류 하나 | 그 파일의 인라인 스타일 전부를 버린다 | `unityEffect: file-inline-dropped` |
| `opacity: 50%` | 50으로 읽어 불투명 | `invalid-value` |
| `inherit` | 투명으로 읽는다 | `invalid-value` |
| `linear-gradient()` | 경고 아이콘을 그린다(6.7에서는 유효한 값) | `version-dependent` (0.9.0부터 그린다) |

`white-space` 값 자체의 버전 차이는 아직 판정하지 않았다.

## pseudo-class 상태

`:hover` `:active` `:inactive` `:focus` `:disabled` `:enabled` `:checked`(`USS_STATES`)의
**스타일 해석**을 지원한다. 상태는 마우스 이벤트가 아니라 **명시적 입력**으로 받는다:

```ts
render(doc, el, { states: { '#UseButton': ['hover'], '#DropButton': ['disabled'] } });
```

키는 USS 셀렉터이고 요소마다 다른 상태를 줄 수 있다. 실제 화면은 한 버튼이 hover인
동시에 다른 버튼이 disabled인 경우가 보통이기 때문이다.

- 마우스로 상태가 바뀌지 않는다. 같은 호출은 항상 같은 그림을 그린다 —
  그래야 Unity와도, 어제 결과와도 비교할 수 있다
- 키는 **상태가 하나도 적용되지 않은 트리**에 대해 매칭된다. 키 안의 `:hover`는
  자기 자신을 켤 수 없으므로 무의미하다. 매칭되는 요소가 없는 키, 상태가 든 키, Unity가 쓰지 않는
  상태 이름은 경고한다
- **`:enabled`는 비활성이 아닌 모든 요소에 자동으로 적용된다** — Unity가 그렇게 한다(6000.0.40f1·
  6000.3.25f1 측정)
- **Button의 상태별 Unity 기본값(`:hover`·`:active`·`:focus`·`:disabled` 색)은 0.7.0부터 넣었다.** 강제 의사 상태로
  resolved style을 덤프해 쟀다(`c07-states`, 두 테마). 다른 컨트롤의 상태 기본값은 그 컨트롤을 그릴 때 잰다
- **비활성은 쓴 요소만 흐린다(0.7.0).** Unity는 `enabled="false"`를 쓴 요소에만 `unity-disabled`와 불투명도 0.5를
  주고 자손은 1로 둔다(측정, `nested-disabled`). 미리보기도 같다. `states`로 `disabled`를 강제하면 그 요소의 `:disabled` 상태 선택자만 켜진다 — `unity-disabled`도
  불투명도 0.5도 주지 않고 부품·자식에 퍼지지도 않는다(측정, `e-disabled`, `tests/contract-070/forced-disabled.test.ts`).
  작성자 USS가 `opacity`를 따로 쓰면 그 값이 적용된다

`:selected`는 상태 목록에 없다. Unity 문서가 USS 미지원이라 적기 때문이다(`:checked`를 쓴다).

`:root`는 버전 문제가 아니다. USS `:root`는 CSS처럼 문서 루트가 아니라 스타일시트가 붙은 요소를
가리킨다. 붙을 UIDocument가 없으므로 미리보기는 `<ui:UXML>`에 매칭하고, 그 사실을 `matches-unity`
경고로 한 번 알린다.

## 버전

속성의 도입 버전은 `src/style/registry.ts`가 Unity 공식표에서 옮긴 값이다.

- 6.3+: `aspect-ratio`, `filter`, `-unity-material`, `-unity-text-auto-size`
- 6.6+: `backdrop-filter`, `animation-play-state`, `-unity-animation-clip`
- 6.7+: `gap`, `grid-*`, `justify-items`, `justify-self`, `animation`, `animation-name`, `box-shadow`, `z-index`, `-unity-curvature`

0.9.0 기준 6.3–6.7 속성 중 배치·그리기에 반영하는 것은 `aspect-ratio`(6.3+, 배치), `gap`/`row-gap`/`column-gap`(6.7+, 배치), `box-shadow`(6.7+, 단일 그림자), `z-index`(6.7+, 정수 쌓임 규칙)이며, `background-image`의 `linear-gradient()`·`radial-gradient()`(6.7+, 정지점 앞 4개)도 그린다. 나머지는 그리지 않으며 경고에 `subject.since`(예: `6000.3`)가 붙는다.

## 경고

0.6.0에서 이 절("경고 정책")은 [API](api.md#경고)로 옮겼다. 경고의 구조(`kind`, `reason`, `subject`, `nodes`, `at`)와 소비자가 읽는 법은 그곳에 있다.

## 확인하지 않은 것

- **알려진 차이(반 픽셀 반올림, 2026-10-19 발견):** 가운데 정렬된 글의 빈 공간이 홀수여서 위치가 반 픽셀에 떨어지면 Unity는 다음 픽셀로 올리고, 미리보기의 Yoga는 글 노드의 위치를 내린다. ProgressBar 제목(런타임 테마)에서 x가 1px 다르다 (`bundle-f.test.ts` `KNOWN_HALF_PIXEL` 6행, 설정 화면 1행). 정렬별 반올림을 측정한 뒤 정한다(`docs/backlog.md`)
- **Unity 쪽 현상(런타임 패널, 2026-10-19 원인 확인):** 같은 패널에서 **같은 글**을 줄바꿈 설정을 달리해 먼저 그리면(`white-space: normal`인 TextElement·Label), 뒤에 오는 같은 글의 높이가 4–8px 줄고 앞의 요소 자신도 줄 수가 틀어진다(`g-clamp`의 20–21px, `t-bis-*` 덤프로 원인을 갈랐다: 앞의 같은 글을 빼면 25px로 돌아온다). 같은 글이 앞에 없으면 Unity도 미리보기와 같다. 미리보기는 이 오염을 재현하지 않는다 — Unity가 같은 문자열의 글 배치를 다시 쓰는 것으로 보인다[추론]. 에디터 테마(6.3)에서는 나타나지 않았다
- 색·테두리·모서리는 대표 화면 하나의 육안 대조에 기대고 있다([육안 대조](visual-check.md)). 그 화면에
  없던 것은 측정하지 않았다
- 줄바꿈된 `ScrollView`의 콘텐츠 높이가 다르다. Unity는 뷰포트에 맞춰 자르고 Yoga는 내용만큼 키운다.
  Unity의 규칙은 아직 찾지 못했다
- **알려진 차이:** 스크롤바는 폭만 확보하고 그리지 않으며, 아무것도 스크롤되지 않는다(0.7.0 결정, 0.9.0에서도 그대로)
- 런타임 테마(PanelSettings)는 0.7.0부터 별도 세트로 대조한다(`docs/accuracy.md` "런타임 테마"). 밝은 에디터 테마는 대조하지 않았다
