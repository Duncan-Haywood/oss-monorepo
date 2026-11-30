// Test-only helper: a server.mjs child started with PORT=0 binds an ephemeral
// loopback port and logs it; resolve its base URL from that line, so parallel
// test files never collide on a fixed port.
export function loopbackBase(child) {
  return new Promise((resolve, reject) => {
    let out = "";
    const onData = (chunk) => {
      out += chunk;
      const m = out.match(/listening on :(\d+)/);
      if (!m) return;
      child.stdout.off("data", onData);
      const port = Number(m[1]);
      if (!port) return reject(new Error(`server reported port ${m[1]}`));
      resolve(`http://127.0.0.1:${port}`);
    };
    child.stdout.on("data", onData);
    child.once("exit", (code) => reject(new Error(`server exited (${code}) before listening: ${out}`)));
  });
}
