// Socle WebGL2 : contexte, programmes, tampons, cibles de rendu.
export class GL {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.floatRT = !!gl.getExtension('EXT_color_buffer_float');
    this.halfRT = this.floatRT || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.maxAniso = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.quad = this.vao([{ data: new Float32Array([-1, -1, 3, -1, -1, 3]), size: 2, loc: 0 }], null, 3);
    this.units = 0;
  }
  // --- Programmes. Les variables uniformes sont posées par nom.
  program(name, vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s;
    };
    const p = gl.createProgram(), v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return { name, p, v, f, u: null };
  }
  finish(prog) {
    const gl = this.gl;
    if (!gl.getProgramParameter(prog.p, gl.LINK_STATUS)) {
      const log = [prog.v, prog.f].map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(prog.p);
      throw new Error('Shader ' + prog.name + ' : ' + log);
    }
    prog.u = {}; let unit = 0; gl.useProgram(prog.p);
    const n = gl.getProgramParameter(prog.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(prog.p, i), nm = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(prog.p, a.name);
      if (!loc) continue;
      const tex = [gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE].includes(a.type);
      prog.u[nm] = { loc, type: a.type, size: a.size, unit: tex ? unit : -1 };
      if (tex) { gl.uniform1i(loc, unit); unit++; }
    }
    const b = gl.getUniformBlockIndex(prog.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog.p, b, 0);
    return prog;
  }
  use(prog, vals) { this.gl.useProgram(prog.p); this.cur = prog; if (vals) this.set(vals); return prog; }
  set(vals) {
    const gl = this.gl, U = this.cur.u;
    for (const k in vals) {
      const u = U[k]; if (!u) continue; const v = vals[k];
      if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(v.target, v.tex); continue; }
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
      }
    }
  }
  // --- Géométrie. attrs : {data|buf, size, loc, type, norm, stride, off, div, int}
  buffer(data, dyn, target) {
    const gl = this.gl, b = gl.createBuffer(), t = target || gl.ARRAY_BUFFER; gl.bindBuffer(t, b);
    gl.bufferData(t, data, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b;
  }
  vao(attrs, index, count) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); const o = { vao, count, bufs: [] };
    for (const a of attrs) {
      const buf = a.buf || this.buffer(a.data, a.dyn); gl.bindBuffer(gl.ARRAY_BUFFER, buf); if (!a.buf) o.bufs.push(buf);
      const type = a.type || gl.FLOAT; gl.enableVertexAttribArray(a.loc);
      if (a.int) gl.vertexAttribIPointer(a.loc, a.size, type, a.stride || 0, a.off || 0);
      else gl.vertexAttribPointer(a.loc, a.size, type, !!a.norm, a.stride || 0, a.off || 0);
      if (a.div) gl.vertexAttribDivisor(a.loc, a.div);
    }
    if (index) { o.ibo = index instanceof WebGLBuffer ? index : this.buffer(index, false, gl.ELEMENT_ARRAY_BUFFER); if (!(index instanceof WebGLBuffer)) o.bufs.push(o.ibo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ibo); o.itype = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; if (count === undefined) o.count = index.length; }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); return o;
  }
  draw(m, inst, mode) {
    const gl = this.gl; gl.bindVertexArray(m.vao); const md = mode === undefined ? gl.TRIANGLES : mode;
    if (m.ibo) inst === undefined ? gl.drawElements(md, m.count, m.itype, 0) : gl.drawElementsInstanced(md, m.count, m.itype, 0, inst);
    else inst === undefined ? gl.drawArrays(md, 0, m.count) : gl.drawArraysInstanced(md, 0, m.count, inst);
  }
  free(m) { const gl = this.gl; gl.deleteVertexArray(m.vao); m.bufs.forEach((b) => gl.deleteBuffer(b)); }
  // --- Textures et cibles
  texture(o) {
    const gl = this.gl, t = gl.createTexture(), target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.bindTexture(target, t);
    const mips = o.mips ? Math.floor(Math.log2(Math.max(o.w, o.h))) + 1 : 1;
    if (o.layers) gl.texStorage3D(target, mips, o.fmt, o.w, o.h, o.layers); else gl.texStorage2D(target, mips, o.fmt, o.w, o.h);
    const near = o.nearest; gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    const w = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(target, gl.TEXTURE_WRAP_S, w); gl.texParameteri(target, gl.TEXTURE_WRAP_T, w);
    if (o.compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    if (o.aniso && this.aniso) gl.texParameterf(target, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, this.maxAniso));
    return { tex: t, target, w: o.w, h: o.h, mips, fmt: o.fmt };
  }
  mip(t) { const gl = this.gl; gl.bindTexture(t.target, t.tex); gl.generateMipmap(t.target); }
  image(img, o) {
    const gl = this.gl, fmt = o.fmt || gl.RGBA8, w = img.width, h = img.height, t = this.texture({ ...o, fmt, w, h });
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const f = fmt === gl.R8 ? gl.RED : gl.RGBA; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, gl.UNSIGNED_BYTE, img); if (o.mips) gl.generateMipmap(gl.TEXTURE_2D); return t;
  }
  target(color, depth, layer) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (color) layer === undefined ? gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color.tex, 0) : gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, color.tex, 0, layer);
    else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
    const r = color || depth; return { fbo: f, w: r.w, h: r.h, color, depth, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE };
  }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); if (t) gl.viewport(0, 0, t.w, t.h); }
}
