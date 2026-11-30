import { access } from 'node:fs/promises';

export async function chromiumLaunchOptions() {
  let executablePath = process.env.ARCHBOOK_CHROMIUM;
  if (!executablePath && process.platform === 'win32') {
    for (const candidate of [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ]) {
      try { await access(candidate); executablePath = candidate; break; } catch {}
    }
  }
  return { executablePath, args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] };
}
