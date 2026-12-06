// Zmniejsza zdjęcie przed wysłaniem do modelu (max 1536 px, JPEG) – mniej danych, szybciej na komórce.
export async function shrinkImage(blob, max = 1536, quality = 0.85) {
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch { return readAsDataUrl(blob); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return c.toDataURL('image/jpeg', quality);
}
function readAsDataUrl(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}
