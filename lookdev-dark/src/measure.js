// The button that measures speed: plays the heaviest eight seconds of every kind of scene one after the other and lays the numbers on the
// screen. Nothing is stored and nothing leaves the page.
//
//   average fps      pictures shown in the time / the time
//   slowest 1 %      the average rate of the slowest hundredth of the pictures (what a stutter feels like)
//   graphics card    the card's own time per picture, where the browser tells it (a screen that refreshes 60 times a
//                    second hides every difference above 60; this number does not)
export const STEPS = [
  { name: '1. 어둠이 온다', scene: 'come', from: 2 },
  { name: '2. 달린다', scene: 'run', from: 5 },
  { name: '3. 멈춘다 (눈들이 덮칠 때)', scene: 'host', from: 14 },
  { name: '5. 빛이 돌아온다', scene: 'dawn', from: 2 },
];
const SECONDS = 8, REST = 0.8; // seconds measured, seconds of running-in before them

export class Measure {
  constructor(renderer, box) {
    this.gl = renderer.getContext();
    this.box = box;
    this.on = false;
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.queries = [];
    box.onclick = () => { if (!this.on) box.style.display = 'none'; };
  }
  /** apply(step): show that scene; restart(step): play it from its heavy part; done(): give the page back as it was. */
  start(apply, restart, done) {
    Object.assign(this, { on: true, apply, restart, done, step: 0, rows: [] });
    this.box.style.display = 'block';
    this.next();
  }
  next() {
    this.apply(STEPS[this.step]);
    this.restart(STEPS[this.step]);
    this.t0 = 0; this.frames = []; this.gpu = 0; this.gpuN = 0; this.open = false;
  }
  /** Around the drawing of one picture. */
  before() {
    if (!this.on || !this.timer || !this.t0 || this.queries.length > 8) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q);
    this.queries.push({ q, step: this.step }); this.open = true;
  }
  after(now, last) {
    if (!this.on) return;
    if (this.open) { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.open = false; }
    while (this.queries.length && this.gl.getQueryParameter(this.queries[0].q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const x = this.queries.shift(), ns = this.gl.getQueryParameter(x.q, this.gl.QUERY_RESULT);
      if (x.step === this.step && !this.gl.getParameter(this.timer.GPU_DISJOINT_EXT)) { this.gpu += ns / 1e6; this.gpuN++; }
      this.gl.deleteQuery(x.q);
    }
    this.began ||= now;
    if (!this.t0) { if (now - this.began > REST * 1000) { this.t0 = now; this.restart(STEPS[this.step]); } return; }
    if (now > this.t0) this.frames.push(now - last);
    const gone = (now - this.t0) / 1000;
    this.box.textContent = `성능 재는 중 ${this.step + 1}/${STEPS.length}: ${STEPS[this.step].name}\n${Math.max(0, SECONDS - gone).toFixed(0)}초 남음. 끝날 때까지 이 창을 앞에 두세요.`;
    if (gone < SECONDS) return;
    const F = this.frames.slice().sort((a, b) => b - a), n = Math.max(1, Math.round(F.length / 100)), slow = F.slice(0, n).reduce((a, b) => a + b, 0) / n;
    this.rows.push({ name: STEPS[this.step].name, fps: (F.length * 1000) / F.reduce((a, b) => a + b, 0), slow: 1000 / slow, gpu: this.gpuN ? this.gpu / this.gpuN : null });
    this.began = 0;
    if (++this.step < STEPS.length) this.next(); else this.finish();
  }
  finish() {
    this.on = false;
    const gl = this.gl, dbg = gl.getExtension('WEBGL_debug_renderer_info'), name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    this.result = { screen: `${gl.drawingBufferWidth} x ${gl.drawingBufferHeight}`, gpu: name, rows: this.rows };
    const cell = (s, w) => String(s).padStart(w);
    this.box.textContent = `성능 재기 결과 (이 화면을 사진으로 보내 주세요)\n화면 크기 ${this.result.screen}\n그래픽카드 ${name}\n\n${cell('평균', 6)} ${cell('느린 1%', 7)} ${cell('카드 시간', 8)}\n` +
      this.rows.map((r) => `${cell(r.fps.toFixed(0), 7)} ${cell(r.slow.toFixed(0), 8)} ${cell(r.gpu === null ? '-' : r.gpu.toFixed(1) + ' ms', 11)}   ${r.name}`).join('\n') + '\n\n(누르면 닫힙니다)';
    this.done();
  }
}
