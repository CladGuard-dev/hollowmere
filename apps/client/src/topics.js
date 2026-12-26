// What Elder Mabry and the innkeepers will talk about when asked. Every answer is written here, by hand:
// there is no AI and nothing is typed. Words only; nothing here gives or takes anything.
// The repository and the page are public and these show before the last quest is done, so no answer says why
// names are being lost, or names what is writing them down.

/** The inn of each settlement, in its keeper's words. */
export const TOWNS = {
  Hollowmere: 'Small, muddy and ours. The well is good, the roof mostly holds, and Mabry still pays for his drink by talking.',
  Aldermere: 'A city. Everyone here is from somewhere else and owes money in both places. Keep your purse inside your shirt.',
  Kestrelgate: 'Walls first, people second. The gate shuts at dusk and it has never once opened for a sad story.',
  Varnholt: 'Varnholt sells anything and asks nothing. That is lovely until it is your own cart they are selling.',
  Brackenford: 'A ford, a mill and a great many opinions. The water rose twice this year. Nobody had upset it that we know of.',
  Duskwater: 'The fishing is fine. We just do not fish after the light goes, and we do not explain that to visitors.',
  Embervale: 'Named for the fires, when there was something to name. We have kept the word. It is cheaper than wood.',
  Stonereach: 'Quarry folk. Hard hands, short speeches, and a dust in the lungs that gets us all in the end.',
  Thistlecombe: 'Good barley, bad luck. The Reeve counts the sacks twice and still comes up short.',
  Fernwick: 'Damp. The beds are damp, the bread is damp, and my late husband was damp. You get used to it.',
  Mossbank: 'Quiet. A man shouted here once and we are still discussing it.',
  Reedholm: 'We cut reed and mind our own business. The second is harder than it sounds, with walls made of the first.',
  Cinderlea: 'The burners work all night. If you smell smoke, go back to sleep. If you stop smelling it, get up.',
  Owlbrook: 'The owls came back before the swallows did. My mother would have had something to say about that.',
  Larkhollow: 'Pretty in summer. You have not come in summer.',
  Gorsefield: 'Sheep, gorse and wind. Count the first, avoid the second, and lean into the third.',
  Pebblecross: 'A green, a crossroads and a bell. We are not ringing the bell at present.',
  Wyndle: 'End of the road. Most who arrive here meant to be somewhere else, and stay out of embarrassment.',
};

/**
 * "What should I do next?", as each of them would say it: [Mabry, an innkeeper] for every step of the story, by
 * the step's own words. {reeve} is the town whose Reeve the story uses, {captain} the Captain's city and
 * {warden} the way to Warden's Hollow.
 */
export const DIRECTIONS = {
  'Talk to Wren the Guide': [
    'Find Wren, here in the village. She will see you do not starve before the week is out.',
    'Go and find Wren. She takes in strays and teaches them which end of an axe to hold.'],
  'Chop 3 ash logs': [
    'Take your axe to the ash trees round the village. Three logs will do to begin.',
    'Ash trees, just past the houses. Bring your axe and cut yourself three logs.'],
  'Light a fire': [
    'Now burn one. Open your pack, set a log alight, and stand close while you can.',
    'Set one of those logs alight from your pack. You will want to cook on it.'],
  'Catch 2 minnows': [
    'Take your net to where the minnows stir the water. Two will do.',
    'Down to the water with your net. Two minnows, and mind the mud.'],
  'Cook a minnow': [
    'Put a minnow over a fire. Burn it if you must. We have all eaten worse.',
    'Cook one of them on a fire. Raw minnow has put better folk than you to bed.'],
  'Ask Brannoc the Smith about mining': [
    'Go and see Brannoc at the smithy. Short on manners, long on good advice about rock.',
    'Brannoc, at the smithy. Ask him about ore and let him grumble.'],
  'Mine 2 tin ore': [
    'Swing your pick at the tin outside the village until you have two good lumps.',
    'Tin, in the rocks just outside. Take your pick and bring two pieces.'],
  'Smelt a tin bar': [
    'Feed your ore to the furnace and take out a bar.',
    'The furnace will turn that ore into a bar. Keep your eyebrows back.'],
  'Forge a tin dagger': [
    'To the anvil. Beat that bar into a dagger. It will be ugly, and it will be yours.',
    'Hammer the bar out on the anvil. A poor dagger beats a brave face.'],
  'Report back to Wren': [
    'Go back to Wren and show her you still have all your fingers.',
    'Wren will want to see you. Go and let her be pleased, it is rare.'],
  'Speak to Elder Mabry': [
    'You have found me. Pull up a stool and let an old man tell it.',
    'Old Mabry has been asking after you. You will find him by his books, pretending not to wait.'],
  'Bring Elder Mabry 3 cooked pike': [
    'Three pike, cooked. You want a rod from the trader, and Fishing and Cooking at seven. Minnows will get you there.',
    'Mabry wants three cooked pike. Buy a rod off the trader, and work up on minnows until you can land one.'],
  'Ask Elder Mabry about the hearth': [
    'Sit with me again. There is a thing about our hearth you should hear.',
    'Go back to Mabry. He has something to say about the hearth, and he will not say it to me.'],
  'Collect 4 thornwolf pelts': [
    'Hunt thornwolves along the roads until you have four pelts. Go armed, and go fed.',
    'Four thornwolf pelts. They prowl the roads. Take food, and do not let them get round behind you.'],
  'Bring the pelts to a Reeve': [
    'Carry those pelts to the Reeve in {reeve}. Stay on the road and do not dawdle.',
    'The Reeve in {reeve} is who you want. Put the pelts on his table and let them do the talking.'],
  'Meet a Captain in the city': [
    'The Captain in {captain} is hunting the thing that robbed us. Go and stand where you can be seen.',
    'There is a Captain in {captain} looking for people who can fight. Tell them who sent you.'],
  'Defeat the Stone Warden': [
    'Warden’s Hollow, far to the {warden}. Bank what you cannot lose, take cooked food, and bring our ember home.',
    'The Stone Warden waits to the {warden}, in the Deepwild. People up there will rob you. Carry nothing you would weep for.'],
  'Return to Elder Mabry': [
    'You are here. Well? Let me see what you carried home.',
    'Get yourself to Mabry. An old man has waited long enough.'],
};
const AFTER = [
  'The hearth is lit, so the road is yours. Half of Wyrdmere has work left undone. Your Journal keeps the list, under Quests.',
  'Whatever you like. There is work going all over: your Journal has it under Quests.'];

const deeds = (n) => (n >= 40 ? 'They say your name before you are through the door, and some of them stand up.'
  : n >= 10 ? 'You are the one who finishes things. I have heard it from three tables, and one of them was sober.'
  : n >= 1 ? 'Someone said you did right by a neighbour. It is a start. People here remember the other kind for longer.'
  : 'Nothing yet. That is not the worst thing to have said about you.');

/**
 * The topics open to someone right now. `ctx`: chapter (1 to 3, the story's), done (the story), next (what the
 * story wants), quests (how many are finished), reeve, captain, warden (see DIRECTIONS), and for an inn: town,
 * city, way.
 */
export function topicsFor(who, ctx) {
  const { chapter = 1, done = false, next = '', quests = 0, reeve = 'the next town', captain = 'the city', warden = 'north' } = ctx;
  const out = [], add = (key, title, answer) => out.push({ key, title, answer });
  const voice = who === 'elder' ? 0 : 1;
  const line = done ? AFTER[voice] : DIRECTIONS[next]?.[voice] ?? ['Finish what you have started, then come and sit with me.', 'Finish what you are about first. Then we will talk.'][voice];
  const todo = line.replaceAll('{reeve}', reeve).replaceAll('{captain}', captain).replaceAll('{warden}', warden);
  if (who === 'elder') {
    add('next', 'What should I do next?', todo);
    add('village', 'Hollowmere', 'I was born two doors down and I have not managed to get further. The well, the range, the anvil. A body can live on that, if nobody comes to take it.');
    if (done) add('hearth', 'The hearth', 'Burning. I get up in the night to look at it, like a fool with a new child.');
    else if (chapter >= 2) add('hearth', 'The cold hearth', 'It was never just for warmth. People sat at it and said who had died and who was born, and it stayed said. Since it went out, things slide.');
    if (!done && chapter >= 3) add('warden', 'The Stone Warden', 'It does not hate you. I doubt it notices you. That is the only good news, so watch its arms and move your feet when it draws back.');
    if (done) add('names', 'The names you keep losing', 'The baker’s girl. My own wife’s sister. I have the faces and nothing to call them by. Ask about, out there. Gently: people are frightened of finding it in themselves.');
    add('me', 'What do they say about me?', deeds(quests));
  } else {
    const { town = '', city = '', way = '' } = ctx;
    add('next', 'What should I do next?', todo);
    if (TOWNS[town]) add('town', 'This place', TOWNS[town]);
    if (city) add('road', 'The road', `${city === town ? 'You are in the city already. There is a bank, a smithy and more shops than sense.' : `For a bank and proper shops, ${city}, to the ${way}.`} Stay on the cobbles after dark. What lives off them does not care how far you have come.`);
    if (done) add('names', 'Names', 'I called my own cook "you" for a week. She did not correct me. I do not think she could.');
    else if (chapter >= 2) add('hearth', 'The cold hearths', town === 'Hollowmere' ? 'You have seen ours. Mabry pokes at it every morning, as if it might be shy.' : 'My kitchen fire I can keep. The town’s own hearth went grey and will not take a flame. We have stopped trying where people can see.');
    add('me', 'What do they say about me?', deeds(quests));
  }
  return out;
}
