var $_GET = {};
// Unused by the player itself. Kept because Quest 5 games' own JavaScript may
// test it (Quest 5's WebPlayer set it to true), and removing it would throw.
var webPlayer = false;
var tmrTick = null;
var tickCount = 0;
var sendNextGameTickerAfter = 0;
var canSendCommand = true;
var outputBufferId;
var gameSessionLogData;

document.location.search.replace(/\??(?:([^=]+)=([^&]*)&?)/g, function () {
    function decode(s) {
        return decodeURIComponent(s.split("+").join(" "));
    }

    $_GET[decode(arguments[1])] = decode(arguments[2]);
});

function setOutputBufferId(id) {
    outputBufferId = id;
    setUpSessionLog();
}

function setUpSessionLog() {
    if (outputBufferId && gameSessionLogData) {
        $.post("/GameSession/Init/?userId=" + gameSessionLogData.UserId + "&sessionId=" + gameSessionLogData.SessionId + "&bufferId=" + outputBufferId);
    }
}

var _waitingForSoundToFinish = false;

// Whether a menu or question is waiting for the player, from when its dialog opens until the
// turn its answer resumes has finished. The answer reaches the engine 100ms after the dialog
// closes, so its closing can paint first. A command sent in that gap would reach the engine
// first, and if it asked something of its own, the delayed answer would be taken as the reply
// to that instead. canSendCommand can't do this job: the engine finishes the command that opened
// the dialog while the dialog is still waiting, and that sets canSendCommand back to true.
var _dialogPending = false;
// Counts the dialogs opened, so an answer whose turn opens the next dialog (two Asks in a row)
// doesn't clear the flag for that one when it finishes.
var _dialogCount = 0;

function dialogOpened() {
    _dialogCount++;
    _dialogPending = true;
}

function sendDialogAnswer(send) {
    var answering = _dialogCount;
    window.setTimeout(async function () {
        try {
            await send();
        } finally {
            if (_dialogCount === answering) _dialogPending = false;
        }
    }, 100);
}

// A walkthrough has taken over the menu or question a dialog is showing (WasmPlayerBridge's
// HandPromptToRunner) and answers it itself: close the dialog without sending an answer of its
// own. The menu dialog's close handler sends a cancel unless an option was picked, so this marks
// one as picked first.
function dismissDialogs() {
    _dialogCount++;
    _dialogPending = false;
    _menuSelection = "dismissed";
    ["#dialog", "#msgbox"].forEach(function (id) {
        var $dialog = $(id);
        if ($dialog.dialog("instance") && $dialog.dialog("isOpen")) $dialog.dialog("close");
    });
}

function msgboxSubmit(response) {
    markUnsavedProgress();
    $("#msgbox").dialog("close");
    sendDialogAnswer(function () { return WebPlayer.uiSetQuestionResponse(response); });
}

var _menuSelection = "";

function showMenu(title, options, allowCancel) {
    $("#dialogOptions").empty();
    var firstOption = true;
    var optionCount = 0;
    $.each(options, function (key, value) {
        // Explicitly mark the first <option> selected - a <select> visually
        // shows its first option as selected by default, but jQuery's .val()
        // returns null (not that option's value) unless one is actually
        // marked with the selected attribute, which broke dialogSelect() for
        // anyone who clicked "Select" without first clicking an option.
        $("#dialogOptions").append(
            $("<option/>").attr("value", key).text(value).prop("selected", firstOption)
        );
        firstOption = false;
        optionCount++;
    });

    // Show every option at once where we can - the markup's fallback size of 3
    // meant a menu of more than three options was scrolled by default, with no
    // hint that there was anything below the fold.
    $("#dialogOptions").attr("size", Math.min(Math.max(optionCount, 3), 10));

    $("#dialogCaption").html(title);

    var dialogOptions = {
        modal: true,
        autoOpen: false,
        // Size to the widest option rather than jQuery UI's default 300px,
        // which clipped longer options. playercore.css caps how far this can
        // grow so it can't overflow the window.
        width: "auto",
        buttons: [{
            text: "Select",
            click: function () {
                dialogSelect();
            }
        }]
    };

    if (allowCancel) {
        dialogOptions.buttons = dialogOptions.buttons.concat([{
            text: "Cancel",
            click: function () {
                dialogCancel();
            }
        }]);
        dialogOptions.close = function (event, ui) {
            dialogClose();
        };
    } else {
        dialogOptions.closeOnEscape = false;
        dialogOptions.open = function (event, ui) {
            $(".ui-dialog-titlebar-close").hide();
        };    // suppresses "close" button
    }

    _menuSelection = "";
    dialogOpened();
    $("#dialog").dialog(dialogOptions);

    $("#dialog").dialog("open");
}

function dialogSelect() {
    _menuSelection = $("#dialogOptions").val();
    if (_menuSelection.length > 0) {
        markUnsavedProgress();
        $("#dialog").dialog("close");
        var selection = _menuSelection;
        sendDialogAnswer(function () { return WebPlayer.uiChoice(selection); });
    }
}

function dialogCancel() {
    $("#dialog").dialog("close");
}

function dialogClose() {
    if (_menuSelection.length == 0) {
        dialogSendCancel();
    }
}

function dialogSendCancel() {
    sendDialogAnswer(function () { return WebPlayer.uiChoiceCancel(); });
}

function sendCommand(text, metadata) {
    if (_pauseMode || _waitingForSoundToFinish || _waitMode || _dialogPending || !canSendCommand) return;
    canSendCommand = false;
    markScrollPosition();
    markUnsavedProgress();

    window.setTimeout(function () {
        WebPlayer.sendCommand(text, getTickCountAndStopTimer(), metadata);
    }, 0);
}

function ASLEvent(event, parameter) {
    markUnsavedProgress();
    window.setTimeout(async function () {
        await WebPlayer.uiSendEvent(event, "" + parameter);
    }, 1);
    return true;
}

function disableMainScrollbar() {
    $("#divOutput").css("overflow", "hidden");
}

var _timerRunning = false;

function startTimer() {
    if (_timerRunning) return;
    _timerRunning = true;
    tickCount = 0;
    tmrTick = setInterval(async function () {
        await timerTick();
    }, 1000);
}

function stopTimer() {
    if (!_timerRunning) return;
    _timerRunning = false;
    clearInterval(tmrTick);
}

async function timerTick() {
    tickCount++;
    if (sendNextGameTickerAfter > 0 && tickCount >= sendNextGameTickerAfter) {
        await WebPlayer.uiTick(getTickCountAndStopTimer());
    }
}

function getTickCountAndStopTimer() {
    stopTimer();
    return tickCount;
}

function requestNextTimerTick(seconds) {
    sendNextGameTickerAfter = seconds;
    startTimer();
}

function goUrl(href) {
    window.open(href);
}

// request (RequestSave) from the game, as adapter.js's requestSave. A global, so a game's own
// JS can replace it.
function saveGame() {
    void GameSaver.saveRequested();
}

// The "write log to file" feature itself was removed from Core.aslx (#1924) - a game authored
// since then has no way to call this. But an already-published game's own inlined Log function
// may still call JS.WriteToLog(text) when its game.writelogtofile flag is set, and that has to
// keep working regardless of what Core.aslx currently offers. See Core Library Semantics in
// CLAUDE.md.
function WriteToLog(data) {
    // Do nothing.
}

function WriteToTranscript(data) {
    if (noTranscript) {
        // Do nothing.
        return;
    }
    var tName = transcriptName || "Transcript";
    if (data.indexOf("___SCRIPTDATA___") > -1) {
        tName = data.split("___SCRIPTDATA___")[0].trim() || tName;
        data = data.split("___SCRIPTDATA___")[1];
    }
    // The host keeps the transcripts, for both UIs (wasm-player.js).
    if (!WebPlayer.appendToTranscript(tName, data)) {
        console.error("There is no localStorage. Disabling transcript functionality.");
        noTranscript = true;
        savingTranscript = false;
    }
}

// Make sure localStorage is available, hopefully without throwing any errors!

/* https://stackoverflow.com/a/16427747 */
function isLocalStorageAvailable() {
    var test = 'test';
    try {
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return true;
    } catch (e) {
        return false;
    }
}