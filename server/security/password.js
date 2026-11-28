import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from '../middleware/error.middleware.js';
const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
let active=0;
async function deriveKey(password,salt) {
  if(active>=2) fail(429,'Authentication busy. Try again shortly.');
  active++;
  try{return await derive(password,salt,64,options)}finally{active--}
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt);
  return ['scrypt1', salt, key.toString('hex')].join('$');
}
export async function verifyPassword(password, hash) {
  const valid = /^scrypt1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(hash || '');
  const [, salt, key] = valid ? hash.split('$') : ['', '0'.repeat(32), '0'.repeat(128)];
  const result = await deriveKey(password, salt);
  return timingSafeEqual(result, Buffer.from(key, 'hex')) && valid;
}
