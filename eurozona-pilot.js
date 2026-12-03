(() => {
  const section = document.getElementById('eurozone-pilot');
  if (!section) return;
  const status = document.getElementById('eurostat-pilot-status');
  const grid = document.getElementById('eurostat-pilot-grid');
  const header = section.querySelector('.pilot-header h3');
  const description = section.querySelector('.pilot-header p');
  const snapshotLink = section.querySelector('.pilot-header>a');
  const copy = document.getElementById('country-placeholder-copy');
  const countryNames = { france: ['Francia', 'France'], netherlands: ['Países Bajos', 'Netherlands'], italy: ['Italia', 'Italy'], germany: ['Alemania', 'Germany'] };
  const snapshots = {};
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

  function chart(observations, label, language) {
    const points = observations.filter(row => Array.isArray(row) && row.length === 2 && Number.isFinite(Number(row[1])));
    const values = points.map(row => Number(row[1]));
    if (!points.length) return '';
    const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
    const coords = values.map((value, index) => `${(26 + index * 588 / Math.max(1, values.length - 1)).toFixed(1)},${(16 + (max - value) * 126 / span).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 640 190" role="img" aria-label="${escapeHtml(label)}"><line x1="26" y1="16" x2="614" y2="16" class="pilot-gridline"/><line x1="26" y1="142" x2="614" y2="142" class="pilot-gridline"/><text x="24" y="11" class="pilot-axis">${max.toLocaleString(language === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 1 })}</text><text x="24" y="158" class="pilot-axis">${min.toLocaleString(language === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 1 })}</text><polyline points="${coords}" class="pilot-line"/><text x="26" y="180" class="pilot-axis">${escapeHtml(points[0][0])}</text><text x="614" y="180" text-anchor="end" class="pilot-axis">${escapeHtml(points.at(-1)[0])}</text></svg>`;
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
  }

  function render() {
    const selected = document.querySelector('#euro-country-nav button[aria-pressed="true"]')?.dataset.country || 'eurozone';
    const language = lang(), en = language === 'en';
    copy.hidden = true;
    if (selected === 'eurozone') {
      section.hidden = false;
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
    header.textContent = en ? `${countryNames[selected][1]} · national HICP` : `${countryNames[selected][0]} · IPCH nacional`;
    description.textContent = en ? 'National statistical institute series fetched from its public API. Definitions and publication dates can differ from Eurostat.' : 'Serie del instituto estadístico nacional descargada de su API pública. La definición y la fecha de publicación pueden diferir de Eurostat.';
    snapshotLink.href = 'drive_ingestion/snapshots/eurozone-national.json';
    snapshotLink.textContent = en ? 'View JSON snapshot' : 'Ver snapshot JSON';
    drawSnapshot({ series: country.series, origen: snapshots.national.origen }, selected === 'france' ? 'INSEE' : 'CBS', language);
  }

  function drawSnapshot(snapshot, sourceName, language) {
    const rows = Object.entries(snapshot.series || {});
    grid.replaceChildren();
    for (const [id, series] of rows) {
      const data = series.observaciones || [], last = data.at(-1);
      const title = series.translations?.[language]?.titulo_serie || series.titulo_serie || id;
      const note = series.translations?.[language]?.subtitulo_descripcion || series.subtitulo_descripcion || '';
      const source = /^https:\/\//i.test(series.source_url || '') ? series.source_url : '#';
      const value = Number(last?.[1]), card = document.createElement('article');
      card.className = 'pilot-card';
      card.innerHTML = `<div class="pilot-card-top"><div><span class="pilot-tag">${escapeHtml(series.bloque || '')}</span><h4>${escapeHtml(title)}</h4></div><div class="pilot-value">${Number.isFinite(value) ? value.toLocaleString(language === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 2 }) : '—'} <small>${escapeHtml(series.unidad || '')}</small></div></div><p class="pilot-period">${last ? escapeHtml(displayPeriod(last[0], series.frecuencia, language)) : ''} · ${data.length} ${language === 'en' ? 'observations' : 'observaciones'}</p><div class="pilot-chart">${chart(data, title, language)}</div><p class="pilot-note">${escapeHtml(note)}</p><a class="pilot-source" href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${language === 'en' ? `Source: ${sourceName}` : `Fuente: ${sourceName}`} ↗</a>`;
      grid.append(card);
    }
    status.textContent = language === 'en' ? `Loaded ${rows.length} series · snapshot ${snapshot.origen?.actualizado_utc || ''}` : `${rows.length} series cargadas · snapshot ${snapshot.origen?.actualizado_utc || ''}`;
  }

  Promise.all([
    fetch('drive_ingestion/snapshots/eurozone-eurostat-pilot.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
    fetch('drive_ingestion/snapshots/eurozone-national.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
  ]).then(([eurozone, national]) => { snapshots.eurozone = eurozone; snapshots.national = national; render(); });
  document.querySelectorAll('[data-lang], #euro-country-nav button').forEach(button => button.addEventListener('click', () => setTimeout(render, 0)));
})();
