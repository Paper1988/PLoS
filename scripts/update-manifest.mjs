// Run after a signed Apple Silicon Tauri build. Verify the key and trusted
// version before preparing a manifest that existing installations will accept.
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const read = file => readFileSync(file, "utf8");
const { version } = JSON.parse(read("src-tauri/tauri.conf.json"));
assert.equal(version, JSON.parse(read("package.json")).version);
const tag = "v" + version;
if (process.env.GITHUB_REF_NAME) assert.equal(process.env.GITHUB_REF_NAME, tag);
const { pubkey } = JSON.parse(read("src-tauri/tauri.macos.conf.json")).plugins.updater;
const base = "src-tauri/target/release/bundle";
const archive = "PLOS.app.tar.gz";
const dmg = `PLOS_${version}_aarch64.dmg`;
const bytes = readFileSync(`${base}/macos/${archive}`);
const signature = read(`${base}/macos/${archive}.sig`).trim();
const lines = value => Buffer.from(value, "base64").toString().split(/\r?\n/);
const key = Buffer.from(lines(pubkey)[1], "base64");
const [, packet, comment, globalSignature] = lines(signature);
const signed = Buffer.from(packet, "base64");
assert.deepEqual(signed.subarray(2, 10), key.subarray(2, 10), "Unexpected signing key");
const publicKey = createPublicKey({
  format: "der", type: "spki",
  key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), key.subarray(10)]),
});
const sig = signed.subarray(10);
const digest = createHash("blake2b512").update(bytes).digest();
assert.equal(signed.toString("ascii", 0, 2), "ED");
assert(verify(null, digest, publicKey, sig), "Invalid archive signature");
assert(comment.startsWith("trusted comment: ") && comment.endsWith("\tversion:" + version));
const trusted = Buffer.concat([sig, Buffer.from(comment.slice("trusted comment: ".length))]);
assert(verify(null, trusted, publicKey, Buffer.from(globalSignature, "base64")), "Invalid version signature");
const url = `https://github.com/Paper1988/PLoS/releases/download/${tag}/${archive}`;
const manifest = {
  version, notes: process.env.RELEASE_NOTES || "", pub_date: new Date().toISOString(),
  platforms: { "darwin-aarch64": { signature, url } },
};
writeFileSync(base + "/latest.json", JSON.stringify(manifest, null, 2) + "\n");
const sha = data => createHash("sha256").update(data).digest("hex");
writeFileSync(base + "/SHA256SUMS.txt",
  `${sha(readFileSync(base + "/dmg/" + dmg))}  ${dmg}\n${sha(bytes)}  ${archive}\n`);
