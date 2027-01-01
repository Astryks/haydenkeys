// Practice tab: "Upload any song", then "Or try these songs". Tapping a
// song opens the piano and starts playing straight away: the chords fall
// like Tetris blocks and the learner follows along on their own piano
// (no need to touch the screen). ← All songs / Next song → move between them.

import { SONGS, SONG_STRUCTURES, APPROX_STRUCTURES, getDifficulty } from "./songs-data.js";
import { songInspireHtml } from "./inspire.js";
import { initPracticeTab } from "./practice.js";
import { transcribeFile, renderTranscribedPlayback } from "./transcribe.js";
import { unlockedSongs } from "./rewards.js";
import { getSavedSongs, markSongStatus } from "./storage.js";
import { saveUpload } from "./my-uploads.js";
import { icon } from "./icons.js";
import { pandaSvg } from "./panda.js";
import { shareButton } from "./share.js";
import { videoHtml, wireVideos } from "./media.js";
import { SONG_VIDEOS } from "./media-data.js";
import { SONG_ART } from "./song-art-data.js";
import { WHOLE_SONG_NOTE } from "./song-map.js";
import { getSongDetail, sectionRows } from "./song-detail.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TIERS = ["Beginner", "Intermediate", "Advanced"];

// The library, Netflix-style: one row per genre, each scrolling sideways.
const GENRE_ROWS = [
  ["Popular right now", null],
  ["Karaoke anthems", null],
  ["Pop", (g) => true],
  ["Rock & alternative", (g) => /Rock|Britpop|Alternative|Indie/i.test(g)],
  ["Folk & country", (g) => /Folk|Country|Traditional|Hymn|Ukulele/i.test(g)],
  ["R&B, soul & disco", (g) => /R&B|Soul|Funk|Disco/i.test(g)],
  ["Hip-hop", (g) => /Hip-Hop/i.test(g)],
  ["Reggae & Latin", (g) => /Reggae|Dancehall|Latin/i.test(g)],
  ["Jazz", (g) => /Jazz/i.test(g)],
  ["Film & classical", (g) => /Classical|Film|Soundtrack|Contemporary Piano|Piano duet/i.test(g)],
  ["Christmas", (g) => /Christmas|Holiday/i.test(g)],
  ["International", (g) => /^World/.test(g)],
];
const KARAOKE = ["Sweet Caroline", "Bohemian Rhapsody", "Don't Stop Believin'", "I Want It That Way", "Dancing Queen", "Mr. Brightside", "I Will Survive", "Wonderwall", "Piano Man", "Man! I Feel Like a Woman!", "Total Eclipse of the Heart", "Take On Me", "Like a Prayer", "Valerie", "Before He Cheats", "Tennessee Whiskey", "Angels", "My Way", "Africa", "Lose Control"];
// Each song goes in the first matching row, checked from the most specific
// genre to the broadest ("Pop" catches the rest).
function genreRow(song) {
  const g = song.genre || "";
  const order = ["International", "Christmas", "Jazz", "Film & classical", "Hip-hop", "R&B, soul & disco", "Reggae & Latin", "Folk & country", "Rock & alternative", "Pop"];
  return order.find((name) => GENRE_ROWS.find(([n]) => n === name)[1](g));
}
function libraryRows() {
  const playable = SONGS.filter((s) => (s.chords || []).some((c) => /^[A-G]/.test(c)));
  const byRank = (a, b) => (a.popularityRank || 999) - (b.popularityRank || 999);
  const rows = GENRE_ROWS.map(([name]) => ({ name, songs: [] }));
  rows[0].songs = playable.filter((s) => !s.genre?.startsWith("World")).sort(byRank).slice(0, 12);
  playable.forEach((s) => rows.find((r) => r.name === genreRow(s)).songs.push(s));
  // A hand-picked row: the songs everyone sings at karaoke.
  rows[1].songs = KARAOKE.map((t) => playable.find((s) => s.title === t)).filter(Boolean);
  rows.slice(2).forEach((r) => r.songs.sort(byRank));
  return rows.filter((r) => r.songs.length);
}

// Songs worth practising: real chords, unlocked/saved ones first, then by level.
function songList() {
  const playable = SONGS.filter((s) => (s.chords || []).some((c) => /^[A-G]/.test(c)) && !s.genre?.startsWith("World"));
  const unlocked = new Set(unlockedSongs());
  const saved = new Set(Object.keys(getSavedSongs()));
  const rank = (s) => (unlocked.has(s.title) ? 0 : saved.has(s.title) ? 1 : 2) * 10 + TIERS.indexOf(getDifficulty(s));
  return playable.sort((a, b) => rank(a) - rank(b) || (a.popularityRank || 999) - (b.popularityRank || 999));
}


// Album artwork for the song card, from Apple's public iTunes Search API
// (no account; only the song title and artist are sent). Cached on the
// device. Falls back to the artist's initials if offline.
const ART_KEY = "hk_song_art";
function artCache() {
  try { return JSON.parse(localStorage.getItem(ART_KEY) || "{}"); } catch (e) { return {}; }
}
async function songArt(song) {
  const id = `${song.title}|${song.artist}`;
  if (SONG_ART[id]) return SONG_ART[id];
  const cached = artCache()[id];
  if (cached) return cached;
  const term = encodeURIComponent(`${song.title} ${song.artist}`);
  const res = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=5&country=us`);
  const data = await res.json();
  const hit = (data.results || []).find((r) => r.artistName?.toLowerCase().includes(song.artist.split(/[ ,&]/)[0].toLowerCase())) || data.results?.[0];
  if (!hit?.artworkUrl100) return null;
  const art = { img: hit.artworkUrl100.replace("100x100bb", "300x300bb"), url: hit.trackViewUrl || hit.collectionViewUrl || "" };
  try { localStorage.setItem(ART_KEY, JSON.stringify({ ...artCache(), [id]: art })); } catch (e) { /* ignore */ }
  return art;
}

// "Intro · Verse 1 · Chorus 1: D A Bm G" — the song's chords, section by
// section, with neighbouring sections that share chords grouped together.
function progressionRows(song) {
  // Bar-by-bar songs: every section's chords, in order.
  const detail = getSongDetail(song);
  if (detail) return sectionRows(detail);
  const structure = SONG_STRUCTURES[song.title];
  if (!structure) return [{ label: "Whole song", chords: song.chords }];
  const rows = [];
  structure.forEach((part) => {
    const last = rows[rows.length - 1];
    const name = part.section.replace(/\s+\d+$/, "");
    if (last && last.chords.join() === part.chords.join()) {
      if (!last.names.includes(name)) last.names.push(name);
    } else rows.push({ names: [name], chords: part.chords });
  });
  // A chord held for two bars is listed once.
  return rows.map((r) => ({ label: r.names.join(" · "), chords: r.chords.filter((c, i) => c !== r.chords[i - 1]) }));
}

const initials = (name) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function initPracticeHome(root) {
  let list = songList();
  let player = null;

  function showHome() {
    document.body.classList.remove("hk-song-open");
    // Fully stop the song player (its note/mic listeners too), not just pause it.
    player?.destroy?.();
    player = null;
    const rows = libraryRows();
    // "Next song" walks the library in the order it's shown.
    list = [...new Set(rows.flatMap((r) => r.songs))];
    const unlocked = new Set(unlockedSongs());
    const saved = getSavedSongs();
    root.innerHTML = `
      <div class="hk-ph">
        <section class="hk-ph-upload">
          <div class="hk-ph-upload-head"><div class="hk-ph-panda">${pandaSvg("sing")}</div>
            <div><h2>Upload any song</h2><p>We'll find the chords and show them falling onto the piano.</p></div></div>
          <label class="hk-upload-pick" for="hk-ph-file">${icon("cassette", 24)} Choose a song</label>
          <input type="file" id="hk-ph-file" class="hk-upload-input" accept="audio/*,video/*" />
          <p class="hk-upload-fine">(For learning only. Please support the artists you love. Your song stays on your device.)</p>
          <div id="hk-ph-status" class="hk-cal-status"></div>
          <div id="hk-ph-playback"></div>
        </section>
        <h2 class="hk-ph-title">Or try these songs</h2>
        ${rows.map((row, r) => `
          <section class="hk-lib-row">
            <h3>${esc(row.name)}</h3>
            <div class="hk-lib-scroll">
              ${row.songs.map((song) => {
                const i = list.indexOf(song);
                const art = SONG_ART[`${song.title}|${song.artist}`];
                return `<button class="hk-lib-card" data-i="${i}" aria-label="${esc(song.title)} by ${esc(song.artist)}">
                  <span class="hk-lib-art">${art ? `<img src="${art.img}" alt="" loading="lazy" />` : `<span class="hk-lib-initials">${esc(song.title.slice(0, 1))}</span>`}
                    ${unlocked.has(song.title) ? '<span class="hk-lib-tag">Unlocked</span>' : saved[song.title]?.status === "completed" ? `<span class="hk-lib-tag">${icon("check", 14)} Learned</span>` : ""}
                    <span class="hk-lib-play">${icon("play", 34)}</span></span>
                  <span class="hk-lib-title">${esc(song.title)}</span>
                  <span class="hk-lib-artist">${esc(song.artist)}</span>
                </button>`;
              }).join("")}
            </div>
          </section>`).join("")}
      </div>`;
    // Tap a song: the falling-notes player opens and starts right away.
    root.querySelectorAll(".hk-lib-card").forEach((b) => b.addEventListener("click", () => openSong(Number(b.dataset.i), { autoplay: true })));
    const status = root.querySelector("#hk-ph-status");
    root.querySelector("#hk-ph-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const notes = await transcribeFile(file, (t) => { status.textContent = t; });
        status.textContent = "Done!";
        renderTranscribedPlayback(root.querySelector("#hk-ph-playback"), notes, { file });
        const saved = await saveUpload(file, notes);
        status.textContent = saved
          ? "Done! Saved to My songs."
          : "Done! You can play it now, but it couldn't be saved to My songs. If your device is full, removing an older song there may help.";
      } catch (err) {
        status.textContent = err.message;
      }
    });
  }

  function openSong(i, { autoplay = false } = {}) {
    const song = list[i];
    if (!song) return showHome();
    const detail = getSongDetail(song);
    const hasWhole = Boolean(detail || SONG_STRUCTURES[song.title]);
    const hasTune = Boolean(detail?.melody?.length);
    const tempoLine = detail ? ` · ${detail.tsLabel} · ${detail.bpm} bpm` : "";
    document.body.classList.add("hk-song-open");
    root.innerHTML = `
      <div class="hk-player-bar">
        <button class="hk-btn hk-player-back">← All songs</button>
        <button class="hk-btn hk-btn-primary hk-player-next">Next song →</button>
      </div>
      <div class="hk-song-card">
        <a class="hk-song-art" id="hk-song-art" aria-label="${esc(song.title)} cover art"><span>${esc(initials(song.artist))}</span></a>
        <div class="hk-song-info">
          <h2>${esc(song.title)}</h2>
          <p>${esc(song.artist)}</p>
          <span class="hk-song-key">${icon("piano", 18)} Key of ${esc((detail?.key || song.key).replace(/\s*\(.*\)/, ""))}${esc(tempoLine)}</span>
        </div>
      </div>
      <div class="hk-song-prog">
        <div class="hk-song-prog-title">The chords in this song</div>
        ${progressionRows(song).map((r) => `<div class="hk-song-prog-row"><span>${esc(r.label)}</span><b>${r.chords.map((c) => `<i>${esc(c)}</i>`).join("")}</b></div>`).join("")}
      </div>
      <div class="hk-part-pick ${hasTune ? "hk-part-pick-3" : ""}" role="group" aria-label="What to play">
        <button class="hk-part" data-part="main">${icon("play", 18)} Main chords<small>${esc([...new Set(song.chords.filter((c) => /^[A-G]/.test(c)))].slice(0, 4).join(" · "))}</small></button>
        <button class="hk-part" data-part="whole" ${hasWhole ? "" : "disabled"}>${icon("song", 18)} Whole song<small>${detail
          ? (detail.verified ? `${icon("check", 14)} bar by bar, checked against the recording` : "bar by bar (our best guide)")
          : hasWhole ? (APPROX_STRUCTURES.has(song.title) ? "start to finish (our best guide)" : "every section, start to finish") : "coming soon"}</small></button>
        ${hasTune ? `<button class="hk-part" data-part="tune">${icon("piano", 18)} The tune<small>every note, right hand</small></button>` : ""}
      </div>
      ${hasWhole ? `<p class="hk-whole-note hk-part-note">${WHOLE_SONG_NOTE}</p>` : ""}
      <div class="hk-rotate-hint">${icon("piano", 20)}<span><b>Tip:</b> turn your phone <b>sideways</b> (rotation lock off) for bigger keys.</span></div>
      <div class="hk-player-tip">${icon("piano", 20)} Press Play, watch the chords fall and play along on your own piano.</div>
      <div class="hk-practice-simple" id="hk-player"></div>
      ${SONG_VIDEOS[song.title] ? `<div class="hk-player-video">${videoHtml(SONG_VIDEOS[song.title])}</div>` : ""}
      ${songInspireHtml(song, { advanced: getDifficulty(song) === "Advanced" })}
      <div class="hk-player-share">${shareButton(song.title, "I learned it! Share")}</div>`;
    wireVideos(root);
    songArt(song).then((art) => {
      const el = root.querySelector("#hk-song-art");
      if (!art || !el) return;
      el.innerHTML = `<img src="${art.img}" alt="" />`;
      if (art.url) { el.href = art.url; el.target = "_blank"; el.rel = "noopener"; }
    }).catch(() => {});
    root.querySelector(".hk-player-back").addEventListener("click", showHome);
    root.querySelector(".hk-player-next").addEventListener("click", () => openSong((i + 1) % list.length));
    // Whole song when we have its section map, otherwise the main chords.
    const startPart = hasWhole ? "whole" : "main";
    const mountPlayer = (part) => {
      player?.suspend?.();
      root.querySelectorAll(".hk-part").forEach((b) => b.classList.toggle("hk-part-on", b.dataset.part === part));
      player = initPracticeTab(root.querySelector("#hk-player"), { initialSong: song, part });
    };
    mountPlayer(startPart);
    root.querySelectorAll(".hk-part:not([disabled])").forEach((b) => b.addEventListener("click", () => {
      mountPlayer(b.dataset.part);
      setTimeout(() => root.querySelector("#hk-playpause")?.click(), 300);
    }));
    if (!getSavedSongs()[song.title]) markSongStatus(song.title, "started");
    window.scrollTo(0, 0);
    if (autoplay) setTimeout(() => root.querySelector("#hk-playpause")?.click(), 300);
  }

  function openByTitle(title) {
    list = songList();
    // World songs aren't in the "Next song" list, but can still be opened by name.
    const song = SONGS.find((s) => s.title === title);
    if (song && !list.includes(song)) list.push(song);
    const i = list.findIndex((s) => s.title === title);
    if (i >= 0) openSong(i);
  }

  showHome();
  return { showHome, openByTitle, suspend: () => player?.suspend?.(), resume: () => player?.resume?.() };
}

export { initPracticeHome };
