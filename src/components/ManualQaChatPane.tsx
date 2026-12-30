import { useState } from "react";
import {
  BookOpen,
  Loader2,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { formatGeminiError } from "../services/gemini/geminiClient";
import { askManualQaTurn } from "../services/gemini/manualQaService";
import type { ManualQaMessage, ManualVaultRecord } from "../types/leaveCalc";

interface ManualQaChatPaneProps {
  apiKey: string;
  vault: ManualVaultRecord | null;
  onOpenSettings: () => void;
}

const FAQ_CHIPS = [
  "국가건강검진 다음날 대장내시경 용종 제거 시 공가인가요, 병가인가요?",
  "방학 중 공무외 국외여행 시 나이스 상신 절차와 제41조 연수 구분은?",
  "외할머니 팔순 잔치는 경조사 휴가 대상인가요?",
  "육아시간 사용일에 관내 출장 3시간을 병행하면 여비가 지급되나요?",
  "기간제교사도 경조사 특별휴가와 가족돌봄휴가(유급)가 적용되나요?",
  "연가 당겨쓰기 가능한 최대 일수와 재직기간 기준을 알려주세요.",
];

export function ManualQaChatPane({
  apiKey,
  vault,
  onOpenSettings,
}: ManualQaChatPaneProps) {
  const [messages, setMessages] = useState<ManualQaMessage[]>([]);
  const [previousInteractionId, setPreviousInteractionId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canChat = Boolean(apiKey && vault?.storeName);

  const handleSend = async (questionText?: string) => {
    const text = (questionText ?? draft).trim();
    if (!text || loading) return;
    setError(null);

    if (!apiKey) {
      setError("먼저 상단 'API 키 · 기준 설정'에서 Google AI Studio API 키를 연결해 주세요.");
      return;
    }
    if (!vault?.storeName) {
      setError("먼저 상단 '복무요령 PDF 서고'에 교원 복무업무 처리요령 PDF를 1회 업로드해 주세요.");
      return;
    }

    const userMsg: ManualQaMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!questionText) setDraft("");
    setLoading(true);

    try {
      const res = await askManualQaTurn({
        apiKey,
        manualStoreName: vault.storeName,
        question: text,
        previousInteractionId,
      });
      setPreviousInteractionId(res.interactionId);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.answerText,
          citations: res.citations,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(formatGeminiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return; // IME 안전 Enter 처리
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleReset = () => {
    setMessages([]);
    setPreviousInteractionId(null);
    setError(null);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <MessageCircleQuestion className="h-4 w-4 text-teal-700" />
            <span>복무요령 PDF 다중 턴 Q&amp;A 상담</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            어느 복무 유형인지 애매한 현장 질문을 색인된 PDF 원문(file_citation)으로 연속 질의합니다.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
            <span>새 대화</span>
          </button>
        )}
      </div>

      {!canChat && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-950">
          <span>
            {!apiKey
              ? "Q&A 상담을 시작하려면 Google AI Studio 무료 API 키와 복무요령 PDF 색인이 필요합니다."
              : "상단 서고에서 교육부·시도교육청 「교원 복무업무 처리요령」 PDF를 1회 업로드하면 즉시 원문 검색 상담이 활성화됩니다."}
          </span>
          {!apiKey && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              API 키 설정
            </button>
          )}
        </div>
      )}

      {/* 현장 FAQ 빠른 질문 칩 */}
      <div className="mt-3">
        <div className="mb-1.5 text-[11px] font-semibold text-slate-600">
          교무실 자주 묻는 질문 (클릭해 바로 질의)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FAQ_CHIPS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void handleSend(q)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* 대화 로그 */}
      <div className="mt-4 max-h-[380px] space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-slate-500">
            <BookOpen className="mb-2 h-5 w-5 text-slate-400" />
            <p className="font-medium text-slate-700">
              업로드된 복무요령 PDF를 근거로 연속 질의응답을 지원합니다.
            </p>
            <p className="mt-1 text-[11px]">
              실명·학교명·진단명 등 개인정보는 자동으로 마스킹(Zero-PII)됩니다.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "ml-6 border border-teal-200 bg-teal-50 text-teal-950"
                  : "mr-4 border border-slate-200 bg-white text-slate-800"
              }`}
            >
              <div className="mb-1 text-[10px] font-semibold opacity-70">
                {msg.role === "user" ? "익명 질의" : "복무요령 PDF 근거 답변"}
              </div>
              <div className="whitespace-pre-wrap">{msg.text}</div>

              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                  <span className="text-[10px] font-semibold text-slate-500">
                    원문 출처:
                  </span>
                  {msg.citations.map((c, idx) => (
                    <span
                      key={idx}
                      title={c.sourceExcerpt || c.fileName}
                      className="rounded border border-teal-200 bg-teal-50/60 px-1.5 py-0.5 text-[10px] font-medium text-teal-900"
                    >
                      {c.fileName}
                      {c.pageNumber ? ` p.${c.pageNumber}` : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-teal-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>복무요령 PDF에서 근거 조항을 검색 중...</span>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {/* 입력 폼 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="mt-3 flex gap-2"
      >
        <div className="relative flex-1">
          <label htmlFor="manual-qa-input" className="sr-only">
            복무요령 익명 질문 입력
          </label>
          <textarea
            id="manual-qa-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="익명 복무 질문을 입력하고 Enter를 누르세요 (Shift+Enter 줄바꿈)..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !draft.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-lg bg-teal-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>질의</span>
        </button>
      </form>

      <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
        <span>Zero-PII 보호 적용 · 실명·연락처·주민번호 입력 금지</span>
      </div>
    </section>
  );
}
