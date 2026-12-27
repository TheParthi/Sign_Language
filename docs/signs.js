// What each sign looks like. Descriptions are for a right-handed signer; left-handed signers swap hands.
export const LETTERS = {
  A: ['Fist, thumb against the side', 'easy'], B: ['Fingers together, thumb across the palm', 'easy'], C: ['Hand curved like a C', 'easy'], D: ['Index up, the rest touch the thumb', 'medium'],
  E: ['Fingers curled onto the thumb', 'easy'], F: ['Index and thumb touch, three fingers up', 'medium'], G: ['Index and thumb point sideways', 'easy'], H: ['Two fingers point sideways', 'medium'],
  I: ['Little finger up', 'easy'], J: ['Little finger up, then draw a J', 'hard'], K: ['Two fingers up, thumb between them', 'hard'], L: ['Index up, thumb out', 'easy'], M: ['Three fingers over the thumb', 'medium'],
  N: ['Two fingers over the thumb', 'medium'], O: ['Fingertips meet the thumb', 'easy'], P: ['A K pointing down', 'hard'], Q: ['A G pointing down', 'hard'], R: ['Index and middle crossed', 'medium'],
  S: ['Fist, thumb across the front', 'easy'], T: ['Thumb between index and middle', 'medium'], U: ['Two fingers up, together', 'easy'], V: ['Two fingers up, apart', 'easy'], W: ['Three fingers up', 'easy'],
  X: ['Index bent like a hook', 'medium'], Y: ['Thumb and little finger out', 'easy'], Z: ['Index draws a Z in the air', 'hard'],
};
export const NUMBERS = {
  0: 'Fingertips meet the thumb, like O', 1: 'Index finger up', 2: 'Index and middle up, apart', 3: 'Thumb, index and middle out', 4: 'Four fingers up, thumb folded in', 5: 'All five fingers spread',
  6: 'Thumb touches the little finger', 7: 'Thumb touches the ring finger', 8: 'Thumb touches the middle finger', 9: 'Thumb touches the index finger', 10: 'Thumb up, with a small shake',
};
// word: [group, hand shape to start from, how to move]
export const WORDS = {
  Hello: ['greetings', 'FLAT', 'Flat hand at your forehead, then move it out, like a salute'],
  Goodbye: ['greetings', '5', 'Open hand, palm out. Wave by folding the fingers down and up'],
  Please: ['greetings', 'FLAT', 'Flat hand on your chest, rub in a circle'],
  'Thank you': ['greetings', 'FLAT', 'Fingertips at your chin, then bring the hand forward and down'],
  Sorry: ['greetings', 'A', 'Fist on your chest, rub in a circle'],
  Yes: ['greetings', 'S', 'Nod your fist up and down at the wrist'],
  No: ['greetings', 'U', 'Tap your index and middle fingers onto your thumb'],
  Who: ['questions', 'L', 'Thumb on your chin, bend the index finger twice'],
  What: ['questions', '5', 'Both hands open, palms up, shake them slightly side to side'],
  Where: ['questions', '1', 'Index finger up, wag it side to side'],
  When: ['questions', '1', 'Circle one index finger around the other, then touch the tips'],
  Why: ['questions', 'Y', 'Touch your forehead with flat fingers, then pull away into this Y shape'],
  How: ['questions', 'FLAT', 'Bend both hands, knuckles together, then roll them up until the palms face you'],
  Help: ['everyday', '10', 'Thumb-up fist on your other flat palm, lift both hands together'],
  Eat: ['everyday', 'O', 'Fingertips together, tap them to your lips'],
  Drink: ['everyday', 'C', 'C hand at your mouth, tip it as if drinking'],
  Want: ['everyday', '5', 'Both palms up with bent fingers, pull them toward you'],
  Need: ['everyday', 'X', 'Hooked index finger, bend the wrist down twice'],
  Good: ['everyday', 'FLAT', 'Fingertips at your chin, then lower the hand onto your other palm'],
  Bad: ['everyday', 'FLAT', 'Fingertips at your chin, then turn the hand over and down'],
  More: ['everyday', 'O', 'Fingertips together on both hands, tap the two hands together'],
  Go: ['everyday', '1', 'Both index fingers up, tip them forward'],
  Stop: ['everyday', 'FLAT', 'Bring the edge of one flat hand down onto your other palm'],
  'I love you': ['everyday', 'ILY', 'Thumb, index and little finger out, palm forward. Hold it still'],
};
