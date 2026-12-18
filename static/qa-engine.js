/* QA rules ported from supplied Annotation_Error_Checker_BRYCEN BPO 3D_v36.
   v36 position rules restored verbatim; annotation point-count rule remains separate. */
const QA = (() => {
  const OVERLAP_SAME_CLASS = true; // Cặp thường chỉ cùng Class; OCC luôn kiểm tra chéo Class.
  const OVERLAP_MIN_RATIO = 0.50; // Thể tích giao / thể tích khung nhỏ hơn.
  const OVERLAP_OCC_ALLOWED = new Set(['Car','Truck','Police_Car','Ambulance','Fire_Engine','Other_Emergency']);
  const TL = ['Traffic_light'];
  const G1 = ['Pole','Traffic_cone','Cushion_drum','Cart','Stroller','Other_luggage','Other_dynamic_regulation','Other_micromobility','Vehicle_circumscribing'];
  const G2 = ['Animal','Other_class'], BAR = ['Bar'], OCC = [...G1, ...G2, ...BAR];
  const SIGN = ['Sign_speed_limit','Sign_speed_limit_min','Sign_RC_no_overtaking','Sign_no_entry','Sign_BLC_dedicated_road_car','Sign_dia_road_works','Sign_dia_school_zone','Sign_dia_traffic_light','Sign_emergency_parking','Sign_emergency_parking_call','Sign_wrong_way','Sign_pedestrian_crossing','Sign_yield','Sign_stop','Sign_unknown'];
  const SPD = ['Sign_speed_limit','Sign_speed_limit_min'];
  const EMG = ['Police_Car','Ambulance','Fire_Engine','Police_Motorcycle'];
  const WINK = ['Car','Truck','Trailer','Bus','Carrier_truck','Other_vehicle','Construction_vehicle','School_bus','Special_vehicle','Traffic_management_car','Traffic_management_truck','Police_Car','Ambulance','Fire_Engine'];
  const LWH = [...TL, ...G1, ...G2, ...SIGN];
  const P_CLS = [...TL, ...SIGN, 'Pole','Cushion_drum','Traffic_cone', ...BAR, 'Vehicle_circumscribing'];
  const OCC_EX = ['Pole','Cushion_drum','Traffic_cone','Bar','Other_dynamic_regulation','Other_class'];
  const R_CLS = [...TL, ...OCC.filter(c => !OCC_EX.includes(c)), ...SIGN, ...EMG];
  const T1 = 70, T2 = 100, R_TH = 0.25, R_TOL = 0.2, TAU = 2 * Math.PI;
  const SIGN_DEF = { electric_sign: 1, Unique: 2, Signboard: 1, Exact_match: 1, Variable: 2 };
  const SIGN_REQ = Object.keys(SIGN_DEF);
  const TYPE_N = { Traffic_light: 1, Tramway_signal: 2, Bus_priority_signal: 3, Railroad_crossing_signal: 4, Toll_plaza_traffic_light: 5, Pedestrian_crosswalk_signal: 6, Railway_signal: 7, Analogues: 8 };
  const TYPE_I = Object.fromEntries(Object.entries(TYPE_N).map(([k, v]) => [v, k]));
  const SHP = ['Main','Left','Up','Right','Down','Left_up','Right_up','Left_down','Right_down','Left and up','Right and up','Left and down','Rigth and down','Left U','Right U','+','x','Other','Unknown'];
  const COL = ['Green','Yellow','Red','Others','Unknown'];
  const ATTRS = ['winker_continuously','Emergency_lights','speed','electric_sign','Unique','Signboard','Exact_match','Variable','Overridable','on_road'];
  for (let i = 1; i <= 5; i++) ATTRS.push('light_shape_' + i, 'light_color_' + i, 'Blinking_' + i);

  /* ---------- helpers ---------- */
  const clean = v => String(v == null ? '' : v).replace(/[\u200b\ufeff]/g, '').replace(/\u2212/g, '-').trim();
  const isNumStr = s => /^-?\d+(\.\d+)?$/.test(s);
  const num = v => { if (typeof v === 'number') return v; const s = clean(v); return isNumStr(s) ? Number(s) : NaN; };
  const ci = v => { if (v == null) return -1; const m = clean(v).match(/-?\d+/); return m ? parseInt(m[0], 10) : -1; };
  const normType = v => { const s = clean(v); if (s === '' || s === '-1') return -1; if (isNumStr(s)) return Math.trunc(Number(s)); const key=Object.keys(TYPE_N).find(k=>k.toLowerCase()===s.toLowerCase()); return key ? TYPE_N[key] : -1; };
  const typeName = v => { const s = clean(v); if (s === '' || s === '-1') return 'None'; if (isNumStr(s)) { const n = Math.trunc(Number(s)); return TYPE_I[n] || String(n); } return s; };
  const nm = (a, v) => {
    const n = parseInt(v, 10); if (isNaN(n)) return String(v); if (n === -1) return 'None';
    if (a.startsWith('Type')) return TYPE_I[n] || String(n);
    if (a.startsWith('light_shape')) return SHP[n - 1] || String(n);
    if (a.startsWith('light_color')) return COL[n - 1] || String(n);
    if (a.startsWith('Blinking')) return ({ 0: 'Off', 1: 'Blinking' })[n] || String(n);
    return String(n);
  };
  const rnd = (v, n) => Number(Number(v).toFixed(n));
  const mod = (a, m) => ((a % m) + m) % m;
  const normYaw = r => mod(r + Math.PI, TAU) - Math.PI;
  const angDiff = (a, b) => { const d = mod(b - a, TAU); return d > Math.PI ? TAU - d : d; };
  const angSigned = (a, b) => { const d = mod(b - a, TAU); return d > Math.PI ? d - TAU : d; };
  const isCont = rs => { if (rs.length < 3) return false; let t = 0; for (let i = 1; i < rs.length; i++) t += angSigned(rs[i - 1], rs[i]); return Math.abs(t) >= TAU - R_TOL; };
  const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number') ? a - b : String(a).localeCompare(String(b));
  const sortBy = (rows, keys) => rows.sort((a, b) => { for (const k of keys) { const c = cmp(a[k], b[k]); if (c) return c; } return 0; });
  const groupBy = (rows, k) => { const m = new Map(); rows.forEach(r => { let g = m.get(r[k]); if (!g) m.set(r[k], g = []); g.push(r); }); return [...m.entries()].sort((a, b) => cmp(a[0], b[0])); };
  const byFrame = g => g.slice().sort((a, b) => cmp(a.Frame, b.Frame));
  const minCorner = r => {
    const hl = r.L / 2, hw = r.W / 2, hh = r.H / 2, c = Math.cos(r.R), s = Math.sin(r.R); let m = Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * hl, cy = sy * hw;
      const d = Math.hypot(r.X + cx * c - cy * s, r.Y + cx * s + cy * c, r.Z + sz * hh);
      if (d < m) m = d;
    }
    return m;
  };
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCSV = rows => {
    const cs = new Set(); rows.forEach(r => Object.keys(r).forEach(k => cs.add(k)));
    const cols = [...cs];
    return cols.join(',') + '\n' + rows.map(r => cols.map(c => csvCell(r[c])).join(',')).join('\n');
  };

  /* ---------- JSON → rows (convert_to_kitti_format) ---------- */
  const pv = v => { if (v == null || String(v).trim() === '') return '-1'; const m = String(v).match(/^(\d+)/); return m ? m[1] : String(v); };
  const cvn = s => /^-?\d+$/.test(s) ? Number(s) : s;
  function toRows(jo, fname, out) {
    const fr = fname.replace(/\.[^.]*$/, '').replace('_rgb', '');
    const Frame = /^\d+$/.test(fr) ? Number(fr) : fr;
    for (const o of jo.instances || []) {
      const ct = o.contour, d = ct.size3D, l = ct.center3D;
      const r = { _tn: String(o.trackName), Frame, Class: o.className != null ? o.className : o.modelClass,
        H: rnd(d.z, 2), W: rnd(d.y, 2), L: rnd(d.x, 2), X: rnd(l.x, 4), Y: rnd(l.y, 4), Z: rnd(l.z, 4),
        R: rnd(normYaw(ct.rotation3D.z), 2), P: num(ct.pointN != null ? ct.pointN : -1) };
      ATTRS.forEach(a => r[a] = -1);
      for (let i = 1; i <= 5; i++) r['Type_' + i] = -1;
      for (const cv of o.classValues || []) {
        const n = cv.name || ''; let v = cv.value;
        if (v == null || String(v).trim() === '') v = '-1';
        if (/^Type_[1-5]$/.test(n)) { const s = clean(v) || '-1'; r[n] = isNumStr(s) ? cvn(pv(s)) : s; }
        else if (ATTRS.includes(n)) r[n] = cvn(pv(v));
      }
      out.push(r);
    }
  }
  /* process_txt_file: track_id chữ → số mới không trùng */
  function mapIds(rows) {
    const isN = s => /^\d+$/.test(s);
    const used = new Set(rows.filter(r => isN(r._tn)).map(r => Number(r._tn)));
    const map = new Map(); let next = 1;
    rows.forEach(r => { if (!isN(r._tn) && !map.has(r._tn)) { while (used.has(next)) next++; map.set(r._tn, next); used.add(next); next++; } });
    rows.forEach(r => { r.ID = isN(r._tn) ? Number(r._tn) : map.get(r._tn); });
  }

  /* ---------- 12 bước kiểm tra → [[tên_file.csv, rows], ...] ---------- */
  function runChecks(all, frameSequence = []) {
    const TS = new Set([...TL, ...OCC, ...SIGN, ...EMG, ...WINK]);
    const df = all.filter(r => TS.has(String(r.Class).trim()));
    const out = [], add = (n, rows) => { if (rows.length) out.push([n, rows]); };
    const tf = new Map([...new Set([...frameSequence, ...all.map(r => r.Frame)])].sort(cmp).map((f, i) => [f, i + 1]));
    df.forEach(r => { r.Class = String(r.Class).trim(); r.TF = tf.get(r.Frame); });
    const base = (r, x) => ({ Frame: r.Frame, 'Tool Frame': r.TF, ID: r.ID, Class: r.Class, ...x });
    const xyz = r => ({ X: r.X, Y: r.Y, Z: r.Z });
    const inCls = l => df.filter(r => l.includes(r.Class));
    const byId = groupBy(df, 'ID');
    const idsOf = l => byId.filter(([, g]) => l.includes(g[0].Class));

    // 1. L/W/H: chỉ xuất frame có THAY ĐỔI so với frame liền trước (v30; không xuất frame đầu, bỏ qua ID chỉ có 1 frame)
    { const rows = [];
      LWH.forEach(c => groupBy(df.filter(r => r.Class === c), 'ID').forEach(([, g0]) => {
        const g = byFrame(g0); if (g.length <= 1) return;
        for (let i = 1; i < g.length; i++) {
          const r = g[i], p = g[i - 1], lc = r.L !== p.L, wc = r.W !== p.W, hc = r.H !== p.H;
          if (!(lc || wc || hc)) continue;
          const ch = []; if (lc) ch.push(`L: ${p.L} > ${r.L}`); if (wc) ch.push(`W: ${p.W} > ${r.W}`); if (hc) ch.push(`H: ${p.H} > ${r.H}`);
          rows.push({ ...base(r, { ...xyz(r), L: r.L, W: r.W, H: r.H }), L_From: lc ? p.L : '', W_From: wc ? p.W : '', H_From: hc ? p.H : '', Issue: ch.join('; ') });
        }
      }));
      add('invalid_lwh.csv', sortBy(rows, ['Class', 'ID', 'Frame'])); }

    // 2-3. Vị trí 70m / 100m (theo góc box)
    [['invalid_position_70m.csv', OCC, T1], ['invalid_position_100m.csv', [...TL, ...SIGN], T2]].forEach(([n, l, th]) => {
      const rows = []; inCls(l).forEach(r => { const m = minCorner(r); if (m > th) rows.push({ ...base(r, xyz(r)), Min_Corner_Distance: rnd(m, 4) }); });
      add(n, sortBy(rows, ['Class', 'ID', 'Frame']));
    });

    // Point count is verified separately from actual PCD, not annotation pointN.

    // 5. Thuộc tính theo class
    { const rg = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
      const TLr = {}; for (let i = 1; i <= 5; i++) { TLr['Type_' + i] = [-1, ...rg(1, 8)]; TLr['light_color_' + i] = [-1, ...rg(1, 5)]; TLr['light_shape_' + i] = [-1, ...rg(1, 19)]; TLr['Blinking_' + i] = [-1, 0, 1]; }
      const sg = { electric_sign: [1, 2, 3, 4], Unique: [1, 2], Signboard: [1, 2], Exact_match: [1, 2], Variable: [1, 2] };
      const RULES = [[WINK, { winker_continuously: [0, 1, 2, 3] }], [SPD, { speed: rg(1, 12).map(x => x * 10), ...sg }], [SIGN, sg], [G2, { Overridable: [1, 2] }], [BAR, { Overridable: [1, 2], on_road: [1, 2] }], [TL, TLr]];
      const flat = {}; RULES.forEach(([cl, ru]) => cl.forEach(c => { flat[c] = Object.assign({}, ru, flat[c] || {}); }));
      const SKIP = new Set([...SIGN_REQ, 'speed']);
      for (const [cls, ru] of Object.entries(flat)) {
        const rs = df.filter(r => r.Class === cls); if (!rs.length) continue;
        for (const [at, ok] of Object.entries(ru)) {
          const isT = cls === 'Traffic_light' && at.startsWith('Type_');
          const bad = rs.filter(r => { const v = isT ? normType(r[at]) : num(r[at]); if (ok.includes(v)) return false; return !(SIGN.includes(cls) && SKIP.has(at) && v === -1); });
          add(`invalid_${cls}_${at}.csv`, bad.map(r => base(r, { [at]: at.startsWith('Type_') ? typeName(r[at]) : r[at] })));
        }
      }
      G1.forEach(c => add(`invalid_${c}_overridable.csv`, sortBy(df.filter(r => r.Class === c && r.Overridable !== 2).map(r => base(r, { Overridable: r.Overridable })), ['Frame'])));
      OCC.forEach(c => add(`empty_${c}_overridable.csv`, sortBy(df.filter(r => r.Class === c && r.Overridable === -1).map(r => base(r, { Overridable: r.Overridable })), ['Frame'])));
    }

    // 6. Traffic sign: giá trị mặc định (WARNING) — v30: chỉ 1 dòng (frame vi phạm đầu tiên) cho mỗi (Class, Attribute, ID)
    { const rows = [];
      SIGN.forEach(c => { const rs = df.filter(r => r.Class === c); if (!rs.length) return;
        for (const [a, d] of Object.entries(SIGN_DEF))
          groupBy(rs.filter(r => num(r[a]) !== d), 'ID').forEach(([, g]) => { const r = byFrame(g)[0];
            rows.push({ Frame: r.Frame, Tool_Frame: r.TF, ID: r.ID, Class: c, Attribute: a, Actual_Value: r[a], Default_Value: d, Warning: `${a} = ${r[a]} (default: ${d})` }); });
      });
      add('traffic_sign_default_values_warning.csv', sortBy(rows, ['Class', 'ID', 'Frame'])); }

    // 7. Nhất quán thuộc tính theo ID
    ['speed', 'electric_sign', 'Unique', 'Signboard', 'Exact_match', 'Variable', 'Overridable', 'on_road'].forEach(a => {
      const rows = [];
      byId.forEach(([id, g0]) => {
        if (new Set(g0.map(r => r[a])).size < 2) return;
        const s = byFrame(g0); let p = s[0][a];
        for (let i = 1; i < s.length; i++) if (s[i][a] !== p) { rows.push({ ID: id, Class: s[i].Class, Frame: s[i].Frame, Tool_Frame: s[i].TF, [a + '_From']: p, [a + '_To']: s[i][a] }); p = s[i][a]; }
      });
      add(`consistency_${a}.csv`, sortBy(rows, ['ID', 'Frame']));
    });
    const tl = df.filter(r => r.Class === 'Traffic_light');
    tl.forEach(r => { for (let i = 1; i <= 5; i++) r['Type_' + i] = normType(r['Type_' + i]); });
    { const tg = groupBy(tl, 'ID');
      for (let i = 1; i <= 5; i++) {
        const at = 'Type_' + i, rows = [];
        tg.forEach(([id, g0]) => {
          const g = byFrame(g0); if (g.length < 2) return; const v = g.map(r => r[at]);
          if (i === 1) v.forEach((x, j) => { if (j && x !== v[0]) rows.push({ ID: id, Class: g[j].Class, Frame: g[j].Frame, Tool_Frame: g[j].TF, Type_1_From: typeName(v[0]), Type_1_To: typeName(x), Rule: 'Type_1 STRICT: must never change' }); });
          else {
            const ne = v.filter(x => x !== -1);
            if (new Set(ne).size > 1) { let p = ne[0]; const lg = new Set();
              v.forEach((x, j) => { if (x === -1) return;
                if (x !== p) { const k = p + '>' + x;
                  if (!lg.has(k)) { rows.push({ ID: id, Class: g[j].Class, Frame: g[j].Frame, Tool_Frame: g[j].TF, [at + '_From']: typeName(p), [at + '_To']: typeName(x), Rule: `${at} value change (non-empty → non-empty)` }); lg.add(k); }
                  p = x; } }); }
          }
        });
        add(`traffic_light_consistency_${at}.csv`, sortBy(rows, ['ID', 'Frame']));
      } }

    // 8. Winker
    { const wg = idsOf(WINK), emp = [], chg = [], sgl = [];
      wg.forEach(([id, g0]) => {
        const c = g0[0].Class; g0.forEach(r => { if (r.winker_continuously === -1) emp.push({ ID: id, Class: c, Frame: r.Frame, Tool_Frame: r.TF, winker_continuously: -1 }); });
        const g = byFrame(g0); let p = g[0].winker_continuously;
        for (let i = 1; i < g.length; i++) { const v = g[i].winker_continuously; if (v !== p) { chg.push({ ID: id, Class: c, Frame: g[i].Frame, Tool_Frame: g[i].TF, From_Value: p, To_Value: v }); p = v; } }
        const v = g.map(r => { const n = num(r.winker_continuously); return isNaN(n) ? 0 : n; });
        let s = 0;
        for (let i = 1; i <= v.length; i++) if (i === v.length || v[i] !== v[s]) { if (v[s] !== 0 && i - s === 1) sgl.push({ ID: id, Class: g[0].Class, Frame: g[s].Frame, Tool_Frame: g[s].TF, Value: v[s] }); s = i; }
      });
      add('winker_empty_error.csv', emp); add('winker_continuously_change.csv', sortBy(chg, ['ID', 'Frame'])); add('winker_single_frame_warning.csv', sortBy(sgl, ['ID', 'Frame'])); }

    // 9. Traffic_light
    const G = [1, 2, 3, 4, 5].map(i => ['Type_' + i, 'light_shape_' + i, 'light_color_' + i, 'Blinking_' + i]);
    const rep = g => "['" + g.join("', '") + "']";
    const cd = tl.map(r => { const c = { ...r }; G.forEach(g => g.slice(1).forEach(k => { c[k] = ci(r[k]); })); return c; });
    { const rows = [];   // 9.1 đồng bộ nhóm
      cd.forEach(r => {
        const er = [], st = [];
        G.forEach((g, gi) => {
          const t = r[g[0]] === -1, o = g.slice(1).map(k => r[k]), allM = o.every(v => v === -1), allN = o.every(v => v !== -1); let s;
          if (gi === 0) {
            if (t || !allN) { const ms = []; if (t) ms.push(g[0]); g.slice(1).forEach((k, i) => { if (o[i] === -1) ms.push(k); });
              er.push('❌ GROUP 1 (required): Missing values for: ' + ms.join(', ')); s = 'invalid_group1'; } else s = 'group1_valid';
          } else if (t && allM) s = 'all_minus1';
          else if (!t && allN) s = 'all_nonminus1';
          else { s = 'mixed'; let p;
            if (t && !allM) p = 'Type=-1 but has data: ' + g.slice(1).map((k, i) => o[i] !== -1 ? `${k}=${o[i]}` : null).filter(Boolean).join(', ');
            else p = `Type=${r[g[0]]} but missing: ` + g.slice(1).filter((k, i) => o[i] === -1).join(', ');
            er.push(`${rep(g)}: ${p}`); }
          st.push(s);
        });
        const fe = st.findIndex((s, i) => i > 0 && s === 'all_minus1');
        if (fe >= 0) for (let i = fe + 1; i < 5; i++) if (st[i] !== 'all_minus1' && st[i] !== 'group1_valid') er.push(`CASCADE: ${rep(G[fe])} = -1 but ${rep(G[i])} has data`);
        if (er.length) rows.push({ ...base(r, xyz(r)), Type_1: typeName(r.Type_1), Errors: [...new Set(er)].join('; ') });
      });
      add('traffic_light_consistency_error.csv', rows); }
    { const A = [], B = [], C = [], D = [], E = [];   // 9.2 luật đặc biệt
      cd.forEach(r => {
        const t1 = r.Type_1, s1 = r.light_shape_1, c1 = r.light_color_1, b1 = r.Blinking_1, bi = base(r, xyz(r)), tn = typeName(t1);
        if (t1 === 6) {
          const e = [];
          for (let i = 1; i < 5; i++) if (r[G[i][0]] !== -1) e.push(`[A1] Pedestrian_crosswalk_signal only has Group 1, but Group ${i + 1} has data: ${G[i][0]}=${typeName(r[G[i][0]])}`);
          if (s1 !== 1 && s1 !== 19) e.push(`[A2] Pedestrian_crosswalk_signal: light_shape_1 must be Main or Unknown, currently ${nm('light_shape_1', s1)} (${s1})`);
          if (c1 === 2 || c1 === 4) e.push(`[A4] Pedestrian_crosswalk_signal: not allowed color ${nm('light_color_1', c1)} (${c1})`);
          if (e.length) A.push({ ...bi, Type_1: tn, light_shape_1: s1, light_color_1: c1, Blinking_1: b1, Errors: [...new Set(e)].join('; ') });
        }
        // v31: merge pedestrian A3 into B1; only Type 1 and 6 require solid red.
        if ([1, 6].includes(t1) && c1 === 3 && b1 !== 0) {
          const blinkText = b1 === 1 ? 'Blinking (1)' : `Invalid (${b1})`;
          B.push({ ...bi, Type_1: tn, light_color_1: c1, Blinking_1: b1, Errors: `[B1] Red color (3) with Blinking_1 = ${b1} (${blinkText}) is not allowed for Type_1 = ${tn}. Red light must be solid (Blinking_1 = 0)` });
        }
        if (s1 === 19) {
          const e = [];
          if (c1 !== 5 && !(t1 === 2 && [1, 2, 3].includes(c1))) e.push(`[C1] light_shape_1 = Unknown (19) requires light_color_1 = Unknown (5), currently ${nm('light_color_1', c1)} (${c1})`);
          if (b1 !== 0) e.push(`[C2] light_shape_1 = Unknown (19) requires Blinking_1 = 0 (Off), currently ${b1}`);
          if (e.length) C.push({ ...bi, Type_1: tn, light_shape_1: s1, light_color_1: c1, Blinking_1: b1, Errors: e.join('; ') });
        }
        for (let i = 1; i < 5; i++) { const [tc, sc, cc] = G[i];
          if (r[tc] === 1 && r[sc] === 19 && r[cc] === 5) D.push({ ...bi, Type_Group: tc, Type_Value: typeName(r[tc]), [sc]: 19, [cc]: 5, Warnings: `[D1] ${tc} = Traffic_light but BOTH ${sc} = Unknown (19) AND ${cc} = Unknown (5). Group traffic light should not have both shape and color as Unknown` }); }
        for (let i = 0; i < 5; i++) { const [tc, , cc, bc] = G[i];
          if (r[cc] === 5 && r[bc] === 1) E.push({ ...bi, Type_Group: tc, Type_Value: typeName(r[tc]), [cc]: 5, [bc]: 1, Warnings: `[E1] ${cc} = Unknown (5) with ${bc} = 1 (Blinking). Unknown color should not be blinking` }); }
      });
      add('traffic_light_pedestrian_error.csv', sortBy(A, ['ID', 'Frame']));
      add('traffic_light_red_blinking_error.csv', sortBy(B, ['ID', 'Frame']));
      add('traffic_light_unknown_shape_error.csv', sortBy(C, ['ID', 'Frame']));
      add('traffic_light_group_unknown_warning.csv', sortBy(D, ['ID', 'Frame', 'Type_Group']));
      add('traffic_light_color_unknown_blinking_warning.csv', sortBy(E, ['ID', 'Frame', 'Type_Group'])); }
    { const key = (r, gi) => { const g = G[gi]; return (r[g[0]] === -1 && g.slice(1).every(k => r[k] === -1)) ? 'EMPTY' : g.map(k => r[k]).join('_'); };   // 9.3 đổi trạng thái ≤5 frame
      const txt = (r, gi) => { const g = G[gi]; return (r[g[0]] === -1 && g.slice(1).every(k => r[k] === -1)) ? 'NO LIGHT' : g.map(k => nm(k, r[k])).join(', '); };
      const rows = [], gaps = [];
      groupBy(cd, 'ID').forEach(([id, g0]) => {
        const g = byFrame(g0); if (g.length < 2) return;
        G.forEach((gr, gi) => {
          const ks = g.map(r => key(r, gi)), cp = []; let p = ks[0];
          for (let i = 1; i < ks.length; i++) if (ks[i] !== p) { cp.push(i); p = ks[i]; }
          for (let j = 0; j + 1 < cp.length; j++) { const a = cp[j], b = cp[j + 1], d = g[b].Frame - g[a].Frame;
            if (d >= 1 && d <= 5) rows.push({ Object_ID: id, Traffic_Light_Group: gr[0], Frame_Change_1: g[a].Frame, ToolFrame_Change_1: g[a].TF, State_1: txt(g[a], gi), Frame_Change_2: g[b].Frame, ToolFrame_Change_2: g[b].TF, State_2: txt(g[b], gi), Frame_Diff: d }); }
          // v31 9.4: a gap >5, changed state across the gap, then another state change later.
          for (let i = 0; i + 1 < g.length; i++) {
            const diff = g[i + 1].Frame - g[i].Frame;
            if (diff > 5 && ks[i] !== ks[i + 1] && ks.slice(i + 2).some(state => state !== ks[i + 1])) {
              gaps.push({ Object_ID: id, Class: g[i + 1].Class, Traffic_Light_Group: gr[0],
                Frame_Before: g[i].Frame, ToolFrame_Before: g[i].TF, State_Before: txt(g[i], gi),
                Frame_After: g[i + 1].Frame, ToolFrame_After: g[i + 1].TF, State_After: txt(g[i + 1], gi), Gap_Frames: diff });
            }
          }
        });
      });
      add('traffic_light_change_warning.csv', sortBy(rows, ['Object_ID', 'Traffic_Light_Group', 'Frame_Change_1']));
      add('traffic_light_gap_change_warning.csv', sortBy(gaps, ['Object_ID', 'Traffic_Light_Group', 'Frame_Before'])); }

    // 10. Emergency lights
    { const emp = [], ch = [];
      idsOf(EMG).forEach(([id, g0]) => {
        const c = g0[0].Class, g = byFrame(g0);
        g0.forEach(r => { if (r.Emergency_lights === -1) emp.push({ ID: id, Class: c, Frame: r.Frame, Tool_Frame: r.TF, Emergency_lights: -1 }); });
        const cp = []; let p = g[0].Emergency_lights;
        for (let i = 1; i < g.length; i++) { const v = g[i].Emergency_lights; if (v !== p) { cp.push({ f: g[i].Frame, t: g[i].TF, a: p, b: v }); p = v; } }
        for (let j = 0; j + 1 < cp.length; j++) { const a = cp[j], b = cp[j + 1], d = b.f - a.f;
          if (d >= 1 && d <= 5) ch.push({ ID: id, Class: c, Frame_Change_1: a.f, ToolFrame_Change_1: a.t, From_Value_1: a.a, To_Value_1: a.b, Frame_Change_2: b.f, ToolFrame_Change_2: b.t, From_Value_2: b.a, To_Value_2: b.b, Frame_Diff: d }); }
      });
      add('emergency_lights_empty_error.csv', emp); add('emergency_lights_change_warning.csv', sortBy(ch, ['ID', 'Frame_Change_1'])); }

    // 11. Đổi góc R quá lớn (WARNING)
    { const rows = [];
      byId.forEach(([id, g0]) => {
        if (!R_CLS.includes(g0[0].Class)) return;
        const g = byFrame(g0); if (g.length < 2) return;
        const rs = g.map(r => r.R); if (isCont(rs)) return;
        for (let i = 1; i < g.length; i++) { const d = angDiff(rs[i - 1], rs[i]);
          if (d >= R_TH) rows.push({ ID: id, Class: g[0].Class, Frame_From: g[i - 1].Frame, ToolFrame_From: g[i - 1].TF, R_From: rs[i - 1], Frame_To: g[i].Frame, ToolFrame_To: g[i].TF, R_To: rs[i], Diff_Radian: rnd(d, 4), Diff_Degree: rnd(d * 180 / Math.PI, 2) }); }
      });
      add('r_change_warning.csv', rows); }

    // 12. Traffic sign: thuộc tính bắt buộc
    { const rows = [];
      inCls(SIGN).forEach(r => { const miss = [...SIGN_REQ, ...(SPD.includes(r.Class) ? ['speed'] : [])].filter(a => ci(r[a]) === -1);
        if (miss.length) rows.push({ ...base(r, xyz(r)), Missing_Attributes: miss.join(', '), Missing_Count: miss.length }); });
      add('traffic_sign_required_attributes_error.csv', sortBy(rows, ['Class', 'ID', 'Frame'])); }

    // 26. Traffic_light / Type_1=traffic_light: cạnh dài phải > 0.9m.
    { const rows=[];
      for(const r of df){
        if(r.Class!=='Traffic_light'||!(clean(r.Type_1).toLowerCase()==='traffic_light'||normType(r.Type_1)===1))continue;
        if(!Number.isFinite(r.W)||!Number.isFinite(r.H))continue;
        const horizontal=r.W>r.H, edge=horizontal?r.W:r.H;
        if(edge<=0.9+1e-9)rows.push({...base(r,xyz(r)),Type_1:r.Type_1,L:r.L,W:r.W,H:r.H,R:r.R,
          Orientation:horizontal?'Den_ngang':r.W<r.H?'Den_doc':'W_bang_H',
          Errors:`${horizontal?'Đèn ngang: W':'Đèn dọc: H'}=${edge} phải > 0.9`});
      }
      add('traffic_light_size_warning.csv',rows);
    }
    // 27. Thể tích giao nhau >=50% thể tích box nhỏ hơn (OBB theo yaw).
    // OCC + nhóm xe cho phép được bỏ qua. OCC + lớp khác/OCC vẫn kiểm tra.
    { const frames=new Map(), rows=[], EPS=1e-9;
      const corners=b=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[
        b.r.X+x*b.r.L/2*b.u[0]+y*b.r.W/2*b.v[0],
        b.r.Y+x*b.r.L/2*b.u[1]+y*b.r.W/2*b.v[1]]);
      // Sutherland–Hodgman: cắt đa giác XY lồi, góc CCW.
      const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
      const areaIntersection=(a,b)=>{
        // Dịch gốc gần cặp box để hạn chế sai số tọa độ lớn.
        const origin=[a.r.X,a.r.Y],shift=p=>[p[0]-origin[0],p[1]-origin[1]];
        let polygon=corners(a).map(shift);const clip=corners(b).map(shift);
        for(let i=0;i<4&&polygon.length;i++){
          const c=clip[i],d=clip[(i+1)%4],input=polygon;polygon=[];
          for(let j=0;j<input.length;j++){
            const p=input[j],q=input[(j+1)%input.length],cp=cross(c,d,p),cq=cross(c,d,q);
            const pin=cp>=0,qin=cq>=0;
            if(pin)polygon.push(p);
            if(pin!==qin){const t=cp/(cp-cq);polygon.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
          }
        }
        let area=0;for(let i=0;i<polygon.length;i++){
          const p=polygon[i],q=polygon[(i+1)%polygon.length];area+=p[0]*q[1]-q[0]*p[1];
        }return Math.abs(area)/2;
      };
      const pairAllowed=(r,q)=>{
        const rc=String(r.Class).trim(),qc=String(q.Class).trim();
        // Biển báo được phép lồng vào cột Other_class ở mọi tỷ lệ.
        if((rc==='Other_class'&&SIGN.includes(qc))||(qc==='Other_class'&&SIGN.includes(rc)))return false;
        if(rc==='Vehicle_circumscribing'||qc==='Vehicle_circumscribing'){
          const other=rc==='Vehicle_circumscribing'?qc:rc;
          return !OVERLAP_OCC_ALLOWED.has(other);
        }
        return !OVERLAP_SAME_CLASS||rc===qc;
      };
      for(const r of all){
        if(!['L','W','H','X','Y','Z','R'].every(k=>Number.isFinite(r[k]))||Math.min(r.L,r.W,r.H)<=0)continue;
        const c=Math.cos(r.R),s=Math.sin(r.R),ex=(Math.abs(c)*r.L+Math.abs(s)*r.W)/2;
        const box={r,u:[c,s],v:[-s,c],lo:r.X-ex,hi:r.X+ex};
        if(!frames.has(r.Frame))frames.set(r.Frame,[]);frames.get(r.Frame).push(box);
      }
      const radius=(b,n)=>(b.r.L*Math.abs(b.u[0]*n[0]+b.u[1]*n[1])+b.r.W*Math.abs(b.v[0]*n[0]+b.v[1]*n[1]))/2;
      for(const boxes of frames.values()){
        boxes.sort((a,b)=>a.lo-b.lo);
        for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length&&boxes[j].lo<boxes[i].hi-EPS;j++){
          let a=boxes[i],b=boxes[j];
          if(!pairAllowed(a.r,b.r))continue;
          if(String(a.r.ID).localeCompare(String(b.r.ID),undefined,{numeric:true})>0)[a,b]=[b,a];
          const r=a.r,q=b.r;
          const dz=Math.min(r.Z+r.H/2,q.Z+q.H/2)-Math.max(r.Z-r.H/2,q.Z-q.H/2);
          if(dz<=EPS)continue;
          const dx=q.X-r.X,dy=q.Y-r.Y;
          if([a.u,a.v,b.u,b.v].some(n=>radius(a,n)+radius(b,n)-Math.abs(dx*n[0]+dy*n[1])<=EPS))continue;
          const volume=r.L*r.W*r.H,otherVolume=q.L*q.W*q.H;
          const intersection=Math.min(areaIntersection(a,b)*dz,volume,otherVolume);
          const ratio=intersection/Math.min(volume,otherVolume);
          if(ratio+1e-9<OVERLAP_MIN_RATIO)continue;
          const pair=[String(r.ID),String(q.ID)];
          rows.push({Frame:r.Frame,'Tool Frame':tf.get(r.Frame),ID:r.ID,Other_ID:q.ID,Class:r.Class,
            Pair:pair.join(' / '),Other_Class:q.Class,
            Overlap_Percent:rnd(ratio*100,4),Intersection_Volume:rnd(intersection,6),
            Box_Volume:rnd(volume,6),Other_Box_Volume:rnd(otherVolume,6),
            Errors:'Khung 3D lồng nhau >= 50% thể tích khung nhỏ hơn',
            X:r.X,Y:r.Y,Z:r.Z,L:r.L,W:r.W,H:r.H,R:r.R,
            Other_X:q.X,Other_Y:q.Y,Other_Z:q.Z,Other_L:q.L,Other_W:q.W,Other_H:q.H,Other_R:q.R});
        }
      }
      add('overlap_boxes_warning.csv',sortBy(rows,['ID','Other_ID','Frame']));
    }
    return out;
  }
  // Use the same JSON-to-row normalization as the original v36 checker.
  function positionInfo(o){
    const cls=String(o.class).trim(),limit=OCC.includes(cls)?T1:[...TL,...SIGN].includes(cls)?T2:null;
    if(limit===null||!o.center||!o.size||!o.rotation)return null;
    const rows=[];toRows({instances:[{className:cls,trackName:o.label||o.id,contour:{size3D:{x:o.size[0],y:o.size[1],z:o.size[2]},center3D:{x:o.center[0],y:o.center[1],z:o.center[2]},rotation3D:{z:o.rotation[2]}}}]},'0.json',rows);
    const distance=minCorner(rows[0]);return {limit,distance,displayDistance:rnd(distance,4)};
  }
  return { toRows, mapIds, runChecks, toCSV, positionInfo };
})();
if(typeof module!=="undefined"&&module.exports)module.exports=QA;else globalThis.QAEngine=QA;
