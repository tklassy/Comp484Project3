// the page elements used by the typing test
const field = document.querySelector("#test-area");
const passage = document.querySelector("#origin-text p");
const wrapper = document.querySelector(".test-wrapper");
const resetButton = document.querySelector("#reset");
const timer = document.querySelector(".timer");
const statusText = document.querySelector("#test-status");
const wpmDisplay = document.querySelector("#wpm");
const errorDisplay = document.querySelector("#errors");
const scoreList = document.querySelector("#score-list");
const emptyScores = document.querySelector("#empty-scores");
const storageNotice = document.querySelector("#storage-notice");

const passages = [
    "A small robot rolled across the tile floor, paused beside the open door, and waited for its next task.",
    "The last train left the station just as the rain began, its windows glowing softly in the early light.",
    "We tied the kayak to the dock, packed the fishing gear, and watched the fog slowly lift from the lake.",
    "The drummer counted four beats, the lights went down, and the first guitar chord rang through the bar.",
    "One truck carried tools to the depot while a second crew cleared the narrow road that led to the camp.",
    "The Honda barely fit in the garage. Once the door was shut, I had to climb out on the passenger side.",
    "At the car meet, two people walked right past the bright red sports car to get a closer look at a faded blue station wagon.",
    "We took the top down on the Miata. Three blocks later, the first drop of rain landed right on the radio.",
    "I parked the motorcycle at the diner and took off my gloves. The key to the luggage box was still in my jacket at home.",
    "The little red Honda came back from the trail with a muddy front fender and one perfectly clean spot where the sticker used to be.",
    "Three helmets sat on the workbench. Mine was easy to spot because it still had a faded parking pass stuck to the back."
];

// the session holds values for one attempt. scores belong to the browser.
const session = { startTime: null, timerId: null, errors: 0, unselectedLength: 0 };
const scoreKey = "comp484-project3-wpm-scores";
let scores = loadScores();

function topThree(values) {
    // sort highest to lowest, then keep the first three runs
    return values.sort((a, b) => b - a).slice(0, 3);
}

function loadScores() {
    try {
        const saved = JSON.parse(localStorage.getItem(scoreKey) ?? "[]");
        if (!Array.isArray(saved)) return [];
        return topThree(saved.filter(score => Number.isFinite(score) && score >= 0));
    } catch {
        // the test can still run if storage is blocked or unreadable
        return [];
    }
}

function showScores() {
    scoreList.replaceChildren();
    emptyScores.hidden = scores.length > 0;
    for (const score of scores) {
        const row = document.createElement("li");
        row.textContent = `${score} WPM`;
        scoreList.appendChild(row);
    }
}

function saveScore(wpm) {
    scores = topThree([...scores, wpm]);
    try {
        localStorage.setItem(scoreKey, JSON.stringify(scores));
        storageNotice.hidden = true;
    } catch {
        // scores are still available on screen for the rest of this visit
        storageNotice.hidden = false;
    }
    showScores();
}

function updateMetrics(elapsed = 0) {
    // ten milliseconds make one hundredth. each minute has 6000 hundredths.
    const ticks = Math.floor(elapsed / 10);
    const parts = [Math.floor(ticks / 6000), Math.floor(ticks / 100) % 60, ticks % 100];
    timer.textContent = parts.map(part => String(part).padStart(2, "0")).join(":");

    // five characters make one standard word. divide by the number of minutes.
    const minutes = elapsed / 60000;
    const wpm = minutes > 0 ? Math.round((field.value.length / 5) / minutes) : 0;
    wpmDisplay.textContent = wpm;
    return wpm;
}

function feedback(state, message) {
    wrapper.dataset.state = state;
    // avoid announcing the same message on every matching keystroke
    if (statusText.textContent !== message) statusText.textContent = message;
}

function countErrors(event, target) {
    // backspace and undo can fix a mistake without counting another one
    if (!event.inputType.startsWith("insert")) return;

    // use the change in length when the browser leaves out the inserted text
    const added = event.data?.length ?? (field.value.length - session.unselectedLength);
    const end = field.selectionEnd;
    for (let i = Math.max(0, end - added); i < end; i++) {
        if (field.value[i] !== target[i]) session.errors++;
    }
    errorDisplay.textContent = session.errors;
}

function checkInput(event) {
    const text = field.value;
    const target = passage.textContent;
    if (field.readOnly) return;

    if (session.startTime === null) {
        if (!text.length) return;
        session.startTime = performance.now();
        // measure from the first character so a late redraw does not slow the clock
        session.timerId = window.setInterval(() => updateMetrics(performance.now() - session.startTime), 10);
    }

    const elapsed = performance.now() - session.startTime;
    countErrors(event, target);
    session.unselectedLength = text.length;
    const wpm = updateMetrics(elapsed);

    if (text === target) {
        window.clearInterval(session.timerId);
        field.readOnly = true;
        if (elapsed > 0) {
            saveScore(wpm);
            feedback("complete", `Passage complete! Your score was ${wpm} WPM.`);
        } else {
            feedback("complete", "Passage complete. No typing time was recorded.");
        }
    } else if (!text.length) {
        feedback("ready", "The clock is running. Start typing the passage again.");
    } else if (target.startsWith(text)) {
        feedback("matching", "Matching so far.");
    } else {
        feedback("mistake", "There is a typo. Check your text against the passage.");
    }
}

function resetTest() {
    window.clearInterval(session.timerId);
    session.startTime = null;
    session.errors = 0;
    session.unselectedLength = 0;
    field.readOnly = false;
    field.value = "";
    errorDisplay.textContent = "0";
    updateMetrics();
    feedback("ready", "Ready to type.");

    // leave out the current passage so start over always picks a different one
    const choices = passages.filter(text => text !== passage.textContent);
    passage.textContent = choices[Math.floor(Math.random() * choices.length)];
}

function blockTransfer(event) {
    event.preventDefault();
    if (!field.readOnly) statusText.textContent = "Please type the passage by hand.";
}

// block copying the test, including when a selection covers the entire page
function blockCopy(event) {
    const selection = window.getSelection();
    const includesPassage = selection && !selection.isCollapsed && selection.containsNode(passage, true);
    if (event.target === field || includesPassage) event.preventDefault();
}

document.addEventListener("copy", blockCopy);
document.addEventListener("cut", blockCopy);
field.addEventListener("paste", blockTransfer);
field.addEventListener("drop", blockTransfer);
field.addEventListener("beforeinput", event => {
    if (event.inputType.startsWith("insertFromPaste") || event.inputType === "insertFromDrop") {
        blockTransfer(event);
        return;
    }
    // selected letters can be replaced, so count how many letters will stay
    const selectedLength = field.selectionEnd - field.selectionStart;
    session.unselectedLength = field.value.length - selectedLength;
});

field.addEventListener("input", checkInput);
resetButton.addEventListener("click", () => {
    resetTest();
    field.focus();
});

// prepare the first passage and load the scoreboard onto the page
resetTest();
showScores();