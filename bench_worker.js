// Makes proofs in a worker, so that the page stays responsive.
import createModule from "./seed_link.mjs";

const round = (x) => Math.round(x);

async function loadCircuits(kind) {
  const response = await fetch(`./${kind}.gz`);
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function timed(f) {
  const start = performance.now();
  const result = f();
  return [round(performance.now() - start), result];
}

async function run(kind, rounds) {
  const start = performance.now();
  const module = await createModule({ circuits: await loadCircuits(kind) });
  module._sl_load(Number(kind === "evm"));
  module.circuits = undefined;
  const out = { load: round(performance.now() - start), prove: [], verify: [], ok: true };
  for (let i = 0; i < rounds; i++) {
    module._sl_derive(0);
    const [prove, proved] = timed(() => module._sl_prove(0));
    const [verify, verified] = timed(() => module._sl_verify());
    out.prove.push(prove);
    out.verify.push(verify);
    out.ok &&= Boolean(proved && verified);
    postMessage({ progress: `${kind} ${i + 1}`, prove, verify, heapMb: round(module._sl_heap_mb()) });
  }
  // With fixed randomness, to compare with the native build.
  module._sl_derive(0);
  module._sl_prove(1);
  out.proof = module.ccall("sl_proof_hash", "string");
  out.heapMb = round(module._sl_heap_mb());
  return out;
}

onmessage = async ({ data }) => {
  try {
    postMessage({
      result: {
        seed: await run("seed", data.rounds),
        evm: await run("evm", data.rounds),
      },
    });
  } catch (error) {
    postMessage({ result: { error: String(error?.stack ?? error) } });
  }
};
