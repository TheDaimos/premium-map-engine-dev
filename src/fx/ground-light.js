// Dezenter Lichtschein eines Einschlags auf Gelände und Boden. Liegt unter den Wolken, damit er nie über ihnen schwebt.
import { localMatrix } from './gl.js';

export const GROUND_VS = `#version 300 es
uniform mat4 u_matrix; uniform float u_radius; out vec2 v_q;
void main(){ vec2 q=vec2(float(gl_VertexID&1), float(gl_VertexID>>1))*2.0-1.0; v_q=q; gl_Position=u_matrix*vec4(q*u_radius,0.0,1.0); }`;
const WIDE_FS = `#version 300 es
precision mediump float; uniform float u_i; uniform vec3 u_tint; in vec2 v_q; out vec4 o;
void main(){ float r=length(v_q); if(r>1.0) discard; float f=1.0-r; float a=(exp(-r*r*7.0)*0.55+f*f*0.45)*u_i; o=vec4(u_tint*a,0.0); }`;

export const groundProgram = (pool) => pool.program(GROUND_VS, WIDE_FS);
/** ground: { x, y, z, radius (Weltkoordinaten), power, color } */
export function drawGroundLight(gl, program, main, ground, intensity) {
  if (!ground || intensity <= 0) return;
  gl.useProgram(program.p); gl.bindVertexArray(null);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  gl.uniformMatrix4fv(program.u.u_matrix, false, Float32Array.from(localMatrix(main, ground.x, ground.y, ground.radius, ground.z)));
  gl.uniform1f(program.u.u_radius, 1); gl.uniform1f(program.u.u_i, Math.min(1, intensity * ground.power)); gl.uniform3fv(program.u.u_tint, ground.color);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
