// Exodus: files that exist to hold passwords or keys (.env, private keys, credentials.json, ...). They are refused by
// their name, before anything is sent. The server has the same list in exodus_rules.py: change both together.
// Pure (no DOM), so it can be tested.

const KEY_NAMES = new Set([
  ".env", ".envrc", ".npmrc", ".pypirc", ".netrc", "_netrc", ".git-credentials", ".htpasswd", ".pgpass", ".my.cnf",
  ".dockercfg", ".dockerconfigjson", ".vault-token", "credentials", "credentials.json", "kubeconfig",
  "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519",
]);
const KEY_ENDINGS = [
  ".env", ".pem", ".key", ".p8", ".p12", ".pfx", ".jks", ".keystore", ".ppk", ".kdbx", ".ovpn",
  ".tfstate", ".tfstate.backup", ".tfvars", ".tfvars.json",
];
const KEY_PATTERN = /^(?:client_secret.*\.json|service[-_]?account.*\.json|secrets?\.(?:json|ya?ml|toml|ini|txt|env)|credentials\.(?:ya?ml|toml|ini|csv|txt))$/;
const KEY_FOLDERS = new Set([".ssh", ".aws", ".gnupg", ".kube", ".git"]);
// These show which names a project needs, without values. Their text is still checked.
const ENV_EXAMPLES = new Set([".env.example", ".env.sample", ".env.template", ".env.dist"]);

export function isKeyFile(path) {
  const parts = String(path || "").replace(/\\/g, "/").split("/").map((p) => p.trim().replace(/[. ]+$/, "").toLowerCase());
  const name = parts[parts.length - 1];
  const folders = parts.slice(0, -1);
  if (folders.some((f) => KEY_FOLDERS.has(f)) || parts.slice(-2).join("/") === ".docker/config.json") return true;
  if (ENV_EXAMPLES.has(name)) return false;
  return KEY_NAMES.has(name) || name.startsWith(".env.") || KEY_ENDINGS.some((e) => name.endsWith(e)) || KEY_PATTERN.test(name);
}

export const KEY_FILE_REASON = "this kind of file holds passwords or keys, so IsahiriAI never takes it in";
