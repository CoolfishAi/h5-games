import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { encodeQrMatrix, type QrMatrix } from "../src/components/qr-matrix.js";
import { QrCodeSvg } from "../src/components/SiteChrome.js";

// Independent ISO/IEC 18004 GF(256) syndrome & byte-mode decoder used solely to prove scannability.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if ((x & 0x100) !== 0) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255] ?? 0;
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function rsSyndromesAreZero(block: Uint8Array, ecCount: number): boolean {
  for (let i = 0; i < ecCount; i += 1) {
    const root = GF_EXP[i] ?? 0;
    let sum = 0;
    for (let j = 0; j < block.length; j += 1) {
      sum = gfMul(sum, root) ^ (block[j] ?? 0);
    }
    if (sum !== 0) {
      return false;
    }
  }
  return true;
}

function getMod(qr: QrMatrix, r: number, c: number): boolean {
  return qr.modules[r * qr.size + c] ?? false;
}

function readFormatCopies(qr: QrMatrix): { copy1: number; copy2: number } {
  const s = qr.size;
  const coords1: readonly (readonly [number, number])[] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coords2: readonly (readonly [number, number])[] = [
    [s - 1, 8], [s - 2, 8], [s - 3, 8], [s - 4, 8], [s - 5, 8], [s - 6, 8], [s - 7, 8],
    [8, s - 8], [8, s - 7], [8, s - 6], [8, s - 5], [8, s - 4], [8, s - 3], [8, s - 2], [8, s - 1],
  ];
  let copy1 = 0;
  let copy2 = 0;
  for (let i = 0; i < 15; i += 1) {
    const [r1, c1] = coords1[i]!;
    const [r2, c2] = coords2[i]!;
    copy1 = (copy1 << 1) | (getMod(qr, r1, c1) ? 1 : 0);
    copy2 = (copy2 << 1) | (getMod(qr, r2, c2) ? 1 : 0);
  }
  return { copy1, copy2 };
}

function verifyAndDecodeQr(qr: QrMatrix): string {
  const s = qr.size;
  const version = (s - 17) / 4;
  const { copy1, copy2 } = readFormatCopies(qr);
  expect(copy1).toBe(copy2);

  const unmaskedFormat = copy1 ^ 0x5412;
  // Verify BCH(15,5) remainder mod 0x537 is 0
  let rem = unmaskedFormat;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if (((rem >>> bit) & 1) !== 0) {
      rem ^= 0x537 << (bit - 10);
    }
  }
  expect(rem).toBe(0);

  const ecBits = (unmaskedFormat >>> 13) & 0b11;
  const mask = (unmaskedFormat >>> 10) & 0b111;
  expect(ecBits).toBe(0b01); // Level L

  // Mark function modules identically to ISO/IEC 18004 geometry
  const isFunc = new Uint8Array(s * s);
  const markBox = (r0: number, c0: number, r1: number, c1: number): void => {
    for (let r = Math.max(0, r0); r <= Math.min(s - 1, r1); r += 1) {
      for (let c = Math.max(0, c0); c <= Math.min(s - 1, c1); c += 1) {
        isFunc[r * s + c] = 1;
      }
    }
  };
  markBox(0, 0, 8, 8);
  markBox(0, s - 8, 8, s - 1);
  markBox(s - 8, 0, s - 1, 8);
  for (let i = 0; i < s; i += 1) {
    isFunc[6 * s + i] = 1;
    isFunc[i * s + 6] = 1;
  }
  if (version >= 2) {
    const ac = s - 7;
    markBox(ac - 2, ac - 2, ac + 2, ac + 2);
  }

  const maskFn = (r: number, c: number): boolean => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  const bits: number[] = [];
  let upward = true;
  for (let rightCol = s - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < s; step += 1) {
      const r = upward ? s - 1 - step : step;
      for (let dx = 0; dx <= 1; dx += 1) {
        const c = rightCol - dx;
        if ((isFunc[r * s + c] ?? 0) === 0) {
          const raw = getMod(qr, r, c) ? 1 : 0;
          bits.push(maskFn(r, c) ? raw ^ 1 : raw);
        }
      }
    }
    upward = !upward;
  }

  const table: Record<number, { data: number; ec: number; blocks: number }> = {
    1: { data: 19, ec: 7, blocks: 1 },
    2: { data: 34, ec: 10, blocks: 1 },
    3: { data: 55, ec: 15, blocks: 1 },
    4: { data: 80, ec: 20, blocks: 1 },
    5: { data: 108, ec: 26, blocks: 1 },
    6: { data: 136, ec: 18, blocks: 2 },
  };
  const spec = table[version]!;
  const totalCw = spec.data + spec.ec * spec.blocks;
  const codewords = new Uint8Array(totalCw);
  for (let i = 0; i < totalCw; i += 1) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | (bits[i * 8 + b] ?? 0);
    }
    codewords[i] = val;
  }

  // De-interleave blocks & verify Reed-Solomon syndromes === 0 for every block
  const blockDataLen = spec.data / spec.blocks;
  const fullData = new Uint8Array(spec.data);
  for (let b = 0; b < spec.blocks; b += 1) {
    const block = new Uint8Array(blockDataLen + spec.ec);
    for (let i = 0; i < blockDataLen; i += 1) {
      const cw = codewords[i * spec.blocks + b] ?? 0;
      block[i] = cw;
      fullData[b * blockDataLen + i] = cw;
    }
    for (let i = 0; i < spec.ec; i += 1) {
      block[blockDataLen + i] = codewords[spec.data + i * spec.blocks + b] ?? 0;
    }
    expect(rsSyndromesAreZero(block, spec.ec)).toBe(true);
  }

  // Decode Byte mode stream from fullData
  const dataBits: number[] = [];
  for (let i = 0; i < fullData.length; i += 1) {
    const byte = fullData[i] ?? 0;
    for (let b = 7; b >= 0; b -= 1) {
      dataBits.push((byte >>> b) & 1);
    }
  }
  const readBits = (offset: number, len: number): number => {
    let v = 0;
    for (let i = 0; i < len; i += 1) {
      v = (v << 1) | (dataBits[offset + i] ?? 0);
    }
    return v;
  };
  expect(readBits(0, 4)).toBe(0b0100); // Byte mode
  const byteLen = readBits(4, 8);
  const decodedBytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    decodedBytes[i] = readBits(12 + i * 8, 8);
  }
  return new TextDecoder().decode(decodedBytes);
}

describe("encodeQrMatrix (ISO/IEC 18004 Versions 1-6 ECC-L)", () => {
  it("selects exact matrix sizes for Versions 1 through 6 and rejects >134 UTF-8 bytes", () => {
    expect(encodeQrMatrix("a".repeat(17)).size).toBe(21);
    expect(encodeQrMatrix("a".repeat(18)).size).toBe(25);
    expect(encodeQrMatrix("a".repeat(32)).size).toBe(25);
    expect(encodeQrMatrix("a".repeat(33)).size).toBe(29);
    expect(encodeQrMatrix("a".repeat(53)).size).toBe(29);
    expect(encodeQrMatrix("a".repeat(54)).size).toBe(33);
    expect(encodeQrMatrix("a".repeat(78)).size).toBe(33);
    expect(encodeQrMatrix("a".repeat(79)).size).toBe(37);
    expect(encodeQrMatrix("a".repeat(106)).size).toBe(37);
    expect(encodeQrMatrix("a".repeat(107)).size).toBe(41);
    expect(encodeQrMatrix("a".repeat(134)).size).toBe(41);
    expect(() => encodeQrMatrix("a".repeat(135))).toThrow(RangeError);
  });

  it("places exact 7x7 finder patterns, separators, timing patterns, alignment pattern, and dark module across V1-V6", () => {
    const samples = [
      "hello", // V1 (21)
      "https://example.com/v2", // V2 (25)
      "https://example.com/promo/version-three-payload", // V3 (29)
      "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame", // V4 (33)
      "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame&utm_source=wechat", // V5 (37)
      "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame&utm_source=wechat&utm_campaign=spring_2026_launch", // V6 (41)
    ] as const;

    for (const payload of samples) {
      const qr = encodeQrMatrix(payload);
      const s = qr.size;
      expect(qr.modules).toHaveLength(s * s);

      // Verify all three 7x7 finder patterns
      const origins: readonly (readonly [number, number])[] = [
        [0, 0],
        [0, s - 7],
        [s - 7, 0],
      ];
      for (const [top, left] of origins) {
        for (let dr = 0; dr < 7; dr += 1) {
          for (let dc = 0; dc < 7; dc += 1) {
            const expectedDark =
              dr === 0 ||
              dr === 6 ||
              dc === 0 ||
              dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
            expect(getMod(qr, top + dr, left + dc)).toBe(expectedDark);
          }
        }
      }

      // Verify timing patterns on row 6 and col 6
      for (let i = 8; i <= s - 9; i += 1) {
        expect(getMod(qr, 6, i)).toBe(i % 2 === 0);
        expect(getMod(qr, i, 6)).toBe(i % 2 === 0);
      }

      // Verify always-dark module at (size - 8, 8)
      expect(getMod(qr, s - 8, 8)).toBe(true);

      // Verify 5x5 alignment pattern on V2-V6
      if (s > 21) {
        const ac = s - 7;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const expected = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            expect(getMod(qr, ac + dr, ac + dc)).toBe(expected);
          }
        }
      }

      // Independently verify BCH format bits, RS syndromes (including V6 2-block interleaving), and payload roundtrip
      expect(verifyAndDecodeQr(qr)).toBe(payload);
    }
  });

  it("deterministically encodes the real C-end URL and renders crisp SVG rect modules with 4-module quiet zone", () => {
    const url =
      "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame";
    const first = encodeQrMatrix(url);
    const second = encodeQrMatrix(url);
    expect(first.size).toBe(33); // 78 bytes -> exact max capacity of Version 4!
    expect(first.modules).toEqual(second.modules);
    expect(verifyAndDecodeQr(first)).toBe(url);

    // UTF-8 multi-byte payload roundtrip
    const utf8Text = "酷鱼互动-扫码赢好礼";
    expect(verifyAndDecodeQr(encodeQrMatrix(utf8Text))).toBe(utf8Text);

    // QrCodeSvg renders crisp SVG <rect> modules with 4-module quiet zone (33 + 8 = 41)
    const svgHtml = renderToStaticMarkup(
      createElement(QrCodeSvg, { size: 96, value: url }),
    );
    expect(svgHtml).toContain('viewBox="0 0 41 41"');
    expect(svgHtml).toContain('data-qr-size="33"');
    const darkRectCount = (svgHtml.match(/fill="#111827"/g) ?? []).length;
    const expectedDarkCount = first.modules.filter(Boolean).length;
    expect(darkRectCount).toBe(expectedDarkCount);

    // Without value, renders compact fallback icon
    const fallbackHtml = renderToStaticMarkup(
      createElement(QrCodeSvg, { size: 60 }),
    );
    expect(fallbackHtml).toContain('viewBox="0 0 24 24"');
  });
});
