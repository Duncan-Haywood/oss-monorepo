// SHA3-512 (FIPS 202) in plain JavaScript, so the browser page can check a NAV
// electronicInvoiceHash without node:crypto. Each 64-bit lane is two 32-bit halves
// (hi, lo) in an Int32Array: the same digest as the first, BigInt-lane version at about
// 20x the speed (docs/history/einvoice-pro-tests-perf-2026-11-30.md). sha3.test.mjs
// compares it with node:crypto on random inputs.

// Round constants as [hi, lo] pairs.
const RC = new Int32Array([
  0x00000000, 0x00000001, 0x00000000, 0x00008082, 0x80000000, 0x0000808a, 0x80000000, 0x80008000,
  0x00000000, 0x0000808b, 0x00000000, 0x80000001, 0x80000000, 0x80008081, 0x80000000, 0x00008009,
  0x00000000, 0x0000008a, 0x00000000, 0x00000088, 0x00000000, 0x80008009, 0x00000000, 0x8000000a,
  0x00000000, 0x8000808b, 0x80000000, 0x0000008b, 0x80000000, 0x00008089, 0x80000000, 0x00008003,
  0x80000000, 0x00008002, 0x80000000, 0x00000080, 0x00000000, 0x0000800a, 0x80000000, 0x8000000a,
  0x80000000, 0x80008081, 0x80000000, 0x00008080, 0x00000000, 0x80000001, 0x80000000, 0x80008008,
]);
// Rotation offsets r[x + 5y].
const R = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
// Where rho-pi moves lane x + 5y: y + 5((2x + 3y) mod 5).
const PI = Array.from({ length: 25 }, (_, i) => { const x = i % 5, y = (i / 5) | 0; return y + 5 * ((2 * x + 3 * y) % 5); });
const C = new Int32Array(10), B = new Int32Array(50);

/** Keccak-f[1600] on s: lane i is s[2i] (high 32 bits), s[2i + 1] (low 32 bits). */
function keccakF(s) {
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      C[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40];
      C[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41];
    }
    for (let x = 0; x < 5; x++) {
      const p = 2 * ((x + 4) % 5), q = 2 * ((x + 1) % 5);
      const qh = C[q], ql = C[q + 1];
      const dh = C[p] ^ ((qh << 1) | (ql >>> 31)), dl = C[p + 1] ^ ((ql << 1) | (qh >>> 31));
      for (let y = 0; y < 50; y += 10) { s[y + 2 * x] ^= dh; s[y + 2 * x + 1] ^= dl; }
    }
    for (let i = 0; i < 25; i++) {
      const h = s[2 * i], l = s[2 * i + 1], n = R[i], j = 2 * PI[i];
      if (n === 0) { B[j] = h; B[j + 1] = l; }
      else if (n < 32) { B[j] = (h << n) | (l >>> (32 - n)); B[j + 1] = (l << n) | (h >>> (32 - n)); }
      else if (n === 32) { B[j] = l; B[j + 1] = h; }
      else { const m = n - 32; B[j] = (l << m) | (h >>> (32 - m)); B[j + 1] = (h << m) | (l >>> (32 - m)); }
    }
    for (let y = 0; y < 50; y += 10) {
      for (let x = 0; x < 5; x++) {
        const a = y + 2 * x, b = y + 2 * ((x + 1) % 5), c = y + 2 * ((x + 2) % 5);
        s[a] = B[a] ^ (~B[b] & B[c]);
        s[a + 1] = B[a + 1] ^ (~B[b + 1] & B[c + 1]);
      }
    }
    s[0] ^= RC[2 * round];
    s[1] ^= RC[2 * round + 1];
  }
}

/** SHA3-512 of a Uint8Array (or a string, taken as UTF-8); returns lower-case hex. */
export function sha3_512Hex(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const rate = 72; // (1600 - 2 * 512) / 8
  const padded = new Uint8Array(Math.ceil((bytes.length + 1) / rate) * rate);
  padded.set(bytes);
  padded[bytes.length] ^= 0x06;
  padded[padded.length - 1] ^= 0x80;
  const s = new Int32Array(50);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      const o = off + i * 8; // lanes are little-endian
      s[2 * i + 1] ^= padded[o] | (padded[o + 1] << 8) | (padded[o + 2] << 16) | (padded[o + 3] << 24);
      s[2 * i] ^= padded[o + 4] | (padded[o + 5] << 8) | (padded[o + 6] << 16) | (padded[o + 7] << 24);
    }
    keccakF(s);
  }
  let hex = "";
  for (let i = 0; i < 8; i++) {
    for (const word of [s[2 * i + 1], s[2 * i]]) {
      for (let k = 0; k < 32; k += 8) hex += ((word >>> k) & 0xff).toString(16).padStart(2, "0");
    }
  }
  return hex;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
/** Strict Base64 to bytes (whitespace ignored); throws on anything else. */
export function base64Bytes(text) {
  const clean = String(text).replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw new Error("not base64");
  const body = clean.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((body.length * 3) / 4));
  let bits = 0, acc = 0, j = 0;
  for (const ch of body) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, j);
}
