// Explosiones simuladas: fuego y humo como fluido en una grilla, y de ahí una hoja de 6×6 cuadros para el juego.
//   gcc -O3 -march=native -ffast-math -fopenmp fluido.c -o fluido -lm
//   ./fluido granada|combustible|proyectil salida_a.raw salida_b.raw [celdas] [lado de la hoja]
// salida_a: luz desde la derecha, la izquierda y arriba, y opacidad. salida_b: fuego, luz de frente y vectores de
// movimiento (hacia dónde va cada punto hasta el cuadro siguiente).
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  const char *name;
  float size;    // metros que abarca el cuadro, de ancho y de alto (en una explosión de tamaño 1)
  float end;     // segundos de película
  float power;   // expansión al quemarse
  float rate;    // qué tan rápido se quema
  float r;       // radio del núcleo
  float lift;    // empuje hacia arriba del gas caliente
  float cool;    // enfriamiento
  float soot;    // humo que deja lo que se quema
  float dirt;    // tierra que levanta desde el piso
  float up;      // cuánto más sale para arriba que para los costados
  float thick;   // opacidad del humo por metro
  float fade;    // cuánto se deshace el humo por segundo
  int seed;
} Kind;
static const Kind kinds[] = {
  // Alto explosivo: destello corto, tierra y humo gris que salen en abanico y quedan colgados.
  {"granada", 10.5f, 2.4f, 190.f, 20.f, 0.48f, 6.f, 3.0f, 6.5f, 1.9f, 1.9f, 3.6f, 1.15f, 88},
  // Combustible: bola de fuego que rueda sobre sí misma y sube como un hongo de humo negro.
  {"combustible", 12.5f, 3.8f, 170.f, 4.6f, 0.86f, 17.f, 0.6f, 20.0f, 0.0f, 1.2f, 5.6f, 0.05f, 29},
  // Proyectil o cohete: entre las dos, más ancha que alta.
  {"proyectil", 10.0f, 2.9f, 210.f, 11.f, 0.56f, 13.f, 1.4f, 11.0f, 1.4f, 2.0f, 4.2f, 0.4f, 41},
};
static int NX, NY, NZ, N;
static float H;
#define AT(i, j, k) ((i) + NX * ((j) + NY * (k)))
static float *mk(void) { return (float *)calloc(N, sizeof(float)); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float ease(float x) { x = clampf(x, 0, 1); return x * x * (3 - 2 * x); }

// Ruido suave en tres dimensiones.
static int seed0;
static inline float h3(int x, int y, int z) {
  unsigned n = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2147483647u + (unsigned)seed0 * 1274126177u;
  n = (n ^ (n >> 13)) * 1274126177u;
  return ((n ^ (n >> 16)) & 0xffffff) / 16777215.f;
}
static float noise(float x, float y, float z) {
  int i = (int)floorf(x), j = (int)floorf(y), k = (int)floorf(z);
  float a = ease(x - i), b = ease(y - j), c = ease(z - k);
  return mixf(mixf(mixf(h3(i, j, k), h3(i + 1, j, k), a), mixf(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b), mixf(mixf(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), mixf(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c);
}
static float fbm(float x, float y, float z) {
  float s = 0, a = 0.5f;
  for (int o = 0; o < 4; o++) s += a * noise(x, y, z), a *= 0.5f, x = x * 2.03f + 7, y = y * 2.03f - 3, z = z * 2.03f + 5;
  return s / 0.9375f;
}
// Lectura entre celdas; (x, y, z) en celdas.
static inline float tri(const float *f, float x, float y, float z) {
  x = clampf(x, 0, NX - 1.001f), y = clampf(y, 0, NY - 1.001f), z = clampf(z, 0, NZ - 1.001f);
  int i = (int)x, j = (int)y, k = (int)z;
  float a = x - i, b = y - j, c = z - k;
  const float *p = f + AT(i, j, k), *q = p + NX * NY;
  return mixf(mixf(mixf(p[0], p[1], a), mixf(p[NX], p[NX + 1], a), b), mixf(mixf(q[0], q[1], a), mixf(q[NX], q[NX + 1], a), b), c);
}
// Velocidades en las caras (u en i − ½, etc.); los demás campos en el centro.
static float *U, *V, *W, *U2, *V2, *W2, *P, *D, *TE, *SM, *FU, *A1, *A2, *CX, *CY, *CZ, *CM;
static inline void vel(float x, float y, float z, float *o) {
  o[0] = tri(U, x + 0.5f, y, z), o[1] = tri(V, x, y + 0.5f, z), o[2] = tri(W, x, y, z + 0.5f);
}
static inline void back(float x, float y, float z, float dt, float *o) {
  float a[3], b[3];
  vel(x, y, z, a);
  vel(x - 0.5f * dt * a[0], y - 0.5f * dt * a[1], z - 0.5f * dt * a[2], b);
  o[0] = x - dt * b[0], o[1] = y - dt * b[1], o[2] = z - dt * b[2];
}
static unsigned char *busy, *near8;
static int BX;
#define BL(i, j, k) (((i) >> 3) + BX * (((j) >> 3) + BX * ((k) >> 3)))
// Arrastre de segundo orden (MacCormack) con tope, para que no se lave el detalle. Los tres campos comparten camino.
static float *BK, *FW;
static void advect3(float **f, int fields, float dt) {
#pragma omp parallel for schedule(dynamic, 2)
  for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++)
    if (near8[BL(i, j, k)]) {
      size_t n = (size_t)AT(i, j, k) * 3;
      back(i, j, k, dt, BK + n), back(i, j, k, -dt, FW + n);
    }
  for (int m = 0; m < fields; m++) {
    float *g = f[m];
#pragma omp parallel for schedule(dynamic, 2)
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int n = AT(i, j, k);
      const float *q = BK + (size_t)n * 3;
      A1[n] = near8[BL(i, j, k)] ? tri(g, q[0], q[1], q[2]) : 0;
    }
#pragma omp parallel for schedule(dynamic, 2)
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int n = AT(i, j, k);
      if (!near8[BL(i, j, k)]) { A2[n] = 0; continue; }
      const float *q = FW + (size_t)n * 3, *r = BK + (size_t)n * 3;
      float e = g[n] - tri(A1, q[0], q[1], q[2]);
      int a = (int)clampf(r[0], 0, NX - 1.001f), b = (int)clampf(r[1], 0, NY - 1.001f), c = (int)clampf(r[2], 0, NZ - 1.001f);
      float lo = 1e30f, hi = -1e30f;
      for (int w = 0; w < 8; w++) {
        float v = g[AT(a + (w & 1), b + ((w >> 1) & 1), c + (w >> 2))];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      A2[n] = clampf(A1[n] + 0.5f * e, lo, hi);
    }
    memcpy(g, A2, N * sizeof(float));
  }
}
// Bloques de 8×8×8 donde hay humo, fuego o combustible, y sus vecinos: fuera de ahí no hay nada que arrastrar.
static void survey(void) {
  memset(busy, 0, BX * BX * BX);
#pragma omp parallel for
  for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
    int n = AT(i, j, k);
    if (SM[n] > 0.0015f || TE[n] > 0.004f || FU[n] > 0.0015f) busy[BL(i, j, k)] = 1;
  }
  for (int k = 0; k < BX; k++) for (int j = 0; j < BX; j++) for (int i = 0; i < BX; i++) {
    unsigned char any = 0;
    for (int c = -1; c < 2; c++) for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) {
      int x = i + a, y = j + b, z = k + c;
      if (x >= 0 && y >= 0 && z >= 0 && x < BX && y < BX && z < BX) any |= busy[x + BX * (y + BX * z)];
    }
    near8[i + BX * (j + BX * k)] = any;
  }
}
// Promedio de cuatro lecturas a media celda: borra el rayado de una celda por medio que deja la presión.
static inline float soft(const float *f, float x, float y, float z) {
  return 0.25f * (tri(f, x - 0.5f, y - 0.5f, z) + tri(f, x + 0.5f, y - 0.5f, z) + tri(f, x - 0.5f, y + 0.5f, z) + tri(f, x + 0.5f, y + 0.5f, z));
}
static void walls(void) {
  // Piso firme; por arriba y los costados el aire entra y sale.
#pragma omp parallel for
  for (int k = 0; k < NZ; k++) for (int i = 0; i < NX; i++) V[AT(i, 0, k)] = 0;
}
static void project(int iters) {
#pragma omp parallel for
  for (int k = 0; k < NZ - 1; k++) for (int j = 0; j < NY - 1; j++) for (int i = 0; i < NX - 1; i++) {
    int n = AT(i, j, k);
    A1[n] = U[n + 1] - U[n] + V[n + NX] - V[n] + W[n + NX * NY] - W[n] - D[n];
  }
  const float w = 1.88f;
  for (int it = 0; it < iters; it++)
    for (int c = 0; c < 2; c++)
#pragma omp parallel for schedule(static)
      for (int k = 1; k < NZ - 1; k++) for (int j = 0; j < NY - 1; j++) for (int i = 1 + ((1 + j + k + c) & 1); i < NX - 1; i += 2) {
        int n = AT(i, j, k);
        float down = j ? P[n - NX] : P[n];
        float g = (P[n - 1] + P[n + 1] + down + P[n + NX] + P[n - NX * NY] + P[n + NX * NY] - A1[n]) / 6.f;
        P[n] += w * (g - P[n]);
      }
#pragma omp parallel for
  for (int k = 1; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 1; i < NX; i++) {
    int n = AT(i, j, k);
    U[n] -= P[n] - P[n - 1];
    if (j) V[n] -= P[n] - P[n - NX];
    W[n] -= P[n] - P[n - NX * NY];
  }
  walls();
}
// Devuelve a los remolinos chicos la fuerza que la grilla les saca.
static void swirl(float amount, float dt) {
#pragma omp parallel for
  for (int k = 1; k < NZ - 1; k++) for (int j = 1; j < NY - 1; j++) for (int i = 1; i < NX - 1; i++) {
    int n = AT(i, j, k);
    const int y = NX, z = NX * NY;
    CX[n] = 0.5f * (W[n + y] - W[n - y] - V[n + z] + V[n - z]);
    CY[n] = 0.5f * (U[n + z] - U[n - z] - W[n + 1] + W[n - 1]);
    CZ[n] = 0.5f * (V[n + 1] - V[n - 1] - U[n + y] + U[n - y]);
    CM[n] = sqrtf(CX[n] * CX[n] + CY[n] * CY[n] + CZ[n] * CZ[n]);
  }
#pragma omp parallel for
  for (int k = 2; k < NZ - 2; k++) for (int j = 2; j < NY - 2; j++) for (int i = 2; i < NX - 2; i++) {
    int n = AT(i, j, k);
    if (SM[n] + TE[n] < 0.004f) continue;
    float a = CM[n + 1] - CM[n - 1], b = CM[n + NX] - CM[n - NX], c = CM[n + NX * NY] - CM[n - NX * NY], l = 1.f / (sqrtf(a * a + b * b + c * c) + 1e-5f);
    a *= l, b *= l, c *= l;
    float g = amount * dt;
    U[n] += g * (b * CZ[n] - c * CY[n]);
    V[n] += g * (c * CX[n] - a * CZ[n]);
    W[n] += g * (a * CY[n] - b * CX[n]);
  }
}
static unsigned char q8(float x) { return (unsigned char)(clampf(x, 0, 1) * 255.f + 0.5f); }

int main(int argc, char **argv) {
  if (argc < 4) return 1;
  const Kind *K = NULL;
  for (unsigned i = 0; i < sizeof kinds / sizeof *kinds; i++) if (!strcmp(kinds[i].name, argv[1])) K = &kinds[i];
  if (!K) return 2;
  if (argc > 6) { static Kind own; own = *K, own.seed = atoi(argv[6]), K = &own; }
  int cells = argc > 4 ? atoi(argv[4]) : 128, sheet = argc > 5 ? atoi(argv[5]) : 2048;
  NX = NY = NZ = cells, N = NX * NY * NZ, H = K->size / cells, seed0 = K->seed;
  float **all[] = {&U, &V, &W, &U2, &V2, &W2, &P, &D, &TE, &SM, &FU, &A1, &A2, &CX, &CY, &CZ, &CM};
  for (unsigned i = 0; i < sizeof all / sizeof *all; i++) *all[i] = mk();
  BX = (cells + 7) / 8, busy = calloc(BX * BX * BX, 1), near8 = calloc(BX * BX * BX, 1);
  BK = malloc((size_t)N * 12), FW = malloc((size_t)N * 12);
  const float cx = NX * 0.5f, cz = NZ * 0.5f, R = K->r / H;
  // Núcleo: una bola despareja apoyada en el piso, con aire que ya sale en chorros.
#pragma omp parallel for
  for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
    float x = (i + 0.5f - cx) / R, y = (j + 0.5f) / R - 0.45f, z = (k + 0.5f - cz) / R, d = sqrtf(x * x + y * y + z * z) + 1e-5f;
    float lump = fbm(x / d * 2.3f + 9, y / d * 2.3f + 9, z / d * 2.3f + 9);
    float edge = ease((0.62f + 1.7f * (lump - 0.42f) - d) / 0.24f);
    int n = AT(i, j, k);
    if (edge <= 0) continue;
    FU[n] = edge * (0.45f + 0.9f * fbm(x * 3, y * 3, z * 3));
    TE[n] = edge;
    SM[n] = edge * 0.25f * K->dirt;
  }
  const int frames = 36, side = 6, cell = sheet / side;
  unsigned char *oa = calloc(sheet * sheet, 4), *ob = calloc(sheet * sheet, 4);
  float *mv = calloc((size_t)frames * cell * cell * 2, sizeof(float)), *cov = calloc((size_t)frames * cell * cell, sizeof(float));
  float *mark = calloc(frames + 1, sizeof(float));
  for (int f = 0; f <= frames; f++) mark[f] = 0.018f + (K->end - 0.018f) * powf((float)f / frames, 1.55f);
  float t = 0;
  int f = 0;
  double heat0 = 0;
  int steps = 0;
  const float wide = K->dirt > 1.7f ? 5.6f : 3.6f; // cuántos chorros distintos
  while (f < frames) {
    steps++;
    // Paso según la velocidad: nada cruza más de tres celdas.
    float top = 1;
#pragma omp parallel for reduction(max : top)
    for (int n = 0; n < N; n++) {
      float s = fabsf(U[n]) + fabsf(V[n]) + fabsf(W[n]);
      if (s > top) top = s;
    }
    float dt = fminf(1 / 90.f, 3.2f / top);
    dt = fminf(dt, 0.5f / (K->power * K->rate) * (1 + 90 * t) * (1 + 90 * t));
    if (t + dt > mark[f]) dt = mark[f] - t + 1e-6f;
    t += dt;
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int n = AT(i, j, k);
      float x = i + 0.5f - cx, y = j + 0.5f, z = k + 0.5f - cz, d = sqrtf(x * x + y * y + z * z) + 1e-4f;
      float burn = FU[n] * (1 - expf(-K->rate * dt));
      FU[n] -= burn;
      TE[n] = fminf(1.25f, TE[n] + burn * 1.3f);
      SM[n] += burn * K->soot;
      // Los chorros salen más fuerte por unas direcciones que por otras.
      float jet = burn < 1e-6f ? 0 : 0.12f + 3.4f * powf(fbm(x / d * wide + 40, y / d * wide + 40, z / d * wide + 40 + 0.3f * t), 2.4f);
      D[n] = burn / dt * K->power * jet * (1 + (K->up - 1) * y / d);
      // Al expandirse, lo que queda por quemar se reparte en más lugar.
      float thin = expf(-D[n] * dt);
      FU[n] *= thin, SM[n] *= powf(thin, 0.35f);
      // Se enfría más rápido cuanto más caliente, y más donde es fino.
      TE[n] -= dt * K->cool * TE[n] * (0.25f + 1.5f * TE[n] * TE[n]);
      if (TE[n] < 0) TE[n] = 0;
      SM[n] *= expf(-dt * K->fade * (1.2f - fminf(1, SM[n])));
      // Tierra que la explosión arranca del piso: surtidores desparejos que salen hacia arriba y afuera.
      if (K->dirt > 0 && t < 0.13f && y * H < 0.7f) {
        float ring = sqrtf(x * x + z * z) * H, a = atan2f(z, x), spout = powf(fbm(cosf(a) * 2.6f + 20, ring * 1.3f, sinf(a) * 2.6f + 20), 2.2f) * 3.4f, g = ease((K->r * 2.9f - ring) / 0.4f) * spout;
        SM[n] = fminf(2.2f, SM[n] + g * K->dirt * 30 * dt);
        float want = g * 24.f * K->dirt / H, pull = clampf(dt * 60 * g, 0, 1) * ease((0.7f - y * H) / 0.4f);
        if (want > V[n]) V[n] += (want - V[n]) * pull;
        U[n] += (x / d * want * 0.42f) * pull, W[n] += (z / d * want * 0.42f) * pull;
      }
      if (j) V[n] += dt * (K->lift * TE[n] - 0.35f * SM[n]) / H;
      // Turbulencia fina al principio: rompe la simetría.
      if (t < 0.35f && TE[n] + (K->dirt > 1.7f ? SM[n] : 0) > 0.03f) {
        float a = 6.2832f * 2 * noise(i * H * 1.7f, j * H * 1.7f, k * H * 1.7f + t * 9), b = 6.2832f * noise(i * H * 1.7f + 50, j * H * 1.7f, k * H * 1.7f + t * 9), q = (K->dirt > 1.7f ? 160 : 70) * dt / H * 0.35f;
        U[n] += q * cosf(a) * sinf(b), V[n] += q * cosf(b), W[n] += q * sinf(a) * sinf(b);
      }
    }
    // La grilla trabaja en celdas por segundo: la expansión también.
    swirl(0.42f * 10, dt);
    walls();
    project(t < 0.2f ? 46 : 30);
#pragma omp parallel for
    for (int n = 0; n < N; n++) {
      float s = expf(-0.35f * dt);
      U[n] *= s, V[n] *= s, W[n] *= s;
    }
    survey();
    float *trio[3] = {TE, SM, FU};
    advect3(trio, 3, dt);
    memcpy(U2, U, N * sizeof(float)), memcpy(V2, V, N * sizeof(float)), memcpy(W2, W, N * sizeof(float));
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int n = AT(i, j, k);
      float q[3];
      if (!near8[BL(i, j, k)]) {
        // Aire vacío: alcanza con un paso simple.
        vel(i, j, k, q);
        float x = i - dt * q[0], y = j - dt * q[1], z = k - dt * q[2];
        U2[n] = tri(U, x, y, z), V2[n] = tri(V, x, y, z), W2[n] = tri(W, x, y, z);
        continue;
      }
      back(i - 0.5f, j, k, dt, q), U2[n] = tri(U, q[0] + 0.5f, q[1], q[2]);
      back(i, j - 0.5f, k, dt, q), V2[n] = tri(V, q[0], q[1] + 0.5f, q[2]);
      back(i, j, k - 0.5f, dt, q), W2[n] = tri(W, q[0], q[1], q[2] + 0.5f);
    }
    float *s;
    s = U, U = U2, U2 = s, s = V, V = V2, V2 = s, s = W, W = W2, W2 = s;
    walls();
    // Contra el piso la grilla puede dejar un zigzag de celda por medio: se alisa.
    for (int m = 0; m < 3; m++) {
      float *g = m == 0 ? U : m == 1 ? W : SM;
#pragma omp parallel for
      for (int k = 1; k < NZ - 1; k++) for (int j = 0; j < 9; j++) for (int i = 1; i < NX - 1; i++) {
        int n = AT(i, j, k);
        A1[n] = 0.6f * g[n] + 0.1f * (g[n - 1] + g[n + 1] + g[n - NX * NY] + g[n + NX * NY]);
      }
#pragma omp parallel for
      for (int k = 1; k < NZ - 1; k++) for (int j = 0; j < 9; j++) for (int i = 1; i < NX - 1; i++) {
        int n = AT(i, j, k);
        g[n] = mixf(A1[n], g[n], j / 9.f);
      }
    }
    // Esponja en los bordes: lo que llega ahí se deshace en vez de amontonarse contra la pared.
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      int m = i < NX - 1 - i ? i : NX - 1 - i, q = k < NZ - 1 - k ? k : NZ - 1 - k, u = NY - 1 - j;
      if (q < m) m = q;
      if (u < m) m = u;
      float e = m / (0.09f * NX);
      if (e >= 1) continue;
      int n = AT(i, j, k);
      float w = expf(-dt * 14 * (1 - e) * (1 - e));
      SM[n] *= w, TE[n] *= w, U[n] *= w, V[n] *= w, W[n] *= w;
    }
    if (t + 1e-5f < mark[f]) continue;

    // ---------- Foto ----------
    // Cuánta luz llega a cada celda desde cada lado: se acumula el humo que hay en el camino.
    const float sig = K->thick * H;
    float *LR = CX, *LL = CY, *LT = CZ, *LF = CM;
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int j = 0; j < NY; j++) {
      float a = 0;
      for (int i = NX - 1; i >= 0; i--) a += SM[AT(i, j, k)] * sig, LR[AT(i, j, k)] = 0.75f * expf(-a * 0.62f) + 0.25f * expf(-a * 0.16f);
      a = 0;
      for (int i = 0; i < NX; i++) a += SM[AT(i, j, k)] * sig, LL[AT(i, j, k)] = 0.75f * expf(-a * 0.62f) + 0.25f * expf(-a * 0.16f);
    }
#pragma omp parallel for
    for (int k = 0; k < NZ; k++) for (int i = 0; i < NX; i++) {
      float a = 0;
      for (int j = NY - 1; j >= 0; j--) a += SM[AT(i, j, k)] * sig, LT[AT(i, j, k)] = 0.75f * expf(-a * 0.62f) + 0.25f * expf(-a * 0.16f);
    }
#pragma omp parallel for
    for (int j = 0; j < NY; j++) for (int i = 0; i < NX; i++) {
      float a = 0;
      for (int k = NZ - 1; k >= 0; k--) a += SM[AT(i, j, k)] * sig, LF[AT(i, j, k)] = 0.75f * expf(-a * 0.62f) + 0.25f * expf(-a * 0.16f);
    }
    float hot = 0;
#pragma omp parallel for reduction(max : hot)
    for (int y = 0; y < cell; y++) for (int x = 0; x < cell; x++) {
      float gx = (x + 0.5f) / cell * NX - 0.5f, gy = (1 - (y + 0.5f) / cell) * NY - 0.5f, see = 1, c[4] = {0, 0, 0, 0}, e = 0, mx = 0, my = 0, w = 0;
      for (int k = NZ - 1; k >= 0 && see > 0.004f; k--) {
        float s = soft(SM, gx, gy, k), T = soft(TE, gx, gy, k);
        if (s < 0.002f && T < 0.02f) continue;
        float op = 1 - expf(-(s + 0.35f * T) * sig);
        float g = see * op;
        c[0] += g * tri(LR, gx, gy, k), c[1] += g * tri(LL, gx, gy, k), c[2] += g * tri(LT, gx, gy, k), c[3] += g * tri(LF, gx, gy, k);
        // Brillo del gas caliente: sube muy rápido con la temperatura.
        float b = T > 0.12f ? powf(T, 3.4f) : 0;
        e += see * b * H * 5.2f;
        float q = g + see * b * H * 2;
        mx += q * tri(U, gx + 0.5f, gy, k), my += q * tri(V, gx, gy + 0.5f, k), w += q;
        see *= 1 - op;
      }
      float a = 1 - see;
      // Borde de la hoja limpio: nada llega cortado al límite del cuadro.
      float bx = fminf(x, cell - 1 - x) / (0.05f * cell), by = y / (0.06f * cell), rim = ease(bx) * ease(by);
      int px = (f % side) * cell + x, py = (f / side) * cell + y, n = (py * sheet + px) * 4;
      float inv = a > 1e-3f ? 1 / a : 0;
      a *= rim, e *= rim;
      oa[n] = q8(c[0] * inv), oa[n + 1] = q8(c[1] * inv), oa[n + 2] = q8(c[2] * inv), oa[n + 3] = q8(a);
      ob[n] = q8(powf(e, 0.45f) * 0.62f), ob[n + 1] = q8(c[3] * inv);
      if (e > hot) hot = e;
      size_t m = ((size_t)f * cell + y) * cell + x;
      cov[m] = w;
      if (w > 1e-4f) mv[m * 2] = mx / w / NX * (mark[f + 1] - mark[f]), mv[m * 2 + 1] = -my / w / NY * (mark[f + 1] - mark[f]);
    }
    if (!f) heat0 = hot;
    fprintf(stderr, "%s cuadro %d  t %.2f  brillo %.2f  pasos %d\n", K->name, f, t, hot, steps);
    f++;
  }
  // El movimiento también en los bordes vacíos (se extiende el vecino) y en ocho bits: ±0,06 del cuadro.
  for (int f = 0; f < frames; f++) for (int pass = 0; pass < 10; pass++) {
    float *m = mv + (size_t)f * cell * cell * 2, *w = cov + (size_t)f * cell * cell;
    for (int y = 1; y < cell - 1; y++) for (int x = 1; x < cell - 1; x++) {
      int n = y * cell + x;
      if (w[n] > 1e-4f) continue;
      float sx = 0, sy = 0, s = 0;
      int q[4] = {n - 1, n + 1, n - cell, n + cell};
      for (int i = 0; i < 4; i++) if (w[q[i]] > 1e-4f) sx += m[q[i] * 2], sy += m[q[i] * 2 + 1], s++;
      if (s) m[n * 2] = sx / s, m[n * 2 + 1] = sy / s, w[n] = 2e-4f;
    }
  }
  for (int f = 0; f < frames; f++) for (int y = 0; y < cell; y++) for (int x = 0; x < cell; x++) {
    size_t m = ((size_t)f * cell + y) * cell + x;
    int n = (((f / side) * cell + y) * sheet + (f % side) * cell + x) * 4;
    ob[n + 2] = q8(0.5f + mv[m * 2] / 0.12f), ob[n + 3] = q8(0.5f + mv[m * 2 + 1] / 0.12f);
  }
  FILE *o = fopen(argv[2], "wb");
  fwrite(oa, 4, sheet * sheet, o), fclose(o);
  o = fopen(argv[3], "wb"), fwrite(ob, 4, sheet * sheet, o), fclose(o);
  return heat0 < 0;
}
