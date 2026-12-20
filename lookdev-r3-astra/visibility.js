// Mock game-side line of sight. A ray may leave from any face of the candidate.
// Check every crossed boundary, including both walls at a closed diagonal corner.
export function placement(map, x, y, radius) {
  const cells = []
  const blocked = (u, v) => '#TMD'.includes(map[v]?.[u])
  function clear(u, v, X, Y) {
    const dx = X - u,
      dy = Y - v,
      sx = Math.sign(dx),
      sy = Math.sign(dy)
    let i = x,
      j = y
    while (i !== X || j !== Y) {
      const tx = i === X ? Infinity : (i + sx * 0.5 - u) / dx
      const ty = j === Y ? Infinity : (j + sy * 0.5 - v) / dy
      if (Math.abs(tx - ty) < 1e-8) {
        if (blocked(i + sx, j) && blocked(i, j + sy)) return false
        i += sx
        j += sy
      } else if (tx < ty) i += sx
      else j += sy
      if (blocked(i, j)) return false
    }
    return true
  }
  const offsets = [-0.499, 0, 0.499]
  for (let j = y - radius; j <= y + radius; j++)
    for (let i = x - radius; i <= x + radius; i++) {
      if (Math.hypot(i - x, j - y) > radius) continue
      const visible = offsets.some((a) => offsets.some((b) => clear(x + a, y + b, i, j)))
      cells.push({ x: i, y: j, visible })
    }
  return { x, y, allowed: map[y]?.[x] === '#', cells }
}
