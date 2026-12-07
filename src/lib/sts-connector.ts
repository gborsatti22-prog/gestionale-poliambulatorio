import crypto from "node:crypto";
import zlib from "node:zlib";

export const STS_ENDPOINTS = {
  TEST: "https://invioSS730pTest.sanita.finanze.it/InvioTelematicoSS730pMtomWeb/InvioTelematicoSS730pMtomPort",
  PRODUCTION:
    "https://invioSS730p.sanita.finanze.it/InvioTelematicoSS730pMtomWeb/InvioTelematicoSS730pMtomPort",
} as const;

function getAesKey(): Buffer {
  const raw = process.env.APP_ENCRYPTION_KEY || "";
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  return crypto.createHash("sha256").update(raw || "fallback-key").digest();
}

export function encryptStsSecret(plainText: string): string {
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptStsSecret(cipherPayload: string): string {
  const [ivHex, tagHex, dataHex] = cipherPayload.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Formato credenziale STS cifrata non valido.");
  }
  const key = getAesKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function normalizeCertificateToPem(certInput: string): string {
  const trimmed = certInput.trim();
  if (trimmed.includes("-----BEGIN CERTIFICATE-----")) {
    return trimmed;
  }
  const cleanBase64 = trimmed.replace(/\s+/g, "");
  const wrapped = cleanBase64.match(/.{1,64}/g)?.join("\n") || cleanBase64;
  return `-----BEGIN CERTIFICATE-----\n${wrapped}\n-----END CERTIFICATE-----`;
}

export function encryptWithMefPublicKey(
  plainValue: string,
  certificatePemOrBase64: string
): string {
  const pem = normalizeCertificateToPem(certificatePemOrBase64);
  const encrypted = crypto.publicEncrypt(
    {
      key: pem,
      padding: crypto.constants.RSA_PKCS1_PADDING,
    },
    Buffer.from(plainValue, "utf8")
  );
  return encrypted.toString("base64");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function extractXmlTag(xml: string, tagName: string): string | null {
  const regex = new RegExp(
    `<(?:[a-zA-Z0-9_]+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tagName}>`,
    "i"
  );
  const match = xml.match(regex);
  return match ? match[1].trim() : null;
}

export interface StsTransmissionResult {
  success: boolean;
  protocolNumber: string | null;
  outcomeCode: string | null;
  outcomeDescription: string;
  rawResponseSnippet?: string;
}

export async function transmitXmlToSogei(params: {
  environment: "TEST" | "PRODUCTION";
  username: string;
  password: string;
  pincode: string;
  ownerFiscalCode: string;
  certificatePem: string;
  codiceRegione?: string | null;
  codiceAsl?: string | null;
  codiceSsa?: string | null;
  fileName: string;
  xmlContent: string;
}): Promise<StsTransmissionResult> {
  let encryptedPincode: string;
  let encryptedOwnerCf: string;

  try {
    encryptedPincode = encryptWithMefPublicKey(
      params.pincode,
      params.certificatePem
    );
    encryptedOwnerCf = encryptWithMefPublicKey(
      params.ownerFiscalCode.toUpperCase(),
      params.certificatePem
    );
  } catch (certErr) {
    const msg =
      certErr instanceof Error ? certErr.message : "Certificato non valido";
    return {
      success: false,
      protocolNumber: null,
      outcomeCode: "CERT_ERROR",
      outcomeDescription: `Errore nella cifratura con il certificato pubblico MEF (SanitelCF.cer): ${msg}`,
    };
  }

  const gzippedBase64 = zlib
    .gzipSync(Buffer.from(params.xmlContent, "utf8"))
    .toString("base64");

  const optionalTags: string[] = [];
  if (params.codiceRegione) {
    optionalTags.push(
      `      <codiceRegione>${escapeXml(params.codiceRegione.toUpperCase())}</codiceRegione>`
    );
  }
  if (params.codiceAsl) {
    optionalTags.push(
      `      <codiceAsl>${escapeXml(params.codiceAsl.toUpperCase())}</codiceAsl>`
    );
  }
  if (params.codiceSsa) {
    optionalTags.push(
      `      <codiceSSA>${escapeXml(params.codiceSsa.toUpperCase())}</codiceSSA>`
    );
  }

  const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:inv="http://invio.mtom.ss730p.sanita.finanze.it/">
  <soapenv:Header/>
  <soapenv:Body>
    <inv:invioTelematicoSpeseSanitarie730p>
      <nomeFileAllegato>${escapeXml(params.fileName)}</nomeFileAllegato>
      <pincodeInvianteCifrato>${encryptedPincode}</pincodeInvianteCifrato>
      <datiProprietario>
${optionalTags.join("\n")}
        <cfProprietario>${encryptedOwnerCf}</cfProprietario>
      </datiProprietario>
      <documento>${gzippedBase64}</documento>
    </inv:invioTelematicoSpeseSanitarie730p>
  </soapenv:Body>
</soapenv:Envelope>`;

  const endpointUrl =
    params.environment === "PRODUCTION"
      ? STS_ENDPOINTS.PRODUCTION
      : STS_ENDPOINTS.TEST;

  const basicAuth = Buffer.from(
    `${params.username}:${params.password}`,
    "utf8"
  ).toString("base64");

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const response = await fetch(endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        Authorization: `Basic ${basicAuth}`,
        SOAPAction: '""',
      },
      body: soapEnvelope,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    const responseXml = await response.text();

    if (response.status === 401 || response.status === 403) {
      return {
        success: false,
        protocolNumber: null,
        outcomeCode: `HTTP_${response.status}`,
        outcomeDescription:
          "Autenticazione rifiutata dal portale Sistema TS: verifica Codice Identificativo (Utente) e Password STS.",
      };
    }

    const faultString = extractXmlTag(responseXml, "faultstring");
    if (faultString) {
      return {
        success: false,
        protocolNumber: null,
        outcomeCode: "SOAP_FAULT",
        outcomeDescription: `Errore SOAP Sistema TS: ${faultString}`,
        rawResponseSnippet: responseXml.slice(0, 600),
      };
    }

    const esitoChiamata = extractXmlTag(responseXml, "esitoChiamata");
    const protocollo = extractXmlTag(responseXml, "protocollo");
    const codiceEsito = extractXmlTag(responseXml, "codiceEsito");
    const descrizioneEsito = extractXmlTag(responseXml, "descrizioneEsito");

    const isOk =
      esitoChiamata === "0" ||
      codiceEsito === "000" ||
      (Boolean(protocollo) && protocollo !== "0");

    if (isOk) {
      return {
        success: true,
        protocolNumber: protocollo || "PROTOCOLLO_ACQUISITO",
        outcomeCode: codiceEsito || esitoChiamata || "000",
        outcomeDescription:
          descrizioneEsito ||
          "Invio telematico acquisito correttamente dal Sistema Tessera Sanitaria.",
      };
    }

    return {
      success: false,
      protocolNumber: protocollo,
      outcomeCode: codiceEsito || esitoChiamata || `HTTP_${response.status}`,
      outcomeDescription:
        descrizioneEsito ||
        `Il server Sistema TS ha restituito esito negativo (HTTP ${response.status}).`,
      rawResponseSnippet: responseXml.slice(0, 600),
    };
  } catch (netErr) {
    const msg =
      netErr instanceof Error ? netErr.message : "Errore di connessione";
    return {
      success: false,
      protocolNumber: null,
      outcomeCode: "NETWORK_ERROR",
      outcomeDescription: `Connessione ai server Sogei (${params.environment}) non riuscita: ${msg}`,
    };
  }
}
