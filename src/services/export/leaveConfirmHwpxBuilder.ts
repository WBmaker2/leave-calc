import JSZip from "jszip";
import {
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
} from "./templates/containerXml";
import { buildContentHpf, buildVersionXml } from "./templates/contentHpf";
import { buildHeaderXml } from "./templates/headerXml";
import {
  buildLeaveSectionXml,
  buildPreviewText,
  type LeaveConfirmDocumentPayload,
} from "./templates/leaveSectionXml";

export const HWPX_MIMETYPE = "application/hwp+zip";

/**
 * OWPML 표준 .hwpx ZIP 패키지 빌드
 * - 필수 규칙: `mimetype` 엔트리를 ZIP 최우선·무압축(`STORE`)으로 배치
 */
export async function buildLeaveConfirmHwpxBytes(
  payload: LeaveConfirmDocumentPayload
): Promise<Uint8Array> {
  const zip = new JSZip();
  const title = `교원 복무 검토 확인서 — ${payload.calcResult.categoryLabel}`;

  // 1. 반드시 mimetype을 최우선으로 무압축(STORE) 추가
  zip.file("mimetype", HWPX_MIMETYPE, { compression: "STORE" });

  // 2. OCF 컨테이너 및 매니페스트
  zip.file("version.xml", buildVersionXml(), { compression: "DEFLATE" });
  zip.file("settings.xml", buildSettingsXml(), { compression: "DEFLATE" });
  zip.file("META-INF/container.xml", buildContainerXml(), { compression: "DEFLATE" });
  zip.file("META-INF/manifest.xml", buildManifestXml(), { compression: "DEFLATE" });

  // 3. OWPML 본문 및 스타일
  zip.file(
    "Contents/content.hpf",
    buildContentHpf(title, payload.generatedAtIso),
    { compression: "DEFLATE" }
  );
  zip.file("Contents/header.xml", buildHeaderXml(), { compression: "DEFLATE" });
  zip.file("Contents/section0.xml", buildLeaveSectionXml(payload), {
    compression: "DEFLATE",
  });
  zip.file("Preview/PrvText.txt", buildPreviewText(payload), {
    compression: "DEFLATE",
  });

  return zip.generateAsync({
    type: "uint8array",
    mimeType: HWPX_MIMETYPE,
  });
}

export async function downloadLeaveConfirmHwpx(
  payload: LeaveConfirmDocumentPayload
): Promise<string> {
  const bytes = await buildLeaveConfirmHwpxBytes(payload);
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], { type: HWPX_MIMETYPE });
  const fileName = `복무검토확인서_${payload.calcResult.category}_${payload.calcResult.startDate}.hwpx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}
