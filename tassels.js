// Original theatrical passementerie with photographic silk, rosettes and
// two draped cords, attached to the moving cloth instead of the screen.
function createTassels(stage) {
  const canvas = stage.querySelector('.curtain-tassels');
  const ctx = canvas.getContext('2d');
  const silk = new Image();
  const material = document.createElement('canvas');
  const pin = document.createElement('canvas');
  let w, h, size, scale, last = 0, lag = 0, foldLag = 0;
  let clothMotion = [[0,0],[0,0]];
  const pendulums = [-1,1].map(side=>({side,angle:0,speed:0,velocity:0,anchor:null}));
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

  function prepareMaterial() {
    material.width=silk.naturalWidth; material.height=silk.naturalHeight;
    const c=material.getContext('2d');
    // Keep the original photographic relief but match the wine-red velvet
    // and its subdued warm stage lighting. No flat luminous gold badges.
    c.filter='saturate(.88) brightness(.93) contrast(1.04)';
    c.drawImage(silk,0,0);
    c.filter='none';
    c.globalCompositeOperation='source-atop';
    c.fillStyle='rgba(82,22,18,.07)';
    c.fillRect(0,0,material.width,material.height);
    c.globalCompositeOperation='source-over';
  }

  // This is the same material-to-screen mapping as the velvet shader.
  // Both rope attachments move and bunch with their own folds.
  function clothPoint(side,u,v) {
    const swing=4*last*(1-last);
    const p=clamp(last+side*(.022*swing+lag*.28),0,1);
    const span=w*(side<0 ? 842/1672 : 830/1672);
    const [sway,wave]=clothMotion[side<0?0:1];
    const seed=side*1.83;
    const localLag=lag+(foldLag-lag)*(.5+.5*Math.sin(u*18+seed+v*1.8));
    const load=swing*.84+.45*p;
    const edge=1.0015-1.034*p+swing*.004*v*Math.sin(v*5.8+seed)
      +lag*v*(.35+.65*v)*(.96+.04*Math.sin(v*5.2+seed))
      +sway*v*(.18+.82*v)+wave*.42*v*Math.sin(4.5*v);
    const base=1.0015-.69*p, extra=edge+.039*load+.032*Math.abs(lag)-base;
    const width=base+.5*(extra+Math.hypot(extra,.12*load));
    const gather=clamp(.64*load+localLag*1.35,0,.79);
    const weight=u*(1-u)*4;
    const strain=clamp(lag*5.5+wave*3.5,-.5,.5);
    const phase=u*43+2.8*Math.sin(u*9+seed)+seed-.65*v+4*p+localLag*22+wave*42*v
      +strain*Math.sin(u*13-v*4.8+seed+8*p);
    const ripple=Math.sin(phase)+.36*Math.sin(phase*1.83+v*3)+.13*Math.sin(phase*2.7-v*4);
    let x=edge-(1-u)*width*(1+gather*u);
    x+=width*.024*load*Math.sin(u*18+seed+.8*p)*weight;
    x+=width*(load*.005+.016*lag*v)*ripple*(1-Math.pow(u,9));
    x+=swing*.006*Math.sin(u*12+seed-.85*v+3*p)*weight;
    x+=width*localLag*(.22+.27*v)*Math.sin(phase*.83-v*.7)*weight;
    x+=width*wave*(.38+1.05*v)*Math.sin(u*11+seed-4.6*v)*weight*(.20+.80*v);
    return {x:side<0?x*span:w-x*span,y:v*h,localX:x};
  }

  function clipToFabric(side) {
    const edge=clothPoint(side,1,0);
    const outside=side<0?-10:w+10;
    ctx.beginPath();ctx.moveTo(outside,0);ctx.lineTo(edge.x,0);
    for(let i=1;i<=28;i++) {
      const point=clothPoint(side,1,i/28*.55);
      ctx.lineTo(point.x,point.y);
    }
    ctx.lineTo(outside,h*.55);ctx.closePath();ctx.clip();
  }

  function contact(point,radius) {
    const g=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,radius);
    g.addColorStop(0,'rgba(24,0,5,.65)');
    g.addColorStop(.55,'rgba(24,0,5,.25)');
    g.addColorStop(1,'rgba(24,0,5,0)');
    ctx.fillStyle=g;ctx.fillRect(point.x-radius,point.y-radius,radius*2,radius*2);
  }

  // Quadratic drape with the real photographed spiral sampled along its
  // length. Beneath the braid is a narrow contact shadow on the velvet.
  function cord(a,b,control,diameter) {
    const at=t=>({x:(1-t)**2*a.x+2*(1-t)*t*control.x+t*t*b.x,
      y:(1-t)**2*a.y+2*(1-t)*t*control.y+t*t*b.y});
    ctx.save();ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(control.x,control.y,b.x,b.y);
    ctx.strokeStyle='rgba(27,4,7,.64)';ctx.lineWidth=diameter*1.55;
    ctx.shadowColor='rgba(18,0,3,.7)';ctx.shadowBlur=diameter*.75;ctx.shadowOffsetY=diameter*.42;ctx.stroke();
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.strokeStyle='#694024';ctx.lineWidth=diameter*.95;ctx.stroke();
    let t=0,point=a;
    while(t<1) {
      const dx=2*((1-t)*(control.x-a.x)+t*(b.x-control.x));
      const dy=2*((1-t)*(control.y-a.y)+t*(b.y-control.y));
      const next=Math.min(1,t+diameter*.69/Math.max(1,Math.hypot(dx,dy)));
      const q=at(next),length=Math.hypot(q.x-point.x,q.y-point.y);
      if(length<.1)break;
      ctx.save();ctx.translate(point.x,point.y);
      ctx.rotate(Math.atan2(point.x-q.x,q.y-point.y));
      ctx.drawImage(material,120,26,24,18,-diameter*.5,-.35,diameter,length+1);
      ctx.restore();
      t=next;point=q;
    }
    ctx.restore();
  }

  // Preserve the original large floral rosette. Refine the finish with
  // warmer antique gold, a dark bevel, and a red garnet centre.
  function makePin() {
    pin.width=pin.height=192;
    const c=pin.getContext('2d');
    c.translate(96,96);
    function disk(r,colors) {
      const g=c.createRadialGradient(-r*.34,-r*.46,1,0,0,r);
      colors.forEach((value,i)=>g.addColorStop(i/(colors.length-1),value));
      c.fillStyle=g;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
    }
    disk(88,['#734323','#412018','#24100c']);
    disk(84,['#d5af71','#774b27','#37150d']);
    for(let i=0;i<18;i++) {
      c.rotate(Math.PI/9);
      const g=c.createLinearGradient(-14,0,14,0);
      ['#402012','#a77b47','#e1bf87','#92613a','#44190f'].forEach((value,j)=>g.addColorStop(j/4,value));
      c.fillStyle=g;c.beginPath();c.ellipse(0,61,13,30,0,0,Math.PI*2);c.fill();
      c.strokeStyle='rgba(55,20,10,.7)';c.lineWidth=1.5;c.stroke();
    }
    disk(51,['#532617','#96704b','#d4b37b','#49251a']);
    disk(37,['#d9b786','#906039','#3d1c13']);
    disk(30,['#a34827','#702319','#320803','#7b321c']);
    c.fillStyle='rgba(231,174,108,.33)';
    c.beginPath();c.ellipse(-10,-13,9,4,-.6,0,Math.PI*2);c.fill();
  }

  function paint() {
    if(!size || !material.width || !silk.naturalWidth)return;
    ctx.clearRect(0,0,w,h);
    for(const bob of pendulums) {
      const {side,angle}=bob;
      const mount=clothPoint(side,.56,.15);
      if(side<0?mount.x<-size*.48:mount.x>w+size*.48)continue;
      const outer=clothPoint(side,0,.03);
      // The old two draped gold strands extend toward the wings as before.
      // Their sag changes as the anchored pleats gather; the pin remains
      // physically attached to its own cloth material point.
      const dip=Math.min(.17*h,w*.11)*(1+.12*last+.11*Math.abs(angle));
      const a={x:outer.x+side*w*.077,y:mount.y-dip*1.35};
      const control={x:(a.x+mount.x)*.5+Math.sin(angle)*size*.16,y:(a.y+mount.y)*.5+dip*2};
      const diameter=clamp(size*.037,4,9);
      ctx.save();clipToFabric(side);

      const under={x:control.x,y:control.y+diameter*2.35};
      ctx.globalAlpha=.83;
      cord(a,mount,under,diameter*.73);
      ctx.globalAlpha=.98;
      cord(a,mount,control,diameter);

      // Deep contact shadow at the actual mounting point creates the
      // impression that the rosette is pressing into heavy velvet.
      const pinDiameter=size*.21;
      contact({x:mount.x+side*-pinDiameter*.13,y:mount.y+pinDiameter*.1},pinDiameter*.79);

      ctx.save();
      ctx.translate(mount.x,mount.y);
      ctx.rotate(side*angle);
      ctx.shadowColor='rgba(18,0,3,.75)';
      ctx.shadowBlur=size*.035;ctx.shadowOffsetX=side*-size*.016;ctx.shadowOffsetY=size*.025;
      const tw=size*material.width/material.height;
      ctx.drawImage(material,-tw*.5,-size*.03,tw,size);
      ctx.restore();

      ctx.save();
      ctx.translate(mount.x,mount.y);
      // Small variations in local fold slope make the mount rock with
      // the fabric rather than behave as a fixed screen-space badge.
      const beside=clothPoint(side,.575,.15);
      const below=clothPoint(side,.56,.19);
      const tilt=clamp((below.x-mount.x)/Math.max(1,below.y-mount.y),-.22,.22);
      const squash=clamp(Math.abs(beside.x-mount.x)/(w*.5*.015),.64,1);
      ctx.rotate(-tilt*.52);
      ctx.scale(.88+.12*squash,1);
      ctx.shadowColor='rgba(25,3,5,.78)';ctx.shadowBlur=pinDiameter*.12;
      ctx.shadowOffsetX=side*-pinDiameter*.07;ctx.shadowOffsetY=pinDiameter*.10;
      ctx.drawImage(pin,-pinDiameter/2,-pinDiameter/2,pinDiameter,pinDiameter);
      ctx.restore();
      ctx.restore();
    }
  }

  function render(p,tail,dt,reduced,motion=[[0,0],[0,0]],folds=tail) {
    last=p;lag=tail;foldLag=folds;clothMotion=motion;
    if(p===1) {
      for(const bob of pendulums){bob.angle=bob.speed=bob.velocity=0;bob.anchor=null;}
      return false;
    }
    const ratio=Math.min(window.devicePixelRatio||1,2,2560/stage.clientWidth);
    if(w!==stage.clientWidth||h!==stage.clientHeight||scale!==ratio) {
      w=stage.clientWidth;h=stage.clientHeight;scale=ratio;
      size=Math.min(h*.213,w*.27);
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*.55*scale);
      ctx.scale(scale,scale);ctx.imageSmoothingQuality='high';
      for(const bob of pendulums)bob.anchor=null;
    }
    let moving=false;
    for(const bob of pendulums) {
      const anchor=clothPoint(bob.side,.56,.15).localX;
      const velocity=bob.anchor===null?0:clamp((bob.anchor-anchor)/Math.max(.001,dt),-1.8,1.8);
      bob.anchor=anchor;
      if(reduced)bob.angle=bob.speed=bob.velocity=0;
      else {
        bob.speed+=(velocity-bob.velocity)*2.5;
        bob.velocity=velocity;
        const frequency=8.6+bob.side*.36;
        const steps=Math.max(1,Math.ceil(dt*120)),delta=dt/steps;
        for(let i=0;i<steps;i++){
          bob.speed-=(frequency*frequency*Math.sin(bob.angle)+5.5*bob.speed)*delta;
          bob.angle=clamp(bob.angle+bob.speed*delta,-.33,.33);
        }
        if(Math.abs(bob.angle)+Math.abs(bob.speed)/frequency>.001) moving=true;
        else bob.angle=bob.speed=0;
      }
    }
    paint();return moving;
  }
  makePin();
  silk.onload=()=>{prepareMaterial();if(w&&last<1)paint();};
  silk.src='assets/astra-tassel.webp';
  return render;
}