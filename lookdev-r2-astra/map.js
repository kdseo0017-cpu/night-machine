const base = `          #####
T##########x..#########T
#.b.b.b.b.#...#m.srr.#.#
#.b.b.b.b.#.L.#m.....#s#
#.........#...#......#.#
#...tt....#..x#.....x#.#
#.........#...#......#.#
#########D##D##......#s#
#.......#.....##D#####.#
#.fffff.#...GGG......D.#
#s......D...GGG..##D##.#
#.fffff.#...GGG..#x.x#s#
#.......#........#x..#.#
###########M....########
#xxx..k.ww.#....#......#
#..........#....#.RRRR.#
#..tt......D....D.....s#
#.......xx.#....#x.....#
#.......xx.#.s..#x...xx#
T######################T`;
const start = `T#######T
#L......#
#.RRRR..#
#......s#
#s.GGG..#
#..GGG.s#
#..GGG..#
#.......#
T#######T`;
export function frame(id) {
  const mini = id === "start",
    raid = ["day", "night", "breach", "start"].includes(id),
    night = raid && id !== "day";
  const grid = (mini ? start : base)
    .split("\n")
    .map((row) => row.padEnd(mini ? 9 : 24));
  if (id === "breach") grid[9] = grid[9].slice(0, 23) + "!";
  const ox = mini ? 716 : raid ? 393 : 546,
    oy = mini ? 396 : 198;
  const cells = grid
    .flatMap((row, j) =>
      Array.from(row, (c, i) => ({ c, i, j, x: i * 36, y: j * 36 })),
    )
    .filter((t) => t.c != " ");
  return { id, mini, raid, night, grid, cells, ox, oy };
}
