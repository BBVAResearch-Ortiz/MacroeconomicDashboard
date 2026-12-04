const DashboardChartNumbers = (() => {
  const scales = [
    { value: 1e12, en: 'T', es: 'B' },
    { value: 1e9, en: 'B', es: 'mil M' },
    { value: 1e6, en: 'M', es: 'M' },
    { value: 1e3, en: 'k', es: 'k' },
  ];
  const decimalPlaces = step => step.toFixed(10).replace(/0+$/, '').split('.')[1]?.length || 0;

  function compact(value, digits, language, step = 0) {
    if (!Number.isFinite(value)) return '–';
    const locale = language === 'en' ? 'en-GB' : 'es-ES';
    const scale = scales.find(item => Math.abs(value) >= item.value);
    if (!scale) {
      return value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }
    const increment = Number((step / scale.value).toPrecision(10));
    // Keep enough digits to tell adjacent ticks apart even on a narrow range.
    const precision = increment > 0
      ? Math.min(20, Math.max(decimalPlaces(increment), Math.ceil(-Math.log10(increment))))
      : 2;
    const number = (value / scale.value).toLocaleString(locale, { maximumFractionDigits: precision, useGrouping: false });
    return language === 'en' ? `${number}${scale.en}` : `${number} ${scale.es}`;
  }

  function axisLabels(ticks, language) {
    const step = Math.abs(ticks[1] - ticks[0]);
    const digits = decimalPlaces(step);
    return ticks.map(value => compact(value || 0, digits, language, step));
  }

  return { compact, axisLabels };
})();
