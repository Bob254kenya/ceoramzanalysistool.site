const volatilities = {
  vol: [
    "1HZ10V",
    "1HZ25V",
    "1HZ50V",
    "1HZ75V",
    "1HZ100V",
    "R_10",
    "R_25",
    "R_50",
    "R_75",
    "R_100",
  ],
  jump: ["JD10", "JD25", "JD50", "JD75", "JD100"],
  bull: ["RDBULL"],
  bear: ["RDBEAR"],
};

const contractTypeSelect = document.getElementById("contractType");
const marketGroupSelect = document.getElementById("marketGroup");
let contractType = contractTypeSelect.value;
let currentGroup = marketGroupSelect.value;
const volGrid = document.getElementById("volGrid");
const ticksMap = {};
const activeDigitMap = {}; // per-symbol threshold for Over/Under buttons

contractTypeSelect.onchange = () => {
  contractType = contractTypeSelect.value;
  updateAll();
};
marketGroupSelect.onchange = () => {
  currentGroup = marketGroupSelect.value;
  loadGroup(currentGroup);
};
document.getElementById("tickCount").onchange = () => {
  resetSignals();
  loadGroup(currentGroup);
};

function createVolContainer(symbol) {
  const div = document.createElement("div");
  div.className = "vol-container";
  div.innerHTML = `
      <div class="vol-title">${symbol} <small id="status-${symbol}">Connecting...</small></div>
      <div class="prediction-box signal-neutral" id="signal-${symbol}" data-done="false">Waiting for ticks...</div>

      <div class="comparison-box" id="compare-${symbol}">
        <div class="comparison-line" id="eo-${symbol}">
          <span class="badge">Even:</span> <span class="badge" id="even-${symbol}">-</span>
          <span class="badge">Odd:</span> <span class="badge" id="odd-${symbol}">-</span>
        </div>
        <div class="comparison-line" id="ou-${symbol}">
          <span class="badge">Over <b id="thr-${symbol}">5</b>:</span> <span class="badge" id="over-${symbol}">-</span>
          <span class="badge">Under <b id="thru-${symbol}">5</b>:</span> <span class="badge" id="under-${symbol}">-</span>
        </div>
      </div>

      <div class="last-digits" id="digits-${symbol}"></div>
      <div class="digit-buttons" id="buttons-${symbol}"></div>

      <div class="pattern-box" id="patterns-${symbol}">
        <div class="pattern-list" id="over-pats-${symbol}"></div>
        <div class="pattern-list" id="under-pats-${symbol}" style="margin-top:6px;"></div>
      </div>
    `;
  volGrid.appendChild(div);
  createDigitButtons(symbol);
}

function createDigitButtons(symbol) {
  const btnBox = document.getElementById(`buttons-${symbol}`);
  btnBox.innerHTML = "";
  for (let i = 0; i <= 9; i++) {
    const btn = document.createElement("button");
    btn.textContent = i;
    btn.classList.add("digit-btn");
    btn.addEventListener("click", () => handleDigitClick(symbol, i));
    btnBox.appendChild(btn);
  }
  if (activeDigitMap[symbol] === undefined) activeDigitMap[symbol] = 5;
  highlightActiveDigit(symbol);
}

function highlightActiveDigit(symbol) {
  const btns = document.querySelectorAll(`#buttons-${symbol} .digit-btn`);
  btns.forEach((b) => b.classList.remove("active"));
  const target = [...btns].find(
    (b) => parseInt(b.textContent) === activeDigitMap[symbol]
  );
  if (target) target.classList.add("active");
}

function handleDigitClick(symbol, selectedDigit) {
  activeDigitMap[symbol] = selectedDigit;
  highlightActiveDigit(symbol);
  if (ticksMap[symbol]) {
    updateVolContainer(symbol, ticksMap[symbol]);
  }
}

function updateVolContainer(symbol, ticks) {
  const digitsBox = document.getElementById(`digits-${symbol}`);
  const signalBox = document.getElementById(`signal-${symbol}`);
  const overPats = document.getElementById(`over-pats-${symbol}`);
  const underPats = document.getElementById(`under-pats-${symbol}`);
  const thrLabel1 = document.getElementById(`thr-${symbol}`);
  const thrLabel2 = document.getElementById(`thru-${symbol}`);

  const tickCount =
    parseInt(document.getElementById("tickCount").value) || 1000;
  const recentTicks = ticks.slice(-tickCount);
  const lastDigits = recentTicks.slice(-30);

  // render last digits
  digitsBox.innerHTML = lastDigits
    .map((d, i) => {
      let cls = "";
      if (contractType === "evenodd") cls = d % 2 === 0 ? "even" : "odd";
      else if (contractType === "risefall") {
        const prev = lastDigits[i - 1] ?? d;
        cls = d > prev ? "rise" : d < prev ? "fall" : "";
      } else if (contractType === "overunder") {
        const thr = activeDigitMap[symbol] ?? 5;
        if (d > thr) cls = "over";
        else if (d < thr) cls = "under";
        else cls = "selected-digit";
      }
      return `<span class="digit ${cls}">${d}</span>`;
    })
    .join("");

  if (recentTicks.length < tickCount) {
    signalBox.className = "prediction-box signal-neutral";
    signalBox.innerText = `Waiting for ${tickCount} ticks... (${recentTicks.length}/${tickCount})`;
  }

  // === Percentages (Even/Odd & Over/Under) ===
  let evenCount = 0,
    oddCount = 0,
    overCount = 0,
    underCount = 0;
  const thr = activeDigitMap[symbol] ?? 5;

  recentTicks.forEach((d) => {
    if (d % 2 === 0) evenCount++;
    else oddCount++;
    if (d > thr) overCount++;
    else if (d < thr) underCount++;
  });

  const evenPct = ((evenCount / recentTicks.length) * 100).toFixed(1);
  const oddPct = ((oddCount / recentTicks.length) * 100).toFixed(1);
  const overPct = ((overCount / recentTicks.length) * 100).toFixed(1);
  const underPct = ((underCount / recentTicks.length) * 100).toFixed(1);

  document.getElementById(
    `even-${symbol}`
  ).innerText = `${evenPct}% (${evenCount})`;
  document.getElementById(
    `odd-${symbol}`
  ).innerText = `${oddPct}% (${oddCount})`;
  document.getElementById(
    `over-${symbol}`
  ).innerText = `${overPct}% (${overCount})`;
  document.getElementById(
    `under-${symbol}`
  ).innerText = `${underPct}% (${underCount})`;

  // update threshold labels
  thrLabel1.textContent = thr;
  thrLabel2.textContent = thr;

  // === Pattern Analysis ===
  let patterns = {};
  for (let i = 0; i < recentTicks.length - 2; i++) {
    const pat = recentTicks.slice(i, i + 2).join("");
    if (!patterns[pat])
      patterns[pat] = {
        overWins: 0,
        underWins: 0,
        overLosses: 0,
        underLosses: 0,
        overDigits: [],
        underDigits: [],
      };
    const nextDigit = recentTicks[i + 2];
    if (nextDigit > 4) {
      patterns[pat].overWins++;
      patterns[pat].overDigits.push(nextDigit);
      patterns[pat].underLosses++;
    } else {
      patterns[pat].underWins++;
      patterns[pat].underDigits.push(nextDigit);
      patterns[pat].overLosses++;
    }
  }

  const bestOverPatterns = Object.entries(patterns)
    .sort((a, b) => b[1].overWins - a[1].overWins)
    .slice(0, 8);
  const bestUnderPatterns = Object.entries(patterns)
    .sort((a, b) => b[1].underWins - a[1].underWins)
    .slice(0, 8);

  function getMostDigit(arr) {
    let freq = {};
    arr.forEach((d) => (freq[d] = (freq[d] || 0) + 1));
    let sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]);
    return sorted.length ? `${sorted[0][0]} (${sorted[0][1]})` : "-";
  }

  // render pattern lists (with winning & losing digits)
  overPats.innerHTML = "<b>Top Over Patterns:</b>";
  bestOverPatterns.forEach(([pat, stats], idx) => {
    const cls = `pattern-item ${idx === 0 ? "top-over" : ""}`;
    const winDigits = stats.overDigits.join(", ") || "-";
    const loseDigits = stats.underDigits.join(", ") || "-";
    overPats.innerHTML += `
        <div class="${cls}">
          Pattern <b>${pat}</b><br>
          ✅ Winning Digits: <b>${winDigits}</b><br>
          ❌ Losing Digits: <b>${loseDigits}</b><br>
          Wins: <b>${stats.overWins}</b> | Losses: <b>${stats.overLosses}</b>
        </div>`;
  });

  underPats.innerHTML = "<b>Top Under Patterns:</b>";
  bestUnderPatterns.forEach(([pat, stats], idx) => {
    const cls = `pattern-item ${idx === 0 ? "top-under" : ""}`;
    const winDigits = stats.underDigits.join(", ") || "-";
    const loseDigits = stats.overDigits.join(", ") || "-";
    underPats.innerHTML += `
        <div class="${cls}">
          Pattern <b>${pat}</b><br>
          ✅ Winning Digits: <b>${winDigits}</b><br>
          ❌ Losing Digits: <b>${loseDigits}</b><br>
          Wins: <b>${stats.underWins}</b> | Losses: <b>${stats.underLosses}</b>
        </div>`;
  });

  // --- Signal (best pattern only) ---
  let signalText = "No strong signal";
  let signalClass = "signal-neutral";

  if (bestOverPatterns.length > 0) {
    let [pat, stats] = bestOverPatterns[0];
    let bestDigit = getMostDigit(stats.overDigits);
    signalText = `🔥 Over 1-3 or match: ${bestDigit}`;
    signalClass = "signal-over";
  }
  if (bestUnderPatterns.length > 0) {
    let [pat, stats] = bestUnderPatterns[0];
    let bestDigit = getMostDigit(stats.underDigits);
    if (stats.underWins > (bestOverPatterns[0]?.[1].overWins || 0)) {
      signalText = `❄️ Under 8-6  or match: ${bestDigit}`;
      signalClass = "signal-under";
    }
  }

  signalBox.className = `prediction-box ${signalClass}`;
  signalBox.innerText = signalText;
}

function resetSignals() {
  document.querySelectorAll('[id^="signal-"]').forEach((box) => {
    box.dataset.done = "false";
    box.className = "prediction-box signal-neutral";
    box.innerText = "Waiting for ticks...";
  });
}

function connectVolatility(symbol) {
  const ws = new WebSocket("wss://ws.binaryws.com/websockets/v3?app_id=1089");
  let ticks = [];
  const statusEl = document.getElementById(`status-${symbol}`);

  ws.onopen = () => {
    statusEl.textContent = "Live";
    const tickCount =
      parseInt(document.getElementById("tickCount").value) || 1000;
    ws.send(
      JSON.stringify({
        ticks_history: symbol,
        style: "ticks",
        count: tickCount,
        end: "latest",
        subscribe: 1,
      })
    );
  };

  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.tick) {
      const tick = parseFloat(data.tick.quote);
      const digit = parseInt(tick.toFixed(2).slice(-1));
      if (!isNaN(digit)) {
        if (ticks.length >= 4000) ticks.shift();
        ticks.push(digit);
        ticksMap[symbol] = ticks;
        updateVolContainer(symbol, ticks);
      }
    }
  };

  ws.onerror = () => {
    statusEl.textContent = "Error";
  };
  ws.onclose = () => {
    statusEl.textContent = "Closed";
  };
}

function loadGroup(group) {
  volGrid.innerHTML = "";
  (volatilities[group] || []).forEach((symbol) => {
    createVolContainer(symbol);
    connectVolatility(symbol);
  });
}

function updateAll() {
  Object.entries(ticksMap).forEach(([symbol, ticks]) => {
    updateVolContainer(symbol, ticks);
  });
}

loadGroup(currentGroup);
