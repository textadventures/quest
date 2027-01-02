// Types for build-freshness.mjs, for AppShell's vite.config.ts.

export interface Bundle {
    label: string;
    output: string;
    sources: string[];
    rebuild: string;
    stamp?: string;
}

export interface BundleCheck extends Bundle {
    name: string;
    missing: boolean;
    stale: boolean;
    builtAt?: number;
    newestSource?: { path: string; mtime: number } | null;
}

export const repoRoot: string;
export function bundles(config?: string): Record<'appshell' | 'wasmplayer' | 'wasmeditor' | 'electron', Bundle>;
export function newestFile(dir: string): { path: string; mtime: number } | null;
export function checkBundle(name: string, options?: { config?: string }): BundleCheck;
export function describeProblems(results: BundleCheck[]): string | null;
export function allowStale(): boolean;
