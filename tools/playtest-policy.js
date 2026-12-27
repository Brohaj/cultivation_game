// Условия эксперимента отделены от игровых правил и действий бота.
const DEFAULT_TECHNIQUES = [
    'six_paths_breathing', 'body_fortune_star', 'body_dao_insight', 'body_golden_sutra',
    'wood_rejuvenation', 'moon_elixir_body', 'ninth_flame', 'jade_meditation', 'void_perception',
    'sword_of_ten_thousand', 'jade_barrier', 'basic_breathing', 'iron_body',
];
const DEFAULTS = {
    name: 'adaptive', mode: 'adaptive', techniques: DEFAULT_TECHNIQUES,
    maxSlots: null, buySlots: true, ascendBodies: true, ascendTechniques: true,
    artifactSets: false, artifactForge: false, artifactFusion: false, formations: null, sectDefense: false,
    demonPolicy: 'always', soulPath: 'fast', prepareHidden: true,
    bodies: ['fortune_child', 'dao_hermit', 'merchant_son', 'peasant'],
    // Повтор — попытка купить ещё один уровень из оставшейся кармы.
    karma: ['wealth', 'pathMemory', 'techSlots', 'artifactMemory', 'memory', 'enlightenment',
        'enlightenment', 'memory', 'techSlots', 'artifactMemory', 'pastLifeBook', 'memory',
        'talent', 'enlightenment', 'enlightenment'],
    karmaChoices: {},
    inherit: DEFAULT_TECHNIQUES, route: 'dao', sect: null, farm: true
};

function catalog(ctx) {
    return JSON.parse(ctx.run(`JSON.stringify({
        techniques: [...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)].map(t => ({id:t.id, name:t.name})),
        bodies: REBIRTH_BODIES.map(b => ({id:b.id, name:b.name})),
        karma: KARMA_UPGRADES.map(u => ({id:u.id, name:u.name})),
        sects: SECTS.map(s => ({id:s.id, name:s.name})),
        formations: CULT_FORMATIONS.map(f => ({id:f.id, name:f.name})),
        maxSlots: BASE_TECH_SLOTS + KARMA_UPGRADES.find(u => u.id === 'techSlots').maxLevel
    })`));
}

function normalizePolicy(input, choices) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Ожидается объект стратегии.');
    for (const key of Object.keys(input)) {
        if (!Object.hasOwn(DEFAULTS, key)) throw new Error('Неизвестный параметр стратегии ' + key);
    }
    const policy = { ...DEFAULTS, ...input };
    if (!Object.hasOwn(input, 'mode') && input.techniques) policy.mode = 'strict';
    if (!Object.hasOwn(input, 'name')) policy.name = policy.mode;
    if (typeof policy.name !== 'string' || !policy.name.trim()) throw new Error('Укажите имя стратегии.');
    if (!['adaptive','priority','strict'].includes(policy.mode)) throw new Error('Неизвестный mode ' + policy.mode);
    if (!['dao','early'].includes(policy.route)) throw new Error('Неизвестный route ' + policy.route);
    if (!['always','adaptive','eight','nine','lethal','never','devour','once'].includes(policy.demonPolicy))
        throw new Error('Неизвестный demonPolicy ' + policy.demonPolicy);
    if (!['fast','fight','karma','altar','moon','ignore'].includes(policy.soulPath))
        throw new Error('Неизвестный soulPath ' + policy.soulPath);
    if (policy.sect !== null && !choices.sects.some(s => s.id === policy.sect)) throw new Error('Неизвестная секта ' + policy.sect);
    const options = policy.karmaChoices;
    if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('karmaChoices ожидает объект.');
    const values = {
        focus: ['even', 'strength', 'spirit', 'luck'],
        flow: ['even', 'dao'],
        school: ['', ...choices.sects.map(s => s.id)]
    };
    for (const [key, value] of Object.entries(options)) {
        if (!Object.hasOwn(values, key) || !values[key].includes(value))
            throw new Error('Недопустимый параметр karmaChoices.' + key + ' = ' + value);
    }
    policy.karmaChoices = {...options};
    for (const key of ['buySlots', 'ascendBodies', 'ascendTechniques', 'farm', 'artifactSets', 'artifactForge', 'artifactFusion','sectDefense','prepareHidden']) {
        if (typeof policy[key] !== 'boolean') throw new Error(key + ' должен быть true или false.');
    }
    if (policy.maxSlots !== null && (!Number.isInteger(policy.maxSlots) || policy.maxSlots < 0 ||
        policy.maxSlots > choices.maxSlots)) throw new Error('maxSlots ожидает целое число от 0 до ' + choices.maxSlots);
    for (const key of ['techniques', 'bodies', 'karma', 'inherit', 'formations']) {
        if (key === 'formations' && policy.formations === null) continue;
        const values = policy[key];
        if (!Array.isArray(values)) throw new Error(key + ' ожидает массив идентификаторов.');
        const valid = choices[key === 'inherit' ? 'techniques' : key];
        for (const id of values) {
            if (!valid.some(t => t.id === id)) throw new Error(`Неизвестный идентификатор ${key}: ${id}. См. --catalog.`);
        }
        if (key !== 'karma' && new Set(values).size !== values.length) throw new Error('Повтор в списке ' + key);
        policy[key] = [...values];
    }
    return policy;
}

module.exports = { catalog, normalizePolicy };
