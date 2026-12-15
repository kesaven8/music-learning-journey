import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(homedir(), "AppData", "Local", "Android", "Sdk");
const windows = process.platform === "win32";
const adb = join(sdk, "platform-tools", windows ? "adb.exe" : "adb");
if (!existsSync(adb))
  throw Error(
    "Install Android SDK platform tools and connect a device or start a tablet emulator.",
  );
execFileSync(adb, ["get-state"], { stdio: "inherit" });
execFileSync(
  windows ? "cmd.exe" : "./gradlew",
  windows
    ? ["/d", "/c", "gradlew.bat testDebugUnitTest connectedDebugAndroidTest"]
    : ["testDebugUnitTest", "connectedDebugAndroidTest"],
  {
    cwd: "android",
    stdio: "inherit",
    env: { ...process.env, ANDROID_HOME: sdk },
  },
);
