"use client";

import QRCode from "qrcode";

export type StudentQrExportInfo = {
  token: string;
  name: string;
  nis: string | null;
  classroomName: string | null;
  schoolName: string;
  cardPin: string;
};

export function sanitizeFilenamePart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function buildStudentQrFilename(
  info: Pick<StudentQrExportInfo, "name" | "nis">,
  variant: "card" | "qr-only",
): string {
  const prefix = variant === "card" ? "Kartu-QR" : "QR-Siswa";
  const nisPart = info.nis ? sanitizeFilenamePart(info.nis) : "";
  const namePart = sanitizeFilenamePart(info.name) || "siswa";
  return [prefix, nisPart, namePart].filter(Boolean).join("-") + ".png";
}

/**
 * Generates a high-resolution 1024x1024 PNG of the raw static QR code
 * with Error Correction Level "H" (30% damage tolerance for physical printouts).
 */
export async function renderStudentQrOnlyPng(token: string): Promise<string> {
  return QRCode.toDataURL(token, {
    width: 1024,
    margin: 4,
    errorCorrectionLevel: "H",
    color: {
      dark: "#09090b",
      light: "#ffffff",
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar QR."));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string,
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

/**
 * Renders a crisp 900x1200 (3:4 portrait, print-ready) Student QR Card PNG
 * containing school header, high-ECC static QR code, student name, NIS, class, and card code.
 */
export async function renderStudentQrCardPng(
  info: StudentQrExportInfo,
): Promise<string> {
  const W = 900;
  const H = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia pada browser.");

  // Pure white card background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Outer cutting guide border
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 32);
  ctx.strokeStyle = "#d4d4d8";
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top emerald brand banner clipped inside card radius
  ctx.save();
  drawRoundedRect(ctx, 22, 22, W - 44, 210, 30);
  ctx.clip();
  ctx.fillStyle = "#047857";
  ctx.fillRect(22, 22, W - 44, 210);
  ctx.fillStyle = "#065f46";
  ctx.fillRect(22, 176, W - 44, 56);
  ctx.restore();

  // Header typography
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#a7f3d0";
  ctx.font =
    '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText("SMART EMIS  ·  KARTU QR ABSENSI SISWA", W / 2, 76);

  const schoolSize = fitFontSize(ctx, info.schoolName, W - 120, 36, 22, "800");
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${schoolSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillText(info.schoolName, W / 2, 134);

  ctx.fillStyle = "#ecfdf5";
  ctx.font =
    '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText("QR PERMANEN  ·  PINDAI PADA SCANNER GURU", W / 2, 204);

  // High-contrast QR container
  const qrBoxSize = 600;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 272;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e4e4e7";
  ctx.lineWidth = 4;
  ctx.stroke();

  const qrRawUrl = await QRCode.toDataURL(info.token, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#09090b", light: "#ffffff" },
  });
  const qrImg = await loadImage(qrRawUrl);
  ctx.drawImage(qrImg, qrBoxX + 20, qrBoxY + 20, qrBoxSize - 40, qrBoxSize - 40);

  // Student identity footer block
  const nameY = 934;
  const nameSize = fitFontSize(ctx, info.name, W - 120, 44, 26, "800");
  ctx.fillStyle = "#09090b";
  ctx.font = `800 ${nameSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillText(info.name, W / 2, nameY);

  const metaLine = [
    info.nis ? `NIS ${info.nis}` : "SISWA",
    info.classroomName ? `Kelas ${info.classroomName}` : null,
  ]
    .filter(Boolean)
    .join("   ·   ");
  const metaSize = fitFontSize(ctx, metaLine, W - 120, 28, 20, "600");
  ctx.fillStyle = "#52525b";
  ctx.font = `600 ${metaSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillText(metaLine, W / 2, 994);

  // Static 6-digit backup card code pill
  const pillW = 460;
  const pillH = 72;
  const pillX = (W - pillW) / 2;
  const pillY = 1044;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 16);
  ctx.fillStyle = "#f4f4f5";
  ctx.fill();
  ctx.strokeStyle = "#d4d4d8";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#52525b";
  ctx.font =
    '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText("KODE KARTU:", pillX + 128, pillY + pillH / 2);

  ctx.fillStyle = "#047857";
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(info.cardPin, pillX + 322, pillY + pillH / 2 + 1);

  // Subtle bottom caption
  ctx.fillStyle = "#71717a";
  ctx.font =
    '500 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    "Simpan atau laminating kartu ini untuk presensi masuk & pulang harian.",
    W / 2,
    1146,
  );

  return canvas.toDataURL("image/png");
}

export function downloadPngDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Prints only the high-resolution Student QR Card PNG using a hidden iframe
 * (immune to browser popup blockers and excludes dashboard chrome).
 */
export function printStudentQrCardPng(cardDataUrl: string, title: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  const safeTitle = title.replace(/[<>&"]/g, "");
  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    img {
      width: 82mm;
      max-width: 100%;
      height: auto;
      display: block;
    }
  </style>
</head>
<body>
  <img id="qr-card-print" src="${cardDataUrl}" alt="${safeTitle}" />
</body>
</html>`);
  doc.close();

  const img = doc.getElementById("qr-card-print") as HTMLImageElement | null;
  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };

  if (img && !img.complete) {
    img.onload = triggerPrint;
    img.onerror = triggerPrint;
  } else {
    window.setTimeout(triggerPrint, 80);
  }
}
