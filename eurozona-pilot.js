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
      if (snapshot === undefined) return;
      header.textContent = en ? 'Macroeconomic indicators · Eurostat pilot' : 'Indicadores macroeconómicos · piloto Eurostat';
      description.textContent = en ? 'Official series fetched from Eurostat API. This pilot is separate from the published dashboard data.' : 'Series oficiales descargadas del API de Eurostat. Este piloto aún no forma parte de los datos publicados del dashboard.';
      snapshotLink.href = 'drive_ingestion/snapshots/eurozone-eurostat-pilot.json';
      snapshotLink.textContent = en ? 'View JSON snapshot' : 'Ver snapshot JSON';
      if (!snapshot) {
        status.textContent = en ? 'Could not load Eurostat data.' : 'No se pudieron cargar los datos de Eurostat.';
        rangeControl.hidden = true;
        return;
      }
      drawSnapshot(snapshot, 'Eurostat', countryNames[selected][en ? 1 : 0], language);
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
    drawSnapshot({ series: country.series, origen: snapshots.national.origen }, selected === 'france' ? 'INSEE' : 'CBS', countryNames[selected][en ? 1 : 0], language);
  }

  function drawSnapshot(snapshot, sourceName, countryName, language) {
    const engine = chartEngineFrame.contentWindow;
    grid.replaceChildren();
    if (typeof engine?.drawEurozoneSeries !== 'function') {
      status.textContent = language === 'en' ? 'Could not load the charts.' : 'No se pudieron cargar las gráficas.';
      rangeControl.hidden = true;
      return;
    }
    const rows = Object.entries(snapshot.series || {});
    rangeControl.hidden = false;
    rangeControl.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.range === selectedRange)));
    for (const [id, series] of rows) {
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
      engine.drawEurozoneSeries(card.querySelector('.chart'), id, {
        data: (series.observaciones || []).filter(row => Array.isArray(row) && Number.isFinite(row[1])),
        label: title,
        freq,
        unit: series.unidad,
        transform: series.transformacion_y_calculo,
        source: series.fuente || sourceName,
        link: source === '#' ? '' : source,
      }, language, selectedRange);
    }
    status.textContent = language === 'en' ? `Loaded ${rows.length} series · snapshot ${snapshot.origen?.actualizado_utc || ''}` : `${rows.length} series cargadas · snapshot ${snapshot.origen?.actualizado_utc || ''}`;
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
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
  document.querySelectorAll('#eurozone-chart-range button').forEach(button => button.addEventListener('click', () => {
    selectedRange = button.dataset.range;
    render();
  }));
  document.querySelectorAll('[data-lang], #euro-country-nav button').forEach(button => button.addEventListener('click', () => setTimeout(render, 0)));
})();
