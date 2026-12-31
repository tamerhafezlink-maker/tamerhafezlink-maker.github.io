# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw, ImageFont
import arabic_reshaper
from bidi.algorithm import get_display

FB='/tmp/f2/expo-google-fonts-noto-kufi-arabic-0.4.3/package/'
def font(w,s):
    n={400:'Regular',600:'SemiBold',700:'Bold',800:'ExtraBold',900:'Black'}[w]
    return ImageFont.truetype('%s%d%s/NotoKufiArabic_%d%s.ttf'%(FB,w,n,w,n), s)

NAVY=(14,30,53); ORANGE=(249,115,22); INK=(19,35,60); GRAY=(108,125,150)
LINE=(226,232,242); AMBER_BG=(255,247,235); AMBER=(154,70,8); WHITE=(255,255,255)
CARD=(247,249,252); MUTED=(170,187,212)
GREEN_BG=(236,253,245); GREEN=(6,95,70); GREEN_LINE=(167,243,208)

def rtl(t): return get_display(arabic_reshaper.reshape(t))
def tw(d,t,f):
    b=d.textbbox((0,0),rtl(t),font=f); return b[2]-b[0]
def dr(d,xr,y,t,f,fill):
    s=rtl(t); w=tw(d,t,f); d.text((xr-w,y),s,font=f,fill=fill); return w
def wrap(d,t,f,maxw):
    out=[];cur=''
    for w in t.split():
        c=(cur+' '+w).strip()
        if tw(d,c,f)<=maxw or not cur: cur=c
        else: out.append(cur); cur=w
    if cur: out.append(cur)
    return out

W=1080; M=64; CW=W-2*M
img=Image.new('RGB',(W,2600),WHITE); d=ImageDraw.Draw(img)

# ---------- header ----------
d.rectangle([0,0,W,372],fill=NAVY); d.rectangle([0,372,W,384],fill=ORANGE)
dr(d,W-M,66,'النسخة الكاملة وصلت — v16.14.55',font(900,54),WHITE)
dr(d,W-M,160,'كل الداتا معاك على أي جهاز من أول فتحة',font(400,31),MUTED)
dr(d,W-M,240,'المنيو + الطلبات + العملاء + المخزون',font(700,29),ORANGE)

y=424
f_n=font(800,36); f_h=font(700,34); f_b=font(400,28)
steps=[
 ('افتح البرنامج واعمل تحديث للصفحة مرتين','بُص تحت — لازم مكتوب v16.14.55'),
 ('افتح من جهاز جديد أو نافذة خاصة','مش هتلاقي البرنامج فاضي: المنيو والطلبات والعملاء موجودين على طول'),
 ('ادخل شاشة الطلبات','لازم تلاقي 487 طلب — وآخر طلب O-1547 بتاريخ 31-12'),
 ('بُص على شريط الأقسام في الكاشير','9 أقسام كاملة: «برجر» و «وجبات» و «الإضافات» ظاهرين'),
 ('افتح أي طلب وشوف التفاصيل','الضريبة مكتوبة VAT 12% — والطاولات بتنزل فاضية'),
]
LH=int(28*1.9)
for i,(t,sub) in enumerate(steps,1):
    lines=wrap(d,sub,f_b,CW-170)
    hh=24+44+12+len(lines)*LH+26
    d.rounded_rectangle([M,y,W-M,y+hh],radius=20,fill=CARD,outline=LINE,width=2)
    d.ellipse([W-M-92,y+20,W-M-22,y+90],fill=ORANGE)
    nn=str(i); nb=d.textbbox((0,0),nn,font=f_n); nw=nb[2]-nb[0]
    d.text((W-M-57-nw/2,y+55-(nb[3]-nb[1])/2-nb[1]),nn,font=f_n,fill=WHITE)
    dr(d,W-M-112,y+24,t,f_h,INK)
    yy=y+24+44+12
    for ln in lines: dr(d,W-M-34,yy,ln,f_b,GRAY); yy+=LH
    y+=hh+18

# ---------- green box ----------
y+=10
head='إيه اللي بيجي جاهز على أي جهاز'
l1='أول ما تفتح البرنامج على جهاز جديد، بيلاقي شغل المطعم كله موجود — مش بيبدأ من الصفر.'
l2='والطلبات الجديدة بتتزامن مع Drive تلقائياً، فكل الأجهزة بتشوف نفس الأرقام.'
pills=['131 صنف منيو','487 طلب','24 عميل','4,569 حركة مخزون']
fp=font(600,25)
rows=[]; cur=[]; curw=0
for nm in pills:
    w=tw(d,nm,fp)+34
    if curw+w>CW-76 and cur: rows.append(cur); cur=[]; curw=0
    cur.append((nm,w)); curw+=w+12
if cur: rows.append(cur)
NLH=int(28*1.9)
l1l=wrap(d,l1,f_b,CW-80); l2l=wrap(d,l2,f_b,CW-80)
hh=28+50+12+len(l1l)*NLH+10+len(rows)*60+16+len(l2l)*NLH+26
d.rounded_rectangle([M,y,W-M,y+hh],radius=20,fill=GREEN_BG,outline=GREEN_LINE,width=3)
d.rounded_rectangle([M,y,W-M,y+10],radius=5,fill=GREEN)
dr(d,W-M-34,y+28,head,font(800,35),GREEN)
yy=y+28+50+12
for ln in l1l: dr(d,W-M-34,yy,ln,f_b,(17,94,70)); yy+=NLH
yy+=10
for row in rows:
    xr=W-M-30
    for nm,w in row:
        d.rounded_rectangle([xr-w,yy,xr,yy+50],radius=25,fill=WHITE,outline=GREEN_LINE,width=2)
        dr(d,xr-17,yy+11,nm,fp,(17,94,70))
        xr-=w+12
    yy+=60
yy+=16
for ln in l2l: dr(d,W-M-34,yy,ln,f_b,GREEN); yy+=NLH
y+=hh+22

# ---------- amber note ----------
head2='جهازك القديم مش هيتأثر'
l3='الأجهزة اللي عليها شغل بالفعل بتسيب بياناتها زي ما هي، وما بتتنقلش على الحزمة الجديدة.'
l4='النسخة الكاملة بتنزل مرة واحدة بس على الأجهزة الفاضية — عشان محدش يبدأ من الصفر.'
l3l=wrap(d,l3,f_b,CW-80); l4l=wrap(d,l4,f_b,CW-80)
hh2=28+46+10+len(l3l)*NLH+12+len(l4l)*NLH+28
d.rounded_rectangle([M,y,W-M,y+hh2],radius=20,fill=AMBER_BG,outline=(253,186,116),width=3)
d.rounded_rectangle([M,y,W-M,y+10],radius=5,fill=ORANGE)
dr(d,W-M-34,y+28,head2,font(800,35),AMBER)
yy=y+28+46+10
for ln in l3l: dr(d,W-M-34,yy,ln,f_b,(120,63,4)); yy+=NLH
yy+=12
for ln in l4l: dr(d,W-M-34,yy,ln,f_b,AMBER); yy+=NLH
y+=hh2+24

# ---------- tip strip ----------
tip='بعد التحديث الكاش القديم بيتشال لوحده — مش محتاج تعمل أي حاجة'
tl=wrap(d,tip,font(600,27),CW-80)
TH=int(27*1.9)
hh3=24+len(tl)*TH+8
d.rounded_rectangle([M,y,W-M,y+hh3],radius=16,fill=(238,242,248))
yy=y+24
for ln in tl: dr(d,W-M-34,yy,ln,font(600,27),(63,80,108)); yy+=TH
y+=hh3+22

# ---------- footer ----------
d.rounded_rectangle([M,y,W-M,y+150],radius=20,fill=NAVY)
dr(d,W-M-34,y+32,'أي حاجة مش زي ما قلنا: ابعتلي صورة الشاشة',font(700,31),WHITE)
dr(d,W-M-34,y+88,'وأنا هتابعها على طول — من غير ما تقفل يوم شغل',font(400,27),MUTED)
y+=150+26

img=img.crop((0,0,W,y))
out='/home/user/tamerhafezlink-maker.github.io/borgy-burger/client-test-card-v16.14.55.png'
img.save(out,optimize=True)
print('saved',img.size)
