/* ASCII DIMENSION - WebGL renderer: 3D scene pass + ASCII post-process pass */
'use strict';
AD.Engine = class {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL is not available');
    this.gl = gl;
    this.proj = new Float32Array(16); this.view = new Float32Array(16);
    this.vp = new Float32Array(16); this.model = new Float32Array(16);
    this.detail = 'medium';
    this.lights = new Float32Array(8 * 3); this.lightCol = new Float32Array(8 * 3);
    this.boxMin = new Float32Array(12 * 3); this.boxMax = new Float32Array(12 * 3);
    this.maxParticles = 900;
    this.pData = new Float32Array(this.maxParticles * 7);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.resize(true); });
    this.init();
    this.resize(true);
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, a = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[n] = gl.getUniformLocation(p, n);
    }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
      const n = gl.getActiveAttrib(p, i).name;
      a[n] = gl.getAttribLocation(p, n);
    }
    return { p, u, a };
  }

  init() {
    const gl = this.gl;
    const hp = 'precision mediump float;\n#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#endif\n';

    this.sceneProg = this.program(`
      attribute vec3 aPos; attribute vec3 aNor;
      uniform mat4 uVP, uModel;
      varying vec3 vW, vN, vL;
      varying float vD;
      void main(){
        vec4 w = uModel * vec4(aPos,1.0);
        vW = w.xyz; vL = aPos;
        vN = mat3(uModel) * aNor;
        gl_Position = uVP * w;
        vD = gl_Position.w;
      }`, hp + `
      varying vec3 vW, vN, vL;
      varying float vD;
      uniform vec3 uColor, uCam;
      uniform float uEmit, uMat, uTime, uFar;
      uniform vec3 uLight[8], uLightCol[8];
      uniform vec3 uBoxMin[12], uBoxMax[12];
      const vec3 SUN = vec3(0.3906, 0.8593, 0.3302);
      float shadow(vec3 ro){
        vec3 inv = 1.0 / SUN;
        for(int i=0;i<12;i++){
          vec3 a = (uBoxMin[i]-ro)*inv, b = (uBoxMax[i]-ro)*inv;
          float tn = max(max(min(a.x,b.x), min(a.y,b.y)), min(a.z,b.z));
          float tf = min(min(max(a.x,b.x), max(a.y,b.y)), max(a.z,b.z));
          if(tf > max(tn, 0.02)) return 0.3;
        }
        return 1.0;
      }
      void main(){
        vec3 n = normalize(vN);
        vec3 v = normalize(uCam - vW);
        float diff = max(dot(n, SUN), 0.0);
        float sh = shadow(vW + n*0.04);
        float lum = 0.17 + 0.62*diff*sh + 0.09*max(dot(n, vec3(-0.7,0.1,-0.7)),0.0);
        lum *= mix(1.0, 0.72, 1.0 - sh);
        float rim = pow(1.0 - max(dot(n,v),0.0), 3.0);
        vec3 col = uColor * (lum + rim*0.25);
        if(uMat > 0.5 && uMat < 1.5){               /* circuit floor */
          vec3 q = abs(fract(vW*0.5) - 0.5);
          if(n.y > 0.7){
            float line = step(0.44, max(q.x, q.z));
            float pulse = pow(0.5+0.5*sin((vW.x+vW.z)*0.7 - uTime*2.4), 8.0);
            col *= 0.3 + line*0.8;
            col += uColor * line * pulse * 0.6;
          } else {
            col *= 0.55 + 0.45*step(0.5, fract(vW.y*1.6));
          }
          vec3 e = 1.0 - abs(vL)*2.0;                /* glowing box edges */
          float edge = step(1.6, step(e.x,0.02)+step(e.y,0.02)+step(e.z,0.02));
          col = mix(col, vec3(1.0,0.95,1.0), edge*0.35);
        } else if(uMat > 1.5 && uMat < 2.5){         /* hologram */
          float s = step(0.55, fract(vW.y*3.0 - uTime*1.5 + (vW.x+vW.z)*0.6));
          if(s < 0.5) discard;
          col = uColor * (0.45 + rim);
        }
        for(int i=0;i<8;i++){
          vec3 d = uLight[i] - vW;
          float r2 = dot(d,d);
          float k = max(1.0 - r2/20.0, 0.0);
          col += uLightCol[i] * k*k * (0.25 + max(dot(n, d*inversesqrt(r2+0.001)),0.0)) * 0.55;
        }
        col = mix(col, uColor*(1.0 + rim*0.5), uEmit);
        float fog = clamp((vD - 14.0) / (uFar - 14.0), 0.0, 1.0);
        col *= 1.0 - fog*0.85;
        gl_FragColor = vec4(col, clamp(vD/uFar, 0.0, 0.985));
      }`);

    this.partProg = this.program(`
      attribute vec3 aPos; attribute vec4 aCol;
      uniform mat4 uVP; uniform float uScale, uFar;
      varying vec4 vC;
      void main(){
        gl_Position = uVP * vec4(aPos,1.0);
        gl_PointSize = clamp(aCol.a * uScale / max(gl_Position.w, 0.1), 1.0, 7.0);
        vC = vec4(aCol.rgb, clamp(gl_Position.w/uFar, 0.0, 0.985));
      }`, hp + `varying vec4 vC; void main(){ gl_FragColor = vC; }`);

    this.postProg = this.program(`
      attribute vec2 aPos; varying vec2 vUv;
      void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`, hp + `
      varying vec2 vUv;
      uniform sampler2D uScene, uAtlas;
      uniform vec2 uGrid, uLook;
      uniform float uTime, uGlyphs, uGlitch, uFade, uRain;
      uniform vec3 uFlash, uNebA, uNebB;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
      }
      float luma(vec3 c){ return max(dot(c, vec3(0.35,0.5,0.25)), max(c.r,max(c.g,c.b))*0.62); }
      void main(){
        vec2 cell = floor(vUv*uGrid);
        vec2 local = fract(vUv*uGrid);
        if(uGlitch > 0.01){
          float row = hash(vec2(cell.y, floor(uTime*24.0)));
          if(row < uGlitch*0.35) cell.x += floor((hash(vec2(cell.y,uTime))-0.5)*14.0*uGlitch);
        }
        vec2 c = (cell+0.5)/uGrid, t = 0.25/uGrid;
        vec4 s0 = texture2D(uScene, c+vec2(-t.x,-t.y)), s1 = texture2D(uScene, c+vec2(t.x,-t.y));
        vec4 s2 = texture2D(uScene, c+vec2(-t.x, t.y)), s3 = texture2D(uScene, c+vec2(t.x, t.y));
        vec3 col = (s0.rgb+s1.rgb+s2.rgb+s3.rgb)*0.25;
        float d = min(min(s0.a,s1.a), min(s2.a,s3.a));
        float L = luma(col);
        vec2 px = vec2(1.0/uGrid.x, 0.0), py = vec2(0.0, 1.0/uGrid.y);
        vec4 nl = texture2D(uScene,c-px), nr = texture2D(uScene,c+px);
        vec4 nd = texture2D(uScene,c-py), nu = texture2D(uScene,c+py);
        float glyph; vec3 ink; float back = 0.0;
        if(d > 0.99){
          /* sky: stars, nebula, data rain and object glow */
          vec2 sc = cell + floor(uLook * uGrid);
          float star = hash(sc);
          float neb = noise(sc*vec2(0.055,0.035) + vec2(uTime*0.05, -uTime*0.02));
          neb *= noise(sc*vec2(0.11,0.08) - vec2(uTime*0.03, 0.0));
          glyph = 0.0; ink = vec3(0.0);
          if(neb > 0.34){ glyph = hash(sc+7.0) > 0.5 ? 1.0 : 2.0; ink = mix(uNebA, uNebB, noise(sc*0.04)) * (neb-0.3)*1.9; }
          if(star > 0.988){
            float tw = 0.5+0.5*sin(uTime*(1.0+star*3.0) + star*90.0);
            glyph = star > 0.997 ? 6.0 : 1.0;
            ink = (star > 0.9965 ? vec3(1.0,0.8,0.35) : vec3(0.75,0.7,1.0)) * tw;
          }
          float colh = hash(vec2(sc.x, 3.0));
          if(colh < uRain){
            float head = fract(cell.y/uGrid.y + uTime*(0.08+colh) + hash(vec2(sc.x,9.0)));
            if(head < 0.22){
              glyph = 1.0 + floor(hash(cell + floor(uTime*6.0))*(uGlyphs-1.0));
              ink = mix(uNebB, vec3(0.9), step(head,0.012)) * (1.0-head/0.22)*0.55;
            }
          }
          vec3 glow = (texture2D(uScene,c+px*2.5).rgb + texture2D(uScene,c-px*2.5).rgb +
                       texture2D(uScene,c+py*1.8).rgb + texture2D(uScene,c-py*1.8).rgb)*0.25;
          if(luma(glow) > 0.14){ glyph = 2.0; ink = glow*0.9; }
        } else {
          float v = clamp(pow(L, 0.92), 0.0, 1.0);
          glyph = floor(v*(uGlyphs-1.0) + 0.6);
          glyph = clamp(glyph, 1.0, uGlyphs-1.0);
          vec3 hue = col / max(max(col.r, max(col.g,col.b)), 0.001);
          ink = hue * mix(0.5, 1.0, v);
          ink = mix(ink, vec3(1.0), smoothstep(0.82, 1.15, L)*0.75);
          ink *= smoothstep(0.015, 0.1, L)*0.75 + 0.25;
          back = 0.16;
          /* silhouettes drawn with directional characters */
          float th = 0.006 + d*0.07;
          float ex = max(nl.a - d, nr.a - d), ey = max(nu.a - d, nd.a - d);
          if(max(ex,ey) > th){
            float gx = nr.a - nl.a, gy = nu.a - nd.a;
            float e;
            if(abs(gx) > abs(gy)*2.2) e = 0.0;
            else if(abs(gy) > abs(gx)*2.2) e = 1.0;
            else e = gx*gy > 0.0 ? 3.0 : 2.0;
            glyph = uGlyphs + e;
            ink = mix(hue, vec3(1.0), 0.35) * (1.0 - d*0.55);
          }
        }
        float m = texture2D(uAtlas, vec2((glyph + local.x)/(uGlyphs+4.0), local.y)).r;
        vec3 o = ink*m*1.18 + col*back;
        o += uFlash * (0.25 + m*0.75);
        float vig = 1.0 - 0.35*pow(length(vUv-0.5)*1.25, 3.0);
        gl_FragColor = vec4(o*vig*uFade, 1.0);
      }`);

    this.meshes = {};
    this.buildMeshes();
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.pBuf = gl.createBuffer();
    this.atlasTex = gl.createTexture();
    this.fbo = gl.createFramebuffer();
    this.sceneTex = gl.createTexture();
    this.depthBuf = gl.createRenderbuffer();
  }

  /* flat-shaded meshes, interleaved position + normal */
  mesh(name, tris) {
    const gl = this.gl, data = [];
    for (const [a, b, c] of tris) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
      data.push(...a, ...n, ...b, ...n, ...c, ...n);
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    this.meshes[name] = { buf, count: data.length / 6 };
  }

  buildMeshes() {
    const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
    const h = 0.5;
    this.mesh('cube', [
      ...quad([-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]), ...quad([h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]),
      ...quad([h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]), ...quad([-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]),
      ...quad([-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]), ...quad([-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h])]);

    const px = [h, 0, 0], nx = [-h, 0, 0], py = [0, h, 0], ny = [0, -h, 0], pz = [0, 0, h], nz = [0, 0, -h];
    this.mesh('octa', [[px, py, pz], [pz, py, nx], [nx, py, nz], [nz, py, px], [pz, ny, px], [nx, ny, pz], [nz, ny, nx], [px, ny, nz]]);

    const b0 = [-h, -h, h], b1 = [h, -h, h], b2 = [h, -h, -h], b3 = [-h, -h, -h];
    this.mesh('pyramid', [[b0, b1, py], [b1, b2, py], [b2, b3, py], [b3, b0, py], ...quad(b3, b2, b1, b0)]);

    const t = (1 + Math.sqrt(5)) / 2;
    const iv = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      .map(v => { const l = Math.hypot(...v) * 2; return v.map(x => x / l); });
    this.mesh('ico', [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => iv[i])));

    const torus = (name, R, r, N, M) => {
      const P = (i, j) => {
        const a = i / N * Math.PI * 2, b = j / M * Math.PI * 2, k = R + r * Math.cos(b);
        return [k * Math.cos(a), r * Math.sin(b), k * Math.sin(a)];
      };
      const tris = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) tris.push(...quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)));
      this.mesh(name, tris);
    };
    torus('torus', 0.5, 0.11, 24, 8);
    torus('ring', 0.5, 0.035, 28, 5);
  }

  makeAtlas(cw, ch) {
    const gl = this.gl, ramp = ' .,:-~;=+<>*%$#@', edges = '|-/\\';
    const all = ramp + edges;
    const c = document.createElement('canvas');
    c.width = cw * all.length; c.height = ch;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${Math.floor(Math.min(ch * 1.04, cw * 1.75))}px "DejaVu Sans Mono","Roboto Mono",Menlo,Consolas,monospace`;
    [...all].forEach((chr, i) => {
      g.save(); g.beginPath(); g.rect(i * cw, 0, cw, ch); g.clip();
      g.fillText(chr, i * cw + cw / 2, ch / 2);
      g.restore();
    });
    this.glyphCount = ramp.length;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
    this.texParams(gl.LINEAR);
  }

  texParams(filter) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  setDetail(d) { if (d !== this.detail) { this.detail = d; this.resize(true); } }

  resize(force) {
    const gl = this.gl;
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const key = w + 'x' + h + 'x' + dpr;
    if (!force && key === this.sizeKey) return;
    this.sizeKey = key;
    /* character cell in CSS pixels; larger screens get proportionally larger cells */
    const base = { low: 7, medium: 5.6, high: 4.6 }[this.detail] * Math.max(1, Math.sqrt(w * h / (400 * 850)) * 0.95);
    const cw = Math.max(5, Math.round(base * dpr)), ch = Math.round(cw * 1.55);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.cols = Math.ceil(this.canvas.width / cw); this.rows = Math.ceil(this.canvas.height / ch);
    this.cw = cw; this.ch = ch;
    this.aspect = w / h;
    this.makeAtlas(cw, ch);

    this.sw = this.cols * 2; this.sh = this.rows * 2;
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.sw, this.sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.texParams(gl.NEAREST);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depthBuf);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.sw, this.sh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depthBuf);
  }

  begin(cam, time) {
    const gl = this.gl;
    this.cam = cam;
    const fov = this.aspect < 1 ? 1.12 : 0.9;
    this.far = 75;
    AD.m4.perspective(this.proj, fov, this.aspect, 0.3, 160);
    AD.m4.lookAt(this.view, cam.x, cam.y, cam.z, cam.tx, cam.ty, cam.tz);
    AD.m4.mul(this.vp, this.proj, this.view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.sw, this.sh);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const P = this.sceneProg;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
    gl.uniform3f(P.u.uCam, cam.x, cam.y, cam.z);
    gl.uniform1f(P.u.uTime, time);
    gl.uniform1f(P.u.uFar, this.far);
    gl.uniform3fv(P.u.uLight, this.lights);
    gl.uniform3fv(P.u.uLightCol, this.lightCol);
    gl.uniform3fv(P.u.uBoxMin, this.boxMin);
    gl.uniform3fv(P.u.uBoxMax, this.boxMax);
    this.bound = null;
  }

  /* draw one mesh: position, scale, rotation (y, x, z), color, emissive 0..1, material */
  draw(name, x, y, z, sx, sy, sz, ry, rx, rz, color, emit, mat) {
    const gl = this.gl, P = this.sceneProg, m = this.meshes[name];
    if (this.bound !== m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      gl.enableVertexAttribArray(P.a.aPos); gl.enableVertexAttribArray(P.a.aNor);
      gl.vertexAttribPointer(P.a.aPos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(P.a.aNor, 3, gl.FLOAT, false, 24, 12);
      this.bound = m;
    }
    AD.m4.compose(this.model, x, y, z, rx || 0, ry || 0, rz || 0, sx, sy, sz);
    gl.uniformMatrix4fv(P.u.uModel, false, this.model);
    gl.uniform3f(P.u.uColor, color[0], color[1], color[2]);
    gl.uniform1f(P.u.uEmit, emit || 0);
    gl.uniform1f(P.u.uMat, mat || 0);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
  }

  particles(n) {
    if (!n) return;
    const gl = this.gl, P = this.partProg;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
    gl.uniform1f(P.u.uScale, this.sh * 0.11);
    gl.uniform1f(P.u.uFar, this.far);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.pData.subarray(0, n * 7), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(P.a.aPos); gl.enableVertexAttribArray(P.a.aCol);
    gl.vertexAttribPointer(P.a.aPos, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(P.a.aCol, 4, gl.FLOAT, false, 28, 12);
    gl.drawArrays(gl.POINTS, 0, n);
    this.bound = null;
  }

  end(fx) {
    const gl = this.gl, P = this.postProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const W = this.cols * this.cw, H = this.rows * this.ch;
    gl.viewport(0, this.canvas.height - H, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(P.p);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(P.a.aPos);
    gl.vertexAttribPointer(P.a.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex); gl.uniform1i(P.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.atlasTex); gl.uniform1i(P.u.uAtlas, 1);
    gl.uniform2f(P.u.uGrid, this.cols, this.rows);
    gl.uniform2f(P.u.uLook, fx.lookX, fx.lookY);
    gl.uniform1f(P.u.uTime, fx.time);
    gl.uniform1f(P.u.uGlyphs, this.glyphCount);
    gl.uniform1f(P.u.uGlitch, fx.glitch);
    gl.uniform1f(P.u.uFade, fx.fade);
    gl.uniform1f(P.u.uRain, fx.rain);
    gl.uniform3fv(P.u.uFlash, fx.flash);
    gl.uniform3fv(P.u.uNebA, fx.nebA);
    gl.uniform3fv(P.u.uNebB, fx.nebB);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    this.bound = null;
  }
};
