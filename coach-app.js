// Apps Script "Panel Coaches" (proyecto independiente del Dashboard Closer). Se llama con ?coach=…: Google reserva el parámetro "c" en /exec y da error 400.
const API = "https://script.google.com/macros/s/AKfycbzr-bDngj1g-pIlg4zW4tQQSIXoJ7bo1TJuZaAaDneqQbf5ccKdPdoHmU6CNUwjUg85/exec";
const Q = new URLSearchParams(location.search);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d) => (x === null || x === undefined || isNaN(x)) ? "—" : Number(x).toLocaleString("es-ES", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const pc = (a, b) => b ? a / b * 100 : null;
const fdate = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "";
const MES = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
// Semáforo: verde si cumple, ámbar si está a menos de "amb" del objetivo, rojo si no. inv = más bajo es mejor.
function sem(v, obj, amb, inv) {
  if (v === null || v === undefined || isNaN(v) || obj == null) return "neutral";
  if (inv) return v <= obj ? "green" : v <= obj + amb ? "amber" : "red";
  return v >= obj ? "green" : v >= obj - amb ? "amber" : "red";
}
const cls1 = c => c === "green" ? "g" : c === "amber" ? "a" : c === "red" ? "r" : "";
function card(t, s, v, unit, c, f) {
  return '<div class="card ' + c + '"><div class="t">' + esc(t) + '</div><div class="s">' + s + '</div><div class="v">' + (v === null || v === undefined || v === "—" ? "—" : v + (unit ? "<small>" + unit + "</small>" : "")) + '</div><div class="f">' + f + '</div></div>';
}

function goalHtml(g, d) {
  const T = d.trimestre || {}, O = d.objetivos || {};
  let now = null, unit = "", c = "neutral", fill = 0, foot = "", badge = "", objTxt = "", rows = "";
  if (g.tipo === "activas") {
    now = d.activas; c = now >= g.obj ? "green" : now >= g.obj - 4 ? "amber" : "red";
    fill = Math.min(100, now / (g.max || g.obj) * 100); unit = "/ " + g.obj + (g.max ? "–" + g.max : "");
    foot = now >= g.obj ? "Conseguido" : "Faltan " + (g.obj - now) + " clientas";
  } else if (g.tipo === "satResultados") {
    const s = (T.satisfaccion || {})[g.fase] || {}, r = s.resultados || {};
    now = r.n ? r.media : null; unit = "/ 10";
    if (now === null) { c = "neutral"; foot = "Aún sin respuestas de " + g.fase + "ª fase este trimestre"; }
    else if (g.obj != null) { c = sem(now, g.obj, 0.5); foot = r.n + " respuesta" + (r.n > 1 ? "s" : "") + " este trimestre · objetivo " + nf(g.obj, 1); }
    else { c = now > g.min ? (now >= g.min + 0.5 ? "green" : "amber") : "red"; foot = r.n + " respuesta" + (r.n > 1 ? "s" : "") + " este trimestre · punto de partida " + nf(g.min, 2); }
    fill = now === null ? 0 : now * 10; now = now === null ? null : nf(now, 2);
  } else if (g.tipo === "exitoTrimestre") {
    const e = T.exito || {}, n = (e.si || 0) + (e.no || 0);
    const v = pc(e.si || 0, n); now = v === null ? null : nf(v, 0); unit = "%";
    c = v === null ? "neutral" : sem(v, g.obj, 8); fill = v || 0;
    foot = n ? (e.si || 0) + " SÍ de " + n + " bajas evaluadas" + (e.ab ? " · " + e.ab + " abandono" + (e.ab > 1 ? "s" : "") : "") : "Aún sin bajas evaluadas este trimestre";
  } else if (g.tipo === "renovacionTrimestre") {
    const r = T.renovacion || {}; const v = pc(r.renovadas || 0, r.aRenovar);
    now = v === null ? null : nf(v, 0); unit = "%"; c = v === null ? "neutral" : sem(v, g.verde || g.obj, 15); fill = v || 0;
    objTxt = "Objetivo: en torno al " + g.obj + "%";
    foot = r.aRenovar ? r.renovadas + " de " + r.aRenovar + " clientas que tocaba renovar este trimestre" : "Aún no te ha tocado ninguna renovación";
  } else if (g.tipo === "satSubir") {
    const A = T.anterior || {}, r = ((T.satisfaccion || {})[g.fase] || {}).resultados || {}, p = (((A.satisfaccion || {})[g.fase] || {}).resultados) || {};
    const v = r.n ? r.media : null, ref = p.n ? p.media : null;
    now = v === null ? null : nf(v, 2); unit = "/ 10"; fill = (v || 0) * 10;
    c = v === null || ref === null ? "neutral" : v > ref ? "green" : v >= ref - 0.3 ? "amber" : "red";
    objTxt = ref === null ? "Objetivo: subir respecto al " + esc(A.nombre || "trimestre anterior") + " (sin respuestas ese trimestre)" : "Objetivo: más de " + nf(ref, 2) + " (media del " + esc(A.nombre) + ")";
    foot = v === null ? "Aún sin respuestas del Client Vision de " + g.fase + "ª fase este trimestre" : r.n + " respuesta" + (r.n > 1 ? "s" : "") + " este trimestre" + (ref !== null ? " · " + (v > ref ? "+" : "−") + nf(Math.abs(v - ref), 2) + " vs " + esc(A.nombre) : "");
  } else if (g.tipo === "satMantener") {
    const A = T.anterior || {}; let peor = "green", alguna = false;
    rows = (g.fases || []).map(f => {
      const r = ((T.satisfaccion || {})[f] || {}).resultados || {}, p = (((A.satisfaccion || {})[f] || {}).resultados) || {};
      const v = r.n ? r.media : null, ref = p.n ? p.media : null;
      let cc = "neutral"; if (v !== null && ref !== null) { alguna = true; cc = v >= ref ? "green" : v >= ref - 0.3 ? "amber" : "red"; if (cc === "red" || (cc === "amber" && peor === "green")) peor = cc; }
      return '<div class="row"><span>' + f + 'ª fase <span class="pill">' + (r.n || 0) + ' resp.</span></span><span><b class="' + cls1(cc) + '">' + (v === null ? "—" : nf(v, 2)) + '</b> <span class="m">· ' + (ref === null ? "sin dato del " + esc(A.nombre || "trimestre anterior") : "objetivo ≥ " + nf(ref, 2)) + '</span></span></div>';
    }).join("");
    c = alguna ? peor : "neutral";
    foot = "Objetivo de cada fase: igualar o superar su media del " + esc(A.nombre || "trimestre anterior") + " (Client Vision)";
  }
  badge = c === "green" ? "En objetivo" : c === "amber" ? "Cerca" : c === "red" ? "Por debajo" : "Sin datos";
  const cuerpo = rows ? '<div class="rows">' + rows + '</div>'
    : '<div class="now">' + (now === null ? "—" : now) + (now === null ? "" : "<small>" + unit + "</small>") + '</div><div class="bar"><i style="width:' + Math.max(0, Math.min(100, fill)) + '%"></i></div>' + (objTxt ? '<div class="obj">' + objTxt + '</div>' : "");
  return '<div class="goal ' + c + '"><div class="top"><div class="txt">' + esc(g.texto) + '</div><span class="badge ' + c + '">' + badge + '</span></div>' + cuerpo + '<div class="f">' + foot + '</div></div>';
}

function bars(meses, obj) {
  const W = 1000, H = 170, L = 40, R = 8, T = 18, B = 22, y = v => T + (H - T - B) * (1 - v / 100), slot = (W - L - R) / 12, bw = Math.min(24, slot - 10);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="% de renovación por mes">';
  [0, 50, 100].forEach(v => s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (L - 5) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '%</text>');
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(obj) + '" y2="' + y(obj) + '" stroke="var(--gold)" stroke-dasharray="4 4" stroke-width="1.5"/>';
  for (let m = 1; m <= 12; m++) {
    const cx = L + slot * (m - 1) + slot / 2, x = (meses || []).find(z => z.m === m);
    if (x && x.aRenovar) { const v = pc(x.renovadas, x.aRenovar), yy = y(v), col = v >= obj ? "var(--green)" : v >= obj - 15 ? "var(--amber)" : "var(--red)";
      s += '<rect x="' + (cx - bw / 2) + '" y="' + yy + '" width="' + bw + '" height="' + Math.max(2, y(0) - yy) + '" rx="3" fill="' + col + '"><title>' + MES[m - 1] + ": " + x.renovadas + " de " + x.aRenovar + '</title></rect><text x="' + cx + '" y="' + (yy - 4) + '" text-anchor="middle">' + x.renovadas + '/' + x.aRenovar + '</text>'; }
    s += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + MES[m - 1] + '</text>';
  }
  return s + '</svg>';
}

function render(d) {
  const k = d.coach, O = d.objetivos || {}, ex = d.exito || {}, ad = d.adherencia || {}, ab = d.abandono || {}, sa = d.satisfaccion || {}, cu = d.cumplimiento || {}, rn = d.renovacion || {}, T = d.trimestre;
  document.title = "Panel de " + k;
  document.getElementById("h").innerHTML = "Panel de " + esc(k) + "<small>Entrega del servicio · solo tus clientas</small>";
  const t = new Date(d.updatedAt);
  document.getElementById("stamp").textContent = "Actualizado " + t.toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) + " · Notion y Client Vision en directo · TrainerStudio del " + fdate(d.tsActualizado) + " (se actualiza los lunes)";
  let h = "";

  // 1) Objetivos del trimestre
  if (T && T.objetivos && T.objetivos.length) {
    h += '<h2>Objetivos del trimestre <span>' + esc(T.nombre) + ' · del ' + fdate(T.desde) + ' al ' + fdate(T.hasta) + '</span></h2><div class="goals">' + T.objetivos.map(g => goalHtml(g, d)).join("") + '</div>';
  }

  // 2) Carga de trabajo (puntos ponderados; zonas calibradas con lo que sienten los coaches)
  const cr = d.cargaRef || { holgada: 30, sana: [30, 40], alta: 45, max: 55 }, cg = d.carga || 0, mx = cr.max || 55, P = v => Math.min(100, v / mx * 100), pos = P(cg);
  const cc = cg >= cr.alta ? "r" : cg > cr.sana[1] ? "a" : cg >= cr.sana[0] ? "g" : "";
  const cTxt = cg >= cr.alta ? "Crítica" : cg > cr.sana[1] ? "Alta" : cg >= cr.sana[0] ? "Sana" : "Holgada";
  h += '<h2>Tu carga de trabajo <span>puntos según cuántas clientas tienes y en qué fase están</span></h2><div class="load"><div><div class="big ' + cc + '">' + nf(cg, 1) + '<small style="font-size:14px;color:var(--muted)"> puntos</small></div><div class="m" style="font-size:12px">' + cTxt + ' · ' + d.activas + ' clientas activas</div></div>' +
    '<div><div class="scale" style="background:linear-gradient(90deg,var(--grey-soft) 0 ' + P(cr.sana[0]) + '%,var(--green-soft) ' + P(cr.sana[0]) + '% ' + P(cr.sana[1]) + '%,var(--amber-soft) ' + P(cr.sana[1]) + '% ' + P(cr.alta) + '%,var(--red-soft) ' + P(cr.alta) + '% 100%)"><b style="left:' + pos + '%"></b></div>' +
    '<div class="scale-l"><span style="left:0;transform:none">0</span><span style="left:' + P(cr.sana[0]) + '%">' + cr.sana[0] + '</span><span style="left:' + P(cr.sana[1]) + '%">' + cr.sana[1] + '</span><span style="left:' + P(cr.alta) + '%">' + cr.alta + '</span><span style="left:100%;transform:translateX(-100%)">' + mx + '</span></div>' +
    '<div class="m" style="font-size:12px;margin-top:6px">Hasta ' + cr.sana[0] + ' holgada · ' + cr.sana[0] + '–' + cr.sana[1] + ' sana · ' + cr.sana[1] + '–' + cr.alta + ' alta · desde ' + cr.alta + ' crítica. ' +
    'Cada clienta suma según el trabajo que da su fase: Fase 1 = 1,3 · Fase 2 y Fase 3/4 Premium = 1 · Fase 3/4 Basic = 0,7 · Recurrencia Premium = 0,8 · Recurrencia = 0,5. ' +
    'Las zonas están ajustadas a lo que nos dijisteis en la reunión: con unos 36–40 puntos os sentís en un 7–8 sobre 10.</div></div></div>';

  // 3) Cómo va tu servicio
  const eP = pc(ex.si, (ex.si || 0) + (ex.no || 0)), aP = pc(ad.ok, ad.n), abA = pc(ab.anio && ab.anio.ab, ab.anio && ab.anio.n), raP = rn.anio ? pc(rn.anio.renovadas, rn.anio.aRenovar) : null;
  const S = o => o && o.n ? o.media : null;
  h += '<h2>Cómo va tu servicio <span>acumulado de todas tus clientas</span></h2><div class="grid">' +
    card("% de éxito", '<span class="src">NOTION</span>Clientas revisadas · objetivo ' + O.exito + "%", nf(eP, 1), "%", sem(eP, O.exito, 8), (ex.si || 0) + " SÍ de " + ((ex.si || 0) + (ex.no || 0)) + '<div style="margin-top:6px">SÍ = ha logrado de verdad al menos uno de sus objetivos en Notion (corto/medio o largo plazo). Si no lo logra, es NO aunque esté contenta.</div>') +
    card("Renovación " + (rn.anio ? rn.anio.y : ""), '<span class="src">NOTION</span>Acumulado del año · objetivo ' + O.renovacion + "%", nf(raP, 0), "%", sem(raP, O.renovacion, 15), rn.anio ? rn.anio.renovadas + " de " + rn.anio.aRenovar + " renuevan" : "") +
    card("Satisfacción con los resultados", '<span class="src">CLIENT VISION</span>Objetivo ' + nf(O.satisfaccion, 1), nf(S(sa.resultados), 2), "", sem(S(sa.resultados), O.satisfaccion, 1), (sa.resultados ? sa.resultados.n : 0) + " respuestas") +
    card("Satisfacción contigo", '<span class="src">CLIENT VISION</span>Objetivo ' + nf(O.satisfaccion, 1), nf(S(sa.coach), 2), "", sem(S(sa.coach), O.satisfaccion, 1), (sa.coach ? sa.coach.n : 0) + " respuestas") +
    card("Cumplimiento de entrenos", '<span class="src">TRAINERSTUDIO</span>Últimos 30 días · objetivo ' + O.cumplimiento + "%", nf(cu.cumplimiento, 0), "%", sem(cu.cumplimiento, O.cumplimiento, 10), "Media de " + (cu.n || 0) + " clientas activas" + ' · <a href="#evol" style="color:var(--gold);font-weight:600;text-decoration:none">ver evolución ↓</a>') +
    card("Adherencia", '<span class="src">NOTION</span>Acaban su programa inicial · objetivo ' + O.adherencia + "%", nf(aP, 0), "%", sem(aP, O.adherencia, 8), (ad.ok || 0) + " de " + (ad.n || 0) + " que empezaron hace 6 meses o más") +
    card("Abandono " + (ab.anio && ab.anio.y || ""), '<span class="src">NOTION</span>Clientas que empezaron este año · máx. ' + O.abandono + "%", nf(abA, 1), "%", sem(abA, O.abandono, 4, true), ab.anio ? ab.anio.ab + " de " + ab.anio.n + " clientas" : "") +
    card("Resultados de tus clientas", '<span class="src">TRAINERSTUDIO</span>Media de las activas desde su 1ª medición', cu.kg != null ? "−" + nf(cu.kg, 1) : null, " kg", "neutral", cu.cm != null ? "−" + nf(cu.cm, 1) + " cm de cintura" : "") +
    '</div>';

  // 4) Dónde poner el foco: rojo del semáforo de la última reunión + cumplimiento ≤ 50 %
  const rg = d.riesgo || [], dz = d.desaparecidas || [], sm = d.semaforo;
  const corta = t => t.length > 150 ? t.slice(0, 147).replace(/\s+\S*$/, "") + "…" : t;
  let semBox = '<div class="box"><table><tr><th>Clienta</th><th>Situación</th></tr>' +
    (!sm ? '<tr><td colspan="2" class="empty">No se ha encontrado el semáforo de la última reunión.</td></tr>'
      : sm.rojo.length ? sm.rojo.map(r => '<tr><td style="vertical-align:top"><span class="r">' + esc(r.nombre) + '</span></td><td style="white-space:normal;color:var(--muted)" title="' + esc(r.nota) + '">' + esc(corta(r.nota)) + '</td></tr>').join("")
      : '<tr><td colspan="2" class="empty">Nadie en rojo en la reunión del ' + fdate(sm.fecha) + ' ✅</td></tr>') + '</table></div>';
  let cumBox = '<div class="box"><table><tr><th>Clienta</th><th>Fase</th><th class="n">30 días</th><th class="n">7 días</th></tr>' +
    (rg.length ? rg.map(r => '<tr><td>' + esc(r.nombre) + '</td><td>' + esc(r.fase) + '</td><td class="n"><span class="' + (r.c30 < 30 ? "r" : "a") + '">' + nf(r.c30) + '%</span></td><td class="n">' + (r.c7 == null ? "—" : nf(r.c7) + "%") + '</td></tr>').join("")
      : '<tr><td colspan="4" class="empty">Ninguna clienta con un ' + O.riesgo + '% de cumplimiento o menos 🎉</td></tr>') + '</table>' +
    (dz.length ? '<div class="empty"><span class="r">Desaparecidas</span> (abandono, aún en ALTA): ' + dz.map(z => esc(z.nombre) + ' <span class="pill">' + esc(z.fase) + '</span>').join(" ") + '</div>' : "") + '</div>';
  h += '<h2>Dónde poner el foco</h2><div class="two">' +
    '<div><div class="m" style="font-size:12px;margin:0 0 6px"><span class="src">NOTION</span>🔴 En rojo en el semáforo de la reunión' + (sm ? ' del ' + fdate(sm.fecha) + (sm.url ? ' · <a href="' + esc(sm.url) + '" target="_blank" style="color:var(--gold)">abrir</a>' : "") : "") + ' (' + (sm ? sm.rojo.length : 0) + ')</div>' + semBox + '</div>' +
    '<div><div class="m" style="font-size:12px;margin:0 0 6px"><span class="src">TRAINERSTUDIO</span>Cumplimiento del ' + O.riesgo + '% o menos en 30 días (' + rg.length + ')</div>' + cumBox + '</div></div>';

  // 4a) Zona de descenso (idea de Antonio, 17/12; criterios de Alberto del 17 y 18/12): las que menos avanzan para el tiempo que llevan
  const zd = d.descenso;
  if (zd && zd.todas && zd.todas.length) {
    const ETQ = { c30: "Cumplimiento 30 d", c6s: "Cumplimiento 6 sem.", kgMes: "Ritmo desde el inicio", kg30: "Kg últimos 30 d", rev: "Revisiones" };
    const sinDatoTS = zd.con6s ? "sin dato" : "llega hoy";
    const sg = (x, u) => x == null ? null : (x > 0 ? "−" : x < 0 ? "+" : "") + nf(Math.abs(x), 1) + " " + u;   // positivo = ha perdido
    const cel = (c, k, html) => '<td class="n"' + (c.peor === k ? ' style="background:var(--red-soft);box-shadow:inset 0 0 0 1.5px var(--red)"' : '') + '>' + html + '</td>';
    const pc = x => x == null ? null : '<span class="' + (x < 50 ? "r" : x < 70 ? "a" : "") + '">' + nf(x) + '%</span>';
    const nd = (x, t) => x == null ? '<span class="m">' + t + '</span>' : x;
    const COL = { verde: "var(--green)", amarillo: "#e0c341", naranja: "var(--amber)", rojo: "var(--red)" };
    const dot = (col, t) => '<span' + (t ? ' title="' + t + '"' : '') + ' style="display:inline-block;width:13px;height:13px;border-radius:50%;margin-left:4px;vertical-align:-2px;background:' + col + '"></span>';
    const rev = c => !(c.revs && c.revs.length) ? '<span class="m">sin color</span>' : c.revs.map(r => dot(COL[r.color], "Revisión " + r.n + ": " + esc(r.txt))).join("");
    const mov = c => c.nueva ? '<span class="badge red" style="margin-left:6px">entra</span>' : c.puestoAnterior ? (c.puestoAnterior > c.puesto ? ' <span class="r" title="Antes ' + c.puestoAnterior + 'º">▲</span>' : c.puestoAnterior < c.puesto ? ' <span class="g" title="Antes ' + c.puestoAnterior + 'º">▼</span>' : '') : '';
    const alerta = c => c.revAlerta ? '<div style="margin-top:3px"><span class="badge red" title="2 o más de sus 3 últimas revisiones están en naranja o rojo: entra siempre en la zona">2 de 3 revisiones en naranja/rojo</span></div>' : '';
    const np = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");   // 8.065 y 10.257 con el mismo formato
    const pasos = p => {
      if (!p || p.ult == null) return '<span class="m">' + (zd.con6s ? "sin dato" : "llega hoy") + '</span>';
      const d = p.ant == null ? null : p.ult - p.ant, fl = d == null ? '' : d > 0 ? ' <span class="g">▲</span>' : d < 0 ? ' <span class="r">▼</span>' : ' <span class="m">=</span>';
      return (p.ant == null ? '' : '<span class="m">' + np(p.ant) + ' → </span>') + '<b>' + np(p.ult) + '</b>' + fl +
        '<div class="m" style="font-size:11px">' + (p.ant == null ? '' : fdate(p.antF) + ' · ') + fdate(p.ultF) + '</div>';
    };
    const fila = (c, conMov) => '<tr><td>' + c.puesto + '</td><td>' + esc(c.nombre) + (conMov ? mov(c) : '') + '<div class="m" style="font-size:11.5px">' + esc(c.fase) + ' · semana ' + c.semanas + ' · flojea en: ' + (ETQ[c.peor] || "—") + '</div>' + alerta(c) + '</td>' +
        '<td class="n"><span class="' + (c.nota < 30 ? "r" : c.nota <= zd.corte ? "a" : "g") + '">' + c.nota + '</span><span class="m">/100</span></td>' +
        cel(c, "c30", pc(c.c30)) +
        cel(c, "c6s", nd(pc(c.c6s), sinDatoTS)) +
        cel(c, "kgMes", nd(c.kgMes == null ? null : sg(c.kgMes, "kg") + '<span class="m"> /mes</span>', "sin medidas")) +
        cel(c, "kg30", nd(sg(c.kg30, "kg"), sinDatoTS)) +
        cel(c, "rev", rev(c)) + '<td class="n">' + pasos(c.pasos) + '</td></tr>';
    const cab = '<tr><th>#</th><th>Clienta</th><th class="n">Nota</th><th class="n">Cumplimiento<br>30 días</th><th class="n">Cumplimiento<br>6 semanas</th><th class="n">Ritmo desde<br>el inicio</th><th class="n">Peso últimos<br>30 días</th><th class="n">3 últimas<br>revisiones</th><th class="n">Media de pasos<br>últimas 2 semanas</th></tr>';
    const sw = (st) => '<span style="display:inline-block;width:22px;height:14px;border-radius:3px;vertical-align:-3px;margin-right:6px;' + st + '"></span>';
    const leyenda = '<div style="display:flex;flex-wrap:wrap;gap:6px 18px;font-size:12px;padding:10px 12px;margin:0 0 10px;background:var(--grey-soft);border-radius:8px">' +
      '<span><b>Cómo leer la tabla:</b></span>' +
      '<span>' + sw("background:var(--red-soft);box-shadow:inset 0 0 0 1.5px var(--red)") + '<b>Recuadro rojo</b> = su peor dato, lo que más la hunde (es en lo que hay que trabajar con ella)</span>' +
      '<span><span class="r"><b>45%</b></span> menos del 50 % · <span class="a"><b>65%</b></span> entre 50 y 70 %</span>' +
      '<span>Revisiones: ' + dot(COL.verde) + ' bien ' + dot(COL.naranja) + ' regular ' + dot(COL.rojo) + ' mal <span class="m">(pasa el ratón por el punto para leer el comentario)</span></span>' +
      '<span><span class="badge red">2 de 3 revisiones en naranja/rojo</span> entra siempre en la zona, aunque su nota sea más alta</span>' +
      '<span>Kg: <b>−0,9 kg</b> = ha perdido · <b>+0,5 kg</b> = ha ganado</span>' +
      '<span>Pasos: media de 7 días que suben cada finde (la anterior → la última, con sus fechas) · <span class="g">▲</span> sube <span class="r">▼</span> baja · no cuenta en la nota</span></div>';
    h += '<h2>Zona de descenso <span>' + zd.lista.length + ' de ' + zd.evaluadas + ' clientas: las que tienen ' + zd.corte + ' puntos o menos' + (zd.alertas ? ' y las que llevan 2 de sus 3 últimas revisiones en naranja o rojo' : '') + (zd.anterior ? ' · comparado con la semana del ' + fdate(zd.anterior) : '') + '</span></h2>' +
      '<div class="box" style="overflow-x:auto">' + leyenda + '<table style="font-size:12.5px">' + cab +
      (zd.lista.length ? zd.lista.map(c => fila(c, true)).join("") : '<tr><td colspan="9" class="empty">Ninguna clienta por debajo de ' + zd.corte + ' puntos 🎉</td></tr>') + '</table>' +
      (zd.salen && zd.salen.length ? '<div class="empty"><span class="g">Salen de la zona esta semana:</span> ' + zd.salen.map(esc).join(" · ") + ' 👏</div>' : '') +
      '<details style="margin-top:10px"><summary style="cursor:pointer;color:var(--gold);font-size:13px;font-weight:600">Ver la nota de todas tus clientas (' + zd.todas.length + ')</summary>' +
      '<table style="margin-top:8px;font-size:12.5px">' + cab + zd.todas.map(c => fila(c, false)).join("") + '</table>' +
      (zd.fuera && zd.fuera.length ? '<div class="empty">No se evalúan todavía: ' + zd.fuera.map(f => esc(f.nombre) + ' <span class="m">(' + esc(f.motivo) + ')</span>').join(" · ") + '</div>' : '') + '</details>' +
      '<div class="empty" style="font-size:12px"><span class="src">TRAINERSTUDIO</span><span class="src">NOTION</span> Nota de 0 a 100: cuanto más baja, peor va; entran en la zona las que tienen ' + zd.corte + ' o menos, sean las que sean. Lo que más pesa es el cumplimiento de los últimos 30 días y las 3 últimas revisiones del Cuadro de Mandos (el color del comentario). ' +
      'Después cuentan el cumplimiento de las últimas 6 semanas, el ritmo de kg perdidos al mes desde su primera medición (a todas por igual, también en Recurrencia) y los kg perdidos en los últimos 30 días. Los cm de cintura ya no cuentan. ' +
      'Los datos de TrainerStudio se comparan con tus otras clientas: 50 es la media. Cada lunes se recalcula y se marcan las que entran y las que salen.' +
      (zd.con6s ? '' : ' El cumplimiento de 6 semanas, el peso de los últimos 30 días y los pasos llegan con la actualización de hoy; hasta entonces la nota se calcula con el resto.') + '</div></div>';
  }

  // 4b) Client Vision (formularios de final de fase) del mes
  const fo = d.formularios;
  if (fo) {
    const MESL = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"], mn = MESL[Number(fo.mes.slice(5, 7)) - 1];
    const chip = (n, t, c) => '<span class="badge ' + c + '" style="font-size:12px;padding:4px 10px;margin-right:6px">' + n + ' ' + t + '</span>';
    const est = x => x.estado === "hecho" ? '<span class="g">Rellenado</span> <span class="m">(' + fdate(x.respondido) + ')</span>' : x.estado === "falta" ? '<span class="r">Falta</span>' : '<span class="m">Le toca el ' + fdate(x.fecha) + '</span>';
    h += '<h2>Client Vision de ' + mn + ' <span>formularios de final de fase · Notion (fecha que toca) + respuestas del formulario</span></h2>' +
      '<div style="margin:0 0 8px">' + chip(fo.toca, "les toca", "neutral") + chip(fo.hechos, "rellenados", "green") + chip(fo.faltan, "faltan", fo.faltan ? "red" : "neutral") + chip(fo.proximos, "aún no les toca", "neutral") +
      (fo.pendientesMesPasado ? chip(fo.pendientesMesPasado, "pendientes del mes pasado", "amber") : "") + '</div>' +
      '<div class="box"><table><tr><th>Clienta</th><th>Formulario</th><th class="n">Fecha</th><th class="n">Estado</th></tr>' +
      (fo.lista.length ? fo.lista.map(x => '<tr><td>' + esc(x.nombre) + (x.mesPasado ? ' <span class="pill">del mes pasado</span>' : '') + '</td><td>' + x.fase + 'ª fase</td><td class="n">' + fdate(x.fecha) + '</td><td class="n">' + est(x) + '</td></tr>').join("")
        : '<tr><td colspan="4" class="empty">Este mes no le toca el Client Vision a ninguna de tus clientas.</td></tr>') + '</table>' +
      '<div class="empty" style="font-size:12px">La fecha sale de Notion (semanas 10, 20, 32 y 43, ya con las pausas descontadas). Se da por rellenado si su nombre aparece en las respuestas de esa fase cerca de esa fecha. Si una que ya lo ha hecho sale como "Falta", seguramente escribió el nombre distinto: avisa a Alberto.</div></div>';
  }

  // 5) Por fase
  const FAS = ["Fase 1", "Fase 2", "Fase 3", "Fase 4", "Recurrencia"], fz = cu.porFase || {}, sf = sa.porFase || {}, CVM = { "Fase 1": [1, "mes 3"], "Fase 2": [2, "mes 5"], "Fase 3": [3, "mes 8"], "Fase 4": [4, "mes 11"] };
  const satC = o => o && o.n ? '<span class="' + cls1(sem(o.media, O.satisfaccion, 1)) + '">' + nf(o.media, 1) + '</span>' : '<span class="m">—</span>';
  let tf = '<div class="box"><table><tr><th>Fase</th><th class="n">Activas</th><th class="n">Cumplimiento</th><th class="n">Peso</th><th class="n">Cintura</th><th class="n">Satisf. resultados</th><th class="n">Satisf. contigo</th></tr>';
  FAS.forEach(f => { const r = fz[f] || {}, cv = CVM[f] ? sf[CVM[f][0]] || {} : null;
    tf += '<tr><td>' + f + (CVM[f] ? ' <span class="pill">CV ' + CVM[f][1] + '</span>' : '') + '</td><td class="n">' + (r.activas || 0) + '</td>' +
      '<td class="n">' + (r.n ? '<span class="' + cls1(sem(r.v, O.cumplimiento, 10)) + '">' + nf(r.v, 0) + '%</span>' : '<span class="m">—</span>') + '</td>' +
      '<td class="n">' + (r.kg != null ? "−" + nf(r.kg, 1) + " kg" : '<span class="m">—</span>') + '</td><td class="n">' + (r.cm != null ? "−" + nf(r.cm, 1) + " cm" : '<span class="m">—</span>') + '</td>' +
      '<td class="n">' + (cv ? satC(cv.resultados) + (cv.respuestas ? ' <span class="pill">' + cv.respuestas + '</span>' : '') : '<span class="m">—</span>') + '</td><td class="n">' + (cv ? satC(cv.coach) : '<span class="m">—</span>') + '</td></tr>'; });
  tf += '</table></div>';
  h += '<h2>Por fase <span>cumplimiento y medidas de las activas · satisfacción del Client Vision de cada fase</span></h2>' + tf;

  // 5b) Evolución del cumplimiento (un punto cada lunes desde el 02/12/2026)
  const hs = (d.historico || []).filter(x => x.cumplimiento != null);
  h += '<h2 id="evol">Evolución de tu cumplimiento <span>media de tus clientas activas · un punto cada lunes, cuando se actualiza TrainerStudio</span></h2>';
  if (hs.length < 2) {
    h += '<div class="box"><div class="empty">Se empezó a registrar el ' + (hs[0] ? fdate(hs[0].fecha) + ' (' + nf(hs[0].cumplimiento, 0) + '%)' : "02/12") + '. Cada lunes se añade un punto y aquí verás si sube, baja o se estanca. ' +
      'El histórico de 2025 de TrainerStudio no se puede comparar (cuenta distinto los calentamientos sin marcar), así que la comparación empieza ahora.</div></div>';
  } else {
    const W = 1000, H = 170, L = 40, R = 14, Tt = 16, B = 22, lo = 40, hi = 100, n = hs.length, x = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1)), y = v => Tt + (H - Tt - B) * (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo));
    let sv = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Evolución del cumplimiento">';
    [40, 60, 80, 100].forEach(v => sv += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (L - 5) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '%</text>');
    sv += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(O.cumplimiento) + '" y2="' + y(O.cumplimiento) + '" stroke="var(--gold)" stroke-dasharray="4 4" stroke-width="1.5"/>';
    sv += '<polyline fill="none" stroke="var(--gold)" stroke-width="2.5" points="' + hs.map((p, i) => x(i) + "," + y(p.cumplimiento)).join(" ") + '"/>';
    hs.forEach((p, i) => { sv += '<circle cx="' + x(i) + '" cy="' + y(p.cumplimiento) + '" r="4" fill="var(--gold)"><title>' + fdate(p.fecha) + ': ' + nf(p.cumplimiento, 0) + '%</title></circle>';
      if (i === 0 || i === n - 1 || n <= 12) sv += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + fdate(p.fecha) + '</text>'; });
    h += '<div class="box" style="padding:12px">' + sv + '</svg></div>';
  }

  // 6) Renovaciones del año
  if (rn.meses && rn.meses.some(x => x.aRenovar)) h += '<h2>Tus renovaciones ' + (rn.anio ? rn.anio.y : "") + ' <span>% que renueva cada mes · cada clienta cuenta en el mes en que le tocaba renovar, aunque renueve antes · línea dorada = objetivo ' + O.renovacion + '%</span></h2><div class="box" style="padding:12px">' + bars(rn.meses, O.renovacion) + '</div>';

  h += '<div class="note">Solo cuentan tus clientas. Notion (éxito, renovaciones, adherencia, abandono, fases) y Client Vision (satisfacción) se leen en directo, con un refresco cada 3 h; TrainerStudio (cumplimiento y medidas) se copia cada lunes. El foco usa el semáforo 🔴 de la última reunión de coaches en Notion. ' +
    'El % de éxito es SÍ ÷ (SÍ + NO) de las clientas ya revisadas. Adherencia = clientas que empezaron hace 6 meses o más y terminaron su programa inicial sin abandonar.</div>';
  if (d.avisos && d.avisos.length) h += '<div class="warn">' + esc(d.avisos.join(" · ")) + '</div>';
  document.getElementById("app").innerHTML = h;
}

function load() {
  const app = document.getElementById("app");
  if (!Q.get("c") || !Q.get("k")) { app.innerHTML = '<div class="msg"><b>Falta el enlace completo</b>Pide a Alberto el enlace de tu panel.</div>'; return; }
  if (!API) { app.innerHTML = '<div class="msg"><b>Tu panel se está activando</b>En cuanto Alberto lo publique verás aquí tus métricas.</div>'; document.getElementById("stamp").textContent = ""; return; }
  fetch(API + "?coach=" + encodeURIComponent(Q.get("c")) + "&k=" + encodeURIComponent(Q.get("k")) + "&t=" + Date.now(), { credentials: "omit", cache: "no-store" })
    .then(r => r.json())
    .then(d => {
      if (d.error) { app.innerHTML = '<div class="msg"><b>Acceso no autorizado</b>Revisa que el enlace esté completo o avisa a Alberto.</div>'; return; }
      if (!d.coach) { app.innerHTML = '<div class="msg"><b>Tu panel se está activando</b>En cuanto Alberto lo publique verás aquí tus métricas.</div>'; document.getElementById("stamp").textContent = ""; return; }
      render(d);
    })
    .catch(e => { if (!app.querySelector("h2")) { app.innerHTML = '<div class="msg"><b>Tu panel se está activando</b>En cuanto esté listo verás aquí tus métricas. Se comprueba solo cada 10 minutos.</div>'; document.getElementById("stamp").textContent = ""; } });
}
load();
setInterval(load, 10 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
