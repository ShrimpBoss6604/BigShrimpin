(() => {
'use strict';
const $=id=>document.getElementById(id), canvas=$('board'), ctx=canvas.getContext('2d'), stage=$('stage');
const images={};for(const n of ['boss','shrimp','heads','obstacles','decor','bonefish-obstacles','kitchen-stations','runner','dining-props','bar-props','cooling-rack','ecosure-inspector']){images[n]=new Image();images[n].src='assets/'+n+'.png'}
const themes=[
 {name:'DINING ROOM',wall:'#b39a7f',light:'#554638',floor:'#ad7941',floor2:'#694629',trim:'#423025',accent:'#742e29',ceiling:'#241e1b',types:[0,1,5,7,10]},
 {name:'BAR',wall:'#d8cdb5',light:'#a7987e',floor:'#ad7941',floor2:'#694629',trim:'#3c3933',accent:'#766f62',ceiling:'#a18d71',types:[1,0,4,5,10]},
 {name:'KITCHEN',wall:'#bfc5c4',light:'#f2f0e7',floor:'#ad8564',floor2:'#795944',trim:'#626e70',accent:'#98a4a4',ceiling:'#e4e7df',types:[2,3,4,5,6,7,10]},
 {name:'WALK-IN COOLER',wall:'#93b9c5',light:'#d6edf3',floor:'#a1c4c7',floor2:'#688e99',trim:'#587987',accent:'#509fae',ceiling:'#cfedf1',types:[3,7,5,4,10]},
 {name:'PARKING LOT',wall:'#8db9cb',light:'#f9dba0',floor:'#7c8490',floor2:'#555e70',trim:'#4d636c',accent:'#e4a65e',ceiling:'#badced',types:[0,3,5,1]},
 {name:'CORPORATE OFFICE',wall:'#b4c5c1',light:'#e5e7d2',floor:'#9ca99d',floor2:'#6a8177',trim:'#507472',accent:'#346c77',ceiling:'#d2e1db',types:[7,1,4,0,6]}
];
const obsInfo=[
 {name:'WET FLOOR',action:'JUMP',type:'jump',w:.68,h:1.15},
 {name:'SERVER',action:'DODGE',type:'dodge',w:.69,h:1.52},
 {name:'DISHWASHER',action:'JUMP',type:'jump',w:1.0,h:.95},
 {name:'COOLING RACK',action:'DODGE',type:'dodge',w:.78,h:1.55},
 {name:'UTENSILS',action:'SLIDE',type:'slide',w:1.18,h:.8},
 {name:'SAUCE PUDDLE',action:'AVOID',type:'slip',w:1.02,h:.4},
 {name:'CHEF',action:'DODGE',type:'dodge',w:.80,h:1.53},
 {name:'PRODUCE',action:'JUMP',type:'jump',w:.95,h:1.0},
 {name:'GOLDEN SHRIMP',action:'COLLECT',type:'gold',w:.65,h:.6},
 {name:'FLYING FOOD',action:'DODGE',type:'dodge',w:.66,h:.42},
 {name:'ECOSURE INSPECTOR',action:'DODGE',type:'dodge',w:.74,h:1.52}
];
let W=900,H=650,S=1,DPR=1,portrait=false;const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*t,rand=(a,b)=>a+Math.random()*(b-a);
// Responsive vertical actions use the same game simulation and obstacle rules.
const JUMP_TIME=.90, SLIDE_TIME=.93, ACTION_GRACE=.13, MOVE_BUFFER=.24, CANCEL_WINDOW=.17, SWIPE_PX=16;
let jumpGrace=0,slideGrace=0,pendingMove='',pendingMoveT=0;
let windowFed=0,inspectorSeen=false;let scene='menu',time=0,total=0,score=0,fed=0,streak=0,misses=0,best=0,distance=30,speed=24,lane=0,playerX=0,bossLane=0,bossX=0,bossShift=4,turnTimer=2.5,phase='back',openTime=0,lookCount=0,frenzy=0,belly=0,react='',reaction=0,stumble=0,jump=0,slide=0,throwCD=0,spawnTimer=1.5,goldenTimer=23,nextArea=21,area=0,level=0,flash=0,shake=0,toastT=0,obs=[],projectiles=[],particles=[],floats=[],pointer=null,frameLast=0,soundCtx=null,muted=false;
try{best=+(localStorage.getItem('bigshrimpin-chase-best')||0);muted=localStorage.getItem('bigshrimpin-muted')==='true'}catch{}
function ready(n){let i=images[n];return i.complete&&i.naturalWidth>0}
function theme(){return themes[area]}
function resize(){const b=canvas.getBoundingClientRect();if(!b.width||!b.height)return;portrait=b.height>b.width;W=portrait?620:1160;H=W*b.height/b.width;DPR=Math.min(window.devicePixelRatio||1,2.5);S=b.width/W;canvas.width=Math.round(b.width*DPR);canvas.height=Math.round(b.height*DPR);ctx.setTransform(S*DPR,0,0,S*DPR,0,0)}
function geom(){const horizon=H*.24,ground=H*.88,lw=Math.min(W*.235,H*.35);return{horizon,ground,lw,cx:W*.5}}
function proj(l,z){const g=geom(),p=1/(1+Math.max(z,-10)*.0245);return{x:g.cx+l*g.lw*p,y:g.horizon+(g.ground-g.horizon)*p,p}}
function grad(x,y,x2,y2,a,b){const g=ctx.createLinearGradient(x,y,x2,y2);g.addColorStop(0,a);g.addColorStop(1,b);return g}
function rr(x,y,w,h,r,color,stroke=null,lw=2){ctx.beginPath();ctx.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));if(color){ctx.fillStyle=color;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function ellipse(x,y,rx,ry,color,stroke=null,lw=1.8){ctx.beginPath();ctx.ellipse(x,y,Math.max(0.1,rx),Math.max(0.1,ry),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function poly(points,color,stroke=null,lw=2){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function line(pts,color,w){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke()}
function txt(t,x,y,s=20,c='#fff3d1',align='center',stroke=null){ctx.font='bold '+s+'px Arial, sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';if(stroke){ctx.lineWidth=Math.max(2,s*.13);ctx.strokeStyle=stroke;ctx.strokeText(t,x,y)}ctx.fillStyle=c;ctx.fillText(t,x,y)}
function label(t,x,y,w,h,bg='#163c3c',fg='#fff1cf'){rr(x-w/2,y-h/2,w,h,h*.36,bg,'#ffeead99',1.2);txt(t,x,y,Math.min(12,h*.56),fg)}
function imageAt(n,x,y,w,h,rot=0){if(!ready(n))return false;let im=images[n];ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.drawImage(im,-w/2,-h/2,w,h);ctx.restore();return true}
const spriteCache={};
function sprite(n){if(!ready(n))return null;if(spriteCache[n])return spriteCache[n];const img=images[n];if((['obstacles','decor','bonefish-obstacles','kitchen-stations','runner','dining-props','bar-props','cooling-rack','ecosure-inspector'].includes(n))&&document.createElement){try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const target=c.getContext('2d',{willReadFrequently:true});target.drawImage(img,0,0);const bitmap=target.getImageData(0,0,c.width,c.height),d=bitmap.data;for(let i=3;i<d.length;i+=4){const a=d[i];d[i]=a<75?0:a>220?255:Math.round((a-75)/145*255)}target.putImageData(bitmap,0,0);spriteCache[n]=c;return c}catch{}}return img}
function sheet(n,col,row,cols,rows,x,y,w,h){const im=sprite(n);if(!im)return false;const sw=images[n].naturalWidth/cols,sh=images[n].naturalHeight/rows;ctx.drawImage(im,col*sw,row*sh,sw,sh,x-w/2,y-h,w,h);return true}
function cropSprite(n,rect,x,y,h,maxWidth=Infinity,flip=false){const im=sprite(n);if(!im)return false;const [sx,sy,sw,sh]=rect,w=Math.min(maxWidth,h*sw/sh);h=w*sh/sw;ctx.save();ctx.translate(x,y);if(flip)ctx.scale(-1,1);ctx.drawImage(im,sx,sy,sw,sh,-w/2,-h,w,h);ctx.restore();return true}
const runnerFrames=[[135, 8, 237, 497], [616, 8, 222, 497], [1125, 9, 293, 473], [38, 611, 498, 382], [581, 520, 308, 494], [1060, 537, 413, 470]];
const diningFrames=[[37, 87, 552, 521], [654, 104, 568, 507], [29, 704, 568, 496], [633, 688, 609, 536]];
const barFrames=[[23, 39, 601, 569], [661, 80, 552, 506], [106, 660, 435, 566], [646, 703, 385, 219], [1100, 663, 77, 501]];
const inspectorFrame=[231, 5, 549, 1530];
const coolingRackFrame=[93, 31, 902, 1406];
const bonefishFrames={1:[86,7,477,649],2:[628,20,546,636],6:[77,657,451,627],7:[599,657,569,619]};
function shrimpAt(x,y,s,rot=0,golden=false){ctx.save();ctx.translate(x,y);ctx.rotate(rot);if(golden){const pulse=1+Math.sin(time*8)*.12;ctx.shadowBlur=22*pulse;ctx.shadowColor='#ffdd40';ellipse(0,0,s*.59,s*.59,'#ffdc6485');ctx.shadowBlur=0;ctx.filter='sepia(1) saturate(2) brightness(1.45)'}ctx.shadowColor='#43271d77';ctx.shadowBlur=5;ctx.shadowOffsetY=3;if(!imageAt('shrimp',0,0,s,s))ellipse(0,0,s*.42,s*.38,golden?'#ffdc55':'#fa973e');ctx.restore()}
// Front-of-house furnishings and warm restaurant finishes (visuals only).
function diningArchitecture(hy){
 for(const side of [-1,1]){
   const xx=t=>W*.5+side*W*.5*t;
   const top=t=>lerp(hy-3,H*.06,t), rail=t=>lerp(hy+8,H*.40,t), low=t=>lerp(hy+21,H*.80,t);
   // Dark oak wainscoting, capped with the blue-black rails shown in the reference.
   poly([[xx(1),rail(1)],[xx(.18),rail(.18)],[xx(.18),low(.18)],[xx(1),low(1)]],grad(0,hy,0,H*.72,'#855b3c','#52341f'),'#3a2a20',1);
   for(let j=0;j<6;j++){let a=.18+.82*j/6,b=.18+.82*(j+1)/6;if(j%2===0)poly([[xx(a),rail(a)],[xx(b),rail(b)],[xx(b),low(b)],[xx(a),low(a)]],'#d9964d15');line([[xx(b),rail(b)],[xx(b),low(b)]],'#2d211b80',Math.max(1,b*3));}
   for(let j=1;j<5;j++){let k=j/5;line([[xx(.18),lerp(rail(.18),low(.18),k)],[xx(1),lerp(rail(1),low(1),k)]],'#cf9b6542',1.3)}
   line([[xx(1),rail(1)],[xx(.18),rail(.18)]],'#172b2d',Math.max(5,W*.013));line([[xx(1),rail(1)-2],[xx(.18),rail(.18)-1]],'#354548',1.8);
   line([[xx(1),low(1)],[xx(.18),low(.18)]],'#2a211c',Math.max(6,W*.011));
   // Warm recessed ceiling soffits and exposed dark perimeter.
   poly([[xx(1),H*.015],[xx(.18),hy-4],[xx(.19),hy*.81],[xx(.78),0]],'#302822');
   poly([[xx(.79),0],[xx(.19),hy*.81],[xx(.06),hy*.79],[xx(.46),0]],grad(0,0,0,hy,'#8b6f54','#5b493b'),'#3a2b22',1);
   for(let i=0;i<4;i++){const k=.23+(i/4)*.56;const x=xx(k*.76),y=lerp(hy*.79,H*.00,(k-.18)/.82);ellipse(x,y+4,Math.max(1,k*5),Math.max(1,k*2.2),'#ffe3a5')}
   // Fish-shaped warm wall sculptures, evocative of the restaurant decor.
   for(let j=0;j<3;j++){let k=.38+j*.23, fx=xx(k), fy=lerp(hy-5,H*.15,k),fw=Math.min(W*.12,H*.18)*k,fh=fw*.28;if(fx-fw*.6<8||fx+fw*.6>W-8)continue;ctx.save();ctx.shadowColor='#ffdba0';ctx.shadowBlur=12*k;ctx.translate(fx,fy);ctx.scale(side<0?1:-1,1);ctx.beginPath();ctx.moveTo(-fw*.43,0);ctx.bezierCurveTo(-fw*.23,-fh*.56,fw*.23,-fh*.48,fw*.50,-fh*.06);ctx.bezierCurveTo(fw*.20,fh*.53,-fw*.25,fh*.56,-fw*.43,0);ctx.lineTo(-fw*.69,-fh*.45);ctx.quadraticCurveTo(-fw*.59,0,-fw*.69,fh*.45);ctx.closePath();ctx.fillStyle='#c49a60a0';ctx.fill();ctx.strokeStyle='#f5d3a2';ctx.lineWidth=Math.max(1,k*1.8);ctx.stroke();ellipse(fw*.32,-fh*.08,Math.max(1,k*2),Math.max(1,k*2),'#61472b');ctx.restore();}
 }
}
function barArchitecture(hy){
 // Suspended acoustic ceiling in a warm neutral finish, converging rectangular grid.
 const cap=[[0,0],[W*.41,hy],[W*.59,hy],[W,0]];
 ctx.save();ctx.beginPath();cap.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.clip();
 ctx.fillStyle=grad(0,0,0,hy,'#9d876b','#c0b095');ctx.fillRect(0,0,W,hy);
 for(let x=-W*.25;x<=W*1.25;x+=W*.16)line([[x,0],[W*.5+(x-W*.5)*.17,hy]],'#63584990',1.6);
 for(let j=0;j<8;j++){const r=j/8,y=hy*(1-r*r);line([[0,y],[W,y]],'#6d605095',Math.max(.6,1.6*r))}
 for(let n=0;n<4;n++){const y=hy*(.12+n*.2);ellipse(W*(n%2?.66:.34),y,5,2.4,'#eee2ca')}
 ctx.restore();
 for(const side of [-1,1]){
   const xx=t=>W*.5+side*W*.5*t;
   const upper=t=>lerp(hy-1,H*.075,t),lower=t=>lerp(hy+23,H*.64,t);
   // White subway tile backsplash, with dark horizontal bar trim.
   const wall=[[xx(1),upper(1)],[xx(.18),upper(.18)],[xx(.18),lower(.18)],[xx(1),lower(1)]];
   poly(wall,grad(0,H*.08,0,H*.60,'#ece2ce','#b2a99b'));
   for(let row=0;row<=8;row++){let k=row/8;line([[xx(.18),lerp(upper(.18),lower(.18),k)],[xx(1),lerp(upper(1),lower(1),k)]],'#877f704f',1);
     for(let j=0;j<10;j++){const q=(j+(row%2)*.5)/10,t=.18+.82*q;if(t>.99)continue;line([[xx(t),lerp(upper(t),lower(t),k)],[xx(t),lerp(upper(t),lower(t),Math.min(1,k+.125))]],'#8f85775a',.9)}}
   line([[xx(1),lower(1)],[xx(.18),lower(.18)]],'#403e39',Math.max(4,W*.009));
   // Black-framed televisions mounted on the tiled wall, bright blue screens.
   for(let j=0;j<3;j++){
     const k=.36+j*.29,screenW=Math.min(W*.12,H*.21)*k,screenH=screenW*.60,fx=xx(k),fy=lerp(hy*.985,H*.19,k);
     if(fx-screenW*.5<3||fx+screenW*.5>W-3)continue;
     if(side<0&&j===1){
       ctx.save();ctx.translate(fx,fy);ctx.shadowColor='#fffce5';ctx.shadowBlur=14*k;
       const fw=screenW,fh=screenH;ellipse(-fw*.25,0,fw*.19,fh*.34,'#343431');line([[-fw*.12,0],[fw*.38,0]],'#343431',Math.max(2,fw*.056));for(let n=0;n<6;n++){let u=-fw*.10+n*fw*.074,v=fh*(.31-n*.036);line([[u-fw*.025,-v],[u,0],[u-fw*.025,v]],'#343431',Math.max(1,fw*.034))}poly([[fw*.36,0],[fw*.53,-fh*.27],[fw*.48,0],[fw*.53,fh*.27]],'#343431');ctx.shadowBlur=0;ellipse(-fw*.34,-fh*.10,fw*.024,fw*.024,'#efeadd');ctx.restore();continue;
     }
     if(ready('bar-props')&&cropSprite('bar-props',barFrames[3],fx,fy+screenH*.52,screenH*1.13,screenW*1.12))continue;
     rr(fx-screenW*.53,fy-screenH*.54,screenW*1.06,screenH*1.08,2,'#1b2022');
     rr(fx-screenW*.47,fy-screenH*.45,screenW*.94,screenH*.90,1,grad(fx,fy-screenH*.45,fx,fy+screenH*.45,'#229bd2','#144d85'));
     line([[fx-screenW*.45,fy+screenH*.11],[fx+screenW*.45,fy+screenH*.11]],'#58c7e6a0',1);
   }
   // Suspended frosted-glass tube pendants as in the actual bar.
   for(let j=0;j<4;j++){const k=.24+j*.23,fx=xx(k*.83),fy=lerp(hy*.98,H*.27,k),l=H*.12*k;if(ready('bar-props')&&cropSprite('bar-props',barFrames[4],fx,fy+l*.42,l*2.25,l*.45))continue;line([[fx,fy-l*1.65],[fx,fy-l*.4]],'#252321',Math.max(1,k*2));rr(fx-l*.09,fy-l*.43,l*.18,l*.43,2,'#282927');ctx.save();ctx.shadowColor='#fff3c4';ctx.shadowBlur=12*k;rr(fx-l*.099,fy-l*.10,l*.198,l*.54,2,'#fff4d5');ctx.restore()}
 }
}
function floor(){
 const t=theme(),g=geom(),out=area===4,hy=g.horizon;
 ctx.fillStyle=grad(0,0,0,hy,t.ceiling,t.light);ctx.fillRect(0,0,W,H);
 // A luminous far doorway and converging architecture.
 if(out){ellipse(W*.77,hy*.36,Math.min(W,H)*.071,Math.min(W,H)*.071,'#ffdd91');poly([[0,hy+1],[W*.16,hy-62],[W*.32,hy+1]],'#7b9ca5');poly([[W*.64,hy],[W*.82,hy-46],[W,hy]],'#837f87')}
 else {poly([[0,0],[W*.41,hy],[W*.59,hy],[W,0]],grad(0,0,0,hy,t.ceiling,t.light));poly([[0,0],[W*.41,hy],[W*.41,hy+58],[0,H]],grad(0,0,W*.5,hy,t.wall,t.trim));poly([[W,0],[W*.59,hy],[W*.59,hy+58],[W,H]],grad(W,0,W*.5,hy,t.wall,t.trim));const dw=Math.min(W*.16,H*.18);rr(W/2-dw/2,hy-32,dw,74,6,t.trim,'#d4bd9f',3);rr(W/2-dw*.39,hy-24,dw*.78,61,4,'#263e3d');rr(W/2-dw*.34,hy-19,dw*.68,47,4,grad(0,hy-19,0,hy+28,'#c6e2da','#93c3b6'))}
 const floorShape=[[W*.41,hy+2],[W*.59,hy+2],[W*1.30,H],[-W*.30,H]];
 if(out){ctx.fillStyle=grad(0,hy,0,H,t.floor2,t.floor);ctx.fillRect(0,hy,W,H-hy)}
 else{poly(floorShape,grad(0,hy,0,H,t.floor2,t.floor));
 // Architectural wall trim follows the perspective corridor.
 if(area===0)diningArchitecture(hy);
 if(area===1){barArchitecture(hy);const dw=Math.min(W*.105,H*.15);rr(W*.5-dw*.5,hy-25,dw,48,3,'#625b51','#bbb19f',2);rr(W*.5-dw*.43,hy-20,dw*.86,40,2,'#574338');}
 if(area===2){
   // Continuous stainless hood, baffle filters and backsplash over the cook line.
   for(const side of [-1,1]){
     const px=t=>W*.5+side*W*.5*t, fy=hy*.92;
     poly([[px(1),H*.10],[px(.18),fy],[px(.18),fy+H*.022],[px(1),H*.23]],grad(0,H*.10,0,H*.23,'#a9b4b5','#657579'),'#566568',1);
     poly([[px(1),H*.23],[px(.18),fy+H*.022],[px(.18),fy+H*.040],[px(1),H*.32]],grad(0,H*.18,0,H*.30,'#dce0dd','#8a9696'),'#637476',1.3);
     for(let j=0;j<15;j++){const a=(j+1)/15,t=.18+.82*a*a;const top=lerp(fy+H*.022,H*.23,(t-.18)/.82),bottom=lerp(fy+H*.040,H*.32,(t-.18)/.82);line([[px(t),top],[px(t),bottom]],'#4a5d6090',Math.max(1,t*2))}
     poly([[px(1),H*.32],[px(.18),fy+H*.04],[px(.18),hy+H*.035],[px(1),H*.65]],grad(0,H*.27,0,H*.66,'#aab6b7','#778587'),'#6b7878',1);
     line([[px(1),H*.35],[px(.18),fy+H*.043]],'#f4f6ec8c',2);
   }
 }
 if(area>1)for(let side of [-1,1]){const nearX=side<0?0:W,fX=W*.5+side*W*.09;line([[nearX,H*.42],[fX,hy+7]],t.trim,Math.max(4,W*.012));line([[nearX,H*.44],[fX,hy+10]],'#e8c99985',2);line([[nearX,H*.81],[fX,hy+29]],t.trim,Math.max(8,W*.018));for(let j=0;j<5;j++){let z=126-j*26-(total%26),p=proj(side*2.75,z);let wx=side<0?clamp(p.x,10,W*.44):clamp(p.x,W*.56,W-10),top=hy-(H*.18)*p.p;let ww=87*p.p,hh=105*p.p;if(area!==2&&wx-ww/2>0&&wx+ww/2<W){if(area===3){rr(wx-ww*.56,top,ww*1.12,hh,1,grad(wx-ww/2,top,wx+ww/2,top+hh,'#b1babb','#758587'),'#626b6c',Math.max(1,p.p));line([[wx-ww*.43,top+hh*.04],[wx-ww*.43,top+hh*.93]],'#f1f2e88a',Math.max(1,2*p.p));line([[wx-ww*.51,top+hh*.75],[wx+ww*.51,top+hh*.75]],'#758789a0',Math.max(1,2*p.p))}else{rr(wx-ww/2,top,ww,hh,4*p.p,t.trim);rr(wx-ww*.43,top+hh*.06,ww*.86,hh*.88,3*p.p,grad(wx,top,wx,top+hh,'#e6ded1','#89ada7'));line([[wx-ww*.3,top+hh*.62],[wx+ww*.28,top+hh*.3]],'#5f8d88aa',Math.max(1,4*p.p))}}}}
 }
 ctx.save();if(!out){ctx.beginPath();floorShape.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.clip()}
 // Moving floor tiles rendered in perspective, synchronized with actual running speed.
 const dining=area===0||area===1, tileStep=area===2?7:13,offset=total%tileStep;
 if(dining){
   const plankW=.36,plankL=18,colors=['#9d6a3b','#a87542','#a36e3d','#9a6939','#b17c45','#936438'];
   for(let j=-12;j<12;j++){const u=j*plankW,v=u+plankW;let phase=(((j%3)+3)%3)*plankL/3, travel=(total+phase)%plankL;
     for(let z=230-travel;z>=-10-plankL;z-=plankL){const back=z+plankL,fl=proj(u,z),fr=proj(v,z),bl=proj(u,back),br=proj(v,back),k=((Math.floor((z+total+phase)/plankL)+j*5)%6+6)%6;if(Math.max(fl.x,fr.x,bl.x,br.x)<0||Math.min(fl.x,fr.x,bl.x,br.x)>W)continue;poly([[fl.x,fl.y],[fr.x,fr.y],[br.x,br.y],[bl.x,bl.y]],colors[k]);if(fl.p>.2)line([[fl.x,fl.y],[fr.x,fr.y]],'#432c1d91',Math.max(.5,1.2*fl.p));line([[fl.x,fl.y],[bl.x,bl.y]],'#5c3c259a',Math.max(.5,1.4*fl.p));}}
   const light=ctx.createRadialGradient(W*.5,H*.62,0,W*.5,H*.62,W*.57);light.addColorStop(0,'#f9c77426');light.addColorStop(1,'#1f110d4a');ctx.fillStyle=light;ctx.fillRect(0,hy,W,H-hy);
 }else{
 for(let z=(area===2?353:143)-offset;z>=-10;z-=tileStep){const a=proj(-4.4,z),b=proj(4.4,z),an=proj(-4.4,z+tileStep),bn=proj(4.4,z+tileStep);poly([[a.x,a.y],[b.x,b.y],[bn.x,bn.y],[an.x,an.y]],Math.floor((z+offset)/tileStep)%2?'#ffffff0d':'#00000008');line([[a.x,a.y],[b.x,b.y]],area===2?'#594735a0':'#2d3b3a48',Math.max(1,2.2*a.p))}
 for(let l=-3.5;l<=3.5;l+=(area===2?.5:1)){let f=proj(l,area===2?355:145),n=proj(l,-9);line([[f.x,f.y],[n.x,n.y]],area===2?'#59473590':'#2d3a3943',1.8)}
 }
 // Runner lanes are separated by subtle brass inlays, not road markings.
 for(let l of [-1.5,1.5]){let f=proj(l,145),n=proj(l,-10);line([[f.x,f.y],[n.x,n.y]],out?'#f5de9b88':'#eed6a278',3)}
 ctx.restore();
 if(area===1){
   // A continuous stone-topped bar anchors the row of bottle shelves and stools.
   const far=proj(-2.45,220),near=proj(-2.45,-10),backFar=proj(-3.06,220),backNear=proj(-3.06,-10),high=Math.min(W*.15,H*.19),fy=far.y-high*far.p,ny=near.y-high*near.p;
   poly([[far.x,far.y],[near.x,near.y],[near.x,ny],[far.x,fy]],grad(0,hy,0,H,'#787e80','#39434b'));
   poly([[far.x,fy],[near.x,ny],[backNear.x,backNear.y-high*backNear.p],[backFar.x,backFar.y-high*backFar.p]],grad(0,hy,0,H,'#d7c4a5','#e9d5af'),'#9d8d75',1);
   line([[far.x,fy],[near.x,ny]],'#f0dfbb',2);
 }
 // Far to near restaurant wall features and lighting move toward the camera.
 for(let z=(area<=2?214:142)-(total*.92)%24;z>=-3;z-=24){for(let side of [-1,1]){let q=proj(side*2.23,z);decor(q,side,Math.floor((z+(total*.92)%24)/24));}
 if(!out){let q=proj(0,z),y=hy-(q.p*(H*.26));if(area===2||area===3){rr(q.x-42*q.p,y-7*q.p,84*q.p,10*q.p,2*q.p,'#859398');rr(q.x-38*q.p,y-6*q.p,76*q.p,7*q.p,2*q.p,'#edf9f3');ctx.save();ctx.globalAlpha=.12;ellipse(q.x,q.y-3,88*q.p,13*q.p,'#f5fffc');ctx.restore()}else if(area===1){line([[q.x,y-26*q.p],[q.x,y+2*q.p]],'#252322',2*q.p);rr(q.x-4*q.p,y,8*q.p,18*q.p,1*q.p,'#fff1d5','#a99e85',1*q.p)}else{line([[q.x,y-40*q.p],[q.x,y+5*q.p]],area<=1?'#29201b':'#544a42',3*q.p);ellipse(q.x,y+5*q.p,23*q.p,7*q.p,'#8a674d');ellipse(q.x,y+8*q.p,19*q.p,5*q.p,'#ffe3a4');ctx.save();ctx.globalAlpha=.14;ellipse(q.x,q.y-3,60*q.p,13*q.p,'#fff5cc');ctx.restore()}}}
 // Warm vignette and motion color.
 const vg=ctx.createRadialGradient(W*.5,H*.42,Math.min(W,H)*.2,W*.5,H*.52,Math.max(W,H)*.75);vg.addColorStop(0,'#00000000');vg.addColorStop(1,'#0b202947');ctx.fillStyle=vg;ctx.fillRect(0,0,W,H)
}
function decor(q,side,idx){
 const t=theme(),p=q.p,x=q.x,y=q.y,sz=Math.min(W*.28,H*.33)*p,w=sz*.75,h=sz*.68;
 if(p<.15)return;ctx.save();ellipse(x,y+2,w*.75,12*p,'#24312d42');ctx.translate(x,y);
 if(area===1&&ready('bar-props')){const j=Math.abs(idx),k=side<0?(j%5===0?2:0):1,hh=k===0?sz*1.30:k===2?sz*1.25:sz*1.18;cropSprite('bar-props',barFrames[k],0,0,hh,sz*1.55,side>0);ctx.restore();return}
 if(area<=1&&ready('dining-props')){const j=Math.abs(idx),k=area===1?(side<0?3:(j%3===0?2:1)):((j+(side>0?2:0))%5===0?2:(side<0?1:0));const hh=k===2?sz*1.40:k===3?sz*1.35:sz*1.05;cropSprite('dining-props',diningFrames[k],0,0,hh,sz*1.45,side>0);ctx.restore();return}
 if(area===2&&ready('kitchen-stations')){if(side>0)ctx.scale(-1,1);const k=((idx+(side>0?2:0))%4+4)%4;sheet('kitchen-stations',k%2,Math.floor(k/2),2,2,0,0,sz*1.23,sz*1.15);ctx.restore();return}
 if(area===3&&ready('bonefish-obstacles')){if(side>0)ctx.scale(-1,1);rr(-w*.74,-h*1.38,w*1.48,h*1.38,3*p,grad(-w*.74,-h,0,0,'#acbdc0','#819a9f'),'#526b70',3*p);for(let j=0;j<3;j++){let yy=-h*1.26+j*h*.43;rr(-w*.76,yy,w*1.52,h*.07,2*p,'#cadbdc','#6c868a',1.7*p);sheet('bonefish-obstacles',1,1,2,2,0,yy-1,w*1.25,h*.43)}ctx.restore();return}
 if(ready('decor')){if(side>0)ctx.scale(-1,1);sheet('decor',area%3,Math.floor(area/3),3,2,0,0,sz*1.13,sz*1.12);ctx.restore();return}
 if(area===0){ // upholstered booth, round dressed table and framed artwork
   rr(-w*.65,-h*.86,w*.67,h*.89,8*p,grad(-w*.65,-h,0,0,'#7bae9d',t.accent),'#304f4d',2.5*p);rr(-w*.68,-h*.35,w*.76,h*.30,5*p,'#92755a');rr(w*.06,-h*.30,w*.64,h*.30,5*p,t.trim);line([[w*.36,-h*.44],[w*.36,-4*p]],'#473b36',5*p);ellipse(w*.29,-h*.49,w*.61,9*p,'#433a31');ellipse(w*.29,-h*.55,w*.61,13*p,'#e8d1ab');ellipse(w*.29,-h*.57,w*.28,5*p,'#fff8e7');ellipse(w*.24,-h*.61,4*p,7*p,'#b6e2e0');
 }else if(area===1){rr(-w*.65,-h*.7,w*1.2,h*.72,5*p,t.trim);rr(-w*.69,-h*.76,w*1.32,h*.13,4*p,'#d49b63');for(let j=0;j<3;j++){rr(-w*.45+j*w*.38,-h*1.05,w*.15,h*.31,3*p,['#669582','#bd703d','#506c87'][j]);rr(-w*.43+j*w*.38,-h*1.1,w*.11,h*.12,2*p,'#ebd5a2')}}
 else if(area===2||area===3){rr(-w*.61,-h*1.25,w*1.22,h*1.25,4*p,'#7b9294','#3e6268',2*p);for(let j=0;j<3;j++){const yy=-h*1.19+j*h*.43;rr(-w*.62,yy,w*1.24,h*.065,2*p,'#c2d5d2');for(let k=0;k<3;k++)rr(-w*.5+k*w*.35,yy-h*.18,w*.27,h*.17,3*p,area===3?['#ca9971','#e9d7a2','#94aab4'][k]:['#b5c8cb','#728f93','#cddaD9'][k])}}
 else if(area===4){rr(-w*.7,-h*.41,w*1.4,h*.39,6*p,idx%2?'#b66d45':'#3b879a','#344952',2*p);rr(-w*.42,-h*.75,w*.84,h*.42,7*p,idx%2?'#b66d45':'#3b879a');rr(-w*.33,-h*.69,w*.66,h*.25,4*p,'#b7d6dc');ellipse(-w*.44,-h*.04,8*p,11*p,'#243c45');ellipse(w*.44,-h*.04,8*p,11*p,'#243c45');rr(-w*.55,-h*.3,w*.22,h*.12,3*p,'#fff5bc');rr(w*.33,-h*.3,w*.22,h*.12,3*p,'#fff5bc')}
 else {rr(-w*.62,-h*.64,w*1.24,h*.65,4*p,'#99775d');rr(-w*.68,-h*.70,w*1.36,h*.13,3*p,'#e3c5a0');rr(-w*.24,-h*1.10,w*.48,h*.38,4*p,'#233e49');rr(-w*.20,-h*1.05,w*.40,h*.26,2*p,'#bbd9d7');line([[0,-h*.74],[0,-h*.62]],'#233e49',4*p)}
 ctx.restore();
}
function limb(a,b,c,width,color,shade){line([a,b,c],shade,width+3);line([a,b,c],color,width);ellipse(c[0],c[1],width*.51,width*.45,color)}
function shoe(x,y,w,h,angle=0){ctx.save();ctx.translate(x,y);ctx.rotate(angle);rr(-w/2,-h/2,w,h,h*.38,grad(0,-h/2,0,h/2,'#534c45','#202c32'),'#182a2f',1.3);rr(-w/2,h*.15,w,h*.30,h*.12,'#d2bf9f');ctx.restore()}
function headFallback(x,y,size,type){
 if(type!==0&&ready('boss')){const im=images.boss;ctx.drawImage(im,im.naturalWidth*.19,0,im.naturalWidth*.60,im.naturalHeight*.735,x-size*.5,y-size,size,size);return}
 if(type===0){ellipse(x,y-size*.49,size*.40,size*.47,'#573b2a','#392a27',2);ellipse(x-size*.37,y-size*.32,size*.10,size*.14,'#e6a77c');ellipse(x+size*.37,y-size*.32,size*.10,size*.14,'#e6a77c');for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(x-size*.31+i*size*.135,y-size*.74);ctx.quadraticCurveTo(x-size*.20+i*size*.13,y-size*.38,x-size*.13+i*size*.11,y-size*.13);ctx.strokeStyle='#81563a';ctx.lineWidth=3;ctx.stroke()}}
 else{ellipse(x,y-size*.47,size*.42,size*.46,'#dfa77b');ellipse(x,y-size*.25,size*.4,size*.30,'#6d4833');ellipse(x-size*.16,y-size*.57,size*.10,size*.13,'#fff5df');ellipse(x+size*.16,y-size*.57,size*.10,size*.13,'#fff5df');ellipse(x,y-size*.27,size*.16,size*.1,'#3a1714')}
}
function drawHead(x,top,size,type,tilt=0){ctx.save();ctx.translate(x,top+size*.5);ctx.rotate(tilt);if(!sheet('heads',type%3,Math.floor(type/3),3,2,0,size*.5,size*1.03,size*1.03))headFallback(0,size*.5,size,type);ctx.restore()}
function bossDraw(){
 let q=proj(bossX,distance),scale=q.p,g=geom(),base=Math.min(W*.59,H*.63),h=base*scale,step=time*(8.8+speed*.15),front=phase==='open'||frenzy>0||react==='wipe'||react==='shake'||react==='dance',hop=react==='butt'?Math.max(0,Math.sin((1-reaction/1.05)*Math.PI))*h*.18:0;
 const dancing=react==='dance',sw=frenzy?0:Math.sin(step),bob=(frenzy?Math.sin(time*5)*.01:Math.abs(sw)*.035)*h, x=q.x+(dancing?Math.sin(time*21)*h*.035:0),y=q.y-bob-hop,head=h*.60, torsoH=h*.29,torsoY=y-h*.42,bodyW=h*(belly>0?.57:.43);
 ellipse(q.x,q.y+4,h*.42,h*.062,'#2d3b3958');ctx.save();ctx.translate(x,y);
 let bust=torsoY-y;
 // running shoes, navy slacks, swinging arms; limbs are separate and animated continuously.
 for(let i of [-1,1]){let s=sw*i,hip=[i*h*.103,bust+torsoH*.84],knee=[i*h*.12+s*h*.07,-h*.105-Math.max(s,0)*h*.09],foot=[i*h*.17+s*h*.12,-h*.015-Math.max(s,0)*h*.11];limb(hip,knee,foot,h*.095,'#435263','#263944');shoe(foot[0],foot[1],h*.14,h*.063,s*.28)}
 let shoulder=bust+h*.06;for(let i of [-1,1]){let s=sw*i,el=[i*bodyW*.56+i*s*h*.05,shoulder+h*.15],hand=[i*(bodyW*.37+s*h*.10),shoulder+h*.23-Math.max(s,0)*h*.12];if(dancing||frenzy>0){el=[i*bodyW*.64,shoulder-h*.06];hand=[i*bodyW*.76,shoulder-h*.14+Math.sin(time*14+i)*h*.06]}if(react==='wipe'&&i===1){el=[i*bodyW*.60,shoulder+h*.025];hand=[h*.19,shoulder-h*.18]}limb([i*bodyW*.365,shoulder],el,hand,h*.085,'#8cb5e4','#4f759e');ellipse(hand[0],hand[1],h*.048,h*.052,'#efb18b','#ba7959',1)}
 rr(-bodyW/2,bust,bodyW,torsoH,bodyW*.24,grad(-bodyW/2,bust,bodyW/2,bust+torsoH,'#d6eaff','#6c97ce'),'#47739f',Math.max(1.4,h*.011));
 ellipse(-bodyW*.16,bust+torsoH*.23,bodyW*.27,torsoH*.25,'#e4f2ff35');line([[-bodyW*.33,bust+torsoH*.56],[-bodyW*.19,bust+torsoH*.69]],'#5b87bb88',Math.max(1,h*.011));line([[bodyW*.33,bust+torsoH*.56],[bodyW*.19,bust+torsoH*.69]],'#5b87bb88',Math.max(1,h*.011));
 // Shirt collar and front buttons or rear yoke.
 if(front){poly([[-bodyW*.31,bust],[0,bust+torsoH*.18],[-bodyW*.13,bust+torsoH*.32]],'#eaf4ff','#779fcb',1);poly([[bodyW*.31,bust],[0,bust+torsoH*.18],[bodyW*.13,bust+torsoH*.32]],'#d5e7fc','#779fcb',1);line([[0,bust+torsoH*.28],[0,bust+torsoH*.83]],'#668fc1',2);for(let j=0;j<3;j++)ellipse(0,bust+torsoH*(.35+j*.19),h*.012,h*.012,'#f8f3dc')}
 else{line([[-bodyW*.37,bust+torsoH*.16],[0,bust+torsoH*.29],[bodyW*.37,bust+torsoH*.16]],'#719ccd',2.3);line([[0,bust+torsoH*.31],[0,bust+torsoH*.48]],'#8fb2d7',2)}
 rr(-bodyW*.45,bust+torsoH*.87,bodyW*.9,h*.039,3,'#313e45');if(front)rr(-h*.025,bust+torsoH*.87,h*.05,h*.041,2,'#d2ab62');
 let kind=phase==='back'?0:phase==='peek'?1:2;if(frenzy>0)kind=2;if(react==='chew')kind=3;if(react==='butt')kind=4;if(react==='shake')kind=5;if(react==='dance')kind=3;if(react==='wipe')kind=4;
 let tilt=react==='shake'?Math.sin(time*24)*.12:react==='dance'?Math.sin(time*13)*.08:phase==='peek'?-.07:sw*.014;let headTop=bust-head*.81;
 drawHead(0,headTop,head,kind,tilt);
 if(react==='wipe'){for(let i=0;i<5;i++)ellipse(h*.11+(i%3)*h*.026,headTop+head*.67+Math.floor(i/3)*h*.03,h*.014,h*.012,'#ff873b')}
 ctx.restore();
 // A visible target ring means aim with his lane and release now.
 let mouthY=y+headTop+head*.67;if(front&&phase!=='back'&&react!=='shake'&&react!=='butt'){
   ctx.save();ctx.strokeStyle=frenzy?'#fff262':'#cbff91';ctx.lineWidth=Math.max(2,h*.013);ctx.globalAlpha=.8+.18*Math.sin(time*10);ctx.setLineDash([h*.035,h*.022]);ctx.beginPath();ctx.ellipse(x,mouthY,h*.115,h*.075,0,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 return {x,y:mouthY,h}
}
function playerDraw(){
 const q=proj(playerX,0),h=Math.min(H*.30,W*.33),s=Math.sin(time*(10+speed*.16)),jp=jump>0?Math.pow(Math.max(0,Math.sin(Math.PI*(1-jump/JUMP_TIME))),.72)*h*.6:0,sl=slide>0,yy=q.y-jp,bodyH=h*(sl?.52:1),x=q.x;
 ellipse(q.x,q.y+3,h*.27,h*.055,'#1e292b64');ctx.save();ctx.translate(x,yy);if(stumble&&!sl&&jump<=0)ctx.rotate(Math.sin(time*38)*.11);
 // New FOH art follows the same running and action state.
 if(ready('runner')){const frame=sl?3:jump>0?2:stumble?5:throwCD>0?4:s>0?0:1,flip=false, bob=sl||jump>0?0:Math.abs(s)*h*.025;if(frame<2)ctx.rotate(s*.035);cropSprite('runner',runnerFrames[frame],0,-bob,sl?h*.64:h*1.03,sl?h*.85:h*.73,flip);if(frame<2)shrimpAt((flip?-1:1)*h*.21,-h*.66-bob,h*.13,-.2);ctx.restore();return}
 // Camera follows behind a navy-uniformed FOH employee.
 for(let i of [-1,1]){let z=s*i,leg=[i*bodyH*.11,-bodyH*.35],knee=[i*bodyH*.13+z*bodyH*.055,-bodyH*.16-Math.max(z,0)*bodyH*.07],foot=[i*bodyH*.17+z*bodyH*.07,-Math.max(z,0)*bodyH*.11];limb(leg,knee,foot,bodyH*.105,'#24272c','#11191e');shoe(foot[0],foot[1],bodyH*.13,bodyH*.065,z*.25)}
 for(let i of [-1,1]){let z=s*i,hand=[i*bodyH*.24,-bodyH*.49+z*bodyH*.14],e=[i*bodyH*.30,-bodyH*.43];if(i===1&&throwCD>0)hand=[bodyH*.40,-bodyH*.77];limb([i*bodyH*.17,-bodyH*.67],e,hand,bodyH*.09,'#202738','#141c2a');ellipse(hand[0],hand[1],bodyH*.049,bodyH*.058,'#dfab85');if(i===1&&!sl)shrimpAt(hand[0]+bodyH*.023,hand[1]-bodyH*.03,bodyH*.15,-.2)}
 rr(-bodyH*.215,-bodyH*.71,bodyH*.43,bodyH*.40,bodyH*.13,grad(-bodyH*.2,-bodyH*.71,bodyH*.2,-bodyH*.31,'#35445b','#151e30'),'#101a27',2);
 rr(-bodyH*.22,-bodyH*.44,bodyH*.44,bodyH*.035,2,'#d4b38e');line([[-bodyH*.16,-bodyH*.68],[bodyH*.18,-bodyH*.38]],'#15191e',bodyH*.045);rr(bodyH*.135,-bodyH*.43,bodyH*.12,bodyH*.18,3,'#20272d','#10181b',2);rr(bodyH*.15,-bodyH*.414,bodyH*.085,bodyH*.14,2,'#53636d');
 ellipse(0,-bodyH*.84,bodyH*.178,bodyH*.20,'#4a332a','#352921',2);ellipse(0,-bodyH*.98,bodyH*.17,bodyH*.09,'#785643');ellipse(0,-bodyH*.84,bodyH*.09,bodyH*.10,'#50352a');rr(-bodyH*.09,-bodyH*.67,bodyH*.18,bodyH*.06,3,'#c39472');ctx.restore()
}
function fallbackOb(o,x,y,w,h){const i=o.kind;ctx.save();ctx.translate(x,y);
 if(i===0){poly([[-w*.40,0],[w*.41,0],[w*.20,-h],[-w*.20,-h]],'#ffc53d','#a56d24',3);rr(-w*.13,-h*.84,w*.26,h*.16,3,'#a27629');txt('!',0,-h*.4,h*.36,'#4c4532')}
 else if(i===5){ellipse(0,-h*.22,w*.5,h*.28,'#ff995c','#d66e49',2);ellipse(-w*.15,-h*.28,w*.22,h*.08,'#ffbf80')}
 else if(i===7){for(let j=0;j<3;j++){let yy=-h*(j+1)/3;rr(-w*.49+j%2*w*.09,yy,w*.9,h/3,3,'#bb8d57','#825b3e',2);line([[-w*.3,yy+h*.14],[w*.27,yy+h*.14]],'#91643d',3)}}
 else if(i===4){line([[-w*.48,-h],[w*.48,-h]],'#586b69',8);for(let j=0;j<4;j++){let xx=-w*.34+j*w*.23;line([[xx,-h],[xx,-h*.33]],'#c2d4d2',4);ellipse(xx,-h*.27,7,13,'#e4f0ed','#879d9d',2)}}
 else if(i===10){
   rr(-w*.25,-h*.33,w*.19,h*.32,4,'#242a32');rr(w*.06,-h*.33,w*.19,h*.32,4,'#242a32');rr(-w*.30,-h*.055,w*.25,h*.055,3,'#151b21');rr(w*.045,-h*.055,w*.25,h*.055,3,'#151b21');
   rr(-w*.31,-h*.67,w*.62,h*.40,7,'#1263b4','#0b4380',2);ellipse(0,-h*.79,w*.30,h*.16,'#a56b44');ellipse(-w*.1,-h*.81,w*.045,h*.025,'#fff8e9');ellipse(w*.10,-h*.81,w*.045,h*.025,'#fff8e9');rr(-w*.34,-h*.99,w*.68,h*.14,6,'#191c20');rr(-w*.36,-h*.87,w*.72,h*.045,3,'#1b1e22');
   txt('ECOSURE',0,-h*.92,Math.max(6,w*.12),'#ffffff');txt('ECOSURE',w*.10,-h*.61,Math.max(5,w*.10),'#ffffff');line([[-w*.29,-h*.57],[-w*.31,-h*.46],[-w*.23,-h*.44]],'#ae754d',w*.12);line([[w*.29,-h*.57],[w*.31,-h*.46],[w*.23,-h*.44]],'#ae754d',w*.12);rr(-w*.38,-h*.49,w*.76,h*.15,4,'#282e36','#1b1e23',2);rr(-w*.33,-h*.47,w*.66,h*.09,2,'#8296a4');
 }
 else if(i===1||i===6){rr(-w*.30,-h*.72,w*.6,h*.53,5,i===6?'#f5e9d4':'#263d42');ellipse(0,-h*.82,w*.24,h*.17,'#daa079');if(i===6)rr(-w*.32,-h,w*.64,h*.21,7,'#fff8e8');else{ellipse(w*.23,-h*.52,w*.52,h*.065,'#b9d0d1');ellipse(w*.24,-h*.57,w*.28,h*.07,'#fff1c3')}rr(-w*.23,-h*.25,w*.18,h*.25,4,'#33444a');rr(w*.06,-h*.25,w*.18,h*.25,4,'#33444a')}
 else {rr(-w*.49,-h,w*.98,h,5,'#8da8ad','#4c6c76',3);if(i===3){for(let j=0;j<4;j++){rr(-w*.43,-h*.90+j*h*.22,w*.86,h*.075,2,'#e0e8e1');for(let k=0;k<3;k++)ellipse(-w*.29+k*w*.28,-h*.93+j*h*.22,w*.11,h*.045,'#d9a466')}}else{rr(-w*.42,-h*.77,w*.84,h*.51,4,'#364b53');poly([[-w*.42,-h*.25],[w*.42,-h*.25],[w*.49,0],[-w*.49,0]],'#b7cccd','#627f82',2)}}
 ctx.restore();
}
function obstacleDraw(o){let l=o.lane;if(o.kind===1||o.kind===6)l+=Math.sin(time*3+o.seed)*.06;const q=proj(l,o.z),base=Math.min(W*.34,H*.38)*q.p,info=obsInfo[o.kind];if(o.kind===9){let xx=q.x,yy=q.y-base*.54;ellipse(xx,q.y,base*.35,base*.04,'#20323839');ctx.save();ctx.translate(xx,yy);ctx.rotate(time*5);ellipse(0,0,base*.32,base*.16,'#e3e8e1','#819f9e',2);shrimpAt(0,-base*.07,base*.29,time*3);ctx.restore();if(o.z<33&&o.z>3)label('DODGE',xx,yy-base*.30,Math.max(48,base*.59),Math.max(20,base*.17),'#914630');return}
 if(o.kind===8){shrimpAt(q.x,q.y-base*.45,base*.49+7,Math.sin(time*4)*.18,true);txt('GOLDEN',q.x,q.y-base*.83,Math.max(10,base*.12),'#ffe76d','center','#674124');return}
 let w=base*info.w,h=base*info.h*.8,bottom=q.y;if(o.kind===4)bottom=q.y-base*.42;
 if(o.kind===10){
   const artH=h*1.17,wider=w*1.32;
   ellipse(q.x,q.y+1,w*.45,h*.05,'#26343140');
   if(!cropSprite('ecosure-inspector',inspectorFrame,q.x,bottom,artH,wider))fallbackOb(o,q.x,bottom,w,h);
   if(o.z<38&&o.z>3){
     const bw=Math.max(138,base*.84),bh=Math.max(25,base*.18),by=bottom-artH-14;
     rr(q.x-bw/2,by-bh/2,bw,bh,8,'#16497b','#f5eac9',1.5);
     txt('ECOSURE · DODGE',q.x,by,Math.min(16,bh*.55),'#ffffff');
   }
   return;
 }
 ellipse(q.x,q.y+1,Math.max(3,w*.44),Math.max(1,h*.045),'#26343140');ctx.save();
 const newArt=bonefishFrames[o.kind],artH=h*(o.kind===2?1.35:o.kind===7?1.06:1.12);let didDraw=false;if(o.kind===3&&ready('cooling-rack')){const rack=sprite('cooling-rack');if(rack){ctx.drawImage(rack,...coolingRackFrame,q.x-w*.49,bottom-h*1.145,w*.98,h*1.11);didDraw=true}}else if(newArt)didDraw=cropSprite('bonefish-obstacles',newArt,q.x,bottom,artH,w*1.15);if(!didDraw&&!sheet('obstacles',o.kind%4,Math.floor(o.kind/4),4,2,q.x,bottom,w*1.47,h*1.16))fallbackOb(o,q.x,bottom,w,h);
 if(o.kind===6){let px=q.x+Math.sin(time*3+o.seed)*w*.45,py=bottom-h*.58-Math.abs(Math.sin(time*4+o.seed))*h*.28;shrimpAt(px,py,base*.18,time*2)}
 ctx.restore();
 if(o.z<((info.type==='jump'||info.type==='slide')?40:32)&&o.z>((info.type==='jump'||info.type==='slide')?.65:3)){const a=info.action,bg=a==='JUMP'?'#bc7830':a==='SLIDE'?'#396a89':'#9b4c36';label(a,q.x,bottom-(didDraw?artH:h)-11,Math.max(48,base*.61),Math.max(21,base*.18),bg)}
}
function projectileDraw(p){let k=clamp(p.age/p.duration,0,1),a=proj(p.lane,0),b=proj(p.lane,distance),bp=proj(bossX,distance);let h=Math.min(W*.59,H*.63)*bp.p,sy=a.y-Math.min(H*.3,W*.33)*.68,ey=bp.y-h*(p.targetBack?.29:.71),x=lerp(a.x,b.x,k),y=lerp(sy,ey,k)-Math.sin(k*Math.PI)*H*.09,s=lerp(39,16,k);for(let i=1;i<4;i++)ellipse(x+(a.x-b.x)*.015*i,y+11*i,3.5-i*.6,3.5-i*.6,'#ffdf97a0');shrimpAt(x,y,s,p.age*9,p.gold)}
function render(){
 ctx.save();if(shake>0)ctx.translate(Math.sin(time*48)*shake*7,Math.cos(time*42)*shake*4);floor();
 // Sort obstacles and boss by real depth so nearer props obscure farther characters.
 let things=obs.filter(o=>o.z>-10).map(o=>({z:o.z,draw:()=>obstacleDraw(o)}));things.push({z:distance,draw:bossDraw});things.sort((a,b)=>b.z-a.z);things.forEach(i=>i.draw());
 // A translucent lane highlight follows the player, and a glimmer marks the target lane.
 const p1=proj(playerX-.38,-3),p2=proj(playerX+.38,-3),p3=proj(playerX+.30,12),p4=proj(playerX-.30,12);poly([[p1.x,p1.y],[p2.x,p2.y],[p3.x,p3.y],[p4.x,p4.y]],'#d1e5a520');playerDraw();projectiles.forEach(projectileDraw);
 for(let p of particles){ctx.globalAlpha=clamp(p.life*2,0,1);ellipse(p.x,p.y,p.sz,p.sz*.76,p.col);ctx.globalAlpha=1}
 for(let f of floats){ctx.globalAlpha=clamp(f.life*2,0,1);txt(f.text,f.x,f.y,Math.min(28,W*.046),f.col,'center','#244044');ctx.globalAlpha=1}
 if(flash){ctx.fillStyle='rgba(255,224,115,'+flash*.12+')';ctx.fillRect(0,0,W,H)}
 ctx.restore();
}
function audio(type){if(muted)return;try{soundCtx??=new (window.AudioContext||window.webkitAudioContext)();soundCtx.resume();const t=soundCtx.currentTime;const o=soundCtx.createOscillator(),g=soundCtx.createGain();o.connect(g);g.connect(soundCtx.destination);o.type=type==='hit'?'sine':type==='throw'?'triangle':'square';let f=type==='hit'?460:type==='gold'?750:type==='throw'?265:type==='miss'?170:118;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(type==='hit'?720:type==='gold'?1100:59,t+.12);g.gain.setValueAtTime(type==='throw'?.045:.065,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.start(t);o.stop(t+.19)}catch{}}
function toast(t,bad=false,d=1.1){$('toast').textContent=t;$('toast').className='toast show'+(bad?' bad':'');toastT=d}
function fx(x,y,good,golden=false){let n=good?16:10;for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),v=rand(40,155);particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-45,life:rand(.38,.85),sz:rand(2.5,6.5),col:golden?'#ffe45b':good?['#ffb94d','#d1ef9d','#fff4b5'][i%3]:['#fb8347','#ffc087','#ea773f'][i%3]})}}
function saveBest(){if(score>best){best=score;try{localStorage.setItem('bigshrimpin-chase-best',best)}catch{}}}
function ui(){
 $('meters').textContent=Math.round(distance)+' m';$('meterFill').style.width=clamp(distance/85*100,0,100)+'%';$('meterFill').style.background=distance>67?'#f26455':distance>47?'linear-gradient(90deg,#eab359,#f27255)':'linear-gradient(90deg,#7ad3a9,#f4ca62)';document.querySelector('.meter').setAttribute('aria-valuenow',Math.round(distance));$('fed').textContent=fed;$('score').textContent=score.toLocaleString();$('area').textContent=theme().name;$('speed').textContent=(speed/24).toFixed(1)+'× SPEED';$('combo').textContent=streak>=2?'🔥 '+streak+' STREAK':'';$('sound').textContent=muted?'×♪':'♪';$('sound').setAttribute('aria-pressed',String(!muted));
 let o=$('opportunity');if(frenzy>0){o.textContent='GOLDEN FRENZY! THROW!';o.className='opportunity golden'}else if(phase!=='back'&&react!=='shake'&&react!=='butt'){o.textContent=phase==='peek'?'LOOKING BACK · THROW!':'MOUTH OPEN · THROW!';o.className='opportunity open'}else if(turnTimer<.75){o.textContent='HE’S ABOUT TO TURN…';o.className='opportunity warning'}else{o.textContent='WAIT FOR HIM TO LOOK BACK';o.className='opportunity'}
}
function reactTo(name,d){react=name;reaction=d}
function spawn(kind,l,z=110){if(kind===10)inspectorSeen=true;obs.push({kind,lane:l,z,seed:rand(0,10),done:false})}
function miss(reason='MISSED!'){streak=0;misses++;distance+=reason==='MISSED!'?2:0;if(misses>=3){reactTo('shake',1.1);misses=0;toast('NOT IMPRESSED!',true)}else toast(reason,true);audio('miss')}
function hitProjectile(p){
 const q=proj(bossX,distance),h=Math.min(W*.59,H*.63)*q.p,mouthY=q.y-h*.72,aligned=Math.abs(bossX-p.lane)<.54,near=Math.abs(bossX-p.lane)<1.38,open=frenzy>0||phase!=='back';
 if(open&&aligned&&react!=='shake'&&react!=='butt'){
   fed++;windowFed++;streak++;misses=0;let points=100+Math.min(8,streak-1)*25;if(frenzy>0)points*=2;score+=points;saveBest();distance=Math.max(17,distance-(frenzy?4.6:5.6));fx(q.x,mouthY,true,frenzy>0);floats.push({x:q.x,y:mouthY-h*.14,text:'+'+points,col:frenzy?'#ffdc62':'#e4ffac',life:1.1});
   if(fed%8===0)belly=7.5;if(streak%5===0){reactTo('dance',1.6);toast('HAPPY SHRIMP DANCE!',false,1.5);score+=100;saveBest()}else if(fed%8===0){belly=7.5;reactTo('chew',.44);toast('TOO FULL! HE’S SLOWING DOWN',false,1.35)}else{if(react!=='dance')reactTo('chew',.31);toast(frenzy?'DOUBLE SHRIMP!':'CHOMP!',false,.5)}
   audio('hit');if(navigator.vibrate)navigator.vibrate(14)
 }else if(open&&near){streak=0;distance+=1.9;misses++;reactTo('wipe',1.05);fx(q.x+(p.lane>bossX?1:-1)*h*.13,mouthY,false);toast('SAUCE TO THE FACE!',true);audio('miss')}
 else if(!open&&aligned){distance+=4.4;reactTo('butt',1.05);shake=.25;fx(q.x,q.y-h*.29,false);miss('BUTT SHOT! HE’S SPEEDING UP!')}
 else miss();
}
function collectGold(){frenzy=6;phase='open';openTime=6.5;bossLane=lane;distance=Math.min(distance,29);score+=200;saveBest();flash=.8;react='';reaction=0;toast('GOLDEN SHRIMP! 2× POINTS!',false,1.8);audio('gold')}
function collide(o){if(o.kind===8){collectGold();return}const info=obsInfo[o.kind];let ok=(info.type==='jump'&&(jump>0||jumpGrace>0))||(info.type==='slide'&&(slide>0||slideGrace>0));if(ok){score+=10;saveBest();floats.push({x:proj(playerX,0).x,y:geom().ground-90,text:'+10',col:'#b9f2bf',life:.7});return}
 distance+=info.type==='slip'?9:11;stumble=.8;shake=.65;streak=0;toast(o.kind===10?'ECOSURE INSPECTION!':info.type==='slip'?'SAUCE SLIP!':info.type==='slide'?'DUCK NEXT TIME!':'OOPS! OBSTACLE HIT',true,1);const q=proj(playerX,0);fx(q.x,q.y-27,false);audio('bump');if(navigator.vibrate)navigator.vibrate(80)}
function beginMove(a){
 jump=a==='jump'?JUMP_TIME:0;slide=a==='slide'?SLIDE_TIME:0;
 jumpGrace=0;slideGrace=0;pendingMove='';pendingMoveT=0;
}
function requestMove(a){
 const remaining=Math.max(jump,slide),active=jump>0?'jump':slide>0?'slide':'';
 if(!active||(active!==a&&remaining<=CANCEL_WINDOW)){beginMove(a);return}
 // A deliberate opposite move near the end of an action is never silently lost.
 if(remaining<=MOVE_BUFFER || active!==a){pendingMove=a;pendingMoveT=MOVE_BUFFER}
}
function tickMoves(dt){
 const oldJump=jump,oldSlide=slide;
 jump=Math.max(0,jump-dt);slide=Math.max(0,slide-dt);
 jumpGrace=oldJump>0&&jump===0?Math.max(0,ACTION_GRACE-(dt-oldJump)):Math.max(0,jumpGrace-dt);
 slideGrace=oldSlide>0&&slide===0?Math.max(0,ACTION_GRACE-(dt-oldSlide)):Math.max(0,slideGrace-dt);
 if(pendingMove){
   const requested=pendingMove,remaining=Math.max(jump,slide),active=jump>0?'jump':slide>0?'slide':'';
   if(!active || (requested!==active&&remaining<=CANCEL_WINDOW))beginMove(requested);
   else{pendingMoveT-=dt;if(pendingMoveT<=0){pendingMove='';pendingMoveT=0}}
 }
}
function act(a){if(scene!=='playing')return;switch(a){case'left':lane=Math.max(-1,lane-1);break;case'right':lane=Math.min(1,lane+1);break;case'jump':case'slide':requestMove(a);break;case'throw':if(throwCD>0)return;throwCD=frenzy>0?.14:.34;projectiles.push({lane:playerX,age:0,duration:clamp(.38+distance*.006,.48,.83),targetBack:phase==='back',gold:frenzy>0});audio('throw');break}}
function update(dt){
 if(scene!=='playing')return;time+=dt;speed=Math.min(47,24+time*.12);total+=dt*speed;throwCD=Math.max(0,throwCD-dt);tickMoves(dt);stumble=Math.max(0,stumble-dt);shake=Math.max(0,shake-dt*1.7);flash=Math.max(0,flash-dt);if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('show')}
 reaction-=dt;if(reaction<=0){react='';reaction=0}
 playerX=lerp(playerX,lane,1-Math.exp(-dt*15));bossX=lerp(bossX,bossLane,1-Math.exp(-dt*4.5));
 let wasFrenzy=frenzy>0;frenzy=Math.max(0,frenzy-dt);belly=Math.max(0,belly-dt);
 if(wasFrenzy&&!frenzy){phase='back';turnTimer=1.5;toast('BACK TO THE CHASE!')}
 if(!frenzy){distance+=(.73+time*.006+(stumble?.8:0)+(react==='butt'?1.6:0)-(belly>0?1.4:0))*dt;bossShift-=dt;if(bossShift<=0&&phase==='back'){let opts=[-1,0,1].filter(l=>l!==bossLane);bossLane=opts[Math.floor(Math.random()*opts.length)];bossShift=rand(3.8,5.7)}}
 else{distance=Math.max(17,distance-dt*2.5)}
 distance=clamp(distance,17,86);
 if(!frenzy){if(phase==='back'){turnTimer-=dt;if(turnTimer<=0){lookCount++;windowFed=0;phase=lookCount%3===0?'open':'peek';openTime=phase==='open'?2.75:1.65;audio('gold')}}else{openTime-=dt;if(openTime<=0){if(windowFed===0)distance+=2;phase='back';turnTimer=Math.max(1.35,rand(2.15,3.25)-time*.003)}}}
 spawnTimer-=dt;if(spawnTimer<=0){let types=theme().types,kind=!inspectorSeen&&time>=8&&area<=3?10:types[Math.floor(Math.random()*types.length)],l=Math.floor(rand(0,3))-1;spawn(kind,l);if(time>55&&Math.random()<.24){let other=[-1,0,1].filter(v=>v!==l);spawn(types[Math.floor(Math.random()*types.length)],other[Math.floor(Math.random()*other.length)],119)}spawnTimer=Math.max(.85,2.5-time*.008)+rand(-.15,.35)}
 goldenTimer-=dt;if(goldenTimer<=0){spawn(8,Math.floor(rand(0,3))-1,100);goldenTimer=rand(23,34);toast('GOLDEN SHRIMP AHEAD!',false,1.15)}
 for(let o of obs){o.z-=speed*dt*(o.kind===9?1.4:1);if(o.kind===6&&!o.thrown&&o.z<57&&o.z>30){o.thrown=true;obs.push({kind:9,lane:o.lane,fromLane:o.lane,targetLane:lane,startZ:o.z-9,z:o.z-9,seed:0,done:false});toast('CHEF’S FLYING FOOD!',true,.92)}if(o.kind===9){o.lane=lerp(o.fromLane,o.targetLane,1-clamp((o.z+4)/(o.startZ+4),0,1))}const contactZ=(obsInfo[o.kind].type==='jump'||obsInfo[o.kind].type==='slide')?.65:3.4;if(!o.done&&o.z<contactZ){o.done=true;if(Math.abs(o.lane-playerX)<.52)collide(o)}}obs=obs.filter(o=>o.z>-10);
 for(let p of projectiles){p.age+=dt;if(p.age>=p.duration&&!p.done){p.done=true;hitProjectile(p)}}projectiles=projectiles.filter(p=>!p.done)
 for(let p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=185*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);for(let f of floats){f.y-=32*dt;f.life-=dt}floats=floats.filter(f=>f.life>0);
 if(time>=nextArea){area=(area+1)%themes.length;level++;nextArea+=23;flash=.85;toast(theme().name+'!',false,1.5)}
 if(distance>=85)finish();ui()
}
function loop(n){const dt=frameLast?Math.min(.042,(n-frameLast)/1000):0;frameLast=n;update(dt);render();requestAnimationFrame(loop)}
function start(){time=0;total=0;score=0;fed=0;streak=0;misses=0;distance=30;speed=24;lane=0;playerX=0;bossLane=0;bossX=0;bossShift=4;turnTimer=2.15;phase='back';openTime=0;lookCount=0;windowFed=0;inspectorSeen=false;frenzy=0;belly=0;react='';reaction=0;stumble=0;jump=0;slide=0;jumpGrace=0;slideGrace=0;pendingMove='';pendingMoveT=0;throwCD=0;spawnTimer=2.1;goldenTimer=16;nextArea=21;area=0;level=0;flash=0;shake=0;obs=[];projectiles=[];particles=[];floats=[];pointer=null;scene='playing';$('overlay').classList.remove('show');spawn(0,-1,85);toast('CHASE THE BOSS!',false,1.2);audio('throw');ui()}
function modal(title,desc,primary,action,secondary,other,stat=''){const p=$('panel');p.innerHTML='<div class="intro-art"><img src="assets/boss.png" alt="Cartoon boss"><img src="assets/shrimp.png" alt="" class="intro-shrimp"></div><div class="eyebrow">BIG SHRIMPIN</div><h2>'+title+'</h2><p>'+desc+'</p>'+stat+'<button id="modalPrimary" class="primary">'+primary+'</button>'+(secondary?'<button id="modalSecondary" class="secondary">'+secondary+'</button>':'');$('modalPrimary').onclick=action;if(secondary)$('modalSecondary').onclick=other;$('overlay').classList.add('show')}
function finish(){scene='ended';saveBest();modal('He got away!','He made a break for it. Can you catch him next time?','Chase him again',start,null,null,'<div class="endstats"><div>SHRIMP FED<b>'+fed+'</b></div><div>SCORE<b>'+score.toLocaleString()+'</b></div><div>BEST<b>'+best.toLocaleString()+'</b></div></div>');audio('miss')}
function pause(){if(scene==='playing'){scene='paused';pointer=null;pendingMove='';pendingMoveT=0;modal('On a break','Your boss is waiting… for now.','Resume chase',()=>{scene='playing';$('overlay').classList.remove('show')},'Restart chase',start)}}
function coord(e){let b=canvas.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}}
canvas.addEventListener('pointerdown',e=>{if(scene!=='playing'||pointer||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();let c=coord(e);pointer={id:e.pointerId,x:c.x,y:c.y,handled:false,axis:''};try{canvas.setPointerCapture(e.pointerId)}catch{}});
function readGesture(e,release=false){
 if(!pointer||pointer.id!==e.pointerId||pointer.handled)return;
 const c=coord(e),dx=c.x-pointer.x,dy=c.y-pointer.y,ax=Math.abs(dx),ay=Math.abs(dy);
 // Respond to vertical gestures while the finger is still moving.
 // Lock a clear horizontal gesture so diagonal movement cannot trigger a second action.
 if(pointer.axis!=='h'&&ay>=SWIPE_PX&&(ay>ax*1.12||(release&&ay>=ax))){pointer.handled=true;act(dy<0?'jump':'slide');return}
 if(ax>=20&&ax>ay){pointer.axis='h';if(release){pointer.handled=true;act(dx<0?'left':'right')}return}
 if(release){pointer.handled=true;if(pointer.axis==='h'&&ax>=SWIPE_PX)act(dx<0?'left':'right');else if(ay>=SWIPE_PX&&ay>=ax)act(dy<0?'jump':'slide');else if(ax>=SWIPE_PX)act(dx<0?'left':'right');else act('throw')}
}
canvas.addEventListener('pointermove',e=>{if(pointer&&pointer.id===e.pointerId){e.preventDefault();readGesture(e)}});
canvas.addEventListener('pointerup',e=>{if(!pointer||pointer.id!==e.pointerId)return;e.preventDefault();readGesture(e,true);pointer=null});
const cancelGesture=e=>{if(pointer&&pointer.id===e.pointerId)pointer=null};
canvas.addEventListener('pointercancel',cancelGesture);
canvas.addEventListener('lostpointercapture',cancelGesture);
document.querySelectorAll('[data-act]').forEach(b=>{
 const a=b.dataset.act;if(a==='jump'||a==='slide'){
   b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;act(a)});
   // Keyboard and assistive technology still activate the buttons; physical taps are handled on press.
   b.addEventListener('click',e=>{if(e.detail===0)act(a)});
 }else b.addEventListener('click',()=>act(a));
});
document.addEventListener('keydown',e=>{const m={ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right',ArrowUp:'jump',w:'jump',W:'jump',ArrowDown:'slide',s:'slide',S:'slide',' ':'throw',Enter:'throw'};if(m[e.key]&&scene==='playing'){e.preventDefault();if(!e.repeat||m[e.key]==='throw')act(m[e.key])}if(e.key==='Escape'||e.key.toLowerCase()==='p')pause()});
$('play').onclick=start;$('pause').onclick=pause;$('sound').onclick=()=>{muted=!muted;try{localStorage.setItem('bigshrimpin-muted',String(muted))}catch{}ui();if(!muted)audio('hit')};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scene==='playing')pause()});new ResizeObserver(resize).observe(stage);window.addEventListener('resize',resize);$('menuBest').textContent=best.toLocaleString();resize();ui();requestAnimationFrame(loop)
})()
