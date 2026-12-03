(() => {
  const section = document.getElementById('eurozone-pilot');
  if (!section) return;
  const status = document.getElementById('eurostat-pilot-status');
  const grid = document.getElementById('eurostat-pilot-grid');
  const header = section.querySelector('.pilot-header h3');
  const description = section.querySelector('.pilot-header p');
  const snapshotLink = section.querySelector('.pilot-header>a');
  const copy = document.getElementById('country-placeholder-copy');
  const countryPanel = section.parentElement;
  const rangeControl = document.getElementById('eurozone-chart-range');
  const chartEngineFrame = document.getElementById('chart-engine-frame');
  const countryNames = { eurozone: ['Eurozona', 'Eurozone'], france: ['Francia', 'France'], netherlands: ['Países Bajos', 'Netherlands'], italy: ['Italia', 'Italy'], germany: ['Alemania', 'Germany'] };
  const snapshots = {};
  let selectedRange = '4a';
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'es';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function displayPeriod(day, frequency, language) {
    const date = new Date(`${day}T00:00:00Z`);
    if (!Number.isFinite(date.getTime())) return day;
    if (frequency === 'Trimestral') {
      const quarter = Math.floor(date.getUTCMonth() / 3) + 1;
      return language === 'en' ? `Q${quarter} ${date.getUTCFullYear()}` : `T${quarter} ${date.getUTCFullYear()}`;
    }
    return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'es-ES', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  }

  function fallbackChart(observations, label, language, frequency) {
    let points = observations.filter(row => Array.isArray(row) && row.length === 2 && Number.isFinite(Number(row[1])));
    const months = { '6m': 6, '1a': 12, '4a': 48 }[selectedRange];
    if (months && points.length) {
      const end = new Date(`${points.at(-1)[0]}T00:00:00Z`), start = new Date(end);
      start.setUTCMonth(start.getUTCMonth() - months);
      points = points.filter(([day]) => new Date(`${day}T00:00:00Z`) >= start);
    }
    const values = points.map(row => Number(row[1]));
    if (!points.length) return '';
    const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
    const rawStep = span / 4, power = 10 ** Math.floor(Math.log10(rawStep || 1));
    const fraction = rawStep / power, step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
    const low = Math.floor(min / step) * step, high = Math.ceil(max / step) * step || low + step;
    const left = 56, right = 624, top = 14, bottom = 226, width = right - left, height = bottom - top;
    const x = index => left + index * width / Math.max(1, points.length - 1);
    const y = value => top + (high - value) * height / (high - low || 1);
    const ticks = [];
    for (let value = low, count = 0; value <= high + step / 1000 && count < 8; value += step, count++) ticks.push(value);
    const path = points.map((row, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(Number(row[1])).toFixed(1)}`).join(' ');
    const dateTicks = [...new Set([0, Math.round((points.length - 1) / 3), Math.round(2 * (points.length - 1) / 3), points.length - 1])];
    const tickText = ticks.map(value => `<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" stroke="#E2E6EA"/><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value.toLocaleString(language === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 2 })}</text>`).join('');
    const dateText = dateTicks.map(index => `<text x="${x(index)}" y="${bottom + 24}" text-anchor="${index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}">${escapeHtml(displayPeriod(points[index][0], frequency, language))}</text>`).join('');
    return `<svg viewBox="0 0 640 256" role="img" aria-label="${escapeHtml(label)}">${tickText}${dateText}<path d="${path}" fill="none" stroke="#1168E8" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(points.length - 1)}" cy="${y(Number(points.at(-1)[1]))}" r="3.5" fill="#1168E8" stroke="#fff" stroke-width="1.5"/></svg>`;
  }

  function renderChart(container, observations, label, language, frequency, seriesId) {
    const points = observations.filter(row => Array.isArray(row) && row.length === 2 && Number.isFinite(Number(row[1])));
    const months = { '6m': 6, '1a': 12, '4a': 48 }[selectedRange];
    const latest = points.at(-1)?.[0];
    if (months && latest) {
      const end = new Date(`${latest}T00:00:00Z`), start = new Date(end);
      start.setUTCMonth(start.getUTCMonth() - months);
      for (let index = points.length - 1; index >= 0; index--) {
        if (new Date(`${points[index][0]}T00:00:00Z`) >= start) continue;
        points.splice(index, 1);
      }
    }
    if (!points.length) { container.innerHTML = ''; return; }
    const engine = chartEngineFrame.contentWindow;
    if (!engine || typeof engine.drawChart !== 'function') { container.innerHTML = fallbackChart(points, label, language, frequency); return; }
    const width = Math.max(280, Math.floor(container.clientWidth));
    const payload = JSON.stringify({ id: `__eurozone_${seriesId}`, data: points, freq: frequency === 'Trimestral' ? 'Q' : 'M', label, unit: '%', width, language });
    const code = `(()=>{const p=${payload};document.documentElement.lang=p.language;state.range='todo';DATA.series[p.id]={data:p.data,freq:p.freq,label:p.label,unit:p.unit};const host=document.createElement('div');host.className='chart';host.style.width=p.width+'px';document.body.append(host);drawChart(host,{lines:[{id:p.id,name:p.label,color:'--s1'}],aria:p.label,height:200,zero:false,start:0,csv:false,hideSourceDetails:true});return host})()`;
    try {
      const sourceHost = engine.eval(code);
      if (!sourceHost?.querySelector('svg')) throw new Error('Shared chart renderer did not return an SVG');
      const host = document.adoptNode(sourceHost);
      host.style.width = '100%';
      container.replaceChildren(host);
    } catch {
      container.innerHTML = fallbackChart(points, label, language, frequency);
    }
  }

  function showUnavailable(country, language) {
    const en = language === 'en';
    const messages = {
      italy: en ? 'The Istat API did not return a reliable response during this pilot. The Italian series is not loaded yet.' : 'La API de Istat no devolvió una respuesta fiable durante este piloto. La serie italiana aún no está cargada.',
      germany: en ? 'Destatis requires a registered API token for data access. The Germany connector is not included in this pilot yet.' : 'Destatis exige un token API registrado para acceder a los datos. El conector de Alemania aún no está implementado en este piloto.'
    };
    grid.replaceChildren();
    status.textContent = messages[country] || (en ? 'National series are not available yet.' : 'Las series nacionales aún no están disponibles.');
    copy.hidden = false;
    copy.textContent = messages[country] || '';
    section.hidden = true;
    rangeControl.hidden = true;
    countryPanel.classList.remove('chart-view');
  }

  function render() {
    const selected = document.querySelector('#euro-country-nav button[aria-pressed="true"]')?.dataset.country || 'eurozone';
    const language = lang(), en = language === 'en';
    copy.hidden = true;
    if (selected === 'eurozone') {
      section.hidden = false;
      countryPanel.classList.add('chart-view');
      const snapshot = snapshots.eurozone;
      if (!snapshot) { status.textContent = en ? 'Loading Eurostat data…' : 'Cargando datos de Eurostat…'; return; }
      header.textContent = en ? 'Macroeconomic indicators · Eurostat pilot' : 'Indicadores macroeconómicos · piloto Eurostat';
      description.textContent = en ? 'Official series fetched from Eurostat API. This pilot is separate from the published dashboard data.' : 'Series oficiales descargadas del API de Eurostat. Este piloto aún no forma parte de los datos publicados del dashboard.';
      snapshotLink.href = 'drive_ingestion/snapshots/eurozone-eurostat-pilot.json';
      snapshotLink.textContent = en ? 'View JSON snapshot' : 'Ver snapshot JSON';
      drawSnapshot(snapshot, en ? 'Eurostat' : 'Eurostat', language);
      return;
    }
    if (selected === 'models') return;
    const country = snapshots.national?.countries?.[selected];
    if (!country || country.status !== 'ok') { showUnavailable(selected, language); return; }
    section.hidden = false;
    countryPanel.classList.add('chart-view');
    header.textContent = en ? `${countryNames[selected][1]} · national HICP` : `${countryNames[selected][0]} · IPCH nacional`;
    description.textContent = en ? 'National statistical institute series fetched from its public API. Definitions and publication dates can differ from Eurostat.' : 'Serie del instituto estadístico nacional descargada de su API pública. La definición y la fecha de publicación pueden diferir de Eurostat.';
    snapshotLink.href = 'drive_ingestion/snapshots/eurozone-national.json';
    snapshotLink.textContent = en ? 'View JSON snapshot' : 'Ver snapshot JSON';
    drawSnapshot({ series: country.series, origen: snapshots.national.origen }, selected === 'france' ? 'INSEE' : 'CBS', language);
  }

  function drawSnapshot(snapshot, sourceName, language) {
    const rows = Object.entries(snapshot.series || {});
    rangeControl.hidden = false;
    rangeControl.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.range === selectedRange)));
    grid.replaceChildren();
    for (const [id, series] of rows) {
      const data = series.observaciones || [];
      const title = series.translations?.[language]?.titulo_serie || series.titulo_serie || id;
      const note = series.translations?.[language]?.subtitulo_descripcion || series.subtitulo_descripcion || '';
      const source = /^https:\/\//i.test(series.source_url || '') ? series.source_url : '#';
      const country = document.querySelector('#euro-country-nav button[aria-pressed="true"]')?.dataset.country || 'eurozone';
      const countryName = countryNames[country]?.[language === 'en' ? 1 : 0] || countryNames.eurozone[language === 'en' ? 1 : 0];
      const fullTitle = `${countryName} · ${title}`;
      const card = document.createElement('figure');
      card.className = 'pilot-card fig gcard editorial-card';
      card.innerHTML = `<div><h3 title="${escapeHtml(fullTitle)}"><span class="chart-country">${escapeHtml(countryName)} · </span>${escapeHtml(title)}</h3><div class="sub" title="${escapeHtml(note)}">${escapeHtml(note)}</div></div><div class="legend"><span><i style="background:#1168E8"></i>${escapeHtml(title)}</span></div><div class="chart"></div><figcaption class="src">${language === 'en' ? 'Source: ' : 'Fuente: '}<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(series.fuente || sourceName)}</a></figcaption>`;
      grid.append(card);
      renderChart(card.querySelector('.chart'), data, fullTitle, language, series.frecuencia, id);
    }
    status.textContent = language === 'en' ? `Loaded ${rows.length} series · snapshot ${snapshot.origen?.actualizado_utc || ''}` : `${rows.length} series cargadas · snapshot ${snapshot.origen?.actualizado_utc || ''}`;
  }

  const engineReady = typeof chartEngineFrame.contentWindow?.drawChart === 'function'
    ? Promise.resolve()
    : new Promise(resolve => chartEngineFrame.addEventListener('load', resolve, { once: true }));
  Promise.all([
    fetch('drive_ingestion/snapshots/eurozone-eurostat-pilot.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
    fetch('drive_ingestion/snapshots/eurozone-national.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
    engineReady,
  ]).then(([eurozone, national]) => { snapshots.eurozone = eurozone; snapshots.national = national; render(); });
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
  document.querySelectorAll('#eurozone-chart-range button').forEach(button => button.addEventListener('click', () => {
    selectedRange = button.dataset.range;
    document.querySelectorAll('#eurozone-chart-range button').forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    render();
  }));
  document.querySelectorAll('[data-lang], #euro-country-nav button').forEach(button => button.addEventListener('click', () => setTimeout(render, 0)));
})();
