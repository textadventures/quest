// Saved games, kept by the host rather than a player UI: the boot-time "Continue" prompt reads
// them before any UI is loaded, and every UI saves the same way. The UI only supplies the
// transcript HTML to save and its own "Game saved." feedback (see playerUi in wasm-player.js).
const GameSaver = (() => {
    // Set by claim: see hasClaimed and claimRefused.
    let claimed = false;
    let refused = false;

    // Electron: file storage under userData rather than IndexedDB, since
    // this window's origin (a local loopback port) isn't guaranteed to stay
    // the same across restarts — see save-store.ts. window.electronGameSaves
    // is bridged by player-preload.ts for every player window.
    function useElectronGameSaves() {
        return navigator.userAgent.includes('Electron/') && !!window.electronGameSaves;
    }

    function openDatabase() {
        return new Promise((resolve, reject) => {
            // No IndexedDB at all (Firefox with it turned off): storage this browser won't give,
            // reported the way a blocked one is, so isStorageError knows it.
            if (!window.indexedDB) {
                reject(new DOMException('IndexedDB is not available.', 'SecurityError'));
                return;
            }
            const request = indexedDB.open('quest-viva-saves', 1);

            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains('saves')) {
                    db.createObjectStore('saves', {keyPath: ['gameId', 'slotIndex']});
                }
            };

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function ensurePersistentStorage() {
        if (navigator.storage && navigator.storage.persist) {
            const isPersisted = await navigator.storage.persisted();
            if (isPersisted) {
                console.log('Storage is already persistent.');
                return true;
            }

            const granted = await navigator.storage.persist();
            if (granted) {
                console.log('Storage permission granted: persistent!');
            } else {
                console.warn('Persistent storage request was denied.');
            }
            return granted;
        } else {
            console.warn('StorageManager API not supported.');
            return false;
        }
    }

    // location: where the player was (the game's location bar text), shown beside the save so a
    // player can tell their saves apart without naming them.
    async function saveGame(gameId, slotIndex, dataUint8Array, name, location) {
        const chromeStrings = window.WebPlayer?.chromeStrings ?? null;
        if (useElectronGameSaves()) {
            await window.electronGameSaves.save(gameId, slotIndex, dataUint8Array, name || null, chromeStrings, location || null);
            return;
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');

        const entry = {
            gameId,
            slotIndex,
            data: dataUint8Array,
            name: name || null,
            location: location || null,
            timestamp: new Date(),
            // Snapshot of the game's own chrome-string translations at the moment
            // it was saved - lets the boot-time "Continue your game?" prompt show
            // the right language next session, before anything is parsed into a
            // WorldModel (see WebPlayer.setChromeStrings / Bridge.GetChromeStringsJson).
            chromeStrings
        };

        store.put(entry);

        return tx.complete || tx.done || new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
            // A write the browser won't keep (storage full) aborts the transaction at commit, which
            // fires abort, not error: without this the save would never finish.
            tx.onabort = () => rej(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'));
        });
    }

    async function listSaves(gameId) {
        if (useElectronGameSaves()) {
            return await window.electronGameSaves.list(gameId);
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readonly');
        const store = tx.objectStore('saves');

        const request = store.getAll();

        return new Promise((resolve, reject) => {
            request.onsuccess = () => {
                const slots = request.result
                    .filter(entry => entry.gameId === gameId)
                    .map(entry => ({
                        slotIndex: entry.slotIndex,
                        name: entry.name || null,
                        timestamp: entry.timestamp || null,
                        location: entry.location || null,
                        chromeStrings: entry.chromeStrings || null,
                    }));

                resolve(slots);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async function loadGame(gameId, slotIndex) {
        if (useElectronGameSaves()) {
            return await window.electronGameSaves.load(gameId, slotIndex);
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readonly');
        const store = tx.objectStore('saves');
        const request = store.get([gameId, slotIndex]);

        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result?.data || null);
            request.onerror = () => reject(request.error);
        });
    }

    async function renameSaveSlot(gameId, slotIndex, name) {
        if (useElectronGameSaves()) {
            await window.electronGameSaves.rename(gameId, slotIndex, name || null);
            return;
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');
        const request = store.get([gameId, slotIndex]);
        request.onsuccess = () => {
            if (request.result) store.put({...request.result, name: name || null});
        };

        return new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
            // A write the browser won't keep (storage full) aborts the transaction at commit, which
            // fires abort, not error: without this the save would never finish.
            tx.onabort = () => rej(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'));
        });
    }

    async function deleteSaveSlot(gameId, slotIndex) {
        if (useElectronGameSaves()) {
            await window.electronGameSaves.delete(gameId, slotIndex);
            return;
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');
        store.delete([gameId, slotIndex]);

        return tx.complete || tx.done || new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
            // A write the browser won't keep (storage full) aborts the transaction at commit, which
            // fires abort, not error: without this the save would never finish.
            tx.onabort = () => rej(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'));
        });
    }

    // Moves a save to another game id and slot, keeping its name, time, location and chrome
    // strings: how saves kept under a game's file name move to its IFID (moveSavesToGameKey in
    // wasm-player.js, #3247).
    async function moveSaveSlot(fromGameId, fromSlotIndex, toGameId, toSlotIndex) {
        if (useElectronGameSaves()) {
            await window.electronGameSaves.move(fromGameId, fromSlotIndex, toGameId, toSlotIndex);
            return;
        }
        const db = await openDatabase();
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');
        const request = store.get([fromGameId, fromSlotIndex]);
        request.onsuccess = () => {
            if (!request.result) return;
            store.put({...request.result, gameId: toGameId, slotIndex: toSlotIndex});
            store.delete([fromGameId, fromSlotIndex]);
        };

        return new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
            tx.onabort = () => rej(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'));
        });
    }

    async function nextSlotIndex(gameId) {
        const existing = await listSaves(gameId);
        return existing.length ? Math.max(...existing.map(s => s.slotIndex)) + 1 : 0;
    }

    let persistenceRequested = false;

    // The transcript to put in a save: the output as it is, less the UIs' "Game saved." notices
    // (marked data-qv-save-notice by playerUi.gameSaved). A save shouldn't record its own
    // announcement, and a typed `save` prints it before the snapshot while the Save button
    // prints it after, so leaving them in would make the restored transcript depend on how the
    // game was saved (#3027). Earlier saves' notices go too, so every save leaves out all of them.
    function outputHtmlForSave() {
        const html = playerUi.getOutputHtml();
        if (!html.includes('data-qv-save-notice')) return html;
        const template = document.createElement('template');
        template.innerHTML = html;
        template.content.querySelectorAll('[data-qv-save-notice]').forEach(notice => notice.remove());
        return template.innerHTML;
    }

    // Saves the game as it is now into slotIndex, or a new slot. A save with no name is shown by
    // where the player was and when (see renderSavesList in wasm-player.js), so none is made up.
    // announced: the caller shows the notice itself (saveRequested). Returns null without saving when the game refuses saves right now
    // (game.cansave false). The saves dialog already hides its save controls then, so this only
    // catches the game changing its mind while the dialog is open (a timer). A save the game asked
    // for (announced) was checked by the engine when it asked.
    async function saveCurrentGame(slotIndex, name, announced = false) {
        if (!announced && WebPlayer.saveRefusal?.()) return null;
        const gameId = WebPlayer.gameId;
        const saveData = outputHtmlForSave();
        const result = await WebPlayer.uiSaveGame(saveData);
        // The save has everything up to here. Clear the unsaved-progress flag now, not once the
        // write is over, so anything done while it's being written (a command, a timer) sets it
        // again and leaving the page still warns about that; set it back if the write fails.
        playerUi.clearUnsavedProgress();
        try {
            slotIndex ??= await nextSlotIndex(gameId);
            await saveGame(gameId, slotIndex, result, name, playerUi.getLocation?.() || null);
        } catch (err) {
            playerUi.markUnsavedProgress();
            throw err;
        }
        if (!announced) playerUi.gameSaved();
        WebPlayer.onGameSaved?.();
        if (!persistenceRequested) {
            persistenceRequested = true;
            // Not awaited: Firefox asks the player first, and the save is made already, so its
            // notice mustn't wait for an answer, nor fail if the browser won't say.
            ensurePersistentStorage().catch(err => console.warn('Persistent storage request failed:', err));
        }
        return {slotIndex, name: name || null};
    }

    function savingNotAvailableText() {
        return WebPlayer.chromeStrings?.SavingNotAvailable
            ?? "Saving here isn't available, because this browser is blocking storage (for example in a private window). You can still save to a file and load from one.";
    }

    // Whether a save failed because the browser (or, in Electron, the disk) wouldn't store it,
    // rather than in the engine or anywhere else. IndexedDB reports storage it won't give with
    // these DOMException names: SecurityError (storage blocked, as in a Firefox private window),
    // InvalidStateError (a database that can't be used), QuotaExceededError (full),
    // AbortError (a transaction aborted when it commits, which is how a full store usually shows)
    // and UnknownError (a disk error under the database). Electron's save goes over IPC, which
    // keeps only the message of the main process's error, so its file-system code is looked for
    // there.
    const STORAGE_ERROR_NAMES = new Set(['SecurityError', 'InvalidStateError', 'QuotaExceededError', 'AbortError', 'UnknownError']);
    const FILE_SYSTEM_STORAGE_CODES = /\b(ENOSPC|EDQUOT|EACCES|EPERM|EROFS|EIO)\b/;
    function isStorageError(err) {
        if (!err) return false;
        if (STORAGE_ERROR_NAMES.has(err.name)) return true;
        return useElectronGameSaves() && FILE_SYSTEM_STORAGE_CODES.test(String(err.message ?? ''));
    }

    // What to tell the player when a save failed: that saving here isn't available only when
    // storage was the reason (#3246), since its advice (a different window, save to a file) does
    // nothing for a save the engine couldn't make; otherwise just that it wasn't saved.
    function saveFailedText(err) {
        if (isStorageError(err)) return savingNotAvailableText();
        return WebPlayer.chromeStrings?.SaveFailed ?? 'The game could not be saved.';
    }

    function escapeHtml(text) {
        const span = document.createElement('span');
        span.textContent = text;
        return span.innerHTML;
    }

    function timeOf(save) {
        return save.timestamp ? new Date(save.timestamp).getTime() : 0;
    }

    return {
        outputHtmlForSave,
        save: async (name) => saveCurrentGame(null, name),
        // request (RequestSave, "") from a game's script, which the bridge passes on in order with
        // the turn's output. Its notice goes there and then, after what the script printed
        // before asking and before what it prints after, instead of wherever the save happens to
        // finish; the save itself waits for the turn to be over, so it has all of it (#2985).
        // The notice's place is kept empty until the save is over: it says "Game saved." only if
        // the save was made, and otherwise that it wasn't (see saveFailedText), leaving the
        // unsaved-progress flag set so leaving the page still warns (#3246). Nothing awaits this
        // (the UIs call it with void), so a failure is reported here and never thrown.
        saveRequested: async () => {
            const fillNotice = playerUi.addSaveNotice();
            // An editor Preview or a docs example doesn't save (WebPlayer.setCanSave).
            if (!WebPlayer.canSave()) {
                fillNotice(`${escapeHtml(WebPlayer.chromeStrings?.SavingOff ?? "You can't save here.")}<br>`);
                return null;
            }
            await WebPlayer.whenTurnOver();
            try {
                const saved = await saveCurrentGame(null, undefined, true);
                fillNotice(`${WebPlayer.chromeStrings?.GameSaved ?? 'Game saved.'}<br>`);
                return saved;
            } catch (err) {
                console.warn('The game could not be saved:', err);
                fillNotice(`${escapeHtml(saveFailedText(err))}<br>`);
                return null;
            }
        },
        // Replaces a save with the game as it is now, keeping its name.
        overwrite: async (slotIndex) => {
            const existing = (await listSaves(WebPlayer.gameId)).find(s => s.slotIndex === slotIndex);
            return saveCurrentGame(slotIndex, existing?.name);
        },
        savingNotAvailableText,
        saveFailedText,
        rename: async (slotIndex, name, gameId = WebPlayer.gameId) => {
            return await renameSaveSlot(gameId, slotIndex, name);
        },
        // Newest first.
        listSaves: async (gameId = WebPlayer.gameId) => {
            return (await listSaves(gameId)).sort((a, b) => timeOf(b) - timeOf(a) || b.slotIndex - a.slotIndex);
        },
        load: async (slotIndex, gameId = WebPlayer.gameId) => {
            return await loadGame(gameId, slotIndex);
        },
        deleteSlot: async (slotIndex, gameId = WebPlayer.gameId) => {
            return await deleteSaveSlot(gameId, slotIndex);
        },
        nextSlotIndex,
        // Moves one save to toGameId's toSlotIndex (a free one: see nextSlotIndex).
        move: async (fromGameId, slotIndex, toGameId, toSlotIndex) => {
            await moveSaveSlot(fromGameId, slotIndex, toGameId, toSlotIndex);
        },
        // Electron: tells main which games' saves this page uses, before any game script can run
        // (startGame). Main refuses every other game's, and a second claim, so a game's own
        // JavaScript can't reach another game's saves through the bridge (#3268). The browser's
        // IndexedDB store has no such check: it is shared by every game on the origin.
        claim: async (gameIds) => {
            if (!useElectronGameSaves()) return;
            // A Preview or a docs example claims none: it never saves, so nothing is lost there.
            if (gameIds.length) claimed = true;
            try {
                await window.electronGameSaves.claim(gameIds);
            } catch (err) {
                refused = true;
                throw err;
            }
        },
        // Whether this page has claimed a game's saves (Electron only), after which main refuses
        // a claim for any other game, so another game started on this page couldn't save (#3353).
        hasClaimed: () => claimed,
        // Whether main refused this page's claim: the page claimed already, or a game sent its
        // window to this page for a game of another name (ElectronApp's save-scope.ts). Its game can't save,
        // so Save is turned off (WebPlayer.setCanSave) rather than failing every time.
        claimRefused: () => refused,
    }
})();