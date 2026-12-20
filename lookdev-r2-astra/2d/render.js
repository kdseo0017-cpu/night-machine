export function render(ctx,f){ctx.fillStyle='#403b34';for(const {x,y} of f.cells)ctx.fillRect(f.ox+x-17,f.oy+y-17,34,34)}
