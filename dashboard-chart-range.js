const DashboardChartRange = (() => {
  const presets = ['6m', '1a', '4a', 'todo'];
  const months = { '1m': 1, '3m': 3, '6m': 6, '1a': 12, '3a': 36, '4a': 48, '5a': 60, '10a': 120 };
  const monthLabels = {
    es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  };
  const timestamp = day => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +(day.slice(8, 10) || 1));
  const isoDay = value => new Date(value).toISOString().slice(0, 10);
  const todayInMadrid = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', dateStyle: 'short' }).format();
  const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && isoDay(timestamp(day)) === day;

  function hasObservations(coverage, start, end) {
    return coverage.histories.some(data => data.some(([day, value]) => day >= start && day <= end && Number.isFinite(value)));
  }

  function coverageOf(series, saved = {}) {
    const today = todayInMadrid();
    const histories = series.filter(item => item?.data?.length).map(item => item.data);
    const observed = ([day, value]) => day <= today && Number.isFinite(value);
    const first = histories.map(data => data.find(observed)?.[0]).filter(Boolean).sort()[0];
    const last = histories.map(data => data.findLast(observed)?.[0]).filter(Boolean).sort().at(-1);
    const coverage = { histories, first, last, today, custom: {} };
    if (first) {
      const start = validDay(saved.start) && saved.start > first ? saved.start : first;
      const end = validDay(saved.end) && saved.end < last ? saved.end : last;
      coverage.custom = start <= end && hasObservations(coverage, start, end) ? { start, end } : { start: first, end: last };
    }
    return coverage;
  }

  function presetStart(anchor, range) {
    if (!months[range]) return 0;
    const date = new Date(anchor);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() - months[range];
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Date.UTC(year, month, Math.min(date.getUTCDate(), daysInMonth));
  }

  function datesShown(coverage, selected) {
    const { first, last, custom } = coverage;
    return selected === 'custom' ? custom : {
      start: isoDay(Math.max(timestamp(first), presetStart(timestamp(last), selected))), end: last,
    };
  }

  function buttons(selected, { language, attribute = 'data-r', compact = false, choices = presets }) {
    const en = language === 'en';
    const names = { todo: en ? 'All' : 'Todo', '6m': en ? '6 months' : '6 meses',
      '1a': en ? '1 year' : '1 año', '3a': en ? '3 years' : '3 años', '4a': en ? '4 years' : '4 años' };
    return `<div class="seg" role="group" aria-label="${en ? 'Period' : 'Periodo'}">${choices.map(range => {
      const label = compact && range !== 'todo' ? (en ? range.replace('a', 'y') : range) : names[range];
      return `<button type="button" ${attribute}="${range}" aria-label="${names[range]}" aria-pressed="${selected === range}">${label}</button>`;
    }).join('')}</div>`;
  }

  function render(coverage, selected, { language, attribute, compact, showCoverage = true }) {
    const { first, last } = coverage || {};
    const en = language === 'en';
    if (!first) return `<p class="note">${en ? 'No dates available' : 'No hay fechas disponibles'}</p>`;
    const dates = datesShown(coverage, selected);
    const dayLabel = day => `${+day.slice(8, 10)} ${monthLabels[language][+day.slice(5, 7) - 1]} ${day.slice(0, 4)}`;
    const label = (start, end) => `${dayLabel(start)} – ${dayLabel(end)}`;
    const limits = `min="${first}" max="${last}" required`;
    return `<div class="chart-range">${showCoverage ? `<div class="date-coverage"><span><b>${en ? 'Shown' : 'En pantalla'}</b> ${label(dates.start, dates.end)}</span>
      <span>${en ? 'Data available' : 'Datos disponibles'} ${label(first, last)}</span></div>` : ''}
      <div class="period-controls">${buttons(selected, { language, attribute, compact })}
      <details class="chart-date-range"${selected === 'custom' ? ' data-custom' : ''}><summary>${en ? 'Choose dates' : 'Elegir fechas'}</summary>
      <form class="custom-range" novalidate><label>${en ? 'From' : 'Desde'} <input type="date" name="start" ${limits} value="${dates.start}"></label>
      <label>${en ? 'To' : 'Hasta'} <input type="date" name="end" ${limits} value="${dates.end}"></label>
      <p role="alert"></p></form></details></div></div>`;
  }

  function bind(root, { coverage, language, attribute = 'data-r', select }) {
    const en = language === 'en';
    root.querySelectorAll(`[${attribute}]`).forEach(button => button.addEventListener('click', () => {
      const range = button.getAttribute(attribute);
      select(range);
      root.querySelector(`[${attribute}="${range}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelectorAll('.custom-range').forEach(form => {
      function applyDates() {
        const start = form.elements.start.value;
        const end = form.elements.end.value;
        const error = form.querySelector('[role="alert"]');
        if (!validDay(start) || !validDay(end) || start > end) {
          error.textContent = en ? 'Enter two valid dates in chronological order.' : 'Introduce dos fechas válidas en orden cronológico.';
          return;
        }
        if (start < coverage.first || end > coverage.last) {
          error.textContent = en ? 'Choose dates within the available data range.' : 'Elige fechas dentro del intervalo disponible.';
          return;
        }
        if (!hasObservations(coverage, start, end)) {
          error.textContent = en ? 'There are no observations between those dates.' : 'No hay observaciones entre esas fechas.';
          return;
        }
        const active = root.ownerDocument.activeElement;
        const focusedField = form.contains(active) ? active.name : '';
        select('custom', { start, end });
        const picker = root.querySelector('.chart-date-range');
        if (!picker) return;
        picker.open = true;
        if (focusedField) picker.querySelector('.custom-range').elements[focusedField]?.focus({ preventScroll: true });
      }
      form.addEventListener('change', applyDates);
      form.addEventListener('submit', event => { event.preventDefault(); applyDates(); });
    });
  }

  return { presets, monthLabels, timestamp, isoDay, todayInMadrid, validDay, coverageOf, presetStart, datesShown, buttons, render, bind };
})();
