import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80:')) return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIPv4(mapped);
  }
  return false;
}

function isPrivateAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family === 6) return isPrivateIPv6(ip);
  return true;
}

export async function validateMcpServerUrl(rawUrl: string): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please provide an MCP Server URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include https:// (or http://) and a valid host.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: `Unsupported protocol "${parsed.protocol}". Remote MCP servers must use http:// or https://.`,
    };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === 'metadata.google.internal' ||
    hostname.endsWith('.internal')
  ) {
    return {
      ok: false,
      error:
        'Local or internal addresses cannot be reached from this hosted server. Please provide a publicly accessible HTTPS MCP Server URL (for example, Cloud Run, Railway, Render, ngrok, or Cloudflare Tunnel).',
    };
  }

  if (net.isIP(hostname) && isPrivateAddress(hostname)) {
    return {
      ok: false,
      error:
        'Private or loopback IP addresses are blocked for security. Please use a publicly reachable HTTPS MCP Server URL.',
    };
  }

  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (records.length === 0) {
      return { ok: false, error: `Could not resolve hostname "${hostname}".` };
    }
    for (const record of records) {
      if (isPrivateAddress(record.address)) {
        return {
          ok: false,
          error: `The host "${hostname}" resolves to a private network address, which is not allowed.`,
        };
      }
    }
  } catch {
    return {
      ok: false,
      error: `Could not resolve host "${hostname}". Check the MCP Server URL and try again.`,
    };
  }

  return { ok: true, url: parsed };
}
