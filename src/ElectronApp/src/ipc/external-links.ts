import { shell, type WebContents } from "electron";
import { isSafeExternalUrl } from "../external-url";
import { ExternalLinkRequests } from "../external-link-requests";

// Each player window's record of the player's clicks, for its game's links
// (external-link-requests.ts, #3379). Only player windows: they run games a player downloaded.
// The editor window's links (its own, and the Preview pane's game, which is the author's own and
// runs in a frame of another site, whose clicks main doesn't see as the window's input) go to the
// OS as before.
const requests = new WeakMap<WebContents, ExternalLinkRequests>();

// Starts tracking a player window's clicks, from when it opens.
export function trackExternalLinks(contents: WebContents): void {
    if (requests.has(contents)) return;
    const created = new ExternalLinkRequests();
    contents.on("input-event", (_event, input) =>
        created.noteInput(input.type, performance.now(), (input as { button?: string }).button));
    // Once a new page has loaded, not when a navigation starts: a link the player clicks starts
    // one, which main refuses (guardPlayerNavigation) only after it has started, and the click
    // has to count for that link.
    contents.on("did-navigate", () => created.reset());
    requests.set(contents, created);
}

// Whether a player window's page may ask "Leave without saving?" now (external-link-requests.ts).
export function mayPromptToLeave(contents: WebContents): boolean {
    return requests.get(contents)?.mayPrompt(performance.now()) ?? true;
}

// The player chose Leave in that prompt: the link that follows is theirs.
export function noteLeaveChosen(contents: WebContents): void {
    requests.get(contents)?.noteGesture(performance.now());
}

// Hands a link to the OS, if it's a web or mail link (external-url.ts), and, from a player
// window, if the player's click (or enough time) lets it through.
export function openGameLink(contents: WebContents, url: unknown): void {
    if (!isSafeExternalUrl(url)) return;
    const gate = requests.get(contents);
    if (gate && !gate.allow(performance.now())) return;
    void shell.openExternal(url);
}
