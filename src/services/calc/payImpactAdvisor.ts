import type {
  LeaveCalcResult,
  PayImpactGuide,
  TeacherEmploymentType,
} from "../../types/leaveCalc";

/**
 * 교원 복무 유형별 보수·수당 영향 참고 가이드 (결정론적 일반 원칙)
 * - 실제 급여 산정은 「공무원보수규정」·시도별 계약제교원 지침에 따라 행정실 급여담당자 최종 확인 필요
 */
export function buildPayImpactGuide(
  result: LeaveCalcResult,
  employmentType: TeacherEmploymentType = "regular"
): PayImpactGuide {
  const isContract = employmentType === "contract";

  switch (result.category) {
    case "annual":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (법정 연가 한도 내 사용 시)",
        performanceBonusNote: "정상 출근 간주 — 성과상여금 실근무기간 산입",
        keyNotes: [
          isContract
            ? "기간제교사의 미사용 연차수당 지급 여부는 계약기간(1년 이상 여부) 및 시도 지침에 따라 행정실 확인이 필요합니다."
            : "국공립 교원은 방학(휴업일) 특성상 일반직 공무원과 달리 미사용 연가보상비가 지급되지 않습니다.",
          "연가 한도 초과 결근 처리 시 보수 일할 감액 및 정액급식비 감액 대상이 됩니다.",
        ],
      };

    case "family_event":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음",
        performanceBonusNote: "특별휴가 기간은 성과상여금 실근무기간에 정상 산입",
        keyNotes: [
          "경조사 특별휴가는 법정 일수 범위 내 전액 유급 처리됩니다.",
          isContract
            ? "기간제교사도 교육청 계약제교원 지침에 따라 정규 교원에 준하여 경조사 유급휴가가 적용됩니다."
            : "원격지 왕복 가산일수(최대 2일)도 기관장 승인 시 유급으로 인정됩니다.",
        ],
      };

    case "maternity":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact:
          "출산전후휴가 기간 중 보수 전액 지급 (정액급식비·교직수당 등 지급 기준은 급여담당자 확인)",
        performanceBonusNote:
          "출산전후휴가 기간은 성과상여금 실근무기간 산정 시 통상 근무기간으로 인정(시도별 평가 지침 확인)",
        keyNotes: [
          "출산전후휴가(90/120/100일)는 법정 유급 특별휴가입니다.",
          "출산전후휴가 직후 육아휴직 전환 시 육아휴직수당 산정 기준일(최초 3개월/6개월 상한액)을 행정실과 사전 확인하세요.",
        ],
      };

    case "childcare_maternal_time":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (1일 2시간 이내 유급 특별휴가)",
        performanceBonusNote: "정상 근무 간주 (호봉 승급·성과상여금 불이익 없음)",
        keyNotes: [
          "육아시간·모성보호시간 사용일은 시간외근무수당(초과근무) 명령 및 지급이 제한됩니다.",
          "관내 출장 병행 시 실제 출장 시간(4시간 이상/미만)에 따라 출장 여비 지급액이 달라집니다.",
        ],
      };

    case "sick_official": {
      if (result.categoryLabel === "공가") {
        return {
          payStatus: "전액 유급",
          mealAllowanceImpact: "감액 없음",
          performanceBonusNote: "정상 근무 간주",
          keyNotes: [
            "국가건강검진·예비군·투표 등 법정 공가는 전액 유급 처리됩니다.",
          ],
        };
      }
      if (result.categoryLabel === "공무상병가") {
        return {
          payStatus: "전액 유급",
          mealAllowanceImpact: "공무상 요양승인 연계 시 보수 전액 지급",
          performanceBonusNote: "공무상 질병·부상 휴가 기간 평가 지침 별도 확인",
          keyNotes: [
            "공무원연금공단 공무상 요양승인 결정 전 일반병가로 선처리 후 소급 전환될 수 있습니다.",
          ],
        };
      }
      const isLongSick = result.appliedDays >= 30;
      return {
        payStatus: isContract ? "기관별·지침 확인" : "전액 유급",
        mealAllowanceImpact: isLongSick
          ? "연속 30일 이상 장기 병가 시 정액급식비·교통보조 등 일부 수당 일할 감액 여부 확인 필요"
          : "단기 일반병가(연 60일 한도 내) 봉급·정액급식비 감액 없음",
        performanceBonusNote:
          "장기 병가 누적 시 성과상여금 평가대상 실근무기간(통상 2개월 이상) 충족 여부 확인",
        keyNotes: [
          isContract
            ? "기간제교사는 계약기간별 유급병가 한도 초과 시 무급병가로 전환되므로 소속 교육청 계약제교원 지침을 반드시 확인하세요."
            : "일반병가 연 60일 초과 후 질병휴직 전환 시 봉급 지급률(1년 이내 70% 등)이 달라집니다.",
        ],
      };
    }

    case "family_care": {
      const paid = result.paidFamilyCareDays ?? 0;
      const unpaid = result.unpaidFamilyCareDays ?? 0;
      if (unpaid > 0 && paid > 0) {
        return {
          payStatus: "부분 유급/혼합",
          mealAllowanceImpact: `무급 ${unpaid}일분에 대해 봉급·정액급식비 일할 감액 적용`,
          performanceBonusNote: "무급 가족돌봄휴가 일수만큼 월 보수 일할 계산",
          keyNotes: [
            `금회 신청 중 유급 ${paid}일은 보수 전액 지급, 무급 ${unpaid}일은 무급 처리됩니다.`,
            "보수 감액을 피하려면 잔여 연가 활용과 비교해 선택하세요.",
          ],
        };
      }
      if (unpaid > 0 && paid === 0) {
        return {
          payStatus: "무급(일할 감액)",
          mealAllowanceImpact: `무급 ${unpaid}일분에 대해 봉급 및 정액급식비 일할 감액`,
          performanceBonusNote: "무급 가족돌봄휴가 기간은 보수 일할 감액 대상",
          keyNotes: [
            "일반 가족(부모·배우자 등) 돌봄 사유는 무급 가족돌봄휴가입니다.",
            "재직기간 산입 여부는 행정실 인사·급여담당자 기준을 확인하세요.",
          ],
        };
      }
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (유급 가족돌봄휴가 한도 내)",
        performanceBonusNote: "정상 근무 간주",
        keyNotes: [
          "자녀 학교 공식 행사·진료 동행 등 유급 한도(연 2~3일) 내 사용 시 보수 감액이 없습니다.",
        ],
      };
    }

    case "special_maternal":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (법정 모성·난임 특별휴가)",
        performanceBonusNote: "특별휴가 기간 정상 근무 간주",
        keyNotes: [
          "임신검진휴가·난임치료시술휴가·유산/사산휴가는 모두 법정 유급 특별휴가입니다.",
        ],
      };

    case "article41_training":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (근무지 외 연수 승인 시 정상 근무와 동일)",
        performanceBonusNote: "정상 근무 간주 (호봉·성과상여금 영향 없음)",
        keyNotes: [
          "제41조 연수 승인 기간은 근무지 외 직무 연수로 보아 보수가 전액 지급됩니다.",
          "단, 사적 해외여행 등 목적 외 사용이 감사에서 확인되면 복무 위반 및 연가 소급 정정 대상이 됩니다.",
        ],
      };

    case "long_service":
      return {
        payStatus: "전액 유급",
        mealAllowanceImpact: "감액 없음 (장기재직 특별휴가)",
        performanceBonusNote: "특별휴가 기간 정상 근무 간주",
        keyNotes: [
          "2025년 7월 신설된 장기재직휴가(10년↑ 5일, 20년↑ 7일)는 법정 유급 특별휴가입니다.",
          "재직기간 구간 내 분할 사용 가능 여부 및 소멸 시효는 소속 시도교육청 세부 지침을 확인하세요.",
        ],
      };
  }
}
