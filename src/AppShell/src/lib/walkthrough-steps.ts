// The editor Preview's Save as walkthrough (#3320): the player's Replay to here record (wasm-player.js's
// currentReplayRecord) as the lines of a walkthrough, which WalkthroughRunner plays the same way.

// What the player sends: each step it replays. The record comes from the Preview's frame, so
// anything else in it is ignored.
export interface ReplayRecord {
    seed: number;
    walkthrough: string | null;
    steps: { text: string; command: boolean; elapsedTime: number }[];
}

// A record from the player, as it came, or null if it isn't one.
export function readReplayRecord(record: unknown): ReplayRecord | null {
    if (!record || typeof record !== "object") return null;
    const r = record as Record<string, unknown>;
    if (!Number.isInteger(r.seed) || !Array.isArray(r.steps)) return null;
    const steps: ReplayRecord["steps"] = [];
    for (const step of r.steps as unknown[]) {
        if (!step || typeof step !== "object") return null;
        const s = step as Record<string, unknown>;
        if (typeof s.text !== "string") return null;
        steps.push({
            text: s.text,
            command: !!s.command,
            elapsedTime: typeof s.elapsedTime === "number" && Number.isInteger(s.elapsedTime) && s.elapsedTime > 0 ? s.elapsedTime : 0,
        });
    }
    return {
        seed: r.seed as number,
        walkthrough: typeof r.walkthrough === "string" && r.walkthrough ? r.walkthrough : null,
        steps,
    };
}

// The steps a walkthrough line can start with (WalkthroughRunner.FromWalkthrough). Anything else
// is a command.
const STEP_PREFIXES = ["menu:", "answer:", "assert:", "label:", "delay:", "event:", "runtime:", "tick:"];

export function isWalkthroughStep(line: string): boolean {
    return line === "wait:" || line === "pause:" || line === "cancel:" || STEP_PREFIXES.some(prefix => line.startsWith(prefix));
}

// The record's steps as walkthrough lines. A command's elapsed time (the game time the player's
// clock counted before it) becomes a tick: before it, which runs the same timers. Its metadata
// (an object link's names) can't be written in a walkthrough, so a command from a link is saved
// as its text. An empty command is left out: a walkthrough has no empty lines. A command that
// reads as a step (the player typed "label: x", say) can't be written in a walkthrough, which
// would run it as that step: it's returned as unsaveable, and the caller doesn't save.
export function walkthroughLines(record: ReplayRecord): { lines: string[]; unsaveable: string | null } {
    const lines: string[] = [];
    for (const step of record.steps) {
        if (!step.command) {
            lines.push(step.text);
            continue;
        }
        const text = step.text.trim();
        if (!text) continue;
        if (isWalkthroughStep(text)) return { lines: [], unsaveable: text };
        if (step.elapsedTime > 0) lines.push(`tick:${step.elapsedTime}`);
        lines.push(text);
    }
    return { lines, unsaveable: null };
}
