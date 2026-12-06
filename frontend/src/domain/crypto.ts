/**
 * RNF01: Armazenamento seguro de senhas com PBKDF2-SHA256 + salt aleatório via Web Crypto API.
 * Nunca armazena ou compara senhas em texto puro no armazenamento local.
 */

const ITERATIONS = 10_000;
const KEY_LENGTH_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function generateRandomSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

/**
 * Fallback leve apenas se `crypto.subtle` não estiver disponível em contexto inseguro HTTP não-localhost.
 * Em navegadores modernos (localhost/HTTPS) e Node/Vitest, PBKDF2-SHA256 real é sempre utilizado.
 */
function fallbackSaltedDigest(password: string, saltHex: string): string {
  const input = `${saltHex}:${password}:semeia-rnf01`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export async function hashPassword(password: string, explicitSaltHex?: string): Promise<string> {
  const saltHex = explicitSaltHex ?? generateRandomSaltHex(16);

  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const encoder = new TextEncoder();
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveBits"],
    );
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: hexToBytes(saltHex) as BufferSource,
        iterations: ITERATIONS,
        hash: "SHA-256",
      },
      keyMaterial,
      KEY_LENGTH_BITS,
    );
    const hashHex = bytesToHex(new Uint8Array(derivedBits));
    return `pbkdf2_sha256$${ITERATIONS}$${saltHex}$${hashHex}`;
  }

  return `fnv_salted$1$${saltHex}$${fallbackSaltedDigest(password, saltHex)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4) return false;

  const [scheme, iterStr, saltHex, expectedHashHex] = parts;

  if (scheme === "pbkdf2_sha256" && typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const iterations = Number(iterStr) || ITERATIONS;
    const encoder = new TextEncoder();
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveBits"],
    );
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: hexToBytes(saltHex) as BufferSource,
        iterations,
        hash: "SHA-256",
      },
      keyMaterial,
      KEY_LENGTH_BITS,
    );
    const candidateHex = bytesToHex(new Uint8Array(derivedBits));
    return constantTimeEqual(candidateHex, expectedHashHex);
  }

  if (scheme === "fnv_salted") {
    return constantTimeEqual(fallbackSaltedDigest(password, saltHex), expectedHashHex);
  }

  return false;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
