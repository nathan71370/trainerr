/** The 24 figures of the first program (kept as they were; their slugs are referenced by the seed and the legacy catalogue entries). */
import { sym, side, type Anim, type Half } from '../core';
import { BAR, BAR_AND_STOOL, DIP_TOWER, FLAT_BENCH, INCLINE_BENCH, LOW_BENCH, PRONE_BENCH, PUSHUP_HANDLE, ROW_TOWER, SEAT, STEP } from '../scenes';

/** Standing, front view, arms along the body: base of the hammer curl (the hands are redefined per pose). */
const standFront = sym({ head: [100, 56], neck: [100, 70], hip: [100, 130], sh: [80, 76], el: [76, 104], ha: [74, 130], kn: [92, 165], ft: [90, 198] });

const hang: Half = { head: [100, 81], neck: [100, 95], hip: [100, 150], sh: [82, 100], el: [76, 70], ha: [72, 40], kn: [94, 175], ft: [92, 196] };

export const LEGACY_ANIMS: Anim[] = [
  {
    slug: 'pullup', label: 'Tractions', view: 'front', dur: 2.6, scene: BAR,
    poses: [
      sym(hang),
      sym({ head: [100, 38], neck: [100, 52], hip: [100, 107], sh: [82, 57], el: [53, 63], ha: [72, 40], kn: [94, 132], ft: [92, 153] }),
    ],
  },
  {
    // chin above the bar, then a slow descent (70 % of the cycle) down to straight arms
    slug: 'negative-pullup', label: 'Tractions négatives', view: 'front', dur: 4.2, split: 0.7, scene: BAR_AND_STOOL,
    poses: [
      sym({ head: [100, 38], neck: [100, 52], hip: [100, 107], sh: [82, 57], el: [53, 63], ha: [72, 40], kn: [94, 132], ft: [92, 153] }),
      sym(hang),
    ],
  },
  {
    slug: 'chinup', label: 'Chin-ups', view: 'front', dur: 2.6, scene: BAR,
    poses: [
      sym({ ...hang, sh: [84, 100], el: [85, 70], ha: [86, 40] }),
      sym({ head: [100, 38], neck: [100, 52], hip: [100, 107], sh: [84, 57], el: [72, 72], ha: [86, 40], kn: [94, 132], ft: [92, 153] }),
    ],
  },
  {
    slug: 'leg-raise', label: 'Relevés de jambes', view: 'front', dur: 2.4, scene: BAR,
    poses: [
      sym({ head: [100, 76], neck: [100, 90], hip: [100, 145], sh: [82, 95], el: [81, 68], ha: [80, 40], kn: [94, 172], ft: [93, 198] }),
      sym({ head: [100, 76], neck: [100, 90], hip: [100, 138], sh: [82, 95], el: [81, 68], ha: [80, 40], kn: [89, 116], ft: [90, 144] }),
    ],
  },
  {
    slug: 'dip', label: 'Dips', view: 'front', dur: 2.4, scene: DIP_TOWER,
    poses: [
      sym({ head: [100, 34], neck: [100, 48], hip: [100, 105], sh: [74, 52], el: [68, 74], ha: [64, 95], kn: [96, 135], ft: [92, 160] }),
      sym({ head: [100, 64], neck: [100, 78], hip: [100, 135], sh: [76, 82], el: [54, 76], ha: [64, 95], kn: [96, 165], ft: [92, 190] }),
    ],
  },
  {
    slug: 'shoulder-press', label: 'Développé épaules', view: 'front', dur: 2.4, scene: SEAT,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'h' }, { kind: 'dumbbell', at: 'haR', orient: 'h' }],
    poses: [
      sym({ head: [100, 70], neck: [100, 84], hip: [100, 138], sh: [80, 90], el: [58, 92], ha: [60, 62], kn: [82, 150], ft: [82, 195] }),
      sym({ head: [100, 70], neck: [100, 84], hip: [100, 138], sh: [80, 90], el: [84, 62], ha: [88, 32], kn: [82, 150], ft: [82, 195] }),
    ],
  },
  {
    slug: 'lateral-raise', label: 'Élévations latérales', view: 'front', dur: 2.6, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'h' }, { kind: 'dumbbell', at: 'haR', orient: 'h' }],
    poses: [
      sym({ head: [100, 56], neck: [100, 70], hip: [100, 130], sh: [80, 76], el: [74, 104], ha: [72, 130], kn: [92, 165], ft: [90, 198] }),
      sym({ head: [100, 56], neck: [100, 70], hip: [100, 130], sh: [80, 76], el: [50, 74], ha: [22, 78], kn: [92, 165], ft: [90, 198] }),
    ],
  },
  {
    // trunk bent to ~20° from horizontal, knees soft; the arms rise into a T,
    // the near one forward, the far one backward, so that the spread reads in side view
    slug: 'reverse-fly', label: 'Oiseau buste penché', view: 'side', dur: 2.6, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [42, 84], neck: [58, 96], hip: [120, 118], sh: [62, 100], el: [64, 130], ha: [66, 158], kn: [116, 158], ft: [124, 196],
        shR: [66, 97], elR: [68, 127], haR: [70, 155] }),
      side({ head: [42, 84], neck: [58, 96], hip: [120, 118], sh: [62, 100], el: [46, 114], ha: [30, 108], kn: [116, 158], ft: [124, 196],
        shR: [66, 97], elR: [80, 104], haR: [94, 96] }),
    ],
  },
  {
    // chest against the backrest, arms hanging on each side; the elbows come up along the body
    slug: 'chest-row', label: 'Rowing buste appuyé', view: 'side', dur: 2.4, scene: PRONE_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [55, 81], neck: [68, 91], hip: [118, 130], sh: [71, 95], el: [71, 125], ha: [71, 153], kn: [140, 158], ft: [152, 193] }),
      side({ head: [55, 81], neck: [68, 91], hip: [118, 130], sh: [71, 95], el: [104, 97], ha: [102, 125], kn: [140, 158], ft: [152, 193] }),
    ],
  },
  {
    // under the handles, heels on the floor, body as a plank pivoting around the heels
    slug: 'inverted-row', label: 'Rowing inversé', view: 'side', dur: 2.4, scene: ROW_TOWER,
    poses: [
      side({ head: [48, 144], neck: [62, 150], hip: [122, 173], sh: [68, 152], el: [69, 126], ha: [70, 100], kn: [149, 184], ft: [176, 194] }, [3, -2]),
      side({ head: [50, 102], neck: [64, 109], hip: [122, 152], sh: [70, 112], el: [90, 117], ha: [70, 100], kn: [149, 173], ft: [176, 194] }, [3, -2]),
    ],
  },
  {
    slug: 'standing-curl', label: 'Curl debout', view: 'side', dur: 2.4, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [96, 40], neck: [98, 54], hip: [102, 118], sh: [98, 60], el: [100, 90], ha: [98, 120], kn: [100, 158], ft: [98, 196] }),
      side({ head: [96, 40], neck: [98, 54], hip: [102, 118], sh: [98, 60], el: [100, 90], ha: [82, 66], kn: [100, 158], ft: [98, 196] }),
    ],
  },
  {
    slug: 'row', label: 'Rowing haltère', view: 'side', dur: 2.4, scene: FLAT_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      side({ head: [46, 62], neck: [60, 70], hip: [118, 92], sh: [62, 74], el: [72, 104], ha: [76, 134], kn: [128, 140], ft: [132, 196],
        shR: [60, 72], elR: [52, 96], haR: [48, 118], knR: [98, 116], ftR: [122, 116] }),
      side({ head: [46, 62], neck: [60, 70], hip: [118, 92], sh: [62, 74], el: [94, 72], ha: [104, 98], kn: [128, 140], ft: [132, 196],
        shR: [60, 72], elR: [52, 96], haR: [48, 118], knR: [98, 116], ftR: [122, 116] }),
    ],
  },
  {
    slug: 'incline-curl', label: 'Curl incliné', view: 'side', dur: 2.4, scene: INCLINE_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [150, 56], neck: [142, 70], hip: [104, 124], sh: [140, 74], el: [138, 104], ha: [134, 134], kn: [64, 134], ft: [60, 194] }),
      side({ head: [150, 56], neck: [142, 70], hip: [104, 124], sh: [140, 74], el: [136, 104], ha: [116, 84], kn: [64, 134], ft: [60, 194] }),
    ],
  },
  {
    slug: 'incline-press', label: 'Développé incliné', view: 'side', dur: 2.4, scene: INCLINE_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [150, 58], neck: [140, 72], hip: [100, 125], sh: [138, 76], el: [152, 100], ha: [128, 86], kn: [60, 134], ft: [56, 194] }),
      side({ head: [150, 58], neck: [140, 72], hip: [100, 125], sh: [138, 76], el: [116, 60], ha: [96, 46], kn: [60, 134], ft: [56, 194] }),
    ],
  },
  {
    // plank on the forearms, facing the floor: elbows below the top of the trunk, hands forward,
    // a straight line down to the ankles; the hips breathe slightly
    slug: 'plank', label: 'Gainage', view: 'side', dur: 3.2, scene: [{ t: 'floor' }],
    poses: [
      side({ head: [30, 152], neck: [46, 158], hip: [112, 174], sh: [48, 160], el: [48, 196], ha: [16, 196], kn: [146, 185], ft: [182, 196] }, [3, -2]),
      side({ head: [30, 150], neck: [46, 156], hip: [112, 171], sh: [48, 158], el: [48, 196], ha: [16, 196], kn: [146, 184], ft: [182, 196] }, [3, -2]),
    ],
  },
  {
    // kneeling, shins on the floor behind; start with the hips high, hands on the wheel in front of the knees,
    // then the wheel runs forward and the body stretches into a single line knees → hands, back flat
    slug: 'ab-wheel', label: 'Roue abdominale', view: 'side', dur: 4, scene: [{ t: 'floor' }],
    props: [{ kind: 'wheel', at: 'haL' }],
    poses: [
      side({ head: [80, 100], neck: [92, 110], hip: [118, 140], sh: [94, 114], el: [84, 150], ha: [74, 187], kn: [120, 190], ft: [160, 192] }, [3, -2]),
      side({ head: [38, 124], neck: [52, 132], hip: [90, 152], sh: [54, 136], el: [33, 162], ha: [12, 187], kn: [120, 190], ft: [160, 192] }, [3, -2]),
    ],
  },
  {
    // front view, palms facing each other (the dumbbell is seen edge-on); one arm rises while the other lowers
    slug: 'hammer-curl', label: 'Curl marteau', view: 'front', dur: 2.8, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      { ...standFront, haL: [70, 79] },
      { ...standFront, haR: [130, 79] },
    ],
  },
  {
    // side view: the arm stays against the head, elbow towards the ceiling; the forearm folds
    // behind the neck then straightens to vertical
    slug: 'triceps-extension', label: 'Extension triceps', view: 'side', dur: 2.6, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      side({ head: [96, 50], neck: [100, 64], hip: [104, 122], sh: [100, 70], el: [98, 42], ha: [123, 55], kn: [102, 160], ft: [100, 196] }),
      side({ head: [96, 50], neck: [100, 64], hip: [104, 122], sh: [100, 70], el: [98, 42], ha: [98, 14], kn: [102, 160], ft: [100, 196] }),
    ],
  },
  {
    // hands fixed on the handle, body as a plank pivoting around the feet;
    // at the bottom, the chest goes below hand level (that is the whole point of handles)
    slug: 'deficit-pushup', label: 'Pompes sur poignées', view: 'side', dur: 2.6, scene: PUSHUP_HANDLE,
    poses: [
      side({ head: [36, 103], neck: [50, 109], hip: [103, 147], sh: [54, 112], el: [53, 142], ha: [52, 172], kn: [136, 170], ft: [170, 194] }, [3, -2]),
      side({ head: [28, 160], neck: [42, 165], hip: [100, 179], sh: [46, 168], el: [66, 145], ha: [52, 172], kn: [136, 187], ft: [170, 194] }, [3, -2]),
    ],
  },
  {
    // like the plank, but with the elbows set far forward: the body is lower and more stretched out
    slug: 'long-plank', label: 'Gainage long levier', view: 'side', dur: 3.2, scene: [{ t: 'floor' }],
    poses: [
      side({ head: [44, 160], neck: [60, 165], hip: [124, 178], sh: [62, 167], el: [40, 196], ha: [8, 196], kn: [156, 187], ft: [190, 196] }, [3, -2]),
      side({ head: [44, 158], neck: [60, 163], hip: [124, 175], sh: [62, 165], el: [40, 196], ha: [8, 196], kn: [156, 186], ft: [190, 196] }, [3, -2]),
    ],
  },
  {
    // front (near) leg on the floor, rear (far) foot resting on the bench;
    // the hip goes straight down, both feet stay still
    slug: 'bulgarian-split-squat', label: 'Fente bulgare', view: 'side', dur: 2.8, scene: LOW_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [89, 46], neck: [92, 60], hip: [94, 124], sh: [92, 66], el: [94, 96], ha: [93, 126], kn: [79, 161], ft: [66, 196], knR: [128, 144], ftR: [166, 148] }),
      side({ head: [88, 75], neck: [92, 89], hip: [98, 152], sh: [92, 95], el: [94, 125], ha: [93, 155], kn: [59, 159], ft: [66, 196], knR: [134, 170], ftR: [166, 148] }),
    ],
  },
  {
    // hip hinge: the hips move back, the trunk tips over with a flat back, the dumbbells
    // go down along the legs; the knees stay barely bent
    slug: 'rdl', label: 'Soulevé de terre jambes tendues', view: 'side', dur: 3, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [96, 40], neck: [98, 54], hip: [102, 118], sh: [98, 60], el: [98, 90], ha: [96, 120], kn: [100, 158], ft: [98, 196] }),
      side({ head: [39, 92], neck: [52, 98], hip: [112, 120], sh: [55, 102], el: [55, 132], ha: [55, 162], kn: [106, 158], ft: [98, 196] }),
    ],
  },
  {
    // front view, a dumbbell held against the chest; the hips go down to knee height,
    // and the knees open in line with the feet
    slug: 'goblet-squat', label: 'Squat goblet', view: 'front', dur: 2.8, scene: [{ t: 'floor' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      sym({ head: [100, 56], neck: [100, 70], hip: [100, 130], sh: [80, 76], el: [72, 102], ha: [96, 88], kn: [89, 165], ft: [80, 198] }),
      sym({ head: [100, 88], neck: [100, 102], hip: [100, 160], sh: [80, 108], el: [72, 134], ha: [96, 120], kn: [64, 164], ft: [80, 198] }),
    ],
  },
  {
    // side view on a step: the `ft` point is the heel, in the air, and a foot is drawn
    // up to the toe tip resting on the step; the heel goes below the toes then back up, the whole body follows
    slug: 'calf-raise', label: 'Mollets sur une marche', view: 'side', dur: 2.4, scene: STEP,
    props: [{ kind: 'foot', at: 'ftL', toe: [88, 182] }],
    poses: [
      side({ head: [96, 32], neck: [98, 46], hip: [102, 110], sh: [98, 52], el: [100, 82], ha: [99, 112], kn: [102, 150], ft: [106, 188] }, [0, 0]),
      side({ head: [96, 14], neck: [98, 28], hip: [102, 92], sh: [98, 34], el: [100, 64], ha: [99, 94], kn: [102, 132], ft: [103, 170] }, [0, 0]),
    ],
  },
];
