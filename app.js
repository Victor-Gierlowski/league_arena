const STORAGE_KEY = "league-arena-done-champions";
const SETTINGS_KEY = "league-arena-settings";

const todoList = document.getElementById("todo-list");
const doneList = document.getElementById("done-list");
const todoCount = document.getElementById("todo-count");
const doneCount = document.getElementById("done-count");
const searchInput = document.getElementById("champion-search");

const settingsToggle = document.getElementById("settings-toggle");
const settingsPanel = document.getElementById("settings-panel");
const zoomSlider = document.getElementById("zoom-slider");
const zoomValue = document.getElementById("zoom-value");
const themeToggle = document.getElementById("theme-toggle");
const titleToggle = document.getElementById("title-toggle");
const importExportArea = document.getElementById("import-export-area");
const exportListBtn = document.getElementById("export-list-btn");
const importListBtn = document.getElementById("import-list-btn");

function loadDoneIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveDoneIds(doneIds) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...doneIds]));
}

function loadSettings() {
  try {
    return {
      zoom: 1,
      showTitle: true,
      theme: "dark",
      ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"))
    };
  } catch {
    return {
      zoom: 1,
      showTitle: true,
      theme: "dark"
    };
  }
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function normalizeChampions(payload) {
  if (!payload) return [];

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload.champions)) {
    return payload.champions;
  }

  if (payload.data && typeof payload.data === "object") {
    const version = payload.version || "";
    return Object.values(payload.data)
      .map((champion) => {
        const image = champion.image || {};
        const imageName = image.full || "";
        const icon = version && imageName
          ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${imageName}`
          : champion.icon || "";

        return {
          id: champion.id || champion.name || "",
          key: champion.key || "",
          name: champion.name || champion.id || "",
          title: champion.title || "",
          icon,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  return [];
}

function getLayout(zoomValue, showTitle) {
  const zoom = Math.min(1.5, Math.max(0.6, Number(zoomValue) || 1));

  if (zoom >= 1.3) {
    return {
      columns: 1,
      showTitle: showTitle !== false
    };
  }

  const baseCardWidth = 180;
  const cardWidth = baseCardWidth * zoom;
  const columns = Math.max(1, Math.min(4, Math.floor(900 / cardWidth)));

  return {
    columns,
    showTitle: showTitle !== false
  };
}
function applySettingsUI(settingsValue) {
  const layout = getLayout(settingsValue.zoom || 1, settingsValue.showTitle);

  document.documentElement.dataset.theme = settingsValue.theme || "dark";
  document.documentElement.style.setProperty("--card-scale", String(settingsValue.zoom || 1));
  document.documentElement.style.setProperty("--card-gap", `${8 + (settingsValue.zoom - 1) * 4}px`);
  document.documentElement.style.setProperty("--panel-padding", `${16 + (settingsValue.zoom - 1) * 4}px`);
  document.documentElement.style.setProperty("--list-columns", String(layout.columns));

  const baseWidth = settingsValue.showTitle === false ? 110 : 210;
  document.documentElement.style.setProperty("--card-base-width", `${baseWidth}px`);

  zoomSlider.value = settingsValue.zoom || 1;
  zoomValue.textContent = `${Math.round((settingsValue.zoom || 1) * 100)}%`;

  if (titleToggle) {
    titleToggle.textContent = settingsValue.showTitle === false ? "Titre: OFF" : "Titre: ON";
    titleToggle.classList.toggle("active", settingsValue.showTitle !== false);
  }

  themeToggle.textContent = settingsValue.theme === "light" ? "Mode nuit" : "Jour / Nuit";
}

let doneIds = loadDoneIds();
let champions = [];
let settings = loadSettings();

function createCard(champion, isDone) {
  const layout = getLayout(settings.zoom || 1, settings.showTitle);
  const button = document.createElement("button");
  button.className = `champion-card ${isDone ? "done" : ""} ${layout.showTitle ? "" : "compact"}`;
  button.type = "button";

  if (layout.showTitle) {
    button.innerHTML = `
      <img src="${champion.icon}" alt="${champion.name}" loading="lazy" />
      <span class="meta">
        <strong>${champion.name}</strong>
        <span>${champion.title || "Champion"}</span>
      </span>
    `;
  } else {
    button.innerHTML = `
      <img src="${champion.icon}" alt="${champion.name}" loading="lazy" />
      <span class="meta">
        <strong>${champion.name}</strong>
      </span>
    `;
  }

  button.addEventListener("click", () => {
    const next = new Set(doneIds);

    if (next.has(champion.id)) {
      next.delete(champion.id);
    } else {
      next.add(champion.id);
    }

    doneIds = next;
    saveDoneIds(doneIds);
    render(champions);
  });

  return button;
}

function getFilteredChampions(championsList) {
  const query = (searchInput?.value || "").trim().toLowerCase();

  if (!query) {
    return championsList;
  }

  return championsList.filter((champion) => {
    const haystack = `${champion.name} ${champion.title || ""}`.toLowerCase();
    return haystack.includes(query);
  });
}

async function loadChampions() {
  const response = await fetch("./data/champions.json");
  if (!response.ok) throw new Error("champions.json not found");

  const data = await response.json();
  return normalizeChampions(data);
}

function render(championsList) {
  let filtered = getFilteredChampions(championsList);

  // --- FILTRAGE LIVE ---
  // Si on est en champ select, on ne garde QUE les champions proposés par l'API
  if (lcuState === "live" && liveAvailableIds) {
    filtered = filtered.filter((champion) => liveAvailableIds.has(champion.key));
  }

  const todo = filtered.filter((champion) => !doneIds.has(champion.id));
  const done = filtered.filter((champion) => doneIds.has(champion.id));

  todoList.innerHTML = "";
  doneList.innerHTML = "";

  // Gestion des listes vides
  if (todo.length === 0) {
    if (lcuState === "live" && filtered.length > 0) {
      todoList.innerHTML = '<div class="empty" style="color: #fbbf24; border-color: #fbbf24; background: rgba(251, 191, 36, 0.1);">Tous vos champions "À faire" sont bannis ou pris !<br><br>Choisissez-en un "Fait" ou prenez l\'aléatoire.</div>';
    } else {
      todoList.innerHTML = filtered.length === 0
        ? '<div class="empty">Aucun résultat pour cette recherche.</div>'
        : '<div class="empty">Aucun champion à faire.</div>';
    }
  } else {
    todo.forEach((champion) => todoList.appendChild(createCard(champion, false)));
  }

  if (done.length === 0) {
    doneList.innerHTML = filtered.length === 0
      ? '<div class="empty">Aucun résultat pour cette recherche.</div>'
      : '<div class="empty">Aucun champion fait.</div>';
  } else {
    done.forEach((champion) => doneList.appendChild(createCard(champion, true)));
  }

  todoCount.textContent = `${todo.length} champion(s)`;
  doneCount.textContent = `${done.length} champion(s)`;
}

function normalizeName(value) {
  return (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function exportCheckedChampions() {
  const names = champions
    .filter((champion) => doneIds.has(champion.id))
    .map((champion) => champion.name)
    .join("\n");

  importExportArea.value = names;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(names).then(() => {
      exportListBtn.textContent = "Copié !";
      setTimeout(() => {
        exportListBtn.textContent = "Exporter";
      }, 1200);
    });
  } else {
    importExportArea.select();
    document.execCommand("copy");
    exportListBtn.textContent = "Copié !";
    setTimeout(() => {
      exportListBtn.textContent = "Exporter";
    }, 1200);
  }
}

function importCheckedChampions() {
  const lines = importExportArea.value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const names = new Map(
    champions.map((champion) => [normalizeName(champion.name), champion.id])
  );

  const next = new Set(doneIds);

  lines.forEach((line) => {
    const match = names.get(normalizeName(line));
    if (match) {
      next.add(match);
    }
  });

  doneIds = next;
  saveDoneIds(doneIds);
  render(champions);
  importListBtn.textContent = "Importé";
  setTimeout(() => {
    importListBtn.textContent = "Importer";
  }, 1200);
}

searchInput?.addEventListener("input", () => {
  render(champions);
});

settingsToggle?.addEventListener("click", () => {
  const isOpen = settingsPanel.hidden;
  settingsPanel.hidden = !isOpen;
  settingsToggle.setAttribute("aria-expanded", String(isOpen));
});

zoomSlider?.addEventListener("input", () => {
  settings.zoom = Number(zoomSlider.value);
  saveSettings(settings);
  applySettingsUI(settings);
  render(champions);
});

titleToggle?.addEventListener("click", () => {
  settings.showTitle = settings.showTitle === false ? true : false;
  saveSettings(settings);
  applySettingsUI(settings);
  render(champions);
});

themeToggle?.addEventListener("click", () => {
  settings.theme = settings.theme === "light" ? "dark" : "light";
  saveSettings(settings);
  applySettingsUI(settings);
});

exportListBtn?.addEventListener("click", exportCheckedChampions);
importListBtn?.addEventListener("click", importCheckedChampions);

(async function init() {
  applySettingsUI(settings);

  try {
    champions = await loadChampions();

    if (!champions.length) {
      todoList.innerHTML = '<div class="empty">Aucun champion chargé. Vérifiez data/champions.json.</div>';
      doneList.innerHTML = '<div class="empty">Aucun champion chargé. Vérifiez data/champions.json.</div>';
      return;
    }

    render(champions);
  } catch (error) {
    console.error(error);
    todoList.innerHTML = '<div class="empty">Impossible de charger data/champions.json.</div>';
    doneList.innerHTML = '<div class="empty">Vérifiez que le fichier existe.</div>';
  }
})();

// ==========================================
// --- LOGIQUE LIVE (LCU API POLL) ---
// ==========================================

const liveBadge = document.getElementById("live-badge");
let liveAvailableIds = null;
let lcuState = "offline"; // "offline" | "waiting" | "live"

async function pollLcu() {
  try {
    const res = await fetch("http://127.0.0.1:5000/api/available-champions");
    
    if (res.ok) {
      const data = await res.json();
      // Le python renvoie des IDs numériques, notre JSON a des clés "key" en string
      liveAvailableIds = new Set(data.map(String));
      
      if (lcuState !== "live") {
        lcuState = "live";
        liveBadge.textContent = "🟢 En Champ Select";
        liveBadge.className = "badge live";
      }
      render(champions); // On raffraîchit à chaque changement de bans
    } else {
      // Serveur en ligne, mais pas en champ select
      if (lcuState !== "waiting") {
        lcuState = "waiting";
        liveBadge.textContent = "🟡 Serveur ON (Attente CS)";
        liveBadge.className = "badge waiting";
        liveAvailableIds = null;
        render(champions);
      }
    }
  } catch (e) {
    // Le serveur python n'est pas lancé
    if (lcuState !== "offline") {
      lcuState = "offline";
      liveBadge.textContent = "🔴 Serveur OFF";
      liveBadge.className = "badge offline";
      liveAvailableIds = null;
      render(champions);
    }
  }
}

// On sonde le client League of Legends toutes les 2 secondes
setInterval(pollLcu, 2000);
setTimeout(pollLcu, 500);