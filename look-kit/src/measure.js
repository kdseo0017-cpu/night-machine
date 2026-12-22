// "Measure speed": plays three stretches of ten seconds and lays the numbers on the screen, to be photographed.
// Nothing is stored and nothing leaves the page.
//   average      pictures shown a second;  slowest 1 %: what a stutter feels like
//   card         the graphics chip's own time per picture, where the browser tells it (a 60 Hz screen hides more than 60)
//   script       the page's own work per picture
const RUNS = [['낮의 기지 (수달 10)', 'home', 8], ['밤의 기지', 'home', 43], ['습격 (괴물 200)', 'raid', 10]];
const SECONDS = 10, REST = 2;

export class Measure {
  constructor(view, box, page) {
    Object.assign(this, { view, box, page, on: false, queries: [] });
    this.gl = view.renderer.getContext();
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    box.onclick = () => { if (!this.on) box.style.display = 'none'; };
  }
  start() {
    if (this.on) return;
    this.on = true; this.run = 0; this.rows = []; this.back = this.page.options.scene;
    this.box.style.display = 'block';
    this.next();
  }
  next() { const [, id, at] = RUNS[this.run]; this.page.open(id); this.page.setClock(at - REST); this.view.warm(); this.began = 0; this.t0 = 0; this.frames = []; this.gpu = this.gpuN = this.cpu = 0; this.calls = this.tris = 0; }
  before() {
    if (!this.on || !this.timer || !this.t0 || this.queries.length > 8) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q);
    this.queries.push({ q, run: this.run }); this.open = true;
  }
  after(now, last, cpu) {
    if (!this.on) return;
    if (this.open) { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.open = false; }
    while (this.queries.length && this.gl.getQueryParameter(this.queries[0].q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const x = this.queries.shift(), ns = this.gl.getQueryParameter(x.q, this.gl.QUERY_RESULT);
      if (x.run === this.run && !this.gl.getParameter(this.timer.GPU_DISJOINT_EXT)) { this.gpu += ns / 1e6; this.gpuN++; }
      this.gl.deleteQuery(x.q);
    }
    this.began ||= now;
    if (!this.t0) { if (now - this.began > REST * 1000) this.t0 = now; this.say(SECONDS); return; }
    if (now > this.t0) { this.frames.push(now - last); this.cpu += cpu; const i = this.view.info(); this.calls = Math.max(this.calls, i.drawCalls); this.tris = Math.max(this.tris, i.triangles); }
    const gone = (now - this.t0) / 1000;
    this.say(SECONDS - gone);
    if (gone < SECONDS) return;
    const F = this.frames.slice().sort((a, b) => b - a), n = Math.max(1, Math.round(F.length / 100)), slow = F.slice(0, n).reduce((a, b) => a + b, 0) / n;
    this.rows.push({ name: RUNS[this.run][0], fps: (F.length * 1000) / F.reduce((a, b) => a + b, 0), slow: 1000 / slow, gpu: this.gpuN ? this.gpu / this.gpuN : null, cpu: this.cpu / F.length, calls: this.calls, tris: this.tris });
    if (++this.run < RUNS.length) this.next(); else this.finish();
  }
  say(left) { this.box.textContent = `성능 재는 중 ${this.run + 1}/${RUNS.length}: ${RUNS[this.run][0]}\n${Math.max(0, left).toFixed(0)}초 남음. 끝날 때까지 이 창을 앞에 두세요.`; }
  finish() {
    this.on = false;
    const gl = this.gl, dbg = gl.getExtension('WEBGL_debug_renderer_info'), name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), c = (s, w) => String(s).padStart(w);
    this.result = { screen: `${gl.drawingBufferWidth} x ${gl.drawingBufferHeight}`, gpu: name, rows: this.rows };
    this.box.textContent = `성능 재기 결과 (이 화면을 사진으로 보내 주세요)\n화면 크기 ${this.result.screen}\n그래픽카드 ${name}\n\n  평균  느린1%   카드시간   스크립트   명령    삼각형\n${this.rows.map((r) => `${c(r.fps.toFixed(0), 6)} ${c(r.slow.toFixed(0), 6)} ${c(r.gpu === null ? '-' : `${r.gpu.toFixed(1)}ms`, 9)} ${c(`${r.cpu.toFixed(1)}ms`, 9)} ${c(r.calls, 6)} ${c(r.tris.toLocaleString(), 9)}  ${r.name}`).join('\n')}\n\n(누르면 닫힙니다)`;
    this.page.options.scene = this.back; this.page.done();
  }
}
