// The review page works from disk with no web server or packages.
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const mode = document.querySelector("#mode"),
  scene = document.querySelector("#scene"),
  hole = document.querySelector("#hole");
const compare = document.querySelector("#compare"),
  save = document.querySelector("#save");
const photo = async (src) => {
  const img = new Image();
  img.src = window.embeddedShots?.[src] ?? src;
  await img.decode();
  return img;
};
let reference = null,
  serial = 0;
const current = () =>
  hole.getAttribute("aria-pressed") === "true" ? "breach" : scene.value;
async function show(type, id) {
  const token = ++serial;
  mode.textContent = type;
  scene.value = id === "breach" ? "night" : id;
  hole.hidden = scene.value !== "night";
  hole.setAttribute("aria-pressed", id === "breach");
  const side = compare.getAttribute("aria-pressed") === "true";
  const cols = side ? (reference ? 3 : 2) : 1;
  const frames = await Promise.all(
    (side ? ["2D", "3D"] : [type]).map((t) =>
      photo("shots/" + t.toLowerCase() + "-" + id + ".png"),
    ),
  );
  if (token !== serial) return;
  canvas.width = 1920 * cols;
  canvas.height = side ? 1160 : 1080;
  canvas.style.width = side ? "100%" : "";
  ctx.fillStyle = "#10151b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffc377";
  ctx.font = "bold 40px system-ui";
  if (side && reference) {
    const n = {
      day: 0,
      night: 1,
      breach: 2,
      dark: 3,
      start: 1,
      wall: 0,
      floor: 0,
    }[id];
    const w = reference.width / 2,
      h = reference.height / 2;
    ctx.drawImage(
      reference,
      (n % 2) * w,
      Math.floor(n / 2) * h,
      w,
      h,
      0,
      80,
      1920,
      1080,
    );
    ctx.fillText("디렉터가 고른 레퍼런스   /   0" + (n + 1), 36, 55);
  }
  frames.forEach((img, i) => {
    const x = 1920 * (i + cols - frames.length);
    ctx.drawImage(img, x, side ? 80 : 0);
    if (side)
      ctx.fillText(
        (i ? "3D" : "2D") +
          "   /   " +
          (id === "breach"
            ? "밤 습격 · 벽 파손"
            : scene.selectedOptions[0].text),
        x + 36,
        55,
      );
  });
  save.hidden = !side;
  mode.disabled = side;
}
const update = () => show(mode.textContent, scene.value);
mode.onclick = () => show(mode.textContent === "2D" ? "3D" : "2D", current());
scene.onchange = update;
document.querySelector("#next").onclick = () => {
  scene.selectedIndex = (scene.selectedIndex + 1) % scene.length;
  update();
};
hole.onclick = () =>
  show(mode.textContent, current() === "breach" ? "night" : "breach");
compare.onclick = () => {
  compare.setAttribute(
    "aria-pressed",
    compare.getAttribute("aria-pressed") !== "true",
  );
  show(mode.textContent, current());
};
document.querySelector("input").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  reference = await createImageBitmap(file);
  compare.setAttribute("aria-pressed", true);
  show(mode.textContent, current());
};
save.onclick = () => {
  const a = document.createElement("a");
  a.download = "comparison-" + current() + ".png";
  try {
    a.href = canvas.toDataURL();
    a.click();
  } catch {
    alert(
      "이 브라우저에서는 컴퓨터에서 직접 연 그림의 저장이 제한됩니다. README의 로컬 서버로 열어 주세요.",
    );
  }
};
update();
