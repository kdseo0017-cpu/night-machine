import * as T from 'three'

// HDR scene → two quarter-size scattering passes → contact shading and film response.
const vertexShader = `
varying vec2 u;
void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`
const extract = `
uniform sampler2D src;
uniform vec2 unit;
varying vec2 u;
void main(){
  vec3 sum=vec3(0.);
  for(int i=-1;i<=1;i+=2) for(int j=-1;j<=1;j+=2){
    vec3 c=texture2D(src,u+vec2(float(i),float(j))*unit).rgb;
    sum+=min(c,vec3(12.))*smoothstep(.5,1.25,max(max(c.r,c.b),c.g));
  }
  gl_FragColor=vec4(sum*.25,1.);
}`
const blur = `
uniform sampler2D src;
uniform vec2 stepUV;
varying vec2 u;
void main(){
  vec3 sum=vec3(0.);
  for(int i=-6;i<=6;i++){
    vec2 p=u+float(i)*stepUV;
    vec3 c=texture2D(src,p).rgb;
    sum+=c*exp(-.063*float(i*i));
  }
  gl_FragColor=vec4(sum*.144,1.);
}`
const combine = `
uniform sampler2D src,glare,depth;
uniform vec2 pixel;
varying vec2 u;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.0058388))));}
void main(){
  vec3 c=texture2D(src,u).rgb;
  float z=texture2D(depth,u).r;
  float n=hash(gl_FragCoord.xy);
  float occ=0.;
  vec2 dir=vec2(cos(6.283*n),sin(6.283*n));
  // Orthographic depth differences measured in tile units
  for(int i=0;i<14;i++){
    float r=(.8+float(i)*.86);
    float dz=(z-texture2D(depth,u+pixel*dir*r).r)*99.9;
    occ+=smoothstep(.009,.045+.008*r,dz)*(1.-smoothstep(1.4,2.6,dz))/(1.+r*.12);
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  c*=exp(-occ*.224);
  c+=texture2D(glare,u).rgb*.84;
  c*=1.-.93*dot(u-.5,u-.5);
  c=c*(1.+c*.21)/(1.+c);
  c=mix(12.92*c,1.055*pow(c,vec3(.416667))-.055,step(.0031308,c));
  gl_FragColor=vec4(c+(n-.5)*.016*min(1.,c.g*22.),1.);
}`
export function optics(renderer) {
  const target = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const world = target(),
    horizontal = target(),
    glow = target()
  world.depthBuffer = true
  world.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  world.samples = 4
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    camera = new T.Camera()
  quad.frustumCulled = false
  function pass(fragmentShader, props, defines = {}) {
    const uniforms = {}
    for (const [key, value] of Object.entries(props)) uniforms[key] = { value }
    return new T.ShaderMaterial({
      uniforms,
      defines,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
  }
  const dx = new T.Vector2(),
    dy = new T.Vector2(),
    pixel = new T.Vector2()
  const unit = new T.Vector2()
  const e = pass(extract, { src: world.texture, unit })
  const a = pass(blur, { src: glow.texture, stepUV: dx })
  const b = pass(blur, { src: horizontal.texture, stepUV: dy })
  const c = pass(combine, { src: world.texture, glare: glow.texture, depth: world.depthTexture, pixel })
  function screen(material, out) {
    renderer.setRenderTarget(out)
    quad.material = material
    renderer.render(quad, camera)
  }
  return (scene, view) => {
    const { width: w, height: h } = renderer.domElement
    world.setSize(w, h)
    horizontal.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    glow.setSize(horizontal.width, horizontal.height)
    dx.set(1 / horizontal.width, 0)
    dy.set(0, 1 / horizontal.height)
    pixel.set(1 / w, 1 / h)
    renderer.setRenderTarget(world)
    renderer.render(scene, view)
    unit.set(1 / w, 1 / h)
    screen(e, glow)
    screen(a, horizontal)
    screen(b, glow)
    screen(c, null)
  }
}
