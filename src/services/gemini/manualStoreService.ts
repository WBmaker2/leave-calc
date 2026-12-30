import {
  createGeminiClient,
  FILE_SEARCH_EMBEDDING_MODEL,
} from "./geminiClient";
import type {
  FileSearchAnnotationCitation,
  ManualDocumentScope,
  ManualVaultRecord,
} from "../../types/leaveCalc";

export interface UploadManualProgress {
  phase: "creating_store" | "uploading" | "indexing" | "done";
  message: string;
}

/**
 * 교원 복무업무 처리요령 PDF 전용 File Search Store 생성
 */
export async function createManualStore(
  apiKey: string,
  displayName = "교원 복무업무 처리요령 서고"
): Promise<{ storeName: string; displayName: string }> {
  const ai = createGeminiClient(apiKey);
  const store = await ai.fileSearchStores.create({
    config: {
      displayName,
      embeddingModel: FILE_SEARCH_EMBEDDING_MODEL,
    },
  });

  if (!store.name) {
    throw new Error("File Search Store 생성 응답에 storeName이 포함되지 않았습니다.");
  }

  return {
    storeName: store.name,
    displayName: store.displayName || displayName,
  };
}

/**
 * PDF 파일을 File Search Store에 영구 업로드 & 인덱싱 완료까지 폴링
 * - 무료 티어 1GB 영구 저장 (48시간 만료 없음)
 */
export async function uploadManualPdfToStore(params: {
  apiKey: string;
  file: File;
  existingVault: ManualVaultRecord | null;
  regionTag: string;
  scope?: ManualDocumentScope;
  onProgress?: (progress: UploadManualProgress) => void;
}): Promise<ManualVaultRecord> {
  const { apiKey, file, existingVault, regionTag, scope = "moe", onProgress } = params;
  const ai = createGeminiClient(apiKey);

  let storeName = existingVault?.storeName ?? "";
  let displayName = existingVault?.displayName ?? `${regionTag} 복무요령 서고`;

  if (!storeName) {
    onProgress?.({
      phase: "creating_store",
      message: "Gemini File Search Store 서고를 생성하는 중...",
    });
    const created = await createManualStore(apiKey, displayName);
    storeName = created.storeName;
    displayName = created.displayName;
  }

  onProgress?.({
    phase: "uploading",
    message: `'${file.name}' 문서를 서고에 업로드하는 중...`,
  });

  const scopeLabelMap: Record<ManualDocumentScope, string> = {
    moe: "교육부 표준",
    regional: "시도교육청 지침",
    school: "학교 내부 규정",
  };

  let operation = await ai.fileSearchStores.uploadToFileSearchStore({
    file,
    fileSearchStoreName: storeName,
    config: {
      displayName: `[${scopeLabelMap[scope]}] ${file.name}`,
      mimeType: file.type || "application/pdf",
      customMetadata: [
        { key: "region", stringValue: regionTag },
        { key: "scope", stringValue: scope },
        { key: "doc_type", stringValue: "teacher_leave_manual" },
      ],
    },
  });

  onProgress?.({
    phase: "indexing",
    message: "복무요령 PDF 조항을 청킹·색인하는 중 (최대 30초 내외 소요)...",
  });

  let pollCount = 0;
  const maxPolls = 40;
  while (!operation.done) {
    if (pollCount >= maxPolls) {
      throw new Error("PDF 색인 대기 시간이 초과되었습니다. 잠시 후 상태를 다시 확인해 주세요.");
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    operation = await ai.operations.get({ operation });
    pollCount += 1;
  }

  if (operation.error) {
    throw new Error(
      `PDF 색인 실패: ${operation.error.message || JSON.stringify(operation.error)}`
    );
  }

  onProgress?.({
    phase: "done",
    message: "복무요령 PDF 영구 색인이 완료되었습니다.",
  });

  const nowIso = new Date().toISOString();
  const newFileItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: file.name,
    sizeBytes: file.size,
    uploadedAt: nowIso,
    scope,
    documentName:
      (operation.response as { documentName?: string } | undefined)?.documentName,
  };

  return {
    storeName,
    displayName,
    regionTag,
    files: [...(existingVault?.files ?? []), newFileItem],
    updatedAt: nowIso,
  };
}

/**
 * File Search Store 전체 삭제 (초기화 시 사용)
 */
export async function deleteManualStore(apiKey: string, storeName: string): Promise<void> {
  const ai = createGeminiClient(apiKey);
  await ai.fileSearchStores.delete({
    name: storeName,
    config: { force: true },
  });
}

/**
 * Gemini Interactions API 응답(steps)에서 file_citation 어노테이션을 정확히 추출
 */
export function extractFileCitationsFromInteraction(
  interaction: {
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        text?: string;
        annotations?: Array<{
          type?: string;
          file_name?: string;
          page_number?: number;
          source?: string;
          document_uri?: string;
        }>;
      }>;
    }>;
  }
): FileSearchAnnotationCitation[] {
  const citations: FileSearchAnnotationCitation[] = [];
  const seen = new Set<string>();

  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const part of step.content ?? []) {
      if (part.type !== "text") continue;
      for (const ann of part.annotations ?? []) {
        if (ann.type === "file_citation") {
          const key = `${ann.file_name ?? ""}|${ann.page_number ?? ""}|${(ann.source ?? "").slice(0, 60)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          citations.push({
            fileName: ann.file_name || "업로드된 복무요령 PDF",
            pageNumber: ann.page_number,
            sourceExcerpt: ann.source,
            documentUri: ann.document_uri,
          });
        }
      }
    }
  }

  return citations;
}
