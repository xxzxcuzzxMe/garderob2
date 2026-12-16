#!/usr/bin/env node
/**
 * Локальная настройка в один запуск: создаёт .env (sqlite) и применяет схему БД.
 *   bun scripts/setup.mjs    или    node scripts/setup.mjs
 *
 * Если .env уже есть, но в нём типовые ошибки — чинит их:
 *  • DATABASE_URL пустой/закомментирован → вписывает локальный sqlite-путь
 *  • в качестве секрета вставлена сама команда «openssl rand -base64 32»
 *    → заменяет на настоящую случайную строку
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envPath = path.join(root, '.env');
const LOCAL_DB = 'file:../db/custom.db';

if (!existsSync(path.join(root, 'package.json'))) {
  console.error('✗ запустите из папки проекта — там, где лежит package.json');
  process.exit(1);
}

/** разбирает .env в «ключ → { строка, значение, закомментирован }» */
function parseEnv(content) {
  const lines = content.split(/\r?\n/);
  const entries = new Map(); // key без комментария
  const rawKeys = new Set(); // все упомянутые ключи, включая закомментированные
  for (const line of lines) {
    const commented = /^\s*#\s*/.test(line);
    const m = line.match(/^\s*#?\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (!m) continue;
    rawKeys.add(m[1]);
    if (!commented && !entries.has(m[1])) entries.set(m[1], { value: m[2].trim() });
  }
  return { lines, entries, rawKeys };
}

const randSecret = () => randomBytes(32).toString('base64');

let fixed = [];

if (!existsSync(envPath)) {
  writeFileSync(
    envPath,
    `DATABASE_URL="${LOCAL_DB}"\nAUTH_SECRET=${randSecret()}\n`,
    'utf8',
  );
  console.log('✓ создал .env → локальная база db/custom.db (sqlite)');
} else {
  const raw = readFileSync(envPath, 'utf8');
  const { lines, entries, rawKeys } = parseEnv(raw);
  const next = [...lines];
  const appended = [];

  // 1) DATABASE_URL: нужен непустой локальный путь
  const dbLineIdx = next.findIndex((l) => /^\s*DATABASE_URL\s*=/.test(l));
  const dbVal = entries.get('DATABASE_URL')?.value ?? '';
  if (!dbVal || dbVal === '""' || dbVal === "''") {
    if (dbLineIdx >= 0) {
      next[dbLineIdx] = `DATABASE_URL="${LOCAL_DB}"`;
    } else {
      appended.push(`DATABASE_URL="${LOCAL_DB}"`);
    }
    fixed.push('DATABASE_URL был пуст — вписал локальную базу db/custom.db');
  } else if (!rawKeys.has('DATABASE_URL')) {
    appended.push(`DATABASE_URL="${LOCAL_DB}"`);
    fixed.push('добавил DATABASE_URL с локальной базой');
  }

  // 2) секреты: literal-команда или отсутствие
  for (const key of ['AUTH_SECRET', 'NEXTAUTH_SECRET']) {
    const val = entries.get(key)?.value ?? '';
    const lineIdx = next.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
    const bad = /openssl rand|base64 32/.test(val);
    if (val && !bad) continue;
    if (lineIdx >= 0 && (bad || !val)) {
      next[lineIdx] = `${key}=${randSecret()}`;
      if (bad) fixed.push(`${key}: вместо команды «openssl rand…» вписана случайная строка`);
    } else if (!rawKeys.has(key)) {
      // не добавляем NEXTAUTH_SECRET без google-ключей — он не обязателен
      if (key === 'AUTH_SECRET') appended.push(`${key}=${randSecret()}`);
    }
  }

  if (appended.length) next.push('', '# — добавлено scripts/setup.mjs —', ...appended);
  if (next.join('\n') !== raw) {
    writeFileSync(envPath, next.join('\n'), 'utf8');
    console.log('• .env уже существует — проверил и подправил:');
    for (const f of fixed) console.log(`  ✎ ${f}`);
    if (appended.length) for (const a of appended) console.log(`  + ${a.split('=')[0]}`);
  } else {
    console.log('• .env уже существует и в порядке — не трогаю его');
  }
}

if (!existsSync(path.join(root, 'node_modules'))) {
  console.error('✗ нет папки node_modules — сначала установите зависимости:');
  console.error('    bun install        (или: npm install)');
  process.exit(1);
}

const isBun = !!process.versions.bun;
const isWin = process.platform === 'win32';
const runner = isBun ? 'bunx' : isWin ? 'npx.cmd' : 'npx';

console.log(`→ применяю схему базы (${runner} prisma db push)…`);
const r = spawnSync(
  runner,
  ['prisma', 'db', 'push', '--schema', 'prisma/schema.prisma', '--accept-data-loss'],
  { stdio: 'inherit' },
);
if (r.status !== 0) {
  console.error('✗ prisma db push не удался — причина в сообщении выше');
  process.exit(r.status ?? 1);
}

console.log(`
готово! дальше:
  bun scripts/seed.ts     — демо-данные (не обязательно; нужен bun)
  bun run dev             — запуск → http://localhost:3000
  (если ставили через npm: npm run dev)
`);
