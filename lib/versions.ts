/**
 * Which app version a build number (Android versionCode) belongs to. The panel used to print "Build 121", which says
 * nothing about the release it is (owner, 2026-12-06, said twice). Typed by hand from the backend's release catalog
 * (`ReleaseCatalog.ANDROID`); add a line each time a release goes live. (The Release Impact page does not use this
 * list: it gets every release, with its version name, from the backend, which finds new builds in the data.) A code not listed keeps its number and says so,
 * never a guessed version.
 */
const ANDROID_VERSIONS: Record<number, string> = {
  114: "1.5.0",
  115: "1.5.1",
  116: "1.5.2",
  117: "1.5.3",
  118: "1.5.4",
  119: "1.5.5",
  120: "1.5.6",
  121: "1.5.7",
  122: "1.5.8",
  123: "1.5.9",
  124: "1.6.0",
  125: "1.6.1",
  126: "1.6.2",
  127: "1.6.3",
};

/** "1.5.7"; null when the build is not in the list above. */
export const versionNameOf = (versionCode: number): string | null => ANDROID_VERSIONS[versionCode] ?? null;

/** "1.5.7 (121)": the version first, the build number kept in brackets because Play and the logs speak in it. */
export const versionLabel = (versionCode: number): string => {
  const name = versionNameOf(versionCode);
  return name ? `${name} (${versionCode})` : `version maloom nahi (build ${versionCode})`;
};
