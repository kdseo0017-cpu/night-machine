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
  private every = 1;
  private turn = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.able = gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null;
  }

  /** `every` = only one picture in so many is asked about. */
  on(on: boolean, every = 1): void {
    this.on_ = on && this.able;
    this.every = every;
    this.total = this.count = this.turn = 0;
    for (const q of this.queries.splice(0)) this.gl.deleteQuery(q);
  }

  before(): void {
    if (!this.on_ || this.turn++ % this.every !== 0 || this.queries.length > 8) return;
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

  /** Milliseconds of all pictures it was asked about since it was switched on, and how many they are. */
  get sum(): { ms: number; pictures: number } {
    return { ms: this.total, pictures: this.count };
  }

  /** Milliseconds per picture since it was switched on, or null when the card does not tell. */
  get mean(): number | null {
    return this.count > 0 ? this.total / this.count : null;
  }
}
