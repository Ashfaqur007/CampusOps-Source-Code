const codePattern = /^(?:CAMPUSOPS:)?([A-Z]{2,8}-[A-Z0-9]{2,12})$/i;

export function assetCode(value) {
  return value.trim().match(codePattern)?.[1].toUpperCase() ?? null;
}

export function paintLabel(canvas, code) {
  const qr = window.qrcode(0, "M");
  qr.addData(`CAMPUSOPS:${code}`);
  qr.make();
  const count = qr.getModuleCount();
  const size = 8;
  const quiet = 4;
  canvas.width = (count + quiet * 2) * size;
  canvas.height = canvas.width;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#14251d";
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (qr.isDark(row, column)) context.fillRect((column + quiet) * size, (row + quiet) * size, size, size);
    }
  }
}

function decode(source, width, height) {
  if (!width || !height) return null;
  const image = document.createElement("canvas");
  const scale = Math.min(1, 750 / Math.max(width, height));
  image.width = Math.max(1, Math.round(width * scale));
  image.height = Math.max(1, Math.round(height * scale));
  const context = image.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0, image.width, image.height);
  const pixels = context.getImageData(0, 0, image.width, image.height);
  const result = window.jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
  return result?.data ?? null;
}

export async function fromImage(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose a QR image smaller than 8 MB.");
  const image = await createImageBitmap(file);
  try {
    return decode(image, image.width, image.height);
  } finally {
    image.close();
  }
}

export function fromVideo(video) {
  return video.readyState >= 2 ? decode(video, video.videoWidth, video.videoHeight) : null;
}
