import { useState } from "react";
import { CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";

interface AuditCheckItem {
  id: string;
  category: string;
  title: string;
  risk: "높음" | "보통";
  remediation: string;
}

const AUDIT_SELF_CHECK_ITEMS: AuditCheckItem[] = [
  {
    id: "sick-cert-6d",
    category: "병가",
    title: "연 누계 6일 초과 일반병가에 의사 진단서가 모두 첨부되었는가?",
    risk: "높음",
    remediation: "7일째부터 진료확인서·소견서가 아닌 의사 진단서 필수 첨부 확인",
  },
  {
    id: "sick-30d-holiday",
    category: "병가",
    title: "연속 30일 이상 계속 병가 시 토·일·공휴일이 일수에 산입되었는가?",
    risk: "높음",
    remediation: "30일 미만은 공휴일 제외, 30일 이상 계속 사용은 공휴일 포함 역일 산정",
  },
  {
    id: "childcare-overtime",
    category: "육아·모성",
    title: "육아시간·모성보호시간 사용일에 시간외근무(초과근무) 명령이 없는가?",
    risk: "높음",
    remediation: "초과근무 대장과 나이스 복무 대장을 교차 대조하여 중복분 정정",
  },
  {
    id: "childcare-min4h",
    category: "육아·모성",
    title: "육아시간·모성보호시간과 연가(조퇴) 병행 시 1일 최소 4시간 근무를 확보했는가?",
    risk: "높음",
    remediation: "2시간 육아시간 + 4시간 반일연가 동시 사용 불가(최소근무 4시간 미달)",
  },
  {
    id: "article41-plan",
    category: "41조 연수",
    title: "방학 중 교육공무원법 제41조 연수에 사전 연수계획서와 사후 확인이 구비되었는가?",
    risk: "높음",
    remediation: "사적 여행·단순 휴식 목적의 41조 연수 신청은 연가로 정정 상신",
  },
  {
    id: "article41-overseas",
    category: "41조 연수",
    title: "국외 제41조 연수와 공무외 국외여행(연가)이 명확히 구분되었는가?",
    risk: "높음",
    remediation: "개인 관광 일정이 포함된 날은 반드시 연가로 분리 신청",
  },
  {
    id: "family-event-proof",
    category: "경조사",
    title: "경조사 특별휴가 사후 증빙서류(가족관계증명서·사망진단서·청첩장 등)를 확인했는가?",
    risk: "보통",
    remediation: "복귀 후 7일 이내 교무실/행정실 증빙 확인 및 비공개 보관",
  },
  {
    id: "spouse-birth-120d",
    category: "경조사",
    title: "배우자 출산휴가 분할 사용이 출산일로부터 120일 이내·최대 3회 범위인가?",
    risk: "보통",
    remediation: "회차별 합계 일수(20일/다태아 25일) 및 120일 기한 초과 여부 점검",
  },
  {
    id: "maternity-post45",
    category: "출산휴가",
    title: "출산전후휴가 종료일이 출산 후 최소 45일(다태아 60일) 이상 확보되었는가?",
    risk: "높음",
    remediation: "출산 지연 등으로 출산 후 일수 미달 시 종료일 연장 또는 조정 확인",
  },
  {
    id: "annual-class-day",
    category: "연가",
    title: "수업일 중 연가 사용 시 특별한 사유 기재 및 수업 결·보강 조치가 완료되었는가?",
    risk: "보통",
    remediation: "교원휴가 예규 기준 사유 기재 및 결·보강 대장 기록 확인",
  },
  {
    id: "year-boundary-split",
    category: "연도경계",
    title: "12월 말~1월 초에 걸친 연가·병가가 연도별로 분리 상신되었는가?",
    risk: "보통",
    remediation: "당해 연도 말일까지 1건, 익년 1월 1일부터 1건으로 분리 상신",
  },
  {
    id: "contract-teacher-limit",
    category: "기간제",
    title: "기간제교사의 연차·유급병가 한도가 소속 시도 계약제교원 지침과 일치하는가?",
    risk: "보통",
    remediation: "계약기간(6개월/1년)별 유급병가 한도 초과 시 무급 전환 여부 확인",
  },
];

export function AuditSelfCheckCard() {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  const checkedCount = AUDIT_SELF_CHECK_ITEMS.filter((i) => checkedMap[i.id]).length;
  const percent = Math.round((checkedCount / AUDIT_SELF_CHECK_ITEMS.length) * 100);
  const uncheckedHighRisk = AUDIT_SELF_CHECK_ITEMS.filter(
    (i) => i.risk === "높음" && !checkedMap[i.id]
  ).length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            <span>학기말·연말 교무실 복무 감사 자가점검 (12항목)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            교육청 종합감사 최다 지적 사례를 사전 점검하는 교감·복무담당자 체크리스트입니다.
          </p>
        </div>

        {checkedCount > 0 && (
          <button
            type="button"
            onClick={() => setCheckedMap({})}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
            <span>초기화</span>
          </button>
        )}
      </div>

      {/* 점검 완료율 요약 */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            점검 완료율: {checkedCount} / {AUDIT_SELF_CHECK_ITEMS.length} ({percent}%)
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              uncheckedHighRisk === 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {uncheckedHighRisk === 0
              ? "고위험 항목 점검 완료"
              : `고위험 미점검 ${uncheckedHighRisk}건`}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-teal-600 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* 12항목 체크리스트 */}
      <ul className="mt-3 space-y-2">
        {AUDIT_SELF_CHECK_ITEMS.map((item) => {
          const checked = !!checkedMap[item.id];
          return (
            <li
              key={item.id}
              className={`rounded-xl border p-3 transition-colors ${
                checked
                  ? "border-emerald-200 bg-emerald-50/40"
                  : "border-slate-200 bg-white"
              }`}
            >
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    setCheckedMap((prev) => ({
                      ...prev,
                      [item.id]: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-teal-700"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      {item.category}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.risk === "높음"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      위험도 {item.risk}
                    </span>
                    {checked && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    )}
                  </div>
                  <p
                    className={`mt-1 font-semibold leading-snug ${
                      checked ? "text-slate-400 line-through" : "text-slate-900"
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    조치 가이드: {item.remediation}
                  </p>
                </div>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
