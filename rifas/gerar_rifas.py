import sys
from PIL import Image, ImageOps, ImageChops
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white, black
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

src = Image.open(sys.argv[1]).convert("RGB")
W,H = src.size
# take the white band, crop to content
band = src.crop((0, int(H*0.27), W, int(H*0.73)))
g = ImageOps.invert(band.convert("L")).point(lambda v: 255 if v>25 else 0)
bbox = g.getbbox()
logo = band.crop(bbox)
pad=10; logo = ImageOps.expand(logo, pad, fill="white")
logo.save("logo_crop.png")

pdfmetrics.registerFont(TTFont("B","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
TAN=HexColor("#D9A066"); DARK=HexColor("#1b1b1b"); OLIVE=HexColor("#5b5a2e")
pw,ph=A4; M=8*mm; cols=rows=5
cw=(pw-2*M)/cols; chh=(ph-2*M-8*mm)/rows
c=canvas.Canvas(sys.argv[2], pagesize=A4)
c.setTitle("Rifas Old Boys Airsoft 1-80")
lr=ImageReader(logo); lw,lh=logo.size
N=80; per=cols*rows
for start in range(1,N+1,per):
    # header
    c.setFillColor(DARK); c.setFont("B",11)
    c.drawCentredString(pw/2, ph-M-5*mm, "OLD BOYS AIRSOFT  ·  SORTEIO  ·  RIFAS %d–%d" % (start, min(start+per-1,N)))
    top=ph-M-8*mm
    for i in range(per):
        n=start+i
        if n>N: break
        r,col=divmod(i,cols)
        x=M+col*cw; y=top-(r+1)*chh
        g2=1.6*mm
        bx,by,bw,bh=x+g2,y+g2,cw-2*g2,chh-2*g2
        # card
        c.setStrokeColor(DARK); c.setLineWidth(1.2); c.setFillColor(white)
        c.roundRect(bx,by,bw,bh,3*mm,stroke=1,fill=1)
        # inner thin tan border
        c.setStrokeColor(TAN); c.setLineWidth(0.6)
        c.roundRect(bx+1.2*mm,by+1.2*mm,bw-2.4*mm,bh-2.4*mm,2.2*mm,stroke=1,fill=0)
        # number banner
        nh=13*mm
        c.setFillColor(DARK)
        c.roundRect(bx+2.5*mm,by+2.5*mm,bw-5*mm,nh,2*mm,stroke=0,fill=1)
        c.setFillColor(TAN); c.setFont("B",26)
        c.drawCentredString(bx+bw/2, by+2.5*mm+nh/2-9.3, f"{n:02d}")
        c.setFont("B",6); c.setFillColor(white)
        c.drawString(bx+4*mm, by+2.5*mm+nh-3.2*mm, "Nº")
        # logo area
        ay=by+2.5*mm+nh+1*mm; ah=bh-(ay-by)-3*mm; aw=bw-6*mm
        s=min(aw/lw, ah/lh); dw,dh=lw*s,lh*s
        c.drawImage(lr, bx+(bw-dw)/2, ay+(ah-dh)/2, dw, dh, mask=None)
    # cut guides
    c.setStrokeColor(HexColor("#999999")); c.setLineWidth(0.3); c.setDash(2,2)
    used=min(per,N-start+1); ur=-(-used//cols); uc=min(cols,used)
    for k in range(cols+1):
        xx=M+k*cw; c.line(xx, top-ur*chh-2*mm, xx, top+2*mm)
    for k in range(ur+1):
        yy=top-k*chh; c.line(M-2*mm, yy, pw-M+2*mm, yy)
    c.setDash()
    c.setFont("B",6); c.setFillColor(HexColor("#777777"))
    c.drawCentredString(pw/2, M-4*mm, "Recortar pelas linhas tracejadas")
    c.showPage()
c.save()
