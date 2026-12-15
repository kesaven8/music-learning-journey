import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

const windows = process.platform === "win32";
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(homedir(), "AppData", "Local", "Android", "Sdk");
const directory = join(homedir(), ".cadence", "signing");
const key = join(directory, "release.p12");
const secret = join(directory, "password");
mkdirSync(directory, { recursive: true, mode: 0o700 });
if (existsSync(secret) !== existsSync(key)) {
  throw Error("Incomplete Cadence signing folder. Restore the matching key and password before building.");
}
if (!existsSync(secret) && !existsSync(key))
  writeFileSync(secret, randomBytes(36).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
const env = {
  ...process.env,
  ANDROID_HOME: sdk,
  CADENCE_KEY: key,
  CADENCE_PASSWORD: readFileSync(secret, "utf8").trim(),
};
const options = { env, stdio: "inherit" };
if (!existsSync(key)) {
  execFileSync(
    "keytool",
    [
      "-genkeypair",
      "-alias",
      "cadence",
      "-keystore",
      key,
      "-storetype",
      "PKCS12",
      "-storepass:env",
      "CADENCE_PASSWORD",
      "-keyalg",
      "RSA",
      "-keysize",
      "3072",
      "-validity",
      "10000",
      "-dname",
      "CN=Cadence Piano Studio",
    ],
    options,
  );
}
execFileSync(
  windows ? "cmd.exe" : "./gradlew",
  windows
    ? ["/d", "/c", "gradlew.bat assembleRelease --max-workers=3 --no-daemon"]
    : ["assembleRelease", "--max-workers=3", "--no-daemon"],
  { ...options, cwd: "android" },
);
const apk = "android/app/build/outputs/apk/release/app-release.apk";
execFileSync(
  "java",
  [
    "-jar",
    join(sdk, "build-tools", "36.0.0", "lib", "apksigner.jar"),
    "verify",
    "--verbose",
    apk,
  ],
  options,
);
copyFileSync(apk, "Cadence.apk");
