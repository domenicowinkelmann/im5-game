import { ADMIN, PRIVACY } from '../../shared/economy.js';
import { barList, figure, lineChart } from '../charts.js';
import { h } from '../dom.js';
import { countryName, formatDuration, formatNumber, formatPercent } from '../format.js';
import { DAY_OPTIONS, notesCard, page, pageHead, periodText, rangeControl, readRange, seriesTable } from './common.js';

function delta(metric) {
  const c = metric.change;
  if (c == null) {
    return h('span', { class: 'delta delta-flat', text: metric.previous ? 'Vorperiode ohne Vergleichswert' : 'Keine Daten in der Vorperiode' });
  }
  const rounded = Math.round(c * 100);
  const kind = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
  return h('span', { class: `delta delta-${kind}` },
    h('span', { text: `${sign}${formatPercent(Math.abs(c), 0)}` }),
    h('span', { class: 'delta-ref', text: ' ggü. Vorperiode' }));
}

function glanceTile({ label, value, metric, sub }) {
  return h('div', { class: 'glance-tile' },
    h('span', { class: 'glance-label', text: label }),
    h('strong', { class: 'glance-value', text: value }),
    delta(metric),
    sub ? h('span', { class: 'glance-sub', text: sub }) : null);
}

function glance(g) {
  return h('section', { class: 'glance', 'aria-label': 'Auf einen Blick' },
    glanceTile({
      label: 'Aktive Spieler',
      value: formatNumber(g.activePlayers.value),
      metric: g.activePlayers,
      sub: `Vorperiode ${formatNumber(g.activePlayers.previous)}`,
    }),
    glanceTile({
      label: 'Neue Spieler',
      value: formatNumber(g.newPlayers.value),
      metric: g.newPlayers,
      sub: `Vorperiode ${formatNumber(g.newPlayers.previous)}`,
    }),
    glanceTile({
      label: 'Registrierungen',
      value: formatNumber(g.signups.value),
      metric: g.signups,
      sub: g.signups.share == null ? `Vorperiode ${formatNumber(g.signups.previous)}` : `${formatPercent(g.signups.share)} der neuen Spieler`,
    }),
    glanceTile({
      label: 'Spielzeit pro Spieler',
      value: formatDuration(g.playSecondsPerPlayer.value),
      metric: g.playSecondsPerPlayer,
      sub: `Vorperiode ${formatDuration(g.playSecondsPerPlayer.previous)}`,
    }));
}

function fact(label, value, hint) {
  return h('li', {},
    h('span', { class: 'fact-label' }, h('span', { text: label }), hint ? h('small', { text: hint }) : null),
    h('span', { class: 'fact-value', text: value }));
}

function panel(title, sub, link, ...children) {
  return h('section', { class: 'card panel' },
    h('header', { class: 'figure-head' },
      h('div', {}, h('h2', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null),
      link ? h('a', { class: 'more', href: link.href, text: link.text }) : null),
    ...children);
}

const channelLabel = (value) => (value == null ? 'Direkt oder unbekannt' : String(value));

function marketing(hl) {
  const few = hl.audiencePlayers < PRIVACY.minGroupSize;
  const items = hl.channels.map((c) => ({
    label: channelLabel(c.value),
    value: c.share,
    valueLabel: `${formatNumber(c.players)} Spieler`,
    muted: c.value == null,
  }));
  const campaign = hl.campaigns[0] ?? hl.sources[0] ?? null;
  return panel('Herkunft und Publikum', `${formatNumber(hl.audiencePlayers)} Spieler mit Statistik-Einwilligung`,
    { href: '#/audience', text: 'Publikum' },
    h('p', { class: 'panel-label', text: 'Woher die Spieler kommen' }),
    barList({
      items,
      format: (v) => formatPercent(v, 0),
      label: 'Herkunft',
      empty: few ? `Weniger als ${PRIVACY.minGroupSize} Spieler mit Einwilligung` : 'Keine Herkunft erreicht die Mindestgrösse',
    }),
    h('ul', { class: 'fact-list' },
      fact('Mobil', formatPercent(hl.mobileShare, 0), 'Anteil Smartphones'),
      fact('Wichtigstes Land', hl.topCountry ? countryName(hl.topCountry.value) : '–',
        hl.topCountry ? `${formatPercent(hl.topCountry.share, 0)} der Spieler` : null),
      fact('Stärkste Kampagne', campaign ? String(campaign.value) : '–',
        campaign ? `${formatPercent(campaign.share, 0)} der Spieler` : 'aus UTM-Parametern im Link')));
}

function retentionHint(hl) {
  return `Kohorten der letzten ${hl.retention.weeks} ${hl.retention.weeks === 1 ? 'Woche' : 'Wochen'}`;
}

function bindung(hl, k) {
  const [d1, d7] = ADMIN.retentionDays;
  return panel('Bindung und Werbung', null, { href: '#/engagement', text: 'Werbung' },
    h('ul', { class: 'fact-list' },
      fact(`Retention Tag ${d1}`, formatPercent(hl.retention[`d${d1}`], 0), retentionHint(hl)),
      fact(`Retention Tag ${d7}`, formatPercent(hl.retention[`d${d7}`], 0), retentionHint(hl)),
      fact('Ø Session', formatDuration(k.avgSessionSeconds), `aus ${formatNumber(k.sessionsMeasured)} Sessions mit Einwilligung`),
      fact('Runs pro Spieler', formatNumber(hl.runsPerPlayer, 1), 'aktive Spieler im Zeitraum'),
      fact('Interstitials pro Spieler', hl.interstitialsPerPlayer == null ? '–' : formatNumber(hl.interstitialsPerPlayer, 2),
        hl.interstitialsPerPlayer == null ? 'Zeitraum länger als die Aufbewahrung' : `${formatNumber(k.interstitials)} gezeigt`),
      fact('Verdopplungsquote', formatPercent(hl.doubleRate), 'Runs mit Rewarded Ad, gesamthaft'),
      fact('Erinnerung führt zu Signup', formatPercent(k.nudgeSignupRate), `${formatNumber(k.nudgeSignups)} Registrierungen innert 24 Stunden`),
      fact('Slot-Spins', formatNumber(hl.spins), `Ø ${formatNumber(hl.spinsPerPlayer, 1)} pro Spieler, gesamthaft`)));
}

export async function render(ctx) {
  const days = readRange(ctx, 'days', ADMIN.days.overview, ADMIN.days.max);
  const data = await ctx.api.overview(days);
  const x = data.series.map((r) => r.day);
  const col = (key) => data.series.map((r) => r[key]);
  const series = [
    { label: 'Aktive', values: col('activePlayers'), slot: 1 },
    { label: 'Neue', values: col('newPlayers'), slot: 2 },
    { label: 'Signups', values: col('signups'), slot: 3 },
  ];

  return page(
    pageHead('Übersicht', periodText(data), rangeControl(ctx, { key: 'days', value: days, options: DAY_OPTIONS, max: ADMIN.days.max, unit: 'Tage' })),
    glance(data.glance),
    figure({
      title: 'Spieler pro Tag',
      subtitle: 'Aktive, neue und registrierte Spieler',
      wide: true,
      legendItems: series,
      chart: lineChart({ x, series, height: 320, label: 'Spieler pro Tag' }),
      table: () => seriesTable(x, series),
    }),
    h('div', { class: 'grid' }, marketing(data.highlights), bindung(data.highlights, data.kpis)),
    notesCard(data.notes, 'Hinweise zu den Zahlen'),
  );
}
