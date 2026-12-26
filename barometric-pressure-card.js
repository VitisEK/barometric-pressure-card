// /config/www/barometric-pressure-card.js
// Barometric Pressure Card – gauge + bands + Zambretti + SVG namespace & i18n + label overflow + dual sync
// Version 1.9.1 — FIX: template handler typo (`this._update`), robust needle mapping in dual mode (anchored to hPa),
//                thresholds definable in hPa OR inHg (threshold_unit + low_inhg/high_inhg), smart outer labels.

// --- Lit loader with CDN fallback ---
let Lit;
try { Lit = await import('lit'); }
catch { Lit = await import('https://cdn.jsdelivr.net/npm/lit@3/+esm'); }
const { LitElement, html, css, nothing, svg } = Lit; // svg for proper namespace

/* eslint-disable no-console */

// ---- Helpers ----
const fireEvent = (node, type, detail = {}, options = {}) => {
  const event = new Event(type, {
    bubbles: options?.bubbles ?? true, cancelable: options?.cancelable ?? false, composed: options?.composed ?? true,
  });
  event.detail = detail; node.dispatchEvent(event); return event;
};

const HPA_PER_INHG = 33.8638866667;
const toHpa = (value, unit) => {
  if (value == null || value === '' || Number.isNaN(Number(value))) return NaN;
  const v = Number(value);
  switch ((unit || '').toLowerCase()) {
    case 'hpa': case 'mbar': return v;
    case 'kpa': return v * 10;
    case 'mmhg': return v / 0.75006156;
    case 'inhg': return v * HPA_PER_INHG;
    default: return v;
  }
};
const fromHpa = (hpa, desired) => {
  switch ((desired || 'auto').toLowerCase()) {
    case 'hpa': case 'auto': case 'mbar': return hpa;
    case 'kpa': return hpa / 10;
    case 'mmhg': return hpa * 0.75006156;
    case 'inhg': return hpa / HPA_PER_INHG;
    default: return hpa;
  }
};
const unitLabel = (desired, original) => (!desired || desired === 'auto')
  ? (original || 'hPa') : (desired.toLowerCase()==='mbar'?'mbar':desired);
const trendIcon = (t) => (t === 'rising' ? '▲' : t === 'falling' ? '▼' : '■');

const slpStandard = (p_hpa, h_m) => (!Number.isFinite(p_hpa)||!Number.isFinite(h_m))?p_hpa: p_hpa/Math.pow(1-(h_m/44330),5.255);
const slpTempAdjusted = (p_hpa,h_m,t_c)=>{ if(!Number.isFinite(p_hpa)||!Number.isFinite(h_m)) return p_hpa; const T=Number.isFinite(t_c)?t_c+273.15:288.15; const L=0.0065,g=9.80665,R=287.05,expo=g/(R*L); return p_hpa*Math.pow(1-(L*h_m)/(T+L*h_m),-expo); };
const approxHpaOffsetForElevation = (h_m)=> (Number.isFinite(h_m)? h_m/8.3 : 0);

const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const parseRgb = (str)=>{const m=/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(str||'');return m?{r:+m[1],g:+m[2],b:+m[3]}:null;};
const luminance = (rgb)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(rgb.r)+0.7152*f(rgb.g)+0.0722*f(rgb.b);} ;

// ---- i18n ----
const I18N = {
  cs: {
    card_title: 'Barometrický tlak',
    current: 'Aktuálně',
    trend_rising: 'roste', trend_falling: 'klesá', trend_steady: 'stabilní',
    level_low: 'nízký', level_normal: 'normální', level_high: 'vysoký',
    thresholds: (lo,hi)=>`Prahy: ${lo}/${hi} hPa (MSL)`,
    entity_missing: (id)=>`Entita "${id}" nenalezena`,
    // forecast
    fc_storm: 'bouřkově / vytrvalý déšť',
    fc_improving_after_front: 'zlepšení po frontě',
    fc_rain_likely: 'déšť pravděpodobný',
    fc_showers_improving: 'přeháňky, zlepšení',
    fc_variable: 'proměnlivo',
    fc_improving: 'zlepšení, proměnlivo',
    fc_worsening_showers: 'zhoršení, přeháňky',
    fc_fine_sunny: 'pěkně / jasno',
    fc_slight_worsening: 'mírné zhoršení',
    fc_rather_fine: 'spíše pěkně',
    fc_still_fine: 'stále pěkně',
    fc_clear_stable: 'jasno / stabilní',
    // editor
    ed_lang: 'Jazyk',
    ed_threshold_unit: 'Jednotky prahů (LOW/HIGH)',
    ed_threshold_hint: 'Zadej buď hPa NEBO inHg; druhé se dopočítá.',
    ed_dual_sync: 'Sync inHg s hPa v dual režimu',
  },
  en: {
    card_title: 'Barometric Pressure',
    current: 'Current',
    trend_rising: 'rising', trend_falling: 'falling', trend_steady: 'steady',
    level_low: 'low', level_normal: 'normal', level_high: 'high',
    thresholds: (lo,hi)=>`Thresholds: ${lo}/${hi} hPa (MSL)`,
    entity_missing: (id)=>`Entity "${id}" not found`,
    // forecast
    fc_storm: 'stormy / steady rain',
    fc_improving_after_front: 'improving after front',
    fc_rain_likely: 'rain likely',
    fc_showers_improving: 'showers, improving',
    fc_variable: 'variable',
    fc_improving: 'improving, changeable',
    fc_worsening_showers: 'worsening, showers',
    fc_fine_sunny: 'fine / sunny',
    fc_slight_worsening: 'slight deterioration',
    fc_rather_fine: 'rather fine',
    fc_still_fine: 'still fine',
    fc_clear_stable: 'clear / stable',
    // editor
    ed_lang: 'Language',
    ed_threshold_unit: 'Threshold units (LOW/HIGH)',
    ed_threshold_hint: 'Enter either hPa OR inHg; the other is derived.',
    ed_dual_sync: 'Sync inHg with hPa in dual mode',
  },
  de: {
    card_title: 'Luftdruck',
    current: 'Aktuell',
    trend_rising: 'steigend', trend_falling: 'fallend', trend_steady: 'gleichbleibend',
    level_low: 'niedrig', level_normal: 'normal', level_high: 'hoch',
    thresholds: (lo,hi)=>`Schwellen: ${lo}/${hi} hPa (MSL)`,
    entity_missing: (id)=>`Entität "${id}" nicht gefunden`,
    // forecast
    fc_storm: 'stürmisch / Dauerregen',
    fc_improving_after_front: 'Besserung nach der Front',
    fc_rain_likely: 'Regen wahrscheinlich',
    fc_showers_improving: 'Schauer, Besserung',
    fc_variable: 'veränderlich',
    fc_improving: 'Besserung, wechselhaft',
    fc_worsening_showers: 'Verschlechterung, Schauer',
    fc_fine_sunny: 'schön / sonnig',
    fc_slight_worsening: 'leichte Verschlechterung',
    fc_rather_fine: 'überwiegend schön',
    fc_still_fine: 'weiterhin schön',
    fc_clear_stable: 'klar / beständig',
    // editor
    ed_lang: 'Sprache',
    ed_threshold_unit: 'Einheit der Schwellen (LOW/HIGH)',
    ed_threshold_hint: 'Gib entweder hPa ODER inHg ein; der andere Wert wird berechnet.',
    ed_dual_sync: 'inHg im Dual-Modus mit hPa abgleichen',
  }
};
function resolveLang(hass, config) {
  const want = ((config?.lang !== 'auto' && config?.lang) || hass?.locale?.language || hass?.language || (typeof navigator!=='undefined'&&navigator.language) || 'en')
    .toString().toLowerCase();
  const key = want.startsWith('cs') ? 'cs' : want.startsWith('de') ? 'de' : 'en';
  return I18N[key];
}

// ---- Wind helpers ----
function getWindBearingDeg(hass, ent) {
  if (!ent || !hass?.states[ent]) return undefined;
  const s = hass.states[ent]; const a = s.attributes || {};
  let d = Number.isFinite(+s.state) ? +s.state : Number(a.wind_bearing ?? a.bearing ?? a.wind_direction ?? a.direction);
  if (Number.isFinite(d)) return ((d%360)+360)%360;
  const txt=(s.state||a.direction||'').toString().toUpperCase();
  const map={N:0,NNE:22.5,NE:45,ENE:67.5,E:90,ESE:112.5,SE:135,SSE:157.5,S:180,SSW:202.5,SW:225,WSW:247.5,W:270,WNW:292.5,NW:315,NNW:337.5};
  return map[txt];
}

// ---- Forecasts ----
function forecastSimple(p_hpa, trend, L) {
  if (!Number.isFinite(p_hpa)) return { icon:'?', text:'n/a' };
  const t=(trend||'steady').toLowerCase();
  if (p_hpa < 995) return { icon:'☂', text: t==='rising' ? L.fc_improving_after_front : L.fc_storm };
  if (p_hpa < 1005) return { icon: t==='rising' ? '🌦' : '🌧', text: t==='rising' ? L.fc_showers_improving : L.fc_rain_likely };
  if (p_hpa < 1015) return { icon: t==='rising' ? '🌤' : (t==='falling'?'🌦':'☁'), text: t==='rising' ? L.fc_improving : (t==='falling'?L.fc_worsening_showers:L.fc_variable) };
  if (p_hpa < 1025) return { icon: t==='rising'?'☀':(t==='falling'?'🌤':'🌥'), text: t==='rising'?L.fc_fine_sunny:(t==='falling'?L.fc_slight_worsening:L.fc_rather_fine) };
  return { icon: t==='falling' ? '🌥' : '☀', text: t==='falling' ? L.fc_still_fine : L.fc_clear_stable };
}

// Zambretti (simplified)
function forecastZamberetti(p_hpa, trend, windDeg, hemisphere='north', season='auto', L=I18N.cs) {
  if (!Number.isFinite(p_hpa)) return { icon:'?', text:'n/a' };
  const t = (trend||'steady').toLowerCase();

  let cat;
  if (t === 'rising') {
    if (p_hpa < 1000) cat = 2; else if (p_hpa < 1010) cat = 3; else cat = 4;
  } else if (t === 'falling') {
    if (p_hpa < 995) cat = 0; else if (p_hpa < 1005) cat = 1; else if (p_hpa < 1015) cat = 2; else cat = 3;
  } else {
    if (p_hpa < 1000) cat = 1; else if (p_hpa < 1010) cat = 2; else if (p_hpa < 1020) cat = 3; else cat = 4;
  }

  const m = (new Date()).getMonth(); // 0-11
  let isSummer;
  if (season === 'summer') isSummer = true;
  else if (season === 'winter') isSummer = false;
  else isSummer = hemisphere==='south' ? (m>=9 || m<=2) : (m>=3 && m<=8);
  if (isSummer && t==='falling') cat = Math.max(0, cat - 1);

  if (Number.isFinite(windDeg)) {
    let d = windDeg;
    if (hemisphere === 'south') d = (d + 180) % 360;
    const wet = (d>=190 && d<=300);
    const dry = (d>=20 && d<=160);
    if (wet) cat = Math.max(0, cat - 1); else if (dry) cat = Math.min(4, cat + 1);
  }

  const table = [
    { icon:'☂', text: L.fc_storm },
    { icon:'🌧', text: L.fc_rain_likely },
    { icon:'🌦', text: L.fc_variable },
    { icon:'🌤', text: L.fc_rather_fine },
    { icon:'☀', text: L.fc_fine_sunny },
  ];
  return table[clamp(cat,0,4)];
}

class BarometricPressureCard extends LitElement {
  static get properties() { return { hass: {}, _config: {} }; }
  static getConfigElement() { return document.createElement('barometric-pressure-card-editor'); }
  static getStubConfig(hass, entities) {
    const pick = (entities || []).map((e)=>hass.states[e]).filter(Boolean)
      .find((s)=>['hpa','mbar','kpa','mmhg','inhg'].includes((s.attributes.unit_of_measurement||'').toLowerCase()));
    return { entity: pick?.entity_id || 'sensor.pressure' };
  }

  setConfig(config) {
    if (!config || !config.entity) throw new Error('Nastav prosím "entity".');
    this._config = {
      name: config.name,
      entity: config.entity,
      unit: config.unit || 'auto',
      decimals: Number.isFinite(config.decimals) ? config.decimals : 1,
      show_trend: config.show_trend !== false,
      trend_threshold_hpa: Number.isFinite(config.trend_threshold_hpa) ? config.trend_threshold_hpa : 0.4,

      // i18n
      lang: config.lang || 'auto',

      // thresholds (can be hPa OR inHg)
      threshold_unit: (config.threshold_unit || 'auto').toLowerCase(), // 'auto'|'hpa'|'inhg'
      low_hpa: Number.isFinite(config.low_hpa) ? config.low_hpa : 1005,
      high_hpa: Number.isFinite(config.high_hpa) ? config.high_hpa : 1025,
      low_inhg: Number.isFinite(config.low_inhg) ? config.low_inhg : undefined,
      high_inhg: Number.isFinite(config.high_inhg) ? config.high_inhg : undefined,

      // MSL normalization
      normalize_msl: config.normalize_msl !== false,
      temperature_entity: config.temperature_entity || null,
      show_level: config.show_level !== false,

      // Gauge
      show_gauge: config.show_gauge !== false,
      gauge_scale: (config.gauge_scale || 'dual').toLowerCase(), // 'dual'|'hpa'|'inhg'
      gauge_start_deg: Number.isFinite(config.gauge_start_deg) ? config.gauge_start_deg : -120,
      gauge_sweep_deg: Number.isFinite(config.gauge_sweep_deg) ? config.gauge_sweep_deg : 240,

      // size + label placement
      gauge_width: Number.isFinite(config.gauge_width) ? Number(config.gauge_width) : 320,
      gauge_height: Number.isFinite(config.gauge_height) ? Number(config.gauge_height) : 210,
      inhg_label_offset: Number.isFinite(config.inhg_label_offset) ? Number(config.inhg_label_offset) : 12,
      hpa_label_offset: Number.isFinite(config.hpa_label_offset) ? Number(config.hpa_label_offset) : 12,

      // SVG offsets (shift whole gauge)
      gauge_offset_x: Number.isFinite(config.gauge_offset_x) ? Number(config.gauge_offset_x) : 0,
      gauge_offset_y: Number.isFinite(config.gauge_offset_y) ? Number(config.gauge_offset_y) : 0,

      // Mapping ranges
      scale_hpa_min: Number.isFinite(config.scale_hpa_min) ? config.scale_hpa_min : 980,
      scale_hpa_max: Number.isFinite(config.scale_hpa_max) ? config.scale_hpa_max : 1040,
      scale_hpa_major: Number.isFinite(config.scale_hpa_major) ? config.scale_hpa_major : 10,
      scale_hpa_minor: Number.isFinite(config.scale_hpa_minor) ? config.scale_hpa_minor : 2,

      scale_inhg_min: Number.isFinite(config.scale_inhg_min) ? config.scale_inhg_min : 28,
      scale_inhg_max: Number.isFinite(config.scale_inhg_max) ? config.scale_inhg_max : 31,
      scale_inhg_major: Number.isFinite(config.scale_inhg_major) ? config.scale_inhg_major : 0.5,
      scale_inhg_minor: Number.isFinite(config.scale_inhg_minor) ? config.scale_inhg_minor : 0.1,

      // dual sync (align inHg ring with hPa min/max automatically)
      dual_sync: config.dual_sync !== false, // default true

      // Contrast & bands
      contrast_mode: config.contrast_mode || 'auto',
      show_range_arcs: config.show_range_arcs !== false,
      range_arc_width: Number.isFinite(config.range_arc_width) ? config.range_arc_width : 8,

      // Forecast
      show_forecast: config.show_forecast !== false,
      forecast_mode: (config.forecast_mode || 'zambretti').toLowerCase(), // 'zambretti' | 'simple'
      wind_entity: config.wind_entity || null,
      hemisphere: (config.hemisphere || 'north').toLowerCase(), // 'north'|'south'
      season_mode: (config.season_mode || 'auto').toLowerCase(), // 'auto'|'summer'|'winter'
    };
  }

  getCardSize() { return 3; }

  _tone() {
    const mode = (this._config.contrast_mode || 'auto').toLowerCase();
    if (mode === 'dark' || mode === 'light') return mode;
    try {
      const bg = getComputedStyle(this).getPropertyValue('--card-background-color')
        || getComputedStyle(this).getPropertyValue('--ha-card-background')
        || getComputedStyle(this).backgroundColor;
      const rgb = parseRgb(bg); if (!rgb) return 'dark';
      return luminance(rgb) < 0.4 ? 'dark' : 'light';
    } catch { return 'dark'; }
  }

  render() {
    if (!this.hass || !this._config) return nothing;
    const L = resolveLang(this.hass, this._config);

    const stateObj = this.hass.states[this._config.entity];
    if (!stateObj) {
      return html`<ha-card><div class="wrapper">
        <div class="header">${this._config.name || L.card_title}</div>
        <div class="value missing">${L.entity_missing(this._config.entity)}</div>
      </div></ha-card>`;
    }

    // values
    const raw = stateObj.state;
    const attrs = stateObj.attributes || {};
    const originalUnit = attrs.unit_of_measurement || 'hPa';
    const p_hpa = toHpa(raw, originalUnit);

    const elevation_m = this.hass?.config?.elevation ?? 0;
    let t_c = Number.isFinite(attrs.temperature) ? Number(attrs.temperature) : undefined;
    const tEntId = this._config.temperature_entity;
    if (tEntId && this.hass.states[tEntId]) {
      const tEnt = this.hass.states[tEntId]; const ta=tEnt.attributes||{};
      const tUnit = ta.unit_of_measurement || (tEnt.entity_id.startsWith('weather.') ? '°C' : null);
      const tVal = Number(tEnt.state ?? ta.temperature);
      if (Number.isFinite(tVal)) t_c = tUnit && tUnit.toLowerCase().includes('f') ? (tVal - 32) * (5/9) : tVal;
    }

    const normalized = this._config.normalize_msl !== false;
    const p_msl_hpa = normalized
      ? (Number.isFinite(t_c) ? slpTempAdjusted(p_hpa, elevation_m, t_c) : slpStandard(p_hpa, elevation_m))
      : p_hpa;

    const desired = this._config.unit || 'auto';
    const shownVal = fromHpa(p_msl_hpa, desired);
    const decimals = Math.max(0, Number(this._config.decimals) || 0);
    const labelUnit = unitLabel(desired, originalUnit);
    const formatted = Number.isFinite(shownVal) ? shownVal.toFixed(decimals) : '—';

    // thresholds (accept hPa or inHg)
    const thUnit = (this._config.threshold_unit || 'auto').toLowerCase();
    const haveInHg = Number.isFinite(this._config.low_inhg) && Number.isFinite(this._config.high_inhg);
    let baseLow = Number(this._config.low_hpa);
    let baseHigh = Number(this._config.high_hpa);
    if (thUnit === 'inhg' || ((!Number.isFinite(baseLow) || !Number.isFinite(baseHigh)) && haveInHg)) {
      baseLow = toHpa(this._config.low_inhg, 'inhg');
      baseHigh = toHpa(this._config.high_inhg, 'inhg');
    }

    // level
    let level = 'normal';
    if (normalized) {
      if (p_msl_hpa < baseLow) level = 'low'; else if (p_msl_hpa > baseHigh) level = 'high';
    } else {
      const shift = approxHpaOffsetForElevation(elevation_m);
      if (p_hpa < baseLow - shift) level = 'low'; else if (p_hpa > baseHigh - shift) level = 'high';
    }
    const levelText = level === 'low' ? L.level_low : level === 'high' ? L.level_high : L.level_normal;

    // trend
    let trend = (attrs.pressure_trend || attrs.trend || '').toString().toLowerCase();
    if (!['rising','falling','steady'].includes(trend)) {
      const lsKey = `bp-card:${this._config.entity}:last`;
      try {
        const last = JSON.parse(localStorage.getItem(lsKey) || 'null');
        if (last && typeof last.hpa === 'number') {
          const delta = p_hpa - last.hpa;
          const th = this._config.trend_threshold_hpa;
          trend = delta > th ? 'rising' : (delta < -th ? 'falling' : 'steady');
        }
        localStorage.setItem(lsKey, JSON.stringify({ hpa: p_hpa, ts: Date.now() }));
      } catch {/* ignore */}
      if (!trend) trend = 'steady';
    }

    // forecast
    let fc=null;
    if (this._config.show_forecast !== false) {
      if (this._config.forecast_mode === 'simple') {
        fc = forecastSimple(p_msl_hpa, trend, L);
      } else {
        const wd = (typeof getWindBearingDeg === 'function')
        ? getWindBearingDeg(this.hass, this._config.wind_entity)
        : undefined;
        fc = forecastZamberetti(p_msl_hpa, trend, wd, this._config.hemisphere, this._config.season_mode, L);
      }
    }

    const disp_hpa = p_msl_hpa;
    const tone = this._tone();

    return html`
      <ha-card class="level-border ${level}">
        <div class="grid">
          ${this._config.show_gauge ? html`<div class="gauge">${this._renderGaugeSvg(disp_hpa, baseLow, baseHigh, tone)}</div>` : nothing}

          <div class="right">
            <div class="header">${this._config.name || stateObj.attributes.friendly_name || L.card_title}</div>
            <div class="current-label">${L.current}</div>
            <div class="current-value">
              <span class="number">${formatted}</span>
              <span class="unit">${labelUnit}</span>
              ${normalized ? html`<span class="chip">MSL</span>` : nothing}
            </div>

            <div class="meta">
              ${this._config.show_trend ? html`
                <div class="trend" title=${trend}>
                  <span class="trend-icon ${trend}">${trendIcon(trend)}</span>
                  <span class="trend-label">${trend==='rising'?L.trend_rising:trend==='falling'?L.trend_falling:L.trend_steady}</span>
                </div>` : nothing}

              ${this._config.show_level
                ? html`<div class="level-chip ${level}" title="${L.thresholds(baseLow, baseHigh)}">${levelText}</div>`
                : nothing}

              ${fc ? html`<div class="forecast-chip" title="Zambretti">
                <span class="ico">${fc.icon}</span><span>${fc.text}</span>
              </div>` : nothing}
            </div>
          </div>
        </div>
      </ha-card>
    `;
  }

  // ------- Gauge (dual anchored to hPa; inHg ring auto-converted when dual_sync=true) -------
  _renderGaugeSvg(value_hpa, low_hpa, high_hpa, tone) {
    const c = this._config;

    const scaleMode = (c.gauge_scale || 'dual').toLowerCase();
    // Reference mapping units for the needle:
    //  - 'hpa' => map by hPa
    //  - 'inhg' => map by inHg
    //  - 'dual' => ALWAYS map by hPa (so inner & outer align perfectly)
    const refUnits = (scaleMode === 'inhg') ? 'inhg' : 'hpa';
    const refMin = (refUnits === 'hpa') ? c.scale_hpa_min : c.scale_inhg_min;
    const refMax = (refUnits === 'hpa') ? c.scale_hpa_max : c.scale_inhg_max;
    const valueMap = (refUnits === 'hpa') ? value_hpa : (value_hpa / HPA_PER_INHG);

    const start = c.gauge_start_deg ?? -120;
    const sweep = c.gauge_sweep_deg ?? 240;
    const ang = (val,min,max)=> start + ((clamp(val,min,max)-min)/(max-min))*sweep;
    const toRef = (hpa)=> (refUnits==='hpa' ? hpa : hpa / HPA_PER_INHG);

    const angle = ang(valueMap, refMin, refMax);

    // Base geometry (constant viewBox; width/height scale the whole gauge)
    const VBW=320, VBH=210; // viewBox
    const W = Number.isFinite(c.gauge_width) ? c.gauge_width : VBW;
    const H = Number.isFinite(c.gauge_height) ? c.gauge_height : VBH;

    // Desired shift of the whole gauge inside the SVG canvas
    const dx = Number.isFinite(c.gauge_offset_x) ? c.gauge_offset_x : 0;
    const dy = Number.isFinite(c.gauge_offset_y) ? c.gauge_offset_y : 0;

    const cx=120, cy=150, rOuter=105, rInner=76, rNeedle=78;

    // Colors
    const TICK  = tone==='dark' ? '#bdbdbd' : '#444444';
    const LABEL = TICK;
    const NEEDLE= tone==='dark' ? '#ffffff' : '#111111';
    const FACE  = tone==='dark' ? '#ffffff' : '#000000';

    const getVar = (name, fallback)=> (getComputedStyle(this).getPropertyValue(name)?.trim() || fallback);
    const COL_LOW   = getVar('--error-color',   '#c5221f');
    const COL_HIGH  = getVar('--success-color', '#1e8e3e');
    const COL_NORMAL= getVar('--secondary-text-color', tone==='dark'?'#9e9e9e':'#666666');

    // Ticks
    const ticks=[];
    const labelOffsetOuter = Math.max(0, Number(this._config.inhg_label_offset ?? 12));
    const labelOffsetInner = Math.max(0, Number(this._config.hpa_label_offset ?? 12));

    // pushTicks: domain units may differ; angle always computed in ref units (for perfect alignment)
    const pushTicks=(min,max,minor,major,r0,r1,labelFmt,labelPlacement,toRefUnits)=>{
      const steps=Math.max(1,Math.round((max-min)/minor));
      for(let i=0;i<=steps;i++){
        const v=+(min+i*minor).toFixed(6); if(v<min-1e-6||v>max+1e-6) continue;
        const isMajor=Math.abs(((v-min)/major)-Math.round((v-min)/major))<1e-6;
        const vRef = toRefUnits(v); // convert domain value to reference mapping units
        const a = ang(vRef, refMin, refMax);
        const aRad=(a-90)*Math.PI/180;
        const x0=cx+r0*Math.cos(aRad), y0=cy+r0*Math.sin(aRad);
        const x1=cx+(isMajor?r1:(r1-6))*Math.cos(aRad), y1=cy+(isMajor?r1:(r1-6))*Math.sin(aRad);
        const strokeW=isMajor?2:1, opacity=isMajor?1:0.9;

        let labelEl = nothing;
        if (isMajor) {
          const lr = labelPlacement==='outer' ? (rOuter + labelOffsetOuter) : (rInner - labelOffsetInner);
          const lx=cx+lr*Math.cos(aRad), ly=cy+lr*Math.sin(aRad);
          const ca = Math.cos(aRad), sa = Math.sin(aRad);
          const anchor = (ca > 0.6) ? 'end' : (ca < -0.6) ? 'start' : 'middle';
          const baseline = (sa > 0.6) ? 'text-after-edge' : (sa < -0.6) ? 'text-before-edge' : 'central';
          labelEl = svg`<text x="${lx}" y="${ly}" text-anchor="${anchor}" dominant-baseline="${baseline}"
            fill="${LABEL}" font-size="11" font-weight="600" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" opacity="0.98">${labelFmt(v)}</text>`;
        }

        ticks.push(svg`<g>
          <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" vector-effect="non-scaling-stroke"
                stroke="${TICK}" stroke-width="${strokeW}" opacity="${opacity}" />
          ${labelEl}
        </g>`);
      }
    };

    // In dual mode, keep inHg ticks strictly converted from hPa min/max (when dual_sync=true)
    const inhgMinDual = (this._config.dual_sync !== false)
      ? (this._config.scale_hpa_min / HPA_PER_INHG)
      : this._config.scale_inhg_min;
    const inhgMaxDual = (this._config.dual_sync !== false)
      ? (this._config.scale_hpa_max / HPA_PER_INHG)
      : this._config.scale_inhg_max;

    // Render ticks:
    // outer = inHg (when dual or inhg)
    if (scaleMode==='dual' || scaleMode==='inhg') {
      const min = (scaleMode==='dual') ? inhgMinDual : this._config.scale_inhg_min;
      const max = (scaleMode==='dual') ? inhgMaxDual : this._config.scale_inhg_max;
      pushTicks(min, max, this._config.scale_inhg_minor, this._config.scale_inhg_major,
        rOuter-2, rOuter-16, (v)=>v.toFixed(1), 'outer',
        (v)=> (refUnits==='hpa' ? v*HPA_PER_INHG : v));
    }
    // inner = hPa (when dual or hpa)
    if (scaleMode==='dual' || scaleMode==='hpa') {
      pushTicks(this._config.scale_hpa_min, this._config.scale_hpa_max, this._config.scale_hpa_minor, this._config.scale_hpa_major,
        rInner-2, rInner-16, (v)=>v.toFixed(0), 'inner',
        (v)=> (refUnits==='hpa' ? v : v/HPA_PER_INHG));
    }

    // Range arcs (by hPa scale, mapped into ref units for angles)
    const polar=(cx,cy,r,deg)=>{ const a=((deg-90)*Math.PI)/180; return [cx+r*Math.cos(a), cy+r*Math.sin(a)]; };
    const arcPath=(cx,cy,r,a1,a2)=>{const [x1,y1]=polar(cx,cy,r,a1);const [x2,y2]=polar(cx,cy,r,a2);const sweep=(a2>=a1)?1:0;const large=(Math.abs(a2-a1)%360)>180?1:0;return `M ${x1} ${y1} A ${r} ${r} 0 ${large} ${sweep} ${x2} ${y2}`;};
    const arcW=Math.max(4, Number(this._config.range_arc_width)||8);
    const hMin=this._config.scale_hpa_min,hMax=this._config.scale_hpa_max;
    const lo=Math.max(hMin,Math.min(low_hpa,hMax));
    const hi=Math.max(hMin,Math.min(high_hpa,hMax));
    const aLow1=ang(toRef(hMin), refMin, refMax);
    const aLow2=ang(toRef(lo),   refMin, refMax);
    const aNor1=ang(toRef(lo),   refMin, refMax);
    const aNor2=ang(toRef(hi),   refMin, refMax);
    const aHi1 =ang(toRef(hi),   refMin, refMax);
    const aHi2 =ang(toRef(hMax), refMin, refMax);

    // Needle
    const na=(angle-90)*Math.PI/180, nx=cx+rNeedle*Math.cos(na), ny=cy+rNeedle*Math.sin(na);

    return svg`<svg width="${W}" height="${H}" viewBox="0 0 ${VBW} ${VBH}">
      <g transform="translate(${dx} ${dy})">
        <circle cx="${cx}" cy="${cy}" r="${rOuter-20}" fill="${FACE}" opacity="0.08"></circle>

        ${this._config.show_range_arcs !== false ? svg`<g stroke-linecap="round" fill="none">
          <path d="${arcPath(cx,cy,rOuter-10,aLow1,aLow2)}"  stroke="${COL_LOW}"    stroke-width="${arcW}" opacity="0.28"></path>
          <path d="${arcPath(cx,cy,rOuter-10,aNor1,aNor2)}"  stroke="${COL_NORMAL}" stroke-width="${arcW}" opacity="0.28"></path>
          <path d="${arcPath(cx,cy,rOuter-10,aHi1,aHi2)}"    stroke="${COL_HIGH}"   stroke-width="${arcW}" opacity="0.28"></path>
        </g>` : nothing}

        <g>${ticks}</g>

        <g>
          <line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="${NEEDLE}" stroke-width="2" vector-effect="non-scaling-stroke"></line>
          <circle cx="${cx}" cy="${cy}" r="3" fill="${NEEDLE}"></circle>
        </g>
      </g>
    </svg>`;
  }

  _handleMoreInfo() {
    const ev=new Event('hass-more-info',{bubbles:true,composed:true}); ev.detail={entityId:this._config.entity}; this.dispatchEvent(ev);
  }

  static get styles() {
    return css`
      ha-card { padding: 16px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: center; }
      .right { display: grid; gap: 8px; }
      .header { font-weight: 600; opacity: 0.9; }
      .current-label { font-size: 0.75rem; letter-spacing: 0.08em; opacity: 0.7; }
      .current-value { display: flex; align-items: baseline; gap: 6px; font-variant-numeric: tabular-nums; flex-wrap: wrap; }
      .number { font-size: 1.8rem; line-height: 1.8rem; }
      .unit { font-size: 0.95rem; opacity: 0.8; }
      .chip { font-size: 0.7rem; padding: 2px 6px; border-radius: 8px; background: var(--chip-background, rgba(127,127,127,0.15)); }
      .meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
      .trend { display: flex; gap: 6px; align-items: center; opacity: 0.9; }
      .trend-icon.rising { color: var(--success-color, #1e8e3e); }
      .trend-icon.falling { color: var(--error-color, #c5221f); }
      .trend-icon.steady  { color: var(--secondary-text-color); }
      .level-chip { font-size: 0.75rem; padding: 2px 8px; border-radius: 999px; background: var(--ha-card-background, #1f1f1f);
        border: 1px solid var(--divider-color); text-transform: lowercase; opacity: 0.95; }
      .level-chip.low    { border-color: var(--error-color, #c5221f);   color: var(--error-color, #c5221f); }
      .level-chip.normal { border-color: var(--secondary-text-color);   color: var(--secondary-text-color); }
      .level-chip.high   { border-color: var(--success-color, #1e8e3e); color: var(--success-color, #1e8e3e); }
      .forecast-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8rem; padding: 2px 8px; border-radius: 999px;
        border: 1px dashed var(--divider-color); opacity: 0.95; }
      .forecast-chip .ico { font-size: 1rem; }
      .level-border { border-left: 4px solid transparent; }
      .level-border.low    { border-left-color: var(--error-color, #c5221f); }
      .level-border.normal { border-left-color: var(--secondary-text-color); }
      .level-border.high   { border-left-color: var(--success-color, #1e8e3e); }
      .gauge { display: flex; justify-content: center; }
      .value.missing { color: var(--error-color); }
      @media (max-width: 680px) { .grid { grid-template-columns: 1fr; } }
    `;
  }
}
if (!customElements.get('barometric-pressure-card')) customElements.define('barometric-pressure-card', BarometricPressureCard);

// ---- Editor ----
class BarometricPressureCardEditor extends LitElement {
  static get properties() { return { hass: {}, _config: {} }; }
  setConfig(config) { this._config = { ...config }; }
  render() {
    if (!this.hass) return nothing;
    const L = resolveLang(this.hass, this._config);
    const c=this._config||{};
    return html`
      <div class="form">
        <ha-entity-picker .hass=${this.hass} .value=${c.entity} label="Entita (sensor)" .includeDomains=${['sensor']} .required=${true} @value-changed=${(e)=>this._update('entity', e.detail.value)}></ha-entity-picker>
        <ha-textfield .value=${c.name||''} label="Název (volitelné)" @input=${(e)=>this._update('name', e.target.value)}></ha-textfield>

        <ha-select .value=${c.lang||'auto'} label="${L.ed_lang}" @selected=${(e)=>this._update('lang', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="auto">auto</mwc-list-item>
          <mwc-list-item value="cs">Čeština</mwc-list-item>
          <mwc-list-item value="en">English</mwc-list-item>
          <mwc-list-item value="de">Deutsch</mwc-list-item>
        </ha-select>

        <ha-select .value=${c.unit||'auto'} label="Jednotky zobrazení" @selected=${(e)=>this._update('unit', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="auto">auto (podle entity)</mwc-list-item>
          <mwc-list-item value="hPa">hPa</mwc-list-item>
          <mwc-list-item value="mmHg">mmHg</mwc-list-item>
          <mwc-list-item value="kPa">kPa</mwc-list-item>
          <mwc-list-item value="inHg">inHg</mwc-list-item>
        </ha-select>

        <ha-textfield type="number" .value=${String(Number.isFinite(c.decimals)?c.decimals:1)} label="Desetinná místa" @input=${(e)=>this._update('decimals', Number(e.target.value))}></ha-textfield>

        <div class="row"><ha-switch .checked=${c.show_trend!==false} @change=${(e)=>this._update('show_trend', e.target.checked)}></ha-switch><div class="label">Zobrazit trend</div></div>
        <ha-textfield type="number" step="0.1" .value=${String(Number.isFinite(c.trend_threshold_hpa)?c.trend_threshold_hpa:0.4)} label="Práh pro trend (hPa)" @input=${(e)=>this._update('trend_threshold_hpa', Number(e.target.value))}></ha-textfield>

        <div class="row"><ha-switch .checked=${c.normalize_msl!==false} @change=${(e)=>this._update('normalize_msl', e.target.checked)}></ha-switch><div class="label">Normalizovat na hladinu moře (MSL)</div></div>
        <ha-entity-picker .hass=${this.hass} .value=${c.temperature_entity||''} label="Teplota pro MSL (volitelné)" .includeDomains=${['sensor','weather']} @value-changed=${(e)=>this._update('temperature_entity', e.detail.value)}></ha-entity-picker>

        <ha-select .value=${(c.threshold_unit||'auto')} label="${L.ed_threshold_unit}" @selected=${(e)=>this._update('threshold_unit', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="auto">auto</mwc-list-item>
          <mwc-list-item value="hpa">hPa</mwc-list-item>
          <mwc-list-item value="inhg">inHg</mwc-list-item>
        </ha-select>
        <div class="hint">${L.ed_threshold_hint}</div>
        <div class="grid2">
          <ha-textfield type="number" .value=${String(Number.isFinite(c.low_hpa)?c.low_hpa:1005)} label="Práh nízký (hPa, MSL)" @input=${(e)=>this._update('low_hpa', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.high_hpa)?c.high_hpa:1025)} label="Práh vysoký (hPa, MSL)" @input=${(e)=>this._update('high_hpa', Number(e.target.value))}></ha-textfield>
        </div>
        <div class="grid2">
          <ha-textfield type="number" step="0.01" .value=${String(Number.isFinite(c.low_inhg)?c.low_inhg:'')} label="Práh nízký (inHg, MSL)" @input=${(e)=>this._update('low_inhg', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" step="0.01" .value=${String(Number.isFinite(c.high_inhg)?c.high_inhg:'')} label="Práh vysoký (inHg, MSL)" @input=${(e)=>this._update('high_inhg', Number(e.target.value))}></ha-textfield>
        </div>

        <div class="sep"></div>

        <div class="row"><ha-switch .checked=${c.show_gauge!==false} @change=${(e)=>this._update('show_gauge', e.target.checked)}></ha-switch><div class="label">Zobrazit číselník (gauge)</div></div>

        <ha-select .value=${(c.gauge_scale||'dual')} label="Měřítko číselníku" @selected=${(e)=>this._update('gauge_scale', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="dual">Dual (inHg + hPa)</mwc-list-item>
          <mwc-list-item value="hPa">hPa</mwc-list-item>
          <mwc-list-item value="inHg">inHg</mwc-list-item>
        </ha-select>
        <div class="row"><ha-switch .checked=${c.dual_sync!==false} @change=${(e)=>this._update('dual_sync', e.target.checked)}></ha-switch><div class="label">${L.ed_dual_sync}</div></div>

        <div class="grid2">
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_inhg_min)?c.scale_inhg_min:28)} label="inHg min" @input=${(e)=>this._update('scale_inhg_min', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_inhg_max)?c.scale_inhg_max:31)} label="inHg max" @input=${(e)=>this._update('scale_inhg_max', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" step="0.1" .value=${String(Number.isFinite(c.scale_inhg_major)?c.scale_inhg_major:0.5)} label="inHg hlavní krok" @input=${(e)=>this._update('scale_inhg_major', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" step="0.1" .value=${String(Number.isFinite(c.scale_inhg_minor)?c.scale_inhg_minor:0.1)} label="inHg jemný krok" @input=${(e)=>this._update('scale_inhg_minor', Number(e.target.value))}></ha-textfield>
        </div>

        <div class="grid2">
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_hpa_min)?c.scale_hpa_min:980)} label="hPa min" @input=${(e)=>this._update('scale_hpa_min', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_hpa_max)?c.scale_hpa_max:1040)} label="hPa max" @input=${(e)=>this._update('scale_hpa_max', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_hpa_major)?c.scale_hpa_major:10)} label="hPa hlavní krok" @input=${(e)=>this._update('scale_hpa_major', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.scale_hpa_minor)?c.scale_hpa_minor:2)} label="hPa jemný krok" @input=${(e)=>this._update('scale_hpa_minor', Number(e.target.value))}></ha-textfield>
        </div>

        <div class="sep"></div>

        <ha-select .value=${(c.contrast_mode||'auto')} label="Kontrast číselníku" @selected=${(e)=>this._update('contrast_mode', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="auto">auto</mwc-list-item>
          <mwc-list-item value="dark">tmavé pozadí (světlé rysky)</mwc-list-item>
          <mwc-list-item value="light">světlé pozadí (tmavé rysky)</mwc-list-item>
        </ha-select>

        <ha-select .value=${(c.show_range_arcs!==false?'on':'off')} label="Pásma (LOW/NORMAL/HIGH)" @selected=${(e)=>this._update('show_range_arcs', e.target.value==='on')} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="on">zapnuto</mwc-list-item>
          <mwc-list-item value="off">vypnuto</mwc-list-item>
        </ha-select>

        <ha-textfield type="number" .value=${String(Number.isFinite(c.range_arc_width)?c.range_arc_width:8)} label="Šířka pásma (px)" @input=${(e)=>this._update('range_arc_width', Number(e.target.value))}></ha-textfield>

        <div class="sep"></div>

        <!-- size + label offset controls -->
        <div class="grid2">
          <ha-textfield type="number" .value=${String(Number.isFinite(c.gauge_width)?c.gauge_width:320)} label="Šířka SVG (px)" @input=${(e)=>this._update('gauge_width', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.gauge_height)?c.gauge_height:210)} label="Výška SVG (px)" @input=${(e)=>this._update('gauge_height', Number(e.target.value))}></ha-textfield>
        </div>
        <ha-textfield type="number" .value=${String(Number.isFinite(c.inhg_label_offset)?c.inhg_label_offset:12)} label="Offset vnějších čísel inHg (px)" @input=${(e)=>this._update('inhg_label_offset', Number(e.target.value))}></ha-textfield>
        <ha-textfield type="number" .value=${String(Number.isFinite(c.hpa_label_offset)?c.hpa_label_offset:12)} label="Offset vnitřních čísel hPa (px)" @input=${(e)=>this._update('hpa_label_offset', Number(e.target.value))}></ha-textfield>

        <div class="grid2">
          <ha-textfield type="number" .value=${String(Number.isFinite(c.gauge_offset_x)?c.gauge_offset_x:0)} label="Posun SVG X (px)" @input=${(e)=>this._update('gauge_offset_x', Number(e.target.value))}></ha-textfield>
          <ha-textfield type="number" .value=${String(Number.isFinite(c.gauge_offset_y)?c.gauge_offset_y:0)} label="Posun SVG Y (px)" @input=${(e)=>this._update('gauge_offset_y', Number(e.target.value))}></ha-textfield>
        </div>

        <div class="sep"></div>

        <div class="row"><ha-switch .checked=${c.show_forecast!==false} @change=${(e)=>this._update('show_forecast', e.target.checked)}></ha-switch><div class="label">Zobrazit „předpověď“</div></div>
        <ha-select .value=${(c.forecast_mode||'zambretti')} label="Režim předpovědi" @selected=${(e)=>this._update('forecast_mode', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="zambretti">Zambretti (doporučeno)</mwc-list-item>
          <mwc-list-item value="simple">Jednoduchá heuristika</mwc-list-item>
        </ha-select>
        <ha-entity-picker .hass=${this.hass} .value=${c.wind_entity||''} label="Entita větru (volitelné)" .includeDomains=${['sensor','weather']} @value-changed=${(e)=>this._update('wind_entity', e.detail.value)}></ha-entity-picker>
        <ha-select .value=${(c.hemisphere||'north')} label="Polokoule" @selected=${(e)=>this._update('hemisphere', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="north">Severní</mwc-list-item><mwc-list-item value="south">Jižní</mwc-list-item>
        </ha-select>
        <ha-select .value=${(c.season_mode||'auto')} label="Sezóna" @selected=${(e)=>this._update('season_mode', e.target.value)} @closed=${(e)=>e.stopPropagation()}>
          <mwc-list-item value="auto">auto</mwc-list-item>
          <mwc-list-item value="summer">léto</mwc-list-item>
          <mwc-list-item value="winter">zima</mwc-list-item>
        </ha-select>
      </div>
    `;
  }
  _update(key,value){ this._config={...(this._config||{}),[key]:value}; fireEvent(this,'config-changed',{config:this._config}); }
  static get styles(){ return css`
    .form{display:grid;gap:12px}.row{display:flex;align-items:center;gap:12px}.label{font-size:.95rem;opacity:.9}
    .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.sep{height:1px;background:var(--divider-color);margin:6px 0;opacity:.5}
    .hint{font-size:0.8rem;opacity:0.75;margin-top:-6px}
  `;}
}
if (!customElements.get('barometric-pressure-card-editor')) customElements.define('barometric-pressure-card-editor', BarometricPressureCardEditor);

// ---- HACS / discovery metadata ----
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'barometric-pressure-card',
  name: 'Barometric Pressure Card',
  description: 'Barometrický tlak s MSL, trendem, pásmy, číselníkem (smart outer labels) + i18n (CS/EN).',
  preview: true,
});

// ---- Console banner ----
console.info(
  `%c BAROMETRIC-PRESSURE-CARD %c v1.9.1 %c Načteno`,
  'background:#0b8043;color:white;padding:2px 6px;border-radius:4px 0 0 4px;',
  'background:#e8f0fe;color:#174ea6;padding:2px 6px;',
  'background:#e6f4ea;color:#0b8043;padding:2px 6px;border-radius:0 4px 4px 0;'
);
