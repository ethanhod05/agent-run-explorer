// Adapted from the canvas office at framework revision 65dc474.
// Coordinates are logical pixels. CSS scales the canvases with nearest-neighbor sampling.
export const palette = {
  quality: ['#5cc8ff','#1f5f8b'], fundamentals: ['#5ce87a','#1f7a3a'],
  news: ['#c97cff','#6a2f96'], portfolio: ['#ffd24d','#a3760a'],
  secretary: ['#faad8b','#b9655e']
};
const blobRows = [
  [5,10],[3,12],[2,13],[1,14],[1,14],[0,15],[0,15],[0,15],
  [0,15],[0,15],[0,15],[1,14],[1,14],[2,13],[3,12],[5,10]
];
function brush(ctx) {
  return (color,x,y,w,h) => { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); };
}
export function drawSprite(ctx,x,y,role='secretary',turn=false) {
  ctx.save(); ctx.translate(x,y);
  const p = brush(ctx), [body,edge] = palette[role] || palette.secretary;
  blobRows.forEach(([a,b],i) => {
    p(edge,a,i,b-a+1,1);
    if (i && i<15) p(body,a+1,i,b-a-1,1);
  });
  for (const eye of [4,10]) {
    const col=eye-(turn ? 2 : 0);
    p('#1a1730',col,6,2,2); p('#fff',col,6,1,1);
  }
  if (role==='secretary') {
    p('#55374b',2,2,12,1); p('#382b42',1,3,2,5); p('#382b42',13,3,2,6);
    p('#76627e',1,4,1,3); p('#382b42',11,9,3,1); p('#382b42',10,9,1,1);
    p('#f3d683',3,12,10,1); p('#d48f53',7,13,3,2);
  }
  ctx.restore();
}
function object(ctx,kind) {
  const p=brush(ctx), dark='#272339';
  if (kind==='terminal') {
    p(dark,4,2,23,18); p('#c1b8ad',4,1,22,16); p('#ebe0c9',5,1,20,1);
    p('#656173',6,3,18,11); p('#193735',7,4,16,9);
    p('#89e9ba',9,6,1,1);p('#89e9ba',10,7,1,1);p('#89e9ba',9,8,1,1);p('#89e9ba',13,9,4,1);
    p('#7a7380',12,17,6,3);p('#b3a99d',9,19,12,2);
    p('#5a5363',2,23,27,3);p('#c4baab',3,22,25,2);
    for(let x=5;x<25;x+=3)p('#817b83',x,22,2,1);
  } else {
    const incident=kind==='incident', edge=incident?'#a95d61':'#a97841', front=incident?'#dc8380':'#e5ad61';
    p(edge,2,7,11,3);p(edge,2,9,26,15);p('#f8e7c5',5,7,21,13);
    p('#c5b29c',7,10,15,1);p(front,3,13,27,10);p(incident?'#ffc1a7':'#fbd48a',4,12,25,2);
    p(edge,2,23,27,1);p('#f2e2c8',7,16,12,4);
    p(incident?'#ad5b61':'#9b734f',9,18,7,1);
  }
}
export function drawIcon(canvas,kind) {object(canvas.getContext('2d'),kind);}
function plant(p,x,y) {
  p('#8c5950',x-4,y-1,9,7);p('#be7862',x-5,y-2,11,2);
  p('#39634d',x,y-19,2,18);p('#50875c',x-4,y-17,4,7);
  p('#6a9b72',x-5,y-18,2,4);p('#447453',x+2,y-16,4,7);
  p('#74a779',x+5,y-18,2,5);p('#4b8059',x-6,y-9,6,4);
}
function drawRoom(canvas,action='',progress=0) {
  const ctx=canvas.getContext('2d'), p=brush(ctx);
  ctx.imageSmoothingEnabled=false;
  p('#302b43',0,0,480,142);
  const sky=ctx.createLinearGradient(0,0,0,77);
  sky.addColorStop(0,'#272447');sky.addColorStop(.65,'#685274');sky.addColorStop(1,'#bd827b');
  p(sky,0,0,480,82);
  // Window lights are deterministic so navigation never changes the city.
  for(let i=0;i<60;i++) p('#a593b1',(i*73+17)%480,(i*i*7+6)%48,1,1);
  p('#f2ce9b',375,10,8,12);p('#f2ce9b',373,12,12,8);p('#3b324f',379,8,7,10);
  function skyline(step,base,color,seed,lights) {
    for(let i=-1;i<480/step;i++) {
      const x=i*step+(Math.abs(i)*7%5), h=10+Math.abs((i+4)*(i+seed)*11%base);
      const w=step-2, y=80-h;
      p(color,x,y,w,h);p(color,x+3,y-3,w-6,3);
      if(i%4===0)p(color,x+5,y-7,1,5);
      for(let j=0;j<w-4;j+=4)for(let k=0;k<h-4;k+=5) {
        if((i*13+j*3+k)%7<2)p(lights,x+j+2,y+k+3,2,2);
      }
    }
  }
  skyline(16,33,'#51445f',3,'#987781');skyline(23,44,'#353148',8,'#ba8c82');skyline(34,55,'#272637',7,'#d4af82');
  for(let x=20;x<480;x+=74){p('#171724',x,0,4,83);p('#51465c',x+4,0,1,83);}
  p('#342e40',0,38,480,2);p('#191724',0,80,480,4);p('#5b4954',0,84,480,3);
  // Side walls, shelves, books and potted foliage.
  p('#282537',0,0,54,83);p('#3b3445',4,0,2,83);p('#191724',51,0,5,85);
  for(let row=0;row<2;row++){
    const y=27+row*28;
    p('#805d54',0,y,48,2);p('#4d3943',0,y+2,48,2);
    for(let i=0;i<7;i++){const h=7+((i+row*3)*7)%10,w=3+i%2,x=3+i*6;
      p(['#986971','#887c89','#817058','#67677d'][i%4],x,y-h,w,h);p('#bda396',x,y-3,w,1);}
  }
  p('#353043',437,0,43,84);p('#191724',435,0,3,86);
  p('#201e2c',443,15,30,31);p('#9b7a65',445,15,27,28);p('#d4b69b',447,17,23,24);
  p('#91819b',449,19,19,20);p('#695d79',449,32,19,7);p('#f4c692',460,22,4,4);
  p('#4e5067',452,33,4,6);p('#4e5067',456,29,3,10);
  plant(p,25,94);plant(p,451,93);
  // Secretary and paneled reception counter.
  ctx.save();ctx.translate(204,42);ctx.scale(3,3);drawSprite(ctx,0,0,'secretary',action==='terminal');ctx.restore();
  p('#483641',29,91,422,5);p('#b1876e',25,96,430,4);p('#98705a',23,100,434,7);
  p('#bd9070',24,106,432,2);p('#503746',28,108,424,30);p('#765445',32,109,416,24);
  for(let x=37;x<447;x+=69){p('#513f43',x,112,61,18);p('#88604c',x+2,113,57,15);}
  p('#433542',27,134,426,5);p('#251f30',0,139,480,3);
  // Three objects share their link's column.
  for(const [kind,x] of [['terminal',76],['brief',240],['incident',403]]){
    const active=kind===action && kind!=='terminal';
    ctx.save();ctx.translate(x-17+(active?Math.round(8*progress):0),74+(active?Math.round(6*progress):0));
    if(kind===action) {
      for(const [cx,dx] of [[0,1],[31,-1]]) for(const [cy,dy] of [[0,1],[26,-1]]) {
        p('#fff0c4',dx===1?cx:cx-4,cy,5,1);
        p('#fff0c4',cx,dy===1?cy:cy-3,1,4);
      }
    }
    object(ctx,kind);ctx.restore();
  }
}
export function mountDesk(canvas,choices) {
  drawRoom(canvas);
  const frames=[];
  for(const link of choices) {
    const kind=link.classList[1];drawIcon(link.querySelector('canvas'),kind);
    const aim=()=>drawRoom(canvas,kind,0);
    link.addEventListener('focus',aim);link.addEventListener('pointerenter',aim);
    link.addEventListener('blur',()=>drawRoom(canvas));link.addEventListener('pointerleave',()=>drawRoom(canvas));
    link.addEventListener('click',e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0||matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      e.preventDefault(); const start=performance.now();
      frames.forEach(cancelAnimationFrame);frames.length=0;
      const frame=t=>{const step=Math.min(1,(t-start)/185);drawRoom(canvas,kind,step);
        if(step<1) frames.push(requestAnimationFrame(frame)); else location.hash=link.hash;
      };
      frames.push(requestAnimationFrame(frame));
    });
  }
  return ()=>frames.forEach(cancelAnimationFrame);
}
