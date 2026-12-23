// Material coordinates run from the wings to the centre seam on each half.
// The header follows the track. The lower hem catches up on a second time scale.
function createVelvet(stage) {
  const source = stage.querySelector('#velvet-source');
  let canvas = stage.querySelector('.curtain-canvas');
  const seam = 842 / 1672;
  const vertex = `#version 300 es
    uniform sampler2D velvet;
    uniform float opening, lag, foldLag, side, seam, motionBlur, shutter;
    uniform vec2 clothMotion;
    in vec2 node;
    out vec2 uv;
    out vec4 shading;
    void main() {
      float u = min(1., node.x), v = node.y;
      float swing = 4. * opening * (1.-opening);
      // Separate carriers on each side never arrive at exactly the same rate.
      float p = clamp(opening + side*(.022*swing + lag*.28), 0., 1.);
      float hem = v*(.35+.65*v), seed = side*1.83;
      float localLag = mix(lag, foldLag, .5 + .5*sin(u*18.+seed+v*1.8));
      float strain = clamp(lag*5.5+clothMotion.y*3.5,-.5,.5);
      // A tug travels down and across the individual pleats, rather than
      // moving the whole photo on a rigid carrier.
      float travelling = sin(u*13.-v*4.8+seed+8.*p);
      float phase = u*43. + 2.8*sin(u*9.+seed) + seed - .65*v + 4.*p
                    + localLag*22. + clothMotion.y*42.*v + strain*travelling;
      float ripple = sin(phase) + .36*sin(phase*1.83 + v*3.) + .13*sin(phase*2.7-v*4.);
      float edge = 1. - 1.034*p + .0015;
      // The leading seam hangs plumb at rest. Only acceleration makes the weighted
      // bottom trail the top carriage, with no permanent bow or scalloped opening.
      edge += swing*.004*v*sin(v*5.8+seed);
      edge += lag*hem*(.96+.04*sin(v*5.2+seed));
      // The top remains on the rail; a short elastic rebound passes down the cloth.
      edge += clothMotion.x * v*(.18+.82*v) + clothMotion.y*.42*v*sin(4.5*v);

      // The material gathers towards the wings. Neighbouring pleats roll at
      // different rates and change their depth as the carriers stack up.
      float load = swing*.84 + .45*p;
      // Extend the outermost pleat beyond the viewport even while the hem
      // is lagging behind the rail during a fast, short gesture.
      float baseWidth = 1.0015 - .69*p;
      float extra = edge + .039*load + .032*abs(lag) - baseWidth;
      float width = baseWidth + .5*(extra + length(vec2(extra,.12*load)));
      float gather = clamp(.64*load+localLag*1.35,.0,.79);
      float x = edge - (1.-u)*width*(1.+gather*u);
      // The wings compact first; the open edge keeps its wider hanging folds.
      x += width*.024*load*sin(u*18.+seed+.8*p)*u*(1.-u)*4.;
      x += width * (load * .005 + .016 * lag * v) * ripple * (1. - pow(u, 9.));
      x += swing*.006*sin(u*12.+seed-.85*v+3.*p)*u*(1.-u)*4.;
      // Each fold bends and rebounds at its own rate, without moving the fixed wings.
      x += width*localLag*(.22+.27*v)*sin(phase*.83-v*.7)*u*(1.-u)*4.;
      x += width*clothMotion.y*(.38+1.05*v)*sin(u*11.+seed-4.6*v)*u*(1.-u)*4.*(.20+.80*v);
      float y = v - v*(1.-v)*(lag*.16*u + load*.009*ripple + localLag*.14*sin(phase));
      // Roll the actual photographic pile over the moving fold shoulders.
      float roll = (.012*load + .23*localLag)*sin(u*18.+seed-2.8*v+4.*p)*u*(1.-u)*4.;
      float materialU = clamp(u+roll,0.,1.);
      float span = side < 0. ? seam : 1.-seam;
      uv = vec2(side < 0. ? materialU*span : 1.-materialU*span, y);
      float pile = textureLod(velvet,uv,3.).r;
      float z = (pile-.42)*.059 + (.009+.008*load)*ripple + clothMotion.y*.23*sin(u*37.+seed-v*5.)*v;
      float depth = z*load*width;
      x += depth*(1.-pow(u,14.))*.53;
      float shadow = max(0.,node.x-1.);
      x += shadow * (.032 + 1.35*abs(shutter));
      gl_Position = vec4(side*(1. - 2.*x*span), 1.-2.*v, -depth, 1.);
      shading = vec4((1.-u)*width, shadow, depth, x);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D velvet;
    uniform float opening, seam, motionBlur, shutter;
    in vec2 uv;
    in vec4 shading;
    out vec4 color;
    float sq(float x) { return x*x; }
    void main() {
      float edge = shading.x, shadow = shading.y, x = shading.w;
      float p = opening;
      float rim = smoothstep(0.,.15,p);
      float slope = dFdx(shading.z) / max(.00001,abs(dFdx(x)));
      if (shadow > .00001) {
        float aperture = rim*smoothstep(0.,.07,1.-p);
        float swept = max(.001,abs(shutter));
        float distance = shadow*(.032+1.35*swept);
        float softShadow = .36*exp(-distance*84.);
        // Exposure trail: the edge leaves a short translucent impression,
        // never a second solid curtain. It is strongest on the opening stroke.
        float trail = .44*motionBlur*exp(-sq(distance/(swept*.86+.001)))
                      *mix(.42,1.,smoothstep(-.01,.01,shutter));
        vec3 cloth = texture(velvet,uv).rgb*.84;
        vec3 hue = mix(vec3(.035,.008,.004),cloth,clamp(trail*1.7,0.,.75));
        color = vec4(hue,clamp((softShadow+trail)*aperture,0.,.78));
        return;
      }
      vec3 velvetRGB = texture(velvet,uv).rgb;
      if (motionBlur > .003) {
        // Five shutter samples along the horizontal direction of travel.
        vec2 delta = vec2(max(.003*motionBlur,abs(shutter)*.42),.001*motionBlur);
        velvetRGB = velvetRGB*.36 + (texture(velvet,uv-delta*.45).rgb+texture(velvet,uv+delta*.45).rgb)*.23
                   + (texture(velvet,uv-delta).rgb+texture(velvet,uv+delta).rgb)*.09;
      }
      // The material is a photographic texture; bring out the existing fine nap rather than painting artificial noise.
      vec3 lowFrequency = textureLod(velvet,uv,1.3).rgb;
      velvetRGB = clamp(velvetRGB + .17*(velvetRGB-lowFrequency),0.,1.);
      float luminance = dot(velvetRGB,vec3(.2126,.7152,.0722));
      velvetRGB = mix(velvetRGB,vec3(luminance),.042);
      // Soft gallery-style lights: warm red-orange from the upper left and a restrained footlight.
      float key = exp(-sq((uv.x-.36)/.39)-sq((uv.y-.23)/.68));
      float fill = exp(-sq((uv.x-.78)/.33)-sq((uv.y-.72)/.55));
      float highlights = smoothstep(.15,.80,velvetRGB.r);
      float volume = 1. + .37*clamp(slope,-1.,1.) + shading.z*7.1;
      float falloff = mix(1.,.59+.40*smoothstep(.0,.44,x),rim);
      float spotlight = .80 + .11*key + .05*fill;
      vec3 c = velvetRGB * volume * falloff * spotlight;
      c += vec3(.08,.034,.004)*highlights*(.72*key+.28*fill);
      // Woven selvedge and dark thread: subtle, narrow material-coordinate detailing.
      float dist = abs(uv.x-seam);
      float foldedEdge = exp(-sq((dist-.009)/.0029));
      float thread = exp(-sq((dist-.0115)/.00095));
      float threadAA = max(.055,fwidth(uv.y*149.));
      float stitch = 1.-smoothstep(.22-threadAA,.22+threadAA,abs(fract(uv.y*149.+.18)-.5));
      float cord = exp(-sq((dist-.0031)/.00145));
      c *= 1.-.17*foldedEdge;
      c += vec3(.105,.026,.008)*(thread*stitch*.48+cord*.29)*(.4+.6*highlights);
      // A soft amber side light grazes the nap only at illuminated raised folds and opening edges.
      float contour = exp(-edge*92.)*rim;
      float light = .34 + .66*key;
      c += vec3(.82,.22,.025)*light*(contour*(.075+.085*highlights)
           + .115*rim*clamp(slope,0.,1.)*velvetRGB.r*velvetRGB.r);
      c = clamp(c,0.,1.);
      float edgeExposure = abs(shutter)*.48;
      float coverage = 1.-.33*motionBlur*exp(-sq(edge/(edgeExposure+.001)))*rim*smoothstep(0.,.07,1.-p);
      color = vec4(c,coverage);
    }`;

  function makeMesh(gl) {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    const cols = 240, rows = 72;
    const points = [], indices = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols + 1; i++) {
        const n = points.length / 2, next = n + cols + 2;
        points.push(i > cols ? 2 : i / cols, j / rows);
        if (j < rows && i <= cols) indices.push(n,n+1,next, next,n+1,next+1);
      }
    }
    const position = gl.getAttribLocation(program, 'node');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    const uniform = name => gl.getUniformLocation(program, name);
    const opening = uniform('opening'), lag = uniform('lag'), foldLag = uniform('foldLag'), side = uniform('side'), clothMotion = uniform('clothMotion'), blur = uniform('motionBlur'), exposure = uniform('shutter');
    gl.uniform1f(uniform('seam'), seam);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (gl.getError() !== gl.NO_ERROR) throw Error('Curtain texture unavailable');
    return (p, tail, folds, motion, blurAmount=0, shutterAmount=0) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(opening, p);
      gl.uniform1f(lag, tail);
      gl.uniform1f(foldLag, folds);
      gl.uniform1f(blur,blurAmount); gl.uniform1f(exposure,shutterAmount);
      for (const sign of [-1,1]) {
        gl.uniform1f(side, sign);
        gl.uniform2fv(clothMotion, motion[sign < 0 ? 0 : 1]);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      }
    };
  }

  // The same weighted silhouette when WebGL is unavailable.
  function makeScanlines() {
    const ctx = canvas.getContext('2d');
    return (p, tail, folds, motion) => {
      const {width:w, height:h} = canvas;
      ctx.clearRect(0, 0, w, h);
      if (!p) return ctx.drawImage(source, 0, 0, w, h);
      const swing = 4*p*(1-p);
      for (const sign of [-1,1]) {
        const [sway, wave] = motion[sign < 0 ? 0 : 1];
        const sideP = Math.min(1, Math.max(0, p+sign*(.022*swing+tail*.28)));
        const span = sign < 0 ? seam : 1-seam;
        const baseWidth = w*span*(1.0015-.69*sideP), src = source.naturalWidth*span;
        for (let y=0; y<h; y+=2) {
          const v = y/h;
          const edge = w*span*(1.0015-1.034*sideP + swing*.004*v*Math.sin(v*5.8+sign*1.83)
              + tail*v*(.35+.65*v)*(.96+.04*Math.sin(v*5.2+sign*1.83))
              + sway*v*(.18+.82*v) + wave*.42*v*Math.sin(4.5*v));
          if (edge <= 0) continue;
          const width = Math.max(baseWidth, edge);
          ctx.drawImage(source, sign<0 ? 0 : source.naturalWidth-src, v*source.naturalHeight,
            src, 2*source.naturalHeight/h, sign<0 ? edge-width : w-edge, y, width, 2);
        }
      }
    };
  }

  let draw, current = 0, delay = 0, foldDelay = 0, displacement = [[0,0],[0,0]], lastBlur=0, lastShutter=0;
  function render(p, lag, folds = 0, motion = [[0,0],[0,0]], blur = 0, shutter = 0) {
    current = p;
    delay = lag;
    foldDelay = folds;
    displacement = motion;
    lastBlur=blur; lastShutter=shutter;
    if (!draw || p === 1) return;
    const {clientWidth:w, clientHeight:h} = stage;
    const scale = Math.min(window.devicePixelRatio || 1, 2400/w, 1440/h);
    if (canvas.width !== Math.round(w*scale)) canvas.width = Math.round(w*scale);
    if (canvas.height !== Math.round(h*scale)) canvas.height = Math.round(h*scale);
    draw(p, lag, folds, motion, blur, shutter);
  }
  function fallback() {
    const fresh = canvas.cloneNode(false);
    fresh.classList.add('curtain-canvas--flat');
    canvas.replaceWith(fresh);
    canvas = fresh;
    draw = makeScanlines();
    render(current, delay, foldDelay, displacement,lastBlur,lastShutter);
  }
  source.onload = () => {
    try {
      const gl = canvas.getContext('webgl2', {alpha:true, depth:false, antialias:false});
      if (gl) {
        draw = makeMesh(gl);
        canvas.addEventListener('webglcontextlost', fallback, {once:true});
        render(current, delay, foldDelay, displacement,lastBlur,lastShutter);
      } else fallback();
    } catch (error) {
      console.warn('Using Canvas 2D for the curtain', error);
      fallback();
    }
    stage.classList.add('has-velvet');
  };
  const loadImage = () => { source.src = 'assets/astra-velvet.webp'; };
  if (location.protocol === 'file:') {
    // Browsers restrict direct upload of file:// images to WebGL.
    const local = document.createElement('script');
    local.onerror = loadImage;
    local.src = 'assets/astra-local.js';
    document.head.append(local);
  } else loadImage();
  return render;
}
