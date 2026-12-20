// jwks-rsa 4.1.0 usa require('jose'), incompatível com o runtime da Vercel
// quando require(ESM) está desativado. Remover ao atualizar para uma versão corrigida.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const fromAdmin = createRequire(import.meta.resolve('firebase-admin/auth'));
const fromJwks = createRequire(fromAdmin.resolve('jwks-rsa'));
const { version } = fromJwks('../package.json');
function patch(path, before, after) {
    const file = fromJwks.resolve(path);
    const source = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const legacy = "const jose = require('jose');";
    if (!source.includes(after)) {
        if (!source.includes(legacy) || !source.includes(before)) {
            throw new Error('Estrutura inesperada de jwks-rsa. Confira a compatibilidade com jose.');
        }
        // Substituir o arquivo sem alterar cópias vinculadas no cache do gerenciador.
        const fixed = source.replace(legacy, '').replace(before, after);
        writeFileSync(file + '.tmp', fixed);
        renameSync(file + '.tmp', file);
    }
}

if (version === '4.1.0') {
    const fn = 'async function retrieveSigningKeys(jwks) {';
    patch('./utils.js', fn, fn + "\n  const jose = await import('jose');");
    const provider = 'function secretProvider(req, rawJwtToken, cb) {';
    patch('./integrations/passport.js', provider,
        `async ${provider}
    let jose;
    try { jose = await import('jose'); } catch (err) { return cb(err); }`);
}
