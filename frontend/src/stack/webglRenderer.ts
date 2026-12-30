import type { Theme } from "../theme/themes";
import { FLOATS_PER_BOX, MAX_BOXES } from "./boxes";
import { PITCH, type Renderer, parseColour, resize } from "./renderer";

const VERTEX_SHADER = `#version 300 es
in vec3 corner;
in vec3 normal;
in vec4 place;   // x, y, z, height
in vec4 look;    // width, glow, shadow, fade
in vec2 extra;   // depth, topic
uniform vec4 view;     // centre x, centre y, scale x, scale y
uniform vec4 rotation; // cos yaw, sin yaw, cos pitch, sin pitch
out vec3 side;
out vec4 shading;
out float upTheSide;
out float boxHeight;

void main() {
  vec3 q = place.xyz + corner * vec3(look.x, place.w, extra.x);
  float x = q.x * rotation.x - q.z * rotation.y;
  float forward = q.x * rotation.y + q.z * rotation.x;
  float y = q.y * rotation.z - forward * rotation.w;
  float nearness = forward * rotation.z + q.y * rotation.w;
  gl_Position = vec4((x - view.x) * view.z, (y - view.y) * view.w, -nearness * .002, 1.);
  side = vec3(normal.x * rotation.x - normal.z * rotation.y, normal.y, 0.);
  shading = vec4(look.yzw, extra.y);
  upTheSide = corner.y;
  boxHeight = place.w;
}`;

// canvasRenderer.ts repeats this colouring for browsers without WebGL.
const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 side;
in vec4 shading; // glow, shadow, fade, topic
in float upTheSide;
in float boxHeight;
uniform vec3 background;
uniform vec3 plateTop;
uniform vec3 plateShade;
uniform vec3 hot[3];
uniform vec3 warm[3];
out vec4 colour;

void main() {
  int topic = int(shading.w + .5);
  bool isTop = side.y > .5;
  bool isLeft = side.x < 0.;
  float glow = clamp(shading.x, 0., 1.);

  vec3 c = mix(plateShade, plateTop, isTop ? 1. : isLeft ? .62 : .3);
  c = mix(c, plateShade, shading.y * (isTop ? .55 : .3));
  if (!isTop) c = mix(c, plateShade * .86, (1. - upTheSide) * .4 * min(1., boxHeight * .4 + .3));

  float strength = glow * (isTop ? 1. : mix(.6, 1., upTheSide));
  vec3 hotSide = mix(hot[topic] * .62, hot[topic], isTop ? 1. : isLeft ? .72 : .3);
  vec3 warmSide = warm[topic] * (isTop ? 1. : isLeft ? .84 : .66);
  c = mix(c, mix(warmSide, hotSide, smoothstep(.35, .95, strength)), smoothstep(0., .5, strength));
  if (isTop) c += .09 * smoothstep(.75, 1., glow);
  colour = vec4(mix(c, background, shading.z), 1.);
}`;

// Five faces of a unit box, without the bottom: [normal, four corners].
const FACES: [number[], number[][]][] = [
  [
    [0, 1, 0],
    [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
  ],
  [
    [1, 0, 0],
    [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
  ],
  [
    [0, 0, 1],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  ],
  [
    [-1, 0, 0],
    [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  ],
  [
    [0, 0, -1],
    [
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  ],
];
const VERTICES = FACES.flatMap(([normal, corners]) =>
  [0, 1, 2, 0, 2, 3].flatMap((index) => [...(corners[index] ?? []), ...normal]),
);
const FLOATS_PER_VERTEX = 6;
const FLOAT = Float32Array.BYTES_PER_ELEMENT;

function buildProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL could not create a shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "WebGL link failed");
  return program;
}

/**
 * Draws every plate on one hidden WebGL surface and copies the result into ordinary canvases.
 * Browsers only allow a few WebGL surfaces per page, and the blog can show many plates.
 * Returns null when WebGL is not available. `onLost` runs if the browser takes it away later.
 * The experiments pass in a `surface` that is on the page, to draw on it without a copy.
 */
export function createWebglRenderer(
  onLost: () => void,
  surface = document.createElement("canvas"),
): Renderer | null {
  const gl = surface.getContext("webgl2", {
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  surface.addEventListener("webglcontextlost", onLost, { once: true });

  const program = buildProgram(gl);
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const view = uniform("view");
  const rotation = uniform("rotation");
  const attribute = (
    name: string,
    size: number,
    stride: number,
    offset: number,
    divisor: number,
  ) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(
      location,
      size,
      gl.FLOAT,
      false,
      stride * FLOAT,
      offset * FLOAT,
    );
    gl.vertexAttribDivisor(location, divisor);
  };

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(VERTICES), gl.STATIC_DRAW);
  attribute("corner", 3, FLOATS_PER_VERTEX, 0, 0);
  attribute("normal", 3, FLOATS_PER_VERTEX, 3, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    MAX_BOXES * FLOATS_PER_BOX * FLOAT,
    gl.DYNAMIC_DRAW,
  );
  attribute("place", 4, FLOATS_PER_BOX, 0, 1);
  attribute("look", 4, FLOATS_PER_BOX, 4, 1);
  attribute("extra", 2, FLOATS_PER_BOX, 8, 1);

  return {
    isFast: true,

    setTheme(theme: Theme) {
      gl.uniform3fv(uniform("background"), parseColour(theme.background));
      gl.uniform3fv(uniform("plateTop"), parseColour(theme.plateTop));
      gl.uniform3fv(uniform("plateShade"), parseColour(theme.plateShade));
      gl.uniform3fv(uniform("hot"), theme.hot.flatMap(parseColour));
      gl.uniform3fv(uniform("warm"), theme.warm.flatMap(parseColour));
    },

    draw(canvas, boxes, camera, size) {
      const { width, height } = resize(canvas, size);
      if (surface.width < width) surface.width = width;
      if (surface.height < height) surface.height = height;

      gl.viewport(0, surface.height - height, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(
        rotation,
        Math.cos(camera.yaw),
        Math.sin(camera.yaw),
        Math.cos(PITCH),
        Math.sin(PITCH),
      );
      gl.uniform4f(
        view,
        0,
        camera.centreY,
        (2 * camera.scale) / size.width,
        (2 * camera.scale) / size.height,
      );
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        boxes.data,
        0,
        boxes.count * FLOATS_PER_BOX,
      );
      gl.drawArraysInstanced(
        gl.TRIANGLES,
        0,
        VERTICES.length / FLOATS_PER_VERTEX,
        boxes.count,
      );
      if (canvas === surface) return;

      const target = canvas.getContext("2d");
      target?.clearRect(0, 0, width, height);
      target?.drawImage(surface, 0, 0, width, height, 0, 0, width, height);
    },

    dispose() {
      surface.removeEventListener("webglcontextlost", onLost);
      // Frees the surface now. Browsers would otherwise wait for the garbage collector.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
