import { placement } from "./placement.js";
import { build } from "./model.js";
import { terrain, effects } from "./effects.js";
import { frame } from "./map.js";
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const mode = document.querySelector("#mode"),
  scene = document.querySelector("#scene"),
  hole = document.querySelector("#hole");
window.show = async (type, id) => {
  mode.textContent = type;
  scene.value = id === "breach" ? "night" : id;
  hole.hidden = scene.value !== "night";
  hole.setAttribute("aria-pressed", id === "breach");
  const f = frame(id);
  ctx.fillStyle = "#0c1118";
  ctx.fillRect(0, 0, 1920, 1080);
  const { render } = await import("./" + type.toLowerCase() + "/render.js");
  const m = build(f);
  terrain(ctx, f);
  render(ctx, f, m);
  effects(ctx, f, m);
  if (["floor", "wall"].includes(id)) placement(ctx, f);
};
const update = () => show(mode.textContent, scene.value);
mode.onclick = () =>
  show(
    mode.textContent === "2D" ? "3D" : "2D",
    hole.getAttribute("aria-pressed") === "true" ? "breach" : scene.value,
  );
scene.onchange = update;
document.querySelector("#next").onclick = () => {
  scene.selectedIndex = (scene.selectedIndex + 1) % scene.length;
  update();
};
hole.onclick = () =>
  show(
    mode.textContent,
    hole.getAttribute("aria-pressed") === "true" ? "night" : "breach",
  );
await update();
