// 把韌體的動作表與聲音表匯出成 JSON，給瀏覽器版（web/walle_engine.js）用。
// 韌體表格一改，重新執行：g++ -I../../firmware/walle_body export_json.cpp -o export && ./export > ../../web/walle_data.json
#include <cstdio>
#include "walle_voice.h"
#include "walle_motion.h"

int main() {
  printf("{\n\"SR\":%d,\n\"NS\":%d,\n\"servos\":[", walle::SR, NS);
  for (int i = 0; i < NS; i++) printf("%s{\"name\":\"%s\",\"vmax\":%g,\"amax\":%g,\"rest\":%g}", i ? "," : "", SERVO_NAME[i], VMAX[i], AMAX[i], REST[i]);
  printf("],\n\"anims\":{");
  for (size_t a = 0; a < sizeof(ANIMS) / sizeof(ANIMS[0]); a++) {
    printf("%s\n \"%s\":[", a ? "," : "", ANIMS[a].name);
    for (int f = 0; f < ANIMS[a].n; f++) {
      const Frame &fr = ANIMS[a].f[f];
      printf("%s{\"ms\":%d,\"p\":[", f ? "," : "", fr.ms);
      for (int i = 0; i < NS; i++) printf("%s%d", i ? "," : "", fr.p[i]);
      printf("],\"sound\":%s%s%s}", fr.sound ? "\"" : "", fr.sound ? fr.sound : "null", fr.sound ? "\"" : "");
    }
    printf("]");
  }
  printf("},\n\"vowels\":[");
  for (int v = 0; v < 6; v++) printf("%s[%g,%g,%g]", v ? "," : "", walle::VOWELS[v].f1, walle::VOWELS[v].f2, walle::VOWELS[v].f3);
  printf("],\n\"sounds\":{");
  const char *kinds[] = {"voice", "mech", "blips"};
  for (int s = 0; s < walle::SOUND_COUNT; s++) {
    const walle::Sound &sd = walle::SOUNDS[s];
    printf("%s\n \"%s\":{\"kind\":\"%s\",\"segs\":[", s ? "," : "", sd.name, kinds[sd.kind]);
    for (int k = 0; k < sd.n; k++) {
      const walle::Seg &g = sd.segs[k];
      printf("%s[%d,%d,%d,%g,%g,%g,%g,%g,%g]", k ? "," : "", g.ms, g.v0, g.v1, g.f0a, g.f0b, g.amp0, g.amp1, g.breath, g.wobble);
    }
    printf("]}");
  }
  printf("}\n}\n");
}
