/**
 * Serve the Edge Functions on this machine, for development only.
 *
 * Why this exists
 * ───────────────
 * The OCPP gateway runs on a laptop behind NAT. A function running in
 * Supabase's cloud has no route to it — the same asymmetry that made the old
 * pull-based sync impossible and the shim push instead. So until the gateway
 * has a public address, the only way to exercise start → charge → stop end to
 * end is to run the functions here, beside the gateway, against the real
 * project's database.
 *
 * It is not a substitute for deploying them, and it changes nothing about
 * them: each function is run exactly as written, in its own Deno process.
 *
 *     deno run -A scripts/dev-functions.ts --env supabase/.env.local
 *
 * Then point the app at it:  EXPO_PUBLIC_FUNCTIONS_URL=http://localhost:9100
 */

const FUNCTIONS = ['start-charge', 'stop-charge'] as const;
const ROUTER_PORT = 9100;
const FIRST_CHILD_PORT = 9101;

function readEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of Deno.readTextFileSync(path).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    out[t.slice(0, i)] = t.slice(i + 1);
  }
  return out;
}

const envArg = Deno.args.indexOf('--env');
const env = envArg >= 0 ? readEnvFile(Deno.args[envArg + 1]) : {};

const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
  .filter((k) => !env[k] && !Deno.env.get(k));
if (missing.length) {
  console.error(`missing: ${missing.join(', ')} — pass --env supabase/.env.local`);
  Deno.exit(1);
}
if (!env.OCPP_GATEWAY_URL && !Deno.env.get('OCPP_GATEWAY_URL')) {
  console.error('warning: OCPP_GATEWAY_URL is not set — start-charge will refuse every charge');
}

const ports = new Map<string, number>();
const children: Deno.ChildProcess[] = [];

FUNCTIONS.forEach((name, i) => {
  const port = FIRST_CHILD_PORT + i;
  ports.set(name, port);
  const cmd = new Deno.Command('deno', {
    args: ['run', '-A', `supabase/functions/${name}/index.ts`],
    env: { ...env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}` },
    stdout: 'inherit',
    stderr: 'inherit',
  });
  children.push(cmd.spawn());
  console.log(`  ${name.padEnd(14)} → 127.0.0.1:${port}`);
});

const stop = () => {
  for (const c of children) {
    try {
      c.kill('SIGTERM');
    } catch {
      // already gone
    }
  }
  Deno.exit(0);
};
Deno.addSignalListener('SIGINT', stop);
Deno.addSignalListener('SIGTERM', stop);

/* THE ROUTER LISTENS ON EVERY INTERFACE, THE FUNCTIONS ON NONE.
   A phone running the APK has to reach this router across the Wi-Fi, so the
   hostname is stated rather than left to a Deno default that has changed
   before. The child functions stay on 127.0.0.1 (see DENO_SERVE_ADDRESS
   above) because nothing outside this machine has any business calling them
   directly — the router is the only door. */
const LAN = Deno.networkInterfaces()
  .filter((n) => n.family === "IPv4" && n.address !== "127.0.0.1")
  .map((n) => n.address);

console.log(`\nrouter on http://localhost:${ROUTER_PORT}  (POST /<function-name>)`);
if (LAN.length) {
  console.log(`\nFor a phone on this Wi-Fi, app/.env wants one of:`);
  for (const ip of LAN) console.log(`  EXPO_PUBLIC_FUNCTIONS_URL=http://${ip}:${ROUTER_PORT}`);
  console.log(
    `\nIf the phone cannot reach it, macOS is firewalling the port:\n` +
    `  System Settings > Network > Firewall > Options, and allow deno.\n`,
  );
} else {
  console.log(`\nNo LAN address — a phone will not be able to reach this.\n`);
}

Deno.serve({ port: ROUTER_PORT, hostname: "0.0.0.0" }, async (req) => {
  const name = new URL(req.url).pathname.replace(/^\/+|\/+$/g, '');
  const port = ports.get(name);
  if (!port) {
    return new Response(JSON.stringify({ ok: false, reason: `no such function: ${name}` }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const upstream = new Request(`http://127.0.0.1:${port}/`, req);
  try {
    return await fetch(upstream);
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, reason: `${name} is not answering: ${e}` }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }
});
