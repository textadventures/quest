// Run twice in one page, the const stops the whole file ("already been declared"), and the timer
// and the listener of the first run go on alongside the second's.
const startedAt = Date.now();
window.testKeyPresses = 0;

function scriptStarted() {
    window.testScriptStarts = (window.testScriptStarts ?? 0) + 1;
}

setInterval(() => ASLEvent('Tick', String(startedAt)), 250);
document.addEventListener('keydown', () => { window.testKeyPresses++; });
