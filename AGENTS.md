# uxml-preview

Unity UI Toolkit의 UXML/USS를 브라우저에서 렌더링하고 편집하는 TypeScript 라이브러리다.
VS Code 확장, CLI, 에이전트 스킬이 이 패키지를 함께 쓴다.

이 파일은 이 저장소에서 작업하는 모든 에이전트와 사람에게 적용한다.
외부 기여자는 영어 안내인 `CONTRIBUTING.md`를 먼저 읽는다.

이 파일이 규칙의 정본이다. `CLAUDE.md`는 이 파일을 불러오기만 한다. 규칙은 여기서만 고친다.
코드와 테스트가 규칙 번호를 인용한다. 번호를 바꾸지 않는다.

## 명령어

Node 22 이상과 pnpm을 쓴다.

| 명령 | 용도 |
|---|---|
| `pnpm typecheck` | 타입 검사 |
| `pnpm test` | 전체 테스트 |
| `pnpm exec vitest run <파일>` | 파일 하나만 테스트 |
| `pnpm test:roundtrip` / `pnpm test:golden` | 왕복 보존 / 골든 비교 |
| `pnpm build` | 라이브러리 빌드 |
| `pnpm dev` | 놀이터 실행 |

작업은 `pnpm typecheck`, `pnpm test`, `pnpm build`가 모두 통과해야 끝난다.
Windows에서 `0xC0000005`로 죽은 실행은 통과가 아니다. 테스트 파일을 하나씩 실행하고 종료 코드를 확인한다.

## 절대 규칙

1. **레이아웃을 직접 계산하지 않는다.** `yoga-layout`에 맡긴다. Unity도 Yoga를 쓰므로 직접 구현하면 어긋난다.
2. **Yoga 노드는 직접 해제한다.** 자동으로 회수되지 않는다. 트리를 버릴 때 `freeRecursive()`를 부른다.
3. **USS를 CSS로 추론하지 않는다.** 아래 "USS 함정"과 `docs/uss-reference.md`를 먼저 확인한다.
4. **왕복 보존이 최우선이다.** parse 뒤 serialize한 결과는 주석, 속성 순서, 서식까지 원본과 같아야 한다.
5. **기능보다 테스트를 먼저 쓴다.**
6. **미지원 입력에 에러를 던지지 않는다.** 경고 목록에 담고 렌더를 계속한다. 모르는 컨트롤도 트리에 남긴다.

## USS 함정

기준 버전은 Unity 6.7 LTS(6000.7.0f1)다. 속성의 존재, 상속, 도입 버전은 `src/style/registry.ts`에서만 읽는다.
측정 근거와 버전별 차이는 `docs/uss-reference.md` 15절에 있다.
6.3은 회귀 표로만 둔다. 6.3 값을 지우지 않고, 6.3을 새로 측정하지 않는다. 표를 지우는 시점은 `docs/backlog.md`에 있다.

- `flex-direction`의 기본값은 `column`이다.
- 크기는 항상 `border-box`로 계산한다. 페인팅할 때 이를 강제로 지정한다.
- margin은 상쇄되지 않는다.
- 텍스트는 `Label`의 `text` 속성에만 있다. 맨몸 텍스트 노드는 없다.
- 부모에 명시적 크기가 없으면 `%` 크기는 계산되지 않는다.
- `z-index`는 6.7부터 있고 CSS 쌓임 규칙을 따른다. 6.6 이하에서는 형제 순서가 겹침 순서다.
- 타입 셀렉터는 C# 클래스명이다. 대소문자를 구분한다.
- 우선순위는 인라인, `#name`, `.class`, 타입, `*` 순이다. 같으면 뒤에 나온 규칙이 이긴다.
- `:root`는 스타일시트가 적용된 요소를 가리킨다. 그 자식에는 매칭되지 않는다.
- 형제 셀렉터, `:nth-child`, `:not()`, 속성 셀렉터, `::before`, `@media`, `@keyframes`, `calc()`, `em`, `rem`, `vh`, `vw`는 없다.
- 글자 높이는 FaceInfo 공식(`textHeight`)으로 구한다. 자간과 어간은 값 × 글자 크기 / 100이다.
- 브라우저는 `project://database/...`와 `resource("...")`를 읽지 못한다. `resolveAsset`으로 넘기고, 실패하면 플레이스홀더를 그리고 경고한다.

이름이 다른 속성(대응표의 원본은 `src/style/registry.ts`의 `CSS_REPLACEMENTS`다):

| CSS | USS |
|---|---|
| `font-family` | `-unity-font-definition` |
| `font-weight` / `font-style` | `-unity-font-style` |
| `text-align` | `-unity-text-align` |
| `border-image` (9-slice) | `-unity-slice-left/right/top/bottom` |
| (대응 없음) | `-unity-background-image-tint-color` |
| `transform: translate()/scale()/rotate()` | `translate` / `scale` / `rotate` |

## 검증 규율

이 프로젝트는 정확도를 주장한다. 틀린 값보다 틀렸는지 모르는 값이 더 위험하다.
각 규칙의 이유와 실제 사례는 `docs/verification.md`에 있다.

1. **새 테스트는 변이로 확인한다.** 의도한 동작을 되돌리거나 망가뜨리고 테스트가 실패하는지 본다.
2. **측정하지 못한 값에는 판정 시점을 적는다.** 가정을 판정할 케이스를 함께 만든다. 만들 수 없으면 언제 무엇으로 판정할지 문서에 적는다.
3. **기대값은 구현보다 먼저 쓴다.** 기대값은 Unity 문서나 Unity 덤프에서 가져온다.
4. **정확도, 커버리지, 컨트롤 범위를 따로 센다.** 합산하지 않는다. 6.3 회귀 표도 6.7 값과 합산하지 않는다. 대외 숫자는 정확도뿐이다.
5. **큰 변경은 영향 범위를 먼저 예측해 적는다.** 바꾸는 값을 읽는 테스트를 모두 검색하고 그 수를 적는다. 예측이 빗나가면 원인부터 찾는다.
6. **지시에 없는 변경은 별도 커밋으로 나눈다.** 보고 맨 위의 "지시 밖 변경"에 근거를 적는다.
7. **한 프로브에서 같은 글자열을 반복하지 않는다.** Unity의 뒤 측정값이 달라진다.

머리말에 "do not edit the expectations" 또는 "구현에 맞춰 기대값을 고치지 말 것"이 있는 테스트는 고정 테스트다.
고정 테스트의 기대값을 고치지 않는다. 틀렸다고 판단하면 근거를 보고하고 사람의 결정을 받는다.

렌더링 버그는 Yoga 계산 결과와 최종 DOM 좌표를 둘 다 찍어 어긋난 단계를 확인한 뒤에 고친다.

## 스코프 경계

전용 렌더러는 `VisualElement`, `Label`, `Button`, `Image`, `ScrollView`, `GroupBox`, `Box`, `TextField`,
`Slider`, `SliderInt`, `Toggle`, `RadioButton`, `ProgressBar`, `TextElement`, `RepeatButton`에만 있다.
다른 컨트롤은 추가하지 않고 `docs/backlog.md`에 적는다. 목록은 사람이 승인할 때만 늘린다.

파서 동작과 UXML 보존 로직은 바꾸지 않는다. `src/model/types.ts`의 타입은 파싱 결과가 같을 때만 확장한다.
확장한 뒤에는 `pnpm test:roundtrip`을 통과시키고 그 사실을 보고한다.

### 코어에 무언가를 더하기 전에

공개 API를 넓힐 때 다음 답을 커밋 메시지에 적는다.

1. 다른 소비자도 필요로 하는가. 한 소비자만 쓰면 그 소비자에 둔다.
2. 없으면 무엇으로 우회하는가. 우회 비용이 낮으면 코어에 넣지 않는다.
3. 훅에 세 번째 인자가 필요한가. 그렇다면 옵션 객체로 바꾸고 메이저 버전을 올린다.

## 코드 규약

- 기본은 순수 함수다. Yoga 노드 트리, DOM 페인팅, `resolveAsset`만 불순하다.
- 자명하지 않은 함수에만 JSDoc 헤더를 붙인다. `Purpose`, `Deps/Effects`, `Ensures`, `Requires` 순서로 쓴다.
- Yoga 노드나 DOM을 만드는 곳에는 누가 해제하는지 적는다.
- USS 고유 동작에는 근거를 적는다. 예: `// USS: flex-direction 기본값은 column (uss-reference §3)`
- 읽은 값과 측정한 값을 주석에서 구분한다.

자세한 기준과 지난 판단은 `docs/code-conventions.md`에 있다.

## 작업 방식

- 작업을 시작할 때 `docs/progress.md`의 "현재 위치"와 "다음 할 일"을 읽는다.
- 작업을 끝낼 때 `.claude/skills/devlog/SKILL.md`의 절차로 `docs/progress.md`를 갱신한다. 결정 기록과 세션 로그의 기존 문장은 고치지 않는다.
- 외부 기여 PR에서는 `docs/progress.md`를 갱신하지 않는다. 메인테이너가 기록한다.
- 커밋하기 전에 `git diff`를 읽고 고정 테스트와 범위 밖 파일이 바뀌지 않았는지 확인한다.
- 같은 문제를 서로 다른 방법으로 3번 시도해도 안 되면 멈추고 보고한다.
- `main` 머지, npm 배포, 태그는 사람의 승인을 받고 한다.
- 커밋, PR, 이슈에 실명, 이메일, 로컬 경로를 새로 적지 않는다.

## 필요할 때 읽는 문서

| 작업 | 문서 |
|---|---|
| USS 속성, 셀렉터, 단위, 6.7 실측 | `docs/uss-reference.md` |
| 테스트 작성, Unity 측정 | `docs/verification.md` |
| API 확장, 함수 헤더 | `docs/code-conventions.md` |
| 구조, 소유권 | `docs/architecture.md` |
| 정확도 수치 인용 | `docs/accuracy.md` |
| 지원 범위, 미룬 일 | `docs/supported.md`, `docs/backlog.md` |
| 기여 절차, PR 기준 | `CONTRIBUTING.md` |
