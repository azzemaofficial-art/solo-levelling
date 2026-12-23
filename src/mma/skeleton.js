// ─────────────────────────────────────────────────────────────────────────────
// Motore del manichino MMA: pose di uno scheletro 2D (vista laterale, atleta che
// guarda a destra; "l" = lato anteriore, "r" = posteriore) e interpolazione tra
// pose con i tempi del gesto reale. Condiviso da MmaTechnique (lezioni) e
// MmaComboPlayer (combo). Tutto procedurale: qualsiasi velocità, specchiabile
// per i mancini, pochi byte invece di video.
// ─────────────────────────────────────────────────────────────────────────────

export const BASE = {
  head: [163, 43], neck: [162, 66], sl: [175, 81], sr: [153, 81],
  el: [188, 109], fl: [181, 60], er: [133, 103], fr: [145, 57],
  hl: [172, 123], hr: [157, 123], kl: [190, 160], ftl: [212, 193], kr: [135, 158], ftr: [115, 193], dx: 0,
};
const pose = (over) => ({ ...BASE, ...over });

// Posture di partenza abbassata (montanti, colpi al corpo, schivate)
const DIP = { head: [165, 50], neck: [163, 72], sl: [176, 87], sr: [154, 87], hl: [172, 127], hr: [157, 127], kl: [192, 162], kr: [134, 161] };
const LOW = { head: [168, 66], neck: [166, 88], sl: [178, 103], sr: [156, 103], hl: [173, 138], hr: [158, 138], kl: [196, 168], kr: [135, 166] };
const REAR_SWING = { sr: [150, 83], er: [124, 98], fr: [110, 80] }; // braccio dietro che bilancia i calci

export const POSES = {
  base: BASE,
  tight: pose({ head: [165, 46], el: [186, 104], fl: [179, 55], er: [137, 100], fr: [149, 53] }),
  // pugni
  jab: pose({ head: [168, 44], neck: [165, 66], sl: [179, 80], el: [216, 77], fl: [256, 75], kl: [194, 160] }),
  cross: pose({ head: [170, 45], neck: [166, 67], sr: [162, 80], er: [205, 80], fr: [248, 79], hr: [165, 123], kr: [146, 158], ftr: [124, 190] }),
  hookLoad: pose({ sl: [176, 82], el: [202, 96], fl: [206, 72] }),
  hook: pose({ head: [166, 46], neck: [164, 67], sl: [170, 79], el: [203, 71], fl: [216, 63], hl: [170, 122], ftl: [209, 192] }),
  rearHook: pose({ head: [168, 45], neck: [166, 66], sr: [161, 80], er: [197, 73], fr: [211, 64], hr: [165, 123], kr: [146, 158], ftr: [124, 190] }),
  upperLoad: pose({ ...DIP, el: [187, 113], fl: [189, 86], er: [138, 110], fr: [150, 64] }),
  uppercut: pose({ head: [165, 44], sl: [176, 80], el: [199, 90], fl: [214, 50] }),
  rearUpperLoad: pose({ ...DIP, er: [150, 114], fr: [168, 88], el: [190, 112], fl: [184, 66] }),
  rearUpper: pose({ head: [168, 45], sr: [161, 80], er: [188, 94], fr: [207, 53], hr: [165, 123], ftr: [122, 190] }),
  bodyHook: pose({ ...LOW, el: [203, 113], fl: [216, 104], er: [136, 122], fr: [148, 80] }),
  bodyCross: pose({ ...LOW, head: [172, 66], sr: [166, 102], er: [207, 109], fr: [248, 112], el: [192, 128], fl: [186, 82], hr: [166, 138], kr: [146, 167], ftr: [124, 190] }),
  // gomiti e clinch
  leadElbow: pose({ head: [166, 45], sl: [176, 80], el: [211, 64], fl: [185, 56] }),
  rearElbow: pose({ head: [168, 45], sr: [163, 80], er: [209, 66], fr: [183, 58], hr: [165, 123], ftr: [122, 190] }),
  clinch: pose({ head: [170, 46], neck: [167, 67], el: [206, 76], fl: [229, 64], er: [196, 82], fr: [225, 70] }),
  rearKnee: pose({ head: [172, 48], neck: [168, 68], el: [204, 90], fl: [223, 82], er: [194, 94], fr: [219, 86], hr: [166, 120], kr: [209, 106], ftr: [185, 146] }),
  // calci
  teepChamber: pose({ head: [158, 44], neck: [159, 66], hl: [174, 121], kl: [208, 119], ftl: [205, 159] }),
  teep: pose({ head: [152, 46], neck: [155, 68], sl: [170, 82], hl: [176, 120], kl: [222, 120], ftl: [271, 122] }),
  lowKickChamber: pose({ head: [160, 45], neck: [160, 67], hr: [165, 122], kr: [181, 146], ftr: [168, 178], er: [128, 92], fr: [138, 72] }),
  lowKick: pose({ ...REAR_SWING, head: [156, 47], neck: [158, 68], hr: [168, 122], kr: [214, 135], ftr: [262, 149] }),
  bodyKickChamber: pose({ head: [158, 46], neck: [159, 67], hr: [166, 121], kr: [193, 128], ftr: [173, 160], er: [127, 95], fr: [132, 76] }),
  bodyKick: pose({ ...REAR_SWING, head: [152, 48], neck: [156, 69], hr: [170, 120], kr: [211, 114], ftr: [265, 110] }),
  headKickChamber: pose({ head: [154, 48], neck: [157, 69], hr: [168, 120], kr: [197, 112], ftr: [183, 140], er: [124, 98], fr: [128, 80] }),
  headKick: pose({ ...REAR_SWING, head: [146, 52], neck: [152, 72], sl: [168, 86], el: [182, 112], fl: [178, 70], hr: [172, 118], kr: [210, 80], ftr: [245, 30] }),
  switchStep: pose({ kl: [161, 160], ftl: [150, 193], kr: [172, 158], ftr: [191, 193] }),
  switchKick: pose({ head: [152, 48], neck: [156, 69], el: [176, 110], fl: [170, 76], hl: [174, 120], kl: [213, 114], ftl: [267, 110], kr: [170, 158], ftr: [188, 193] }),
  // difesa
  check: pose({ head: [161, 44], el: [186, 104], fl: [179, 55], kl: [201, 106], ftl: [209, 140] }), // ginocchio sale fin quasi al gomito: niente buco
  slip: pose({ head: [175, 55], neck: [171, 75], sl: [183, 89], sr: [161, 89], el: [195, 115], fl: [189, 69], er: [143, 109], fr: [155, 65], hl: [174, 125], hr: [158, 125], kl: [195, 161] }),
  roll: pose({ head: [158, 77], neck: [160, 96], sl: [172, 105], sr: [150, 105], el: [186, 131], fl: [180, 85], er: [132, 125], fr: [144, 81], hl: [170, 140], hr: [156, 140], kl: [198, 170], kr: [130, 168] }),
  parry: pose({ head: [162, 44], er: [152, 96], fr: [177, 63] }),
  feint: pose({ head: [166, 44], sl: [178, 80], el: [197, 95], fl: [198, 64] }),
  // lotta
  levelChange: pose({ head: [184, 92], neck: [178, 104], sl: [188, 110], sr: [170, 112], el: [204, 132], fl: [213, 108], er: [181, 134], fr: [195, 112], hl: [166, 142], hr: [152, 142], kl: [199, 168], kr: [138, 166] }),
  doubleLeg: pose({ dx: 23, head: [214, 118], neck: [204, 122], sl: [206, 124], sr: [190, 128], el: [229, 142], fl: [245, 132], er: [215, 150], fr: [237, 146], hl: [172, 142], hr: [160, 144], kl: [211, 176], ftl: [217, 193], kr: [156, 173], ftr: [92, 193] }),
  sprawl: pose({
    head: [218, 105], neck: [203, 113], sl: [200, 118], sr: [186, 122], el: [208, 150], fl: [216, 185], er: [183, 153], fr: [190, 186],
    hl: [155, 148], hr: [145, 152], kl: [115, 167], ftl: [77, 188], kr: [102, 171], ftr: [60, 193],
  }),

  // Disegni intermedi. Piedi di appoggio fermi e richiamo su un arco diverso dall'andata.
  leadSet: pose({ head: [160,45], neck: [160,68], sl:[172,83], el:[185,105], fl:[180,62], kr:[132,159] }),
  leadBack: pose({ head:[167,45], sl:[178,79], el:[196,92], fl:[203,60], kl:[193,160] }),
  rearSet: pose({ ...DIP, er:[131,109], fr:[146,64], sr:[151,85], hr:[154,127], kr:[131,161] }),
  crossBack: pose({ head:[169,45], sr:[162,83], er:[154,90], fr:[176,58], hr:[162,122], kr:[144,159], ftr:[120,191] }),
  leadFold: pose({ head:[167,45], sl:[177,81], el:[204,87], fl:[200,59], kl:[194,161] }),
  rearFold: pose({ head:[168,46], sr:[159,82], er:[177,91], fr:[187,60], hr:[163,123], ftr:[120,192] }),
  rearOpen: pose({ ...DIP, er:[152,96], fr:[174,78], fl:[185,66] }),
  lowLead: pose({ ...LOW, el:[192,128], fl:[196,99], er:[136,122], fr:[148,78] }),
  lowRear: pose({ ...LOW, er:[149,123], fr:[165,91], el:[192,128], fl:[186,81] }),
  reach: pose({ head:[167,45], el:[197,100], fl:[207,63], er:[163,104], fr:[180,68] }),
  kneeLift: pose({ head:[171,46], neck:[167,67], el:[205,81], fl:[225,71], er:[197,88], fr:[221,78], hr:[163,121], kr:[173,145], ftr:[148,174] }),
  kneeBack: pose({ head:[170,47], el:[205,84], fl:[226,75], er:[194,86], fr:[220,80], hr:[162,123], kr:[186,136], ftr:[159,164] }),
  teepBack: pose({ head:[155,45], neck:[157,67], hl:[175,120], kl:[214,115], ftl:[233,148] }),
  lowArc: pose({ ...REAR_SWING, head:[158,45], hr:[165,124], kr:[191,152], ftr:[196,188] }),
  midArc: pose({ ...REAR_SWING, head:[155,48], neck:[158,68], hr:[167,122], kr:[201,126], ftr:[213,166] }),
  highArc: pose({ ...REAR_SWING, head:[150,50], neck:[154,70], hr:[169,121], kr:[206,107], ftr:[230,145] }),
  switchLift: pose({ head:[155,46], neck:[158,68], hl:[171,121], kl:[200,128], ftl:[183,162], kr:[170,158], ftr:[188,193] }),
  switchBack: pose({ head:[157,48], neck:[158,69], hl:[174,121], kl:[209,129], ftl:[223,166], kr:[170,158], ftr:[188,193] }),
  checkLift: pose({ head:[162,45], el:[186,105], fl:[180,56], kl:[200,150], ftl:[210,182] }),
  duckIn: pose({ ...DIP, head:[173,60], neck:[169,78], sl:[181,92], sr:[158,91], fl:[190,71], fr:[154,67], el:[197,117], er:[141,113] }),
  duckOut: pose({ ...DIP, head:[148,59], neck:[152,78], sl:[166,91], sr:[144,92], fl:[167,71], fr:[131,67], el:[177,117], er:[123,113], hl:[166,128], hr:[152,128] }),
  shield: pose({ head:[162,44], er:[144,98], fr:[161,52], el:[188,104], fl:[183,57] }),
  crouch: pose({ ...LOW, head:[177,73], neck:[172,91], sl:[185,100], sr:[163,102], el:[199,123], fl:[199,89], er:[156,124], fr:[173,92], kl:[197,167], kr:[136,166] }),
  floorBrace: pose({ head:[211,104], neck:[199,115], sl:[200,122], sr:[184,125], el:[211,148], fl:[216,185], er:[180,151], fr:[190,186], hl:[164,138], hr:[152,141], kl:[187,171], ftl:[149,192], kr:[150,172], ftr:[113,193] }),
  // spostamenti
  kickStep: pose({ ftl:[219,193], kl:[196,159] }),
  sideStep: pose({ kl:[194,160] }),
  sideSet: pose({}),
  leadStep: pose({ kl: [201, 159], ftl: [236, 193], dx: 4 }),
  stepped: pose({ dx: 24 }),
  rearBack: pose({ dx: 24, kr: [128, 158], ftr: [92, 193] }),
};

export const EASE = {
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
  // Accelerazione iniziale breve, velocità nulla ai due estremi.
  out: (t) => 1 - (1 - t) ** 3 * (1 + 3*t),
};
const lerp = (a, b, t) => a + (b - a) * t;
export const mixPose = (p, q, t) => {
  const out = {};
  for (const key of Object.keys(BASE)) out[key] = Array.isArray(BASE[key]) ? [lerp(p[key][0], q[key][0], t), lerp(p[key][1], q[key][1], t)] : lerp(p[key], q[key], t);
  return out;
};

// Keyframe: { pose, move (ms), hold (ms), curve: 'io' | 'out', tag }
export const timelineDuration = (keys) => keys.reduce((sum, k) => sum + k.move + k.hold, 0);

// Posa al tempo `ms` (0 ≤ ms < durata). `from` = posa di partenza del primo keyframe.
export function sampleKeys(keys, ms, from = BASE) {
  let t = Math.max(0, ms);
  let prev = from, fromKey = 'base';
  for (const [keyIndex,k] of keys.entries()) {
    const to = POSES[k.pose] || BASE;
    if (t < k.move) {
      const blend = EASE[k.curve || 'io'](t / k.move);
      return { keyIndex, pose: mixPose(prev, to, blend), fromKey, poseKey:k.pose, blend, tag:k.tag, striking:k.curve === 'out' };
    }
    t -= k.move;
    if (t < k.hold) return { keyIndex, fromKey, pose: to, poseKey:k.pose, tag: k.tag, holding: k.curve === 'out', hold: t / k.hold };
    t -= k.hold;
    prev = to; fromKey = k.pose;
  }
  const last = keys[keys.length - 1];
  return { keyIndex:keys.length-1, fromKey:keys.at(-2)?.pose, pose: POSES[last?.pose] || BASE, poseKey:last?.pose, tag: last?.tag };
}

export const isUpright = (p) => p.head[1] < 80;
