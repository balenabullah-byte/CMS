import {fail} from '../middleware/error.middleware.js';

export function publicOrigin() {
  if (!process.env.CMS_PUBLIC_BASE_URL?.trim())
    fail(503,'Set CMS_PUBLIC_BASE_URL in server/.env, then restart the backend API.');
  let url;
  try { url=new URL(process.env.CMS_PUBLIC_BASE_URL); } catch {}
  const production=process.env.NODE_ENV==='production';
  const privateHost=url && /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(url.hostname);
  if (!url || url.username || url.password || url.pathname!=='/' || url.search || url.hash ||
      (url.protocol!=='https:' && !(url.protocol==='http:' && privateHost && !production)) ||
      (production && (privateHost || !url.hostname.includes('.') || url.hostname.endsWith('.localhost') || /^[\d.]+$/.test(url.hostname))))
    fail(503,production?'Configure a public HTTPS CMS_PUBLIC_BASE_URL.':'Use an HTTPS origin or a localhost or private IPv4 HTTP origin in server/.env and restart the API.');
  return url.origin;
}
