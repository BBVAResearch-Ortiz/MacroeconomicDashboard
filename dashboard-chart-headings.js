const DashboardChartHeadings = (() => {
  const frequencies = {
    es: { D: 'diaria', W: 'semanal', M: 'mensual', Q: 'trimestral', A: 'anual' },
    en: { D: 'daily', W: 'weekly', M: 'monthly', Q: 'quarterly', A: 'annual' },
  };
  const metrics = {
    es: { '% of GDP': '% del PIB', '% PIB': '% del PIB', 'Percentage points': 'pp' },
    en: {
      '% PIB': '% of GDP', '% del PIB': '% of GDP', '% a/a': '% y/y', '% t/t': '% q/q',
      pb: 'bp', 'M€': '€ million', 'mm€': '€ billion', 'miles €': '€ thousand', miles: 'thousands',
      Personas: 'people', 'Miles de personas': 'thousand people', 'Millones de TRY': 'TRY million',
      'Millones de USD': 'USD million', índice: 'index', saldo: 'balance of replies', 'Percentage points': 'pp',
    },
  };
  const publisherSuffix = /\s*\((?:Eurostat|INSEE|CBS|BEA|BLS|Fed|Federal Reserve|Census|DOL\s*\/\s*ETA|UMich|Chicago Fed|EIA|INE|BDDK|BRSA|TURKSTAT)\)$/i;
  const escape = value => String(value).replace(/[&<>"']/g, character => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  ));
  const distinct = values => [...new Set(values.filter(Boolean))];

  function subtitle(series, language, detail) {
    const units = metrics[language];
    const labels = frequencies[language];
    const unitList = distinct(series.map(({ unit }) => units[unit] ?? unit));
    const frequencyList = distinct(series.map(({ freq }) => labels[freq] ?? freq));
    const en = language === 'en';
    const unit = unitList.length > 1 ? (en ? 'Mixed units' : 'Unidades mixtas') : unitList[0];
    const frequency = frequencyList.length > 1 ? (en ? 'mixed frequency' : 'frecuencia mixta') : frequencyList[0];
    const fullMetadata = [unitList.join(' / '), frequencyList.join(' / ')].filter(Boolean).join(' · ');
    return {
      text: [unit, frequency].filter(Boolean).join(' · '),
      tooltip: [fullMetadata, detail].filter(Boolean).join('\n'),
    };
  }

  function render({ country, title, series, language, detail, heading = 'h3', headingClass = '' }) {
    const shortTitle = title.trim().replace(publisherSuffix, '').replace(/\s+·\s+/g, ', ');
    const prefix = `${country} · `;
    const { text, tooltip } = subtitle(series, language, detail);
    return `<div class="chart-heading"><${heading} class="${headingClass}" title="${escape(prefix + shortTitle)}"><span class="chart-country">${escape(prefix)}</span>${escape(shortTitle)}</${heading}>
      <div class="sub"${tooltip ? ` title="${escape(tooltip)}"` : ''}>${escape(text)}</div></div>`;
  }

  return { render };
})();
