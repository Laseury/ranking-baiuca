import { createPublicKey, verify } from 'node:crypto';

const keys = new Map();

function keyFor(publicKeyHex) {
    if (!keys.has(publicKeyHex)) {
        const x = Buffer.from(publicKeyHex, 'hex').toString('base64url');
        keys.set(publicKeyHex, createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' }));
    }
    return keys.get(publicKeyHex);
}

/**
 * Confere a assinatura Ed25519 que o Discord manda em toda interação
 * (headers X-Signature-Ed25519 e X-Signature-Timestamp). O Discord testa o
 * endpoint com assinaturas inválidas e exige que sejam recusadas.
 */
export function isValidSignature(rawBody, signatureHex, timestamp, publicKeyHex) {
    if (!signatureHex || !timestamp || !/^[0-9a-f]{128}$/i.test(signatureHex)) return false;
    try {
        return verify(
            null,
            Buffer.from(timestamp + rawBody),
            keyFor(publicKeyHex),
            Buffer.from(signatureHex, 'hex'),
        );
    } catch {
        return false;
    }
}
