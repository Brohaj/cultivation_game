const schools = ['jade_purity', 'crimson_flame', 'moon_lake', 'abyss_cult', 'hidden_hermit'];
const bodies = ['merchant_son', 'wanderer_disciple', 'wandering_warrior', 'fortune_child', 'spring'];
const search = [
  ['alchemist_heir', 12],
  ['dao_hermit', 12],
  ['demon_heir', 12],
  ['sect_genius', 12],
  ['merchant_son', 10],
  ['merchant_son', 16],
  ['wandering_warrior', 16],
  ['merchant_son', 12, 'trust'],
  ['wandering_warrior', 12, 'trust'],
  ['fortune_child', 8],
];
// Парная проверка вклада вознесений. Номера стратегии и школы, seed 1–20.
const controls = ['4-2', '5-2', '4-4', '5-4', '5-3', '6-0', '8-2', '9-3', '0-0', '7-2'];
function controlSeeds(id, school) {
  // Две аномалии у Воина без Круга перепроверяем на независимых seed 21–100.
  if (id === 4 && (school === 2 || school === 4)) return 100;
  return controls.includes(id + '-' + school) ? 20 : 0;
}
module.exports = { schools, bodies, search, controlSeeds };
