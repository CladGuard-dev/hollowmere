/* What a guard says as you pass: the first thing about you worth a remark, else talk of the watch. */
const WATCH = ['Move along.', 'Keep to the lit road.', 'Quiet night. I do not trust it.', 'Mind the wagon.', 'Cold on the hills. Take a fire with you.'];
const SAY = [
  [(f) => f.cape, ['The Chronicle cape. Saints. Go through.', 'I have only heard of that cape.']],
  [(f) => f.god, ['Those colours start fights down below.', 'Sworn to one of the three, are you? Keep it off my street.']],
  [(f) => f.renown >= 200, ['I know the name. It is an honour.', 'They tell your deeds at the inn.']],
  [(f) => f.voidalloy, ['Voidalloy. Do not stand near my brazier in that.', 'That metal drinks the lamplight.']],
  [(f) => f.alert, ['Watch is doubled. Keep your blade loose.', 'Alert is up. Good hunting out there.']],
  [(f) => f.renown >= 50, ['Heard you have been busy. Good.', 'Folk speak well of you.']],
  [(f) => f.dark, ['No lantern? The Deepwild will have you.']],
  [(f) => f.renown < 10 && f.level < 20, ['New here? The journal knows where to go.', 'Stay by the town until you have found your feet.']],
  [(f) => f.level >= 40, ['You have seen some fighting. Keep it outside the walls.', 'You look able. The road could use you.']],
];
export function barkFor(facts, n) {
  const fit = SAY.filter(([when]) => when(facts));
  // one time in four the watch just talks
  const lines = fit.length && n % 4 ? fit[0][1] : WATCH;
  return lines[((n % lines.length) + lines.length) % lines.length];
}
