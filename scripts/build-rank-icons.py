from PIL import Image,ImageDraw
from math import sin,cos,pi
from pathlib import Path
for i,name in enumerate('recruit private corporal sergeant lieutenant captain major colonel general exodus_commander'.split()):
 for locked in [False,True]:
  im=Image.new('RGBA',(756,528)); d=ImageDraw.Draw(im)
  def poly(pts,c):d.polygon([(3*x,3*y) for x,y in pts],c)
  def shield(s,c):poly([(126+x*s,86+y*s) for x,y in [(-66,-50),(0,-78),(66,-50),(58,31),(0,80),(-58,31)]],c)
  accent='#727d87' if locked else '#ff394b' if i<4 else '#31dcff' if i<7 else '#ffb944'
  silver='#909ca5' if locked else '#e6f5ff'
  for s,c in [(1.04,'#06101b'),(1,silver),(.96,'#374d62'),(.91,accent),(.86,'#101d2c')]:shield(s,c)
  for side in [-1,1]:
   for y in [55,75,95]:
    poly([(126+side*x,y+v) for x,v in [(68,0),(100,-10),(89,6),(67,12)]],accent)
  for j in range(i%4+1 if i<4 else (i-4)%3+1):
   y=107-j*15
   poly([(84,y),(126,y+18),(168,y),(168,y+10),(126,y+29),(84,y+10)],silver if j else accent)
  count=1 if i<7 else i-5
  for k in range(count):
   x=126+(k-(count-1)/2)*24
   y=43 if i==3 else 50
   r=12 if count>1 or i==3 else 20
   poly([(x+sin(t*pi/5)*r*(.46 if t%2 else 1),y-cos(t*pi/5)*r*(.46 if t%2 else 1)) for t in range(10)],accent)
  if 4<=i<=6:
   for j in range(i-3):
    x=126+(j-(i-4)/2)*15
    poly([(x-5,72),(x+5,72),(x+5,83),(x-5,83)],accent)
  im.resize((252,176),Image.Resampling.LANCZOS).save('Images/ui/soldier-ranks/'+name+('-locked' if locked else '')+'-icon.png')
