// Two independent loops of passementerie on each leaf of the curtain.
function createTassels(stage) {
  const canvas = stage.querySelector('.curtain-tassels');
  const ctx = canvas.getContext('2d');
  const silk = new Image();
  const pin = document.createElement('canvas');
  const knot = pin.getContext('2d');
  let w, h, size, scale, last = 0, lag = 0;
  let clothMotion = [[0,0],[0,0]];
  const pendulums = [-1, 1].map(side => ({side, angle: 0, speed: 0, velocity: 0, sway: 0}));
  const limit = (x, bound) => Math.max(-bound, Math.min(bound, x));

  // An embossed rosette with fluted petals and a garnet centre.
  function makePin() {
    pin.width = pin.height = 192;
    knot.translate(96, 96);
    function disk(r, colors) {
      const shade = knot.createRadialGradient(-r*.34, -r*.46, 1, 0, 0, r);
      colors.forEach((c, i) => shade.addColorStop(i / (colors.length - 1), c));
      knot.fillStyle = shade;
      knot.beginPath();
      knot.arc(0, 0, r, 0, Math.PI*2);
      knot.fill();
    }
    disk(84, ['#ffe1a0','#78401e','#37150d']);
    for (let i=0; i<18; i++) {
      knot.rotate(Math.PI/9);
      const shade = knot.createLinearGradient(-14, 0, 14, 0);
      ['#402012','#bc7740','#ffe3aa','#a65e2a','#44190b'].forEach((c,j) => shade.addColorStop(j/4, c));
      knot.fillStyle = shade;
      knot.beginPath();
      knot.ellipse(0, 61, 13, 30, 0, 0, Math.PI*2);
      knot.fill();
    }
    disk(51, ['#3b110a','#8a4925','#2a0a03','#ffe6ab','#4a180a']);
    disk(34, ['#fff0c8','#ae2511','#600a09','#320803','#7b1d08']);
  }

  // Use one complete turn of the photographed rope as a repeating strand.
  // Step along arc length so the pitch of the twist stays constant on bends.
  function loop(span, rise, sag, diameter) {
    const step = diameter * .76;
    let x = 0, y = 0;
    for (let t=0; t<1;) {
      const slope = rise + 4*sag*(1-2*t);
      t += step / Math.hypot(span, slope);
      const nextX = -span*t, nextY = rise*t + 4*sag*t*(1-t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(x-nextX, nextY-y));
      ctx.drawImage(silk, 120, 26, 24, 18, -diameter*.5, -.6, diameter, step+1);
      ctx.restore();
      x = nextX;
      y = nextY;
    }
  }

  function paint() {
    if (!silk.naturalWidth || !size) return;
    ctx.clearRect(0, 0, w, h);
    const swing = 4*last*(1-last);
    for (const {side, angle} of pendulums) {
      const p = last + side*.008*swing;
      const span = w * (side < 0 ? 842/1672 : 830/1672);
      const load = swing*.84 + .45*p;
      // Same carrier spacing and gather as the velvet at the mounting pleat.
      const u = .56, v = .15, seed = side*1.83;
      const [sway,wave] = clothMotion[side < 0 ? 0 : 1];
      const edge = 1.0015-1.034*p + swing*.0035*v*Math.sin(v*5.8+seed)
        + lag*v*(.35+.65*v)*(.96+.04*Math.sin(v*5.2+seed))
        + sway*v*(.28+.72*v) + wave*.24*v*Math.sin(4.5*v);
      const base = 1.0015-.69*p, extra = edge+.039*load+.032*Math.abs(lag)-base;
      const width = base+.5*(extra+Math.hypot(extra,.12*load));
      const bend = width*wave*(.25+.80*v)*Math.sin(u*11+seed-4.6*v)*u*(1-u)*4*(.20+.80*v);
      const x = span * (edge - (1-u)*width*(1+.38*u*load) + bend);
      if (x < -size*.48) continue;
      const y = h*.15;
      ctx.save();
      ctx.translate(side<0 ? x : w-x, y);
      ctx.save();
      ctx.scale(-side, 1);
      const reach = span*.72*width;
      const dip = Math.min(.17*h, w*.11)*(1+.18*load + .12*angle);
      ctx.globalAlpha = .86;
      loop(reach, -dip*1.35, dip, size*.037);
      loop(reach, -dip*1.35, dip*1.36, size*.027);
      ctx.restore();
      ctx.save();
      ctx.rotate(side*angle);
      ctx.drawImage(silk, -size*.193, -size*.03, size*.386, size);
      ctx.restore();
      const diameter = size*.21;
      ctx.drawImage(pin, -diameter/2, -diameter/2, diameter, diameter);
      ctx.restore();
    }
  }

  function render(p, tail, dt, reduced, motion = [[0,0],[0,0]]) {
    const velocity = limit((p-last)/dt, 1.25);
    last = p;
    lag = tail;
    clothMotion = motion;
    if (p === 1) {
      for (const bob of pendulums) bob.angle = bob.speed = bob.velocity = bob.sway = 0;
      return false;
    }
    const ratio = Math.min(window.devicePixelRatio || 1, 2, 2560/stage.clientWidth);
    if (w !== stage.clientWidth || h !== stage.clientHeight || scale !== ratio) {
      w = stage.clientWidth;
      h = stage.clientHeight;
      scale = ratio;
      size = Math.min(h*.213, w*.27);
      canvas.width = Math.round(w*scale);
      canvas.height = Math.round(h*.55*scale);
      ctx.scale(scale, scale);
      ctx.imageSmoothingQuality = 'high';
    }
    let moving = false;
    for (const bob of pendulums) {
      if (reduced) bob.angle = bob.speed = bob.velocity = bob.sway = 0;
      else {
        // A change in the pin's velocity imparts an opposite angular impulse.
        const sway = motion[bob.side < 0 ? 0 : 1][0];
        const pinVelocity = limit(velocity - .16*(sway-bob.sway)/dt, 1.7);
        bob.sway = sway;
        bob.speed += (pinVelocity - bob.velocity)*2.6;
        bob.velocity = pinVelocity;
        const frequency = 9 + bob.side*.32;
        const steps = Math.ceil(dt*120);
        const delta = dt/steps;
        for (let i=0; i<steps; i++) {
          bob.speed -= (frequency*frequency*Math.sin(bob.angle) + 5.8*bob.speed)*delta;
          bob.angle = limit(bob.angle + bob.speed*delta, .30);
        }
        if (Math.abs(bob.angle) + Math.abs(bob.speed)/frequency > .0007) moving = true;
        else bob.angle = bob.speed = 0;
      }
    }
    paint();
    return moving;
  }
  makePin();
  silk.onload = () => { if (w && last < 1) paint(); };
  silk.src = 'assets/astra-tassel.webp';
  return render;
}
