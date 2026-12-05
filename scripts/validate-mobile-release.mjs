import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const mobile = path.join(root, "mobile");
const app = JSON.parse(fs.readFileSync(path.join(mobile, "app.json"), "utf8")).expo;
const eas = JSON.parse(fs.readFileSync(path.join(mobile, "eas.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(mobile, "package.json"), "utf8"));
const appSource = fs.readFileSync(path.join(mobile, "App.tsx"), "utf8");

function check(condition, message) {
  assert.ok(condition, message);
  console.log(`PASS ${message}`);
}

check(/^\d+\.\d+\.\d+$/.test(app.version), "app version is a release semver");
check(/^\d+$/.test(String(app.ios?.buildNumber || "")), "iOS build number is explicit");
check(Number.isInteger(app.android?.versionCode) && app.android.versionCode > 0, "Android version code is explicit");
check(/^[a-z][a-z0-9+.-]*\.[a-z0-9.-]+$/i.test(app.ios?.bundleIdentifier || ""), "iOS bundle identifier is reverse-domain style");
check(/^[a-z][a-z0-9_]+(?:\.[a-z0-9_]+)+$/i.test(app.android?.package || ""), "Android package identifier is reverse-domain style");
check(Boolean(app.ios?.infoPlist?.NSCameraUsageDescription), "iOS camera purpose is declared");
check(Boolean(app.ios?.infoPlist?.NSPhotoLibraryUsageDescription), "iOS photo-library purpose is declared");
check(app.plugins?.some((plugin) => Array.isArray(plugin) && plugin[0] === "expo-image-picker" && plugin[1]?.photosPermission), "Expo ImagePicker photo purpose is configured");
check(app.android?.permissions?.includes("android.permission.CAMERA"), "Android camera permission is explicit");
check(eas.build?.development?.env?.EXPO_PUBLIC_BUILD_PROFILE === "development", "development EAS profile is explicit");
check(eas.build?.preview?.env?.EXPO_PUBLIC_BUILD_PROFILE === "preview", "preview EAS profile is explicit");
check(eas.build?.production?.distribution === "store", "production EAS profile targets stores");
check(eas.build?.production?.env?.EXPO_PUBLIC_BUILD_PROFILE === "production", "production EAS profile is explicit");
check(pkg.dependencies?.["react-native"] === "0.76.9", "React Native patch matches Expo SDK 52 doctor guidance");
check(typeof pkg.scripts?.typecheck === "string", "mobile typecheck script is available");
check(typeof pkg.scripts?.["release:config"] === "string", "mobile release config script is available");
check(typeof pkg.scripts?.["release:validate"] === "string", "mobile release validator script is available");
check(appSource.includes('BUILD_PROFILE === "development"'), "only development profile permits non-HTTPS URL configuration");
check(appSource.includes("/^https:\\/\\/[^\\s/]+(?:\\/[^\\s]*)?$/i"), "production URL validation requires HTTPS");
check(!/OPENAI_API_KEY|SECRET|PRIVATE_KEY|BEGIN .* KEY/i.test(JSON.stringify({ app, eas })), "app and EAS config contain no obvious secrets");

console.log("mobile release configuration checks passed");
