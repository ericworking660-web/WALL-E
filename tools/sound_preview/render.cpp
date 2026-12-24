// 在電腦上把 walle_voice.h 的每個聲音輸出成 WAV，試聽用
// 編譯：g++ -O2 -I../../firmware/walle_body render.cpp -o render && ./render out/
#include <cstdio>
#include <string>
#include <vector>
#include "walle_voice.h"

static void writeWav(const std::string &path, const std::vector<int16_t> &d) {
  FILE *f = fopen(path.c_str(), "wb"); if (!f) { perror(path.c_str()); return; }
  uint32_t data = d.size() * 2, sr = walle::SR, br = sr * 2, chunk = 36 + data, fmtLen = 16;
  uint16_t pcm = 1, ch = 1, align = 2, bits = 16;
  fwrite("RIFF", 1, 4, f); fwrite(&chunk, 4, 1, f); fwrite("WAVEfmt ", 1, 8, f);
  fwrite(&fmtLen, 4, 1, f); fwrite(&pcm, 2, 1, f); fwrite(&ch, 2, 1, f); fwrite(&sr, 4, 1, f);
  fwrite(&br, 4, 1, f); fwrite(&align, 2, 1, f); fwrite(&bits, 2, 1, f);
  fwrite("data", 1, 4, f); fwrite(&data, 4, 1, f); fwrite(d.data(), 2, d.size(), f); fclose(f);
}

int main(int argc, char **argv) {
  std::string dir = argc > 1 ? argv[1] : ".";
  std::vector<int16_t> all;
  for (int id = 0; id < walle::SOUND_COUNT; id++) {
    walle::Voice v; v.start(id, id + 7);
    std::vector<int16_t> d; int16_t buf[256]; int n;
    while ((n = v.render(buf, 256)) > 0) d.insert(d.end(), buf, buf + n);
    int peak = 0; for (auto s : d) peak = std::max(peak, abs((int)s));
    printf("%-9s %5.2f s  peak %5.1f%%\n", walle::SOUNDS[id].name, d.size() / (float)walle::SR, peak / 327.67);
    writeWav(dir + "/" + walle::SOUNDS[id].name + ".wav", d);
    all.insert(all.end(), d.begin(), d.end()); all.insert(all.end(), walle::SR / 2, 0);
  }
  writeWav(dir + "/all_sounds.wav", all);
}
