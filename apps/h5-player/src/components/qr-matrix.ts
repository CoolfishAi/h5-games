export interface QrMatrix {
  readonly size: number;
  readonly modules: readonly boolean[];
}

interface QrVersionSpec {
  readonly version: number;
  readonly size: number;
  readonly dataCodewords: number;
  readonly ecCodewordsPerBlock: number;
  readonly numBlocks: number;
  readonly maxBytes: number;
  readonly alignCenter: number | null;
}

const VERSION_SPECS: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewordsPerBlock: 7, numBlocks: 1, maxBytes: 17, alignCenter: null },
  { version: 2, size: 25, dataCodewords: 34, ecCodewordsPerBlock: 10, numBlocks: 1, maxBytes: 32, alignCenter: 18 },
  { version: 3, size: 29, dataCodewords: 55, ecCodewordsPerBlock: 15, numBlocks: 1, maxBytes: 53, alignCenter: 22 },
  { version: 4, size: 33, dataCodewords: 80, ecCodewordsPerBlock: 20, numBlocks: 1, maxBytes: 78, alignCenter: 26 },
  { version: 5, size: 37, dataCodewords: 108, ecCodewordsPerBlock: 26, numBlocks: 1, maxBytes: 106, alignCenter: 30 },
  { version: 6, size: 41, dataCodewords: 136, ecCodewordsPerBlock: 18, numBlocks: 2, maxBytes: 134, alignCenter: 34 },
];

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
  if (a === 0 || b === 0) {
    return 0;
  }
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i] ?? 0;
    for (let j = 0; j < poly.length; j += 1) {
      const coeff = poly[j] ?? 0;
      next[j] = (next[j] ?? 0) ^ coeff;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coeff, root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = (data[i] ?? 0) ^ (rem[0] ?? 0);
    for (let j = 0; j < ecCount - 1; j += 1) {
      rem[j] = rem[j + 1] ?? 0;
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] = (rem[j] ?? 0) ^ gfMul(gen[j + 1] ?? 0, factor);
      }
    }
  }
  return rem;
}

function encodeByteCodewords(bytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const capacityBits = spec.dataCodewords * 8;
  const bits: number[] = [];
  const pushBits = (val: number, count: number): void => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit character count (Versions 1-9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i] ?? 0, 8);
  }

  // Terminator (up to 4 zero bits) and byte alignment padding
  const termLen = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < termLen; i += 1) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = new Uint8Array(spec.dataCodewords);
  let bytePos = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | (bits[i + b] ?? 0);
    }
    data[bytePos] = val;
    bytePos += 1;
  }

  // Standard alternating pad codewords: 0xEC, 0x11
  let padToggle = 0;
  while (bytePos < spec.dataCodewords) {
    data[bytePos] = padToggle === 0 ? 0xec : 0x11;
    padToggle ^= 1;
    bytePos += 1;
  }

  // Split into equal RS blocks (1 block for V1-V5, 2 blocks for V6-L) and interleave
  const blockDataLen = spec.dataCodewords / spec.numBlocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.numBlocks; b += 1) {
    const slice = data.subarray(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeRemainder(slice, spec.ecCodewordsPerBlock));
  }

  const totalCodewords =
    spec.dataCodewords + spec.numBlocks * spec.ecCodewordsPerBlock;
  const out = new Uint8Array(totalCodewords);
  let outPos = 0;
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      out[outPos] = dataBlocks[b]?.[i] ?? 0;
      outPos += 1;
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      out[outPos] = ecBlocks[b]?.[i] ?? 0;
      outPos += 1;
    }
  }
  return out;
}

function computeFormatBits(mask: number): number {
  // Error Correction Level L = 01
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if (((rem >>> bit) & 1) !== 0) {
      rem ^= 0x537 << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatBits(
  modules: Uint8Array,
  isFunc: Uint8Array,
  size: number,
  mask: number,
): void {
  const format = computeFormatBits(mask);
  const put = (row: number, col: number, bitIndex: number): void => {
    const idx = row * size + col;
    modules[idx] = (format >>> bitIndex) & 1;
    isFunc[idx] = 1;
  };

  // Copy 1 (around top-left finder): bit 14 (MSB) -> bit 0 (LSB)
  put(8, 0, 14);
  put(8, 1, 13);
  put(8, 2, 12);
  put(8, 3, 11);
  put(8, 4, 10);
  put(8, 5, 9);
  put(8, 7, 8);
  put(8, 8, 7);
  put(7, 8, 6);
  put(5, 8, 5);
  put(4, 8, 4);
  put(3, 8, 3);
  put(2, 8, 2);
  put(1, 8, 1);
  put(0, 8, 0);

  // Copy 2 (bottom-left vertical + top-right horizontal)
  for (let i = 0; i < 7; i += 1) {
    put(size - 1 - i, 8, 14 - i);
  }
  for (let i = 0; i < 8; i += 1) {
    put(8, size - 8 + i, 7 - i);
  }
}

function maskMatches(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: Uint8Array, size: number): number {
  let penalty = 0;

  // Rule 1 & Rule 3 across rows and columns
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < size; i += 1) {
      let runVal = -1;
      let runLen = 0;
      let windowBits = 0;
      for (let j = 0; j < size; j += 1) {
        const idx = pass === 0 ? i * size + j : j * size + i;
        const bit = modules[idx] ?? 0;
        if (bit === runVal) {
          runLen += 1;
          if (runLen === 5) {
            penalty += 3;
          } else if (runLen > 5) {
            penalty += 1;
          }
        } else {
          runVal = bit;
          runLen = 1;
        }
        windowBits = ((windowBits << 1) | bit) & 0x7ff;
        if (j >= 10 && (windowBits === 0b10111010000 || windowBits === 0b00001011101)) {
          penalty += 40;
        }
      }
    }
  }

  // Rule 2: 2x2 uniform blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r * size + c] ?? 0;
      if (
        v === (modules[r * size + c + 1] ?? 0) &&
        v === (modules[(r + 1) * size + c] ?? 0) &&
        v === (modules[(r + 1) * size + c + 1] ?? 0)
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark module balance
  let darkCount = 0;
  for (let i = 0; i < modules.length; i += 1) {
    darkCount += modules[i] ?? 0;
  }
  const percent = (darkCount * 100) / (size * size);
  penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return penalty;
}

export function encodeQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS.find((item) => bytes.length <= item.maxBytes);
  if (spec === undefined) {
    throw new RangeError(
      `QR text exceeds Version 6 ECC-L capacity (${bytes.length} > 134 bytes)`,
    );
  }

  const size = spec.size;
  const base = new Uint8Array(size * size);
  const isFunc = new Uint8Array(size * size);

  const setFunc = (row: number, col: number, dark: boolean): void => {
    const idx = row * size + col;
    base[idx] = dark ? 1 : 0;
    isFunc[idx] = 1;
  };

  // Three 7x7 finder patterns + 1-module quiet separators
  const finderOrigins: readonly (readonly [number, number])[] = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  for (const [top, left] of finderOrigins) {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) {
          continue;
        }
        const inFinder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inFinder &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  }

  // Alignment pattern for Versions 2-6
  if (spec.alignCenter !== null) {
    const ac = spec.alignCenter;
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        setFunc(ac + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i <= size - 9; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Always-dark module at (4 * version + 9, 8) === (size - 8, 8)
  setFunc(size - 8, 8, true);

  // Reserve format info cells before zig-zag data placement
  writeFormatBits(base, isFunc, size, 0);

  // Encode payload + RS ECC and place zig-zag right-to-left
  const codewords = encodeByteCodewords(bytes, spec);
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) {
      rightCol = 5;
    }
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx <= 1; dx += 1) {
        const col = rightCol - dx;
        const idx = row * size + col;
        if ((isFunc[idx] ?? 0) === 0) {
          const bit =
            bitIndex < totalBits
              ? ((codewords[bitIndex >>> 3] ?? 0) >>> (7 - (bitIndex & 7))) & 1
              : 0;
          base[idx] = bit;
          bitIndex += 1;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 standard masks and pick the lowest penalty matrix
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestMatrix = new Uint8Array(size * size);

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = base.slice();
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const idx = r * size + c;
        if ((isFunc[idx] ?? 0) === 0 && maskMatches(mask, r, c)) {
          candidate[idx] = (candidate[idx] ?? 0) ^ 1;
        }
      }
    }
    writeFormatBits(candidate, isFunc, size, mask);
    const penalty = evaluatePenalty(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  // Ensure format bits match winning mask
  writeFormatBits(bestMatrix, isFunc, size, bestMask);

  const modules = new Array<boolean>(size * size);
  for (let i = 0; i < bestMatrix.length; i += 1) {
    modules[i] = (bestMatrix[i] ?? 0) === 1;
  }
  return { size, modules };
}
