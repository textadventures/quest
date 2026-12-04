// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isSafeExternalUrl } from "../src/external-url.ts";

test("allows web and mail links", () => {
    for (const url of [
        "http://example.com/",
        "https://questviva.com/docs/",
        "HTTPS://EXAMPLE.COM/",
        "mailto:someone@example.com",
        "mailto:someone@example.com?subject=Hi&body=Hello%20there&CC=a@example.com&bcc=b@example.com",
    ]) {
        assert.equal(isSafeExternalUrl(url), true, url);
    }
});

test("rejects other schemes, relative URLs and non-strings", () => {
    for (const url of [
        "file:///System/Applications/Calculator.app",
        "file:///C:/Windows/System32/calc.exe",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "smb://attacker.example/share",
        "ms-settings:",
        "vscode://file/etc/passwd",
        "steam://run/123",
        "about:blank",
        "mailto:someone@example.com?attach=/etc/passwd",
        "mailto:someone@example.com?subject=Hi&Attachment=~/.ssh/id_rsa",
        "/relative/path",
        "",
        " file:///etc/passwd",
        undefined,
        null,
        42,
        { toString: () => "https://example.com/" },
    ]) {
        assert.equal(isSafeExternalUrl(url), false, String(url));
    }
});
