"""Puts stills on one sheet under each other with a line of text over it: python sheet.py out.jpg "title" font.otf a.png [b.png ...]"""
import sys

from PIL import Image, ImageDraw, ImageFont

out, title, font, *files = sys.argv[1:]
pics = [Image.open(f).convert('RGB') for f in files]
w, h, bar = pics[0].width, pics[0].height, 44
sheet = Image.new('RGB', (w, bar + (h + 8) * len(pics) - 8), (12, 12, 13))
d = ImageDraw.Draw(sheet)
d.text((14, 8), title, font=ImageFont.truetype(font, 24), fill=(235, 235, 235))
for i, p in enumerate(pics):
    sheet.paste(p, (0, bar + i * (h + 8)))
    d.text((14, bar + i * (h + 8) + 10), str(i + 1), font=ImageFont.truetype(font, 24), fill=(235, 235, 235))
sheet.save(out, quality=93)
