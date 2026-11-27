/**
 * Exercise photo lookup — generated, do not hand-edit.
 *
 * Maps a catalogue key (the exercise's English name) to a path in the free-exercise-db image
 * set, which is dedicated to the public domain under The Unlicense:
 * https://github.com/yuhonas/free-exercise-db
 *
 * Only matches confident enough to show are listed. The matcher required every word of our
 * name to appear in theirs, allowed at most one extra word, and only when that word named an
 * implement or a posture ("dumbbell", "seated") rather than a movement — "Barbell Row" and
 * "Upright Barbell Row" differ by one word and are entirely different lifts. An exercise
 * missing here is not a gap to fill in later: it means no image could be trusted, and the
 * muscle map is shown in its place — or, since 2026-11-27, a close variant's photo from
 * SIMILAR_IMAGE_FOLDERS below, labelled as such.
 *
 * Covers 248 of the catalogue with an exact match. The first 169 came from the matcher; the rest were
 * matched by hand on 2026-11-27 under the same rule (same movement, same implement), each
 * checked against the source entry's equipment and instructions.
 */

const IMAGE_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

const EXERCISE_IMAGE_PATHS: Readonly<Record<string, string>> = {
  'Ab Wheel Rollout': 'Ab_Roller/0.jpg',
  'Alternating Dumbbell Curl': 'Dumbbell_Alternate_Bicep_Curl/0.jpg',
  'Alternating Hammer Curl': 'Alternate_Hammer_Curl/0.jpg',
  'Alternating Incline Dumbbell Curl': 'Alternate_Incline_Dumbbell_Curl/0.jpg',
  'Arnold Press': 'Arnold_Dumbbell_Press/0.jpg',
  'Back Extension': 'Hyperextensions_Back_Extensions/0.jpg',
  'Back Squat': 'Barbell_Squat/0.jpg',
  'Band Hip Adduction': 'Band_Hip_Adductions/0.jpg',
  'Band Lateral Raise': 'Lateral_Raise_-_With_Bands/0.jpg',
  'Band Pull-Apart': 'Band_Pull_Apart/0.jpg',
  'Banded Lateral Raise': 'Lateral_Raise_-_With_Bands/0.jpg',
  'Barbell Bench Press': 'Barbell_Bench_Press_-_Medium_Grip/0.jpg',
  'Barbell Curl': 'Barbell_Curl/0.jpg',
  'Barbell Glute Bridge': 'Barbell_Glute_Bridge/0.jpg',
  'Barbell Hip Thrust': 'Barbell_Hip_Thrust/0.jpg',
  'Barbell Lunge': 'Barbell_Lunge/0.jpg',
  'Barbell Row': 'Bent_Over_Barbell_Row/0.jpg',
  'Barbell Shrug': 'Barbell_Shrug/0.jpg',
  'Barbell Step-Up': 'Barbell_Step_Ups/0.jpg',
  'Behind-the-Back Wrist Curl': 'Standing_Palms-Up_Barbell_Behind_The_Back_Wrist_Curl/0.jpg',
  'Bench Dip': 'Bench_Dips/0.jpg',
  'Bent-Over Dumbbell Row': 'Bent_Over_Two-Dumbbell_Row/0.jpg',
  'Bicycle Crunch': 'Air_Bike/0.jpg',
  'Bodyweight Squat': 'Bodyweight_Squat/0.jpg',
  'Box Jump': 'Front_Box_Jump/0.jpg',
  'Cable Crossover': 'Cable_Crossover/0.jpg',
  'Cable Crunch': 'Cable_Crunch/0.jpg',
  'Cable Curl': 'Lying_Cable_Curl/0.jpg',
  'Cable Front Raise': 'Front_Cable_Raise/0.jpg',
  'Cable Hip Adduction': 'Cable_Hip_Adduction/0.jpg',
  'Cable Kickback': 'One-Legged_Cable_Kickback/0.jpg',
  'Cable Lateral Raise': 'Cable_Seated_Lateral_Raise/0.jpg',
  'Cable Preacher Curl': 'Cable_Preacher_Curl/0.jpg',
  'Cable Pull-Through': 'Pull_Through/0.jpg',
  'Cable Rear Delt Fly': 'Cable_Rear_Delt_Fly/0.jpg',
  'Cable Rear Delt Row': 'Cable_Rope_Rear-Delt_Rows/0.jpg',
  'Cable Reverse Crunch': 'Cable_Reverse_Crunch/0.jpg',
  'Cable Shrug': 'Cable_Shrugs/0.jpg',
  'Cable Side Bend': 'One-Arm_High-Pulley_Cable_Side_Bends/0.jpg',
  'Cable Tricep Pushdown': 'Triceps_Pushdown/0.jpg',
  'Cable Woodchop': 'Standing_Cable_Wood_Chop/0.jpg',
  'Cable Woodchopper': 'Standing_Cable_Wood_Chop/0.jpg',
  'Calf Press': 'Calf_Press/0.jpg',
  'Calf Raise on Leg Press': 'Calf_Press_On_The_Leg_Press_Machine/0.jpg',
  'Chin-Up': 'Chin-Up/0.jpg',
  'Chin-up': 'Chin-Up/0.jpg',
  'Clap Push-up': 'Plyo_Push-up/0.jpg',
  'Close-Grip Barbell Curl': 'Close-Grip_Standing_Barbell_Curl/0.jpg',
  'Close-Grip Bench Press': 'Close-Grip_Barbell_Bench_Press/0.jpg',
  'Close-Grip EZ Bar Curl': 'Close-Grip_EZ_Bar_Curl/0.jpg',
  'Close-Grip Lat Pulldown': 'Close-Grip_Front_Lat_Pulldown/0.jpg',
  'Concentration Curl': 'Concentration_Curls/0.jpg',
  'Conventional Deadlift': 'Barbell_Deadlift/0.jpg',
  'Cross-Body Hammer Curl': 'Cross_Body_Hammer_Curl/0.jpg',
  'Crunch': 'Crunches/0.jpg',
  'Dead Bug': 'Dead_Bug/0.jpg',
  'Decline Barbell Bench Press': 'Decline_Barbell_Bench_Press/0.jpg',
  'Decline Bench Press': 'Decline_Barbell_Bench_Press/0.jpg',
  'Decline Crunch': 'Decline_Crunch/0.jpg',
  'Decline Dumbbell Bench Press': 'Decline_Dumbbell_Bench_Press/0.jpg',
  'Decline Dumbbell Fly': 'Decline_Dumbbell_Flyes/0.jpg',
  'Decline Push-up': 'Decline_Push-Up/0.jpg',
  'Dip': 'Parallel_Bar_Dip/0.jpg',
  'Donkey Calf Raise': 'Donkey_Calf_Raises/0.jpg',
  'Donkey Kick': 'Glute_Kickback/0.jpg',
  'Drag Curl': 'Drag_Curl/0.jpg',
  'Dumbbell Bench Press': 'Dumbbell_Bench_Press/0.jpg',
  'Dumbbell Curl': 'Dumbbell_Bicep_Curl/0.jpg',
  'Dumbbell Fly': 'Dumbbell_Flyes/0.jpg',
  'Dumbbell Kickback': 'Tricep_Dumbbell_Kickback/0.jpg',
  'Dumbbell Lateral Raise': 'Side_Lateral_Raise/0.jpg',
  'Dumbbell Lunge': 'Dumbbell_Lunges/0.jpg',
  'Dumbbell Preacher Curl': 'Two-Arm_Dumbbell_Preacher_Curl/0.jpg',
  'Dumbbell Pullover': 'Straight-Arm_Dumbbell_Pullover/0.jpg',
  'Dumbbell Shrug': 'Dumbbell_Shrug/0.jpg',
  'Dumbbell Squat': 'Dumbbell_Squat/0.jpg',
  'EZ Bar Curl': 'EZ-Bar_Curl/0.jpg',
  'Elliptical': 'Elliptical_Trainer/0.jpg',
  'Face Pull': 'Face_Pull/0.jpg',
  'Farmer Carry': 'Farmers_Walk/0.jpg',
  "Farmer's Carry": 'Farmers_Walk/0.jpg',
  'Floor Press': 'Floor_Press/0.jpg',
  'Flutter Kicks': 'Flutter_Kicks/0.jpg',
  'Front Raise': 'Front_Cable_Raise/0.jpg',
  'Front Squat': 'Front_Barbell_Squat/0.jpg',
  'Glute Bridge': 'Barbell_Glute_Bridge/0.jpg',
  'Glute-Ham Raise': 'Glute_Ham_Raise/0.jpg',
  'Goblet Squat': 'Goblet_Squat/0.jpg',
  'Good Morning': 'Good_Morning/0.jpg',
  'Hack Squat': 'Hack_Squat/0.jpg',
  'Hammer Curl': 'Hammer_Curls/0.jpg',
  'Handstand Push-up': 'Handstand_Push-Ups/0.jpg',
  'Hanging Leg Raise': 'Hanging_Leg_Raise/0.jpg',
  'Heel Touch': 'Alternate_Heel_Touchers/0.jpg',
  'High Cable Curl': 'High_Cable_Curls/0.jpg',
  'High-Bar Back Squat': 'Barbell_Squat/0.jpg',
  'Hip Abduction Machine': 'Thigh_Abductor/0.jpg',
  'Hip Adduction Machine': 'Thigh_Adductor/0.jpg',
  'Hip Thrust': 'Barbell_Hip_Thrust/0.jpg',
  'Incline Barbell Bench Press': 'Barbell_Incline_Bench_Press_-_Medium_Grip/0.jpg',
  'Incline Cable Chest Press': 'Incline_Cable_Chest_Press/0.jpg',
  'Incline Cable Fly': 'Incline_Cable_Flye/0.jpg',
  'Incline Cable Triceps Extension': 'Cable_Incline_Triceps_Extension/0.jpg',
  'Incline Dumbbell Curl': 'Incline_Dumbbell_Curl/0.jpg',
  'Incline Dumbbell Fly': 'Incline_Dumbbell_Flyes/0.jpg',
  'Incline Dumbbell Press': 'Incline_Dumbbell_Press/0.jpg',
  'Incline Hammer Curl': 'Incline_Hammer_Curls/0.jpg',
  'Incline Push-up': 'Incline_Push-Up/0.jpg',
  'Incline Skull Crusher': 'Incline_Barbell_Triceps_Extension/0.jpg',
  'Inverted Row': 'Inverted_Row/0.jpg',
  'JM Press': 'JM_Press/0.jpg',
  'Jump Rope': 'Rope_Jumping/0.jpg',
  'Jump Squat': 'Freehand_Jump_Squat/0.jpg',
  'Kettlebell Thruster': 'Kettlebell_Thruster/0.jpg',
  'Kneeling Cable Oblique Crunch': 'Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists/0.jpg',
  'Kneeling Cable Triceps Extension': 'Kneeling_Cable_Triceps_Extension/0.jpg',
  'Kneeling Single-Arm High Cable Row': 'Kneeling_Single-Arm_High_Pulley_Row/0.jpg',
  'Landmine Rotation': 'Landmine_180s/0.jpg',
  'Lat Pulldown': 'Wide-Grip_Lat_Pulldown/0.jpg',
  'Leg Extension': 'Leg_Extensions/0.jpg',
  'Leg Press': 'Leg_Press/0.jpg',
  'Leg Press Calf Raise': 'Calf_Press_On_The_Leg_Press_Machine/0.jpg',
  'Low-to-High Cable Fly': 'Low_Cable_Crossover/0.jpg',
  'Lying Dumbbell Tricep Extension': 'Lying_Dumbbell_Tricep_Extension/0.jpg',
  'Lying Leg Curl': 'Lying_Leg_Curls/0.jpg',
  'Lying Leg Raise': 'Flat_Bench_Lying_Leg_Raise/0.jpg',
  'Machine Bicep Curl': 'Machine_Bicep_Curl/0.jpg',
  'Machine Chest Press': 'Leverage_Chest_Press/0.jpg',
  'Machine High Row': 'Leverage_High_Row/0.jpg',
  'Machine Incline Chest Press': 'Leverage_Incline_Chest_Press/0.jpg',
  'Machine Preacher Curl': 'Machine_Preacher_Curls/0.jpg',
  'Machine Row': 'Leverage_Iso_Row/0.jpg',
  'Machine Shoulder Press': 'Machine_Shoulder_Military_Press/0.jpg',
  'Medicine Ball Slam': 'Overhead_Slam/0.jpg',
  'Mountain Climber': 'Mountain_Climbers/0.jpg',
  'Muscle-Up': 'Muscle_Up/0.jpg',
  'Narrow-Stance Leg Press': 'Narrow_Stance_Leg_Press/0.jpg',
  'Oblique Crunch': 'Oblique_Crunches/0.jpg',
  'One-Arm Push-up': 'Single-Arm_Push-Up/0.jpg',
  'Outdoor Cycling': 'Bicycling/0.jpg',
  'Overhead Barbell Press': 'Standing_Military_Press/0.jpg',
  'Overhead Cable Curl': 'Overhead_Cable_Curl/0.jpg',
  'Overhead Cable Extension': 'Cable_Rope_Overhead_Triceps_Extension/0.jpg',
  'Overhead Tricep Extension': 'Standing_Overhead_Barbell_Triceps_Extension/0.jpg',
  'Pallof Press': 'Pallof_Press/0.jpg',
  'Pec Deck Fly': 'Butterfly/0.jpg',
  'Pistol Squat': 'Kettlebell_Pistol_Squat/0.jpg',
  'Plank': 'Plank/0.jpg',
  'Plate Front Raise': 'Front_Plate_Raise/0.jpg',
  'Plate Pinch': 'Plate_Pinch/0.jpg',
  'Power Clean': 'Power_Clean/0.jpg',
  'Preacher Curl': 'Preacher_Curl/0.jpg',
  'Preacher Hammer Curl': 'Preacher_Hammer_Dumbbell_Curl/0.jpg',
  'Pull-up': 'Pullups/0.jpg',
  'Push Press': 'Push_Press/0.jpg',
  'Push-up': 'Pushups/0.jpg',
  'Push-up to Side Plank': 'Push_Up_to_Side_Plank/0.jpg',
  'Rack Pull': 'Rack_Pulls/0.jpg',
  'Rear Delt Row': 'Barbell_Rear_Delt_Row/0.jpg',
  'Renegade Row': 'Alternating_Renegade_Row/0.jpg',
  'Reverse Crunch': 'Reverse_Crunch/0.jpg',
  'Reverse Curl': 'Reverse_Barbell_Curl/0.jpg',
  'Reverse Hyperextension': 'Reverse_Hyperextension/0.jpg',
  'Reverse Pec Deck': 'Reverse_Machine_Flyes/0.jpg',
  'Reverse Preacher Curl': 'Reverse_Barbell_Preacher_Curls/0.jpg',
  'Reverse-Grip Barbell Row': 'Reverse_Grip_Bent-Over_Rows/0.jpg',
  'Reverse-Grip Lat Pulldown': 'Underhand_Cable_Pulldowns/0.jpg',
  'Reverse-Grip Tricep Pushdown': 'Reverse_Grip_Triceps_Pushdown/0.jpg',
  'Ring Dip': 'Ring_Dips/0.jpg',
  'Romanian Deadlift': 'Romanian_Deadlift/0.jpg',
  'Rope Hammer Curl': 'Cable_Hammer_Curls_-_Rope_Attachment/0.jpg',
  'Rope Pushdown': 'Triceps_Pushdown_-_Rope_Attachment/0.jpg',
  'Rope Tricep Pushdown': 'Triceps_Pushdown_-_Rope_Attachment/0.jpg',
  'Rowing Machine': 'Rowing_Stationary/0.jpg',
  'Russian Twist': 'Russian_Twist/0.jpg',
  'Scissor Kicks': 'Scissor_Kick/0.jpg',
  'Seated Cable Row': 'Seated_Cable_Rows/0.jpg',
  'Seated Cable Shoulder Press': 'Seated_Cable_Shoulder_Press/0.jpg',
  'Seated Calf Raise': 'Seated_Calf_Raise/0.jpg',
  'Seated Dumbbell Curl': 'Seated_Dumbbell_Curl/0.jpg',
  'Seated Dumbbell Lateral Raise': 'Seated_Side_Lateral_Raise/0.jpg',
  'Seated Dumbbell Shoulder Press': 'Dumbbell_Shoulder_Press/0.jpg',
  'Seated Good Morning': 'Seated_Good_Mornings/0.jpg',
  'Seated Knee Tuck': 'Leg_Pull-In/0.jpg',
  'Seated Leg Curl': 'Seated_Leg_Curl/0.jpg',
  'Seated Rear Delt Raise': 'Seated_Bent-Over_Rear_Delt_Raise/0.jpg',
  'Side Bend': 'Dumbbell_Side_Bend/0.jpg',
  'Side Plank': 'Side_Bridge/0.jpg',
  'Side Plank (Other Side)': 'Side_Bridge/0.jpg',
  'Single-Arm Cable Crossover': 'Single-Arm_Cable_Crossover/0.jpg',
  'Single-Arm Cable Curl': 'Standing_One-Arm_Cable_Curl/0.jpg',
  'Single-Arm Cable Overhead Extension': 'Standing_Low-Pulley_One-Arm_Triceps_Extension/0.jpg',
  'Single-Arm Cable Pushdown': 'Cable_One_Arm_Tricep_Extension/0.jpg',
  'Single-Arm Dumbbell Bench Press': 'One_Arm_Dumbbell_Bench_Press/0.jpg',
  'Single-Arm Dumbbell Kickback': 'Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension/0.jpg',
  'Single-Arm Dumbbell Lateral Raise': 'One-Arm_Side_Laterals/0.jpg',
  'Single-Arm Dumbbell Row': 'One-Arm_Dumbbell_Row/0.jpg',
  'Single-Arm Dumbbell Shoulder Press': 'Dumbbell_One-Arm_Shoulder_Press/0.jpg',
  'Single-Arm Dumbbell Upright Row': 'Dumbbell_One-Arm_Upright_Row/0.jpg',
  'Single-Arm Incline Lateral Raise': 'One-Arm_Incline_Lateral_Raise/0.jpg',
  'Single-Arm Kettlebell Row': 'One-Arm_Kettlebell_Row/0.jpg',
  'Single-Arm Kettlebell Swing': 'One-Arm_Kettlebell_Swings/0.jpg',
  'Single-Arm Landmine Row': 'One-Arm_Long_Bar_Row/0.jpg',
  'Single-Arm Lat Pulldown': 'One_Arm_Lat_Pulldown/0.jpg',
  'Single-Arm Lying Dumbbell Extension': 'One_Arm_Supinated_Dumbbell_Triceps_Extension/0.jpg',
  'Single-Arm Overhead Dumbbell Extension': 'Standing_One-Arm_Dumbbell_Triceps_Extension/0.jpg',
  'Single-Arm Preacher Curl': 'One_Arm_Dumbbell_Preacher_Curl/0.jpg',
  'Single-Arm Seated Cable Row': 'Seated_One-arm_Cable_Pulley_Rows/0.jpg',
  'Single-Leg Glute Bridge': 'Single_Leg_Glute_Bridge/0.jpg',
  'Single-Leg Leg Extension': 'Single-Leg_Leg_Extension/0.jpg',
  'Sit-Up': 'Sit-Up/0.jpg',
  'Skull Crusher': 'Band_Skull_Crusher/0.jpg',
  'Smith Machine Bench Press': 'Smith_Machine_Bench_Press/0.jpg',
  'Smith Machine Calf Raise': 'Smith_Machine_Calf_Raise/0.jpg',
  'Smith Machine Close-Grip Bench Press': 'Smith_Machine_Close-Grip_Bench_Press/0.jpg',
  'Smith Machine Incline Press': 'Smith_Machine_Incline_Bench_Press/0.jpg',
  'Smith Machine Shoulder Press': 'Smith_Machine_Overhead_Shoulder_Press/0.jpg',
  'Smith Machine Squat': 'Smith_Machine_Squat/0.jpg',
  'Smith Machine Upright Row': 'Smith_Machine_Upright_Row/0.jpg',
  'Spider Curl': 'Spider_Curl/0.jpg',
  'Standing Alternating Dumbbell Press': 'Standing_Alternating_Dumbbell_Press/0.jpg',
  'Standing Calf Raise': 'Standing_Calf_Raises/0.jpg',
  'Standing Leg Curl': 'Standing_Leg_Curl/0.jpg',
  'Stationary Bike': 'Bicycling_Stationary/0.jpg',
  'Step-Up': 'Dumbbell_Step_Ups/0.jpg',
  'Step-up': 'Dumbbell_Step_Ups/0.jpg',
  'Stiff-Leg Deadlift': 'Stiff-Legged_Barbell_Deadlift/0.jpg',
  'Straight-Arm Pulldown': 'Straight-Arm_Pulldown/0.jpg',
  'Sumo Deadlift': 'Sumo_Deadlift/0.jpg',
  'Sumo Squat': 'Plie_Dumbbell_Squat/0.jpg',
  'Superman': 'Superman/0.jpg',
  'Svend Press': 'Svend_Press/0.jpg',
  'T-Bar Row': 'Lying_T-Bar_Row/0.jpg',
  'TRX Row': 'Suspended_Row/0.jpg',
  'Tate Press': 'Tate_Press/0.jpg',
  'Trap Bar Deadlift': 'Trap_Bar_Deadlift/0.jpg',
  'Treadmill Run': 'Running_Treadmill/0.jpg',
  'Treadmill Walk': 'Walking_Treadmill/0.jpg',
  'Turkish Get-Up': 'Kettlebell_Turkish_Get-Up_Squat_style/0.jpg',
  'Upright Row': 'Standing_Dumbbell_Upright_Row/0.jpg',
  'V-Bar Pushdown': 'Triceps_Pushdown_-_V-Bar_Attachment/0.jpg',
  'Walking Lunge': 'Barbell_Walking_Lunge/0.jpg',
  'Wide-Grip Barbell Curl': 'Wide-Grip_Standing_Barbell_Curl/0.jpg',
  'Wide-Grip Pull-Up': 'Pullups/0.jpg',
  'Wrist Curl': 'Cable_Wrist_Curl/0.jpg',
  'Wrist Roller': 'Wrist_Roller/0.jpg',
  'Zercher Squat': 'Zercher_Squats/0.jpg',
  'Zottman Curl': 'Zottman_Curl/0.jpg',
};

/**
 * Exercises with no photo of their own, shown a close variant's instead: the folder of the nearest
 * exercise in the same source (a regular push-up for the diamond push-up, a treadmill run for the
 * outdoor one). Added 2026-11-27 at the owner's request to cover the whole catalogue, after the
 * strict rule above had left 105 without a photo.
 *
 * The exercise guide labels these as a similar exercise and shows no steps for them: the
 * variant's steps would describe a different lift. Kept apart from the map above so nothing
 * that trusts an exact match (the steps, the dataset's names) ever picks one of these up.
 * Seven exercises have no close variant at all and keep the muscle map.
 */
const SIMILAR_IMAGE_FOLDERS: Readonly<Record<string, string>> = {
  'Alternating Toe Touch': 'Toe_Touchers',
  'Assault Bike': 'Bicycling_Stationary',
  'Band Chest Press': 'Cable_Chest_Press',
  'Band Curl': 'Dumbbell_Bicep_Curl',
  'Band Face Pull': 'Face_Pull',
  'Band Pulldown': 'Wide-Grip_Lat_Pulldown',
  'Band Row': 'Seated_Cable_Rows',
  'Banded Back Extension': 'Hyperextensions_Back_Extensions',
  'Banded Hip Abduction': 'Thigh_Abductor',
  'Banded Lateral Walk': 'Monster_Walk',
  'Bayesian Cable Curl': 'Standing_Biceps_Cable_Curl',
  'Behind-the-Back Cable Raise': 'Cable_Seated_Lateral_Raise',
  'Belt Squat': 'Weighted_Squat',
  'Bent-Knee Calf Raise': 'Seated_Calf_Raise',
  'Bent-Over Dumbbell Rear Delt Raise': 'Seated_Bent-Over_Rear_Delt_Raise',
  'Bent-Over Reverse Fly': 'Reverse_Flyes',
  'Bird Dog Row': 'One-Arm_Dumbbell_Row',
  'Bodyweight Calf Raise': 'Standing_Calf_Raises',
  'Bodyweight Lunge': 'Bodyweight_Walking_Lunge',
  'Bulgarian Split Squat': 'Split_Squat_with_Dumbbells',
  'Cable Chest Fly': 'Cable_Crossover',
  'Cable Hip Abduction': 'Thigh_Abductor',
  'Cable Y Raise': 'Front_Cable_Raise',
  'Cable Y-Raise': 'Front_Cable_Raise',
  'Chest-Supported Row': 'Dumbbell_Incline_Row',
  'Copenhagen Adduction': 'Thigh_Adductor',
  'Copenhagen Plank': 'Side_Bridge',
  'Cyclist Squat': 'Barbell_Squat',
  'Dead Hang': 'One_Handed_Hang',
  'Deficit Push-Up': 'Pushups',
  'Diamond Push-up': 'Pushups',
  'Dumbbell Rear Delt Row': 'Barbell_Rear_Delt_Row',
  'Dumbbell Romanian Deadlift': 'Stiff-Legged_Dumbbell_Deadlift',
  'EZ Bar Preacher Curl': 'Preacher_Curl',
  'Farmer Walk on Toes': 'Farmers_Walk',
  'Frog Pump': 'Barbell_Glute_Bridge',
  'Hack Squat Calf Raise': 'Standing_Calf_Raises',
  'Hanging Knee Raise': 'Hanging_Leg_Raise',
  'Hanging Oblique Raise': 'Hanging_Leg_Raise',
  'High-to-Low Cable Fly': 'Cable_Crossover',
  'Hike': 'Walking_Treadmill',
  'Incline Bench Overhead Cable Curl': 'Overhead_Cable_Curl',
  'Incline Rear Delt Raise': 'Lying_Rear_Delt_Raise',
  'Incline Walk': 'Walking_Treadmill',
  'Jefferson Curl': 'Stiff-Legged_Dumbbell_Deadlift',
  'Jump Rope Calf Bounce': 'Rope_Jumping',
  'Jumping Jacks': 'Star_Jump',
  'Kettlebell Swing': 'One-Arm_Kettlebell_Swings',
  'Kneeling Lat Pulldown': 'Wide-Grip_Lat_Pulldown',
  'Kroc Row': 'One-Arm_Dumbbell_Row',
  'Landmine Press': 'Landmine_Linear_Jammer',
  'Lean-Away Lateral Raise': 'Side_Lateral_Raise',
  'Machine Hip Thrust': 'Barbell_Hip_Thrust',
  'Machine Lateral Raise': 'Side_Lateral_Raise',
  'Lying Incline Machine Press': 'Leverage_Incline_Chest_Press',
  'Machine Pullover': 'Straight-Arm_Dumbbell_Pullover',
  'Meadows Row': 'One-Arm_Long_Bar_Row',
  'Neutral-Grip Pull-Up': 'V-Bar_Pullup',
  'Neutral-Grip Pull-up': 'V-Bar_Pullup',
  'Nordic Hamstring Curl': 'Natural_Glute_Ham_Raise',
  'Outdoor Run': 'Running_Treadmill',
  'Overhead Shrug': 'Barbell_Shrug',
  'Pause Squat': 'Barbell_Squat',
  'Pendlay Row': 'Bent_Over_Barbell_Row',
  'Pike Push-up': 'Handstand_Push-Ups',
  'Plate Pinch Carry': 'Plate_Pinch',
  'Prone Y Raise': 'Lying_Rear_Delt_Raise',
  'Prone Y-Raise': 'Lying_Rear_Delt_Raise',
  'Reverse Lunge': 'Dumbbell_Rear_Lunge',
  'Reverse Wrist Curl': 'Palms-Down_Wrist_Curl_Over_A_Bench',
  'Ring Push-up': 'Suspended_Push-Up',
  'Ring Row': 'Suspended_Row',
  'Ruck March': 'Walking_Treadmill',
  'Seal Row': 'Lying_Cambered_Barbell_Row',
  'Side-Lying Leg Raise': 'Side_Leg_Raises',
  'Single-Leg Calf Raise': 'Calf_Raise_On_A_Dumbbell',
  'Single-Leg Hip Thrust': 'Single_Leg_Glute_Bridge',
  'Single-Leg Leg Press': 'Leg_Press',
  'Single-Leg Romanian Deadlift': 'Romanian_Deadlift',
  'Sissy Squat': 'Weighted_Sissy_Squat',
  'Suitcase Carry': 'Farmers_Walk',
  'Tibialis Raise': 'Smith_Machine_Reverse_Calf_Raises',
  'Toes to Bar': 'Hanging_Leg_Raise',
  'Towel Pull-Up Hang': 'One_Handed_Hang',
  'Trap Bar Shrug': 'Barbell_Shrug',
  'V-Up': 'Jackknife_Sit-Up',
  'Walk': 'Walking_Treadmill',
  'Weighted Calf Raise': 'Standing_Dumbbell_Calf_Raise',
  'Weighted Sit-Up': 'Sit-Up',
  'Wide-Stance Leg Press': 'Leg_Press',
  'Z Press': 'Seated_Barbell_Military_Press',
};

/** The folder the exercise's photos come from: its own, or a close variant's. */
function photoFolder(exerciseKey: string): string | null {
  const path = EXERCISE_IMAGE_PATHS[exerciseKey];
  if (path) return path.slice(0, path.lastIndexOf('/'));
  return SIMILAR_IMAGE_FOLDERS[exerciseKey] ?? null;
}

/** Absolute URL of a photo for this exercise, or null when none could be matched. */
export function exerciseImageUrl(exerciseKey: string): string | null {
  const path = EXERCISE_IMAGE_PATHS[exerciseKey];
  if (path) return `${IMAGE_BASE}/${path}`;
  const similar = SIMILAR_IMAGE_FOLDERS[exerciseKey];
  return similar ? `${IMAGE_BASE}/${similar}/0.jpg` : null;
}

/** Whether the photo shown is a close variant's rather than this exercise's own. */
export function isSimilarImage(exerciseKey: string): boolean {
  return !(exerciseKey in EXERCISE_IMAGE_PATHS) && exerciseKey in SIMILAR_IMAGE_FOLDERS;
}

/**
 * Both photos of the exercise, start position then end position, or [] when none was matched.
 *
 * Every folder in the source holds the same pair, 0.jpg and 1.jpg; shown one after the other they
 * read as the movement itself, which is what the exercise screen uses in place of a video.
 */
export function exerciseImageFrames(exerciseKey: string): readonly string[] {
  const folder = photoFolder(exerciseKey);
  return folder ? [`${IMAGE_BASE}/${folder}/0.jpg`, `${IMAGE_BASE}/${folder}/1.jpg`] : [];
}

/**
 * The source folder (= free-exercise-db id) of the exercise's own photo, or null. Never a
 * variant's: this is what the steps and the dataset's names are matched by.
 */
export function exerciseImageFolder(exerciseKey: string): string | null {
  const path = EXERCISE_IMAGE_PATHS[exerciseKey];
  return path ? path.slice(0, path.lastIndexOf('/')) : null;
}

/** Whether a photo exists, without building the URL. */
export function hasExerciseImage(exerciseKey: string): boolean {
  return exerciseKey in EXERCISE_IMAGE_PATHS || exerciseKey in SIMILAR_IMAGE_FOLDERS;
}

/**
 * Every catalogue key this map claims to cover. Exported so a test can prove none of them has
 * been renamed out from under it — a stale key fails silently, dropping the photo with no
 * error to notice.
 */
export const EXERCISE_IMAGE_KEYS: readonly string[] = Object.keys(EXERCISE_IMAGE_PATHS);

/** Every catalogue key shown a variant's photo, for the same drift check. */
export const SIMILAR_IMAGE_KEYS: readonly string[] = Object.keys(SIMILAR_IMAGE_FOLDERS);
