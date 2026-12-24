// 在電腦上模擬韌體的動畫：用和 ESP32 相同的動作引擎與聲音合成器，
// 輸出每 1/30 秒的舵機位置（CSV）和混好的聲音（WAV），用來做預覽影片。
// 編譯：g++ -O2 -I../../firmware/walle_body timeline.cpp -o timeline && ./timeline out/
#include <cstdio>
#include <string>
#include <vector>
#include "walle_voice.h"
#include "walle_motion.h"

int main(int argc, char **argv) {
  std::string dir = argc > 1 ? argv[1] : ".";
  const char *order[] = {"boot", "greet", "curious", "happy", "sad", "startled", "no"};
  Axis ax[NS]; for (int i = 0; i < NS; i++) ax[i] = {REST[i], 0, REST[i]};
  std::vector<float> mix; std::vector<walle::Voice> voices;
  FILE *csv = fopen((dir + "/timeline.csv").c_str(), "w");
  fprintf(csv, "t,anim"); for (int i = 0; i < NS; i++) fprintf(csv, ",%s", SERVO_NAME[i]); fprintf(csv, "\n");
  const float dt = 0.02f; double t = 0; int tick = 0;
  for (const char *name : order) {
    const Anim *an = nullptr; for (auto &a : ANIMS) if (!strcmp(a.name, name)) an = &a;
    for (int f = 0; f < an->n; f++) {
      const Frame &fr = an->f[f];
      for (int i = 0; i < NS; i++) if (fr.p[i] >= 0) ax[i].target = fr.p[i];
      if (fr.sound) {                                  // 在這個時間點混入聲音
        walle::Voice v; v.start(walle::findSound(fr.sound), tick);
        size_t at = (size_t)(t * walle::SR); int16_t buf[256]; int n;
        while ((n = v.render(buf, 256)) > 0) for (int k = 0; k < n; k++) {
          if (mix.size() <= at) mix.resize(at + 1, 0);
          mix[at++] += buf[k];
        }
      }
      int steps = fr.ms / 20;
      for (int s = 0; s < steps; s++, tick++, t += dt) {
        for (int i = 0; i < NS; i++) stepAxis(ax[i], i, dt);
        fprintf(csv, "%.3f,%s", t, name); for (int i = 0; i < NS; i++) fprintf(csv, ",%.2f", ax[i].pos); fprintf(csv, "\n");
      }
    }
    for (int s = 0; s < 25; s++, tick++, t += dt) {     // 動畫之間停 0.5 秒
      for (int i = 0; i < NS; i++) stepAxis(ax[i], i, dt);
      fprintf(csv, "%.3f,%s", t, name); for (int i = 0; i < NS; i++) fprintf(csv, ",%.2f", ax[i].pos); fprintf(csv, "\n");
    }
  }
  fclose(csv);
  mix.resize((size_t)(t * walle::SR), 0);
  FILE *f = fopen((dir + "/timeline.wav").c_str(), "wb");
  uint32_t data = mix.size() * 2, sr = walle::SR, br = sr * 2, chunk = 36 + data, fl = 16; uint16_t pcm = 1, ch = 1, al = 2, bits = 16;
  fwrite("RIFF", 1, 4, f); fwrite(&chunk, 4, 1, f); fwrite("WAVEfmt ", 1, 8, f); fwrite(&fl, 4, 1, f); fwrite(&pcm, 2, 1, f);
  fwrite(&ch, 2, 1, f); fwrite(&sr, 4, 1, f); fwrite(&br, 4, 1, f); fwrite(&al, 2, 1, f); fwrite(&bits, 2, 1, f);
  fwrite("data", 1, 4, f); fwrite(&data, 4, 1, f);
  for (float v : mix) { int16_t s = (int16_t)(v > 32000 ? 32000 : (v < -32000 ? -32000 : v)); fwrite(&s, 2, 1, f); }
  fclose(f);
  printf("%.1f s\n", t);
}
