import { PUBLIC_APPSHELL_VERSION } from "$app/env/public";

// The release this build was made from, without its "v" (e.g. "6.1.0"), or
// null for a build that isn't a release: a dev build, or a manual
// deploy-play.yml run, whose version is "<short SHA>-<run ID>-<attempt>".
const version = PUBLIC_APPSHELL_VERSION.replace(/^v/, "");

// A stable release has no "-" suffix, the same rule as
// .github/scripts/release-channel.sh. A non-release build counts as a
// prerelease, since it's built from main.
export const isStableBuild = /^\d+\.\d+\.\d+$/.test(version);

export const stableVersion = isStableBuild ? version : null;

// The version to show people (Settings): the release, e.g. "6.2.0-beta.3", or
// for a non-release build what it was built from, with a bare commit SHA
// (build-and-test.yml's builds) cut to its usual short form. A local build
// reads the VERSION file (see vite.config.ts), so this is null only when there
// was no version to read at all.
export const displayVersion = /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version || null;
