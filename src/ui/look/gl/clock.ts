/** Asks the graphics card how long it takes for a picture, where the browser lets it be asked. */
const TIME_ELAPSED = 0x88bf;
const DISJOINT = 0x8fbb;

export class CardClock {
  private readonly able: boolean;
  private readonly queries: WebGLQuery[] = [];
  private open = false;
  private total = 0;
  private count = 0;
  private on_ = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.able = gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null;
  }

  on(on: boolean): void {
    this.on_ = on && this.able;
    this.total = this.count = 0;
    for (const q of this.queries.splice(0)) this.gl.deleteQuery(q);
  }

  before(): void {
    if (!this.on_ || this.queries.length > 8) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(TIME_ELAPSED, q);
    this.queries.push(q);
    this.open = true;
  }

  after(): void {
    const { gl, queries } = this;
    if (this.open) gl.endQuery(TIME_ELAPSED);
    this.open = false;
    while (queries[0] && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = queries.shift() as WebGLQuery;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      if (!gl.getParameter(DISJOINT)) {
        this.total += ns / 1e6;
        this.count++;
      }
      gl.deleteQuery(q);
    }
  }

  /** Milliseconds per picture since it was switched on, or null when the card does not tell. */
  get mean(): number | null {
    return this.count > 0 ? this.total / this.count : null;
  }
}
