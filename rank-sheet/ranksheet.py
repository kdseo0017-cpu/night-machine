from PIL import Image, ImageDraw, ImageFont
import subprocess
T=subprocess.run("TZ=Asia/Seoul date '+%m-%d %H:%M'",shell=True,capture_output=True,text=True).stdout.strip()
F=lambda n,w='Medium': ImageFont.truetype(f'/root/.fonts/Pretendard-{w}.otf',n)
W,H=820,610; g=Image.new('RGB',(2*W,44+2*H+8+38),(24,24,24)); d=ImageDraw.Draw(g)
for x,t in [(64,'기본 포탑'),(237,'화염 포탑'),(409,'박격포'),(627,'기관포'),(W+97,'테르밋포'),(W+357,'다연장 로켓'),(W+615,'레일건')]:
    w=d.textlength(t,font=F(22)); d.text((max(6,x-w/2),9),t,font=F(22),fill=(255,206,120) if t=='기관포' else (232,228,218))
for r,(k,n) in enumerate([('day','낮'),('night','밤')]):
    y=44+r*(H+8)
    for c,f in enumerate('ab'): g.paste(Image.open(f'rk-{f}-{k}.png').convert('RGB').crop((0,80,W,80+H)),(c*W,y))
    d.text((12,y+H-34),n,font=F(22),fill=(255,255,255),stroke_width=2,stroke_fill=(0,0,0))
d.text((12,g.height-30),f'{T}   모두 같은 축척, 바깥(위쪽)을 겨눈 모습. 바닥 한 칸이 게임의 한 칸입니다. 기관포와 큰 무기 셋은 한 칸 외벽 바로 뒤에 놓았습니다.',font=F(17),fill=(200,196,186))
n=f"ranks-{T.replace(' ','-').replace(':','-')}.png"; g.save(n); print(n)
