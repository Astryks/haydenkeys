// Page script for reference.html (moved out of an inline <script> so the
// Content-Security-Policy can forbid inline scripts).
import { renderKeyboard } from "./keyboard.js";
import { LESSON1_CHORDS, LESSON5_CHORD, LESSON2_DEGREES } from "./lessons-data.js";

const kb = renderKeyboard(document.getElementById("hk-reference-keyboard"), { startMidi: 48, endMidi: 79 });
for (let midi = 48; midi <= 79; midi++) {
  const el = kb.getKeyElement(midi);
  if (!el) continue;
  const label = document.createElement("div");
  label.className = "hk-ref-keylabel";
  // Black keys carry both names (sharp and flat) — lessons use both,
  // e.g. F# in the D chord and Bb in My Funny Valentine.
  const NOTE_NAMES = ["C", "C#<br>Db", "D", "D#<br>Eb", "E", "F", "F#<br>Gb", "G", "G#<br>Ab", "A", "A#<br>Bb", "B"];
  const pc = ((midi % 12) + 12) % 12;
  label.innerHTML = NOTE_NAMES[pc];
  el.appendChild(label);
}

// Glossary pulled straight from the same real, already-verified data
// the lessons themselves use — not invented fresh for this page.
const bm = LESSON2_DEGREES.find((d) => d.letter === "Bm");
const chords = [
  { letter: "G", ...LESSON1_CHORDS.G },
  { letter: "D", ...LESSON1_CHORDS.D },
  { letter: "Em", ...LESSON1_CHORDS.Em },
  { letter: "C", ...LESSON1_CHORDS.C },
  { letter: "Am", notes: LESSON5_CHORD.notes },
  { letter: "Bm", notes: bm ? bm.notes : [] },
];
const NOTE_NAMES2 = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
function noteName(midi) {
  return NOTE_NAMES2[((midi % 12) + 12) % 12];
}
const glossaryEl = document.getElementById("hk-reference-glossary");
glossaryEl.innerHTML = `<ul class="hk-ref-glossary-list">${chords.map((c) =>
  `<li><strong>${c.letter}</strong>: ${c.notes.map(noteName).join(", ")}</li>`
).join("")}</ul>`;
