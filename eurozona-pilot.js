(() => {
  const section = document.getElementById('eurozone-pilot');
  if (!section) return;
  const status = document.getElementById('eurostat-pilot-status');
  const grid = document.getElementById('eurostat-pilot-grid');
  const dataDate = document.getElementById('eurozone-data-date');
  const copy = document.getElementById('country-placeholder-copy');
  const countryTitle = document.getElementById('euro-country-title');
  const countryPanel = section.parentElement;
  const rangeControl = document.getElementById('eurozone-chart-range');
  const chartEngineFrame = document.getElementById('chart-engine-frame');
  const panel = document.getElementById('eurozone-panel');
  const tabs = [...document.querySelectorAll('#euro-country-nav [role="tab"]')];
  const languageButtons = document.querySelectorAll('#langSeg [data-lang]');
  const refresh = document.getElementById('refreshBtn');
  const liveMessage = document.getElementById('liveMsg');
  const modelList = document.getElementById('model-list');
  const modelDetail = document.getElementById('model-milton');
  const modelFrame = document.getElementById('milton-frame');
  const modelsTab = tabs.find(tab => tab.dataset.country === 'models');
  const params = new URLSearchParams(location.search);
  let activeTab = location.hash === '#milton' ? modelsTab : tabs.find(tab => tab.dataset.country === params.get('country')) || tabs[0];
  const chartMetadata = {
    eurostat_gdp_qoq: { es: 'PIB real', en: 'Real GDP', unit: '% t/t' },
    eurostat_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
    eurostat_unemployment: { es: 'Tasa de paro', en: 'Unemployment rate' },
    france_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
    netherlands_hicp_yoy: { es: 'IPCA general', en: 'Headline HICP', unit: '% a/a' },
  };
  const frequencies = { Diaria: 'D', Semanal: 'W', Mensual: 'M', Trimestral: 'Q', Anual: 'A' };
  const snapshotFiles = { eurozone: 'eurozone-eurostat-pilot.json', national: 'eurozone-national.json' };
  const snapshots = {};
  const pendingSnapshots = new Set();
  const engineDocument = chartEngineFrame.contentDocument;
  let engineLoaded = typeof chartEngineFrame.contentWindow?.drawEurozoneSeries === 'function'
    || (engineDocument?.readyState === 'complete' && engineDocument.URL !== 'about:blank');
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
  const selectedCountry = () => activeTab.dataset.country;
  const snapshotKey = country => country === 'eurozone' ? country : 'national';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function renderNavigation() {
    const models = activeTab === modelsTab;
    const milton = models && location.hash === '#milton';
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === activeTab));
      tab.tabIndex = tab === activeTab ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', activeTab.id);
    countryPanel.hidden = models;
    countryTitle.textContent = activeTab.textContent;
    modelList.hidden = !models || milton;
    modelDetail.hidden = !milton;
    if (milton && !modelFrame.hasAttribute('src')) modelFrame.src = document.getElementById('open-milton').href;
    render();
  }

  function setLanguage(language) {
    document.documentElement.lang = language;
    document.querySelectorAll('[data-es][data-en]').forEach(element => { element.textContent = element.dataset[language]; });
    languageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === language)));
    document.title = document.querySelector('.mast h1').textContent;
    try {
      localStorage.setItem('mme-lang', language);
      const url = new URL(location.href);
      if (url.searchParams.has('lang') && url.searchParams.get('lang') !== language) {
        url.searchParams.set('lang', language);
        history.replaceState(null, '', url);
      }
    } catch {}
    renderNavigation();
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
    countryPanel.classList.remove('chart-view');
  }

  function showMessage(message) {
    grid.replaceChildren();
    rangeControl.replaceChildren();
    dataDate.hidden = true;
    status.hidden = false;
    status.textContent = message;
  }

  async function loadSnapshot(key, manual = false) {
    if (pendingSnapshots.has(key)) return;
    pendingSnapshots.add(key);
    refresh.disabled = true;
    if (manual) liveMessage.textContent = lang() === 'en' ? 'Checking for updated data…' : 'Buscando datos actualizados…';
    const previous = snapshots[key];
    let snapshot = null;
    try {
      const response = await fetch(`drive_ingestion/snapshots/${snapshotFiles[key]}`, { cache: 'no-store' });
      if (response.ok) snapshot = await response.json();
    } catch {}
    snapshots[key] = snapshot || (manual ? previous : null) || null;
    pendingSnapshots.delete(key);
    const active = selectedCountry();
    if (active === 'models' || snapshotKey(active) !== key) return;
    render();
    if (manual) {
      const en = lang() === 'en';
      const changed = !previous || snapshot?.origen?.actualizado_utc !== previous.origen?.actualizado_utc;
      liveMessage.textContent = !snapshot ? (en ? 'Could not refresh the data.' : 'No se pudieron actualizar los datos.')
        : changed ? (en ? 'New data loaded.' : 'Datos nuevos cargados.')
        : (en ? 'No new data.' : 'Sin datos nuevos.');
    }
  }

  function render() {
    charts = [];
    const selected = selectedCountry();
    const language = lang(), en = language === 'en';
    refresh.disabled = selected === 'models' || pendingSnapshots.has(snapshotKey(selected));
    copy.hidden = true;
    if (selected === 'models') return;
    section.hidden = false;
    countryPanel.classList.add('chart-view');
    const key = snapshotKey(selected);
    const snapshot = snapshots[key];
    if (snapshot === undefined || !engineLoaded) {
      if (snapshot === undefined) loadSnapshot(key);
      showMessage(en ? 'Loading data…' : 'Cargando datos…');
      return;
    }
    if (selected === 'eurozone') {
      if (!snapshot) {
        showMessage(en ? 'Could not load Eurostat data.' : 'No se pudieron cargar los datos de Eurostat.');
        return;
      }
      drawSnapshot(snapshot, 'Eurostat', activeTab.textContent, language);
      return;
    }
    const country = snapshot?.countries?.[selected];
    if (!country || country.status !== 'ok') { showUnavailable(selected, language); return; }
    drawSnapshot({ series: country.series, origen: snapshot.origen }, selected === 'france' ? 'INSEE' : 'CBS',
      activeTab.textContent, language);
  }

  function drawSnapshot(snapshot, sourceName, countryName, language) {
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
    status.hidden = true;
    const cards = document.createDocumentFragment();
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
      card.innerHTML = `${heading}<div class="legend"><span><i style="background:var(--s1)"></i>${escapeHtml(chartTitle)}</span></div><div class="chart"></div><figcaption class="src">${en ? 'Source: ' : 'Fuente: '}<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(series.fuente || sourceName)}</a></figcaption>`;
      cards.append(card);
      charts.push({
        host: card.querySelector('.chart'), id,
        series: {
          data, label: title, freq, unit: series.unidad, transform: series.transformacion_y_calculo,
          source: series.fuente || sourceName, link: source === '#' ? '' : source,
        },
      });
    }
    grid.replaceChildren(cards);
    drawPeriod(coverage, language);
  }

  function drawPeriod(coverage, language) {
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
        drawPeriod(dates ? { ...coverage, custom: dates } : coverage, language);
      },
    });
    redrawCharts();
  }

  function redrawCharts() {
    const engine = chartEngineFrame.contentWindow;
    const language = lang();
    for (const { host, id, series } of charts) engine.drawEurozoneSeries(host, id, series, language, visibleDates);
  }

  if (!engineLoaded) chartEngineFrame.addEventListener('load', () => { engineLoaded = true; render(); }, { once: true });
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(redrawCharts, 150); });
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      activeTab = tab;
      if (location.hash === '#milton' && tab !== modelsTab) history.replaceState(null, '', location.pathname + location.search);
      renderNavigation();
      window.scrollTo({ top: 0 });
    });
    tab.addEventListener('keydown', event => {
      const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!offset) return;
      event.preventDefault();
      const next = tabs[(index + offset + tabs.length) % tabs.length];
      next.click();
      next.focus({ preventScroll: true });
    });
  }
  document.getElementById('back-models').addEventListener('click', () => {
    history.pushState(null, '', location.pathname + location.search);
    renderNavigation();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#milton') activeTab = modelsTab;
    renderNavigation();
  });
  languageButtons.forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.lang)));
  refresh.addEventListener('click', () => loadSnapshot(snapshotKey(selectedCountry()), true));
  let savedLanguage;
  try { savedLanguage = localStorage.getItem('mme-lang'); } catch {}
  setLanguage((params.get('lang') || savedLanguage) === 'en' ? 'en' : 'es');
})();
