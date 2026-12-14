/**
 * Yüklenen dosyanın gerçekten bir görsel olduğunu dosya uzantısına ya da tarayıcının
 * bildirdiği MIME tipine güvenmeden, baştaki baytlardan (magic bytes) anlar ve boyutlarını okur.
 * Ek bir görsel kütüphanesine ihtiyaç duymamak için yalnızca PNG, JPEG ve WebP başlıkları çözülür.
 */

export type ImageFormat = "png" | "jpeg" | "webp";

export interface ImageInfo {
  format: ImageFormat;
  mimeType: `image/${ImageFormat}`;
  width: number;
  height: number;
}

/** Kenar başına izin verilen en büyük piksel; bozuk ya da kötü niyetli başlıkları eler. */
export const MAX_DIMENSION = 16_384;

function u16be(b: Uint8Array, i: number) {
  return (b[i] << 8) | b[i + 1];
}

function u32be(b: Uint8Array, i: number) {
  return ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);
}

function u16le(b: Uint8Array, i: number) {
  return b[i] | (b[i + 1] << 8);
}

function u24le(b: Uint8Array, i: number) {
  return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
}

function ascii(b: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...b.subarray(start, start + length));
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function readPng(b: Uint8Array): [number, number] | null {
  if (b.length < 24 || !PNG_SIGNATURE.every((v, i) => b[i] === v)) return null;
  // İlk parça her zaman IHDR'dir: 8 imza + 4 uzunluk + 4 "IHDR" → genişlik, yükseklik
  if (ascii(b, 12, 4) !== "IHDR") return null;
  return [u32be(b, 16), u32be(b, 20)];
}

function readJpeg(b: Uint8Array): [number, number] | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    // Dolgu baytları
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Uzunluk alanı olmayan işaretler
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = u16be(b, i + 2);
    if (length < 2) return null;
    // SOF0–SOF15 (DHT=C4, JPG=C8, DAC=CC hariç) boyutu taşır
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) return [u16be(b, i + 7), u16be(b, i + 5)];
    if (marker === 0xd9 || marker === 0xda) return null; // boyut bulunamadan görüntü verisi başladı
    i += 2 + length;
  }
  return null;
}

function readWebp(b: Uint8Array): [number, number] | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") {
    // Kayıpsız olmayan: 3 bayt çerçeve etiketi + 3 bayt imza (9d 01 2a), ardından 14 bitlik boyutlar
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return [u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff];
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  if (chunk === "VP8X") {
    return [u24le(b, 24) + 1, u24le(b, 27) + 1];
  }
  return null;
}

const READERS: [ImageFormat, (b: Uint8Array) => [number, number] | null][] = [
  ["png", readPng],
  ["jpeg", readJpeg],
  ["webp", readWebp],
];

/** Desteklenen bir görsel değilse ya da boyutları geçersizse `null` döner. */
export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  for (const [format, read] of READERS) {
    const size = read(bytes);
    if (!size) continue;
    const [width, height] = size;
    const valid = (n: number) => Number.isInteger(n) && n > 0 && n <= MAX_DIMENSION;
    if (!valid(width) || !valid(height)) return null;
    return { format, mimeType: `image/${format}`, width, height };
  }
  return null;
}

export const EXTENSIONS: Record<ImageFormat, string> = { png: "png", jpeg: "jpg", webp: "webp" };
