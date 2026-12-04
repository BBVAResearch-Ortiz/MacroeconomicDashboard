const DashboardChartHeadings = (() => {
  const frequencies = {
    es: { D: 'diaria', W: 'semanal', M: 'mensual', Q: 'trimestral', A: 'anual' },
    en: { D: 'daily', W: 'weekly', M: 'monthly', Q: 'quarterly', A: 'annual' },
  };
  const metrics = {
    es: { '% of GDP': '% del PIB', '% PIB': '% del PIB', 'Percentage points': 'pp' },
    en: {
      '% PIB': '% of GDP', '% del PIB': '% of GDP', '% a/a': '% y/y', '% t/t': '% q/q', '% m/m': '% m/m',
      pb: 'bp', 'M€': '€ million', 'mm€': '€ billion', 'miles €': '€ thousand', miles: 'thousands',
      Personas: 'people', 'Miles de personas': 'thousand people', 'Millones de TRY': 'TRY million',
      'Millones de USD': 'USD million', índice: 'index', saldo: 'balance of replies', 'Percentage points': 'pp',
    },
  };
  const publisherSuffix = /\s*\((?:Eurostat|INSEE|CBS|BEA|BLS|Fed|Federal Reserve|Census|DOL\s*\/\s*ETA|UMich|Chicago Fed|EIA|INE|BDDK|BRSA|TURKSTAT)\)$/i;
  const escape = value => String(value).replace(/[&<>"']/g, character => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  ));
  const unique = values => [...new Set(values.filter(Boolean))].join(' / ');

  function subtitle(series, language) {
    const units = metrics[language];
    const labels = frequencies[language];
    return [
      unique(series.map(({ unit }) => units[unit] ?? unit)),
      unique(series.map(({ freq }) => labels[freq] ?? freq)),
    ].filter(Boolean).join(' · ');
  }

  function render({ country, title, series, language, detail, heading = 'h3', headingClass = '' }) {
    const shortTitle = title.trim().replace(publisherSuffix, '').replace(/\s+·\s+/g, ', ');
    const prefix = `${country} · `;
    const metadata = subtitle(series, language);
    return `<div class="chart-heading"><${heading} class="${headingClass}" title="${escape(prefix + shortTitle)}"><span class="chart-country">${escape(prefix)}</span>${escape(shortTitle)}</${heading}>
      <div class="sub"${detail ? ` title="${escape(detail)}"` : ''}>${escape(metadata)}</div></div>`;
  }

  return { render, subtitle };
})();
