(() => {
  const section = document.getElementById('eurozone-pilot');
  if (!section) return;
  const status = document.getElementById('eurostat-pilot-status');
  const grid = document.getElementById('eurostat-pilot-grid');
  const dataDate = document.getElementById('eurozone-data-date');
  const snapshotLink = document.getElementById('eurozone-snapshot-link');
  const copy = document.getElementById('country-placeholder-copy');
  const countryPanel = section.parentElement;
  const rangeControl = document.getElementById('eurozone-chart-range');
  const chartEngineFrame = document.getElementById('chart-engine-frame');
  const countryNames = { eurozone: ['Eurozona', 'Eurozone'], france: ['Francia', 'France'], netherlands: ['Países Bajos', 'Netherlands'], italy: ['Italia', 'Italy'], germany: ['Alemania', 'Germany'] };
  const chartMetadata = {
    eurostat_gdp_qoq: { es: 'PIB real', en: 'Real GDP', unit: '% t/t' },
    eurostat_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
    eurostat_unemployment: { es: 'Tasa de paro', en: 'Unemployment rate' },
    france_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
    netherlands_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
  };
  const frequencies = { Diaria: 'D', Semanal: 'W', Mensual: 'M', Trimestral: 'Q', Anual: 'A' };
  const snapshots = {};
  let selectedRange = '4a';
  const customRange = {};
  try {
    const saved = localStorage.getItem('mme-range');
    if (saved === 'custom' || DashboardChartRange.presets.includes(saved)) selectedRange = saved;
    Object.assign(customRange, JSON.parse(localStorage.getItem('mme-custom-range') || '{}'));
  } catch {}
  let charts = [];
  let visibleDates;
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'es';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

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
    countryPanel.classList.remove('chart-view');
  }

  function showMessage(message) {
    grid.replaceChildren();
    rangeControl.replaceChildren();
    dataDate.hidden = true;
    snapshotLink.hidden = true;
    status.hidden = false;
    status.textContent = message;
  }

  function render() {
    charts = [];
    const selected = document.querySelector('#euro-country-nav button[aria-pressed="true"]')?.dataset.country || 'eurozone';
    const language = lang(), en = language === 'en';
    copy.hidden = true;
    if (selected === 'models') return;
    section.hidden = false;
    countryPanel.classList.add('chart-view');
    if (selected === 'eurozone') {
      const snapshot = snapshots.eurozone;
      if (snapshot === undefined) {
        showMessage(en ? 'Loading data…' : 'Cargando datos…');
        return;
      }
      if (!snapshot) {
        showMessage(en ? 'Could not load Eurostat data.' : 'No se pudieron cargar los datos de Eurostat.');
        return;
      }
      drawSnapshot(snapshot, 'Eurostat', countryNames[selected][en ? 1 : 0], language, 'eurozone-eurostat-pilot.json');
      return;
    }
    if (snapshots.national === undefined) {
      showMessage(en ? 'Loading data…' : 'Cargando datos…');
      return;
    }
    const country = snapshots.national?.countries?.[selected];
    if (!country || country.status !== 'ok') { showUnavailable(selected, language); return; }
    drawSnapshot({ series: country.series, origen: snapshots.national.origen }, selected === 'france' ? 'INSEE' : 'CBS',
      countryNames[selected][en ? 1 : 0], language, 'eurozone-national.json');
  }

  function drawSnapshot(snapshot, sourceName, countryName, language, snapshotFile) {
    const engine = chartEngineFrame.contentWindow;
    const en = language === 'en';
    if (typeof engine?.drawEurozoneSeries !== 'function') {
      showMessage(en ? 'Could not load the charts.' : 'No se pudieron cargar las gráficas.');
      return;
    }
    const rows = Object.entries(snapshot.series || {}).map(([id, series]) => ({
      id, series, data: (series.observaciones || []).filter(row => Array.isArray(row) && Number.isFinite(row[1])),
    }));
    const coverage = DashboardChartRange.coverageOf(rows, customRange);
    if (!coverage.first) {
      showMessage(en ? 'No dates available' : 'No hay fechas disponibles');
      return;
    }
    const refreshed = snapshot.origen?.actualizado_utc?.slice(0, 10);
    dataDate.hidden = !refreshed;
    dataDate.textContent = refreshed ? `${en ? 'Data as of' : 'Datos a'} ${refreshed}` : '';
    snapshotLink.href = `drive_ingestion/snapshots/${snapshotFile}`;
    snapshotLink.hidden = false;
    status.hidden = true;
    visibleDates = DashboardChartRange.datesShown(coverage, selectedRange);
    rangeControl.innerHTML = DashboardChartRange.render(coverage, selectedRange, { language });
    DashboardChartRange.bind(rangeControl, {
      coverage, language,
      select(range, dates) {
        selectedRange = range;
        if (dates) Object.assign(customRange, dates);
        try {
          localStorage.setItem('mme-range', selectedRange);
          if (dates) localStorage.setItem('mme-custom-range', JSON.stringify(customRange));
        } catch {}
        render();
      },
    });
    grid.replaceChildren();
    for (const { id, series, data } of rows) {
      const title = series.translations?.[language]?.titulo_serie || series.titulo_serie || id;
      const note = series.translations?.[language]?.subtitulo_descripcion || series.subtitulo_descripcion || '';
      const source = /^https:\/\//i.test(series.source_url || '') ? series.source_url : '#';
      const freq = frequencies[series.frecuencia] || series.frecuencia;
      const metadata = chartMetadata[id];
      const chartTitle = metadata?.[language] || title;
      const heading = DashboardChartHeadings.render({
        country: countryName, title: chartTitle, language, detail: note,
        series: [{ unit: metadata?.unit || series.unidad, freq }],
      });
      const card = document.createElement('figure');
      card.className = 'fig editorial-card';
      card.innerHTML = `${heading}<div class="legend"><span><i style="background:var(--s1)"></i>${escapeHtml(chartTitle)}</span></div><div class="chart"></div><figcaption class="src">${language === 'en' ? 'Source: ' : 'Fuente: '}<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(series.fuente || sourceName)}</a></figcaption>`;
      grid.append(card);
      charts.push({
        host: card.querySelector('.chart'), id,
        series: {
          data, label: title, freq, unit: series.unidad, transform: series.transformacion_y_calculo,
          source: series.fuente || sourceName, link: source === '#' ? '' : source,
        },
      });
    }
    redrawCharts();
  }

  function redrawCharts() {
    const engine = chartEngineFrame.contentWindow;
    const language = lang();
    for (const { host, id, series } of charts) engine.drawEurozoneSeries(host, id, series, language, visibleDates);
  }

  const engineReady = typeof chartEngineFrame.contentWindow?.drawEurozoneSeries === 'function'
    ? Promise.resolve()
    : new Promise(resolve => chartEngineFrame.addEventListener('load', resolve, { once: true }));
  Promise.all([
    fetch('drive_ingestion/snapshots/eurozone-eurostat-pilot.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
    fetch('drive_ingestion/snapshots/eurozone-national.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).catch(() => null),
    engineReady,
  ]).then(([eurozone, national]) => { snapshots.eurozone = eurozone; snapshots.national = national; render(); });
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(redrawCharts, 150); });
  document.querySelectorAll('[data-lang], #euro-country-nav button').forEach(button => button.addEventListener('click', () => setTimeout(render, 0)));
})();
