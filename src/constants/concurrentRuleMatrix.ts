export type MatrixRuleStatus = "allowed" | "restricted" | "prohibited";

export interface ConcurrentRuleEntry {
  id: string;
  pairTitle: string;
  primaryLeave: string;
  secondaryAction: string;
  status: MatrixRuleStatus;
  shortVerdict: string;
  principle: string;
  auditCheckpoint: string;
  manualQueryPrompt: string;
}

/**
 * 교무실 최다 복무 병행 가능 여부 매트릭스 (교육부 교원 복무업무 처리요령 표준 기준)
 */
export const CONCURRENT_RULE_MATRIX: ConcurrentRuleEntry[] = [
  {
    id: "childcare_overtime",
    pairTitle: "육아시간 × 시간외근무(초과근무)",
    primaryLeave: "육아시간 (1일 2시간)",
    secondaryAction: "초과근무 명령",
    status: "prohibited",
    shortVerdict: "원칙 불가",
    principle:
      "육아시간을 사용한 날에는 자녀 돌봄 취지상 시간외근무(초과근무)를 명할 수 없습니다.",
    auditCheckpoint: "나이스 초과근무 사전 결재 시 동일 일자 육아시간 중복 여부 확인",
    manualQueryPrompt:
      "육아시간을 사용한 날 시간외근무(초과근무) 명령이 가능한지 복무요령 원문 조항을 확인해 주세요.",
  },
  {
    id: "maternal_overtime",
    pairTitle: "모성보호시간 × 시간외근무(초과근무)",
    primaryLeave: "모성보호시간 (1일 2시간)",
    secondaryAction: "초과근무 명령",
    status: "prohibited",
    shortVerdict: "절대 불가",
    principle:
      "임신 중인 여성 교원은 모성보호시간 사용 여부와 무관하게 원칙적으로 시간외근무를 명할 수 없습니다.",
    auditCheckpoint: "임신 교원 초과근무·야간 당직 편성 제외 확인",
    manualQueryPrompt:
      "모성보호시간 사용일 및 임신 중인 교원의 시간외근무 금지 규정을 원문 조항으로 확인해 주세요.",
  },
  {
    id: "childcare_half_annual",
    pairTitle: "육아시간 × 반일연가(조퇴·외출)",
    primaryLeave: "육아시간 (2시간)",
    secondaryAction: "연가(4시간 이하)",
    status: "restricted",
    shortVerdict: "조건부 가능 (최소근무 4h)",
    principle:
      "육아시간 사용일에도 1일 최소근무시간(4시간, 점심시간 제외)이 확보되어야 하므로 2시간 육아시간 + 2시간 이내 연가만 가능합니다. 4시간 반일연가 + 2시간 육아시간은 근무 2시간만 남아 원칙 불가합니다.",
    auditCheckpoint: "당일 실제 근무시간 합계가 4시간 이상인지 계산 확인",
    manualQueryPrompt:
      "육아시간(1일 2시간)과 같은 날 연가(조퇴·지각·외출)를 병행할 때 1일 최소 근무시간 4시간 기준을 원문에서 확인해 주세요.",
  },
  {
    id: "childcare_local_trip",
    pairTitle: "육아시간 × 관내 출장",
    primaryLeave: "육아시간 (1~2시간)",
    secondaryAction: "관내 출장",
    status: "restricted",
    shortVerdict: "시간 비중복 시 가능",
    principle:
      "출장 시간과 육아시간이 겹치지 않고 1일 최소근무시간(출장 포함 4시간 이상)을 충족하면 가능합니다. 단, 출장 여비는 실제 출장 소요시간(4시간 이상/미만) 기준으로 산정합니다.",
    auditCheckpoint: "나이스 출장 시간대·육아시간 시간대 중복 여부 및 여비 구간 점검",
    manualQueryPrompt:
      "육아시간 사용일에 관내 출장을 병행할 수 있는지, 시간 중복 및 여비 산정 기준을 복무요령 원문에서 확인해 주세요.",
  },
  {
    id: "maternal_and_childcare",
    pairTitle: "모성보호시간 × 육아시간 (동일 일자)",
    primaryLeave: "모성보호시간",
    secondaryAction: "육아시간 (기존 자녀)",
    status: "prohibited",
    shortVerdict: "동일 일자 중복 불가",
    principle:
      "임신 중인 교원이 기존 자녀로 육아시간 대상이더라도 같은 날 모성보호시간과 육아시간을 중복 사용할 수 없습니다.",
    auditCheckpoint: "임신 기간 중에는 모성보호시간(또는 육아시간 중 택1)만 상신",
    manualQueryPrompt:
      "임신 중인 교원이 같은 날 모성보호시간과 육아시간을 중복 사용할 수 있는지 원문 조항을 확인해 주세요.",
  },
  {
    id: "sick_then_annual",
    pairTitle: "일반병가 × 연가 연속 사용",
    primaryLeave: "일반병가",
    secondaryAction: "연가 연속 연결",
    status: "allowed",
    shortVerdict: "가능 (누계·휴일 주의)",
    principle:
      "병가 종료 후 연가를 이어서 사용할 수 있습니다. 다만 병가 단독 30일 이상 계속 사용 시 공휴일 산입 여부와 병가 연 누계 6일 초과 진단서 요건은 별도로 적용됩니다.",
    auditCheckpoint: "병가 누계 6일 초과 진단서 첨부 및 수업 결·보강 계획 확인",
    manualQueryPrompt:
      "일반병가 직후에 연가를 연속해서 사용할 때 공휴일 산입이나 진단서 제출 기준이 어떻게 적용되는지 확인해 주세요.",
  },
  {
    id: "family_event_then_annual",
    pairTitle: "경조사 특별휴가 × 연가 연속 사용",
    primaryLeave: "경조사 휴가",
    secondaryAction: "연가 연속 사용",
    status: "allowed",
    shortVerdict: "가능",
    principle:
      "경조사 휴가 종료 익일부터 연가를 연속 신청할 수 있습니다. 경조사 기간 중 토·공휴일은 제외되며, 이어지는 연가도 근무일 기준 차감됩니다.",
    auditCheckpoint: "수업일 중 연가 연결 시 사유 및 결보강 조치 명시",
    manualQueryPrompt:
      "경조사 특별휴가 직후에 연가를 이어서 사용할 수 있는지 복무요령 기준을 확인해 주세요.",
  },
  {
    id: "article41_and_trip",
    pairTitle: "제41조 연수 × 출장/연가 (동일 일자)",
    primaryLeave: "교육공무원법 제41조 연수",
    secondaryAction: "출장 또는 연가",
    status: "restricted",
    shortVerdict: "시간 분리 시 가능",
    principle:
      "방학(휴업일) 중 41조 연수와 동일 일자 출장·연가는 시간이 중복되지 않도록 분리 상신해야 하며, 사적 해외여행 목적의 41조 연수 남용은 감사 지적 대상입니다.",
    auditCheckpoint: "연수 계획서(목적·장소·내용) 사전 결재 및 사후 결과 확인",
    manualQueryPrompt:
      "방학 중 교육공무원법 제41조 연수의 허가 기준, 연수계획서 작성 및 출장·연가와의 구분 기준을 원문에서 확인해 주세요.",
  },
];
