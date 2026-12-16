// Tests for ../src/lib/filesystem/backup-info.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupZipName, draftNeedsBackup, persistenceSurvivesRestart } from '../src/lib/filesystem/backup-info.ts';

test('a draft never backed up needs a backup', () => {
    assert.equal(draftNeedsBackup({ lastModified: 1000 }), true);
});

test('a draft changed since its backup needs another', () => {
    assert.equal(draftNeedsBackup({ lastModified: 2000, lastBackupAt: 1000 }), true);
});

test('a draft backed up after its last change does not', () => {
    assert.equal(draftNeedsBackup({ lastModified: 1000, lastBackupAt: 1000 }), false);
    assert.equal(draftNeedsBackup({ lastModified: 1000, lastBackupAt: 2000 }), false);
});

test('a backup is named after the game, with the local date and time', () => {
    const date = new Date(2026, 11, 5, 9, 7);
    assert.equal(backupZipName('My Game.aslx', date), 'My Game 2026-12-05 09-07.zip');
    assert.equal(backupZipName('Shouty.ASLX', date), 'Shouty 2026-12-05 09-07.zip');
});

test('only Firefox can throw away storage it agreed to keep', () => {
    const firefox = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:147.0) Gecko/20100101 Firefox/147.0';
    const firefoxAndroid = 'Mozilla/5.0 (Android 15; Mobile; rv:147.0) Gecko/147.0 Firefox/147.0';
    const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36';
    const safari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
    assert.equal(persistenceSurvivesRestart(firefox), false);
    assert.equal(persistenceSurvivesRestart(firefoxAndroid), false);
    assert.equal(persistenceSurvivesRestart(chrome), true);
    assert.equal(persistenceSurvivesRestart(safari), true);
});
