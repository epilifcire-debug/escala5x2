// Cria ou atualiza o Administrador Master.
// Uso: DATABASE_URL=... node scripts/criar-master.js <login> <senha> [email] [nome]
'use strict';
// SSL: aceita ?ssl=true ou ?sslmode=require na URL (ou DATABASE_SSL=true) sem exigir certificado verificado.
function conexao(url) {
  let u;
  try { u = new URL(url); } catch { return { connectionString: url, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false }; }
  const pedeSsl = ['true', 'require', 'verify-ca', 'verify-full', 'prefer'].includes(String(u.searchParams.get('ssl') || u.searchParams.get('sslmode') || '').toLowerCase()) || process.env.DATABASE_SSL === 'true';
  ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey'].forEach((k) => u.searchParams.delete(k));
  return { connectionString: u.toString(), ssl: pedeSsl ? { rejectUnauthorized: false } : false };
}

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const [login, senha, email, nome] = process.argv.slice(2);
if (!process.env.DATABASE_URL || !login || !senha) {
  console.error('Uso: DATABASE_URL=... node scripts/criar-master.js <login> <senha> [email] [nome]');
  process.exit(1);
}
if (senha.length < 6) { console.error('A senha precisa ter pelo menos 6 caracteres.'); process.exit(1); }

(async () => {
  const schema = (process.env.DB_SCHEMA || 'escala5x2').replace(/[^a-z0-9_]/gi, '');
  const pool = new Pool({ ...conexao(process.env.DATABASE_URL), options: `-c search_path=${schema},public` });
  const hash = await bcrypt.hash(senha, 10);
  await pool.query(
    `INSERT INTO usuarios (nome, login, email, senha_hash, papel) VALUES ($1,$2,$3,$4,'master')
     ON CONFLICT ((lower(login))) DO UPDATE SET senha_hash=EXCLUDED.senha_hash, papel='master', ativo=TRUE, trocar_senha=FALSE,
       email=COALESCE(EXCLUDED.email, usuarios.email)`,
    [nome || 'Eric Filipe', login, email || null, hash]
  );
  console.log(`Admin Master "${login}" pronto.`);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
