// Sample rays from the center and corners of the prospective mounting tile.
export function placement(c, f) {
  const valid = f.id === "wall";
  const X = valid ? 23 : 6,
    Y = valid ? 6 : 4,
    R = 7;
  const blocked = (i, j) => "#TMD".includes(f.grid[j]?.[i] || " ");
  function visible(i, j) {
    for (let [dx, dy] of [
      [0, 0],
      [0.49, 0.49],
      [-0.49, 0.49],
      [0.49, -0.49],
      [-0.49, -0.49],
    ]) {
      let clear = true;
      for (let k = 1; k < 160; k++) {
        let t = k / 160,
          x = Math.round((1 - t) * (X + dx) + t * i),
          y = Math.round((1 - t) * (Y + dy) + t * j);
        if ((x !== X || y !== Y) && (x !== i || y !== j) && blocked(x, y)) {
          clear = false;
          break;
        }
      }
      if (clear) return true;
    }
    return false;
  }
  const region = new Set();
  c.save();
  c.translate(f.ox, f.oy);
  for (let i = X - R; i <= X + R; i++)
    for (let j = Y - R; j <= Y + R; j++) {
      if (Math.hypot(i - X, j - Y) > R) continue;
      if (visible(i, j)) {
        region.add(i + "," + j);
        continue;
      }
      c.save();
      c.translate(i * 36 - 18, j * 36 - 18);
      c.beginPath();
      c.rect(0, 0, 36, 36);
      c.clip();
      c.strokeStyle = "#ffeadb60";
      c.lineWidth = 1.5;
      for (let t = -36; t < 36; t += 9) {
        c.beginPath();
        c.moveTo(t, 36);
        c.lineTo(t + 36, 0);
        c.stroke();
      }
      c.restore();
    }
  for (let key of region) {
    let [i, j] = key.split(",").map(Number);
    for (let [u, v] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      if (region.has(i + u + "," + (j + v))) continue;
      c.save();
      c.translate(i * 36, j * 36);
      c.rotate(Math.atan2(v, u));
      let g = c.createLinearGradient(18, 0, -18, 0);
      g.addColorStop(0, "#ffffffae");
      g.addColorStop(1, "#ffffff00");
      c.fillStyle = g;
      c.fillRect(-18, -18, 36, 36);
      c.fillStyle = "#fff";
      c.fillRect(15, -18, 3, 36);
      c.restore();
    }
  }
  c.translate(X * 36, Y * 36);
  c.fillStyle = valid ? "#48ed8b" : "#ff4a41";
  c.fillRect(-18, -18, 36, 36);
  for (let [r, color] of [
    [14, "#201f21"],
    [12, "#bfb5a8"],
    [9, "#59504a"],
  ]) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, r, 0, 6.3);
    c.fill();
  }
  for (let y of [-4, 4]) {
    c.fillStyle = "#231f20";
    c.fillRect(0, y - 3, 17, 6);
    c.fillStyle = "#d4cbbb";
    c.fillRect(1, y - 2, 15, 3);
  }
  c.restore();
}
