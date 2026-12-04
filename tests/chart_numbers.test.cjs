const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'dashboard-chart-numbers.js'), 'utf8');
const { axisLabels } = vm.runInNewContext(`${source}\nDashboardChartNumbers;`);

test('axes abbreviate large positive and negative values using the dashboard language', () => {
  assert.deepEqual(Array.from(axisLabels([1650000, 1700000, 1750000], 'en')), ['1.65M', '1.7M', '1.75M']);
  assert.deepEqual(Array.from(axisLabels([-1850000, -1800000, -1750000], 'es')), ['-1,85\u00a0M', '-1,8\u00a0M', '-1,75\u00a0M']);
  assert.deepEqual(Array.from(axisLabels([0, 1000, 2000], 'en')), ['0', '1k', '2k']);
  assert.deepEqual(Array.from(axisLabels([1e9, 2e9], 'es')), ['1\u00a0mil M', '2\u00a0mil M']);
});

test('axis formatting preserves distinctions between nearby ticks and small decimals', () => {
  assert.deepEqual(Array.from(axisLabels([1000000, 1000050, 1000100], 'en')), ['1M', '1.00005M', '1.0001M']);
  assert.deepEqual(Array.from(axisLabels([0.025, 0.05, 0.075], 'en')), ['0.025', '0.050', '0.075']);
});
