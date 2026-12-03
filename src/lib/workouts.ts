/**
 * Workout plans: pick a goal, a level and where you train, and get a weekly
 * schedule of short sessions with plain instructions for every exercise.
 *
 * Calories burned use the same honest maths as the "burn the extra" card
 * (see exercise.ts): MET values from the Compendium of Physical Activities
 * (2024 update), counting only what is burned above resting.
 */
import { netKcalPerMin } from '@/lib/exercise';

export type PlanGoal = 'lose' | 'fit' | 'strength';
export type PlanLevel = 'beginner' | 'intermediate';
export type PlanPlace = 'home' | 'gym';

export type WorkoutPlan = {
  goal: PlanGoal;
  level: PlanLevel;
  place: PlanPlace;
  /** When the plan was picked (ms). */
  startedAt: number;
};

export type SessionType = 'fullA' | 'fullB' | 'upper' | 'lower' | 'cardio' | 'hiit' | 'mobility';

export type WorkoutLog = {
  id: string;
  /** Local date the workout was done, YYYY-MM-DD. */
  day: string;
  session: SessionType;
  title: string;
  minutes: number;
  /** Extra kcal burned above resting. */
  kcal: number;
  createdAt: number;
};

export const GOALS: { key: PlanGoal; label: string; blurb: string }[] = [
  { key: 'lose', label: 'Lose weight', blurb: 'More cardio, strength to keep muscle' },
  { key: 'fit', label: 'Stay fit', blurb: 'A balanced mix of everything' },
  { key: 'strength', label: 'Build strength', blurb: 'Mostly strength, some mobility' },
];

export const LEVELS: { key: PlanLevel; label: string; blurb: string }[] = [
  { key: 'beginner', label: 'Beginner', blurb: 'New to exercise, or back after a break' },
  { key: 'intermediate', label: 'Intermediate', blurb: 'Training regularly for a few months' },
];

export const PLACES: { key: PlanPlace; label: string; blurb: string }[] = [
  { key: 'home', label: 'Home', blurb: 'No equipment, a mat and a backpack' },
  { key: 'gym', label: 'Gym', blurb: 'Dumbbells and the usual machines' },
];

/** Default plan goal from the diet goal picked at sign-up. */
export function goalFromDiet(g: 'lose' | 'maintain' | 'gain' | undefined): PlanGoal {
  return g === 'lose' ? 'lose' : g === 'gain' ? 'strength' : 'fit';
}

type Move = {
  name: string;
  /** Short steps, in order. */
  how: string[];
  /** A gentler version for beginners or bad days. */
  easier?: string;
};

const MOVES = {
  squat: {
    name: 'Bodyweight squat',
    how: [
      'Stand with feet shoulder-width apart, toes slightly out.',
      'Sit your hips back and down as if onto a chair, chest up.',
      'Go down until thighs are about level with the floor, then push through your heels to stand.',
    ],
    easier: 'Squat down to touch a chair, then stand up again.',
  },
  pushup: {
    name: 'Push-up',
    how: [
      'Hands on the floor a little wider than your shoulders, body in one straight line.',
      'Bend your elbows to lower your chest towards the floor.',
      'Push the floor away to come back up. Keep your hips from sagging.',
    ],
    easier: 'Do them with your knees on the floor, or hands on a table or wall.',
  },
  backpackRow: {
    name: 'Backpack row',
    how: [
      'Fill a backpack with books or water bottles and hold it by the top handle or straps.',
      'Hinge forward from the hips with a flat back, knees soft, arms hanging down.',
      'Pull the bag up to your belly, squeezing your shoulder blades together, then lower slowly.',
    ],
    easier: 'Use a lighter bag, or hold two 1-litre water bottles.',
  },
  gluteBridge: {
    name: 'Glute bridge',
    how: [
      'Lie on your back, knees bent, feet flat on the floor near your hips.',
      'Squeeze your buttocks and lift your hips until your body is straight from knees to shoulders.',
      'Hold for one second at the top, then lower slowly.',
    ],
  },
  plank: {
    name: 'Plank',
    how: [
      'Rest on your forearms and toes, elbows under your shoulders.',
      'Keep a straight line from head to heels. Tighten your stomach and buttocks.',
      'Breathe normally and hold.',
    ],
    easier: 'Hold it with your knees on the floor.',
  },
  reverseLunge: {
    name: 'Reverse lunge',
    how: [
      'Stand tall, then take a big step back with one foot.',
      'Lower until both knees are bent at about 90 degrees, back knee just above the floor.',
      'Push through the front heel to step back up. Switch legs each time.',
    ],
    easier: 'Hold a wall or chair for balance and go only halfway down.',
  },
  chairDip: {
    name: 'Chair dip',
    how: [
      'Sit on the edge of a sturdy chair, hands gripping the edge beside your hips.',
      'Slide your hips off the seat, knees bent, feet flat.',
      'Bend your elbows to lower yourself a little, then press back up.',
    ],
    easier: 'Keep your feet closer and go down only a few centimetres.',
  },
  birdDog: {
    name: 'Bird dog',
    how: [
      'Start on hands and knees, back flat.',
      'Reach one arm forward and the opposite leg back until both are level with your body.',
      'Hold for two seconds, return, then switch sides. Count each side as one rep.',
    ],
  },
  pikePushup: {
    name: 'Pike push-up',
    how: [
      'Start in a push-up position, then walk your feet in and lift your hips high into an upside-down V.',
      'Bend your elbows to lower the top of your head towards the floor.',
      'Press back up. This works your shoulders.',
    ],
    easier: 'Do a regular push-up on your knees instead.',
  },
  calfRaise: {
    name: 'Calf raise',
    how: [
      'Stand tall near a wall for balance.',
      'Rise up onto your toes as high as you can.',
      'Lower slowly back down.',
    ],
  },
  briskWalk: {
    name: 'Brisk walk',
    how: [
      'Walk fast enough that you breathe harder but can still talk in short sentences.',
      'Swing your arms and keep your head up.',
      'Outside, on a terrace, or round your home all count.',
    ],
  },
  jog: {
    name: 'Easy jog',
    how: [
      'Jog at a pace where you could still say a few words.',
      'Land softly under your hips with short, quick steps.',
      'If you need to, walk for a minute and jog again.',
    ],
    easier: 'Alternate 2 minutes of jogging with 2 minutes of walking.',
  },
  jumpingJacks: {
    name: 'Jumping jacks',
    how: [
      'Stand with feet together and arms by your sides.',
      'Jump your feet out wide while raising your arms overhead.',
      'Jump back to the start. Keep a steady rhythm.',
    ],
    easier: 'Step one foot out at a time instead of jumping.',
  },
  highKnees: {
    name: 'High knees',
    how: [
      'Run on the spot, lifting your knees towards hip height.',
      'Pump your arms and stay light on the balls of your feet.',
    ],
    easier: 'March on the spot with high knees instead of running.',
  },
  mountainClimbers: {
    name: 'Mountain climbers',
    how: [
      'Start at the top of a push-up, hands under shoulders.',
      'Drive one knee towards your chest, then switch legs quickly.',
      'Keep your hips low and your back flat.',
    ],
    easier: 'Step the knees in slowly, one at a time.',
  },
  squatJump: {
    name: 'Squat jump',
    how: [
      'Squat down with your chest up.',
      'Jump straight up, reaching your arms high.',
      'Land softly with bent knees and go straight into the next squat.',
    ],
    easier: 'Do fast bodyweight squats without the jump.',
  },
  burpee: {
    name: 'Burpee',
    how: [
      'Squat down and put your hands on the floor.',
      'Jump or step your feet back into a push-up position.',
      'Jump or step your feet back in, then stand up and reach overhead.',
    ],
    easier: 'Step back and forward instead of jumping, and skip the jump at the top.',
  },
  catCow: {
    name: 'Cat-cow',
    how: [
      'On hands and knees, breathe in as you let your belly drop and look up.',
      'Breathe out as you round your back up towards the ceiling.',
      'Move slowly with your breath.',
    ],
  },
  cobra: {
    name: 'Cobra stretch',
    how: [
      'Lie on your stomach, hands under your shoulders.',
      'Gently press up to lift your chest, hips staying on the floor.',
      'Keep your shoulders away from your ears. Hold and breathe.',
    ],
  },
  childsPose: {
    name: "Child's pose",
    how: [
      'Kneel, then sit back on your heels.',
      'Fold forward and stretch your arms out in front on the floor.',
      'Let your forehead rest down and breathe slowly.',
    ],
  },
  hipFlexor: {
    name: 'Hip flexor stretch',
    how: [
      'Kneel on one knee with the other foot flat in front of you.',
      'Tuck your hips under and gently move them forward until you feel a stretch at the front of the back hip.',
      'Hold, then switch sides.',
    ],
  },
  hamstring: {
    name: 'Hamstring stretch',
    how: [
      'Sit with one leg straight and the other bent, foot against your inner thigh.',
      'Keep your back long and lean forward from the hips towards your straight leg.',
      'Hold where you feel a stretch, then switch sides.',
    ],
  },
  suryaNamaskar: {
    name: 'Surya namaskar',
    how: [
      'Flow through the 12 sun salutation poses, one breath per move.',
      'Go slowly and only as deep as feels comfortable.',
      'One round is both sides (right leg back, then left leg back).',
    ],
    easier: 'Skip the full push-up part and lower your knees to the floor instead.',
  },
  gobletSquat: {
    name: 'Goblet squat',
    how: [
      'Hold one dumbbell upright against your chest with both hands.',
      'Feet shoulder-width apart, sit down between your heels, chest up.',
      'Push through your heels to stand.',
    ],
    easier: 'Use a lighter dumbbell, or no weight.',
  },
  dbBench: {
    name: 'Dumbbell bench press',
    how: [
      'Lie on a flat bench with a dumbbell in each hand at chest level.',
      'Press the weights up until your arms are straight above your chest.',
      'Lower them slowly back to your chest.',
    ],
    easier: 'Use the chest press machine instead.',
  },
  latPulldown: {
    name: 'Lat pulldown',
    how: [
      'Sit at the machine, knees under the pad, holding the bar a little wider than your shoulders.',
      'Pull the bar down to your upper chest, leading with your elbows.',
      'Let it rise slowly until your arms are straight.',
    ],
  },
  cableRow: {
    name: 'Seated cable row',
    how: [
      'Sit tall with feet on the platform and a slight bend in your knees.',
      'Pull the handle to your belly, squeezing your shoulder blades together.',
      'Straighten your arms slowly without rounding your back.',
    ],
  },
  rdl: {
    name: 'Dumbbell Romanian deadlift',
    how: [
      'Stand holding dumbbells in front of your thighs, knees slightly bent.',
      'Push your hips back and slide the weights down your legs, back flat, until you feel a stretch behind your thighs.',
      'Squeeze your buttocks to stand back up.',
    ],
    easier: 'Use light weights and only go down to your knees.',
  },
  legPress: {
    name: 'Leg press',
    how: [
      'Sit in the machine with feet shoulder-width on the platform.',
      'Release the safety and bend your knees until they are near your chest.',
      'Press the platform away without locking your knees.',
    ],
  },
  dbShoulderPress: {
    name: 'Dumbbell shoulder press',
    how: [
      'Sit on a bench with back support, dumbbells at shoulder height, palms forward.',
      'Press the weights up overhead until your arms are almost straight.',
      'Lower slowly back to your shoulders.',
    ],
  },
  dbLunge: {
    name: 'Dumbbell walking lunge',
    how: [
      'Hold a dumbbell in each hand by your sides.',
      'Step forward and lower until both knees are bent at about 90 degrees.',
      'Push off the front foot and step through into the next lunge.',
    ],
    easier: 'Do them without weights, or as reverse lunges in place.',
  },
  inclineWalk: {
    name: 'Incline treadmill walk',
    how: [
      'Set the treadmill to a 5 to 10 percent incline.',
      'Walk at about 5 km/h without holding the handrails.',
      'You should be breathing harder but able to talk.',
    ],
  },
  bike: {
    name: 'Stationary bike',
    how: [
      'Set the seat so your knee is slightly bent at the bottom of each pedal stroke.',
      'Ride at a steady pace where you can still talk in short sentences.',
    ],
  },
  bikeSprint: {
    name: 'Bike sprints',
    how: [
      'On the stationary bike, pedal as hard as you can for the work time.',
      'Then pedal very easily to recover for the rest time.',
    ],
  },
  rower: {
    name: 'Rowing machine',
    how: [
      'Push with your legs first, then lean back slightly, then pull the handle to your lower ribs.',
      'Return in reverse: arms, body, then legs.',
      'Keep a smooth rhythm.',
    ],
  },
} satisfies Record<string, Move>;

export type MoveKey = keyof typeof MOVES;

export type Block = {
  move: MoveKey;
  name: string;
  how: string[];
  easier?: string;
  sets: number;
  /** "12", "10 each leg", "30 s", "25 min". */
  reps: string;
};

export type Session = {
  type: SessionType;
  title: string;
  focus: string;
  minutes: number;
  /** Average MET over the whole session, rests included. */
  met: number;
  /** Seconds to rest between sets. */
  restSec: number;
  /** How to run it: "Do all sets of one move, then the next." */
  format: string;
  blocks: Block[];
};

const WARM_UP = '5 min warm-up: march on the spot, big arm circles, and 10 slow squats.';
const COOL_DOWN = 'Cool down: walk around slowly for 2 minutes, then stretch whatever feels tight.';
export const WARM_UP_TEXT = WARM_UP;
export const COOL_DOWN_TEXT = COOL_DOWN;

function b(move: MoveKey, sets: number, reps: string): Block {
  const m: Move = MOVES[move];
  return { move, name: m.name, how: m.how, easier: m.easier, sets, reps };
}

/** One session, sized to the level and the place. */
export function buildSession(type: SessionType, level: PlanLevel, place: PlanPlace): Session {
  const beg = level === 'beginner';
  const sets = beg ? 2 : 3;
  const reps = beg ? '10' : '12';
  const hold = beg ? '20 s' : '40 s';
  const home = place === 'home';
  const strength = (title: string, focus: string, blocks: Block[]): Session => ({
    type,
    title,
    focus,
    minutes: beg ? 30 : 45,
    met: beg ? 3.5 : 5,
    restSec: beg ? 60 : 75,
    format: 'Do all the sets of one exercise, resting between sets, then move to the next.',
    blocks,
  });

  switch (type) {
    case 'fullA':
      return strength(
        'Full body A',
        'Legs, chest, back and core',
        home
          ? [b('squat', sets, reps), b('pushup', sets, beg ? '8' : '12'), b('backpackRow', sets, reps), b('gluteBridge', sets, beg ? '12' : '15'), b('plank', sets, hold)]
          : [b('gobletSquat', sets, reps), b('dbBench', sets, reps), b('latPulldown', sets, reps), b('rdl', sets, reps), b('plank', sets, hold)],
      );
    case 'fullB':
      return strength(
        'Full body B',
        'Legs, shoulders, arms and core',
        home
          ? [b('reverseLunge', sets, beg ? '8 each leg' : '10 each leg'), b('chairDip', sets, reps), b('backpackRow', sets, reps), b('birdDog', sets, beg ? '8 each side' : '10 each side'), b('plank', sets, hold)]
          : [b('legPress', sets, reps), b('dbShoulderPress', sets, reps), b('cableRow', sets, reps), b('dbLunge', sets, beg ? '8 each leg' : '10 each leg'), b('plank', sets, hold)],
      );
    case 'upper':
      return strength(
        'Upper body',
        'Chest, back, shoulders and arms',
        home
          ? [b('pushup', sets + 1, reps), b('backpackRow', sets + 1, reps), b('pikePushup', sets, beg ? '6' : '8'), b('chairDip', sets, reps), b('plank', sets, hold)]
          : [b('dbBench', sets + 1, beg ? '10' : '8'), b('cableRow', sets + 1, reps), b('dbShoulderPress', sets, reps), b('latPulldown', sets, reps), b('plank', sets, hold)],
      );
    case 'lower':
      return strength(
        'Lower body',
        'Thighs, hips, calves and core',
        home
          ? [b('squat', sets + 1, beg ? '12' : '15'), b('reverseLunge', sets, beg ? '8 each leg' : '12 each leg'), b('gluteBridge', sets, '15'), b('calfRaise', sets, '15'), b('birdDog', sets, '10 each side')]
          : [b('legPress', sets + 1, beg ? '10' : '8'), b('rdl', sets + 1, reps), b('gobletSquat', sets, reps), b('dbLunge', sets, '10 each leg'), b('calfRaise', sets, '15')],
      );
    case 'cardio': {
      const min = beg ? 30 : 35;
      const move: MoveKey = home ? (beg ? 'briskWalk' : 'jog') : beg ? 'inclineWalk' : 'bike';
      return {
        type,
        title: 'Steady cardio',
        focus: 'Heart, lungs and stamina',
        minutes: min,
        met: home ? (beg ? 4.3 : 7) : beg ? 5 : 6.8,
        restSec: 0,
        format: 'One steady effort. You should be able to talk, but not sing.',
        blocks: [b(move, 1, `${min - 5} min`)],
      };
    }
    case 'hiit': {
      const rounds = beg ? 3 : 4;
      const work = beg ? '20 s' : '30 s';
      return {
        type,
        title: 'Interval circuit',
        focus: 'Fat burning and fitness',
        minutes: beg ? 20 : 25,
        met: beg ? 6 : 7.5,
        restSec: beg ? 40 : 30,
        format: `Do each move for ${work}, rest, then the next move. Repeat the whole circuit ${rounds} times, with 1 minute's rest between rounds.`,
        blocks: home
          ? [b('jumpingJacks', rounds, work), b(beg ? 'squat' : 'squatJump', rounds, work), b('mountainClimbers', rounds, work), b('highKnees', rounds, work), b(beg ? 'pushup' : 'burpee', rounds, work)]
          : [b('bikeSprint', rounds, work), b('gobletSquat', rounds, work), b('rower', rounds, work), b('mountainClimbers', rounds, work)],
      };
    }
    case 'mobility':
      return {
        type,
        title: 'Stretch and mobility',
        focus: 'Flexibility and recovery',
        minutes: 20,
        met: 2.5,
        restSec: 0,
        format: 'Move slowly and breathe. Nothing should hurt.',
        blocks: [
          b('suryaNamaskar', 1, beg ? '3 rounds' : '6 rounds'),
          b('catCow', 1, '10 slow'),
          b('cobra', 1, '30 s'),
          b('childsPose', 1, '45 s'),
          b('hipFlexor', 1, '30 s each side'),
          b('hamstring', 1, '30 s each side'),
        ],
      };
  }
}

/** Monday first. null is a rest day. */
type Week = (SessionType | null)[];

const WEEKS: Record<PlanGoal, Record<PlanLevel, Week>> = {
  lose: {
    beginner: ['fullA', 'cardio', null, 'fullB', null, 'cardio', null],
    intermediate: ['fullA', 'hiit', 'cardio', 'fullB', null, 'hiit', null],
  },
  fit: {
    beginner: ['fullA', null, 'cardio', null, 'fullB', null, null],
    intermediate: ['fullA', 'cardio', null, 'fullB', 'mobility', 'hiit', null],
  },
  strength: {
    beginner: ['fullA', null, 'fullB', null, 'fullA', 'mobility', null],
    intermediate: ['upper', 'lower', null, 'upper', 'lower', null, 'mobility'],
  },
};

export const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The week as sessions, Monday first; null days are rest. */
export function weekPlan(p: Pick<WorkoutPlan, 'goal' | 'level' | 'place'>): (Session | null)[] {
  return WEEKS[p.goal][p.level].map((t) => (t ? buildSession(t, p.level, p.place) : null));
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(t: number) {
  return (new Date(t).getDay() + 6) % 7;
}

/** Local midnight of the Monday of this week. */
export function weekStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - weekdayIndex(t));
  return d.getTime();
}

export function planLabel(p: Pick<WorkoutPlan, 'goal' | 'level' | 'place'>) {
  const g = GOALS.find((x) => x.key === p.goal)!.label;
  const l = LEVELS.find((x) => x.key === p.level)!.label;
  return `${g} · ${l} · ${p.place === 'home' ? 'Home' : 'Gym'}`;
}

/** Extra kcal burned for a session of this length, at this body weight. */
export function sessionKcal(met: number, minutes: number, weightKg: number) {
  const kg = weightKg > 0 ? weightKg : 65;
  return Math.round(netKcalPerMin(met, kg) * minutes);
}

/** Total kcal burned from workouts on a given day. */
export function burnedOn(logs: WorkoutLog[], day: string) {
  return logs.filter((l) => l.day === day).reduce((s, l) => s + l.kcal, 0);
}
