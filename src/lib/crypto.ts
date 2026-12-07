import crypto from "node:crypto";

function getEncryptionKey(): Buffer {
  const rawKey = process.env.APP_ENCRYPTION_KEY || "";
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }
  return crypto.createHash("sha256").update(rawKey).digest();
}

export function encryptText(plainText: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptText(cipherPayload: string): string {
  const [ivHex, authTagHex, encryptedHex] = cipherPayload.split(":");
  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new Error("Formato dato cifrato non valido");
  }
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function hashFiscalCode(fiscalCode: string): string {
  const normalized = fiscalCode.trim().toUpperCase();
  return crypto
    .createHmac("sha256", getEncryptionKey())
    .update(normalized)
    .digest("hex");
}
