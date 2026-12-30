# 📆 LeaveCalc (`leave-calc`) — 교원 복무(연가·육아시간·경조사·병가·출산휴가) 법정 일수 시뮬레이터 & 상신 도우미 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **File Search Store(「교육부 교원 복무업무 처리요령」 PDF 영구 색인) + `Code Execution` 교차 검산**을 **100% 로컬 결정론적 교원 복무 일수 계산기**와 결합하여, 재직기간·휴직 복직 비례 연가, 토·공휴일 제외 경조사 휴가, 역일 기준 출산전후휴가(90/120일), 육아시간·모성보호시간, 일반/공무상 병가 가능 여부를 조항 출처(`file_citation`)와 함께 즉시 판정하고 **나이스(NEIS) 복무 상신 사유 문구·필수 증빙 체크리스트·복무 안내 확인서(`.hwpx`)**를 생성하는 **Vite + React + TypeScript 기반 교원 복무 지원 웹앱**입니다.
>
> * **영어 프로젝트명**: `LeaveCalc`
> * **권장 프로젝트 폴더명**: `leave-calc`

> [!IMPORTANT]
> **공식 Gemini API 도구 제약 준수 (`file_search` + `code_execution` 2단계 분리)**
> * 공식 문서상 **`file_search` 도구는 `code_execution`이나 `google_search`와 단일 API 호출 안에서 결합할 수 없습니다.**
> * 따라서 본 설계는 **Layer 1(100% 오프라인 로컬 법정 일수 계산기)** → **Stage 1(`file_search` 단독 + JSON으로 색인된 복무요령 PDF에서 근거 조항·예외 조건·병행 가능 여부 + `file_citation` 추출)** → **Stage 2(`code_execution` 교차 검산 + 나이스 상신 사유 문구 생성)**의 **분리 파이프라인**을 엄격히 따릅니다.

> [!CAUTION]
> **교직원 개인정보 보호(Zero-PII) & 최종 결재 확인 고지**
> * 교사 실명, 소속 학교명, 가족 성명, 진단명은 절대 API로 전송하지 않으며 오직 **익명 수치 조건(재직연수, 휴직기간, 복무유형, 시작일, 자녀 출생연월)**만 처리합니다.
> * 복무 규정은 시도교육청별 세부 지침이나 법령 개정에 따라 달라질 수 있으므로, 모든 계산 결과에는 **최종 결재권자(교감·교장·복무담당자) 확인 안내 및 원문 조항 출처**를 함께 표시합니다.

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 전 교직원(신규·저경력 교사, 출산·육아 복직 교사), 교무실 복무 상신 검토 담당자, 교감
* **해결하는 현장 Pain Point**:
  1. **연가 비례 산정 & 경조사·출산휴가 역일/영업일 혼동**: "육아휴직 6개월 후 복직 시 남은 연가일수는?", "금요일에 조부상 발생 시 토·일·공휴일을 뺀 경조사 휴가 종료일은?", "다태아 출산휴가 120일 중 출산 후 최소 60일 보장 계산은?"처럼 날짜 규칙이 제각각이라 매번 복무요령 PDF를 뒤지는 불편함.
  2. **복무 병행 가능 여부 혼선**: "육아시간(1일 2시간)을 쓴 날 관내 출장이나 초과근무·연가(조퇴)를 함께 쓸 수 있는가?" 같은 실무 예외 규정을 근거 조항 없이 구두로 확인하다 감사 지적을 받는 위험.
  3. **나이스 상신 사유·증빙 서류 누락**: 복무 유형마다 필요한 증빙(가족관계증명서, 진료확인서, 진단서, 사망진단서 등)과 나이스 상신 사유 작성 요령을 즉시 안내.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ leave-calc (Vite + React + TypeScript Zero-PII BYOK SPA)"]
        Vault["📚 교원 복무업무 처리요령 PDF 서고<br/>교육부·시도교육청 복무요령 영구 색인 (File Search Store, 1GB 무료)"]
        SimForm["🧮 5대 복무 시뮬레이터 입력 폼<br/>연가(비례산정) · 경조사 · 출산전후휴가 · 육아/모성보호시간 · 병가/공가"]
        LocalCalc["✅ Layer 1: 100% 로컬 법정 일수 계산기 (오프라인 가능)<br/>한국 공휴일 캘린더 · 역일(출산)/영업일(경조사) 자동 구분 계산"]
        Dash["📊 복무 판정 & 근거 확인 워크스페이스<br/>계산 결과 타임라인 · 조항 원문 출처(file_citation) · 나이스 상신 문구"]
        Export["📦 출력 엔진<br/>복무 검토 확인서 .hwpx · 나이스 상신 사유 복사 · 증빙 체크리스트 · .ics"]
        DB[("💾 IndexedDB & localStorage<br/>API 키 · File Search Store ID · 시도별 복무요령 버전 메타")]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 2단계 분리 파이프라인 (file_search 제약 준수)"]
        Store[("🗄️ Gemini File Search Store<br/>복무업무 처리요령 PDF 영구 색인 (48h 만료 없음)")]
        S1["Stage 1: 복무요령 근거 조항 & 예외 규정 조회<br/>tools: file_search 단독 + JSON Schema · thinking: minimal<br/>근거 페이지/조항 · 병행 가능 여부 · 증빙 서류 + file_citation"]
        S2["Stage 2: 일수 교차 검산 & 나이스 상신 문구 생성<br/>tools: code_execution · thinking: medium · JSON Schema<br/>로컬 계산 검산 · 주의사항 요약 · 나이스 복무 상신 사유 2종"]
    end

    Vault -->|"복무요령 PDF"| Store
    SimForm --> LocalCalc
    LocalCalc -->|"오프라인 단독 계산: 즉시 결과 표시"| Dash
    SimForm -->|"익명 복무 조건"| S1
    Store <--> S1
    S1 -->|"근거 조항 + file_citation"| S2
    LocalCalc --> S2 --> Dash --> Export
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 5대 복무 계산 탭 전환, 달력 타임라인 시각화, GitHub Pages 배포 |
| **스타일링** | **Tailwind CSS v4** + `lucide-react` | 복무 시작~종료일 미니 달력(공휴일·휴가일 색 구분), 근거 조항 카드 |
| **Gemini API 연동** | **`@google/genai` (Interactions + File Search API)** | `gemini-3.5-flash-lite`, `file_search`(`file_citation`), `code_execution`, `response_format` |
| **로컬 복무 엔진 / 저장** | 커스텀 **교원 복무 규정 계산기 + 한국 공휴일 캘린더** + **`idb`** + **Zod** | API 없이도 100% 결정론적 법정 일수 계산(역일 vs 영업일 구분) |
| **`.hwpx` / `.ics` 출력** | **`jszip`** (OWPML `.hwpx` 확인서) + **RFC 5545 `.ics`** | 교무실·결재 참고용 복무 검토 확인서 `.hwpx` 및 개인 일정 `.ics` 생성 |
| **테스트** | **Vitest** + **Playwright** | 재직기간별 연가, 휴직 월할 비례, 경조사 토·공휴일 제외, 출산 90/120일 역일 경계 테스트 |

---

## 3. Layer 1: 100% 로컬 결정론적 교원 복무 일수 계산기 (`leaveRuleCalculator.ts`)

| 복무 유형 | 결정론적 계산 규칙 (국가공무원 복무규정·교원 예규 기준, 커스텀 수정 가능) | 토·공휴일 포함 여부 |
| :--- | :--- | :---: |
| **연가 & 복직 비례 연가** | 재직기간별 기본 연가(1년 미만 11일 ~ 6년 이상 21일), 휴직 시 `(12 - 휴직월수) / 12 × 기본연가` (소수 첫째 자리 반올림 규칙 적용) | **제외** (수업/근무일) |
| **경조사 휴가** | 본인 결혼(5일), 배우자 출산(10일 → 최근 개정 기준 설정 가능), 부모/배우자 사망(5일), 조부모·외조부모 사망(3일) 등 | **제외** (주말·공휴일 건너뜀!) |
| **출산전후휴가** | 단태아 **90일**(출산 후 45일 이상 확보), 다태아 **120일**(출산 후 60일 이상 확보) 역일 계산 | **포함** (연속 역일!) |
| **육아시간 / 모성보호시간** | 만 8세 이하 또는 초2 이하 자녀 대상 36개월 범위 1일 2시간 / 임신 중 1일 2시간(지각·조퇴·외출 형태) | 근무일 기준 시간 차감 |
| **일반병가 / 공무상병가** | 연 60일 한도(연 누계 6일 초과 시 의사 진단서 필수 알림!) / 공무상병가 연 180일 | 30일 이상 시 포함 규칙 반영 |

---

## 4. Layer 2: `gemini-3.5-flash-lite` 2단계 분리 파이프라인

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as 교사·복무 담당자
    participant App as leave-calc 앱 (Zero-PII)
    participant Local as Layer 1: 로컬 복무 계산기
    participant S1 as Stage 1: 복무요령 근거 검색<br/>(file_search 단독 + JSON)
    participant S2 as Stage 2: 검산 & 상신 사유 생성<br/>(code_execution + medium)

    Teacher->>App: 복무 유형 선택(예: 경조사/육아시간 병행 문의) + 익명 날짜·기간 입력
    App->>Local: 공휴일 반영 시작일~종료일 · 일수 · 진단서 필요 여부 즉시 계산
    Local-->>Teacher: 오프라인 1차 계산 결과 및 미니 달력 즉시 표시
    opt [📖 복무요령 근거 확인 & 상신 문구 생성] 클릭 시
        App->>S1: 복무요령 File Search Store에서 관련 조항·병행 예외·증빙 검색 (file_search 단독)
        S1-->>App: 원문 조항 발췌 + 병행 가능 판정 + file_citation JSON
        App->>S2: 로컬 계산 결과 + 추출 조항 + code_execution 교차 검산
        S2-->>App: 최종 체크 요약 · 나이스 상신 사유 문구 2종 · 증빙 체크리스트 JSON
    end
    App-->>Teacher: 근거 조항 카드 · 상신 문구 1클릭 복사 · 확인서(.hwpx) 활성화
```

```typescript
// Stage 1: 교원 복무업무 처리요령 PDF 근거 조항 검색 (file_search 단독!)
const stage1Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `복무 유형: ${query.leaveType}
질의 상황(익명): ${query.scenarioSummary}
업로드된 「교원 복무업무 처리요령」 PDF에서 이 상황에 직접 적용되는 근거 조항, 병행 사용 가능/불가 예외 규정, 필수 증빙서류를 원문 그대로 발췌해 JSON으로 반환해줘.
문서에 근거가 없으면 foundInManual: false로 표시하고 절대 추측하지 말 것.`,
  tools: [{ type: "file_search", file_search_store_names: [manualStoreName] }],
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: leaveRuleCitationJsonSchema,
  },
  generation_config: { thinking_level: "minimal" },
});
```

---

## 5. 출력 엔진 설계 & 프로젝트 디렉토리 구조 (`leave-calc/`)

* **복무 검토 확인서 `.hwpx` (`leaveConfirmHwpxBuilder.ts`)**: `JSZip` + `mimetype` 무압축(`STORE`), A4 공문 여백, ① 복무 산정 결과 요약 표(시작~종료일, 적용 일수, 공휴일 제외/포함 근거), ② **「교원 복무업무 처리요령」 원문 조항 인용 표(`<hp:tbl>`)**, ③ 필수 증빙 체크리스트 및 나이스 상신 사유 예시 수록.

```text
leave-calc/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── leaveCalc.ts                # LeaveCategory, LeaveSimulationInput, LeaveCalcResult, ManualCitation
    ├── constants/
    │   ├── koreanHolidays.ts           # 연도별 법정 공휴일·대체공휴일
    │   └── leaveRuleTables.ts          # 재직기간별 연가표, 경조사 일수표, 병가 6일 진단서 기준
    ├── schemas/
    │   └── leaveSchemas.ts             # Stage 1·2 JSON Schema & Zod 검증기
    ├── services/
    │   ├── calc/
    │   │   └── leaveRuleCalculator.ts  # 연가 비례산정·경조사(영업일)·출산(역일)·육아시간·병가 결정론적 계산기
    │   ├── gemini/
    │   │   ├── geminiClient.ts         # @google/genai 래퍼
    │   │   ├── manualStoreService.ts   # 복무요령 PDF File Search Store 색인 & file_citation 파서
    │   │   └── leaveAuditPipeline.ts   # Stage 1(file_search 단독) → Stage 2(code_execution 단독)
    │   ├── export/
    │   │   ├── leaveConfirmHwpxBuilder.ts # 복무 검토 확인서 .hwpx 빌더 (mimetype STORE)
    │   │   ├── leaveIcsExporter.ts     # 개인 복무 일정 .ics
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, leaveSectionXml.ts
    │   └── storage/
    │       └── leaveDb.ts              # IndexedDB Store ID · 시도별 기준 커스텀 설정
    ├── hooks/
    │   └── useLeaveSimulator.ts
    ├── components/
    │   ├── ManualVaultBar.tsx          # 복무요령 PDF 색인 상태 & 1GB 용량 게이지
    │   ├── LeaveSimulatorTabs.tsx      # 5대 복무 계산 입력 폼 + 미니 달력 시각화
    │   └── ResultAndCitationPane.tsx   # 계산 결과 + 원문 조항 카드 + 나이스 사유 복사 + .hwpx
    └── __tests__/
        ├── leaveRuleCalculator.test.ts # 비례연가·경조사(주말/공휴일 제외)·출산 90/120일(역일)·병가 6일 초과 테스트
        └── leaveConfirmHwpxBuilder.test.ts # .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
```

---

## 6. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>한국 공휴일 &<br/>5대 복무 로컬 계산기"] --> P2["Phase 2<br/>복무요령 PDF 서고 &<br/>Stage 1 근거 검색"]
    P2 --> P3["Phase 3<br/>Stage 2 교차 검산 &<br/>나이스 상신 문구"]
    P3 --> P4["Phase 4<br/>미니 달력 UI &<br/>확인서 .hwpx/.ics"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `leaveRuleCalculator`: 금요일 발생 5일 경조사 휴가가 토·일·대체공휴일을 건너뛰어 정확한 종료일을 산출하는지, 출산휴가 90일은 공휴일 포함 역일로 정확히 계산되는지, 일반병가 누계 7일째에 "의사 진단서 필수" 경고가 뜨는지 검증.
  * `leaveConfirmHwpxBuilder`: `mimetype` 무압축 최우선 배치 및 조항 인용 표 XML 유효성 검증.
* **수동 실사용 검증**: 교육부 공개 「교원 복무업무 처리요령」 PDF를 색인한 뒤 ① "육아시간 사용일 초과근무 가능 여부", ② "휴직 5개월 복직 시 연가일수" 2개 시나리오에서 정확한 `file_citation` 페이지 근거와 한컴 한글 `.hwpx` 확인서가 출력되는지 확인.
