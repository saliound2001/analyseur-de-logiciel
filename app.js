const intake = document.getElementById('intake');
const dashboard = document.getElementById('dashboard');
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const sampleBtn = document.getElementById('sampleBtn');
const resetBtn = document.getElementById('resetBtn');
const intakeError = document.getElementById('intakeError');
const topbarMeta = document.getElementById('topbarMeta');

dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', () => {
  if (fileInput.files.length) handleFile(fileInput.files[0]);
});
sampleBtn.addEventListener('click', loadSample);
resetBtn.addEventListener('click', () => {
  dashboard.hidden = true;
  intake.hidden = false;
  topbarMeta.textContent = 'en attente de logs…';
  fileInput.value = '';
});

function showError(msg) {
  intakeError.hidden = false;
  intakeError.textContent = '⚠ ' + msg;
}
function clearError() {
  intakeError.hidden = true;
}

async function handleFile(file) {
  clearError();
  topbarMeta.textContent = 'analyse en cours…';
  const formData = new FormData();
  formData.append('logfile', file);
  try {
    const res = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok || data.error && !data.parsed_count) {
      showError(data.error || "Erreur d'analyse.");
      topbarMeta.textContent = 'en attente de logs…';
      return;
    }
    render(data, file.name);
  } catch (err) {
    showError('Impossible de contacter le serveur : ' + err.message);
    topbarMeta.textContent = 'en attente de logs…';
  }
}

async function loadSample() {
  clearError();
  topbarMeta.textContent = 'chargement de l\u2019exemple…';
  try {
    const res = await fetch('/api/sample');
    const data = await res.json();
    render(data, 'sample_access.log');
  } catch (err) {
    showError('Impossible de charger l\u2019exemple : ' + err.message);
    topbarMeta.textContent = 'en attente de logs…';
  }
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str == null ? '' : String(str);
  return d.innerHTML;
}

function fmt(n) {
  return new Intl.NumberFormat('fr-FR').format(n);
}

function statusClass(status) {
  if (status < 300) return '2xx';
  if (status < 400) return '3xx';
  if (status < 500) return '4xx';
  return '5xx';
}

function render(data, filename) {
  intake.hidden = true;
  dashboard.hidden = false;
  topbarMeta.textContent = `${filename} · ${fmt(data.parsed_count)} lignes analysées`;

  document.getElementById('dashRange').textContent = data.date_range
    ? `${data.date_range.start} → ${data.date_range.end}`
    : `${data.malformed_count} ligne(s) non reconnue(s)`;

  renderStatStrip(data);
  renderPulse(data.hourly_traffic);
  renderStatusBars(data.status_class_counter, data.status_counter);
  renderMethods(data.top_methods);
  renderRankTable('topIps', data.top_ips, data.parsed_count);
  renderRankTable('topUrls', data.top_urls, data.parsed_count);
  renderRankTable('errorUrls', data.top_error_urls, data.error_count || 1, true);
  renderRankTable('topUa', data.top_user_agents, data.parsed_count, false, true);
  renderTail(data.recent_entries);

  document.getElementById('errorRateTag').textContent = `${data.error_rate}% d'erreurs`;
  document.getElementById('botTag').textContent = `${data.bot_ratio}% trafic bot`;
}

function renderStatStrip(data) {
  const stats = [
    { label: 'Requêtes analysées', value: fmt(data.parsed_count) },
    { label: 'IPs uniques', value: fmt(data.unique_ips) },
    { label: 'URLs distinctes', value: fmt(data.unique_urls) },
    { label: 'Bande passante', value: `${data.total_bandwidth_mb} Mo` },
    { label: 'Taux d\u2019erreur', value: `${data.error_rate}%`, cls: data.error_rate > 10 ? 'danger' : (data.error_rate > 3 ? 'warn' : '') },
    { label: 'Trafic bot', value: `${data.bot_ratio}%`, cls: data.bot_ratio > 15 ? 'warn' : '' },
  ];
  document.getElementById('statStrip').innerHTML = stats.map(s => `
    <div class="stat">
      <div class="stat__value ${s.cls || ''}">${s.value}</div>
      <div class="stat__label">${s.label}</div>
    </div>
  `).join('');
}

function renderPulse(hourly) {
  const el = document.getElementById('pulseChart');
  const entries = Object.entries(hourly || {});
  if (!entries.length) {
    el.innerHTML = '<div class="pulse-empty">Pas de données temporelles exploitables (dates absentes ou illisibles).</div>';
    return;
  }
  const w = 1000, h = 160, pad = 8;
  const values = entries.map(e => e[1]);
  const max = Math.max(...values, 1);
  const stepX = (w - pad * 2) / Math.max(entries.length - 1, 1);

  const points = values.map((v, i) => {
    const x = pad + i * stepX;
    const y = h - pad - (v / max) * (h - pad * 2);
    return [x, y];
  });

  const linePath = points.map((p, i) => (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const areaPath = linePath + ` L${points[points.length - 1][0].toFixed(1)},${h - pad} L${points[0][0].toFixed(1)},${h - pad} Z`;

  // Ticks : afficher au maximum ~6 labels
  const tickEvery = Math.max(1, Math.ceil(entries.length / 6));
  const labels = entries.map((e, i) => {
    if (i % tickEvery !== 0) return '';
    const x = points[i][0];
    const label = e[0].slice(5, 16).replace(' ', ' ');
    return `<text x="${x}" y="${h - 2}" font-size="9" fill="var(--text-faint)" font-family="var(--mono)" text-anchor="middle">${label}</text>`;
  }).join('');

  el.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Trafic par heure">
      <defs>
        <linearGradient id="pulseFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffb200" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#ffb200" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#pulseFill)" />
      <path d="${linePath}" fill="none" stroke="#ffb200" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
      ${points.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.6" fill="#23e0c4" />`).join('')}
      ${labels}
    </svg>
  `;
}

function renderStatusBars(classCounter, fullCounter) {
  const order = ['2xx', '3xx', '4xx', '5xx'];
  const max = Math.max(...Object.values(classCounter || {}), 1);
  const el = document.getElementById('statusBars');
  el.innerHTML = order
    .filter(k => classCounter[k])
    .map(k => {
      const count = classCounter[k];
      const pct = (count / max) * 100;
      return `
      <div class="statusbar__row">
        <span class="statusbar__label t-${k}">${k}</span>
        <div class="statusbar__track"><div class="statusbar__fill s-${k}" style="width:${pct}%"></div></div>
        <span class="statusbar__count">${fmt(count)}</span>
      </div>`;
    }).join('') || '<div class="emptyrow">Aucune donnée</div>';
}

function renderMethods(methods) {
  const el = document.getElementById('methods');
  el.innerHTML = (methods || []).map(([m, c]) => `
    <div class="method-chip">${esc(m)} <b>${fmt(c)}</b></div>
  `).join('') || '<div class="emptyrow">Aucune donnée</div>';
}

function renderRankTable(id, rows, total, isError, isUa) {
  const el = document.getElementById(id);
  if (!rows || !rows.length) {
    el.innerHTML = '<tr><td class="emptyrow">Aucune donnée</td></tr>';
    return;
  }
  const max = Math.max(...rows.map(r => r[1]), 1);
  el.innerHTML = rows.map(([key, count], i) => {
    const pct = (count / max) * 100;
    return `
    <tr>
      <td class="rt-rank">${i + 1}</td>
      <td class="rt-main rt-bar-wrap" title="${esc(key)}">
        ${esc(key)}
        <div class="rt-bar" style="width:${pct}%"></div>
      </td>
      <td class="rt-count">${fmt(count)}</td>
    </tr>`;
  }).join('');
}

function renderTail(entries) {
  const el = document.getElementById('tail');
  if (!entries || !entries.length) {
    el.innerHTML = '<div class="emptyrow" style="padding:14px">Aucune requête</div>';
    return;
  }
  el.innerHTML = entries.map(e => `
    <div class="tail__row">
      <span class="tail__ip">${esc(e.ip)}</span>
      <span class="tail__time">${esc((e.datetime || '').slice(0, 20))}</span>
      <span class="tail__method">${esc(e.method)}</span>
      <span class="tail__url" title="${esc(e.url)}">${esc(e.url)}</span>
      <span class="tail__status t-${statusClass(e.status)}">${e.status}</span>
    </div>
  `).join('');
}
