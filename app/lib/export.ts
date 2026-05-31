import { readPayload } from "./sessions";

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportSessionAsJSON(
  sessionId: string,
  title: string,
): Promise<void> {
  const payload = readPayload(sessionId);
  if (!payload) return;
  const { serializeAsJSON } = await import("@excalidraw/excalidraw");
  const json = serializeAsJSON(
    payload.elements as never,
    payload.appState as never,
    payload.files as never,
    "local",
  );
  downloadBlob(
    new Blob([json], { type: "application/json" }),
    `${title}.excalidraw`,
  );
}

export async function exportSessionAsPNG(
  sessionId: string,
  title: string,
): Promise<void> {
  const payload = readPayload(sessionId);
  if (!payload) return;
  const { exportToBlob } = await import("@excalidraw/excalidraw");
  const blob = await exportToBlob({
    elements: payload.elements as never,
    appState: payload.appState as never,
    files: payload.files as never,
    mimeType: "image/png",
  });
  downloadBlob(blob, `${title}.png`);
}

export async function exportSessionAsSVG(
  sessionId: string,
  title: string,
): Promise<void> {
  const payload = readPayload(sessionId);
  if (!payload) return;
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svg = await exportToSvg({
    elements: payload.elements as never,
    appState: payload.appState as never,
    files: payload.files as never,
  });
  const svgStr = new XMLSerializer().serializeToString(svg);
  downloadBlob(
    new Blob([svgStr], { type: "image/svg+xml" }),
    `${title}.svg`,
  );
}
