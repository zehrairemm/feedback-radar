import { describe, expect, it } from "vitest";
import { readImageInfo } from "./image";

function bytes(...parts: (number[] | string)[]) {
  const out: number[] = [];
  for (const part of parts) {
    if (typeof part === "string") for (const ch of part) out.push(ch.charCodeAt(0));
    else out.push(...part);
  }
  return new Uint8Array(out);
}

const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const be16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
const le24 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff];
const pad = (n: number) => new Array(n).fill(0);

function png(width: number, height: number) {
  return bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], be32(13), "IHDR", be32(width), be32(height), pad(9));
}

function jpeg(width: number, height: number) {
  return bytes(
    [0xff, 0xd8],
    // APP0 (JFIF), 16 bayt
    [0xff, 0xe0],
    be16(16),
    "JFIF",
    pad(10),
    // DHT: boyut taşımaz, atlanmalı
    [0xff, 0xc4],
    be16(4),
    [0, 0],
    // SOF2 (progressive)
    [0xff, 0xc2],
    be16(11),
    [8],
    be16(height),
    be16(width),
    [1, 1, 0x11, 0],
    pad(4),
  );
}

describe("readImageInfo", () => {
  it("PNG boyutlarını okur", () => {
    expect(readImageInfo(png(1170, 2532))).toEqual({
      format: "png",
      mimeType: "image/png",
      width: 1170,
      height: 2532,
    });
  });

  it("JPEG'te boyut taşımayan işaretleri atlayıp SOF'u bulur", () => {
    expect(readImageInfo(jpeg(1920, 1080))).toMatchObject({ format: "jpeg", width: 1920, height: 1080 });
  });

  it("WebP'nin üç alt biçimini okur", () => {
    const lossy = bytes("RIFF", pad(4), "WEBP", "VP8 ", pad(4), pad(3), [0x9d, 0x01, 0x2a], [0x80, 0x02], [0xe0, 0x01]);
    expect(readImageInfo(lossy)).toMatchObject({ format: "webp", width: 640, height: 480 });

    // VP8L: 14 bit (genişlik-1) + 14 bit (yükseklik-1)
    const w = 799;
    const h = 599;
    const bits = w | (h << 14);
    const lossless = bytes("RIFF", pad(4), "WEBP", "VP8L", pad(4), [0x2f], le24(bits), [(bits >>> 24) & 0xff], pad(5));
    expect(readImageInfo(lossless)).toMatchObject({ format: "webp", width: 800, height: 600 });

    const extended = bytes("RIFF", pad(4), "WEBP", "VP8X", pad(4), pad(4), le24(1023), le24(767));
    expect(readImageInfo(extended)).toMatchObject({ format: "webp", width: 1024, height: 768 });
  });

  it("uzantısı .png olsa bile görsel olmayan içeriği reddeder", () => {
    expect(readImageInfo(bytes("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(readImageInfo(bytes("GIF89a", pad(20)))).toBeNull();
    expect(readImageInfo(new Uint8Array())).toBeNull();
  });

  it("kesik ya da sıfır/aşırı boyutlu başlıkları reddeder", () => {
    expect(readImageInfo(png(1170, 2532).subarray(0, 20))).toBeNull();
    expect(readImageInfo(png(0, 100))).toBeNull();
    expect(readImageInfo(png(100_000, 100))).toBeNull();
  });
});
